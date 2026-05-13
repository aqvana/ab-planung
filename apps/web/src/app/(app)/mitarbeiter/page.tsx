import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function MitarbeiterListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);

  const where: Record<string, unknown> = { archived: false };
  if (sp.q && sp.q.trim()) {
    where.OR = [
      { vorname: { contains: sp.q, mode: "insensitive" } },
      { nachname: { contains: sp.q, mode: "insensitive" } },
      { personalnummer: { contains: sp.q, mode: "insensitive" } },
      { email: { contains: sp.q, mode: "insensitive" } },
    ];
  }
  where.status = sp.status === "INAKTIV" ? "INAKTIV" : "AKTIV";

  const mas = await db.mitarbeiter.findMany({
    where,
    include: {
      anstellungsart: { select: { code: true, stunden: true } },
      qualifikationen: { include: { qualifikation: true } },
    },
    orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
    take: 200,
  });
  const total = await db.mitarbeiter.count({ where });

  return (
    <PageScaffold
      title="Mitarbeiter"
      description={`${total} Mitarbeiter${total === 1 ? "" : "innen"}`}
      actions={
        <Link href="/mitarbeiter/neu" className="btn-primary">
          Neuer Mitarbeiter
        </Link>
      }
    >
      <div className="space-y-4">
        <form className="card flex gap-3 items-end" method="GET">
          <div className="flex-1">
            <label className="label" htmlFor="q">
              Suche
            </label>
            <input
              id="q"
              name="q"
              className="input"
              placeholder="Name, Personalnummer, E-Mail …"
              defaultValue={sp.q ?? ""}
            />
          </div>
          <div className="w-44">
            <label className="label" htmlFor="status">
              Status
            </label>
            <select id="status" name="status" className="select" defaultValue={sp.status ?? "AKTIV"}>
              <option value="AKTIV">Aktiv</option>
              <option value="INAKTIV">Inaktiv</option>
            </select>
          </div>
          <button className="btn-secondary" type="submit">
            Anwenden
          </button>
        </form>

        <div className="card p-0 overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Personal-Nr.</th>
                <th>Anstellungsart</th>
                <th>Qualifikation</th>
                <th>Fahrzeug</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {mas.map((m) => (
                <tr key={m.id} className="cursor-pointer">
                  <td>
                    <Link href={`/mitarbeiter/${m.id}`} className="font-medium" style={{ color: "var(--fg)" }}>
                      {m.nachname}, {m.vorname}
                    </Link>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {m.email}
                    </div>
                  </td>
                  <td>{m.personalnummer}</td>
                  <td>
                    {m.anstellungsart.code} ({m.anstellungsart.stunden}h)
                  </td>
                  <td>
                    {m.qualifikationen
                      .map((q) => q.qualifikation.name)
                      .join(", ") || "—"}
                  </td>
                  <td>{m.fahrzeug === "PKW" ? "PKW" : "ÖPNV"}</td>
                  <td>
                    <span className={m.status === "AKTIV" ? "pill pill-success" : "pill pill-warn"}>
                      {m.status === "AKTIV" ? "Aktiv" : "Inaktiv"}
                    </span>
                  </td>
                </tr>
              ))}
              {mas.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center" style={{ color: "var(--fg-subtle)" }}>
                    Keine Mitarbeiter gefunden.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageScaffold>
  );
}
