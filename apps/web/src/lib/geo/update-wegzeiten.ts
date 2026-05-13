/**
 * Updatet die Wegzeit-Spalten (wegzeitStart, wegzeitEnde) eines Termins mit echten
 * OSRM-basierten Werten. Wird beim Zuweisen + Verschieben aufgerufen.
 */
import { getTenantDb } from "@/lib/tenant";
import { getRouteSegment } from "./osrm";

export async function updateTerminWegzeiten(opts: {
  tenantSlug: string;
  terminId: string;
}): Promise<{ wegzeitStart: number | null; wegzeitEnde: number | null }> {
  const db = await getTenantDb(opts.tenantSlug);
  const t = await db.termin.findUnique({
    where: { id: opts.terminId },
    include: {
      patient: { select: { id: true, latitude: true, longitude: true } },
      mitarbeiter: { select: { id: true, latitude: true, longitude: true, fahrzeug: true } },
    },
  });
  if (
    !t ||
    !t.mitarbeiter ||
    t.patient.latitude == null ||
    t.patient.longitude == null ||
    t.mitarbeiter.latitude == null ||
    t.mitarbeiter.longitude == null
  ) {
    return { wegzeitStart: null, wegzeitEnde: null };
  }

  const mode = t.mitarbeiter.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";

  // Vorgänger / Nachfolger am selben Tag mit gleichem MA
  const dayStart = new Date(t.start);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  const sameDay = await db.termin.findMany({
    where: {
      mitarbeiterId: t.mitarbeiter.id,
      id: { not: t.id },
      start: { gte: dayStart, lt: dayEnd },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
    },
    include: {
      patient: { select: { id: true, latitude: true, longitude: true } },
    },
    orderBy: { start: "asc" },
  });

  const previous = sameDay.filter((s) => s.ende <= t.start).pop();
  const next = sameDay.find((s) => s.start >= t.ende);

  // Anfahrt: vom Wohnort oder vom Vorgänger
  let wegzeitStart: number | null = null;
  const fromOrigin = previous?.patient ?? {
    id: t.mitarbeiter.id,
    latitude: t.mitarbeiter.latitude,
    longitude: t.mitarbeiter.longitude,
  };
  if (fromOrigin.latitude != null && fromOrigin.longitude != null) {
    try {
      const r = await getRouteSegment({
        tenantSlug: opts.tenantSlug,
        originType: previous ? "PATIENT" : "MITARBEITER",
        originId: previous ? fromOrigin.id : t.mitarbeiter.id,
        destType: "PATIENT",
        destId: t.patient.id,
        origin: { lat: fromOrigin.latitude, lng: fromOrigin.longitude },
        dest: { lat: t.patient.latitude, lng: t.patient.longitude },
        mode,
      });
      wegzeitStart = Math.round(r.durationSec / 60);
    } catch {
      wegzeitStart = null;
    }
  }

  // Abfahrt: zum Nachfolger oder zurück zum Wohnort
  let wegzeitEnde: number | null = null;
  const toDest = next?.patient ?? {
    id: t.mitarbeiter.id,
    latitude: t.mitarbeiter.latitude,
    longitude: t.mitarbeiter.longitude,
  };
  if (toDest.latitude != null && toDest.longitude != null) {
    try {
      const r = await getRouteSegment({
        tenantSlug: opts.tenantSlug,
        originType: "PATIENT",
        originId: t.patient.id,
        destType: next ? "PATIENT" : "MITARBEITER",
        destId: next ? toDest.id : t.mitarbeiter.id,
        origin: { lat: t.patient.latitude, lng: t.patient.longitude },
        dest: { lat: toDest.latitude, lng: toDest.longitude },
        mode,
      });
      wegzeitEnde = Math.round(r.durationSec / 60);
    } catch {
      wegzeitEnde = null;
    }
  }

  await db.termin.update({
    where: { id: opts.terminId },
    data: { wegzeitStart, wegzeitEnde },
  });

  return { wegzeitStart, wegzeitEnde };
}
