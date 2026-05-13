import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { PageScaffold } from "@/components/AppShell/PageScaffold";

export const dynamic = "force-dynamic";

export default async function AdminTenantsPage() {
  await requirePlatformAdmin();
  const db = getRegistryClient();
  const tenants = await db.tenant.findMany({
    include: { _count: { select: { memberships: true } } },
    orderBy: { slug: "asc" },
  });

  return (
    <PageScaffold title="Standorte" description="Alle Mandanten der Plattform">
      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Slug</th>
              <th>Name</th>
              <th>Bundesland</th>
              <th>Status</th>
              <th>Memberships</th>
              <th>Angelegt</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <tr key={t.id}>
                <td className="font-medium" style={{ color: "var(--fg)" }}>
                  {t.slug}
                </td>
                <td>{t.name}</td>
                <td>{t.bundesland}</td>
                <td>
                  <span
                    className={
                      t.status === "AKTIV" ? "pill pill-success" : "pill pill-danger"
                    }
                  >
                    {t.status}
                  </span>
                </td>
                <td>{t._count.memberships}</td>
                <td>{t.createdAt.toLocaleDateString("de-DE")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="info-card mt-4 text-sm">
        Neue Tenants über CLI: <code>pnpm ab-planung tenant:create --slug=X --name=Y</code>
      </div>
    </PageScaffold>
  );
}
