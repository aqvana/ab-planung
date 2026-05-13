"use client";

import { useState } from "react";

export function RecoveryKeyCard({ recoveryKey }: { recoveryKey: string }) {
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);

  const words = recoveryKey.split(" ");

  return (
    <div className="card">
      <h2 className="card-header text-base mb-3">
        Dein Wiederherstellungs-Schlüssel
      </h2>
      <div className="warn-card text-sm mb-4">
        <strong>Wichtig:</strong> Schreib diese 12 Wörter auf oder speichere
        sie in deinem Passwort-Manager. Mit diesen Wörtern kannst du dein
        Passwort selbst zurücksetzen, falls du es vergisst. <strong>Wir
        können dir diesen Schlüssel nicht erneut zeigen.</strong>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 8,
          padding: 14,
          background: "var(--surface-2)",
          borderRadius: 8,
          border: "1px solid var(--border)",
          marginBottom: 12,
        }}
      >
        {words.map((w, i) => (
          <div
            key={i}
            className="font-mono"
            style={{
              padding: "8px 10px",
              background: "var(--surface)",
              borderRadius: 4,
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span style={{ color: "var(--fg-subtle)", fontSize: 11, minWidth: 14 }}>
              {i + 1}.
            </span>
            <span style={{ color: "var(--fg)", fontWeight: 500 }}>{w}</span>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mb-4">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            navigator.clipboard.writeText(recoveryKey);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          }}
        >
          {copied ? "✓ Kopiert" : "In Zwischenablage kopieren"}
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => window.print()}
        >
          Drucken
        </button>
      </div>

      <label
        className="flex items-start gap-2 cursor-pointer mb-4 text-sm"
        style={{ color: "var(--fg)" }}
      >
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          style={{ marginTop: 4 }}
        />
        <span>
          Ich habe den Wiederherstellungs-Schlüssel sicher gespeichert und
          verstehe, dass er nur einmal angezeigt wird.
        </span>
      </label>

      <a
        href="/dashboard"
        className={confirmed ? "btn-primary w-full" : "btn-secondary w-full"}
        style={{
          pointerEvents: confirmed ? "auto" : "none",
          opacity: confirmed ? 1 : 0.5,
          textAlign: "center",
          minHeight: 40,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Weiter zur Einsatzplanung
      </a>
    </div>
  );
}
