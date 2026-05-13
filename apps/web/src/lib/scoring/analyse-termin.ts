/**
 * Ampel-Analyse Stufe 1 + 2 für einen Termin.
 * Pure-ish: nimmt einen Tenant-Slug, holt Daten aus der Tenant-DB, berechnet,
 * schreibt analyseScores + ampelStatus zurück.
 *
 * Distance-Score nutzt zunächst Haversine + Schätzgeschwindigkeit als Fallback.
 * M9 Distance-Cache + M10 Geocoding ersetzen das später mit echter Distance Matrix.
 */
import { getTenantDb } from "@/lib/tenant";
import {
  estimateDurationSec,
  scoreRouteAgainstLimits,
  computeScore,
  ampelOf,
  type LatLng,
  type ScoreWeights,
  type ScoringInput,
} from "@abp/core";

export type ScoredCandidate = {
  mitarbeiterId: string;
  name: string;
  gesamt: number;
  ampel: "GRUEN" | "GELB" | "ROT";
  breakdown: {
    route: number;
    kontinuität: number;
    auslastung: number;
    qualiMatch: number;
    präferenz: number;
  };
  wegzeitMinutenAnfahrt: number;
  /** zukünftige Diagnostik */
  notes: string[];
  /** MA fiel aus Hard-Filtern raus (Quali / Blockung / Konflikt) und wird nur
   *  zur Diagnose angezeigt — Score-Werte sind dann 0 */
  disqualified?: boolean;
  disqualifiedReason?: string;
};

export type AnalyseResult = {
  terminId: string;
  ampel: "GRUEN" | "GELB" | "ROT" | "NICHT_ANALYSIERT";
  candidates: ScoredCandidate[];
  /** Anzahl insgesamt aktive MA, davon hart gefiltert */
  candidatesTotalActive: number;
  candidatesAfterFilter: number;
  filterReason: { mitarbeiterId: string; reason: string }[];
};

const RANG_MAX = 5;

