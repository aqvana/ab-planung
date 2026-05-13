/**
 * Login-Stage-2: TOTP-Code-Challenge nach erfolgreicher Passwort-Verifikation.
 *
 * Pending-2FA-Session (`pending2fa: true`) wurde von /api/auth/login gesetzt.
 * Hier nimmt der User entweder den TOTP-Code aus seiner Authenticator-App
 * oder einen Backup-Code ein.
 */
import { redirect } from "next/navigation";
import Link from "next/link";
import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import { getSession } from "@/lib/session";
import { TwoFactorChallengeForm } from "./TwoFactorChallengeForm";

export const dynamic = "force-dynamic";

export default async function TwoFactorLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const session = await getSession();
  // Wer hier landet ohne pending2fa: entweder schon authenticated oder gar nicht eingeloggt
  if (!session) redirect("/login");
  if (!session.pending2fa) redirect("/dashboard");

  const sp = await searchParams;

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
                  style={{ fontSize: 22, fontWeight: 700, color: "var(--fg)" }}
                >
                  Bestätigungscode
                </h1>
                <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                  {session.email}
                </p>
              </div>
            </div>
          </div>
          <div className="card">
            {sp.msg === "invalid" && (
              <div className="danger-card mb-4 text-sm">
                Code nicht gültig — bitte erneut versuchen.
              </div>
            )}
            <p className="text-sm mb-4" style={{ color: "var(--fg-muted)" }}>
              Öffne deine Authenticator-App und gib den 6-stelligen Code ein.
              Wenn du dein Handy nicht zur Hand hast, kannst du auch einen
              <strong> Backup-Code </strong> verwenden.
            </p>
            <TwoFactorChallengeForm />
            <div className="mt-4 text-center text-xs" style={{ color: "var(--fg-subtle)" }}>
              <Link
                href="/api/auth/logout"
                style={{ color: "var(--accent)", textDecoration: "none" }}
              >
                Abbrechen und abmelden
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
