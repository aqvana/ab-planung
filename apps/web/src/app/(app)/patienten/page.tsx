import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function PatientenListPage({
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
      { kundennummer: { contains: sp.q, mode: "insensitive" } },
      { ort: { contains: sp.q, mode: "insensitive" } },
    ];
  }
  if (sp.status && ["AKTIV", "INAKTIV", "GEKUENDIGT", "GESTORBEN"].includes(sp.status)) {
    where.status = sp.status;
  } else {
    where.status = "AKTIV";
  }

  const [patienten, total] = await Promise.all([
    db.patient.findMany({
      where,
      orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
      take: 100,
    }),
    db.patient.count({ where }),
  ]);

  return (
    <PageScaffold
      title="Patienten"
      description={`${total} Patient${total === 1 ? "" : "en"}`}
      actions={
        <Link href="/patienten/neu" className="btn-primary">
          Neuer Patient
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
              placeholder="Name, Kundennummer, Ort …"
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
              <option value="GEKUENDIGT">Gekündigt</option>
              <option value="GESTORBEN">Gestorben</option>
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
                <th>Adresse</th>
                <th>Pflegegrad</th>
                <th>Versicherung</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {patienten.map((p) => (
                <tr key={p.id} className="cursor-pointer">
                  <td>
                    <Link href={`/patienten/${p.id}`} className="font-medium" style={{ color: "var(--fg)" }}>
                      {p.nachname}, {p.vorname}
                    </Link>
                    {p.kundennummer && (
                      <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                        {p.kundennummer}
                      </div>
                    )}
                  </td>
                  <td>
                    {p.strasse}
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {p.plz} {p.ort}
                    </div>
                  </td>
                  <td>{p.pflegegrad ?? "—"}</td>
                  <td>{p.versicherung ?? "—"}</td>
                  <td>
                    <span className={statusPillClass(p.status)}>{statusLabel(p.status)}</span>
                  </td>
                </tr>
              ))}
              {patienten.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center" style={{ color: "var(--fg-subtle)" }}>
                    Keine Patienten gefunden.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {total > patienten.length && (
          <div
            className="text-sm text-center"
            style={{ color: "var(--fg-subtle)" }}
          >
            Zeige 100 von {total} — Filter nutzen zum Eingrenzen.
          </div>
        )}
      </div>
    </PageScaffold>
  );
}

function statusLabel(s: string): string {
  switch (s) {
    case "AKTIV":
      return "Aktiv";
    case "INAKTIV":
      return "Inaktiv";
    case "GEKUENDIGT":
      return "Gekündigt";
    case "GESTORBEN":
      return "Verstorben";
    default:
      return s;
  }
}
function statusPillClass(s: string): string {
  switch (s) {
    case "AKTIV":
      return "pill pill-success";
    case "INAKTIV":
      return "pill pill-warn";
    case "GEKUENDIGT":
    case "GESTORBEN":
      return "pill pill-danger";
    default:
      return "pill";
  }
}
