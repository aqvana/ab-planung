"use client";

import { useState } from "react";

export function BackupCodesView({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="card">
      <div className="warn-card mb-4 text-sm">
        <strong>Wichtig:</strong> Diese Codes sind dein Notausgang, falls du
        dein Handy verlierst. Speichere sie sicher — wir zeigen sie nicht
        erneut. Alte Backup-Codes sind jetzt ungültig.
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 6,
          padding: 14,
          background: "var(--surface-2)",
          borderRadius: 8,
          marginBottom: 12,
        }}
      >
        {codes.map((c, i) => (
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
            <span style={{ color: "var(--fg-subtle)", fontSize: 11, minWidth: 18 }}>
              {i + 1}.
            </span>
            <span style={{ color: "var(--fg)", fontWeight: 500 }}>{c}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => {
            navigator.clipboard.writeText(codes.join("\n"));
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
          }}
        >
          {copied ? "✓ Kopiert" : "Kopieren"}
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => window.print()}
        >
          Drucken
        </button>
      </div>
    </div>
  );
}
