"use client";

/**
 * Aurora · ScoreBreakdown — wiederverwendete Anzeige eines Multi-Score-Kandidaten.
 *
 * 5-Segment-Bar mit Sub-Score-Werten + Komponenten-Legende + Notes.
 * Doku: memory/project_ab_planung_branding.md (Score-Bar Pattern).
 *
 * Genutzt in:
 *  - TerminQuickModal (Single-Termin-Picker)
 *  - AssignmentDrawer (Wizard pro Termin)
 *  - PreviewPane MA-Spalte (kompakter Modus)
 */

export type ScoreBreakdownData = {
  mitarbeiterId: string;
  name: string;
  gesamt: number; // 0..1
  ampel: "GRUEN" | "GELB" | "ROT";
  breakdown: {
    route: number;
    kontinuität: number;
    auslastung: number;
    qualiMatch: number;
    präferenz: number;
  };
  wegzeitMinutenAnfahrt: number;
  notes?: string[];
};

// Präferenz wurde bewusst entfernt — in der Pflege-Realität spielen
// persönliche Patient-MA-Präferenzen keine planerische Rolle.
// Verbleibende 4 Segmente normalisieren sich auf 100 % Gewicht.
const SEGMENT_DEFS = [
  { key: "route", weight: 0.45, color: "var(--accent)", label: "Route" },
  { key: "kontinuität", weight: 0.3, color: "var(--accent-2)", label: "Kont." },
  { key: "auslastung", weight: 0.15, color: "var(--warn)", label: "Ausl." },
  { key: "qualiMatch", weight: 0.1, color: "var(--success)", label: "Quali" },
] as const;

export function ScoreBreakdown({
  s,
  rank,
  isCurrent,
  variant = "full",
  rightSlot,
}: {
  s: ScoreBreakdownData;
  rank?: number;
  isCurrent?: boolean;
  /** "full" = Header + Bar + Legend + Notes  ·  "compact" = nur Header + Bar */
  variant?: "full" | "compact";
  /** Slot rechts im Header (z.B. „Zuweisen"-Button) */
  rightSlot?: React.ReactNode;
}) {
  const pct = Math.round(s.gesamt * 100);
  const ampelClass =
    s.ampel === "GRUEN" ? "ampel-gruen" : s.ampel === "GELB" ? "ampel-gelb" : "ampel-rot";
  const segs = SEGMENT_DEFS.map((seg) => ({
    ...seg,
    v: s.breakdown[seg.key],
  }));

  return (
    <div
      className="rounded-md"
      style={{
        padding: variant === "compact" ? "8px 10px" : "10px 12px",
        background: isCurrent ? "var(--accent-soft)" : "var(--surface-2)",
        border: `1px solid ${isCurrent ? "var(--accent)" : "var(--border)"}`,
      }}
    >
      <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {rank != null && (
            <span
              className="font-mono"
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: "var(--fg-subtle)",
                width: 18,
              }}
            >
              #{rank}
            </span>
          )}
          <span
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: "var(--fg)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {s.name}
          </span>
          <span className={`pill ${ampelClass} font-mono`}>{pct}/100</span>
          {isCurrent && <span className="pill pill-info">aktuell</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {variant === "full" && (
            <span style={{ fontSize: 11, color: "var(--fg-muted)" }}>
              Anfahrt <span className="font-mono">{s.wegzeitMinutenAnfahrt} min</span>
            </span>
          )}
          {rightSlot}
        </div>
      </div>

      {/* 5-Segment Bar */}
      <div className="score-bar" style={{ height: variant === "compact" ? 5 : 6 }}>
        {segs.map((seg, i) => (
          <div
            key={i}
            className="score-bar-seg"
            style={{
              width: `${seg.v * seg.weight * 100}%`,
              background: seg.color,
            }}
            title={`${seg.label}: ${Math.round(seg.v * 100)} % (× ${Math.round(seg.weight * 100)} % Gewicht)`}
          />
        ))}
      </div>

      {variant === "full" && (
        <>
          <div
            className="grid mt-1.5"
            style={{
              gridTemplateColumns: "repeat(4, 1fr)",
              fontSize: 10,
              gap: 4,
            }}
          >
            {segs.map((seg, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 3,
                  color: "var(--fg-muted)",
                }}
                title={seg.label}
              >
                <span
                  style={{
                    display: "inline-block",
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: seg.color,
                    flexShrink: 0,
                  }}
                />
                <span className="font-mono">{Math.round(seg.v * 100)}%</span>
                <span style={{ opacity: 0.7 }}>{seg.label}</span>
              </div>
            ))}
          </div>
          {s.notes && s.notes.length > 0 && (
            <div
              style={{
                fontSize: 10,
                marginTop: 6,
                color: "var(--fg-subtle)",
              }}
            >
              {s.notes.join(" · ")}
            </div>
          )}
        </>
      )}
    </div>
  );
}
