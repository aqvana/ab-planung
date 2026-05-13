"use client";

import { useState } from "react";

/**
 * Einmal-Anzeige des Setup-Links zum Kopieren wenn kein Mail-Versand verfügbar.
 * Owner kopiert die URL und gibt sie dem Pfleger über einen sicheren Kanal
 * (WhatsApp, persönlich, Signal) weiter.
 */
export function SetupLinkFlash({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="info-card mb-4 text-sm">
      <div className="font-medium mb-2" style={{ color: "var(--fg)" }}>
        Setup-Link erzeugt (Mail-Versand ist deaktiviert)
      </div>
      <div
        className="text-xs mb-2"
        style={{ color: "var(--fg-muted)" }}
      >
        Kopiere diesen Link und schicke ihn dem Pfleger über einen sicheren
        Kanal (persönlich, WhatsApp, Signal). Der Link ist 7 Tage gültig und
        wird nur einmal angezeigt.
      </div>
      <div
        className="font-mono text-xs"
        style={{
          padding: "8px 10px",
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: 4,
          wordBreak: "break-all",
          color: "var(--fg)",
          marginBottom: 8,
        }}
      >
        {url}
      </div>
      <button type="button" className="btn-primary btn-sm" onClick={copy}>
        {copied ? "✓ Kopiert" : "In Zwischenablage kopieren"}
      </button>
    </div>
  );
}
