import { addDays, addWeeks, getDay, format, parseISO, startOfWeek, endOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { fromZonedTime, toZonedTime } from "date-fns-tz";

export const TZ_BERLIN = "Europe/Berlin";

/** Sa=6, So=0 → true */
export function isWeekend(date: Date): boolean {
  const d = getDay(date);
  return d === 0 || d === 6;
}

/** Verschiebt einen Termin auf nächsten Mo-Fr (Wochenende → Mo). */
export function nextWeekday(date: Date): Date {
  let d = date;
  while (isWeekend(d)) d = addDays(d, 1);
  return d;
}

export function weekRange(date: Date): { start: Date; end: Date } {
  return {
    start: startOfWeek(date, { weekStartsOn: 1, locale: de }),
    end: endOfWeek(date, { weekStartsOn: 1, locale: de }),
  };
}

/** Erzeugt alle Termin-Daten einer Multi-Tag-Serie. Wochentage: 1=Mo … 7=So */
export function generateSerieDates(opts: {
  beginn: Date;
  ende: Date;
  intervallWochen: number;
  wochentage: number[];
  feiertage?: Set<string>; // ISO yyyy-mm-dd
}): { date: Date; fallsOnFeiertag: boolean }[] {
  // Vergleiche auf ISO-Day-String, sonst stiftet Zeitzone Chaos.
  const beginnIso = format(opts.beginn, "yyyy-MM-dd");
  const endeIso = format(opts.ende, "yyyy-MM-dd");
  const out: { date: Date; fallsOnFeiertag: boolean }[] = [];
  const targets = new Set(opts.wochentage);
  let cursor = startOfWeek(opts.beginn, { weekStartsOn: 1, locale: de });
  while (format(cursor, "yyyy-MM-dd") <= endeIso) {
    for (let dow = 1; dow <= 7; dow++) {
      if (!targets.has(dow)) continue;
      const day = addDays(cursor, dow - 1);
      const dayIso = format(day, "yyyy-MM-dd");
      if (dayIso < beginnIso || dayIso > endeIso) continue;
      if (isWeekend(day)) continue;
      const fallsOnFeiertag = opts.feiertage?.has(dayIso) ?? false;
      out.push({ date: day, fallsOnFeiertag });
    }
    cursor = addWeeks(cursor, opts.intervallWochen);
  }
  return out;
}

export function toBerlin(date: Date): Date {
  return toZonedTime(date, TZ_BERLIN);
}

export function fromBerlin(date: Date): Date {
  return fromZonedTime(date, TZ_BERLIN);
}

export function isoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function parseHHMM(s: string): { h: number; m: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!match) throw new Error(`Invalid HH:MM: ${s}`);
  return { h: Number(match[1]), m: Number(match[2]) };
}

export function combineDate(date: Date, hhmm: string): Date {
  const { h, m } = parseHHMM(hhmm);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d;
}

export { parseISO, format, addDays, addWeeks };
