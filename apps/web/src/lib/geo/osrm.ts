/**
 * OSRM-Integration (Open Source Routing Machine) für echte Straßen-Routen.
 *
 * - Public Demo-Server: https://router.project-osrm.org (rate-limited, fair-use)
 * - Self-hosted möglich via Docker (osrm/osrm-backend)
 *
 * Ergebnis-Caching geht über die DistanceCache-Tabelle des Tenants.
 *
 * Konfigurierbar via OSRM_URL ENV-Var (default = public demo).
 */
import { getTenantDb } from "@/lib/tenant";
import type { TravelMode, CacheEntityType } from "@abp/prisma-tenant";

export type LatLng = { lat: number; lng: number };

export type RouteResult = {
  durationSec: number;
  distanceM: number;
  /** GeoJSON LineString coordinates [[lng, lat], ...] */
  coordinates: [number, number][];
};

const DEFAULT_OSRM_URL = "https://router.project-osrm.org";

function osrmBase(): string {
  return process.env.OSRM_URL ?? DEFAULT_OSRM_URL;
}

/** Estimate based on Haversine — wenn OSRM nicht erreichbar */
function haversineEstimate(o: LatLng, d: LatLng, mode: "DRIVING" | "TRANSIT"): RouteResult {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(d.lat - o.lat);
  const dLng = toRad(d.lng - o.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(toRad(o.lat)) * Math.cos(toRad(d.lat));
  const distanceM = Math.round(2 * R * Math.asin(Math.sqrt(a)));
  const kmh = mode === "DRIVING" ? 35 : 22;
  const durationSec = Math.round((distanceM / 1000 / kmh) * 3600);
  return {
    durationSec,
    distanceM,
    coordinates: [
      [o.lng, o.lat],
      [d.lng, d.lat],
    ],
  };
}

/** Holt eine echte Straßen-Route via OSRM. Bei Fehlern Fallback auf Haversine. */
export async function fetchOsrmRoute(
  origin: LatLng,
  dest: LatLng,
  mode: "DRIVING" | "TRANSIT" = "DRIVING",
): Promise<RouteResult> {
  const profile = mode === "DRIVING" ? "driving" : "cycling";
  const url = `${osrmBase()}/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { "User-Agent": "ab-planung/0.1" },
    });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const data = (await res.json()) as {
      code: string;
      routes?: Array<{
        duration: number;
        distance: number;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
      throw new Error(`OSRM code=${data.code}`);
    }
    const r = data.routes[0]!;
    return {
      durationSec: Math.round(r.duration),
      distanceM: Math.round(r.distance),
      coordinates: r.geometry.coordinates,
    };
  } catch {
    return haversineEstimate(origin, dest, mode);
  }
}

/**
 * Cached OSRM-Lookup — schreibt in DistanceCache des Tenants.
 *
 * `geometry` wird als JSON-Array in polyline-Feld gespeichert.
 */
export async function getRouteSegment(opts: {
  tenantSlug: string;
  originType: CacheEntityType;
  originId: string;
  destType: CacheEntityType;
  destId: string;
  origin: LatLng;
  dest: LatLng;
  mode: TravelMode;
}): Promise<RouteResult> {
  const db = await getTenantDb(opts.tenantSlug);

  // Cache-Lookup
  const cached = await db.distanceCache.findFirst({
    where: {
      originType: opts.originType,
      originId: opts.originId,
      destType: opts.destType,
      destId: opts.destId,
      mode: opts.mode,
      expiresAt: { gt: new Date() },
    },
  });
  if (cached?.polyline) {
    try {
      const coords = JSON.parse(cached.polyline) as [number, number][];
      return {
        durationSec: cached.durationSec,
        distanceM: cached.distanceM,
        coordinates: coords,
      };
    } catch {
      // korrupter Cache → neu holen
    }
  }

  // Fetch
  const result = await fetchOsrmRoute(
    opts.origin,
    opts.dest,
    opts.mode === "DRIVING" ? "DRIVING" : "TRANSIT",
  );

  // Persist
  const expires = new Date(Date.now() + 90 * 86400 * 1000);
  await db.distanceCache.upsert({
    where: {
      originType_originId_destType_destId_mode: {
        originType: opts.originType,
        originId: opts.originId,
        destType: opts.destType,
        destId: opts.destId,
        mode: opts.mode,
      },
    },
    create: {
      originType: opts.originType,
      originId: opts.originId,
      destType: opts.destType,
      destId: opts.destId,
      mode: opts.mode,
      durationSec: result.durationSec,
      distanceM: result.distanceM,
      polyline: JSON.stringify(result.coordinates),
      expiresAt: expires,
    },
    update: {
      durationSec: result.durationSec,
      distanceM: result.distanceM,
      polyline: JSON.stringify(result.coordinates),
      expiresAt: expires,
    },
  });

  return result;
}
