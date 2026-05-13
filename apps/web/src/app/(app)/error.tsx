"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Error-Boundary für die (app)-Route-Gruppe. Behält die Sidebar + TopBar
 * intakt, ersetzt nur den Page-Inhalt.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Sichtbar in der DevTools-Console für schnelle Diagnose
    // eslint-disable-next-line no-console
    console.error("[AppError]", error);
  }, [error]);
  return (
    <div className="flex-1 overflow-y-auto px-6 lg:px-10 py-6 lg:py-8">
      <div className="card-elevated" style={{ maxWidth: 560 }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 48,
            height: 48,
            borderRadius: "50%",
            background: "var(--danger-soft)",
            color: "var(--danger)",
            marginBottom: 14,
          }}
        >
          <svg
            width="24"
            height="24"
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
        <h2
          className="font-display"
          style={{
            fontSize: 20,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            margin: "0 0 6px",
          }}
        >
          Diese Seite konnte nicht geladen werden
        </h2>
        <p
          style={{
            fontSize: 13.5,
            color: "var(--fg-muted)",
            lineHeight: 1.55,
            margin: "0 0 16px",
          }}
        >
          Ein Fehler ist aufgetreten — möglicherweise ist die Datenbank-Verbindung
          kurz weg oder ein Datensatz fehlt. Versuche es nochmal oder navigiere
          zurück zum Dashboard.
        </p>
        {error.digest && (
          <code
            className="font-mono"
            style={{
              display: "inline-block",
              fontSize: 11,
              color: "var(--fg-subtle)",
              marginBottom: 8,
              padding: "4px 8px",
              background: "var(--surface-2)",
              borderRadius: "var(--radius-sm)",
            }}
          >
            {error.digest}
          </code>
        )}
        {error.message && (
          <details
            style={{
              fontSize: 11,
              color: "var(--fg-muted)",
              marginBottom: 16,
              background: "var(--surface-2)",
              padding: 10,
              borderRadius: "var(--radius-sm)",
            }}
          >
            <summary
              style={{ cursor: "pointer", color: "var(--fg-subtle)" }}
            >
              Technische Details
            </summary>
            <pre
              className="font-mono"
              style={{
                margin: "8px 0 0",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontSize: 10.5,
                lineHeight: 1.5,
              }}
            >
              {error.message}
              {error.stack ? `\n\n${error.stack}` : ""}
            </pre>
          </details>
        )}
        <div
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
        >
          <button type="button" onClick={reset} className="btn-primary btn-sm">
            Erneut versuchen
          </button>
          <Link href="/dashboard" className="btn-secondary btn-sm">
            Zum Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
