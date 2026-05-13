/**
 * Sync-Geocoding für Formulare.
 *
 * Strategie: kurzer Sync-Aufruf an Nominatim (4s Timeout). Wenn Erfolg →
 * lat/lng/geocodedAddress kommen direkt im DB-Create/Update mit, User sieht
 * sofort den fertigen Datensatz mit Karten-Pin.
 *
 * Wenn Timeout/Fehler/No-Result → fallback auf BullMQ-Queue (Worker holt
 * später nach). Form-Submit hängt nie länger als 4 Sekunden.
 *
 * Rate-Limit: KEINE explizite Drosselung auf Web-Layer-Seite — Form-Submits
 * sind selten und der Worker macht das eigene Throttling (1.1s zwischen
 * Calls). Bei einem 429 von Nominatim greift der Queue-Fallback.
 */

import { geocodeAddress } from "@abp/core";
import { enqueueGeocoding, type GeocodingJobPayload } from "@/lib/queue";

export type SyncGeocodingResult = {
  /** Direkt verfügbare Geo-Daten, sonst null */
  data: {
    latitude: number;
    longitude: number;
    geocodedAddress: string;
  } | null;
  /** Auf Queue zurückgefallen — Worker holt nach (oder muss erst angestoßen werden) */
  queuedFallback: boolean;
};

/**
 * Versucht Adresse synchron zu geocoden. Wenn das in 4s nicht klappt:
 * Job in Queue + null returnen.
 */
export async function geocodeNowOrQueue(opts: {
  strasse: string;
  plz: string;
  ort: string;
  /** Für Fallback-Queue */
  fallback: GeocodingJobPayload;
}): Promise<SyncGeocodingResult> {
  // Adresse vollständig?
  if (!opts.strasse || !opts.plz || !opts.ort) {
    return { data: null, queuedFallback: false };
  }

  try {
    const result = await geocodeAddress(opts.strasse, opts.plz, opts.ort, {
      timeoutMs: 4000,
    });
    if (result) {
      return {
        data: {
          latitude: result.lat,
          longitude: result.lng,
          geocodedAddress: result.display,
        },
        queuedFallback: false,
      };
    }
  } catch {
    // Fehler beim Nominatim-Aufruf → fall through zu Queue
  }

  // Kein Sync-Erfolg → asynchron via Worker
  await enqueueGeocoding(opts.fallback);
  return { data: null, queuedFallback: true };
}
