"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Robustes Number-Input mit −/+ Buttons.
 *
 * Verhalten:
 * - Uncontrolled-while-typing: lokaler String-State puffert die Tastatureingabe,
 *   damit der Wert mitten im Tippen nicht zurückspringt (z.B. von 12 auf 45).
 * - Controlled-on-commit: erst bei onBlur oder Enter wird parseInt + clamp([min,max])
 *   + snap-to-step ausgeführt und via `onCommit` rausgepusht.
 * - − / + Buttons clampen direkt und committen ohne Umweg.
 * - useEffect synchronisiert mit `value` von außen — aber NICHT während aktivem
 *   Fokus (sonst overschreibt der Parent den gerade eingetippten String).
 * - `type="text"` mit `inputMode="numeric"` statt `type="number"` — vermeidet
 *   Browser-spezifische Step-Validation und Cursor-Springen, gleicher
 *   Number-Keyboard-Trigger auf Mobile.
 */
export type NumberStepperProps = {
  value: number;
  onCommit: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Wert wenn Input leer / ungültig bei Commit. Default = min ?? 0. */
  fallback?: number;
  className?: string;
  ariaLabel?: string;
  /** Style für das Input-Feld selbst. */
  inputStyle?: CSSProperties;
  /** Style für den Wrapper um −/Input/+. */
  wrapperStyle?: CSSProperties;
};

function clamp(v: number, min: number, max: number): number {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

function snapToStep(v: number, step: number, min: number): number {
  if (step <= 1) return Math.round(v);
  // Snap to nearest multiple of `step`, relativ zu `min` als Anker
  const offset = v - min;
  const snapped = Math.round(offset / step) * step;
  return min + snapped;
}

export function NumberStepper({
  value,
  onCommit,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  fallback,
  className,
  ariaLabel,
  inputStyle,
  wrapperStyle,
}: NumberStepperProps) {
  const [draft, setDraft] = useState<string>(String(value));
  const focusedRef = useRef(false);

  // Externe value-Änderung übernehmen — aber NICHT während aktivem Fokus
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(value));
    }
  }, [value]);

  const fb = fallback ?? min;

  function commit(rawText: string): void {
    const cleaned = rawText.trim().replace(/[^\d-]/g, "");
    let n: number;
    if (cleaned === "" || cleaned === "-") {
      n = fb;
    } else {
      const parsed = parseInt(cleaned, 10);
      n = Number.isFinite(parsed) ? parsed : fb;
    }
    n = clamp(n, min, max);
    n = snapToStep(n, step, min);
    n = clamp(n, min, max); // nach snap nochmal klemmen falls overshoot
    setDraft(String(n));
    if (n !== value) onCommit(n);
  }

  function stepValue(delta: number): void {
    const base = clamp(value, min, max);
    const next = clamp(base + delta, min, max);
    const snapped = snapToStep(next, step, min);
    const clamped = clamp(snapped, min, max);
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  }

  return (
    <div
      className={className}
      style={{ display: "flex", gap: 4, ...wrapperStyle }}
    >
      <button
        type="button"
        className="btn-ghost btn-sm"
        style={{ width: 32, padding: 0 }}
        aria-label="Wert verringern"
        onClick={() => stepValue(-step)}
        disabled={value <= min}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        className="input font-mono"
        style={{ textAlign: "center", ...inputStyle }}
        value={draft}
        aria-label={ariaLabel}
        onFocus={(e) => {
          focusedRef.current = true;
          // Selektiere alles bei Fokus — vermeidet das "in den Wert reintippen"-Problem
          e.currentTarget.select();
        }}
        onBlur={() => {
          focusedRef.current = false;
          commit(draft);
        }}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "Escape") {
            setDraft(String(value));
            (e.target as HTMLInputElement).blur();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            stepValue(step);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            stepValue(-step);
          }
        }}
      />
      <button
        type="button"
        className="btn-ghost btn-sm"
        style={{ width: 32, padding: 0 }}
        aria-label="Wert erhöhen"
        onClick={() => stepValue(step)}
        disabled={value >= max}
      >
        +
      </button>
    </div>
  );
}
