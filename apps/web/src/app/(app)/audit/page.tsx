import { requireTenantContext } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { PageScaffold } from "@/components/AppShell/PageScaffold";

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = getRegistryClient();

  const where: Record<string, unknown> = { tenantId: ctx.tenantId };
  if (sp.action) where.action = sp.action;

  const logs = await db.auditLog.findMany({
    where: {
      OR: [{ tenantId: ctx.tenantId }, { tenantId: null }],
      ...(sp.action ? { action: sp.action as never } : {}),
    },
    include: { globalUser: { select: { email: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <PageScaffold
      title="Audit-Log"
      description="Wer hat was wann gemacht (letzte 200 Einträge)"
    >
      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Zeit</th>
              <th>User</th>
              <th>Action</th>
              <th>Entity</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">
                  {l.createdAt.toLocaleString("de-DE", {
                    dateStyle: "short",
                    timeStyle: "medium",
                  })}
                </td>
                <td>{l.globalUser?.email ?? "—"}</td>
                <td>
                  <span className="pill">{l.action}</span>
                </td>
                <td>
                  {l.entityType ? (
                    <span style={{ color: "var(--fg-muted)" }}>
                      {l.entityType}
                      {l.entityId ? `#${l.entityId.slice(-6)}` : ""}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {l.ip ?? "—"}
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="text-center"
                  style={{ color: "var(--fg-subtle)" }}
                >
                  Keine Audit-Einträge vorhanden.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </PageScaffold>
  );
}
