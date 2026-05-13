import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { analyseTermin, type ScoredCandidate } from "@/lib/scoring/analyse-termin";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const db = await getTenantDb(ctx.tenantSlug);

  let t = await db.termin.findUnique({
    where: { id },
    include: {
      patient: {
        select: {
          vorname: true,
          nachname: true,
          strasse: true,
          plz: true,
          ort: true,
          pflegegrad: true,
          besonderheiten: true,
          benötigteQualis: { include: { qualifikation: true } },
        },
      },
      mitarbeiter: { select: { id: true, vorname: true, nachname: true } },
      coMitarbeiter: {
        include: { mitarbeiter: { select: { id: true, vorname: true, nachname: true } } },
      },
    },
  });
  if (!t) return NextResponse.json({ error: "not-found" }, { status: 404 });

  // Auto-Analyse wenn nötig:
  //   1. noch nie analysiert
  //   2. ODER zugewiesener MA fehlt in cached scores (alte Analyse vor
  //      Disqualified-Patch — Katja-Bug)
  const cachedScores =
    (t.analyseScores as unknown as ScoredCandidate[] | null) ?? null;
  const assignedMaId: string | null = t.mitarbeiterId;
  const assignedMissingFromScores =
    assignedMaId != null &&
    cachedScores != null &&
    !cachedScores.some((s) => s.mitarbeiterId === assignedMaId);
  if (
    (!t.analyseScores || assignedMissingFromScores) &&
    t.status !== "STORNIERT"
  ) {
    try {
      await analyseTermin(ctx.tenantSlug, id);
      t = await db.termin.findUnique({
        where: { id },
        include: {
          patient: {
            select: {
              vorname: true,
              nachname: true,
              strasse: true,
              plz: true,
              ort: true,
              pflegegrad: true,
              besonderheiten: true,
              benötigteQualis: { include: { qualifikation: true } },
            },
          },
          mitarbeiter: { select: { id: true, vorname: true, nachname: true } },
          coMitarbeiter: {
            include: { mitarbeiter: { select: { id: true, vorname: true, nachname: true } } },
          },
        },
      });
    } catch {
      // ignore
    }
  }
  if (!t) return NextResponse.json({ error: "not-found" }, { status: 404 });

  // Alle aktiven MA für Picker
  const allMa = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    select: { id: true, vorname: true, nachname: true, anstellungsart: { select: { code: true } } },
    orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
    take: 100,
  });

  return NextResponse.json({
    termin: {
      id: t.id,
      start: t.start.toISOString(),
      ende: t.ende.toISOString(),
      dauerMinuten: t.dauerMinuten,
      status: t.status,
      ampelStatus: t.ampelStatus,
      zuweisungsTyp: t.zuweisungsTyp,
      klärungsTyp: t.klärungsTyp,
      wegzeitStart: t.wegzeitStart,
      pflegerNotiz: t.pflegerNotiz,
      ausfallGrund: t.ausfallGrund,
      patient: t.patient,
      mitarbeiter: t.mitarbeiter,
      coMitarbeiter: t.coMitarbeiter.map((c) => c.mitarbeiter),
      scores: (t.analyseScores as unknown as ScoredCandidate[] | null) ?? [],
    },
    allMa,
  });
}
