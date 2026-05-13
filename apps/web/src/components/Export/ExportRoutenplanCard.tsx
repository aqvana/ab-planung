"use client";

import { useState } from "react";

/**
 * Inline-Card mit Date-Range-Picker für Routenplan-Excel-Download.
 * Wird in der MA-Detail-Page genutzt.
 */
export function ExportRoutenplanCard({
  mitarbeiterId,
  mitarbeiterName,
}: {
  mitarbeiterId: string;
  mitarbeiterName: string;
}) {
  // Default-Range: heute bis +7 Tage
  const today = new Date();
  const inWeek = new Date(today.getTime() + 7 * 86400000);
  const [von, setVon] = useState<string>(toIso(today));
  const [bis, setBis] = useState<string>(toIso(inWeek));

  const href = `/api/export/routenplan?mitarbeiter=${encodeURIComponent(
    mitarbeiterId,
  )}&von=${encodeURIComponent(von)}&bis=${encodeURIComponent(bis)}`;

  return (
    <div className="card mt-4">
      <h2 className="card-header mb-3">Routenplan exportieren</h2>
      <p className="text-xs mb-3" style={{ color: "var(--fg-subtle)" }}>
        Excel-Datei mit allen eingeplanten und durchgeführten Terminen von
        {" "}
        {mitarbeiterName} im gewählten Zeitraum. Ohne Telefon, Pflegegrad oder
        Notizen — sicher zum Mitnehmen.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="export-von">
            Von
          </label>
          <input
            id="export-von"
            type="date"
            className="input"
            value={von}
            onChange={(e) => setVon(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="export-bis">
            Bis
          </label>
          <input
            id="export-bis"
            type="date"
            className="input"
            value={bis}
            onChange={(e) => setBis(e.target.value)}
          />
        </div>
        <a
          href={href}
          className="btn-primary"
          download
          style={{ minHeight: 40, alignItems: "center", display: "inline-flex" }}
        >
          Excel herunterladen
        </a>
      </div>
    </div>
  );
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function pad(n: number): string {
  return String(n).padStart(2, "0");
}
