/**
 * Client-seitiger Termin-Generator für die Live-Vorschau im Wizard.
 * Berechnet die gleiche Liste wie der Server-Generator, aber ohne Server-Imports
 * und ohne Datenbank — nur aus dem aktuellen Form-State.
 */

export type ClientPreviewTermin = {
  date: Date;
  isoKey: string;
  timeLabel: string;
  dauerMinuten: number;
  weekday: number;
  isHoliday: boolean;
  /** ID des bestehenden Termins der WIRKLICH im Weg ist (andere Uhrzeit). */
  conflictsWith: string | null;
  /**
   * ID eines bestehenden Termins, der mit dem generierten Pattern (gleicher
   * Tag + Uhrzeit + Dauer) übereinstimmt. Dieser Termin würde silent geskippt
   * werden — es ist KEIN Konflikt, sondern „bereits vorhanden".
   */
  matchesExisting: string | null;
  skipped: boolean;
};

export type ClientPreviewResult = {
  termine: ClientPreviewTermin[];
  total: number;
  /** echte neue Termine, anlegbar */
  aktiv: number;
  /** Termine an Feiertagen (gesondert gezählt) */
  holidays: number;
  /** echte Konflikte mit ANDEREN bestehenden Terminen */
  conflicts: number;
  /** Termine die exakt einen bestehenden Pattern-Termin matchen */
  alreadyExists: number;
  skipped: number;
};

export function generateClientPreview(input: {
  pattern: {
    wochentage: number[];
    uhrzeit: string;
    dauerMinuten: number;
    intervallWochen: number;
  };
  beginnIso: string;
  endeIso: string;
  ausnahmen: Set<string>;
  feiertageSkippen: boolean;
  feiertageByIso: Map<string, string>;
  bestehende: { id: string; start: Date; ende: Date }[];
}): ClientPreviewResult {
  const { wochentage, uhrzeit, dauerMinuten, intervallWochen } = input.pattern;
  const beginn = new Date(`${input.beginnIso}T00:00:00`);
  const ende = new Date(`${input.endeIso}T23:59:59`);

  if (
    Number.isNaN(beginn.getTime()) ||
    Number.isNaN(ende.getTime()) ||
    beginn >= ende ||
    wochentage.length === 0
  ) {
    return {
      termine: [],
      total: 0,
      aktiv: 0,
      holidays: 0,
      conflicts: 0,
      alreadyExists: 0,
      skipped: 0,
    };
  }

  const [hh, mm] = uhrzeit.split(":").map(Number) as [number, number];

  // Wir starten am Wochenanfang (Montag) der ersten Woche, die mit beginn überlappt.
  const cursor = new Date(beginn);
  cursor.setHours(0, 0, 0, 0);
  const weekday = ((cursor.getDay() + 6) % 7) + 1; // 1=Mo … 7=So
  cursor.setDate(cursor.getDate() - (weekday - 1));

  const out: ClientPreviewTermin[] = [];
  const existingByIso = indexExisting(input.bestehende);

  // Defensiv: max 365 Iterationen
  for (let iter = 0; iter < 365 && cursor <= ende; iter++) {
    for (let dow = 1; dow <= 7; dow++) {
      if (!wochentage.includes(dow)) continue;
      const day = new Date(cursor);
      day.setDate(day.getDate() + (dow - 1));
      if (day < beginn || day > ende) continue;
      const iso = isoDate(day);
      const isHoliday = input.feiertageByIso.has(iso);
      if (input.feiertageSkippen && isHoliday) continue;

      const start = new Date(day);
      start.setHours(hh, mm, 0, 0);
      const endTime = new Date(start.getTime() + dauerMinuten * 60_000);

      // Bestehende Termine am selben Tag durchsehen.
      // Unterscheide:
      //   1. "matchesExisting" = exakter Pattern-Match (gleicher Start, gleiche Dauer)
      //      → wird silent ignoriert, kein Konflikt
      //   2. "conflictsWith" = anderer Termin überlappt zeitlich
      //      → echter Blocker, User muss handeln
      const sameDay = existingByIso.get(iso) ?? [];
      let matchesExisting: string | null = null;
      let conflictsWith: string | null = null;
      for (const e of sameDay) {
        // Exact-Match: Start innerhalb von 5 Min, Endzeit ebenfalls
        const startDelta = Math.abs(e.start.getTime() - start.getTime());
        const endDelta = Math.abs(e.ende.getTime() - endTime.getTime());
        if (startDelta <= 5 * 60_000 && endDelta <= 5 * 60_000) {
          matchesExisting = e.id;
          break;
        }
        // Echter Konflikt: Zeitüberlappung, aber kein Match
        if (!(endTime <= e.start || start >= e.ende)) {
          conflictsWith = e.id;
        }
      }

      const skipped = input.ausnahmen.has(iso);

      out.push({
        date: start,
        isoKey: iso,
        timeLabel: `${pad2(hh)}:${pad2(mm)}`,
        dauerMinuten,
        weekday: dow,
        isHoliday,
        conflictsWith,
        matchesExisting,
        skipped,
      });
    }
    cursor.setDate(cursor.getDate() + 7 * intervallWochen);
  }

  let holidays = 0;
  let conflicts = 0;
  let alreadyExists = 0;
  let skipped = 0;
  let aktiv = 0;
  for (const t of out) {
    if (t.isHoliday) holidays++;
    if (t.matchesExisting) alreadyExists++;
    else if (t.conflictsWith) conflicts++;
    if (t.skipped) skipped++;
    if (!t.skipped && !t.conflictsWith && !t.matchesExisting) aktiv++;
  }

  return {
    termine: out,
    total: out.length,
    aktiv,
    holidays,
    conflicts,
    alreadyExists,
    skipped,
  };
}

function indexExisting(arr: { id: string; start: Date; ende: Date }[]) {
  const m = new Map<string, { id: string; start: Date; ende: Date }[]>();
  for (const t of arr) {
    const k = isoDate(t.start);
    const list = m.get(k) ?? [];
    list.push(t);
    m.set(k, list);
  }
  return m;
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}
