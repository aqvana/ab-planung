/**
 * Termin-Generator für „Termine erstellen"-Wizard.
 *
 * Erzeugt Termin-Vorschläge aus Pattern + Zeitraum + Ausnahmen.
 * Erkennt Konflikte mit bestehenden Terminen.
 */

import { generateSerieDates, combineDate, isoDate } from "@abp/core/date";
import {
  feiertageFürBundesland,
  bundeslandForTenant,
  type Bundesland,
} from "@abp/core/feiertage";

export type GeneratedTermin = {
  date: Date; // Termin-Start (mit Uhrzeit)
  endDate: Date;
  isoKey: string; // YYYY-MM-DD
  weekday: number; // 1=Mo … 7=So
  isHoliday: boolean;
  holidayName?: string;
  conflictsWith?: string; // Existing Termin-ID
  skipped: boolean; // manuell auf Skip gesetzt
};

export type ExistingTermin = {
  id: string;
  start: Date;
  ende: Date;
  status: string;
};

export type GenerateInput = {
  pattern: {
    wochentage: number[];
    uhrzeit: string; // HH:MM
    dauerMinuten: number;
    intervallWochen: number;
  };
  zeitraum: { beginn: Date; ende: Date };
  ausnahmen: Set<string>; // isoKey YYYY-MM-DD die geskipped werden sollen
  feiertageSkippen: boolean; // Feiertage gar nicht generieren
  tenantSlug: string;
  bestehendeTermine: ExistingTermin[];
};

export type GenerateResult = {
  termine: GeneratedTermin[];
  stats: {
    total: number;
    aktiv: number; // tatsächlich anlegbar (nicht geskipped, nicht konflikt, ggf. nicht Feiertag)
    skipped: number;
    holidays: number;
    conflicts: number;
  };
  feiertage: Map<string, string>; // isoKey → name
};

export function generateTermine(input: GenerateInput): GenerateResult {
  const bl = bundeslandForTenant(input.tenantSlug);
  const feiertageMap = buildFeiertageMap(bl);
  const feiertageIso = new Set(feiertageMap.keys());

  // Bestehende Termine pro Tag indizieren (für Konflikt-Detection)
  const existingByIso = new Map<string, ExistingTermin[]>();
  for (const t of input.bestehendeTermine) {
    const key = isoDate(t.start);
    const arr = existingByIso.get(key) ?? [];
    arr.push(t);
    existingByIso.set(key, arr);
  }

  const rawDates = generateSerieDates({
    beginn: input.zeitraum.beginn,
    ende: input.zeitraum.ende,
    intervallWochen: input.pattern.intervallWochen,
    wochentage: input.pattern.wochentage,
    feiertage: input.feiertageSkippen ? feiertageIso : undefined,
  });

  const termine: GeneratedTermin[] = [];
  let holidays = 0;
  let conflicts = 0;
  let skipped = 0;

  for (const r of rawDates) {
    // generateSerieDates skippt Feiertage NUR wenn feiertage übergeben — bei
    // feiertageSkippen=false bekommen wir trotzdem die Date, müssen aber das
    // isHoliday-Flag selbst setzen.
    const isoKey = isoDate(r.date);
    const isHoliday = feiertageIso.has(isoKey);
    if (input.feiertageSkippen && isHoliday) continue; // bereits gefiltert, defensiv

    const start = combineDate(r.date, input.pattern.uhrzeit);
    const endDate = new Date(start.getTime() + input.pattern.dauerMinuten * 60_000);
    const weekday = ((start.getDay() + 6) % 7) + 1;

    // Konflikt: bestehender Termin am selben Tag mit zeitlicher Überlappung
    const existingOnDay = existingByIso.get(isoKey) ?? [];
    const conflict = existingOnDay.find((e) => {
      return !(endDate <= e.start || start >= e.ende);
    });

    const manuallySkipped = input.ausnahmen.has(isoKey);
    if (manuallySkipped) skipped++;
    if (isHoliday) holidays++;
    if (conflict) conflicts++;

    termine.push({
      date: start,
      endDate,
      isoKey,
      weekday,
      isHoliday,
      holidayName: feiertageMap.get(isoKey),
      conflictsWith: conflict?.id,
      skipped: manuallySkipped,
    });
  }

  const aktiv = termine.filter(
    (t) => !t.skipped && !t.conflictsWith && (!t.isHoliday || !input.feiertageSkippen),
  ).length;

  return {
    termine,
    stats: {
      total: termine.length,
      aktiv,
      skipped,
      holidays,
      conflicts,
    },
    feiertage: feiertageMap,
  };
}

function buildFeiertageMap(bl: Bundesland): Map<string, string> {
  const map = new Map<string, string>();
  for (const f of feiertageFürBundesland(bl)) {
    map.set(f.date, f.name);
  }
  return map;
}
