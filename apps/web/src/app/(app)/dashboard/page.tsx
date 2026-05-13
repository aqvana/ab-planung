import { requireTenantContext } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { KlärungQueueCard } from "@/components/KlärungQueue/KlärungQueueCard";
import { buildSuggestions } from "@/lib/scoring/suggest-resolution";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { id: ctx.tenantId } });
  const db = await getTenantDb(ctx.tenantSlug);

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const tomorrowStart = startOfDay(new Date(now.getTime() + 86400000));
  const tomorrowEnd = endOfDay(new Date(now.getTime() + 86400000));

  const [
    aktivePatienten,
    aktiveMitarbeiter,
    offeneTermine,
    klärungenAnzahl,
    heutigeTermine,
    morgigeTermine,
    ausfallHeute,
    offeneOhneMa,
    entwurfAnzahl,
  ] = await Promise.all([
    db.patient.count({ where: { status: "AKTIV", archived: false } }),
    db.mitarbeiter.count({ where: { status: "AKTIV", archived: false } }),
    db.termin.count({ where: { status: "OFFEN", archived: false } }),
    db.termin.count({ where: { klärungsTyp: { not: null }, archived: false } }),
    db.termin.count({
      where: { start: { gte: todayStart, lt: todayEnd }, archived: false },
    }),
    db.termin.count({
      where: { start: { gte: tomorrowStart, lt: tomorrowEnd }, archived: false },
    }),
    db.termin.count({
      where: { status: "AUSFALL", start: { gte: todayStart, lt: todayEnd }, archived: false },
    }),
    db.termin.count({
      where: {
        status: "OFFEN",
        mitarbeiterId: null,
        archived: false,
        start: { gte: todayStart, lt: new Date(todayStart.getTime() + 14 * 86400000) },
      },
    }),
    // Termine im ENTWURF — bereit zur Freigabe
    db.termin.count({ where: { status: "ENTWURF", archived: false } }),
  ]);

  // Smart-Vorschläge bauen (top 20 analysiert wenn nötig)
  const suggestions = await buildSuggestions(ctx.tenantSlug, { limit: 30, maxAnalysis: 8 });

  const heuteLabel = now.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const flash = sp.msg === "klaerung-uebernommen"
    ? "✓ Vorschlag übernommen — Termin ist zugewiesen."
    : null;

  return (
    <PageScaffold
      title={`Dashboard · ${tenant?.name}`}
      description="Übersicht der wichtigsten Zahlen und offene Klärungen"
    >
      <div className="space-y-6">
        {flash && <div className="success-card text-sm">{flash}</div>}

        {/* Heute-Highlight Hero */}
        <div
          className="rounded-xl p-6"
          style={{
            background: "var(--accent-gradient)",
            color: "#fff",
            boxShadow: "var(--shadow)",
          }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <div
                className="text-xs uppercase tracking-wider opacity-80"
                style={{ color: "#fff" }}
              >
                {heuteLabel}
              </div>
              <div className="text-3xl font-semibold mt-1" style={{ color: "#fff" }}>
                {heutigeTermine} Termin{heutigeTermine === 1 ? "" : "e"} heute
              </div>
              <div className="text-sm opacity-90 mt-1" style={{ color: "#fff" }}>
                {ausfallHeute > 0 && `${ausfallHeute} Ausfall · `}
                Morgen geplant: {morgigeTermine}
              </div>
            </div>
            <div className="flex flex-col gap-2 items-end">
              {klärungenAnzahl > 0 ? (
                <Link
                  href="/termine?view=list&klaerung=1"
                  className="rounded-lg px-4 py-2 text-sm font-medium"
                  style={{
                    background: "rgba(255,255,255,0.18)",
                    color: "#fff",
                    textDecoration: "none",
                  }}
                >
                  ⚠ {klärungenAnzahl} offene Klärung{klärungenAnzahl === 1 ? "" : "en"} →
                </Link>
              ) : (
                <span
                  className="rounded-lg px-4 py-2 text-sm font-medium"
                  style={{ background: "rgba(255,255,255,0.18)", color: "#fff" }}
                >
                  ✓ Alle Termine sauber
                </span>
              )}
              {offeneOhneMa > 0 && (
                <Link
                  href="/termine?view=list&status=OFFEN"
                  className="text-xs"
                  style={{ color: "#fff", opacity: 0.9 }}
                >
                  {offeneOhneMa} offene Termine in 14 Tagen ohne MA →
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Stats-Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <StatCard
            label="Aktive Patienten"
            value={aktivePatienten}
            href="/patienten"
          />
          <StatCard
            label="Aktive Mitarbeiter"
            value={aktiveMitarbeiter}
            href="/mitarbeiter"
          />
          <StatCard
            label="Offene Termine"
            value={offeneTermine}
            href="/termine?view=list&status=OFFEN"
          />
          <StatCard
            label="Entwürfe"
            value={entwurfAnzahl}
            highlight={entwurfAnzahl > 0}
            href="/termine?view=list&status=ENTWURF"
          />
          <StatCard
            label="In Klärung"
            value={klärungenAnzahl}
            highlight={klärungenAnzahl > 0}
            href="/termine?view=list&klaerung=1"
          />
        </div>

        {/* Offene Klärungen mit Vorschlag */}
        <div data-tour="klaerung-queue">
          <KlärungQueueCard suggestions={suggestions} total={klärungenAnzahl} />
        </div>

        {/* Quick-Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <QuickActionCard
            title="Termine erstellen"
            description="Patient wählen, Muster erkennen, Mitarbeiter zuweisen"
            href="/termine/erstellen"
            emoji="✨"
          />
          <QuickActionCard
            title="Routen-Karte"
            description="Tagestouren aller MA mit echten Strecken"
            href="/karte"
            emoji="🗺️"
          />
        </div>
      </div>
    </PageScaffold>
  );
}

function StatCard({
  label,
  value,
  highlight,
  href,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  href?: string;
}) {
  const inner = (
    <>
      <div
        className="text-xs uppercase tracking-wide font-medium"
        style={{ color: "var(--fg-subtle)" }}
      >
        {label}
      </div>
      <div
        className="text-3xl font-semibold mt-2 tabular-nums"
        style={{ color: highlight ? "var(--accent-soft-fg)" : "var(--fg)" }}
      >
        {value}
      </div>
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="card block transition-colors"
        style={
          highlight
            ? {
                background: "var(--accent-soft)",
                borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
                textDecoration: "none",
              }
            : { textDecoration: "none" }
        }
      >
        {inner}
      </Link>
    );
  }
  return (
    <div
      className="card"
      style={
        highlight
          ? {
              background: "var(--accent-soft)",
              borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
            }
          : undefined
      }
    >
      {inner}
    </div>
  );
}

function QuickActionCard({
  title,
  description,
  href,
  emoji,
}: {
  title: string;
  description: string;
  href: string;
  emoji: string;
}) {
  return (
    <Link
      href={href}
      className="card block transition-colors"
      style={{ textDecoration: "none" }}
    >
      <div className="text-2xl">{emoji}</div>
      <h3
        className="text-sm font-semibold mt-2"
        style={{ color: "var(--fg)" }}
      >
        {title}
      </h3>
      <p className="text-xs mt-1" style={{ color: "var(--fg-muted)" }}>
        {description}
      </p>
    </Link>
  );
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
