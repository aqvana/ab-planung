import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { WeekCalendar, type CalendarTermin } from "@/components/Calendar/WeekCalendar";
import { StatusPillsFilter } from "@/components/Filters/StatusPillsFilter";
import { AmpelPillsFilter } from "@/components/Filters/AmpelPillsFilter";
import { PersonenSuche } from "@/components/Filters/PersonenSuche";
import { KalenderFilterProvider } from "@/components/Filters/KalenderFilterContext";
import { KalenderFilterStatus } from "@/components/Filters/KalenderFilterStatus";
import { TermineTabelle, type TabellenTermin } from "@/components/TermineTabelle/TermineTabelle";
import Link from "next/link";

export const dynamic = "force-dynamic";

const STATUS_OPTIONS = [
  { value: "OFFEN", label: "Offen" },
  { value: "ENTWURF", label: "Entwurf" },
  { value: "EINGEPLANT", label: "Eingeplant" },
  { value: "WIEDERVORLAGE", label: "Wiedervorlage" },
  { value: "DURCHGEFUEHRT", label: "Durchgeführt" },
  { value: "AUSFALL", label: "Ausfall" },
  { value: "STORNIERT", label: "Storniert" },
];
// Legacy-Werte für URL-Compat (alte Filter-Links auf MITARBEITER_ZUGEWIESEN sollen
// nicht stumm verschluckt werden — automatisch auf EINGEPLANT mappen):
const VALID_STATUS = new Set([
  ...STATUS_OPTIONS.map((o) => o.value),
  "MITARBEITER_ZUGEWIESEN",
]);

