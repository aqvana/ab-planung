import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import { redirect } from "next/navigation";
import { getSession, clearSessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const { msg } = await searchParams;

  // Wenn schon eingeloggt → richtige Ziel-Seite
  if (msg !== "no-tenant" && msg !== "logged-out") {
    const session = await getSession();
    if (session) {
      if (session.isPlatformAdmin && !session.tenantSlug) redirect("/admin/global");
      if (session.tenantSlug) redirect("/dashboard");
      await clearSessionCookie();
    }
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)" }}>
      <header
        className="h-14 px-6 flex items-center justify-between border-b"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <BrandWord size={16} showMark markSize={26} />
        <ThemeToggle />
      </header>
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="brand-hero" style={{ padding: 28, marginBottom: 16 }}>
            <div className="flex items-center gap-3 relative" style={{ zIndex: 1 }}>
              <BrandMark size={56} />
              <div>
                <h1
                  className="font-display"
                  style={{
                    fontSize: 24,
                    fontWeight: 700,
                    color: "var(--fg)",
                    lineHeight: 1.1,
                    margin: 0,
                  }}
                >
                  Willkommen zurück
                </h1>
                <p style={{ fontSize: 13, color: "var(--fg-muted)", margin: "4px 0 0" }}>
                  Mit Ihrem Alltagsbegleiter-Konto anmelden
                </p>
              </div>
            </div>
          </div>
          <div className="card">

            {msg === "invalid" && (
              <div className="warn-card mb-4">E-Mail oder Passwort ist nicht korrekt.</div>
            )}
            {msg === "locked" && (
              <div className="danger-card mb-4">
                Konto vorübergehend gesperrt — bitte in 15 Minuten erneut versuchen.
              </div>
            )}
            {msg === "rate-limited" && (
              <div className="danger-card mb-4">
                Zu viele Versuche — bitte später erneut versuchen.
              </div>
            )}
            {msg === "logged-out" && (
              <div className="info-card mb-4">Sie wurden abgemeldet.</div>
            )}
            {msg === "no-tenant" && (
              <div className="warn-card mb-4">
                Kein Standort zugeordnet. Bitte beim Owner melden.
              </div>
            )}
            {msg === "2fa-required" && (
              <div className="warn-card mb-4">
                Für dieses Konto ist Zwei-Faktor-Authentifizierung aktiv —
                bitte den 6-stelligen Code aus der Authenticator-App nach dem
                Login eingeben.
              </div>
            )}
            {msg === "password-reset-ok" && (
              <div className="success-card mb-4">
                Passwort wurde gesetzt. Bitte melde dich jetzt mit dem neuen
                Passwort an.
              </div>
            )}
            {msg === "already-setup" && (
              <div className="info-card mb-4">
                Dein Konto wurde bereits eingerichtet — du kannst dich direkt
                anmelden.
              </div>
            )}

            <form action="/api/auth/login" method="POST" className="space-y-4">
              <div>
                <label className="label" htmlFor="email">
                  E-Mail
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  className="input"
                  placeholder="vorname.nachname@firma.de"
                />
              </div>
              <div>
                <label className="label" htmlFor="password">
                  Passwort
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="input"
                />
              </div>
              <button type="submit" className="btn-primary w-full">
                Anmelden
              </button>
            </form>

            <div
              className="mt-6 text-center text-xs"
              style={{ color: "var(--fg-subtle)" }}
            >
              <a
                href="/forgot-password"
                style={{ color: "var(--accent)", textDecoration: "none" }}
              >
                Passwort vergessen?
              </a>
            </div>
          </div>

          <div
            className="mt-6 text-center text-xs"
            style={{ color: "var(--fg-subtle)" }}
          >
            Multi-Standort-Planungssystem · {new Date().getFullYear()}
          </div>
        </div>
      </main>
    </div>
  );
}
