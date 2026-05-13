"use client";

import { useEffect, useRef } from "react";

/**
 * BackgroundAnalyser — ruft im Hintergrund die auto-analyse-Route auf,
 * solange noch nicht-bewertete Termine in der Warteschlange sind.
 *
 * Strategie:
 *   - 5 Sekunden nach dem Mount der erste Aufruf (Seite darf erst fertig laden)
 *   - Solange mehr Arbeit existiert: alle 8 Sekunden weiter pollen
 *   - Wenn der Server "more: false" meldet: zur Schoner-Frequenz wechseln
 *     (alle 2 Minuten) — falls neue Termine angelegt wurden, die ebenfalls
 *     bewertet werden müssen
 *   - Bei Fehlern: kurze Pause, dann weiter; nicht abbrechen
 *
 * Renderlos — die Komponente hat KEINE sichtbare UI. Sie läuft passiv im
 * Hintergrund jeder Planer-/Owner-Seite und bewertet stillschweigend.
 */

const FIRST_DELAY_MS = 5_000;
const ACTIVE_INTERVAL_MS = 8_000;
const IDLE_INTERVAL_MS = 120_000;
const ERROR_BACKOFF_MS = 30_000;

export function BackgroundAnalyser() {
  const aliveRef = useRef(true);
  const inFlightRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    aliveRef.current = true;

    async function tick() {
      if (!aliveRef.current || inFlightRef.current) return;
      inFlightRef.current = true;
      let nextDelayMs = IDLE_INTERVAL_MS;
      try {
        const res = await fetch("/api/scoring/auto-analyse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // damit Browser den Tab nicht wegen Inaktivität blockt
          keepalive: false,
          cache: "no-store",
        });
        if (!res.ok) {
          nextDelayMs = ERROR_BACKOFF_MS;
        } else {
          const data = (await res.json()) as {
            more?: boolean;
            remaining?: number;
          };
          nextDelayMs = data.more ? ACTIVE_INTERVAL_MS : IDLE_INTERVAL_MS;
        }
      } catch {
        nextDelayMs = ERROR_BACKOFF_MS;
      } finally {
        inFlightRef.current = false;
        if (aliveRef.current) {
          timerRef.current = setTimeout(tick, nextDelayMs);
        }
      }
    }

    timerRef.current = setTimeout(tick, FIRST_DELAY_MS);

    return () => {
      aliveRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return null;
}