export default async function TermineListPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    von?: string;
    bis?: string;
    klaerung?: string;
    view?: string;
    woche?: string;
    ampel?: string;
    q?: string;
  }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);

  const view = sp.view === "list" ? "list" : "week";
  const statuses = (sp.status ?? "").split(",").filter((s) => VALID_STATUS.has(s));
  const ampels = (sp.ampel ?? "")
    .split(",")
    .filter((a) => ["GRUEN", "GELB", "ROT", "NICHT_ANALYSIERT"].includes(a));
  // Personen-Suche läuft komplett client-side via KalenderFilterContext.
  // Initialer Wert kommt aus ?q=… damit deep-links funktionieren.
  const initialPersonenSuche = (sp.q ?? "").trim();

  function buildWhere(start: { gte: Date; lt: Date }) {
    const where: Record<string, unknown> = { start, archived: false };
    if (statuses.length > 0) where.status = { in: statuses };
    if (ampels.length > 0) where.ampelStatus = { in: ampels };
    if (sp.klaerung === "1") where.klärungsTyp = { not: null };
    return where;
  }

  if (view === "week") {
    const weekStart = sp.woche ? new Date(sp.woche) : monday(new Date());
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
    const prev = new Date(weekStart.getTime() - 7 * 86400000);
    const next = new Date(weekStart.getTime() + 7 * 86400000);

    const where = buildWhere({ gte: weekStart, lt: weekEnd });
    const termine = await db.termin.findMany({
      where,
      include: {
        patient: { select: { vorname: true, nachname: true, ort: true } },
        mitarbeiter: { select: { vorname: true, nachname: true } },
      },
      orderBy: { start: "asc" },
    });

    const calTermine: CalendarTermin[] = termine.map((t) => ({
      id: t.id,
      start: t.start,
      ende: t.ende,
      patientName: `${t.patient.nachname}, ${t.patient.vorname}`,
      patientOrt: t.patient.ort,
      status: t.status,
      ampel: t.ampelStatus,
      mitarbeiterName: t.mitarbeiter
        ? `${t.mitarbeiter.nachname}, ${t.mitarbeiter.vorname}`
        : null,
      klärung: t.klärungsTyp != null,
      dauerMinuten: t.dauerMinuten,
    }));

    const wocheLabel = `${weekStart.toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "short",
    })} – ${new Date(weekEnd.getTime() - 86400000).toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`;

    return (
      <PageScaffold
        title="Termine"
        description={`${termine.length} Termine in dieser Woche · ${wocheLabel}`}
        actions={
          <>
            <ViewSwitcher current="week" />
            <a
              href={`/api/export/wochenkalender?von=${toIso(weekStart)}&bis=${toIso(new Date(weekEnd.getTime() - 86400000))}`}
              className="btn-secondary btn-sm"
              download
              title="Wochenkalender als Excel exportieren"
            >
              Excel
            </a>
<Link
              href="/termine/erstellen"
              data-tour="termine-erstellen"
              className="btn-primary btn-sm"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M5.5 18.5l2-2M16.5 7.5l2-2" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
              Termine erstellen
            </Link>
          </>
        }
      >
        <KalenderFilterProvider initialQ={initialPersonenSuche}>
        <div className="space-y-3 mb-4" data-tour="termine-page">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-1.5">
              <Link
                href={`/termine?view=week&woche=${isoDate(prev)}${queryRest(sp)}`}
                className="btn-secondary btn-sm"
              >
                ← Vorwoche
              </Link>
              <Link
                href={`/termine?view=week&woche=${isoDate(monday(new Date()))}${queryRest(sp)}`}
                className="btn-secondary btn-sm"
              >
                Heute
              </Link>
              <Link
                href={`/termine?view=week&woche=${isoDate(next)}${queryRest(sp)}`}
                className="btn-secondary btn-sm"
              >
                Nächste Woche →
              </Link>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <PersonenSuche />
              <KlärungToggle on={sp.klaerung === "1"} />
            </div>
          </div>

          <div className="card" style={{ padding: "12px 16px" }}>
            <div
              className="text-[11px] uppercase tracking-wide font-medium mb-2"
              style={{ color: "var(--fg-subtle)" }}
            >
              Status-Filter
            </div>
            <StatusPillsFilter paramName="status" />
            <div
              className="text-[11px] uppercase tracking-wide font-medium mb-2 mt-3"
              style={{ color: "var(--fg-subtle)" }}
            >
              Ampel-Filter
            </div>
            <AmpelPillsFilter paramName="ampel" />
          </div>
        </div>

        <KalenderFilterStatus />
        <WeekCalendar weekStart={weekStart} termine={calTermine} />

        <div
          className="mt-4 flex items-center gap-4 flex-wrap text-xs"
          style={{ color: "var(--fg-muted)" }}
        >
          <Legend color="var(--success)" label="Grün / Durchgeführt" />
          <Legend color="var(--warn)" label="Gelb / Wiedervorlage" />
          <Legend color="var(--danger)" label="Rot / Ausfall" />
          <Legend color="var(--fg-subtle)" label="Storniert" />
          <Legend color="var(--accent)" label="Nicht analysiert" />
          <span style={{ marginLeft: "auto" }}>⚠ = Klärung erforderlich</span>
        </div>
        </KalenderFilterProvider>
      </PageScaffold>
    );
  }

  // ─── List-View ────────────────────────────────────────────────────────
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const vonDefault = today;
  const bisDefault = new Date(today.getTime() + 14 * 86400000);
  const vonStr = sp.von ?? isoDate(vonDefault);
  const bisStr = sp.bis ?? isoDate(bisDefault);

  const where = buildWhere({
    gte: new Date(vonStr),
    lt: new Date(new Date(bisStr).getTime() + 86400000),
  });

  const termine = await db.termin.findMany({
    where,
    include: {
      patient: { select: { vorname: true, nachname: true, plz: true, ort: true } },
      mitarbeiter: { select: { vorname: true, nachname: true } },
    },
    orderBy: { start: "asc" },
    take: 200,
  });
  const total = await db.termin.count({ where });

  // Wenn der User auf den ENTWURF-Filter geklickt hat, zeigen wir prominent
  // einen Bulk-Freigabe-Button für alle ENTWURF-Termine in der Liste.
  const istEntwurfFilter = statuses.length === 1 && statuses[0] === "ENTWURF";
  const entwurfIdsInView = istEntwurfFilter
    ? termine.filter((t) => t.status === "ENTWURF").map((t) => t.id).join(",")
    : "";

  return (
    <PageScaffold
      title="Termine"
      description={`${total} Termine im Zeitraum`}
      actions={
        <>
          <ViewSwitcher current="list" />
          {istEntwurfFilter && entwurfIdsInView && (
            <form
              action={async (formData: FormData) => {
                "use server";
                const { freigebenBulk } = await import(
                  "@/lib/actions/freigabe"
                );
                await freigebenBulk(formData);
              }}
              style={{ display: "inline" }}
            >
              <input type="hidden" name="ids" value={entwurfIdsInView} />
              <input
                type="hidden"
                name="back"
                value="/termine?view=list&status=ENTWURF"
              />
              <button type="submit" className="btn-primary btn-sm">
                Alle freigeben ({termine.filter((t) => t.status === "ENTWURF").length})
              </button>
            </form>
          )}
          <Link
            href="/termine/erstellen"
            data-tour="termine-erstellen"
            className="btn-primary btn-sm"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M5.5 18.5l2-2M16.5 7.5l2-2" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
            Termine erstellen
          </Link>
        </>
      }
    >
      <KalenderFilterProvider initialQ={initialPersonenSuche}>
      <div className="space-y-3 mb-4">
        <form className="card flex flex-wrap gap-3 items-end" method="GET">
          <input type="hidden" name="view" value="list" />
          {statuses.length > 0 && (
            <input type="hidden" name="status" value={statuses.join(",")} />
          )}
          {sp.klaerung === "1" && (
            <input type="hidden" name="klaerung" value="1" />
          )}
          <div>
            <label className="label" htmlFor="von">
              Von
            </label>
            <input
              id="von"
              name="von"
              type="date"
              className="input"
              defaultValue={vonStr}
            />
          </div>
          <div>
            <label className="label" htmlFor="bis">
              Bis
            </label>
            <input
              id="bis"
              name="bis"
              type="date"
              className="input"
              defaultValue={bisStr}
            />
          </div>
          <button className="btn-secondary" type="submit">
            Anwenden
          </button>
        </form>

        <div className="card" style={{ padding: "12px 16px" }}>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <div
              className="text-[11px] uppercase tracking-wide font-medium"
              style={{ color: "var(--fg-subtle)" }}
            >
              Status-Filter
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <PersonenSuche />
              <KlärungToggle on={sp.klaerung === "1"} />
            </div>
          </div>
          <StatusPillsFilter paramName="status" />
          <div
            className="text-[11px] uppercase tracking-wide font-medium mb-2 mt-3"
            style={{ color: "var(--fg-subtle)" }}
          >
            Ampel-Filter
          </div>
          <AmpelPillsFilter paramName="ampel" />
        </div>
      </div>

      <KalenderFilterStatus />
      <div className="card p-0 overflow-hidden">
        <TermineTabelle
          termine={termine.map<TabellenTermin>((t) => ({
            id: t.id,
            start: t.start.toISOString(),
            dauerMinuten: t.dauerMinuten,
            patient: {
              vorname: t.patient.vorname,
              nachname: t.patient.nachname,
              plz: t.patient.plz,
              ort: t.patient.ort,
            },
            mitarbeiter: t.mitarbeiter
              ? {
                  vorname: t.mitarbeiter.vorname,
                  nachname: t.mitarbeiter.nachname,
                }
              : null,
            status: t.status,
            ampelStatus: t.ampelStatus,
            klärungsTyp: t.klärungsTyp,
          }))}
        />
      </div>

      {total > termine.length && (
        <div
          className="text-sm text-center mt-3"
          style={{ color: "var(--fg-subtle)" }}
        >
          Zeige 200 von {total} — Zeitraum oder Filter eingrenzen.
        </div>
      )}
      </KalenderFilterProvider>
    </PageScaffold>
  );
}

