"use client";

/**
 * Top-Level Error-Boundary für die gesamte App (auch außerhalb von App-Layout).
 * Wird gerendert wenn ein Error in der Root-Layout-Komponente passiert.
 *
 * MUSS html + body rendern weil es den Root-Layout ersetzt.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          padding: 0,
          fontFamily: "-apple-system, 'Segoe UI', sans-serif",
          background: "#08151a",
          color: "#e8f1f3",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            maxWidth: 480,
            margin: "0 24px",
            padding: 32,
            background: "#0f2128",
            border: "1px solid #1f3a45",
            borderRadius: 14,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>⚠</div>
          <h1
            style={{
              fontSize: 22,
              fontWeight: 600,
              margin: "0 0 8px",
              letterSpacing: "-0.02em",
            }}
          >
            Etwas ist schiefgelaufen
          </h1>
          <p
            style={{
              fontSize: 14,
              color: "#9bbac2",
              margin: "0 0 20px",
              lineHeight: 1.5,
            }}
          >
            Ein unerwarteter Fehler ist aufgetreten. Bitte lade die Seite neu
            oder versuche es in einigen Minuten erneut.
          </p>
          {error.digest && (
            <code
              style={{
                fontSize: 11,
                color: "#6d8d96",
                display: "block",
                marginBottom: 20,
                wordBreak: "break-all",
              }}
            >
              Fehler-Ref: {error.digest}
            </code>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              padding: "10px 20px",
              background: "linear-gradient(135deg, #3ab1c8 0%, #4dcb95 100%)",
              color: "white",
              border: "none",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Seite neu laden
          </button>
        </div>
      </body>
    </html>
  );
}
