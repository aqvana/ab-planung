"use client";

import { useMemo } from "react";
import type { PreselectedPatient } from "./page";
import type { WizardState } from "./Wizard";
import { detectPattern, patternDescription } from "@/lib/termine/detect-pattern";
import { NumberStepper } from "@/components/Forms/NumberStepper";

const DAYS = [
  { num: 1, short: "Mo" },
  { num: 2, short: "Di" },
  { num: 3, short: "Mi" },
  { num: 4, short: "Do" },
  { num: 5, short: "Fr" },
  { num: 6, short: "Sa" },
  { num: 7, short: "So" },
];

export function PatternPanel({
  patient,
  state,
  onChange,
  onBack,
}: {
  patient: PreselectedPatient;
  state: WizardState;
  onChange: (s: WizardState) => void;
  onBack: () => void;
}) {
  const detected = useMemo(
    () =>
      detectPattern(
        patient.vergangeneTermine.map((t) => ({
          start: new Date(t.start),
          dauerMinuten: t.dauerMinuten,
        })),
      ),
    [patient],
  );

  function toggleDay(num: number) {
    const set = new Set(state.wochentage);
    if (set.has(num)) set.delete(num);
    else set.add(num);
    onChange({ ...state, wochentage: [...set].sort((a, b) => a - b) });
  }

  function applyDetected() {
    onChange({
      ...state,
      wochentage: detected.wochentage,
      uhrzeit: detected.uhrzeit,
      dauerMinuten: detected.dauerMinuten,
      intervallWochen: detected.intervallWochen,
    });
  }

  const isDetectedActive =
    arraysEqual(state.wochentage, detected.wochentage) &&
    state.uhrzeit === detected.uhrzeit &&
    state.dauerMinuten === detected.dauerMinuten &&
    state.intervallWochen === detected.intervallWochen;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Back-Link + Patient */}
      <div
        className="card"
        style={{
          padding: 14,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={onBack}
          style={{ padding: "0 8px" }}
          aria-label="Zurück zur Patientenwahl"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <div
          className="avatar avatar-sm"
          style={{ background: "var(--accent-gradient)" }}
        >
          {(patient.vorname[0] ?? "?").toUpperCase()}
          {(patient.nachname[0] ?? "?").toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 500, color: "var(--fg)" }}>
            {patient.vorname} {patient.nachname}
          </div>
          <div style={{ fontSize: 11, color: "var(--fg-muted)" }}>
            {patient.plz} {patient.ort}
            {patient.qualis.length > 0 && (
              <> · {patient.qualis.length} Quali-Bedarf</>
            )}
          </div>
        </div>
      </div>

      {/* Smart-Pattern Card */}
      <div
        className="card"
        style={{
          padding: 16,
          background: isDetectedActive ? "var(--accent-soft)" : "var(--surface)",
          borderColor: isDetectedActive
            ? "color-mix(in srgb, var(--accent) 30%, transparent)"
            : "var(--border)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
          }}
        >
          <Sparkle />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 11,
                letterSpacing: ".08em",
                textTransform: "uppercase",
                color: "var(--fg-subtle)",
                marginBottom: 4,
              }}
            >
              Erkanntes Muster
              {detected.source === "FALLBACK" && (
                <span style={{ marginLeft: 8, color: "var(--warn)" }}>
                  · zu wenig Historie
                </span>
              )}
            </div>
            <div style={{ fontSize: 14, color: "var(--fg)", fontWeight: 500 }}>
              {patternDescription(detected)}
            </div>
            <div
              style={{
                fontSize: 11,
                color: "var(--fg-muted)",
                marginTop: 4,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ConfidenceStars n={detected.confidence} />
              {detected.totalCount > 0 && (
                <span>
                  {detected.matchedCount}/{detected.totalCount} Termine matchen
                </span>
              )}
            </div>
          </div>
        </div>
        {!isDetectedActive && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            style={{ marginTop: 12, width: "100%" }}
            onClick={applyDetected}
          >
            Muster übernehmen
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <FieldGroup label="Wochentage">
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {DAYS.map((d) => {
              const on = state.wochentage.includes(d.num);
              const weekend = d.num >= 6;
              return (
                <button
                  key={d.num}
                  type="button"
                  onClick={() => toggleDay(d.num)}
                  style={{
                    width: 38,
                    height: 32,
                    borderRadius: "var(--radius-sm)",
                    border: `1px solid ${on ? "var(--accent)" : "var(--border-strong)"}`,
                    background: on ? "var(--accent-gradient)" : "var(--surface)",
                    color: on ? "white" : weekend ? "var(--fg-subtle)" : "var(--fg)",
                    fontSize: 12,
                    fontWeight: 500,
                    fontFamily: "inherit",
                    cursor: "pointer",
                    transition: "all .15s",
                  }}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </FieldGroup>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <FieldGroup label="Uhrzeit">
            <input
              type="time"
              className="input font-mono"
              value={state.uhrzeit}
              onChange={(e) => onChange({ ...state, uhrzeit: e.target.value })}
            />
          </FieldGroup>
          <FieldGroup label="Dauer (min)">
            <NumberStepper
              value={state.dauerMinuten}
              onCommit={(v) => onChange({ ...state, dauerMinuten: v })}
              min={5}
              max={480}
              step={5}
              fallback={45}
              ariaLabel="Termindauer in Minuten"
            />
          </FieldGroup>
        </div>

        <FieldGroup label="Intervall">
          <div className="dp-switcher" style={SwitcherStyle}>
            {[
              { v: 1, label: "Wöchentlich" },
              { v: 2, label: "Alle 2 Wochen" },
              { v: 4, label: "Alle 4 Wochen" },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() =>
                  onChange({ ...state, intervallWochen: o.v as 1 | 2 | 4 })
                }
                style={SegStyle(state.intervallWochen === o.v)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </FieldGroup>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <FieldGroup label="Beginn">
            <input
              type="date"
              className="input font-mono"
              value={state.beginnIso}
              onChange={(e) => onChange({ ...state, beginnIso: e.target.value })}
            />
          </FieldGroup>
          <FieldGroup label="Bis">
            <input
              type="date"
              className="input font-mono"
              value={state.endeIso}
              onChange={(e) => onChange({ ...state, endeIso: e.target.value })}
            />
          </FieldGroup>
        </div>

        {/* Optionen */}
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
          <CheckRow
            checked={state.feiertageSkippen}
            onChange={(v) => onChange({ ...state, feiertageSkippen: v })}
            label="Feiertage überspringen"
            sub="Sonst landen Termine an Feiertagen in der Klärungs-Queue"
          />
        </div>
      </div>
    </div>
  );
}

function FieldGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          letterSpacing: ".06em",
          textTransform: "uppercase",
          color: "var(--fg-subtle)",
          fontWeight: 500,
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      {children}
    </div>
  );
}

function CheckRow({
  checked,
  onChange,
  label,
  sub,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  sub?: string;
}) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 10,
        cursor: "pointer",
      }}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ marginTop: 3 }}
      />
      <div>
        <div style={{ fontSize: 13, color: "var(--fg)" }}>{label}</div>
        {sub && (
          <div style={{ fontSize: 11, color: "var(--fg-subtle)", marginTop: 2 }}>
            {sub}
          </div>
        )}
      </div>
    </label>
  );
}

