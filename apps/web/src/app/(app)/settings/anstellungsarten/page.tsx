import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import {
  createAnstellung,
  updateAnstellung,
  deleteAnstellung,
} from "@/lib/actions/settings";

export const dynamic = "force-dynamic";

const FLASH: Record<string, { tone: "success" | "info" | "warn"; text: string }> = {
  angelegt: { tone: "success", text: "✓ Angelegt." },
  aktualisiert: { tone: "success", text: "✓ Gespeichert." },
  geloescht: { tone: "info", text: "Gelöscht." },
};

export default async function AnstellungsartenPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const arten = await db.anstellungsart.findMany({
    include: { _count: { select: { mitarbeiter: true } } },
    orderBy: { stunden: "desc" },
  });

  return (
    <PageScaffold
      title="Anstellungsarten"
      description="Verfügbare Vertrags-Modelle (Stunden-Sollwert pro Woche)"
    >
      {sp.msg && (
        FLASH[sp.msg]
          ? <div className={`${FLASH[sp.msg]!.tone === "success" ? "success-card" : FLASH[sp.msg]!.tone === "warn" ? "warn-card" : "info-card"} mb-4 text-sm`}>{FLASH[sp.msg]!.text}</div>
          : <div className="warn-card mb-4 text-sm">{decodeURIComponent(sp.msg)}</div>
      )}

      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Bezeichnung</th>
              <th>Std/Woche</th>
              <th>Mitarbeiter</th>
              <th style={{ width: 200, textAlign: "right" }}></th>
            </tr>
          </thead>
          <tbody>
            {arten.map((a) => (
              <AnstellungsartRow key={a.id} a={a} />
            ))}
            {arten.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  style={{ textAlign: "center", color: "var(--fg-subtle)" }}
                >
                  Noch keine Anstellungsarten.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card mt-4">
        <h3 className="card-header text-base mb-3">Neue Anstellungsart</h3>
        <form
          action={createAnstellung}
          className="grid grid-cols-1 md:grid-cols-[120px_2fr_120px_auto] gap-3 items-end"
        >
          <div>
            <label className="label" htmlFor="code">
              Code
            </label>
            <input
              id="code"
              name="code"
              className="input"
              placeholder="z. B. VZ40"
              pattern="[A-Z0-9]{2,8}"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="label">
              Bezeichnung
            </label>
            <input
              id="label"
              name="label"
              className="input"
              placeholder="z. B. Vollzeit 40h"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="stunden">
              Std/Woche
            </label>
            <input
              id="stunden"
              name="stunden"
              type="number"
              min={1}
              max={60}
              step={0.5}
              className="input"
              defaultValue={40}
              required
            />
          </div>
          <button type="submit" className="btn-primary">
            Anlegen
          </button>
        </form>
      </div>
    </PageScaffold>
  );
}

function AnstellungsartRow({
  a,
}: {
  a: {
    id: string;
    code: string;
    label: string;
    stunden: number;
    _count: { mitarbeiter: number };
  };
}) {
  const formId = `a-${a.id}`;
  return (
    <tr>
      <td>
        <form action={updateAnstellung} id={formId}>
          <input type="hidden" name="id" value={a.id} />
          <input
            name="code"
            defaultValue={a.code}
            className="input"
            style={{ height: 30, padding: "0 8px", fontSize: 13, width: 100 }}
            required
          />
        </form>
      </td>
      <td>
        <input
          name="label"
          form={formId}
          defaultValue={a.label}
          className="input"
          style={{ height: 30, padding: "0 8px", fontSize: 13 }}
          required
        />
      </td>
      <td>
        <input
          name="stunden"
          form={formId}
          type="number"
          min={1}
          max={60}
          step={0.5}
          defaultValue={a.stunden}
          className="input"
          style={{ height: 30, padding: "0 8px", fontSize: 13, width: 80 }}
          required
        />
      </td>
      <td>{a._count.mitarbeiter}</td>
      <td style={{ textAlign: "right" }}>
        <div className="flex justify-end gap-1.5">
          <button form={formId} type="submit" className="btn-secondary btn-sm">
            Speichern
          </button>
          <form action={deleteAnstellung} style={{ display: "inline" }}>
            <input type="hidden" name="id" value={a.id} />
            <button
              type="submit"
              className="btn-ghost btn-sm"
              style={{ color: "var(--danger)" }}
            >
              Löschen
            </button>
          </form>
        </div>
      </td>
    </tr>
  );
}
