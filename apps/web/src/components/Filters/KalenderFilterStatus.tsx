"use client";

import { useKalenderFilter } from "./KalenderFilterContext";

/**
 * Info-Bar, die anzeigt wenn der Personen-Filter aktiv ist + Reset-Link.
 * Erscheint nur wenn `q` nicht leer ist.
 */
export function KalenderFilterStatus() {
  const { q, setQ } = useKalenderFilter();
  if (!q.trim()) return null;

  return (
    <div
      className="info-card mb-3 text-sm"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <span>
        Filter aktiv: <strong>„{q}"</strong> — nur passende Personen werden im
        Kalender / in der Liste angezeigt.
      </span>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setQ("")}>
        Filter zurücksetzen
      </button>
    </div>
  );
}
