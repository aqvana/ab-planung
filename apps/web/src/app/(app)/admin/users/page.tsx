import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { PageScaffold } from "@/components/AppShell/PageScaffold";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requirePlatformAdmin();
  const db = getRegistryClient();
  const users = await db.globalUser.findMany({
    include: {
      memberships: { include: { tenant: { select: { slug: true, name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <PageScaffold title="Benutzer" description="Alle Plattform-User">
      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>E-Mail</th>
              <th>Status</th>
              <th>Admin</th>
              <th>2FA</th>
              <th>Memberships</th>
              <th>Letzter Login</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="font-medium" style={{ color: "var(--fg)" }}>
                  {u.email}
                </td>
                <td>
                  <span
                    className={
                      u.status === "ACTIVE"
                        ? "pill pill-success"
                        : u.status === "INVITED"
                          ? "pill pill-info"
                          : "pill pill-danger"
                    }
                  >
                    {u.status}
                  </span>
                </td>
                <td>
                  {u.isPlatformAdmin ? (
                    <span className="pill pill-info">ADMIN</span>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  {u.totpEnabled ? (
                    <span className="pill pill-success">2FA</span>
                  ) : (
                    <span className="pill">off</span>
                  )}
                </td>
                <td>
                  {u.memberships.length === 0 ? (
                    <span style={{ color: "var(--fg-subtle)" }}>—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {u.memberships.map((m) => (
                        <span key={m.id} className="pill">
                          {m.tenant.slug} · {m.role}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {u.lastLoginAt
                    ? u.lastLoginAt.toLocaleString("de-DE", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PageScaffold>
  );
}
