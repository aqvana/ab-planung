"use client";

import Link from "next/link";

/**
 * Error-Boundary auf Root-Level (innerhalb des Layouts). Behält den
 * Root-Layout (html/body/Fonts/Theme) intakt, ersetzt nur die Page.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      style={{
        minHeight: "calc(100vh - 0px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
      }}
    >
      <div
        className="card-elevated"
        style={{
          maxWidth: 520,
          width: "100%",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 56,
            height: 56,
            borderRadius: "50%",
            background: "var(--danger-soft)",
            color: "var(--danger)",
            marginBottom: 16,
          }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 4 2 20h20L12 4Z" />
            <path d="M12 10v5M12 18v.5" />
          </svg>
        </div>
        <h1
          className="font-display"
          style={{
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            margin: "0 0 8px",
          }}
        >
          Etwas ist schiefgelaufen
        </h1>
        <p
          style={{
            fontSize: 13.5,
            color: "var(--fg-muted)",
            lineHeight: 1.6,
            margin: "0 0 20px",
          }}
        >
          Beim Laden dieser Seite ist ein Fehler aufgetreten. Du kannst die
          Seite neu laden — wenn das Problem weiterhin besteht, melde dich bei
          deinem Standort-Leiter.
        </p>
        {error.digest && (
          <code
            className="font-mono"
            style={{
              display: "block",
              fontSize: 11,
              color: "var(--fg-subtle)",
              marginBottom: 20,
              padding: "6px 10px",
              background: "var(--surface-2)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            Fehler-Ref: {error.digest}
          </code>
        )}
        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <button type="button" onClick={reset} className="btn-primary">
            Seite neu laden
          </button>
          <Link href="/dashboard" className="btn-secondary">
            Zurück zum Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
