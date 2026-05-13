import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function GlobalAdminPage() {
  await requirePlatformAdmin();
  const registry = getRegistryClient();
  const tenants = await registry.tenant.findMany({ orderBy: { slug: "asc" } });

  const perTenant = await Promise.all(
    tenants.map(async (t) => {
      try {
        const db = await getTenantDb(t.slug);
        const [patienten, mitarbeiter, termine, klärungen, offene] = await Promise.all([
          db.patient.count({ where: { status: "AKTIV" } }),
          db.mitarbeiter.count({ where: { status: "AKTIV" } }),
          db.termin.count(),
          db.termin.count({ where: { klärungsTyp: { not: null } } }),
          db.termin.count({ where: { status: "OFFEN" } }),
        ]);
        return { tenant: t, patienten, mitarbeiter, termine, klärungen, offene, ok: true };
      } catch (err) {
        return {
          tenant: t,
          patienten: 0,
          mitarbeiter: 0,
          termine: 0,
          klärungen: 0,
          offene: 0,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }),
  );

  const totals = perTenant.reduce(
    (acc, t) => ({
      patienten: acc.patienten + t.patienten,
      mitarbeiter: acc.mitarbeiter + t.mitarbeiter,
      termine: acc.termine + t.termine,
      klärungen: acc.klärungen + t.klärungen,
      offene: acc.offene + t.offene,
    }),
    { patienten: 0, mitarbeiter: 0, termine: 0, klärungen: 0, offene: 0 },
  );

  return (
    <PageScaffold
      title="Plattform-Übersicht"
      description="Aggregierte KPIs über alle Standorte"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Stat label="Patienten gesamt" value={totals.patienten} />
          <Stat label="Mitarbeiter gesamt" value={totals.mitarbeiter} />
          <Stat label="Termine gesamt" value={totals.termine} />
          <Stat label="Offen" value={totals.offene} />
          <Stat label="In Klärung" value={totals.klärungen} highlight />
        </div>

        <div className="card p-0 overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th>Standort</th>
                <th>Status</th>
                <th>Bundesland</th>
                <th>Patienten</th>
                <th>Mitarbeiter</th>
                <th>Termine</th>
                <th>Offen</th>
                <th>Klärungen</th>
              </tr>
            </thead>
            <tbody>
              {perTenant.map((t) => (
                <tr key={t.tenant.id}>
                  <td>
                    <Link
                      href={`/dashboard?_=${t.tenant.slug}`}
                      style={{ color: "var(--fg)", fontWeight: 500 }}
                    >
                      {t.tenant.name}
                    </Link>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      /{t.tenant.slug}
                    </div>
                  </td>
                  <td>
                    {t.ok ? (
                      <span className="pill pill-success">{t.tenant.status}</span>
                    ) : (
                      <span className="pill pill-danger" title={(t as { error?: string }).error}>
                        Fehler
                      </span>
                    )}
                  </td>
                  <td>{t.tenant.bundesland}</td>
                  <td>{t.patienten}</td>
                  <td>{t.mitarbeiter}</td>
                  <td>{t.termine}</td>
                  <td>{t.offene}</td>
                  <td>
                    {t.klärungen > 0 ? (
                      <span className="pill pill-warn">{t.klärungen}</span>
                    ) : (
                      <span style={{ color: "var(--fg-subtle)" }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="info-card text-sm">
          Weitere Admin-Module folgen (Tenant-Provisioning per UI, User-Verwaltung, Cache-Stats).
          Aktuell läuft Tenant-Anlage über{" "}
          <code>pnpm ab-planung tenant:create</code>.
        </div>
      </div>
    </PageScaffold>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="card" style={highlight ? { background: "var(--accent-soft)" } : undefined}>
      <div className="text-xs uppercase tracking-wide" style={{ color: "var(--fg-subtle)" }}>
        {label}
      </div>
      <div
        className="text-2xl font-semibold mt-2"
        style={{ color: highlight ? "var(--accent-soft-fg)" : "var(--fg)" }}
      >
        {value}
      </div>
    </div>
  );
}
