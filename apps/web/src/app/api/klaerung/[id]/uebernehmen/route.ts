import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { estimateDurationSec, type LatLng } from "@abp/core";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Schema = z.object({
  mitarbeiterId: z.string().min(1),
  neuesDatum: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const form = await req.formData();
  const parsed = Schema.safeParse({
    mitarbeiterId: form.get("mitarbeiterId"),
    neuesDatum: form.get("neuesDatum") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.redirect(new URL("/dashboard?msg=invalid", req.url), { status: 303 });
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const [t, m] = await Promise.all([
    db.termin.findUnique({ where: { id }, include: { patient: true } }),
    db.mitarbeiter.findUnique({ where: { id: parsed.data.mitarbeiterId } }),
  ]);
  if (!t || !m) {
    return NextResponse.redirect(new URL("/dashboard?msg=not-found", req.url), { status: 303 });
  }

  // Wenn Datum gegeben: verschieben (Tag wechseln, Uhrzeit beibehalten)
  let newStart = t.start;
  let newEnde = t.ende;
  if (parsed.data.neuesDatum) {
    const target = new Date(parsed.data.neuesDatum);
    const candidate = new Date(t.start);
    candidate.setFullYear(target.getFullYear(), target.getMonth(), target.getDate());
    newStart = candidate;
    newEnde = new Date(newStart.getTime() + t.dauerMinuten * 60_000);
  }

  // Wegzeit-Schätzung
  let wegzeit: number | null = null;
  if (
    m.latitude != null &&
    m.longitude != null &&
    t.patient.latitude != null &&
    t.patient.longitude != null
  ) {
    const ma: LatLng = { lat: m.latitude, lng: m.longitude };
    const pa: LatLng = { lat: t.patient.latitude, lng: t.patient.longitude };
    const mode = m.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";
    wegzeit = Math.round(estimateDurationSec(ma, pa, mode) / 60);
  }

  const prev = {
    mitarbeiterId: t.mitarbeiterId,
    start: t.start,
    status: t.status,
    klärungsTyp: t.klärungsTyp,
  };

  await db.termin.update({
    where: { id },
    data: {
      mitarbeiterId: m.id,
      start: newStart,
      ende: newEnde,
      origDateBeforeMove:
        parsed.data.neuesDatum && !t.origDateBeforeMove ? t.start : t.origDateBeforeMove,
      // Smart-Übernahme: Planer prüft das Ergebnis nochmal, daher ENTWURF.
      status: "ENTWURF",
      zuweisungsTyp: "AUTOMATISCH",
      wegzeitStart: wegzeit,
      klärungsTyp: null,
      ampelStatus: "NICHT_ANALYSIERT",
      analyseScores: null as never,
    },
  });
  await db.terminHistory.create({
    data: {
      terminId: id,
      globalUserId: ctx.session.globalUserId,
      diff: {
        klärung_übernommen: { from: prev.klärungsTyp, to: null },
        mitarbeiterId: { from: prev.mitarbeiterId, to: m.id },
        start:
          newStart.getTime() !== prev.start.getTime()
            ? { from: prev.start.toISOString(), to: newStart.toISOString() }
            : undefined,
        status: { from: prev.status, to: "MITARBEITER_ZUGEWIESEN" },
      },
    },
  });
  await logAudit({
    action: "TERMIN_ZUGEWIESEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: {
      kind: "klaerung-uebernommen",
      mitarbeiterId: m.id,
      verschoben: !!parsed.data.neuesDatum,
    },
  });

  return NextResponse.redirect(new URL("/dashboard?msg=klaerung-uebernommen", req.url), {
    status: 303,
  });
}
