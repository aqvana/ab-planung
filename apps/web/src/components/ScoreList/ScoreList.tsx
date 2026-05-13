import type { ScoredCandidate } from "@/lib/scoring/analyse-termin";

export function ScoreList({
  candidates,
  terminId,
  currentMaId,
  disableAssign,
}: {
  candidates: ScoredCandidate[];
  terminId: string;
  currentMaId?: string | null;
  disableAssign?: boolean;
}) {
  if (candidates.length === 0) {
    return (
      <div className="warn-card text-sm">
        Keine passenden Mitarbeiter gefunden — alle hart gefiltert (Quali, Konflikt, Blockung,
        Kapazität).
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {candidates.map((c, idx) => (
        <ScoreRow
          key={c.mitarbeiterId}
          c={c}
          rank={idx + 1}
          terminId={terminId}
          isCurrent={c.mitarbeiterId === currentMaId}
          disableAssign={disableAssign}
        />
      ))}
    </div>
  );
}

function ScoreRow({
  c,
  rank,
  terminId,
  isCurrent,
  disableAssign,
}: {
  c: ScoredCandidate;
  rank: number;
  terminId: string;
  isCurrent: boolean;
  disableAssign?: boolean;
}) {
  const ampelClass =
    c.ampel === "GRUEN" ? "ampel-gruen" : c.ampel === "GELB" ? "ampel-gelb" : "ampel-rot";
  const score = Math.round(c.gesamt * 100);
  return (
    <div
      className="p-3 rounded-md"
      style={{
        background: isCurrent ? "var(--accent-soft)" : "var(--surface-2)",
        border: `1px solid ${isCurrent ? "var(--accent)" : "var(--border)"}`,
      }}
    >
      <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-semibold w-6 text-center tabular-nums"
            style={{ color: "var(--fg-subtle)" }}
          >
            #{rank}
          </span>
          <span className="font-medium text-sm" style={{ color: "var(--fg)" }}>
            {c.name}
          </span>
          <span className={`pill ${ampelClass}`}>
            {c.ampel === "GRUEN" ? "Grün" : c.ampel === "GELB" ? "Gelb" : "Rot"}
          </span>
          {isCurrent && <span className="pill pill-info">aktuell zugewiesen</span>}
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span style={{ color: "var(--fg-muted)" }}>
            Anfahrt: {c.wegzeitMinutenAnfahrt} min
          </span>
          <span
            className="font-semibold tabular-nums"
            style={{ color: "var(--fg)" }}
          >
            {score}/100
          </span>
          {!disableAssign && !isCurrent && (
            <form
              action={`/api/termine/${terminId}/zuweisen`}
              method="POST"
              style={{ display: "inline" }}
            >
              <input type="hidden" name="mitarbeiterId" value={c.mitarbeiterId} />
              <button type="submit" className="btn-primary btn-sm">
                Zuweisen
              </button>
            </form>
          )}
        </div>
      </div>
      <div className="score-bar">
        <Segment value={c.breakdown.route * 0.45} color="#1f8aa0" tooltip={`Route ${pct(c.breakdown.route)}`} />
        <Segment
          value={c.breakdown.kontinuität * 0.3}
          color="#2da678"
          tooltip={`Kontinuität ${pct(c.breakdown.kontinuität)}`}
        />
        <Segment
          value={c.breakdown.auslastung * 0.15}
          color="#d97706"
          tooltip={`Auslastung ${pct(c.breakdown.auslastung)}`}
        />
        <Segment
          value={c.breakdown.qualiMatch * 0.1}
          color="#9333ea"
          tooltip={`Quali-Match ${pct(c.breakdown.qualiMatch)}`}
        />
      </div>
      <div className="flex justify-between text-[10px] mt-1.5" style={{ color: "var(--fg-subtle)" }}>
        <span>Route 45 %</span>
        <span>Kont. 30 %</span>
        <span>Ausl. 15 %</span>
        <span>Quali 10 %</span>
      </div>
      {c.notes.length > 0 && (
        <div className="text-[11px] mt-1.5" style={{ color: "var(--fg-subtle)" }}>
          {c.notes.join(" · ")}
        </div>
      )}
    </div>
  );
}

function Segment({
  value,
  color,
  tooltip,
}: {
  value: number;
  color: string;
  tooltip: string;
}) {
  const w = Math.max(0, Math.min(100, value * 100));
  return (
    <div
      className="score-bar-seg"
      style={{ width: `${w}%`, background: color }}
      title={tooltip}
    />
  );
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}
