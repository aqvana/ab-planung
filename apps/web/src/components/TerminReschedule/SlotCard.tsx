"use client";

import { ScoreBreakdown, type ScoreBreakdownData } from "@/components/Scoring/ScoreBreakdown";

export type SlotDelta = {
  tageVerschiebung: number;
  minutenVerschiebung: number;
  wegzeitDeltaMin: number;
  maGewechselt: boolean;
  selberWochentag: boolean;
  selbeUhrzeit: boolean;
};

export type RescheduleSlotData = {
  start: string; // ISO
  ende: string;
  mitarbeiterId: string;
  mitarbeiterName: string;
  gesamt: number;
  ampel: "GRUEN" | "GELB" | "ROT";
  breakdown: ScoreBreakdownData["breakdown"];
  wegzeitMinutenAnfahrt: number;
  delta: SlotDelta;
  notes?: string[];
};

export function SlotCard({
  slot,
  onPick,
}: {
  slot: RescheduleSlotData;
  onPick: () => void;
}) {
  const start = new Date(slot.start);
  const dayLabel = start.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const timeLabel = start.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const breakdownData: ScoreBreakdownData = {
    mitarbeiterId: slot.mitarbeiterId,
    name: slot.mitarbeiterName,
    gesamt: slot.gesamt,
    ampel: slot.ampel,
    breakdown: slot.breakdown,
    wegzeitMinutenAnfahrt: slot.wegzeitMinutenAnfahrt,
    notes: slot.notes,
  };

  return (
    <div
      className="card"
      style={{
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            className="font-display"
            style={{
              fontSize: 15,
              fontWeight: 600,
              color: "var(--fg)",
              letterSpacing: "-.01em",
            }}
          >
            {dayLabel} ·{" "}
            <span className="font-mono" style={{ color: "var(--accent)" }}>
              {timeLabel}
            </span>
          </div>
          <DeltaLine delta={slot.delta} />
        </div>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={onPick}
        >
          Übernehmen
        </button>
      </div>

      <ScoreBreakdown s={breakdownData} variant="compact" />

      <StabilityBadges delta={slot.delta} wegzeitDeltaMin={slot.delta.wegzeitDeltaMin} />
    </div>
  );
}

function DeltaLine({ delta }: { delta: SlotDelta }) {
  const parts: string[] = [];
  if (delta.tageVerschiebung === 0 && delta.minutenVerschiebung === 0) {
    parts.push("gleicher Slot");
  } else if (delta.tageVerschiebung === 0) {
    if (delta.minutenVerschiebung > 0) {
      parts.push(`${delta.minutenVerschiebung} Min später`);
    } else {
      parts.push(`${Math.abs(delta.minutenVerschiebung)} Min früher`);
    }
  } else {
    const tag = Math.abs(delta.tageVerschiebung);
    const richtung = delta.tageVerschiebung > 0 ? "später" : "früher";
    parts.push(`${tag} ${tag === 1 ? "Tag" : "Tage"} ${richtung}`);
    if (delta.minutenVerschiebung !== 0) {
      const min = Math.abs(delta.minutenVerschiebung);
      parts.push(`${min} Min ${delta.minutenVerschiebung > 0 ? "später" : "früher"}`);
    }
  }
  return (
    <div style={{ fontSize: 12, color: "var(--fg-muted)", marginTop: 2 }}>
      {delta.tageVerschiebung > 0 ? "↗ " : delta.tageVerschiebung < 0 ? "↙ " : "→ "}
      {parts.join(" · ")}
    </div>
  );
}

function StabilityBadges({
  delta,
  wegzeitDeltaMin,
}: {
  delta: SlotDelta;
  wegzeitDeltaMin: number;
}) {
  const badges: { label: string; tone: "info" | "neutral" | "warn" | "success" }[] = [];
  if (!delta.maGewechselt) badges.push({ label: "Selber MA", tone: "info" });
  else badges.push({ label: "MA gewechselt", tone: "warn" });
  if (delta.selberWochentag) badges.push({ label: "Selber Wochentag", tone: "neutral" });
  if (delta.selbeUhrzeit) badges.push({ label: "Selbe Uhrzeit", tone: "neutral" });

  // Wegzeit-Delta
  const tone: "success" | "neutral" | "warn" =
    wegzeitDeltaMin <= -2 ? "success" : wegzeitDeltaMin >= 10 ? "warn" : "neutral";
  const wzLabel =
    wegzeitDeltaMin === 0
      ? "Wegzeit ±0"
      : wegzeitDeltaMin > 0
        ? `Wegzeit +${wegzeitDeltaMin} min`
        : `Wegzeit ${wegzeitDeltaMin} min`;
  badges.push({ label: wzLabel, tone });

  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      {badges.map((b) => (
        <span
          key={b.label}
          className={`pill ${pillClass(b.tone)}`}
          style={{ fontSize: 10 }}
        >
          {b.label}
        </span>
      ))}
    </div>
  );
}

function pillClass(tone: "info" | "neutral" | "warn" | "success"): string {
  switch (tone) {
    case "info":
      return "pill-info";
    case "warn":
      return "pill-warn";
    case "success":
      return "pill-success";
    default:
      return "";
  }
}
