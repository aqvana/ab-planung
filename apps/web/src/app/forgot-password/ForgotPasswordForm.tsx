"use client";

import { useState, useTransition } from "react";

export function ForgotPasswordForm({ mode }: { mode: "email" | "recovery" }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      const endpoint =
        mode === "email"
          ? "/api/auth/reset/request"
          : "/api/auth/reset/recovery";
      const res = await fetch(endpoint, {
        method: "POST",
        body: form,
      });
      if (res.redirected) {
        window.location.href = res.url;
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Fehler — bitte erneut versuchen.");
        return;
      }
      setSuccess(true);
    });
  };

  if (mode === "email") {
    return (
      <form onSubmit={handleSubmit} className="space-y-3">
        {success ? (
          <div className="success-card text-sm">
            Falls ein Konto mit dieser E-Mail existiert, wurde gerade ein
            Reset-Link verschickt. Schau in dein Postfach (auch Spam).
          </div>
        ) : (
          <>
            {error && <div className="danger-card text-sm">{error}</div>}
            <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
              Wir schicken dir einen Link an deine hinterlegte E-Mail. Klick
              darauf und setze ein neues Passwort.
            </p>
            <div>
              <label className="label" htmlFor="email">
                E-Mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                className="input"
                required
                autoComplete="email"
                placeholder="dein.name@beispiel.de"
              />
            </div>
            <button
              type="submit"
              className="btn-primary w-full"
              disabled={pending}
            >
              {pending ? "Wird verschickt …" : "Reset-Link anfordern"}
            </button>
          </>
        )}
      </form>
    );
  }

  // Recovery-Modus
  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && <div className="danger-card text-sm">{error}</div>}
      <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
        Gib deine E-Mail und den 12-Wörter-Wiederherstellungs-Schlüssel ein,
        den du beim ersten Login erhalten hast. Dann kannst du direkt ein
        neues Passwort setzen.
      </p>
      <div>
        <label className="label" htmlFor="r-email">
          E-Mail
        </label>
        <input
          id="r-email"
          name="email"
          type="email"
          className="input"
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label className="label" htmlFor="r-recovery">
          Wiederherstellungs-Schlüssel (12 Wörter)
        </label>
        <textarea
          id="r-recovery"
          name="recoveryKey"
          className="textarea font-mono"
          required
          rows={3}
          placeholder="apfel banane sonne …"
          style={{ fontSize: 13 }}
        />
      </div>
      <div>
        <label className="label" htmlFor="r-pw">
          Neues Passwort
        </label>
        <input
          id="r-pw"
          name="password"
          type="password"
          className="input"
          autoComplete="new-password"
          required
          minLength={10}
          placeholder="mind. 10 Zeichen"
        />
      </div>
      <button
        type="submit"
        className="btn-primary w-full"
        disabled={pending}
      >
        {pending ? "Wird gesetzt …" : "Passwort setzen"}
      </button>
    </form>
  );
}
