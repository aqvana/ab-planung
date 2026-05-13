import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { MitarbeiterForm } from "@/components/Forms/MitarbeiterForm";
import { createMitarbeiter } from "@/lib/actions/mitarbeiter";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function MitarbeiterNeuPage({
  searchParams,
}: {
  searchParams: Promise<{
    msg?: string;
    vorname?: string;
    nachname?: string;
    email?: string;
    globalUserId?: string;
    from?: string;
  }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const [qualis, anstellungsarten] = await Promise.all([
    db.qualifikation.findMany({ orderBy: { rang: "desc" } }),
    db.anstellungsart.findMany({ orderBy: { stunden: "desc" } }),
  ]);

  const fromTeam = sp.from === "team";

  return (
    <PageScaffold
      title="Neuer Mitarbeiter"
      description={
        fromTeam
          ? "Pfleger-Anmeldung wurde angelegt — bitte Stammdaten ergänzen, damit der Mitarbeiter im Plan auftaucht."
          : "Stammdaten erfassen — Invite-Mail kann nach dem Anlegen versendet werden"
      }
      actions={
        <Link
          href={fromTeam ? "/team" : "/mitarbeiter"}
          className="btn-secondary btn-sm"
        >
          ← Zurück
        </Link>
      }
    >
      {sp.msg && (
        <div className="danger-card mb-4 text-sm">{decodeURIComponent(sp.msg)}</div>
      )}
      {fromTeam && (
        <div className="info-card mb-4 text-sm">
          <strong>Schritt 2 von 2:</strong> Personalnummer, Adresse,
          Anstellungsart und Qualifikationen ergänzen. Der Login-Account ist
          bereits angelegt — die Verknüpfung passiert automatisch beim
          Speichern.
        </div>
      )}
      <MitarbeiterForm
        action={createMitarbeiter}
        defaults={{
          vorname: sp.vorname ?? "",
          nachname: sp.nachname ?? "",
          email: sp.email ?? "",
        }}
        hidden={{
          globalUserId: sp.globalUserId ?? "",
          from: fromTeam ? "team" : "",
        }}
        qualis={qualis}
        anstellungsarten={anstellungsarten}
        submitLabel={fromTeam ? "Mitarbeiter anlegen & verknüpfen" : "Mitarbeiter anlegen"}
        cancelHref={fromTeam ? "/team" : "/mitarbeiter"}
      />
    </PageScaffold>
  );
}
