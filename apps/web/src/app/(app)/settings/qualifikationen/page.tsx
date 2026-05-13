import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import {
  createQuali,
  updateQuali,
  deleteQuali,
} from "@/lib/actions/settings";

export const dynamic = "force-dynamic";

export default async function QualifikationenPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const qualis = await db.qualifikation.findMany({
    include: { _count: { select: { patienten: true, mitarbeiter: true } } },
    orderBy: { rang: "desc" },
  });

  return (
    <PageScaffold
      title="Qualifikationen"
      description="Welche Qualifikationen gibt es im System?"
    >
      {sp.msg && <SettingsFlash msg={sp.msg} />}

      <div className="card p-0 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Rang</th>
              <th>Patienten</th>
              <th>Mitarbeiter</th>
              <th style={{ width: 200, textAlign: "right" }}></th>
            </tr>
          </thead>
          <tbody>
            {qualis.map((q) => (
              <QualiRow key={q.id} q={q} />
            ))}
            {qualis.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  style={{ textAlign: "center", color: "var(--fg-subtle)" }}
                >
                  Noch keine Qualifikationen.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card mt-4">
        <h3 className="card-header text-base mb-3">Neue Qualifikation</h3>
        <form
          action={createQuali}
          className="grid grid-cols-1 md:grid-cols-[2fr_120px_auto] gap-3 items-end"
        >
          <div>
            <label className="label" htmlFor="name">
              Name
            </label>
            <input
              id="name"
              name="name"
              className="input"
              placeholder="z. B. Pflegefachkraft"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="rang">
              Rang (1–5)
            </label>
            <select id="rang" name="rang" className="select" defaultValue="3" required>
              <option value="1">1 (einfach)</option>
              <option value="2">2</option>
              <option value="3">3</option>
              <option value="4">4</option>
              <option value="5">5 (anspruchsvoll)</option>
            </select>
          </div>
          <button type="submit" className="btn-primary">
            Anlegen
          </button>
        </form>
        <p className="text-xs mt-2" style={{ color: "var(--fg-subtle)" }}>
          Der Rang fließt in den Quali-Match-Score ein: System bevorzugt MA, die gerade
          noch passen (Spezialisten für Spezialfälle freihalten).
        </p>
      </div>
    </PageScaffold>
  );
}

function QualiRow({
  q,
}: {
  q: {
    id: string;
    name: string;
    rang: number;
    _count: { patienten: number; mitarbeiter: number };
  };
}) {
  return (
    <tr>
      <td>
        <form
          action={updateQuali}
          className="flex gap-2 items-center"
          id={`q-${q.id}`}
        >
          <input type="hidden" name="id" value={q.id} />
          <input
            name="name"
            defaultValue={q.name}
            className="input"
            style={{ height: 30, padding: "0 8px", fontSize: 13 }}
            required
          />
        </form>
      </td>
      <td>
        <select
          name="rang"
          defaultValue={String(q.rang)}
          form={`q-${q.id}`}
          className="select"
          style={{ height: 30, padding: "0 8px", fontSize: 13, width: 80 }}
        >
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="4">4</option>
          <option value="5">5</option>
        </select>
      </td>
      <td>{q._count.patienten}</td>
      <td>{q._count.mitarbeiter}</td>
      <td style={{ textAlign: "right" }}>
        <div className="flex justify-end gap-1.5">
          <button form={`q-${q.id}`} type="submit" className="btn-secondary btn-sm">
            Speichern
          </button>
          <form
            action={deleteQuali}
            style={{ display: "inline" }}
          >
            <input type="hidden" name="id" value={q.id} />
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

function SettingsFlash({ msg }: { msg: string }) {
  const map: Record<string, { tone: "success" | "info" | "warn"; text: string }> = {
    angelegt: { tone: "success", text: "✓ Angelegt." },
    aktualisiert: { tone: "success", text: "✓ Gespeichert." },
    geloescht: { tone: "info", text: "Gelöscht." },
    gespeichert: { tone: "success", text: "✓ Gespeichert." },
    eingeladen: { tone: "success", text: "✓ Einladung angelegt." },
    entfernt: { tone: "info", text: "Entfernt." },
  };
  const entry = map[msg];
  if (entry) {
    const cls =
      entry.tone === "success" ? "success-card" : entry.tone === "warn" ? "warn-card" : "info-card";
    return <div className={`${cls} mb-4 text-sm`}>{entry.text}</div>;
  }
  return <div className="warn-card mb-4 text-sm">{decodeURIComponent(msg)}</div>;
}
