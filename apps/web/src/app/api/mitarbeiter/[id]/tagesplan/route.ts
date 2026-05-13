import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { getRouteSegment } from "@/lib/geo/osrm";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const url = new URL(req.url);
  const datumStr = url.searchParams.get("datum");
  const terminIdParam = url.searchParams.get("terminId");
  if (!datumStr) return NextResponse.json({ error: "datum-missing" }, { status: 400 });

  const dayStart = new Date(datumStr);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart.getTime() + 86400000);

  const db = await getTenantDb(ctx.tenantSlug);
  const [ma, termine] = await Promise.all([
    db.mitarbeiter.findUnique({
      where: { id },
      include: { anstellungsart: true },
    }),
    db.termin.findMany({
      where: {
        mitarbeiterId: id,
        start: { gte: dayStart, lt: dayEnd },
        status: { notIn: ["STORNIERT", "AUSFALL"] },
      },
      include: {
        patient: { select: { vorname: true, nachname: true, ort: true } },
      },
      orderBy: { start: "asc" },
    }),
  ]);

  if (!ma) return NextResponse.json({ error: "not-found" }, { status: 404 });

  const weekStart = new Date(dayStart);
  const dayOfWeek = weekStart.getDay() === 0 ? 7 : weekStart.getDay();
  weekStart.setDate(weekStart.getDate() - (dayOfWeek - 1));
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
  const wochenTermine = await db.termin.findMany({
    where: {
      mitarbeiterId: id,
      start: { gte: weekStart, lt: weekEnd },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
    },
    select: { dauerMinuten: true, wegzeitStart: true, wegzeitEnde: true },
  });
  const wochenMinuten = wochenTermine.reduce(
    (sum, t) => sum + t.dauerMinuten + (t.wegzeitStart ?? 0) + (t.wegzeitEnde ?? 0),
    0,
  );
  const sollMinuten = ma.anstellungsart.stunden * 60;
  const auslastung = sollMinuten > 0 ? wochenMinuten / sollMinuten : 0;

  // Wenn terminId mitgegeben: Anfahrt zu DIESEM Termin berechnen
  // (von Wohnort oder Vorgänger-Termin am selben Tag)
  let anfahrt: { minuten: number; distanzMeter: number; vonWohnort: boolean } | null =
    null;
  if (terminIdParam) {
    const targetTermin = await db.termin.findUnique({
      where: { id: terminIdParam },
      include: { patient: { select: { id: true, latitude: true, longitude: true } } },
    });
    if (
      targetTermin &&
      ma.latitude != null &&
      ma.longitude != null &&
      targetTermin.patient.latitude != null &&
      targetTermin.patient.longitude != null
    ) {
      // Vorgänger-Termin am selben Tag?
      const sameDayBefore = termine.filter((t) => t.id !== terminIdParam && t.ende <= targetTermin.start);
      sameDayBefore.sort((a, b) => b.start.getTime() - a.start.getTime());
      const previous = sameDayBefore[0];

      let origin: { lat: number; lng: number };
      let originId: string;
      let originType: "MITARBEITER" | "PATIENT";
      let fromHome = true;

      if (previous) {
        // Vorgänger-Patient → diesen Termin
        const prevPat = await db.termin.findUnique({
          where: { id: previous.id },
          include: { patient: { select: { id: true, latitude: true, longitude: true } } },
        });
        if (
          prevPat?.patient.latitude != null &&
          prevPat?.patient.longitude != null
        ) {
          origin = {
            lat: prevPat.patient.latitude,
            lng: prevPat.patient.longitude,
          };
          originId = prevPat.patient.id;
          originType = "PATIENT";
          fromHome = false;
        } else {
          origin = { lat: ma.latitude, lng: ma.longitude };
          originId = ma.id;
          originType = "MITARBEITER";
        }
      } else {
        origin = { lat: ma.latitude, lng: ma.longitude };
        originId = ma.id;
        originType = "MITARBEITER";
      }

      try {
        const r = await getRouteSegment({
          tenantSlug: ctx.tenantSlug,
          originType,
          originId,
          destType: "PATIENT",
          destId: targetTermin.patient.id,
          origin,
          dest: {
            lat: targetTermin.patient.latitude,
            lng: targetTermin.patient.longitude,
          },
          mode: ma.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT",
        });
        anfahrt = {
          minuten: Math.round(r.durationSec / 60),
          distanzMeter: r.distanceM,
          vonWohnort: fromHome,
        };
      } catch {
        // ignore
      }
    }
  }

  return NextResponse.json({
    mitarbeiter: {
      id: ma.id,
      name: `${ma.vorname} ${ma.nachname}`,
      anstellung: `${ma.anstellungsart.code} (${ma.anstellungsart.stunden}h)`,
    },
    auslastung: {
      ist: wochenMinuten,
      soll: sollMinuten,
      prozent: Math.round(auslastung * 100),
    },
    termine: termine.map((t) => ({
      id: t.id,
      start: t.start.toISOString(),
      ende: t.ende.toISOString(),
      dauer: t.dauerMinuten,
      patient: `${t.patient.vorname} ${t.patient.nachname}`,
      ort: t.patient.ort,
      status: t.status,
    })),
    anfahrt,
  });
}
