"use client";

import { useState, type CSSProperties } from "react";

/**
 * GitHub-Style Kalender-Heatmap für Patient-Termin-Historie.
 *
 * Layout: Spalten = Wochen (Mo–So pro Spalte), Zeilen = Wochentage (Mo oben → So unten).
 * Range: standardmäßig 26 Wochen rückwärts + 8 Wochen vorwärts ab heute.
 *
 * Eine Zelle = ein Tag. Mehrere Termine pro Tag → der "dominanteste" Status
 * gewinnt die Hauptfarbe, kleine Kreis-Markierung in der Ecke zeigt Mehrfach an.
 *
 * Datenfluss: Server lädt Termine mit { id, start, status, mitarbeiter, dauerMinuten },
 * gruppiert pro Tag, übergibt als `days`-Prop.
 *
 * Interaktion (Phase 1): nur Hover-Tooltip. Click hat keine Funktion.
 */

export type HeatmapTermin = {
  id: string;
  startIso: string; // ISO datetime
  status: TerminStatusKey;
  maName: string | null;
  dauerMinuten: number;
};

export type TerminStatusKey =
  | "OFFEN"
  | "ENTWURF"
  | "EINGEPLANT"
  | "DURCHGEFUEHRT"
  | "WIEDERVORLAGE"
  | "AUSFALL"
  | "STORNIERT";

export type HeatmapProps = {
  /** Map<YYYY-MM-DD, Termine[]>. */
  termineByDay: Record<string, HeatmapTermin[]>;
  /** Start des Grids (Montag der ersten Woche), default = heute − 26 Wochen, auf Montag gerundet. */
  startDate?: string; // YYYY-MM-DD
  /** Ende des Grids (Sonntag der letzten Woche), default = heute + 8 Wochen, auf Sonntag gerundet. */
  endDate?: string; // YYYY-MM-DD
};

// Status-Priorität für Mehrfach-Termine pro Tag — höchster Status gewinnt die Zellfarbe.
// AUSFALL ist am sichtbarsten (rot), danach durchgeführt, dann zukünftige Termine.
const STATUS_PRIORITY: Record<TerminStatusKey, number> = {
  AUSFALL: 100,
  WIEDERVORLAGE: 90,
  DURCHGEFUEHRT: 80,
  EINGEPLANT: 70,
  ENTWURF: 60,
  OFFEN: 50,
  STORNIERT: 10,
};

const STATUS_STYLES: Record<TerminStatusKey, { bg: string; label: string }> = {
  OFFEN: { bg: "color-mix(in srgb, var(--warn) 30%, transparent)", label: "Offen" },
  ENTWURF: { bg: "color-mix(in srgb, var(--accent) 40%, transparent)", label: "Entwurf" },
  EINGEPLANT: { bg: "color-mix(in srgb, var(--accent) 85%, transparent)", label: "Eingeplant" },
  DURCHGEFUEHRT: { bg: "var(--success)", label: "Durchgeführt" },
  WIEDERVORLAGE: { bg: "color-mix(in srgb, var(--warn) 85%, transparent)", label: "Wiedervorlage" },
  AUSFALL: { bg: "color-mix(in srgb, var(--danger) 85%, transparent)", label: "Ausfall" },
  STORNIERT: { bg: "color-mix(in srgb, var(--fg-subtle) 35%, transparent)", label: "Storniert" },
};

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfWeek(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  const dow = (r.getDay() + 6) % 7; // Mo = 0
  r.setDate(r.getDate() - dow);
  return r;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function pickDominant(termine: HeatmapTermin[]): TerminStatusKey | null {
  if (termine.length === 0) return null;
  let best = termine[0]!;
  for (let i = 1; i < termine.length; i++) {
    const t = termine[i]!;
    if (STATUS_PRIORITY[t.status] > STATUS_PRIORITY[best.status]) {
      best = t;
    }
  }
  return best.status;
}

export function TerminHeatmap({ termineByDay, startDate, endDate }: HeatmapProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = isoDay(today);

  // Range bestimmen — auf Wochen-Grenzen runden
  const rawStart = startDate
    ? new Date(`${startDate}T00:00:00`)
    : addDays(today, -26 * 7);
  const rawEnd = endDate ? new Date(`${endDate}T00:00:00`) : addDays(today, 8 * 7);
  const gridStart = startOfWeek(rawStart);
  const gridEnd = addDays(startOfWeek(rawEnd), 6); // Sonntag der End-Woche

  // Wochen-Spalten generieren
  const weeks: Date[] = [];
  let cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    weeks.push(new Date(cursor));
    cursor = addDays(cursor, 7);
  }

  // Monats-Labels — wir zeigen den Monatsnamen, sobald die Spalte den 1. enthält
  // (oder die erste Spalte einen Monatsnamen bekommt).
  const monthLabels = weeks.map((weekStart, i) => {
    if (i === 0) {
      return weekStart.toLocaleDateString("de-DE", { month: "short" });
    }
    // Check ob in dieser Woche ein neuer Monat anfängt
    for (let day = 0; day < 7; day++) {
      const d = addDays(weekStart, day);
      if (d.getDate() === 1) {
        return d.toLocaleDateString("de-DE", { month: "short" });
      }
    }
    return "";
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        style={{
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
          paddingBottom: 4,
        }}
      >
        <div style={{ display: "inline-block" }}>
          {/* Monats-Labels-Zeile */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `28px repeat(${weeks.length}, 14px)`,
              gap: 2,
              marginBottom: 4,
              fontSize: 10,
              color: "var(--fg-subtle)",
              fontFamily: "var(--font-mono, monospace)",
            }}
          >
            <div />
            {monthLabels.map((label, i) => (
              <div
                key={i}
                style={{
                  textAlign: "left",
                  whiteSpace: "nowrap",
                  overflow: "visible",
                  height: 12,
                  lineHeight: "12px",
                }}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Heatmap-Grid: 7 Zeilen (Wochentage) */}
          {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
            <HeatmapRow
              key={dow}
              dow={dow}
              weeks={weeks}
              termineByDay={termineByDay}
              todayIso={todayIso}
            />
          ))}
        </div>
      </div>

      {/* Legende */}
      <Legend />
    </div>
  );
}

