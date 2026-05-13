import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import Link from "next/link";
import {
  unarchivePatient,
  unarchiveMitarbeiter,
  unarchiveTermin,
} from "@/lib/actions/archiv";

export const dynamic = "force-dynamic";

type Tab = "patienten" | "mitarbeiter" | "termine";

export default async function ArchivPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const tab: Tab =
    sp.tab === "mitarbeiter" || sp.tab === "termine" ? sp.tab : "patienten";
  const db = await getTenantDb(ctx.tenantSlug);

  const [patCount, maCount, terminCount] = await Promise.all([
    db.patient.count({ where: { archived: true } }),
    db.mitarbeiter.count({ where: { archived: true } }),
    db.termin.count({ where: { archived: true } }),
  ]);

  return (
    <PageScaffold
      title="Archiv"
      description="Archivierte Patienten, Mitarbeiter und Termine — jederzeit wiederherstellbar."
    >
      {sp.msg === "wiederhergestellt" && (
        <div className="success-card mb-4 text-sm">
          ✓ Eintrag wurde wiederhergestellt.
        </div>
      )}

      <div
        className="inline-flex items-center rounded-md overflow-hidden mb-4"
        style={{ border: "1px solid var(--border-strong)" }}
      >
        <ArchivTab href="/settings/archiv?tab=patienten" active={tab === "patienten"}>
          Patienten · {patCount}
        </ArchivTab>
        <ArchivTab
          href="/settings/archiv?tab=mitarbeiter"
          active={tab === "mitarbeiter"}
        >
          Mitarbeiter · {maCount}
        </ArchivTab>
        <ArchivTab href="/settings/archiv?tab=termine" active={tab === "termine"}>
          Termine · {terminCount}
        </ArchivTab>
      </div>

      {tab === "patienten" && <PatientArchivList db={db} />}
      {tab === "mitarbeiter" && <MitarbeiterArchivList db={db} />}
      {tab === "termine" && <TerminArchivList db={db} />}
    </PageScaffold>
  );
}

function ArchivTab({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="px-4 py-2 text-xs font-medium"
      style={{
        background: active ? "var(--accent-soft)" : "var(--surface)",
        color: active ? "var(--accent-soft-fg)" : "var(--fg-muted)",
        textDecoration: "none",
      }}
    >
      {children}
    </Link>
  );
}

async function PatientArchivList({ db }: { db: Awaited<ReturnType<typeof getTenantDb>> }) {
  const items = await db.patient.findMany({
    where: { archived: true },
    orderBy: { archivedAt: "desc" },
    take: 200,
    select: {
      id: true,
      vorname: true,
      nachname: true,
      kundennummer: true,
      ort: true,
      status: true,
      archivedAt: true,
    },
  });
  if (items.length === 0) return <EmptyState label="Keine archivierten Patienten" />;
  return (
    <div className="card p-0 overflow-hidden">
      <table className="data-table">
        <thead>
          <tr>
            <th>Patient</th>
            <th>Kundennummer</th>
            <th>Ort</th>
            <th>Status</th>
            <th>Archiviert</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id}>
              <td>
                <Link href={`/patienten/${p.id}`} style={{ color: "var(--fg)" }}>
                  {p.nachname}, {p.vorname}
                </Link>
              </td>
              <td className="font-mono text-xs">{p.kundennummer ?? "—"}</td>
              <td>{p.ort}</td>
              <td>
                <span className="pill">{p.status}</span>
              </td>
              <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {p.archivedAt?.toLocaleDateString("de-DE") ?? "—"}
              </td>
              <td>
                <form action={unarchivePatient}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="back" value="/settings/archiv?tab=patienten" />
                  <button type="submit" className="btn-secondary btn-sm">
                    Wiederherstellen
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function MitarbeiterArchivList({
  db,
}: {
  db: Awaited<ReturnType<typeof getTenantDb>>;
}) {
  const items = await db.mitarbeiter.findMany({
    where: { archived: true },
    orderBy: { archivedAt: "desc" },
    take: 200,
    select: {
      id: true,
      vorname: true,
      nachname: true,
      personalnummer: true,
      email: true,
      status: true,
      archivedAt: true,
    },
  });
  if (items.length === 0)
    return <EmptyState label="Keine archivierten Mitarbeiter" />;
  return (
    <div className="card p-0 overflow-hidden">
      <table className="data-table">
        <thead>
          <tr>
            <th>Mitarbeiter</th>
            <th>Personal-Nr.</th>
            <th>E-Mail</th>
            <th>Status</th>
            <th>Archiviert</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => (
            <tr key={m.id}>
              <td>
                <Link href={`/mitarbeiter/${m.id}`} style={{ color: "var(--fg)" }}>
                  {m.nachname}, {m.vorname}
                </Link>
              </td>
              <td className="font-mono text-xs">{m.personalnummer}</td>
              <td className="text-xs">{m.email}</td>
              <td>
                <span className="pill">{m.status}</span>
              </td>
              <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {m.archivedAt?.toLocaleDateString("de-DE") ?? "—"}
              </td>
              <td>
                <form action={unarchiveMitarbeiter}>
                  <input type="hidden" name="id" value={m.id} />
                  <input
                    type="hidden"
                    name="back"
                    value="/settings/archiv?tab=mitarbeiter"
                  />
                  <button type="submit" className="btn-secondary btn-sm">
                    Wiederherstellen
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function TerminArchivList({ db }: { db: Awaited<ReturnType<typeof getTenantDb>> }) {
  const items = await db.termin.findMany({
    where: { archived: true },
    orderBy: { archivedAt: "desc" },
    take: 200,
    include: {
      patient: { select: { vorname: true, nachname: true } },
      mitarbeiter: { select: { vorname: true, nachname: true } },
    },
  });
  if (items.length === 0) return <EmptyState label="Keine archivierten Termine" />;
  return (
    <div className="card p-0 overflow-hidden">
      <table className="data-table">
        <thead>
          <tr>
            <th>Wann</th>
            <th>Patient</th>
            <th>Mitarbeiter</th>
            <th>Status</th>
            <th>Archiviert</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((t) => (
            <tr key={t.id}>
              <td className="tabular-nums">
                {t.start.toLocaleString("de-DE", {
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </td>
              <td>
                {t.patient.nachname}, {t.patient.vorname}
              </td>
              <td>
                {t.mitarbeiter
                  ? `${t.mitarbeiter.nachname}, ${t.mitarbeiter.vorname}`
                  : "—"}
              </td>
              <td>
                <span className="pill">{t.status}</span>
              </td>
              <td className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {t.archivedAt?.toLocaleDateString("de-DE") ?? "—"}
              </td>
              <td>
                <form action={unarchiveTermin}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="back" value="/settings/archiv?tab=termine" />
                  <button type="submit" className="btn-secondary btn-sm">
                    Wiederherstellen
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div
      className="card text-center"
      style={{ color: "var(--fg-subtle)", padding: 32 }}
    >
      {label}
    </div>
  );
}
