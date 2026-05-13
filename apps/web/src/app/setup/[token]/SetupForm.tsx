"use client";

import { useState, useTransition } from "react";

export function SetupForm({ token }: { token: string }) {
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw1.length < 10) {
      setError("Passwort muss mindestens 10 Zeichen lang sein.");
      return;
    }
    if (pw1 !== pw2) {
      setError("Die beiden Passwörter stimmen nicht überein.");
      return;
    }
    startTransition(async () => {
      const form = new FormData();
      form.set("token", token);
      form.set("password", pw1);
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        body: form,
      });
      if (res.redirected) {
        window.location.href = res.url;
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Fehler beim Einrichten — bitte erneut versuchen.");
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && <div className="danger-card text-sm">{error}</div>}
      <div>
        <label className="label" htmlFor="pw1">
          Neues Passwort
        </label>
        <input
          id="pw1"
          name="pw1"
          type="password"
          className="input"
          autoComplete="new-password"
          required
          minLength={10}
          value={pw1}
          onChange={(e) => setPw1(e.target.value)}
          placeholder="mind. 10 Zeichen"
        />
      </div>
      <div>
        <label className="label" htmlFor="pw2">
          Passwort wiederholen
        </label>
        <input
          id="pw2"
          name="pw2"
          type="password"
          className="input"
          autoComplete="new-password"
          required
          minLength={10}
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
        />
      </div>
      <button
        type="submit"
        className="btn-primary w-full"
        disabled={pending}
      >
        {pending ? "Wird eingerichtet …" : "Konto einrichten"}
      </button>
    </form>
  );
}
