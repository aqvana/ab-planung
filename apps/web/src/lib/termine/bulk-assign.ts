/**
 * Bulk-Assign Simulator für den „Termine erstellen + sofort zuweisen"-Wizard.
 *
 * Greedy chronologisch: für jeden generierten Termin wird der beste MA gesucht,
 * dabei wird der In-Memory-Zustand laufend aktualisiert (so kann Termin 2
 * sehen, dass MA Anita bereits Termin 1 in dieser Batch hat).
 *
 * Wiederverwendung: nutzt die Pure-Functions aus `@abp/core` (computeScore,
 * estimateDurationSec, scoreRouteAgainstLimits, ampelOf) — genau wie die
 * Single-Termin-Variante in `scoring/analyse-termin.ts`, ist aber für Bulk
 * optimiert: einmaliger Daten-Load + In-Memory-Iteration.
 *
 * Achtung: liest aus DB, schreibt NICHT. Muss Server-Side aufgerufen werden.
 */

import { getTenantDb } from "@/lib/tenant";
import type { ScoredCandidate } from "@/lib/scoring/analyse-termin";
import {
  estimateDurationSec,
  scoreRouteAgainstLimits,
  computeScore,
  ampelOf,
  type LatLng,
  type ScoreWeights,
  type ScoringInput,
} from "@abp/core";

const RANG_MAX = 5;

export type AssignedTermin = {
  isoKey: string; // YYYY-MM-DD
  date: Date;
  endDate: Date;
  dauerMinuten: number;
  vorschlag: ScoredCandidate | null;
  alternativen: ScoredCandidate[];
  ablehnungsGrund?:
    | "KEIN_PASSENDER_MA"
    | "KEIN_KANDIDAT_OHNE_KONFLIKT"
    | "FIXED_MA_KONFLIKT"
    | "FIXED_MA_QUALI";
};

export type BulkAssignStats = {
  gesamt: number;
  zugewiesen: number;
  klärung: number;
  konflikte: number;
};

export type BulkAssignResult = {
  termine: AssignedTermin[];
  stats: BulkAssignStats;
};

export type BulkAssignInput = {
  tenantSlug: string;
  patientId: string;
  generierteTermine: {
    isoKey: string;
    date: Date;
    endDate: Date;
    dauerMinuten: number;
  }[];
  modus: "SMART" | "FIXED_MA";
  fixedMitarbeiterId?: string;
};

