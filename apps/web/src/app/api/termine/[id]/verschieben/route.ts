import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Body = z.object({
  newStart: z.string().min(10), // ISO datetime
  newDauerMinuten: z.number().int().min(5).max(480).optional(),
  newMitarbeiterId: z.string().nullable(),
});

type FailReason =
  | "TERMIN_NICHT_GEFUNDEN"
  | "TERMIN_ABGESCHLOSSEN"
  | "PATIENT_INAKTIV"
  | "DATUM_VERGANGENHEIT"
  | "MA_NICHT_GEFUNDEN"
  | "MA_NICHT_AKTIV"
  | "MA_BLOCKIERT"
  | "QUALI_FEHLT"
  | "TERMIN_KONFLIKT";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "validation-failed" },
      { status: 400 },
    );
  }
  const data = parsed.data;

  const newStart = new Date(data.newStart);
  if (Number.isNaN(newStart.getTime())) {
    return NextResponse.json({ error: "datum-ungueltig" }, { status: 400 });
  }
  // Vergangenheit blockieren (mit Toleranz: bis 5 Min in der Vergangenheit OK,
  // damit man nicht durch Server-/Client-Drift blockiert wird)
  if (newStart.getTime() < Date.now() - 5 * 60_000) {
    return fail("DATUM_VERGANGENHEIT");
  }

  const db = await getTenantDb(ctx.tenantSlug);

  // 1) Termin laden
  const t = await db.termin.findUnique({
    where: { id },
    include: {
      patient: {
        select: {
          id: true,
          status: true,
          benötigteQualis: { select: { qualifikationId: true } },
        },
      },
    },
  });
  if (!t) return fail("TERMIN_NICHT_GEFUNDEN");

  // 2) Status-Schutz
  if (t.status === "DURCHGEFUEHRT" || t.status === "STORNIERT") {
    return fail("TERMIN_ABGESCHLOSSEN");
  }
  if (t.patient.status !== "AKTIV") {
    return fail("PATIENT_INAKTIV");
  }

  const dauer = data.newDauerMinuten ?? t.dauerMinuten;
  const newEnde = new Date(newStart.getTime() + dauer * 60_000);

  // 3) Wenn neuer MA gewünscht: Hard-Filter-Re-Validation
  if (data.newMitarbeiterId) {
    const ma = await db.mitarbeiter.findUnique({
      where: { id: data.newMitarbeiterId },
      include: {
        qualifikationen: { select: { qualifikationId: true } },
        blockungen: {
          where: {
            vonDatum: { lte: newEnde },
            bisDatum: { gte: newStart },
          },
        },
      },
    });
    if (!ma) return fail("MA_NICHT_GEFUNDEN");
    if (ma.status !== "AKTIV") return fail("MA_NICHT_AKTIV");

    // Quali-Check
    const maQualis = new Set(ma.qualifikationen.map((q) => q.qualifikationId));
    const fehlende = t.patient.benötigteQualis.filter((q) => !maQualis.has(q.qualifikationId));
    if (fehlende.length > 0) return fail("QUALI_FEHLT");

    // Blockung-Check
    const blockedThisDay = ma.blockungen.some(
      (b) => b.vonDatum <= newStart && b.bisDatum >= newStart,
    );
    if (blockedThisDay) return fail("MA_BLOCKIERT");

    // Konflikt-Check (gegen DB-Termine des MA, NICHT diesen Termin selbst)
    const konflikt = await db.termin.findFirst({
      where: {
        mitarbeiterId: data.newMitarbeiterId,
        status: { notIn: ["STORNIERT", "AUSFALL"] },
        NOT: { id: t.id },
        AND: [
          { start: { lt: newEnde } },
          { ende: { gt: newStart } },
        ],
      },
      select: { id: true },
    });
    if (konflikt) return fail("TERMIN_KONFLIKT");
  }

  // 4) Diff bauen (für TerminHistory + Audit) — JSON-serialisierbare Werte only
  type JsonPrim = string | number | boolean | null;
  const diff: Record<string, { from: JsonPrim; to: JsonPrim }> = {};
  if (t.start.getTime() !== newStart.getTime()) {
    diff.start = { from: t.start.toISOString(), to: newStart.toISOString() };
  }
  if (t.ende.getTime() !== newEnde.getTime()) {
    diff.ende = { from: t.ende.toISOString(), to: newEnde.toISOString() };
  }
  if (t.dauerMinuten !== dauer) {
    diff.dauerMinuten = { from: t.dauerMinuten, to: dauer };
  }
  if ((t.mitarbeiterId ?? null) !== (data.newMitarbeiterId ?? null)) {
    diff.mitarbeiterId = {
      from: t.mitarbeiterId,
      to: data.newMitarbeiterId,
    };
  }

  if (Object.keys(diff).length === 0) {
    return NextResponse.json({ ok: true, unchanged: true });
  }

  // 5) Transaction
  const updated = await db.$transaction(async (tx) => {
    const t2 = await tx.termin.update({
      where: { id: t.id },
      data: {
        start: newStart,
        ende: newEnde,
        dauerMinuten: dauer,
        mitarbeiterId: data.newMitarbeiterId,
        // origDateBeforeMove NUR setzen wenn noch nicht gesetzt
        origDateBeforeMove: t.origDateBeforeMove ?? t.start,
        // Wenn MA-Wechsel: als manuell markieren
        zuweisungsTyp: data.newMitarbeiterId
          ? "MANUELL"
          : null,
        // Verschieben preserviert den Freigabe-Status:
        // - war EINGEPLANT (im Plan) → bleibt EINGEPLANT, MA bekommt Notif
        // - war ENTWURF → bleibt ENTWURF
        // - war OFFEN + jetzt MA → ENTWURF (analog Zuweisen)
        // - ohne MA → OFFEN
        status: data.newMitarbeiterId
          ? t.status === "EINGEPLANT"
            ? "EINGEPLANT"
            : "ENTWURF"
          : "OFFEN",
        // Analyse-Ergebnis verwerfen, kommt beim nächsten Aufruf neu
        analyseScores: null as never,
        ampelStatus: "NICHT_ANALYSIERT",
        // Wegzeit verwerfen (wird im nächsten Aufruf neu berechnet)
        wegzeitStart: null,
        wegzeitEnde: null,
        // Wenn ein MA zugewiesen ist, sind alle Klärungen außer FEIERTAG
        // behoben (vgl. zuweisen-route). FEIERTAG bleibt nur, wenn der Termin
        // wirklich noch auf einem Feiertag liegt (Verschieben löst das oft
        // schon — wir trauen dem Planer und behalten FEIERTAG nur konservativ).
        klärungsTyp: data.newMitarbeiterId
          ? t.klärungsTyp === "FEIERTAG"
            ? "FEIERTAG"
            : null
          : t.klärungsTyp,
      },
    });

    await tx.terminHistory.create({
      data: {
        terminId: t.id,
        globalUserId: ctx.session.globalUserId,
        diff: diff as unknown as object,
      },
    });

    return t2;
  });

  await logAudit({
    action: "TERMIN_VERSCHOBEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: t.id,
    metadata: {
      type: "TERMIN_VERSCHOBEN",
      from: { start: t.start.toISOString(), maId: t.mitarbeiterId },
      to: { start: newStart.toISOString(), maId: data.newMitarbeiterId },
      maGewechselt: (t.mitarbeiterId ?? null) !== (data.newMitarbeiterId ?? null),
      diff,
    },
  });

  return NextResponse.json({
    ok: true,
    termin: {
      id: updated.id,
      start: updated.start.toISOString(),
      ende: updated.ende.toISOString(),
      dauerMinuten: updated.dauerMinuten,
      mitarbeiterId: updated.mitarbeiterId,
      status: updated.status,
    },
  });
}

function fail(reason: FailReason): NextResponse {
  return NextResponse.json({ ok: false, reason }, { status: 409 });
}
