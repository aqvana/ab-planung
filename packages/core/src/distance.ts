/** Pure distance/route helpers. Keine Side-Effects, keine API-Calls. */

export type LatLng = { lat: number; lng: number };

/** Luftlinie in Metern (Haversine). Für grobe Abschätzungen vor API-Call. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Schätzt Fahrtzeit in Sekunden aus Luftlinie. Sehr grobe Heuristik. */
export function estimateDurationSec(a: LatLng, b: LatLng, mode: "DRIVING" | "TRANSIT"): number {
  const km = haversineMeters(a, b) / 1000;
  const kmh = mode === "DRIVING" ? 35 : 22; // Innerstädtisch realistisch
  return Math.round((km / kmh) * 3600);
}

/** Schlaufen-Limits Check (Steffens Original-Regeln). */
export type SchlaufenLimits = {
  maxMinutenHomeFirst: number;
  maxMinutenZwischen: number;
  maxMinutenLastHome: number;
  pufferMinuten: number;
};

export type RouteSegment = {
  durationSec: number;
};

/**
 * Bewertet eine Tagestour. Returns Score 0..1.
 *
 * Innerhalb des Limits differenziert die Funktion linear:
 *   0 min = 1.0,  Limit = 0.5,  > Limit fällt schnell gegen 0.
 *
 * So gewinnt eine 5-min-Anfahrt klar gegen 26-min-Anfahrt, auch wenn
 * beide unter dem 30-min-Limit liegen.
 */
export function scoreRouteAgainstLimits(
  homeToFirst: RouteSegment,
  betweens: RouteSegment[],
  lastToHome: RouteSegment,
  limits: SchlaufenLimits,
): number {
  const min = (sec: number) => sec / 60;

  const scoreSeg = (actualMin: number, limitMin: number): number => {
    if (actualMin <= 0) return 1;
    if (actualMin <= limitMin) {
      // 0..limit → 1.0..0.5 linear (Limit selbst zählt noch als 0.5)
      return 1 - (actualMin / limitMin) * 0.5;
    }
    // Über Limit: 0.5 fällt auf 0 bei 2× Limit
    const over = actualMin - limitMin;
    return Math.max(0, 0.5 - over / limitMin);
  };

  const sFirst = scoreSeg(min(homeToFirst.durationSec), limits.maxMinutenHomeFirst);
  const sLast = scoreSeg(min(lastToHome.durationSec), limits.maxMinutenLastHome);
  const sBetween =
    betweens.length === 0
      ? 1
      : betweens
          .map((b) => scoreSeg(min(b.durationSec), limits.maxMinutenZwischen))
          .reduce((a, b) => a + b, 0) / betweens.length;

  return 0.2 * sFirst + 0.6 * sBetween + 0.2 * sLast;
}
