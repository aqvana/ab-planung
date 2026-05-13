import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import Link from "next/link";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; tab?: string }>;
}) {
  const sp = await searchParams;
  const tab = sp.tab === "recovery" ? "recovery" : "email";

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
                  Passwort vergessen?
                </h1>
                <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                  Zwei Wege zurück in dein Konto
                </p>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="flex gap-2 mb-4 text-sm">
              <Link
                href="/forgot-password?tab=email"
                className={tab === "email" ? "btn-primary btn-sm" : "btn-ghost btn-sm"}
              >
                Per E-Mail
              </Link>
              <Link
                href="/forgot-password?tab=recovery"
                className={tab === "recovery" ? "btn-primary btn-sm" : "btn-ghost btn-sm"}
              >
                Mit Wiederherstellungs-Schlüssel
              </Link>
            </div>

            {sp.msg && <div className="info-card mb-4 text-sm">{decodeURIComponent(sp.msg)}</div>}

            {tab === "email" ? (
              <ForgotPasswordForm mode="email" />
            ) : (
              <ForgotPasswordForm mode="recovery" />
            )}

            <div className="mt-4 text-center">
              <Link
                href="/login"
                className="text-xs"
                style={{ color: "var(--fg-subtle)" }}
              >
                ← Zurück zur Anmeldung
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
