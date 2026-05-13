"use client";

import { useState } from "react";

export type ScoringDefaults = {
  weightRoute: number;
  weightKontinuität: number;
  weightAuslastung: number;
  weightQualiMatch: number;
  weightPräferenz: number;
  maxMinutenHomeFirst: number;
  maxMinutenZwischen: number;
  maxMinutenLastHome: number;
  pufferMinuten: number;
};

/**
 * Such-Profile (Presets) — der Owner pickt eines, die Slider-Detail-Ansicht
 * ist optional. Präferenz wurde entfernt (siehe scoring.ts).
 */
const PRESETS = [
  {
    key: "AUSGEWOGEN",
    label: "Ausgewogen",
    badge: "Empfohlen",
    description:
      "Route dominiert, Kontinuität wichtig, Auslastung + Quali als Feintuning. Der Standard für die meisten Pflegedienste.",
    weights: { route: 0.5, kontinuität: 0.3, auslastung: 0.12, qualiMatch: 0.08 },
  },
  {
    key: "ROUTEN_OPTIMIERT",
    label: "Routen-optimiert",
    description:
      "Kurze Wege haben Priorität. Sinnvoll in Stadtgebieten mit dicht beieinander wohnenden Patienten.",
    weights: { route: 0.65, kontinuität: 0.2, auslastung: 0.1, qualiMatch: 0.05 },
  },
  {
    key: "KONTINUITAET_OPTIMIERT",
    label: "Kontinuität-optimiert",
    description:
      "Gleiche Mitarbeiter besuchen denselben Patienten dauerhaft — gut für langfristige Pflegebeziehungen.",
    weights: { route: 0.35, kontinuität: 0.5, auslastung: 0.1, qualiMatch: 0.05 },
  },
] as const;

type PresetKey = (typeof PRESETS)[number]["key"] | "CUSTOM";

function matchPreset(defaults: ScoringDefaults): PresetKey {
  for (const p of PRESETS) {
    if (
      near(defaults.weightRoute, p.weights.route) &&
      near(defaults.weightKontinuität, p.weights.kontinuität) &&
      near(defaults.weightAuslastung, p.weights.auslastung) &&
      near(defaults.weightQualiMatch, p.weights.qualiMatch)
    ) {
      return p.key;
    }
  }
  return "CUSTOM";
}

function near(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.03;
}

