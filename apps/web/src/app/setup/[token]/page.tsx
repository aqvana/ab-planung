/**
 * Setup-Page: erster Login eines eingeladenen Pflegers/Team-Mitglieds.
 *
 * Token wird gegen DB validiert. Bei Erfolg: Form für Passwort + Bestätigung.
 * Nach Submit: Passwort gehashed, GlobalUser ACTIVE, Recovery-Key einmalig
 * angezeigt, Auto-Login → /me/heute.
 */
import { redirect } from "next/navigation";
import Link from "next/link";
import { getRegistryClient } from "@abp/prisma-registry";
import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import { hashToken } from "@/lib/auth/tokens";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;

  const registry = getRegistryClient();
  const tokenHash = hashToken(token);
  const setupToken = await registry.setupToken.findUnique({
    where: { tokenHash },
    include: { globalUser: { select: { id: true, email: true, displayName: true, status: true } } },
  });

  // Invalid / unbekannter Token
  if (!setupToken) {
    return <ErrorShell reason="invalid" />;
  }
  // Schon verwendet
  if (setupToken.usedAt) {
    return <ErrorShell reason="used" />;
  }
  // Abgelaufen
  if (setupToken.expiresAt < new Date()) {
    return <ErrorShell reason="expired" />;
  }

  // Bereits aktiviert (z.B. via anderem Pfad)
  if (setupToken.globalUser.status === "ACTIVE") {
    redirect("/login?msg=already-setup");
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
                  style={{ fontSize: 22, fontWeight: 700, color: "var(--fg)" }}
                >
                  Willkommen
                </h1>
                <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                  Konto einrichten · {setupToken.globalUser.email}
                </p>
              </div>
            </div>
          </div>
          <div className="card">
            {sp.msg && <div className="danger-card mb-4 text-sm">{sp.msg}</div>}
            <p className="text-sm mb-4" style={{ color: "var(--fg-muted)" }}>
              Bitte vergib jetzt ein sicheres Passwort. Du kannst dich danach
              direkt anmelden.
            </p>
            <SetupForm token={token} />
          </div>
        </div>
      </main>
    </div>
  );
}

function ErrorShell({ reason }: { reason: "invalid" | "used" | "expired" }) {
  const map = {
    invalid: {
      title: "Link ungültig",
      text: "Dieser Einrichtungs-Link ist nicht bekannt. Bitte beim Owner nach einer neuen Einladung fragen.",
    },
    used: {
      title: "Link bereits verwendet",
      text: "Dein Konto wurde bereits eingerichtet. Du kannst dich direkt anmelden.",
    },
    expired: {
      title: "Link abgelaufen",
      text: "Der Einrichtungs-Link ist nicht mehr gültig. Bitte beim Owner einen neuen anfordern.",
    },
  };
  const m = map[reason];
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)" }}>
      <header
        className="h-14 px-6 flex items-center"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <BrandWord size={16} showMark markSize={26} />
      </header>
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="card">
            <h1
              className="font-display mb-2"
              style={{ fontSize: 20, fontWeight: 600, color: "var(--fg)" }}
            >
              {m.title}
            </h1>
            <p className="text-sm mb-4" style={{ color: "var(--fg-muted)" }}>
              {m.text}
            </p>
            <Link href="/login" className="btn-primary">
              Zur Anmeldung
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
