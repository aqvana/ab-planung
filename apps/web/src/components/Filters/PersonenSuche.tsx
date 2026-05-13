"use client";

import { useKalenderFilter } from "./KalenderFilterContext";

/**
 * Live-Suchfeld für den Termin-Kalender. Filter passiert client-side über
 * `KalenderFilterContext` — kein URL-Push, kein Server-Re-Render → das Input
 * behält den Fokus und filtert instant beim Tippen.
 *
 * Token-Suche: „müller helmut" matcht egal in welcher Reihenfolge die Felder
 * im Termin stehen. Siehe `tokenMatch` in `KalenderFilterContext.tsx`.
 */
export function PersonenSuche({
  placeholder = "Patient oder Mitarbeiter suchen …",
}: {
  placeholder?: string;
}) {
  const { q, setQ } = useKalenderFilter();

  function clear() {
    setQ("");
  }

  return (
    <div
      style={{
        position: "relative",
        minWidth: 240,
        maxWidth: 360,
        flex: "1 1 240px",
      }}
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
        style={{
          position: "absolute",
          left: 11,
          top: "50%",
          transform: "translateY(-50%)",
          color: "var(--fg-subtle)",
          pointerEvents: "none",
        }}
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        type="search"
        className="input"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label="Personen-Suche"
        autoComplete="off"
        spellCheck={false}
        style={{ paddingLeft: 32, paddingRight: q ? 32 : 12 }}
      />
      {q && (
        <button
          type="button"
          onClick={clear}
          aria-label="Suche löschen"
          title="Suche löschen"
          style={{
            position: "absolute",
            right: 6,
            top: "50%",
            transform: "translateY(-50%)",
            width: 22,
            height: 22,
            borderRadius: "var(--radius-sm)",
            background: "transparent",
            border: "none",
            color: "var(--fg-subtle)",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      )}
    </div>
  );
}