function ConfidenceStars({ n }: { n: 1 | 2 | 3 }) {
  return (
    <span style={{ display: "inline-flex", gap: 1 }}>
      {[1, 2, 3].map((i) => (
        <svg
          key={i}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill={i <= n ? "var(--accent)" : "none"}
          stroke="var(--accent)"
          strokeWidth="1.5"
        >
          <path d="M12 2l3 7 7 .5-5.5 4.5L18 21l-6-3.5L6 21l1.5-7L2 9.5 9 9z" />
        </svg>
      ))}
    </span>
  );
}

function Sparkle() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--accent)"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, marginTop: 2 }}
    >
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M5.5 18.5l2-2M16.5 7.5l2-2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function arraysEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const as = [...a].sort();
  const bs = [...b].sort();
  return as.every((v, i) => v === bs[i]);
}

const SwitcherStyle: React.CSSProperties = {
  display: "inline-flex",
  padding: 3,
  background: "var(--surface-2)",
  border: "1px solid var(--border)",
  borderRadius: 999,
  gap: 2,
  width: "100%",
};
function SegStyle(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    fontFamily: "inherit",
    fontSize: 12,
    fontWeight: 500,
    padding: "6px 10px",
    borderRadius: 999,
    background: active ? "var(--surface)" : "transparent",
    color: active ? "var(--fg)" : "var(--fg-muted)",
    border: "none",
    cursor: "pointer",
    transition: "all .12s",
    boxShadow: active
      ? "0 1px 2px rgba(13, 31, 36, 0.08), 0 0 0 1px var(--border)"
      : "none",
  };
}
