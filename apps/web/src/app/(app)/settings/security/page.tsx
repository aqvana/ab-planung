/**
 * Security-Hub für eingeloggten User.
 *
 * Optional Aktionen:
 *  - 2FA aktivieren/deaktivieren
 *  - Neue Backup-Codes erzeugen
 *  - Recovery-Key neu setzen (kommt wenn alter verloren oder bereits benutzt)
 *  - Passwort ändern (kommt mit Block C+)
 */
import { requireSession } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { TwoFactorSection } from "./TwoFactorSection";

export const dynamic = "force-dynamic";

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const session = await requireSession();
  const sp = await searchParams;

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { id: session.globalUserId },
    select: {
      id: true,
      email: true,
      totpEnabled: true,
      recoveryKeyHint: true,
    },
  });

  return (
    <PageScaffold
      title="Sicherheit"
      description="Zwei-Faktor-Authentifizierung, Wiederherstellung, Passwort"
    >
      {sp.msg === "2fa-on" && (
        <div className="success-card mb-4 text-sm">
          Zwei-Faktor-Authentifizierung ist jetzt aktiv. Bewahre die
          Backup-Codes sicher auf.
        </div>
      )}
      {sp.msg === "2fa-off" && (
        <div className="info-card mb-4 text-sm">
          Zwei-Faktor-Authentifizierung wurde deaktiviert.
        </div>
      )}

      <div className="card">
        <h2 className="card-header text-base mb-2">Konto</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-[11px] uppercase" style={{ color: "var(--fg-subtle)" }}>
              E-Mail
            </dt>
            <dd>{user?.email}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase" style={{ color: "var(--fg-subtle)" }}>
              Wiederherstellungs-Schlüssel
            </dt>
            <dd>
              {user?.recoveryKeyHint ? (
                <span className="font-mono">{user.recoveryKeyHint} …</span>
              ) : (
                <span style={{ color: "var(--fg-subtle)" }}>
                  Nicht gesetzt
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <TwoFactorSection enabled={user?.totpEnabled ?? false} />
    </PageScaffold>
  );
}