const DOW_LABELS = ["Mo", "", "Mi", "", "Fr", "", "So"];

function HeatmapRow({
  dow,
  weeks,
  termineByDay,
  todayIso,
}: {
  dow: number;
  weeks: Date[];
  termineByDay: Record<string, HeatmapTermin[]>;
  todayIso: string;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `28px repeat(${weeks.length}, 14px)`,
        gap: 2,
        marginBottom: 2,
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: "var(--fg-subtle)",
          textAlign: "right",
          paddingRight: 4,
          lineHeight: "12px",
          height: 12,
          fontFamily: "var(--font-mono, monospace)",
        }}
      >
        {DOW_LABELS[dow]}
      </div>
      {weeks.map((weekStart) => {
        const day = addDays(weekStart, dow);
        const iso = isoDay(day);
        const termine = termineByDay[iso] ?? [];
        return (
          <HeatmapCell
            key={iso}
            iso={iso}
            day={day}
            termine={termine}
            isToday={iso === todayIso}
          />
        );
      })}
    </div>
  );
}

function HeatmapCell({
  iso,
  day,
  termine,
  isToday,
}: {
  iso: string;
  day: Date;
  termine: HeatmapTermin[];
  isToday: boolean;
}) {
  const [hover, setHover] = useState(false);
  const dominant = pickDominant(termine);
  const bg = dominant ? STATUS_STYLES[dominant].bg : "var(--surface-2)";
  const ring: CSSProperties = isToday
    ? { boxShadow: "0 0 0 1.5px var(--accent)" }
    : {};

  return (
    <div
      style={{ position: "relative", width: 14, height: 12 }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onTouchStart={() => setHover((h) => !h)}
    >
      <div
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          background: bg,
          border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
          cursor: termine.length > 0 ? "pointer" : "default",
          ...ring,
        }}
      />
      {termine.length > 1 && (
        <div
          style={{
            position: "absolute",
            top: -2,
            right: -2,
            width: 5,
            height: 5,
            borderRadius: "50%",
            background: "var(--fg)",
            border: "1px solid var(--surface)",
          }}
        />
      )}
      {hover && (
        <CellTooltip iso={iso} day={day} termine={termine} dominant={dominant} />
      )}
    </div>
  );
}

function CellTooltip({
  iso: _iso,
  day,
  termine,
  dominant,
}: {
  iso: string;
  day: Date;
  termine: HeatmapTermin[];
  dominant: TerminStatusKey | null;
}) {
  const dateLabel = day.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return (
    <div
      style={{
        position: "absolute",
        bottom: "calc(100% + 6px)",
        left: "50%",
        transform: "translateX(-50%)",
        background: "var(--fg)",
        color: "var(--surface)",
        fontSize: 11,
        padding: "6px 8px",
        borderRadius: 4,
        whiteSpace: "nowrap",
        zIndex: 10,
        pointerEvents: "none",
        boxShadow: "0 2px 8px rgba(0,0,0,.25)",
      }}
    >
      <div style={{ fontWeight: 600 }}>{dateLabel}</div>
      {termine.length === 0 && (
        <div style={{ opacity: 0.7 }}>Kein Termin</div>
      )}
      {termine.length === 1 && (
        <div style={{ opacity: 0.85 }}>
          {STATUS_STYLES[termine[0]!.status].label}
          {termine[0]!.maName ? ` · ${termine[0]!.maName}` : ""}
          {" · "}
          {new Date(termine[0]!.startIso).toLocaleTimeString("de-DE", {
            hour: "2-digit",
            minute: "2-digit",
          })}
          {" · "}
          {termine[0]!.dauerMinuten} min
        </div>
      )}
      {termine.length > 1 && (
        <div style={{ opacity: 0.85 }}>
          {termine.length} Termine
          {dominant && ` · ${STATUS_STYLES[dominant].label} dominiert`}
        </div>
      )}
    </div>
  );
}

function Legend() {
  const items: TerminStatusKey[] = [
    "DURCHGEFUEHRT",
    "EINGEPLANT",
    "ENTWURF",
    "OFFEN",
    "AUSFALL",
    "STORNIERT",
  ];
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 12,
        fontSize: 11,
        color: "var(--fg-muted)",
        paddingTop: 4,
        borderTop: "1px solid var(--border)",
      }}
    >
      {items.map((key) => (
        <div key={key} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span
            style={{
              display: "inline-block",
              width: 10,
              height: 10,
              borderRadius: 2,
              background: STATUS_STYLES[key].bg,
              border: "1px solid color-mix(in srgb, var(--border) 60%, transparent)",
            }}
          />
          {STATUS_STYLES[key].label}
        </div>
      ))}
    </div>
  );
}
