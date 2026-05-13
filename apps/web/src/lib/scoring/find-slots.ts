/**
 * Slot-Finder für „Termin verschieben"-Drawer.
 *
 * Sucht in einem Zeitraum (±Tage, ±Stunden) nach den besten alternativen
 * (Datum, Uhrzeit, MA)-Kombinationen. Greedy mit Stabilitäts-Boost: gleicher
 * MA, gleicher Wochentag, gleiche Uhrzeit werden bevorzugt.
 *
 * Wiederverwendung: nutzt dieselben Pure-Functions aus `@abp/core` wie
 * `analyseTermin` und `simulateBulkAssign`.
 *
 * Server-side only (liest DB).
 */

import { getTenantDb } from "@/lib/tenant";
import {
  computeScore,
  estimateDurationSec,
  scoreRouteAgainstLimits,
  type LatLng,
  type ScoreWeights,
  type ScoringInput,
} from "@abp/core";
import {
  feiertagsSet,
  bundeslandForTenant,
} from "@abp/core/feiertage";

const RANG_MAX = 5;

export type RescheduleSlot = {
  start: Date;
  ende: Date;
  mitarbeiterId: string;
  mitarbeiterName: string;
  gesamt: number; // 0..1 (inkl. Stabilitäts-Boost)
  gesamtRaw: number; // ohne Stabilitäts-Boost (für Debug)
  ampel: "GRUEN" | "GELB" | "ROT";
  breakdown: {
    route: number;
    kontinuität: number;
    auslastung: number;
    qualiMatch: number;
    präferenz: number;
  };
  wegzeitMinutenAnfahrt: number;
  delta: {
    tageVerschiebung: number;
    minutenVerschiebung: number;
    wegzeitDeltaMin: number;
    maGewechselt: boolean;
    selberWochentag: boolean;
    selbeUhrzeit: boolean;
  };
  notes: string[];
};

export type CurrentMaBlockung = {
  vonDatum: string; // ISO date
  bisDatum: string;
  grund: string;
  notiz: string | null;
};

export type FindRescheduleResult = {
  slots: RescheduleSlot[];
  /** Blockungen des aktuell zugewiesenen MA in der Such-Spanne. */
  currentMaBlockungen: CurrentMaBlockung[];
  /** Name des aktuellen MA (für UI-Banner). */
  currentMaName: string | null;
};

export type FindRescheduleOptions = {
  suchRangeTage?: number; // default 14
  bevorzugSelbenMa?: boolean; // default true
  bevorzugSelbeUhrzeit?: boolean; // default true
  bevorzugSelbenWochentag?: boolean; // default true
  topN?: number; // default 5
  skipFeiertage?: boolean; // default true
};

