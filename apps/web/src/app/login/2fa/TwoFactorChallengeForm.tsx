"use client";

import { useState, useTransition } from "react";

export function TwoFactorChallengeForm() {
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const form = new FormData();
      form.set("code", code);
      form.set("mode", useBackup ? "backup" : "totp");
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        body: form,
      });
      if (res.redirected) {
        window.location.href = res.url;
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Ungültiger Code.");
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && <div className="danger-card text-sm">{error}</div>}
      <div>
        <label className="label" htmlFor="code">
          {useBackup ? "Backup-Code" : "Authenticator-Code"}
        </label>
        <input
          id="code"
          name="code"
          type="text"
          inputMode={useBackup ? "text" : "numeric"}
          autoComplete="one-time-code"
          className="input font-mono"
          required
          maxLength={useBackup ? 10 : 6}
          pattern={useBackup ? undefined : "[0-9]{6}"}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={useBackup ? "XXXX-XXXX" : "123456"}
          style={{ letterSpacing: 4, fontSize: 18, textAlign: "center" }}
          autoFocus
        />
      </div>
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Prüfe …" : "Anmelden"}
      </button>
      <button
        type="button"
        className="btn-ghost btn-sm w-full"
        onClick={() => {
          setUseBackup(!useBackup);
          setCode("");
          setError(null);
        }}
      >
        {useBackup
          ? "← Zurück zum Authenticator-Code"
          : "Backup-Code stattdessen verwenden"}
      </button>
    </form>
  );
}
