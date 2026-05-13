/**
 * Setup-Done-Page: zeigt den frisch erzeugten Recovery-Key EINMALIG an.
 *
 * User muss den Key sichern (Notiz / Passwort-Manager). Erst nach explizitem
 * Klick "Ich habe den Schlüssel gespeichert" geht's weiter.
 *
 * Der Recovery-Key kommt als Query-Param vom POST-Redirect. Nach dem Anzeigen
 * ist er nirgendwo mehr abrufbar (DB hat nur den Hash).
 */
import { redirect } from "next/navigation";
import { BrandMark, BrandWord, ThemeToggle } from "@abp/ui";
import { getSession } from "@/lib/session";
import { RecoveryKeyCard } from "./RecoveryKeyCard";

export const dynamic = "force-dynamic";

export default async function SetupDonePage({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const sp = await searchParams;
  const recoveryKey = sp.recovery ?? "";
  if (!recoveryKey) {
    // Wenn Reload ohne Key: direkt zur App
    redirect("/dashboard");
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
        <div className="w-full max-w-lg">
          <div className="brand-hero" style={{ padding: 28, marginBottom: 16 }}>
            <div className="flex items-center gap-3 relative" style={{ zIndex: 1 }}>
              <BrandMark size={56} />
              <div>
                <h1
                  className="font-display"
                  style={{ fontSize: 22, fontWeight: 700, color: "var(--fg)" }}
                >
                  Konto eingerichtet
                </h1>
                <p className="text-sm" style={{ color: "var(--fg-muted)" }}>
                  Letzter Schritt: Wiederherstellungs-Schlüssel sichern
                </p>
              </div>
            </div>
          </div>
          <RecoveryKeyCard recoveryKey={recoveryKey} />
        </div>
      </main>
    </div>
  );
}