function ViewSwitcher({ current }: { current: "week" | "list" }) {
  return (
    <div
      className="inline-flex items-center rounded-md overflow-hidden"
      style={{ border: "1px solid var(--border-strong)" }}
    >
      <Link
        href="/termine?view=week"
        className="px-3 py-1.5 text-xs font-medium"
        style={{
          background:
            current === "week" ? "var(--accent-soft)" : "var(--surface)",
          color: current === "week" ? "var(--accent-soft-fg)" : "var(--fg-muted)",
          textDecoration: "none",
        }}
      >
        Wochenkalender
      </Link>
      <Link
        href="/termine?view=list"
        className="px-3 py-1.5 text-xs font-medium"
        style={{
          background:
            current === "list" ? "var(--accent-soft)" : "var(--surface)",
          color: current === "list" ? "var(--accent-soft-fg)" : "var(--fg-muted)",
          borderLeft: "1px solid var(--border-strong)",
          textDecoration: "none",
        }}
      >
        Tabelle
      </Link>
    </div>
  );
}

function KlärungToggle({ on }: { on: boolean }) {
  return (
    <Link
      href={on ? "/termine?view=week" : "/termine?view=week&klaerung=1"}
      className="pill"
      style={{
        cursor: "pointer",
        border: `1px solid ${on ? "var(--warn)" : "var(--border-strong)"}`,
        background: on ? "var(--warn-soft)" : "transparent",
        color: on ? "var(--warn-soft-fg)" : "var(--fg-muted)",
        textDecoration: "none",
      }}
    >
      {on ? "✓ Nur Klärungen" : "Nur Klärungen"}
    </Link>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: 2,
          background: color,
        }}
      />
      {label}
    </span>
  );
}

function monday(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? 6 : day - 1;
  x.setDate(x.getDate() - diff);
  return x;
}

function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function queryRest(sp: {
  status?: string;
  klaerung?: string;
  ampel?: string;
  q?: string;
}): string {
  const parts: string[] = [];
  if (sp.status) parts.push(`status=${encodeURIComponent(sp.status)}`);
  if (sp.klaerung) parts.push(`klaerung=${sp.klaerung}`);
  if (sp.ampel) parts.push(`ampel=${encodeURIComponent(sp.ampel)}`);
  if (sp.q) parts.push(`q=${encodeURIComponent(sp.q)}`);
  return parts.length > 0 ? `&${parts.join("&")}` : "";
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Tabellen-Render-Helpers wurden in components/TermineTabelle/TermineTabelle.tsx
// extrahiert (Client-Komponente mit Filter).
