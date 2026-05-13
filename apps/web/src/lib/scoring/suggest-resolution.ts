/**
 * Smart-Vorschläge für Klärungs-Queue-Termine.
 * Schaut sich pro Termin den Top-Score-Kandidaten aus der Analyse an
 * und schlägt eine konkrete Aktion vor (zuweisen + ggf. verschieben).
 */
import { getTenantDb } from "@/lib/tenant";
import { analyseTermin, type ScoredCandidate } from "@/lib/scoring/analyse-termin";

export type Suggestion = {
  terminId: string;
  klärungsTyp: string;
  patientName: string;
  patientOrt: string;
  originalDate: Date;
  proposedDate: Date | null;
  proposedMa: { id: string; name: string; score: number; ampel: string } | null;
  alternatives: { id: string; name: string; score: number; ampel: string }[];
};

/**
 * Lädt alle Klärungs-Termine + analysiert die Top-N (bis maxAnalysis),
 * gibt für jeden einen Smart-Vorschlag zurück.
 */
export async function buildSuggestions(
  tenantSlug: string,
  opts: { limit?: number; maxAnalysis?: number } = {},
): Promise<Suggestion[]> {
  const limit = opts.limit ?? 60;
  const maxAnalysis = opts.maxAnalysis ?? 20;
  const db = await getTenantDb(tenantSlug);
  const termine = await db.termin.findMany({
    where: { klärungsTyp: { not: null }, status: { not: "STORNIERT" } },
    include: {
      patient: { select: { vorname: true, nachname: true, ort: true } },
    },
    orderBy: { start: "asc" },
    take: limit,
  });

  const out: Suggestion[] = [];
  let analyzedCount = 0;

  for (const t of termine) {
    let analyse: ScoredCandidate[] = [];
    if (t.analyseScores) {
      analyse = t.analyseScores as unknown as ScoredCandidate[];
    } else if (analyzedCount < maxAnalysis) {
      try {
        const result = await analyseTermin(tenantSlug, t.id);
        analyse = result.candidates;
        analyzedCount++;
      } catch {
        // ignore
      }
    }

    const proposedDate = computeProposedDate(t.start, t.klärungsTyp ?? "");

    const top = analyse[0];
    const alternatives = analyse.slice(1, 4).map((c) => ({
      id: c.mitarbeiterId,
      name: c.name,
      score: c.gesamt,
      ampel: c.ampel,
    }));

    out.push({
      terminId: t.id,
      klärungsTyp: t.klärungsTyp!,
      patientName: `${t.patient.vorname} ${t.patient.nachname}`,
      patientOrt: t.patient.ort,
      originalDate: t.start,
      proposedDate,
      proposedMa: top
        ? {
            id: top.mitarbeiterId,
            name: top.name,
            score: top.gesamt,
            ampel: top.ampel,
          }
        : null,
      alternatives,
    });
  }
  return out;
}

function computeProposedDate(original: Date, typ: string): Date | null {
  if (typ !== "FEIERTAG") return null;
  // Verschiebe auf nächsten Werktag (Mo-Fr)
  const d = new Date(original);
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}