export async function analyseTermin(slug: string, terminId: string): Promise<AnalyseResult> {
  const db = await getTenantDb(slug);

  const t = await db.termin.findUnique({
    where: { id: terminId },
    include: {
      patient: {
        include: {
          benötigteQualis: { include: { qualifikation: true } },
          präferenzen: true,
        },
      },
    },
  });
  if (!t) throw new Error(`Termin ${terminId} nicht gefunden`);

  const config = await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });

  // Präferenz wurde bewusst aus dem Scoring entfernt — die anderen 4 Gewichte
  // werden auf Summe 1 normalisiert, der Präferenz-Wert geht mit Gewicht 0 ein.
  const sumWithoutPref =
    config.weightRoute +
    config.weightKontinuität +
    config.weightAuslastung +
    config.weightQualiMatch;
  const norm = sumWithoutPref > 0 ? 1 / sumWithoutPref : 1;
  const weights: ScoreWeights = {
    route: config.weightRoute * norm,
    kontinuität: config.weightKontinuität * norm,
    auslastung: config.weightAuslastung * norm,
    qualiMatch: config.weightQualiMatch * norm,
    präferenz: 0,
  };

  const aktive = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    include: {
      qualifikationen: { include: { qualifikation: true } },
      anstellungsart: true,
      blockungen: {
        where: {
          vonDatum: { lte: t.start },
          bisDatum: { gte: t.start },
        },
      },
    },
  });
  const candidatesTotalActive = aktive.length;

  // Patient-Anforderungen
  const benötigteIds = new Set(t.patient.benötigteQualis.map((q) => q.qualifikationId));
  const benötigterRangMax = t.patient.benötigteQualis.reduce(
    (max, q) => Math.max(max, q.qualifikation.rang),
    0,
  );
  const patientPos: LatLng | null =
    t.patient.latitude != null && t.patient.longitude != null
      ? { lat: t.patient.latitude, lng: t.patient.longitude }
      : null;

  // Präferenzen-Map
  const präferenzMap = new Map<string, "BEVORZUGT" | "ABLEHNEND">();
  for (const p of t.patient.präferenzen) {
    präferenzMap.set(p.mitarbeiterId, p.art);
  }

  // Termine in Kalenderwoche (für Auslastung)
  const weekStart = startOfWeek(t.start);
  const weekEnd = endOfWeek(t.start);
  const wochenTermine = await db.termin.findMany({
    where: {
      mitarbeiterId: { not: null },
      start: { gte: weekStart, lt: weekEnd },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
      NOT: { id: terminId },
    },
    include: {
      mitarbeiter: { select: { id: true } },
      patient: { select: { latitude: true, longitude: true } },
    },
  });
  const ausgelastetMap = new Map<string, number>();
  for (const wt of wochenTermine) {
    if (!wt.mitarbeiterId) continue;
    const wegzeit = (wt.wegzeitStart ?? 0) + (wt.wegzeitEnde ?? 0);
    const minutes = wt.dauerMinuten + wegzeit;
    ausgelastetMap.set(wt.mitarbeiterId, (ausgelastetMap.get(wt.mitarbeiterId) ?? 0) + minutes);
  }

  // Termine am selben Tag (für Schlaufen-Logik)
  const dayStart = startOfDay(t.start);
  const dayEnd = endOfDay(t.start);
  const tagesTermineByMa = new Map<string, Array<{
    start: Date;
    ende: Date;
    patientPos: LatLng | null;
  }>>();
  for (const wt of wochenTermine) {
    if (wt.start < dayStart || wt.start > dayEnd) continue;
    if (!wt.mitarbeiterId) continue;
    const arr = tagesTermineByMa.get(wt.mitarbeiterId) ?? [];
    arr.push({
      start: wt.start,
      ende: wt.ende,
      patientPos:
        wt.patient.latitude != null && wt.patient.longitude != null
          ? { lat: wt.patient.latitude, lng: wt.patient.longitude }
          : null,
    });
    tagesTermineByMa.set(wt.mitarbeiterId, arr);
  }

  // Kontinuitäts-Counts: gleiche Patient-MA-Paarung letzte 28 Tage
  const continuityWindow = new Date(t.start.getTime() - 28 * 86400000);
  const recentMatches = await db.termin.findMany({
    where: {
      patientId: t.patientId,
      start: { gte: continuityWindow, lt: t.start },
      mitarbeiterId: { not: null },
      // Kontinuität: zählt durchgeführte + im Plan stehende Termine.
      // ENTWURF zählt NICHT (noch nicht final), MITARBEITER_ZUGEWIESEN ist
      // Legacy-Wert (alte Daten vor Freigabe-Workflow).
      status: { in: ["DURCHGEFUEHRT", "EINGEPLANT", "MITARBEITER_ZUGEWIESEN"] },
    },
    select: { mitarbeiterId: true },
  });
  const continuityCount = new Map<string, number>();
  for (const r of recentMatches) {
    if (!r.mitarbeiterId) continue;
    continuityCount.set(r.mitarbeiterId, (continuityCount.get(r.mitarbeiterId) ?? 0) + 1);
  }
  // Fairness: wenn der Patient gar keine Historie hat (frisches System oder neuer Patient),
  // bekommen alle MA Kontinuität = NEUTRAL statt 0 — sonst wird grundsätzlich abgestraft.
  const noHistoryAtAll = recentMatches.length === 0;

  const candidates: ScoredCandidate[] = [];
  const filterReason: { mitarbeiterId: string; reason: string }[] = [];

  /**
   * Wenn der MA aktuell dem Termin zugewiesen ist und durch Hard-Filter rausfliegt,
   * sollte er trotzdem sichtbar bleiben — der Planer braucht die Info „MA ist
   * eigentlich blockiert / hat Konflikt, aber zugewiesen". UI rendert disqualified
   * Records mit Warning-Pill.
   */
  function pushDisqualified(maId: string, name: string, reason: string) {
    candidates.push({
      mitarbeiterId: maId,
      name,
      gesamt: 0,
      ampel: "ROT",
      breakdown: { route: 0, kontinuität: 0, auslastung: 0, qualiMatch: 0, präferenz: 0 },
      wegzeitMinutenAnfahrt: 0,
      notes: [],
      disqualified: true,
      disqualifiedReason: reason,
    });
  }

  for (const m of aktive) {
    const notes: string[] = [];
    const isCurrent = m.id === t.mitarbeiterId;
    const maName = `${m.vorname} ${m.nachname}`;

    // Quali-Filter (hart)
    const maQualiIds = new Set(m.qualifikationen.map((q) => q.qualifikationId));
    const maRangMax = m.qualifikationen.reduce(
      (max, q) => Math.max(max, q.qualifikation.rang),
      0,
    );
    const fehlendeQualis = [...benötigteIds].filter((qid) => !maQualiIds.has(qid));
    if (fehlendeQualis.length > 0) {
      const reason = "Qualifikation fehlt";
      filterReason.push({ mitarbeiterId: m.id, reason });
      if (isCurrent) pushDisqualified(m.id, maName, reason);
      continue;
    }

    // Blockung (hart)
    if (m.blockungen.length > 0) {
      const reason = `${m.blockungen[0]!.grund} im Zeitraum`;
      filterReason.push({ mitarbeiterId: m.id, reason });
      if (isCurrent) pushDisqualified(m.id, maName, reason);
      continue;
    }

    // Termin-Konflikt zur Uhrzeit (hart)
    const sameDay = tagesTermineByMa.get(m.id) ?? [];
    const conflict = sameDay.some(
      (s) => !(t.ende <= s.start || t.start >= s.ende),
    );
    if (conflict) {
      const reason = "Termin-Konflikt mit anderem Termin am selben Tag";
      filterReason.push({ mitarbeiterId: m.id, reason });
      if (isCurrent) pushDisqualified(m.id, maName, reason);
      continue;
    }

    // Wochen-Kapazität: SOFT-Score statt Hard-Filter. Auslastung > 100 % drückt
    // den Score, schließt den MA aber nicht aus — sonst verschwinden Kandidaten
    // wenn nur 1–2 Pflegefachkräfte vorhanden sind.
    const sollMin = m.anstellungsart.stunden * 60;
    const istMin = ausgelastetMap.get(m.id) ?? 0;

    // Stufe 2: Sub-Scores
    const maPos: LatLng | null =
      m.latitude != null && m.longitude != null
        ? { lat: m.latitude, lng: m.longitude }
        : null;
    const mode = m.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";

    // Wegzeit Anfahrt vom Wohnort (oder von vorigem Termin)
    let wegzeitAnfahrtSec = 0;
    if (maPos && patientPos) {
      wegzeitAnfahrtSec = estimateDurationSec(maPos, patientPos, mode);
    }
    const wegzeitMinAnfahrt = Math.round(wegzeitAnfahrtSec / 60);

    // Route-Score: Wenn Tagestour vorhanden, prüfen wir Schlaufen-Limits
    let routeScore = 1;
    if (maPos && patientPos) {
      // Sortiere bestehende Tagestermine + neuer Termin nach Startzeit
      const allDay = [
        ...sameDay
          .filter((s) => s.patientPos != null)
          .map((s) => ({ start: s.start, ende: s.ende, pos: s.patientPos as LatLng })),
        { start: t.start, ende: t.ende, pos: patientPos },
      ].sort((a, b) => a.start.getTime() - b.start.getTime());

      if (allDay.length > 0) {
        const homeToFirst = {
          durationSec: estimateDurationSec(maPos, allDay[0]!.pos, mode),
        };
        const lastToHome = {
          durationSec: estimateDurationSec(allDay[allDay.length - 1]!.pos, maPos, mode),
        };
        const betweens = [];
        for (let i = 1; i < allDay.length; i++) {
          betweens.push({
            durationSec: estimateDurationSec(allDay[i - 1]!.pos, allDay[i]!.pos, mode),
          });
        }
        routeScore = scoreRouteAgainstLimits(homeToFirst, betweens, lastToHome, {
          maxMinutenHomeFirst: config.maxMinutenHomeFirst,
          maxMinutenZwischen: config.maxMinutenZwischen,
          maxMinutenLastHome: config.maxMinutenLastHome,
          pufferMinuten: config.pufferMinuten,
        });
      }
    } else {
      notes.push("Keine Geo-Daten — Route grob geschätzt");
    }

    const auslastungIst = (istMin + t.dauerMinuten) / sollMin;
    const kontCount = continuityCount.get(m.id) ?? 0;

    if (auslastungIst > 1) {
      notes.push(`Auslastung ${Math.round(auslastungIst * 100)} % — überbucht`);
    }
    if (noHistoryAtAll) {
      notes.push("Patient ohne Historie — Kontinuität neutral");
    }

    const präferenz: ScoringInput["präferenz"] = präferenzMap.get(m.id) ?? "NEUTRAL";

    // Kontinuität-Mapping:
    //   - Patient ohne Historie → 0.5 (neutral, niemand wird bestraft)
    //   - Patient mit Historie, dieser MA war noch nicht dabei → 0.35 (sanfter
    //     Malus, aber nicht 0 — sonst kippt der Gesamtscore in ROT)
    //   - Patient mit Historie + MA war 1× dabei → 0.6, 2× → 0.8, 3+ → 1.0
    let letzteEinsätzeCount: number;
    if (noHistoryAtAll) {
      letzteEinsätzeCount = 4; // / 8 = 0.5 neutral
    } else if (kontCount === 0) {
      letzteEinsätzeCount = 2.8; // / 8 ≈ 0.35 (sanfter Malus)
    } else {
      // Bonus-Kurve: 1→4.8, 2→6.4, 3+→8 (entspricht ~0.6/0.8/1.0)
      letzteEinsätzeCount = Math.min(8, 3.2 + kontCount * 1.6);
    }

    const scored = computeScore(
      {
        routeScore,
        letzteEinsätzeCount,
        letzteEinsätzeMax: 8,
        auslastungIst,
        maQualiRangMax: maRangMax,
        benötigterRangMax,
        ranglistenMax: RANG_MAX,
        präferenz,
      },
      weights,
    );

    candidates.push({
      mitarbeiterId: m.id,
      name: `${m.vorname} ${m.nachname}`,
      gesamt: scored.gesamt,
      ampel: scored.ampel,
      breakdown: scored.breakdown,
      wegzeitMinutenAnfahrt: wegzeitMinAnfahrt,
      notes,
    });
  }

  // Sortierung:
  //   1. Aktuell zugewiesener MA immer ganz oben (auch wenn disqualified)
  //   2. Restliche valid candidates nach Score desc
  //   3. Restliche disqualified candidates unten
  // So sieht der Planer sofort den aktuell zugewiesenen Status + Bewertung.
  candidates.sort((a, b) => {
    const aCurrent = a.mitarbeiterId === t.mitarbeiterId ? 0 : 1;
    const bCurrent = b.mitarbeiterId === t.mitarbeiterId ? 0 : 1;
    if (aCurrent !== bCurrent) return aCurrent - bCurrent;
    const aDis = a.disqualified ? 1 : 0;
    const bDis = b.disqualified ? 1 : 0;
    if (aDis !== bDis) return aDis - bDis;
    return b.gesamt - a.gesamt;
  });

  // Top-Ampel berechnen aus dem ersten NICHT-disqualifizierten Kandidaten.
  const firstValid = candidates.find((c) => !c.disqualified);
  const topAmpel: AnalyseResult["ampel"] =
    firstValid ? ampelOf(firstValid.gesamt) : "ROT";

  await db.termin.update({
    where: { id: terminId },
    data: {
      analyseScores: candidates as unknown as object,
      ampelStatus: topAmpel === "GRUEN" ? "GRUEN" : topAmpel === "GELB" ? "GELB" : "ROT",
    },
  });

  return {
    terminId,
    ampel: topAmpel,
    candidates,
    candidatesTotalActive,
    candidatesAfterFilter: candidates.length,
    filterReason,
  };
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const day = x.getDay(); // 0=So
  const diff = day === 0 ? 6 : day - 1; // Mo = 0
  x.setDate(x.getDate() - diff);
  return x;
}
function endOfWeek(d: Date): Date {
  const x = startOfWeek(d);
  x.setDate(x.getDate() + 7);
  return x;
}
