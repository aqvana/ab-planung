/**
 * Multi-Score-Routenanalyse Stufe 2.
 *
 * Pure function — bekommt vorbereitete Inputs (Wegzeiten, Historie, Auslastung,
 * Qualifikationen, Präferenzen), gibt Score-Breakdown zurück.
 * I/O (DB, Distance Matrix) macht der Caller.
 */

export type ScoreWeights = {
  route: number;
  kontinuität: number;
  auslastung: number;
  qualiMatch: number;
  präferenz: number;
};

/**
 * Default-Gewichte „Ausgewogen": Route dominiert, Kontinuität wichtig,
 * Auslastung + Quali als Feintuning. Präferenz wurde entfernt.
 */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  route: 0.5,
  kontinuität: 0.3,
  auslastung: 0.12,
  qualiMatch: 0.08,
  präferenz: 0,
};

/** Fest definierte Presets — UI bietet diese statt Free-Sliders an. */
export const SCORING_PRESETS = {
  AUSGEWOGEN: {
    label: "Ausgewogen",
    description:
      "Standard — Route dominiert, Kontinuität wichtig, Auslastung + Quali als Feintuning.",
    weights: { route: 0.5, kontinuität: 0.3, auslastung: 0.12, qualiMatch: 0.08, präferenz: 0 },
  },
  ROUTEN_OPTIMIERT: {
    label: "Routen-optimiert",
    description:
      "Kurze Wege haben Priorität. Gut für Stadtgebiete mit vielen Patienten in der Nähe.",
    weights: { route: 0.65, kontinuität: 0.2, auslastung: 0.1, qualiMatch: 0.05, präferenz: 0 },
  },
  KONTINUITAET_OPTIMIERT: {
    label: "Kontinuität-optimiert",
    description:
      "Gleiche MA besuchen denselben Patienten — gut bei langfristigen Pflegebeziehungen.",
    weights: { route: 0.35, kontinuität: 0.5, auslastung: 0.1, qualiMatch: 0.05, präferenz: 0 },
  },
} as const;

export type ScoringPresetKey = keyof typeof SCORING_PRESETS;

export type Ampel = "GRUEN" | "GELB" | "ROT";

/**
 * Ampel-Schwellen — bewusst großzügig gewählt, damit ein gut passender MA
 * nicht durch fehlende Kontinuität (neuer Patient) in den ROT-Bereich
 * gerät. Empirisch: ein Routen-Match um 0.8 + neutrale Kontinuität trifft
 * ~0.55 Gesamtscore — das soll GELB sein, nicht ROT.
 */
export function ampelOf(score: number): Ampel {
  if (score >= 0.6) return "GRUEN";
  if (score >= 0.4) return "GELB";
  return "ROT";
}

export type ScoreBreakdown = {
  route: number;
  kontinuität: number;
  auslastung: number;
  qualiMatch: number;
  präferenz: number;
};

export type ScoringInput = {
  /** 0..1 — Routen-Erhaltung (1 = Tagestour kaum erweitert, 0 = Schlaufe gerissen) */
  routeScore: number;
  /** Anzahl Termine selber Patient ↔ MA in letzten 28 Tagen */
  letzteEinsätzeCount: number;
  /** Höchstwert für Normalisierung (z.B. 8 für „mind. wöchentlich") */
  letzteEinsätzeMax?: number;
  /** Auslastung Woche, 0..1 (0=frisch, 1=voll) */
  auslastungIst: number;
  /** Max Quali-Rang, den MA hat */
  maQualiRangMax: number;
  /** Max Quali-Rang, den Termin braucht */
  benötigterRangMax: number;
  /** Global höchster Rang (für Normalisierung) */
  ranglistenMax: number;
  /** "BEVORZUGT" | "NEUTRAL" | "ABLEHNEND" */
  präferenz: "BEVORZUGT" | "NEUTRAL" | "ABLEHNEND";
};

export function computeScore(
  input: ScoringInput,
  weights: ScoreWeights = DEFAULT_WEIGHTS,
): { gesamt: number; ampel: Ampel; breakdown: ScoreBreakdown } {
  const max = input.letzteEinsätzeMax ?? 8;
  const kontinuität = Math.min(1, input.letzteEinsätzeCount / max);
  const auslastung = Math.max(0, 1 - input.auslastungIst);
  const qualiMatch =
    input.maQualiRangMax < input.benötigterRangMax
      ? 0
      : 1 - (input.maQualiRangMax - input.benötigterRangMax) / Math.max(1, input.ranglistenMax);
  const präferenz =
    input.präferenz === "BEVORZUGT" ? 1 : input.präferenz === "ABLEHNEND" ? 0 : 0.5;

  const breakdown: ScoreBreakdown = {
    route: clamp01(input.routeScore),
    kontinuität: clamp01(kontinuität),
    auslastung: clamp01(auslastung),
    qualiMatch: clamp01(qualiMatch),
    präferenz: clamp01(präferenz),
  };

  const gesamt =
    breakdown.route * weights.route +
    breakdown.kontinuität * weights.kontinuität +
    breakdown.auslastung * weights.auslastung +
    breakdown.qualiMatch * weights.qualiMatch +
    breakdown.präferenz * weights.präferenz;

  return { gesamt, ampel: ampelOf(gesamt), breakdown };
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}