export async function findRescheduleSlots(
  tenantSlug: string,
  terminId: string,
  options?: FindRescheduleOptions,
): Promise<FindRescheduleResult> {
  const opts: Required<FindRescheduleOptions> = {
    suchRangeTage: options?.suchRangeTage ?? 14,
    bevorzugSelbenMa: options?.bevorzugSelbenMa ?? true,
    bevorzugSelbeUhrzeit: options?.bevorzugSelbeUhrzeit ?? true,
    bevorzugSelbenWochentag: options?.bevorzugSelbenWochentag ?? true,
    topN: options?.topN ?? 5,
    skipFeiertage: options?.skipFeiertage ?? true,
  };

  const db = await getTenantDb(tenantSlug);

  // 1) Termin + Patient + benötigte Qualis + Präferenzen
  const termin = await db.termin.findUnique({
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
  if (!termin) throw new Error(`Termin ${terminId} nicht gefunden`);

  const orig = {
    start: termin.start,
    ende: termin.ende,
    dauerMinuten: termin.dauerMinuten,
    mitarbeiterId: termin.mitarbeiterId,
    weekday: ((termin.start.getDay() + 6) % 7) + 1, // 1=Mo .. 7=So
    minutesOfDay: termin.start.getHours() * 60 + termin.start.getMinutes(),
    wegzeitMinAktuell: (termin.wegzeitStart ?? 0) + (termin.wegzeitEnde ?? 0),
  };

  // 2) ScoringConfig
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

  // 3) Search-Range
  const searchStart = new Date(orig.start);
  searchStart.setDate(searchStart.getDate() - opts.suchRangeTage);
  searchStart.setHours(0, 0, 0, 0);
  const searchEnd = new Date(orig.start);
  searchEnd.setDate(searchEnd.getDate() + opts.suchRangeTage);
  searchEnd.setHours(23, 59, 59, 999);

  // 4) MA + Quali + Anstellungsart + Blockungen im Suchzeitraum
  const aktive = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    include: {
      qualifikationen: { include: { qualifikation: true } },
      anstellungsart: true,
      blockungen: {
        where: {
          vonDatum: { lte: searchEnd },
          bisDatum: { gte: searchStart },
        },
      },
    },
  });

  // 5) Bestehende Termine aller MA im Suchzeitraum (für Konflikt + Tagestour-Score)
  const existing = await db.termin.findMany({
    where: {
      mitarbeiterId: { not: null },
      start: { gte: weekStartOf(searchStart), lt: weekEndOf(searchEnd) },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
      NOT: { id: terminId }, // den zu verschiebenden Termin ausklammern!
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

  // Index: tagesTermine[ma][isoDate] = Liste, wochenMinuten[ma][isoWeek] = Summe
  type TagesEintrag = { start: Date; ende: Date; pos: LatLng | null };
  const tagesTermineByMa = new Map<string, Map<string, TagesEintrag[]>>();
  const wochenMinutenByMa = new Map<string, Map<string, number>>();
  for (const et of existing) {
    if (!et.mitarbeiterId) continue;
    const tagKey = isoDate(et.start);
    const wochKey = isoWeek(et.start);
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
    const minutes = et.dauerMinuten + (et.wegzeitStart ?? 0) + (et.wegzeitEnde ?? 0);
    wMap.set(wochKey, (wMap.get(wochKey) ?? 0) + minutes);
  }

  // 6) Kontinuitäts-Counts (Patient × MA, letzte 28 Tage vor Orig-Datum)
  const continuityWindow = new Date(orig.start.getTime() - 28 * 86400000);
  const recentMatches = await db.termin.findMany({
    where: {
      patientId: termin.patientId,
      start: { gte: continuityWindow, lt: orig.start },
      mitarbeiterId: { not: null },
      status: { in: ["DURCHGEFUEHRT", "EINGEPLANT", "MITARBEITER_ZUGEWIESEN"] },
      NOT: { id: terminId },
    },
    select: { mitarbeiterId: true },
  });
  const continuityCount = new Map<string, number>();
  for (const r of recentMatches) {
    if (!r.mitarbeiterId) continue;
    continuityCount.set(r.mitarbeiterId, (continuityCount.get(r.mitarbeiterId) ?? 0) + 1);
  }
  const noHistoryAtAll = recentMatches.length === 0;

  // 7) Patient-Quali + Präferenzen + Position
  const benötigteIds = new Set(
    termin.patient.benötigteQualis.map((q) => q.qualifikationId),
  );
  const benötigterRangMax = termin.patient.benötigteQualis.reduce(
    (max, q) => Math.max(max, q.qualifikation.rang),
    0,
  );
  const patientPos: LatLng | null =
    termin.patient.latitude != null && termin.patient.longitude != null
      ? { lat: termin.patient.latitude, lng: termin.patient.longitude }
      : null;
  const präferenzMap = new Map<string, "BEVORZUGT" | "ABLEHNEND">();
  for (const p of termin.patient.präferenzen) {
    präferenzMap.set(p.mitarbeiterId, p.art);
  }

  // 8) Feiertage skippen?
  const feiertage = opts.skipFeiertage
    ? feiertagsSet(bundeslandForTenant(tenantSlug))
    : new Set<string>();

  // 9) Kandidaten generieren
  // — Datum-Kandidaten: Original ± suchRangeTage, nur Mo–Fr, ohne Feiertage,
  //   Original-Datum auch dabei (wenn anderer MA / andere Uhrzeit gewollt)
  const dateCandidates: Date[] = [];
  for (let dayDelta = -opts.suchRangeTage; dayDelta <= opts.suchRangeTage; dayDelta++) {
    const d = new Date(orig.start);
    d.setDate(d.getDate() + dayDelta);
    d.setHours(0, 0, 0, 0);
    // Vergangenheits-Schutz: nicht in die Vergangenheit
    const todayMid = new Date();
    todayMid.setHours(0, 0, 0, 0);
    if (d < todayMid) continue;
    // Mo-Fr (1..5)
    const dow = d.getDay();
    if (dow === 0 || dow === 6) continue;
    // Feiertag-Skip
    if (feiertage.has(isoDate(d))) continue;
    dateCandidates.push(d);
  }

  // — Uhrzeit-Kandidaten: ±2 Stunden in 15-min-Schritten
  const minuteOffsets: number[] = [];
  for (let delta = -120; delta <= 120; delta += 15) minuteOffsets.push(delta);

  // 10) Iteration: pro Kombi (Datum, MA, Uhrzeit-Offset) Hard-Filter + Score
  const slots: RescheduleSlot[] = [];

  for (const d of dateCandidates) {
    const tagKey = isoDate(d);
    const wochKey = isoWeek(d);

    for (const ma of aktive) {
      // — Hard-Filter Quali (statisch pro MA, optimieren wir trotzdem nicht extra)
      const maQualiIds = new Set(ma.qualifikationen.map((q) => q.qualifikationId));
      const maRangMax = ma.qualifikationen.reduce(
        (max, q) => Math.max(max, q.qualifikation.rang),
        0,
      );
      const fehlende = [...benötigteIds].filter((qid) => !maQualiIds.has(qid));
      if (fehlende.length > 0) continue;

      // — Hard-Filter Blockung (Datum-spezifisch)
      const blockedThisDay = ma.blockungen.some(
        (b) => b.vonDatum <= d && b.bisDatum >= d,
      );
      if (blockedThisDay) continue;

      const tagesEintraege = tagesTermineByMa.get(ma.id)?.get(tagKey) ?? [];

      for (const offset of minuteOffsets) {
        const slotStart = new Date(d);
        slotStart.setHours(
          Math.floor(orig.minutesOfDay / 60),
          orig.minutesOfDay % 60,
          0,
          0,
        );
        slotStart.setMinutes(slotStart.getMinutes() + offset);
        // Sanity: nicht vor 06:00 oder nach 21:00
        const hh = slotStart.getHours();
        if (hh < 6 || hh >= 21) continue;

        const slotEnde = new Date(slotStart.getTime() + orig.dauerMinuten * 60_000);

        // — Hard-Filter Konflikt mit DB-Terminen des MA (Original ist NICHT in
        //   tagesEintraege, weil wir den zu verschiebenden Termin ausgeklammert haben)
        const conflict = tagesEintraege.some(
          (s) => !(slotEnde <= s.start || slotStart >= s.ende),
        );
        if (conflict) continue;

        // — Soft-Score
        const sollMin = ma.anstellungsart.stunden * 60;
        const istMin = wochenMinutenByMa.get(ma.id)?.get(wochKey) ?? 0;
        const auslastungIst = (istMin + orig.dauerMinuten) / sollMin;

        const maPos: LatLng | null =
          ma.latitude != null && ma.longitude != null
            ? { lat: ma.latitude, lng: ma.longitude }
            : null;
        const mode = ma.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";

        // Route-Score
        let routeScore = 1;
        if (maPos && patientPos) {
          const allDay = [
            ...tagesEintraege
              .filter((s) => s.pos != null)
              .map((s) => ({ start: s.start, ende: s.ende, pos: s.pos as LatLng })),
            { start: slotStart, ende: slotEnde, pos: patientPos },
          ].sort((a, b) => a.start.getTime() - b.start.getTime());

          if (allDay.length > 0) {
            const homeToFirst = {
              durationSec: estimateDurationSec(maPos, allDay[0]!.pos, mode),
            };
            const lastToHome = {
              durationSec: estimateDurationSec(
                allDay[allDay.length - 1]!.pos,
                maPos,
                mode,
              ),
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

        let wegzeitAnfahrtSec = 0;
        if (maPos && patientPos) {
          wegzeitAnfahrtSec = estimateDurationSec(maPos, patientPos, mode);
        }
        const wegzeitMinAnfahrt = Math.round(wegzeitAnfahrtSec / 60);

        const kontCount = continuityCount.get(ma.id) ?? 0;
        const letzteEinsätzeCount = noHistoryAtAll ? 4 : kontCount;
        const präferenz: ScoringInput["präferenz"] =
          präferenzMap.get(ma.id) ?? "NEUTRAL";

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

        // Stabilitäts-Boost
        const slotWeekday = ((slotStart.getDay() + 6) % 7) + 1;
        const selberMa = ma.id === orig.mitarbeiterId;
        const selberWochentag = slotWeekday === orig.weekday;
        const selbeUhrzeit = Math.abs(offset) <= 30;
        let boost = 0;
        if (opts.bevorzugSelbenMa && selberMa) boost += 0.08;
        if (opts.bevorzugSelbenWochentag && selberWochentag) boost += 0.04;
        if (opts.bevorzugSelbeUhrzeit && selbeUhrzeit) boost += 0.04;
        const gesamtMitBoost = Math.min(1, scored.gesamt + boost);

        // Delta (Vergleich mit Original)
        const tageVerschiebung = Math.round(
          (slotStart.getTime() - orig.start.getTime()) / 86400000,
        );
        const minutenVerschiebung = offset;
        const wegzeitDeltaMin = wegzeitMinAnfahrt - orig.wegzeitMinAktuell;

        const notes: string[] = [];
        if (auslastungIst > 1) {
          notes.push(`Auslastung ${Math.round(auslastungIst * 100)} % — überbucht`);
        } else if (auslastungIst > 0.85) {
          notes.push(`Auslastung ${Math.round(auslastungIst * 100)} % — knapp`);
        }
        if (!maPos || !patientPos) notes.push("Keine Geo-Daten — Route grob geschätzt");
        if (noHistoryAtAll) notes.push("Patient ohne Historie — Kontinuität neutral");

        slots.push({
          start: slotStart,
          ende: slotEnde,
          mitarbeiterId: ma.id,
          mitarbeiterName: `${ma.vorname} ${ma.nachname}`,
          gesamt: gesamtMitBoost,
          gesamtRaw: scored.gesamt,
          ampel: scored.ampel,
          breakdown: scored.breakdown,
          wegzeitMinutenAnfahrt: wegzeitMinAnfahrt,
          delta: {
            tageVerschiebung,
            minutenVerschiebung,
            wegzeitDeltaMin,
            maGewechselt: !selberMa,
            selberWochentag,
            selbeUhrzeit,
          },
          notes,
        });
      }
    }
  }

  // 11) Diversifizierte Top-N-Auswahl in 3 Phasen.
  slots.sort((a, b) => b.gesamt - a.gesamt);

  // Phase 1: max 1 Slot pro Tag. Stellt sicher, dass die Top-N über
  // verschiedene Kalendertage verteilt sind. Das ist der wichtigste Fix
  // gegen „alle 5 Vorschläge am selben Tag".
  const out: RescheduleSlot[] = [];
  const usedDays = new Set<string>();
  const usedFingerprints = new Set<string>(); // dayKey + maId + Uhrzeit
  for (const s of slots) {
    if (out.length >= opts.topN) break;
    const dayKey = isoDate(s.start);
    if (usedDays.has(dayKey)) continue;
    usedDays.add(dayKey);
    usedFingerprints.add(slotFingerprint(s));
    out.push(s);
  }

  // Phase 2: MA-Diversität-Reserve. Wenn alle Top-N denselben MA haben und
  // es noch genug Kandidaten gibt, ersetze den schlechtesten durch den
  // besten alternativen MA-Slot (gleicher Tag erlaubt, neuer MA).
  if (out.length >= 2) {
    const dominantMa = out[0]!.mitarbeiterId;
    const allSameMa = out.every((s) => s.mitarbeiterId === dominantMa);
    if (allSameMa) {
      const altSlot = slots.find(
        (s) => s.mitarbeiterId !== dominantMa && !usedFingerprints.has(slotFingerprint(s)),
      );
      if (altSlot) {
        // Schlechtesten der bisherigen Auswahl ersetzen
        out.pop();
        out.push(altSlot);
        usedFingerprints.add(slotFingerprint(altSlot));
        // Re-sort
        out.sort((a, b) => b.gesamt - a.gesamt);
      }
    }
  }

  // Phase 3: Wenn weniger Tage in der Spanne anlegbar als topN, fülle mit
  // zweitbestem Slot pro Tag auf (max 2 pro Tag insgesamt).
  if (out.length < opts.topN) {
    const dayCounts = new Map<string, number>();
    for (const s of out) {
      dayCounts.set(isoDate(s.start), 1);
    }
    for (const s of slots) {
      if (out.length >= opts.topN) break;
      if (usedFingerprints.has(slotFingerprint(s))) continue;
      const dayKey = isoDate(s.start);
      const count = dayCounts.get(dayKey) ?? 0;
      if (count >= 2) continue;
      dayCounts.set(dayKey, count + 1);
      usedFingerprints.add(slotFingerprint(s));
      out.push(s);
    }
    // Re-sort nach Score
    out.sort((a, b) => b.gesamt - a.gesamt);
  }

  // 12) Sammle Blockungen des aktuell zugewiesenen MA in der Such-Spanne
  //     (für UI-Banner „MA krank — Vorschläge berücksichtigen das").
  const currentMaBlockungen: CurrentMaBlockung[] = [];
  let currentMaName: string | null = null;
  if (orig.mitarbeiterId) {
    const currentMa = aktive.find((m) => m.id === orig.mitarbeiterId);
    if (currentMa) {
      currentMaName = `${currentMa.vorname} ${currentMa.nachname}`;
      for (const b of currentMa.blockungen) {
        // nur Blockungen innerhalb der Suchspanne anzeigen
        if (b.bisDatum < searchStart || b.vonDatum > searchEnd) continue;
        currentMaBlockungen.push({
          vonDatum: isoDate(b.vonDatum),
          bisDatum: isoDate(b.bisDatum),
          grund: String(b.grund),
          notiz: b.notiz,
        });
      }
    }
  }

  return {
    slots: out,
    currentMaBlockungen,
    currentMaName,
  };
}

function slotFingerprint(s: RescheduleSlot): string {
  return `${isoDate(s.start)}T${pad2(s.start.getHours())}:${pad2(s.start.getMinutes())}_${s.mitarbeiterId}`;
}

/* ───── Helpers ───── */

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}
function weekStartOf(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? 6 : day - 1;
  x.setDate(x.getDate() - diff);
  return x;
}
function weekEndOf(d: Date): Date {
  const x = weekStartOf(d);
  x.setDate(x.getDate() + 7);
  return x;
}
function isoWeek(d: Date): string {
  return isoDate(weekStartOf(d));
}
