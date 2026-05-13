/**
 * Geocoding-Worker-Job: löst Adresse via Nominatim auf und schreibt
 * lat/lng + geocodedAddress in den Tenant-Record zurück.
 *
 * Rate-Limit: 1.1s zwischen Calls (Nominatim Fair-Use-Policy).
 * Wir verteilen das über alle Jobs hinweg via globaler Throttle-Map.
 */

import type { Job } from "bullmq";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantClient } from "@abp/prisma-tenant";
import { loadKey, decrypt, geocodeAddress } from "@abp/core";

export type GeocodingJobPayload = {
  tenantSlug: string;
  entity: "patient" | "mitarbeiter";
  id: string;
};

const RATE_LIMIT_MS = 1100;
let _lastCallAt = 0;

async function throttle(): Promise<void> {
  const now = Date.now();
  const elapsed = now - _lastCallAt;
  if (elapsed < RATE_LIMIT_MS) {
    await new Promise((r) => setTimeout(r, RATE_LIMIT_MS - elapsed));
  }
  _lastCallAt = Date.now();
}

// Tenant-DB-Resolver — der Worker hat keinen Web-Layer-Helper, also hier inline
async function resolveTenantDb(
  tenantSlug: string,
  key: Buffer,
): Promise<ReturnType<typeof getTenantClient>> {
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({
    where: { slug: tenantSlug },
  });
  if (!tenant) throw new Error(`tenant ${tenantSlug} not found`);
  if (tenant.status !== "AKTIV")
    throw new Error(`tenant ${tenantSlug} inactive`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  return getTenantClient(tenantSlug, dbUrl);
}

export async function processGeocoding(
  job: Job<GeocodingJobPayload>,
  log: {
    info: (o: object, m?: string) => void;
    warn: (o: object, m?: string) => void;
  },
): Promise<{ ok: boolean; reason?: string }> {
  const { tenantSlug, entity, id } = job.data;
  const encKey = process.env.ENCRYPTION_KEY;
  if (!encKey) throw new Error("ENCRYPTION_KEY missing in worker env");
  const key = loadKey(encKey);
  const db = await resolveTenantDb(tenantSlug, key);

  // Datensatz laden
  const record =
    entity === "patient"
      ? await db.patient.findUnique({
          where: { id },
          select: { strasse: true, plz: true, ort: true, latitude: true },
        })
      : await db.mitarbeiter.findUnique({
          where: { id },
          select: { strasse: true, plz: true, ort: true, latitude: true },
        });

  if (!record) {
    log.warn({ jobId: job.id, entity, id }, "geocode: record not found");
    return { ok: false, reason: "not-found" };
  }

  // Schon geocoded? skip (idempotent)
  if (record.latitude != null) {
    log.info({ jobId: job.id, entity, id }, "geocode: already done");
    return { ok: true, reason: "already-done" };
  }

  if (!record.strasse || !record.plz || !record.ort) {
    return { ok: false, reason: "incomplete-address" };
  }

  await throttle();
  const result = await geocodeAddress(
    record.strasse,
    record.plz,
    record.ort,
  );

  if (!result) {
    log.warn(
      { jobId: job.id, entity, id, addr: `${record.strasse}, ${record.plz} ${record.ort}` },
      "geocode: nominatim no result",
    );
    return { ok: false, reason: "no-result" };
  }

  if (entity === "patient") {
    await db.patient.update({
      where: { id },
      data: {
        latitude: result.lat,
        longitude: result.lng,
        geocodedAddress: result.display,
      },
    });
  } else {
    await db.mitarbeiter.update({
      where: { id },
      data: {
        latitude: result.lat,
        longitude: result.lng,
        geocodedAddress: result.display,
      },
    });
  }

  log.info(
    { jobId: job.id, entity, id, lat: result.lat, lng: result.lng },
    "geocode: updated",
  );
  return { ok: true };
}