export function ScoringEditor({
  action,
  defaults,
}: {
  action: (formData: FormData) => Promise<void>;
  defaults: ScoringDefaults;
}) {
  const [presetKey, setPresetKey] = useState<PresetKey>(matchPreset(defaults));
  const [w, setW] = useState({
    route: defaults.weightRoute,
    kontinuität: defaults.weightKontinuität,
    auslastung: defaults.weightAuslastung,
    qualiMatch: defaults.weightQualiMatch,
  });
  const [showAdvanced, setShowAdvanced] = useState(presetKey === "CUSTOM");

  function applyPreset(key: Exclude<PresetKey, "CUSTOM">) {
    const p = PRESETS.find((x) => x.key === key);
    if (!p) return;
    setPresetKey(key);
    setW({
      route: p.weights.route,
      kontinuität: p.weights.kontinuität,
      auslastung: p.weights.auslastung,
      qualiMatch: p.weights.qualiMatch,
    });
  }

  return (
    <form action={action} className="space-y-4">
      <div className="card">
        <div className="flex items-baseline justify-between mb-2 flex-wrap gap-2">
          <div>
            <h3 className="card-header text-base">Such-Profil</h3>
            <p className="card-sub" style={{ marginTop: 2 }}>
              Wie das System Mitarbeiter für Termine vorschlägt.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="btn-ghost btn-sm"
            style={{ fontSize: 11 }}
          >
            {showAdvanced ? "Detail-Ansicht ausblenden" : "Detail-Ansicht ▾"}
          </button>
        </div>

        <div className="space-y-2 mt-3">
          {PRESETS.map((p) => {
            const active = presetKey === p.key;
            return (
              <button
                type="button"
                key={p.key}
                onClick={() => applyPreset(p.key)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "14px 16px",
                  background: active ? "var(--accent-soft)" : "var(--surface-2)",
                  border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
                  borderRadius: "var(--radius)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <RadioDot active={active} />
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: 14,
                        color: active ? "var(--accent)" : "var(--fg)",
                      }}
                    >
                      {p.label}
                    </span>
                    {"badge" in p && p.badge && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                          padding: "2px 6px",
                          borderRadius: 4,
                          background: "var(--accent-2)",
                          color: "white",
                        }}
                      >
                        {p.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className="font-mono"
                    style={{ fontSize: 11, color: "var(--fg-subtle)" }}
                  >
                    R {pct(p.weights.route)} · K {pct(p.weights.kontinuität)} · A{" "}
                    {pct(p.weights.auslastung)} · Q {pct(p.weights.qualiMatch)}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--fg-muted)",
                    lineHeight: 1.5,
                    marginLeft: 28,
                  }}
                >
                  {p.description}
                </div>
              </button>
            );
          })}

          {presetKey === "CUSTOM" && (
            <div
              style={{
                padding: "10px 14px",
                fontSize: 12,
                color: "var(--warn)",
                background: "rgba(195, 129, 8, 0.08)",
                borderRadius: "var(--radius)",
                border: "1px solid rgba(195, 129, 8, 0.25)",
              }}
            >
              Eigene Konfiguration aktiv. Wähle ein Preset oben, um zurückzusetzen.
            </div>
          )}
        </div>

        {/* Verstecktes hidden-field Set für den Submit */}
        <input type="hidden" name="weightRoute" value={w.route} />
        <input type="hidden" name="weightKontinuitaet" value={w.kontinuität} />
        <input type="hidden" name="weightAuslastung" value={w.auslastung} />
        <input type="hidden" name="weightQualiMatch" value={w.qualiMatch} />
        <input type="hidden" name="weightPraeferenz" value="0" />

        {showAdvanced && (
          <div
            className="space-y-4 mt-5 pt-4"
            style={{ borderTop: "1px solid var(--border)" }}
          >
            <div
              className="text-[11px] uppercase tracking-wide font-medium"
              style={{ color: "var(--fg-subtle)", letterSpacing: "0.1em" }}
            >
              Detail-Ansicht — Gewichte direkt
            </div>
            <Slider
              label="Routen-Effizienz"
              hint="Wie stark zählt die Anfahrt + Schlaufen-Limits?"
              color="var(--accent)"
              value={w.route}
              onChange={(v) => {
                setW({ ...w, route: v });
                setPresetKey("CUSTOM");
              }}
            />
            <Slider
              label="Kontinuität"
              hint="Bonus für gleichen MA bei wiederkehrenden Patienten"
              color="var(--accent-2)"
              value={w.kontinuität}
              onChange={(v) => {
                setW({ ...w, kontinuität: v });
                setPresetKey("CUSTOM");
              }}
            />
            <Slider
              label="Auslastung"
              hint="Bevorzugt MA mit freier Wochenkapazität"
              color="var(--warn)"
              value={w.auslastung}
              onChange={(v) => {
                setW({ ...w, auslastung: v });
                setPresetKey("CUSTOM");
              }}
            />
            <Slider
              label="Quali-Match"
              hint="Bevorzugt MA mit gerade passender Quali (Spezialisten freihalten)"
              color="var(--success)"
              value={w.qualiMatch}
              onChange={(v) => {
                setW({ ...w, qualiMatch: v });
                setPresetKey("CUSTOM");
              }}
            />
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-header text-base mb-1">Schlaufen-Limits</h3>
        <p className="card-sub mb-3">
          Maximale Wegzeit je Tour-Abschnitt. Beeinflusst den Routen-Score.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <NumberInput
            name="maxMinutenHomeFirst"
            label="Wohnort → erster Termin"
            unit="min"
            min={5}
            max={120}
            defaultValue={defaults.maxMinutenHomeFirst}
          />
          <NumberInput
            name="maxMinutenZwischen"
            label="Termin → Termin"
            unit="min"
            min={5}
            max={120}
            defaultValue={defaults.maxMinutenZwischen}
          />
          <NumberInput
            name="maxMinutenLastHome"
            label="Letzter Termin → Wohnort"
            unit="min"
            min={5}
            max={120}
            defaultValue={defaults.maxMinutenLastHome}
          />
          <NumberInput
            name="pufferMinuten"
            label="Puffer zwischen Terminen"
            unit="min"
            min={0}
            max={60}
            defaultValue={defaults.pufferMinuten}
          />
        </div>
      </div>

      <div
        className="flex items-center justify-end gap-2 pt-3 border-t sticky bottom-0 pb-3"
        style={{ borderColor: "var(--border)", background: "var(--bg)" }}
      >
        <button type="submit" className="btn-primary">
          Konfiguration speichern
        </button>
      </div>
    </form>
  );
}

function RadioDot({ active }: { active: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 18,
        height: 18,
        borderRadius: "50%",
        background: active ? "var(--accent)" : "transparent",
        border: `2px solid ${active ? "var(--accent)" : "var(--border-strong)"}`,
        flexShrink: 0,
        transition: "all 0.15s ease",
      }}
    >
      {active && (
        <span
          style={{
            display: "block",
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: "white",
          }}
        />
      )}
    </span>
  );
}

function Slider({
  label,
  hint,
  color,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  color: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm font-medium" style={{ color: "var(--fg)" }}>
          {label}
        </span>
        <span
          className="font-mono tabular-nums text-sm font-semibold"
          style={{ color }}
        >
          {Math.round(value * 100)} %
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          width: "100%",
          accentColor: color,
        }}
      />
      <div className="text-[11px] mt-1" style={{ color: "var(--fg-subtle)" }}>
        {hint}
      </div>
    </div>
  );
}

function NumberInput({
  name,
  label,
  unit,
  min,
  max,
  defaultValue,
}: {
  name: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  defaultValue: number;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={name}
          name={name}
          type="number"
          min={min}
          max={max}
          defaultValue={defaultValue}
          className="input"
          required
        />
        <span style={{ color: "var(--fg-muted)" }}>{unit}</span>
      </div>
    </div>
  );
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}
