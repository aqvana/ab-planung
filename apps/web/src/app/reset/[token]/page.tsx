/**
 * Reset-Page: User klickt Reset-Link aus E-Mail → setzt neues Passwort.
 */
import Link from "next/link";
import { getRegistryClient } from "@abp/prisma-registry";
import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import { hashToken } from "@/lib/auth/tokens";
import { ResetForm } from "./ResetForm";

export const dynamic = "force-dynamic";

export default async function ResetPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const registry = getRegistryClient();
  const tokenHash = hashToken(token);
  const resetToken = await registry.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { id: true, usedAt: true, expiresAt: true },
  });

  if (!resetToken) {
    return <ErrorShell reason="invalid" />;
  }
  if (resetToken.usedAt) {
    return <ErrorShell reason="used" />;
  }
  if (resetToken.expiresAt < new Date()) {
    return <ErrorShell reason="expired" />;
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
                  Neues Passwort setzen
                </h1>
              </div>
            </div>
          </div>
          <div className="card">
            <ResetForm token={token} />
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
      text: "Dieser Reset-Link ist nicht bekannt.",
    },
    used: {
      title: "Link bereits verwendet",
      text: "Dieser Reset-Link wurde schon einmal verwendet. Fordere bei Bedarf einen neuen an.",
    },
    expired: {
      title: "Link abgelaufen",
      text: "Reset-Links sind nur 1 Stunde gültig. Fordere einen neuen an.",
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
              style={{ fontSize: 20, fontWeight: 600 }}
            >
              {m.title}
            </h1>
            <p className="text-sm mb-4" style={{ color: "var(--fg-muted)" }}>
              {m.text}
            </p>
            <div className="flex gap-2">
              <Link href="/forgot-password" className="btn-primary">
                Neuen Link anfordern
              </Link>
              <Link href="/login" className="btn-secondary">
                Zur Anmeldung
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
