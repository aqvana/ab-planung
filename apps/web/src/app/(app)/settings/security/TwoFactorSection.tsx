"use client";

import { useEffect, useState, useTransition } from "react";

type Stage = "off" | "qr" | "verify" | "backup-codes";

type SetupResponse = {
  ok: true;
  secret: string;
  uri: string;
};

type EnableResponse =
  | { ok: true; backupCodes: string[] }
  | { ok: false; error: string };

export function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const [stage, setStage] = useState<Stage>(enabled ? "off" : "off");
  const [secret, setSecret] = useState<string>("");
  const [uri, setUri] = useState<string>("");
  const [qrSvg, setQrSvg] = useState<string>("");
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [confirmedBackup, setConfirmedBackup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!uri) return;
    let cancelled = false;
    (async () => {
      const qrcode = await import("qrcode");
      const svg = await qrcode.toString(uri, { type: "svg", margin: 1, width: 220 });
      if (!cancelled) setQrSvg(svg);
    })();
    return () => {
      cancelled = true;
    };
  }, [uri]);

  if (enabled) {
    return (
      <div className="card mt-4">
        <h2 className="card-header text-base mb-2">Zwei-Faktor-Authentifizierung</h2>
        <p className="text-sm mb-3" style={{ color: "var(--fg-muted)" }}>
          2FA ist aktiv — beim Login wird zusätzlich ein 6-stelliger Code aus
          deiner Authenticator-App abgefragt.
        </p>
        <div className="flex gap-2 flex-wrap">
          <form action="/api/auth/2fa/regenerate-backup" method="POST">
            <button type="submit" className="btn-secondary btn-sm">
              Neue Backup-Codes erzeugen
            </button>
          </form>
          <form
            action="/api/auth/2fa/disable"
            method="POST"
            onSubmit={(e) => {
              if (
                !window.confirm(
                  "2FA wirklich deaktivieren? Dein Konto wird danach nur noch per Passwort geschützt.",
                )
              )
                e.preventDefault();
            }}
          >
            <button type="submit" className="btn-secondary btn-sm">
              2FA deaktivieren
            </button>
          </form>
        </div>
      </div>
    );
  }

  const startSetup = () => {
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = (await res.json()) as
        | SetupResponse
        | { ok: false; error: string };
      if (!data.ok) {
        setError(data.error);
        return;
      }
      setSecret(data.secret);
      setUri(data.uri);
      setStage("qr");
    });
  };

  const verify = () => {
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError("Bitte den 6-stelligen Code eingeben.");
      return;
    }
    startTransition(async () => {
      const form = new FormData();
      form.set("code", code);
      const res = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as EnableResponse;
      if (!data.ok) {
        setError(data.error ?? "Code ungültig.");
        return;
      }
      setBackupCodes(data.backupCodes);
      setStage("backup-codes");
    });
  };

  return (
    <div className="card mt-4">
      <h2 className="card-header text-base mb-2">Zwei-Faktor-Authentifizierung</h2>

      {stage === "off" && (
        <>
          <p className="text-sm mb-3" style={{ color: "var(--fg-muted)" }}>
            Zusätzlicher Schutz beim Login: nach dem Passwort wird ein
            6-stelliger Code aus deiner Authenticator-App abgefragt
            (z.B. Google Authenticator, Authy, 1Password).
          </p>
          {error && <div className="danger-card mb-3 text-sm">{error}</div>}
          <button
            type="button"
            className="btn-primary"
            onClick={startSetup}
            disabled={pending}
          >
            {pending ? "…" : "2FA einrichten"}
          </button>
        </>
      )}

      {stage === "qr" && (
        <>
          <p className="text-sm mb-3" style={{ color: "var(--fg-muted)" }}>
            <strong>Schritt 1:</strong> Scanne diesen QR-Code mit deiner
            Authenticator-App.
          </p>
          {qrSvg && (
            <div
              style={{
                display: "inline-block",
                padding: 12,
                background: "#ffffff",
                borderRadius: 6,
                border: "1px solid var(--border)",
              }}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}
          <p className="text-xs mt-3" style={{ color: "var(--fg-subtle)" }}>
            Du kannst den Schlüssel auch manuell eingeben:
          </p>
          <code
            className="font-mono"
            style={{
              display: "block",
              padding: "6px 10px",
              background: "var(--surface-2)",
              borderRadius: 4,
              fontSize: 12,
              marginBottom: 12,
              wordBreak: "break-all",
            }}
          >
            {secret}
          </code>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setStage("verify")}
          >
            Weiter
          </button>
        </>
      )}

      {stage === "verify" && (
        <>
          <p className="text-sm mb-3" style={{ color: "var(--fg-muted)" }}>
            <strong>Schritt 2:</strong> Tippe den aktuellen 6-stelligen Code
            aus deiner App ein:
          </p>
          {error && <div className="danger-card mb-3 text-sm">{error}</div>}
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            className="input font-mono"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{
              fontSize: 18,
              textAlign: "center",
              letterSpacing: 4,
              maxWidth: 200,
              marginBottom: 12,
            }}
            placeholder="123456"
            autoFocus
          />
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={verify}
              disabled={pending}
            >
              {pending ? "Prüfe …" : "Aktivieren"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setStage("qr")}
            >
              Zurück
            </button>
          </div>
        </>
      )}

      {stage === "backup-codes" && (
        <>
          <div className="warn-card mb-3 text-sm">
            <strong>Wichtig:</strong> Diese 10 Backup-Codes sind dein Notausgang,
            falls du dein Handy verlierst. Drucke sie aus oder speichere sie
            sicher. Jeder Code funktioniert nur ein einziges Mal — und wir
            zeigen sie dir nicht erneut.
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: 6,
              padding: 14,
              background: "var(--surface-2)",
              borderRadius: 8,
              border: "1px solid var(--border)",
              marginBottom: 12,
            }}
          >
            {backupCodes.map((c, i) => (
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
                <span
                  style={{ color: "var(--fg-subtle)", fontSize: 11, minWidth: 18 }}
                >
                  {i + 1}.
                </span>
                <span style={{ color: "var(--fg)", fontWeight: 500 }}>{c}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mb-3">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                navigator.clipboard.writeText(backupCodes.join("\n"));
              }}
            >
              Kopieren
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => window.print()}
            >
              Drucken
            </button>
          </div>
          <label className="flex items-start gap-2 cursor-pointer text-sm mb-3">
            <input
              type="checkbox"
              checked={confirmedBackup}
              onChange={(e) => setConfirmedBackup(e.target.checked)}
              style={{ marginTop: 4 }}
            />
            <span>Ich habe die Backup-Codes sicher gespeichert.</span>
          </label>
          <a
            href="/settings/security?msg=2fa-on"
            className={confirmedBackup ? "btn-primary" : "btn-secondary"}
            style={{
              pointerEvents: confirmedBackup ? "auto" : "none",
              opacity: confirmedBackup ? 1 : 0.5,
            }}
          >
            Fertig
          </a>
        </>
      )}
    </div>
  );
}
