"use client";

import { useState } from "react";
import { MaPreview } from "../TerminQuickModal/MaPreview";

/**
 * Wiederverwendbarer Mitarbeiter-Auswahl-Block mit Live-Tagesplan-Vorschau.
 *
 * Wird im Quick-Modal und auch auf der Termin-Detail-Page verwendet.
 *
 * Verhalten:
 * 1. User wählt MA aus Dropdown (Liste enthält alle aktiven MA, optional mit
 *    Score-Pille wenn analyseScores vorhanden).
 * 2. Sobald ein MA gewählt ist, wird per MaPreview-Komponente sein Tagesplan
 *    für den Termin-Tag geladen — zeigt Konflikt, Auslastung, Anfahrtszeit.
 * 3. „Zuweisen"-Button postet an /api/termine/[id]/zuweisen — Page reloaded.
 */

export type MaOption = {
  id: string;
  vorname: string;
  nachname: string;
  /** Anstellungsart-Code (z.B. TZ20, VZ40) für das Dropdown-Label */
  anstellungsCode?: string;
};

export type MaScoreHint = {
  mitarbeiterId: string;
  gesamt: number;
  ampel: "GRUEN" | "GELB" | "ROT";
};

export function MaPickerWithPreview({
  terminId,
  terminStart,
  terminEnde,
  currentMaId,
  maList,
  scores,
}: {
  terminId: string;
  /** ISO-String des Termin-Starts (für MaPreview) */
  terminStart: string;
  terminEnde: string;
  currentMaId: string | null;
  maList: MaOption[];
  /** Optional: bereits berechnete Multi-Scores für das Dropdown-Label */
  scores?: MaScoreHint[];
}) {
  const [maPicker, setMaPicker] = useState<string>("");

  const labelFor = (m: MaOption): string => {
    const base = `${m.nachname}, ${m.vorname}${m.anstellungsCode ? ` · ${m.anstellungsCode}` : ""}`;
    const score = scores?.find((s) => s.mitarbeiterId === m.id);
    if (!score) return base;
    const ampelEmoji =
      score.ampel === "GRUEN" ? "🟢" : score.ampel === "GELB" ? "🟡" : "🔴";
    return `${base} · Score ${Math.round(score.gesamt * 100)} ${ampelEmoji}`;
  };

  return (
    <div>
      <div
        className="text-[11px] uppercase tracking-wide font-medium mb-2"
        style={{ color: "var(--fg-subtle)" }}
      >
        Mitarbeiter zuweisen / ändern
      </div>
      <form
        action={`/api/termine/${terminId}/zuweisen`}
        method="POST"
        className="flex gap-2 items-end"
      >
        <div className="flex-1">
          <select
            name="mitarbeiterId"
            className="select"
            value={maPicker}
            onChange={(e) => setMaPicker(e.target.value)}
            required
          >
            <option value="">— Mitarbeiter wählen, Tagesplan vergleichen —</option>
            {maList.map((m) => (
              <option key={m.id} value={m.id}>
                {labelFor(m)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-primary" disabled={!maPicker}>
          Zuweisen
        </button>
      </form>

      {maPicker && (
        <div className="mt-3">
          <MaPreview
            maId={maPicker}
            terminStart={terminStart}
            terminEnde={terminEnde}
            terminId={terminId}
            currentMaId={currentMaId}
          />
        </div>
      )}
    </div>
  );
}
