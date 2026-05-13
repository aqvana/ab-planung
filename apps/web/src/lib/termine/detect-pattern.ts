/**
 * Pattern-Detection für „Termine erstellen"-Wizard.
 *
 * Eingabe: vergangene Termine eines Patienten.
 * Ausgabe: best-guess Pattern (Wochentage + Uhrzeit + Dauer + Intervall) + Confidence.
 */

import { isoDate, parseHHMM } from "@abp/core/date";

export type DetectedPattern = {
  wochentage: number[]; // 1=Mo … 7=So
  uhrzeit: string; // HH:MM
  dauerMinuten: number;
  intervallWochen: 1 | 2 | 4;
  confidence: 1 | 2 | 3; // 1 = wenig konsistent · 3 = sehr konsistent
  source: "DETECTED" | "FALLBACK";
  matchedCount: number; // wie viele Termine matchen das Pattern
  totalCount: number; // wie viele Termine wurden betrachtet
};

type TerminInput = {
  start: Date;
  dauerMinuten: number;
};

const FALLBACK: DetectedPattern = {
  wochentage: [1, 4], // Mo + Do
  uhrzeit: "10:00",
  dauerMinuten: 45,
  intervallWochen: 2,
  confidence: 1,
  source: "FALLBACK",
  matchedCount: 0,
  totalCount: 0,
};

/**
 * Erkennt das wahrscheinlichste Muster aus vergangenen Terminen.
 * Erwartet: chronologisch sortiert (älteste zuerst). Wird intern sortiert falls nicht.
 */
export function detectPattern(termine: TerminInput[]): DetectedPattern {
  if (termine.length < 4) {
    return {
      ...FALLBACK,
      totalCount: termine.length,
    };
  }

  const sorted = [...termine].sort((a, b) => a.start.getTime() - b.start.getTime());

  // Wochentag: 1=Mo … 7=So
  const dayCounts = new Map<number, number>();
  for (const t of sorted) {
    const d = t.start.getDay(); // 0=So, 1=Mo, ...
    const iso = d === 0 ? 7 : d;
    dayCounts.set(iso, (dayCounts.get(iso) ?? 0) + 1);
  }
  // Schwellwert: ein Wochentag „zählt" wenn er ≥25 % der Termine erfasst
  const threshold = Math.max(2, Math.ceil(sorted.length * 0.25));
  const wochentage = [...dayCounts.entries()]
    .filter(([, count]) => count >= threshold)
    .map(([dow]) => dow)
    .sort((a, b) => a - b);

  // Wenn kein Wochentag durchkommt: häufigster nehmen
  const effektiveWochentage =
    wochentage.length > 0
      ? wochentage
      : [
          [...dayCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1,
        ];

  // Uhrzeit: Median der Termine an den erkannten Wochentagen
  const matchingTimes = sorted
    .filter((t) => {
      const d = t.start.getDay();
      const iso = d === 0 ? 7 : d;
      return effektiveWochentage.includes(iso);
    })
    .map((t) => t.start.getHours() * 60 + t.start.getMinutes());
  const medianMin = median(matchingTimes);
  const uhrzeit = `${pad2(Math.floor(medianMin / 60))}:${pad2(medianMin % 60)}`;

  // Dauer: Median
  const durations = sorted.map((t) => t.dauerMinuten);
  const dauerMinuten = roundToStep(median(durations), 5);

  // Intervall: Median der Wochen-Abstände zwischen gleichen Wochentagen
  const gapsByDay: number[] = [];
  for (const dow of effektiveWochentage) {
    const sameDay = sorted.filter((t) => {
      const d = t.start.getDay();
      const iso = d === 0 ? 7 : d;
      return iso === dow;
    });
    for (let i = 1; i < sameDay.length; i++) {
      const prev = sameDay[i - 1];
      const curr = sameDay[i];
      if (!prev || !curr) continue;
      const days = (curr.start.getTime() - prev.start.getTime()) / 86400000;
      const weeks = Math.round(days / 7);
      if (weeks > 0 && weeks <= 8) gapsByDay.push(weeks);
    }
  }
  const medianGap = gapsByDay.length > 0 ? median(gapsByDay) : 1;
  const intervallWochen: 1 | 2 | 4 =
    medianGap <= 1 ? 1 : medianGap <= 2 ? 2 : 4;

  // Confidence: Anteil der Termine, die das volle Pattern erfüllen
  const { h: targetH, m: targetM } = parseHHMM(uhrzeit);
  const targetSlot = targetH * 60 + targetM;
  let matched = 0;
  for (const t of sorted) {
    const d = t.start.getDay();
    const iso = d === 0 ? 7 : d;
    if (!effektiveWochentage.includes(iso)) continue;
    const slot = t.start.getHours() * 60 + t.start.getMinutes();
    // ±30 Min toleranz für „match"
    if (Math.abs(slot - targetSlot) > 30) continue;
    // Dauer ±15 Min
    if (Math.abs(t.dauerMinuten - dauerMinuten) > 15) continue;
    matched++;
  }
  const matchRatio = matched / sorted.length;
  const confidence: 1 | 2 | 3 =
    matchRatio >= 0.8 ? 3 : matchRatio >= 0.6 ? 2 : 1;

  return {
    wochentage: effektiveWochentage,
    uhrzeit,
    dauerMinuten,
    intervallWochen,
    confidence,
    source: "DETECTED",
    matchedCount: matched,
    totalCount: sorted.length,
  };
}

/* ─ helpers ─ */

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  if (s.length % 2 === 0) return Math.round(((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2);
  return s[mid] ?? 0;
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function roundToStep(n: number, step: number): number {
  return Math.round(n / step) * step;
}

/**
 * Erzeugt eine kurze, menschen-lesbare Beschreibung eines Patterns.
 * z.B. "Mo + Do · 10:00 · 45 Min · alle 2 Wochen"
 */
export function patternDescription(p: DetectedPattern): string {
  const dayNames = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const days = p.wochentage.map((d) => dayNames[d]).filter(Boolean).join(" + ");
  const intervall =
    p.intervallWochen === 1
      ? "wöchentlich"
      : p.intervallWochen === 2
        ? "alle 2 Wochen"
        : "alle 4 Wochen";
  return `${days} · ${p.uhrzeit} · ${p.dauerMinuten} Min · ${intervall}`;
}

/** Tag der nächsten Generierung ab heute (aufgerundet auf Montag dieser Woche). */
export function defaultBeginn(): Date {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

/** +12 Wochen ab Beginn. */
export function defaultEnde(beginn: Date): Date {
  const d = new Date(beginn);
  d.setDate(d.getDate() + 84);
  return d;
}

export { isoDate };
