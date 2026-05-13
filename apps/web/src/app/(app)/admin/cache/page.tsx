import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { loadKey, decrypt } from "@abp/core";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminCachePage() {
  await requirePlatformAdmin();
  const registry = getRegistryClient();
  const tenants = await registry.tenant.findMany({ where: { status: "AKTIV" } });
  const key = loadKey(env().ENCRYPTION_KEY);

  const perTenant = await Promise.all(
    tenants.map(async (t) => {
      const db = await getTenantDb(t.slug);
      const [distance, expired] = await Promise.all([
        db.distanceCache.count(),
        db.distanceCache.count({ where: { expiresAt: { lt: new Date() } } }),
      ]);
      // Use the decrypted url length only as a sanity check (avoid storing)
      void decrypt(Buffer.from(t.dbUrlEnc), key);
      return { tenant: t, distance, expired };
    }),
  );

  return (
    <PageScaffold
      title="Cache-Verwaltung"
      description="Distance-Matrix-Cache (Anfahrten + Polylines)"
    >
      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Standort</th>
              <th>Cache-Einträge</th>
              <th>Davon abgelaufen</th>
            </tr>
          </thead>
          <tbody>
            {perTenant.map((p) => (
              <tr key={p.tenant.id}>
                <td className="font-medium" style={{ color: "var(--fg)" }}>
                  {p.tenant.name}
                </td>
                <td>{p.distance}</td>
                <td>
                  {p.expired > 0 ? (
                    <span className="pill pill-warn">{p.expired}</span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="info-card mt-4 text-sm">
        Aktuell läuft Wegzeit-Schätzung über Haversine (ohne API-Call). M9 (Google Distance
        Matrix-Integration + persistenter Cache) ist eingeplant.
      </div>
    </PageScaffold>
  );
}