export async function simulateBulkAssign(
  input: BulkAssignInput,
): Promise<BulkAssignResult> {
  if (input.generierteTermine.length === 0) {
    return { termine: [], stats: { gesamt: 0, zugewiesen: 0, klärung: 0, konflikte: 0 } };
  }

  const db = await getTenantDb(input.tenantSlug);

  // Zeitraum-Grenzen
  const sortedTermine = [...input.generierteTermine].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );
  const firstStart = sortedTermine[0]!.date;
  const lastStart = sortedTermine[sortedTermine.length - 1]!.date;

  // 1) ScoringConfig (Singleton)
  const config = await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });
  // Präferenz aus dem Scoring entfernt — andere 4 Gewichte auf Σ=1 normalisieren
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

  // 2) Patient + Anforderungen
  const patient = await db.patient.findUnique({
    where: { id: input.patientId },
    include: {
      benötigteQualis: { include: { qualifikation: true } },
      präferenzen: true,
    },
  });
  if (!patient) throw new Error(`Patient ${input.patientId} nicht gefunden`);

  const patientPos: LatLng | null =
    patient.latitude != null && patient.longitude != null
      ? { lat: patient.latitude, lng: patient.longitude }
      : null;
  const benötigteIds = new Set(patient.benötigteQualis.map((q) => q.qualifikationId));
  const benötigterRangMax = patient.benötigteQualis.reduce(
    (max, q) => Math.max(max, q.qualifikation.rang),
    0,
  );
  const präferenzMap = new Map<string, "BEVORZUGT" | "ABLEHNEND">();
  for (const p of patient.präferenzen) präferenzMap.set(p.mitarbeiterId, p.art);

  // 3) Alle aktiven MA + Quali + Anstellungsart + Blockungen, die im Zeitraum
  //    relevant sind (überlappen mit [firstStart, lastEndOfDay])
  const lastEnd = endOfDay(lastStart);
  const aktive = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    include: {
      qualifikationen: { include: { qualifikation: true } },
      anstellungsart: true,
      blockungen: {
        where: {
          vonDatum: { lte: lastEnd },
          bisDatum: { gte: startOfDay(firstStart) },
        },
      },
    },
  });

  // Wenn FIXED_MA: nur diesen MA betrachten
  const maListe =
    input.modus === "FIXED_MA"
      ? aktive.filter((m) => m.id === input.fixedMitarbeiterId)
      : aktive;

  if (input.modus === "FIXED_MA" && maListe.length === 0) {
    // MA existiert nicht oder ist inaktiv → alle Termine in Klärung
    const klärungsTermine: AssignedTermin[] = sortedTermine.map((t) => ({
      isoKey: t.isoKey,
      date: t.date,
      endDate: t.endDate,
      dauerMinuten: t.dauerMinuten,
      vorschlag: null,
      alternativen: [],
      ablehnungsGrund: "KEIN_PASSENDER_MA",
    }));
    return {
      termine: klärungsTermine,
      stats: {
        gesamt: klärungsTermine.length,
        zugewiesen: 0,
        klärung: klärungsTermine.length,
        konflikte: 0,
      },
    };
  }

  // 4) Bestehende Termine aller MA im Zeitraum (für Auslastung + Konflikt)
  const zeitraumStart = startOfWeek(firstStart);
  const zeitraumEnde = endOfWeek(lastStart);
  const existingTermine = await db.termin.findMany({
    where: {
      mitarbeiterId: { not: null },
      start: { gte: zeitraumStart, lt: zeitraumEnde },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
    },
    select: {
      mitarbeiterId: true,
      start: true,
      ende: true,
      dauerMinuten: true,
      wegzeitStart: true,
      wegzeitEnde: true,
      patient: { select: { latitude: true, longitude: true } },
    },
  });

  // 5) Kontinuitäts-Counts: letzten 28 Tage Patient × MA
  const continuityWindow = new Date(firstStart.getTime() - 28 * 86400000);
  const recentMatches = await db.termin.findMany({
    where: {
      patientId: input.patientId,
      start: { gte: continuityWindow, lt: firstStart },
      mitarbeiterId: { not: null },
      status: { in: ["DURCHGEFUEHRT", "EINGEPLANT", "MITARBEITER_ZUGEWIESEN"] },
    },
    select: { mitarbeiterId: true },
  });
  const continuityCount = new Map<string, number>();
  for (const r of recentMatches) {
    if (!r.mitarbeiterId) continue;
    continuityCount.set(r.mitarbeiterId, (continuityCount.get(r.mitarbeiterId) ?? 0) + 1);
  }
  const noHistoryAtAll = recentMatches.length === 0;

  // 6) In-Memory-Indizes bauen
  //    - tagesTermineByMa: Termine am gleichen Tag (für Konflikt + Route)
  //    - wochenMinutenByMa: Wochen-Belastung (für Auslastung)
  type TagesEintrag = { start: Date; ende: Date; pos: LatLng | null };
  const tagesTermineByMa = new Map<string, Map<string, TagesEintrag[]>>();
  const wochenMinutenByMa = new Map<string, Map<string, number>>();

  for (const et of existingTermine) {
    if (!et.mitarbeiterId) continue;
    const tagKey = isoDate(et.start);
    const wochKey = isoWeek(et.start);
    const wegzeit = (et.wegzeitStart ?? 0) + (et.wegzeitEnde ?? 0);
    const minutes = et.dauerMinuten + wegzeit;

    let tagMap = tagesTermineByMa.get(et.mitarbeiterId);
    if (!tagMap) {
      tagMap = new Map();
      tagesTermineByMa.set(et.mitarbeiterId, tagMap);
    }
    const arr = tagMap.get(tagKey) ?? [];
    arr.push({
      start: et.start,
      ende: et.ende,
      pos:
        et.patient.latitude != null && et.patient.longitude != null
          ? { lat: et.patient.latitude, lng: et.patient.longitude }
          : null,
    });
    tagMap.set(tagKey, arr);

    let wMap = wochenMinutenByMa.get(et.mitarbeiterId);
    if (!wMap) {
      wMap = new Map();
      wochenMinutenByMa.set(et.mitarbeiterId, wMap);
    }
    wMap.set(wochKey, (wMap.get(wochKey) ?? 0) + minutes);
  }

  // 7) Iteration: pro Termin Greedy + In-Batch-State-Update
  const result: AssignedTermin[] = [];
  let zugewiesen = 0;
  let klärung = 0;
  let konflikte = 0;

  for (const termin of sortedTermine) {
    const tagKey = isoDate(termin.date);
    const wochKey = isoWeek(termin.date);

    const candidates: ScoredCandidate[] = [];
    let fixedRejection: AssignedTermin["ablehnungsGrund"] | undefined;

    for (const m of maListe) {
      // — Hard-Filter Quali
      const maQualiIds = new Set(m.qualifikationen.map((q) => q.qualifikationId));
      const maRangMax = m.qualifikationen.reduce(
        (max, q) => Math.max(max, q.qualifikation.rang),
        0,
      );
      const fehlende = [...benötigteIds].filter((qid) => !maQualiIds.has(qid));
      if (fehlende.length > 0) {
        if (input.modus === "FIXED_MA") fixedRejection = "FIXED_MA_QUALI";
        continue;
      }

      // — Hard-Filter Blockung (gilt für den Tag dieses Termins)
      const blockedThisDay = m.blockungen.some(
        (b) => b.vonDatum <= termin.date && b.bisDatum >= termin.date,
      );
      if (blockedThisDay) {
        if (input.modus === "FIXED_MA") fixedRejection = "FIXED_MA_KONFLIKT";
        continue;
      }

      // — Hard-Filter Termin-Konflikt (DB + In-Batch)
      const tagesEintraege =
        tagesTermineByMa.get(m.id)?.get(tagKey) ?? [];
      const conflict = tagesEintraege.some(
        (s) => !(termin.endDate <= s.start || termin.date >= s.ende),
      );
      if (conflict) {
        if (input.modus === "FIXED_MA") fixedRejection = "FIXED_MA_KONFLIKT";
        continue;
      }

      // — Soft-Scores
      const istMin = wochenMinutenByMa.get(m.id)?.get(wochKey) ?? 0;
      const sollMin = m.anstellungsart.stunden * 60;
      const auslastungIst = (istMin + termin.dauerMinuten) / sollMin;

      const maPos: LatLng | null =
        m.latitude != null && m.longitude != null
          ? { lat: m.latitude, lng: m.longitude }
          : null;
      const mode = m.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";

      // Route-Score: Tagestour inkl. Vorhandene + dieser Termin
      let routeScore = 1;
      const sameDay = tagesEintraege;
      if (maPos && patientPos) {
        const allDay = [
          ...sameDay
            .filter((s) => s.pos != null)
            .map((s) => ({ start: s.start, ende: s.ende, pos: s.pos as LatLng })),
          { start: termin.date, ende: termin.endDate, pos: patientPos },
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
      }

      // Anfahrt-Schätzung
      let wegzeitAnfahrtSec = 0;
      if (maPos && patientPos) {
        wegzeitAnfahrtSec = estimateDurationSec(maPos, patientPos, mode);
      }
      const wegzeitMinAnfahrt = Math.round(wegzeitAnfahrtSec / 60);

      const kontCount = continuityCount.get(m.id) ?? 0;
      const letzteEinsätzeCount = noHistoryAtAll ? 4 : kontCount;
      const präferenz: ScoringInput["präferenz"] =
        präferenzMap.get(m.id) ?? "NEUTRAL";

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

      const notes: string[] = [];
      if (auslastungIst > 1) {
        notes.push(`Auslastung ${Math.round(auslastungIst * 100)} % — überbucht`);
      } else if (auslastungIst > 0.85) {
        notes.push(`Auslastung ${Math.round(auslastungIst * 100)} % — knapp`);
      }
      if (noHistoryAtAll) notes.push("Patient ohne Historie — Kontinuität neutral");
      if (!maPos || !patientPos) notes.push("Keine Geo-Daten — Route grob geschätzt");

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

    candidates.sort((a, b) => b.gesamt - a.gesamt);

    const top = candidates[0] ?? null;
    const alternativen = candidates.slice(1, 4);

    let entry: AssignedTermin;
    if (top) {
      entry = {
        isoKey: termin.isoKey,
        date: termin.date,
        endDate: termin.endDate,
        dauerMinuten: termin.dauerMinuten,
        vorschlag: top,
        alternativen,
      };
      zugewiesen++;
      // In-Batch-State updaten: dieser Termin geht „provisorisch" an Top-MA
      const tagMap = tagesTermineByMa.get(top.mitarbeiterId) ?? new Map();
      const arr = tagMap.get(tagKey) ?? [];
      arr.push({ start: termin.date, ende: termin.endDate, pos: patientPos });
      tagMap.set(tagKey, arr);
      tagesTermineByMa.set(top.mitarbeiterId, tagMap);

      const wMap = wochenMinutenByMa.get(top.mitarbeiterId) ?? new Map();
      wMap.set(wochKey, (wMap.get(wochKey) ?? 0) + termin.dauerMinuten);
      wochenMinutenByMa.set(top.mitarbeiterId, wMap);
    } else {
      const ablehnungsGrund: AssignedTermin["ablehnungsGrund"] =
        input.modus === "FIXED_MA"
          ? (fixedRejection ?? "FIXED_MA_KONFLIKT")
          : "KEIN_PASSENDER_MA";
      entry = {
        isoKey: termin.isoKey,
        date: termin.date,
        endDate: termin.endDate,
        dauerMinuten: termin.dauerMinuten,
        vorschlag: null,
        alternativen: [],
        ablehnungsGrund,
      };
      klärung++;
      if (ablehnungsGrund.includes("KONFLIKT")) konflikte++;
    }

    result.push(entry);
  }

  // Reihenfolge wie input (sortedTermine ist nach Datum sortiert — passt für Liste)
  // Aber falls Input nicht chronologisch war, restoren wir die Original-Reihenfolge:
  const originalOrder = new Map<string, number>();
  input.generierteTermine.forEach((t, i) => originalOrder.set(t.isoKey + t.date.toISOString(), i));
  result.sort(
    (a, b) =>
      (originalOrder.get(a.isoKey + a.date.toISOString()) ?? 0) -
      (originalOrder.get(b.isoKey + b.date.toISOString()) ?? 0),
  );

  return {
    termine: result,
    stats: {
      gesamt: result.length,
      zugewiesen,
      klärung,
      konflikte,
    },
  };
}

/* ───────────── Helpers ───────────── */

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function pad2(n: number): string {
  return n.toString().padStart(2, "0");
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
  const day = x.getDay();
  const diff = day === 0 ? 6 : day - 1;
  x.setDate(x.getDate() - diff);
  return x;
}
function endOfWeek(d: Date): Date {
  const x = startOfWeek(d);
  x.setDate(x.getDate() + 7);
  return x;
}
/** ISO-Wochen-Schlüssel z. B. „2026-W19" — vereinfacht über Mo-of-Week */
function isoWeek(d: Date): string {
  return isoDate(startOfWeek(d));
}

// Stille Suppressor für eslint
void ampelOf;
