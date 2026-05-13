/**
 * Pure-Function-Geocoding via Nominatim (OpenStreetMap).
 *
 * Wird sowohl vom CLI-Skript als auch vom BullMQ-Worker verwendet.
 * Aufrufer ist für Rate-Limiting verantwortlich (1.1s zwischen Calls).
 *
 * User-Agent ist Nominatim-Pflicht — bitte beim Deployment einen Kontakt-
 * email-Aussagewert setzen.
 */

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const DEFAULT_USER_AGENT =
  "ab-planung/1.0 (contact: kevin@kflow.systems)";

export type GeocodeResult = {
  lat: number;
  lng: number;
  display: string;
};

export async function geocodeAddress(
  strasse: string,
  plz: string,
  ort: string,
  opts: { userAgent?: string; timeoutMs?: number } = {},
): Promise<GeocodeResult | null> {
  const q = `${strasse}, ${plz} ${ort}, Deutschland`;
  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "de");
  url.searchParams.set("addressdetails", "0");

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? 8000,
  );

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": opts.userAgent ?? DEFAULT_USER_AGENT,
        "Accept-Language": "de",
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      lat: string;
      lon: string;
      display_name: string;
    }[];
    if (!data || data.length === 0) return null;
    const first = data[0]!;
    const lat = parseFloat(first.lat);
    const lng = parseFloat(first.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    return { lat, lng, display: first.display_name };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
