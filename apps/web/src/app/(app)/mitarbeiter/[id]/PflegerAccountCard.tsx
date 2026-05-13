"use client";

import {
  pflegerEinladungSenden,
  pflegerAnmeldungDeaktivieren,
} from "@/lib/actions/mitarbeiter";

export function PflegerAccountCard({
  mitarbeiterId,
  email,
  account,
  hasGlobalUserId,
  mailEnabled,
}: {
  mitarbeiterId: string;
  email: string;
  account: {
    status: "INVITED" | "ACTIVE" | "DISABLED" | "LOCKED";
    lastLoginAt: Date | null;
    totpEnabled: boolean;
  } | null;
  hasGlobalUserId: boolean;
  mailEnabled: boolean;
}) {
  const statusPill = account
    ? account.status === "ACTIVE"
      ? "pill pill-success"
      : account.status === "INVITED"
        ? "pill pill-info"
        : account.status === "LOCKED"
          ? "pill pill-warn"
          : "pill pill-danger"
    : "pill pill-neutral";
  const statusLabel = account
    ? account.status === "ACTIVE"
      ? "Aktiv"
      : account.status === "INVITED"
        ? "Eingeladen — wartet auf Anmeldung"
        : account.status === "LOCKED"
          ? "Gesperrt (zu viele Fehl-Anmeldungen)"
          : "Deaktiviert"
    : "Keine Anmeldung verknüpft";

  return (
    <div className="card mt-4">
      <h2 className="card-header mb-2">Pfleger-Anmeldung</h2>
      <p className="card-sub mb-3">
        Verknüpftes Anmelde-Konto für die Tagesplan-Ansicht. Pflegekräfte
        melden sich mit ihrer E-Mail an und sehen dort nur ihre eigenen,
        freigegebenen Termine.
      </p>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          padding: "10px 14px",
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius)",
        }}
      >
        <span className={statusPill}>
          <span className="pill-dot" />
          {statusLabel}
        </span>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 13, color: "var(--fg)", fontWeight: 500 }}>
            {email}
          </div>
          <div
            className="text-xs"
            style={{ color: "var(--fg-subtle)", marginTop: 2 }}
          >
            {account?.lastLoginAt
              ? `Letzter Login: ${account.lastLoginAt.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`
              : "Noch nie angemeldet"}
            {account?.totpEnabled ? " · 2FA aktiv" : ""}
          </div>
        </div>

        {hasGlobalUserId ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {account?.status !== "ACTIVE" && (
              <form action={pflegerEinladungSenden} style={{ display: "inline" }}>
                <input type="hidden" name="mitarbeiterId" value={mitarbeiterId} />
                <button type="submit" className="btn-primary btn-sm">
                  {account?.status === "INVITED"
                    ? "Einladung erneut senden"
                    : "Einladen"}
                </button>
              </form>
            )}
            <form
              action={pflegerAnmeldungDeaktivieren}
              onSubmit={(e) => {
                if (
                  !window.confirm(
                    "Anmeldung wirklich deaktivieren? Mitarbeiter-Stammdaten bleiben erhalten.",
                  )
                ) {
                  e.preventDefault();
                }
              }}
              style={{ display: "inline" }}
            >
              <input type="hidden" name="mitarbeiterId" value={mitarbeiterId} />
              <button type="submit" className="btn-secondary btn-sm">
                Anmeldung deaktivieren
              </button>
            </form>
          </div>
        ) : (
          <span
            className="text-xs"
            style={{ color: "var(--fg-subtle)", fontStyle: "italic" }}
          >
            Wird beim nächsten Speichern automatisch verknüpft.
          </span>
        )}
      </div>

      <p
        className="text-xs"
        style={{ color: "var(--fg-subtle)", marginTop: 8, lineHeight: 1.5 }}
      >
        {mailEnabled
          ? `Ein Klick auf "Einladen" verschickt automatisch eine Setup-Mail an die hinterlegte Adresse. Der Pfleger setzt darüber sein Passwort und bekommt einen Wiederherstellungs-Schlüssel.`
          : `E-Mail-Versand ist nicht konfiguriert. Beim Einladen wird ein Setup-Link direkt auf dieser Seite angezeigt — kopiere ihn und gib ihn dem Pfleger über einen sicheren Kanal weiter.`}
      </p>
    </div>
  );
}
