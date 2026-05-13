import { notFound } from "next/navigation";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { loadKey, decrypt } from "@abp/core";
import { env } from "@/lib/env";
import Link from "next/link";
import { archivePatient } from "@/lib/actions/archiv";
import {
  TerminHeatmap,
  type HeatmapTermin,
  type TerminStatusKey,
} from "@/components/Charts/TerminHeatmap";

export const dynamic = "force-dynamic";

export default async function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);
  const p = await db.patient.findUnique({
    where: { id },
    include: {
      benötigteQualis: { include: { qualifikation: true } },
      präferenzen: { include: { mitarbeiter: true } },
      serien: { where: { status: "AKTIV" }, orderBy: { beginn: "asc" } },
    },
  });
  if (!p) notFound();

  const key = loadKey(env().ENCRYPTION_KEY);
  const telefon = p.telefonEnc ? decrypt(Buffer.from(p.telefonEnc), key) : null;
  const versNr = p.versichertennummerEnc ? decrypt(Buffer.from(p.versichertennummerEnc), key) : null;
  const geb = p.geburtsdatumEnc ? decrypt(Buffer.from(p.geburtsdatumEnc), key) : null;

  const termineUpcoming = await db.termin.findMany({
    where: { patientId: id, start: { gte: new Date() } },
    orderBy: { start: "asc" },
    take: 20,
    include: { mitarbeiter: { select: { vorname: true, nachname: true } } },
  });
  const termineCount = await db.termin.count({ where: { patientId: id } });

  // Termine für die Heatmap (letzte 26 Wochen + nächste 8 Wochen)
  const heatmapWindowStart = new Date();
  heatmapWindowStart.setHours(0, 0, 0, 0);
  heatmapWindowStart.setDate(heatmapWindowStart.getDate() - 26 * 7);
  const heatmapWindowEnd = new Date();
  heatmapWindowEnd.setHours(23, 59, 59, 999);
  heatmapWindowEnd.setDate(heatmapWindowEnd.getDate() + 8 * 7);

  const termineForHeatmap = await db.termin.findMany({
    where: {
      patientId: id,
      archived: false,
      start: { gte: heatmapWindowStart, lte: heatmapWindowEnd },
    },
    select: {
      id: true,
      start: true,
      status: true,
      dauerMinuten: true,
      mitarbeiter: { select: { vorname: true, nachname: true } },
    },
    orderBy: { start: "asc" },
  });

  // Gruppieren pro YYYY-MM-DD. Legacy-Status-Werte (MITARBEITER_ZUGEWIESEN etc.)
  // werden auf den aktuellen Status-Namen gemappt, damit die Heatmap-Typen passen.
  const STATUS_MAP: Record<string, TerminStatusKey> = {
    OFFEN: "OFFEN",
    ENTWURF: "ENTWURF",
    EINGEPLANT: "EINGEPLANT",
    DURCHGEFUEHRT: "DURCHGEFUEHRT",
    WIEDERVORLAGE: "WIEDERVORLAGE",
    AUSFALL: "AUSFALL",
    STORNIERT: "STORNIERT",
    MITARBEITER_ZUGEWIESEN: "EINGEPLANT",
    IN_ARBEIT: "EINGEPLANT",
    ANALYSE_ABGESCHLOSSEN: "ENTWURF",
  };
  const termineByDay: Record<string, HeatmapTermin[]> = {};
  for (const t of termineForHeatmap) {
    const d = t.start;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const entry: HeatmapTermin = {
      id: t.id,
      startIso: t.start.toISOString(),
      status: STATUS_MAP[t.status] ?? "OFFEN",
      maName: t.mitarbeiter
        ? `${t.mitarbeiter.vorname} ${t.mitarbeiter.nachname}`
        : null,
      dauerMinuten: t.dauerMinuten,
    };
    if (!termineByDay[key]) termineByDay[key] = [];
    termineByDay[key]!.push(entry);
  }

  // Kennzahlen + Range — über ALLE Termine des Patienten (nicht nur Heatmap-Fenster)
  const allTermineStats = await db.termin.groupBy({
    by: ["status"],
    where: { patientId: id, archived: false },
    _count: true,
  });
  const statsMap: Partial<Record<TerminStatusKey, number>> = {};
  for (const row of allTermineStats) {
    const mapped = STATUS_MAP[row.status];
    if (!mapped) continue;
    statsMap[mapped] = (statsMap[mapped] ?? 0) + row._count;
  }
  const totalTermine = Object.values(statsMap).reduce((a, b) => a + (b ?? 0), 0);

  const rangeMinMax = await db.termin.aggregate({
    where: { patientId: id, archived: false },
    _min: { start: true },
    _max: { start: true },
  });
  const ersterTermin = rangeMinMax._min.start;
  const letzterTermin = rangeMinMax._max.start;

  return (
    <PageScaffold
      title={`${p.vorname} ${p.nachname}`}
      description={p.kundennummer ?? "Patient"}
      actions={
        ctx.role === "OWNER" || ctx.role === "PLANER" ? (
          <>
            <form action={archivePatient} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={id} />
              <input
                type="hidden"
                name="back"
                value={`/patienten/${id}`}
              />
              <button
                type="submit"
                className="btn-secondary btn-sm"
                title="Patient ins Archiv verschieben"
                disabled={
                  p.status === "AKTIV" /* nur bei nicht-aktiv archivierbar */
                }
              >
                Archivieren
              </button>
            </form>
            <Link href={`/patienten/${id}/bearbeiten`} className="btn-primary btn-sm">
              Bearbeiten
            </Link>
          </>
        ) : null
      }
    >
      {sp.msg && <FlashMessage msg={sp.msg} />}

      <PatientStatusCard patientId={p.id} aktuell={p.status} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
        <div className="card lg:col-span-2">
          <h2 className="card-header mb-3">Stammdaten</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Row label="Name" value={`${p.nachname}, ${p.vorname}`} />
            <Row label="Geburtsdatum" value={geb ?? "—"} />
            <Row label="Adresse" value={`${p.strasse}, ${p.plz} ${p.ort}`} />
            <Row label="Telefon" value={telefon ?? "—"} />
            <Row label="E-Mail" value={p.email ?? "—"} />
            <Row label="Kundennummer" value={p.kundennummer ?? "—"} />
            <Row label="Versicherung" value={p.versicherung ?? "—"} />
            <Row label="Versicherten-Nr." value={versNr ?? "—"} />
            <Row label="Pflegegrad" value={p.pflegegrad?.toString() ?? "—"} />
            <Row label="Status" value={p.status} />
            <Row label="Notfallkontakt" value={p.notfallkontakt ?? "—"} />
          </dl>
          {p.besonderheiten && (
            <div className="warn-card mt-4 text-sm">
              <strong>Besonderheiten:</strong> {p.besonderheiten}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card">
            <h3 className="card-header text-base mb-2">Benötigte Qualifikationen</h3>
            {p.benötigteQualis.length === 0 && (
              <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                Keine speziellen Qualifikationen.
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {p.benötigteQualis.map((q) => (
                <span key={q.qualifikationId} className="pill pill-info">
                  {q.qualifikation.name}
                </span>
              ))}
            </div>
          </div>

        </div>
      </div>

      <div className="card mt-4">
        <h2 className="card-header mb-3">Termin-Übersicht</h2>
        {totalTermine === 0 ? (
          <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Noch keine Termine geplant.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-3 text-xs">
              {statsMap.DURCHGEFUEHRT ? (
                <span className="pill pill-success">
                  {statsMap.DURCHGEFUEHRT} durchgeführt
                </span>
              ) : null}
              {statsMap.EINGEPLANT ? (
                <span className="pill pill-info">
                  {statsMap.EINGEPLANT} eingeplant
                </span>
              ) : null}
              {statsMap.ENTWURF ? (
                <span className="pill pill-violet">
                  {statsMap.ENTWURF} im Entwurf
                </span>
              ) : null}
              {statsMap.OFFEN ? (
                <span className="pill pill-warn">{statsMap.OFFEN} offen</span>
              ) : null}
              {statsMap.WIEDERVORLAGE ? (
                <span className="pill pill-warn">
                  {statsMap.WIEDERVORLAGE} Wiedervorlage
                </span>
              ) : null}
              {statsMap.AUSFALL ? (
                <span className="pill pill-danger">
                  {statsMap.AUSFALL} Ausfall
                </span>
              ) : null}
              {statsMap.STORNIERT ? (
                <span className="pill" style={{ background: "var(--surface-2)", color: "var(--fg-muted)" }}>
                  {statsMap.STORNIERT} storniert
                </span>
              ) : null}
            </div>
            {ersterTermin && letzterTermin && (
              <div className="text-xs mb-3" style={{ color: "var(--fg-muted)" }}>
                {letzterTermin > new Date() ? (
                  <>
                    Erster Termin:{" "}
                    <span className="font-mono">
                      {ersterTermin.toLocaleDateString("de-DE")}
                    </span>
                    {" · "}
                    Eingeplant bis:{" "}
                    <span className="font-mono">
                      {letzterTermin.toLocaleDateString("de-DE")}
                    </span>
                  </>
                ) : (
                  <>
                    Erster Termin:{" "}
                    <span className="font-mono">
                      {ersterTermin.toLocaleDateString("de-DE")}
                    </span>
                    {" · "}
                    Letzter Termin:{" "}
                    <span className="font-mono">
                      {letzterTermin.toLocaleDateString("de-DE")}
                    </span>
                  </>
                )}
              </div>
            )}
            <TerminHeatmap termineByDay={termineByDay} />
          </>
        )}
      </div>

      <div className="card mt-4">
        <h2 className="card-header mb-2">Aktive Serien</h2>
        {p.serien.length === 0 && (
          <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Keine aktive Serie. Beim nächsten „Bearbeiten" können Sie eine anlegen.
          </div>
        )}
        {p.serien.map((s) => (
          <div
            key={s.id}
            className="flex items-center justify-between py-2 border-b last:border-0"
            style={{ borderColor: "var(--border)" }}
          >
            <div>
              <div className="font-medium text-sm" style={{ color: "var(--fg)" }}>
                {wochentageLabel(s.wochentage)} um {s.uhrzeit} · {s.dauerMinuten} min
              </div>
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                alle {s.intervallWochen} Woche{s.intervallWochen === 1 ? "" : "n"} · ab{" "}
                {s.beginn.toLocaleDateString("de-DE")}
                {s.ende ? ` bis ${s.ende.toLocaleDateString("de-DE")}` : ""}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card mt-4">
        <h2 className="card-header mb-2">Nächste Termine ({termineCount} insgesamt)</h2>
        {termineUpcoming.length === 0 ? (
          <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Keine zukünftigen Termine.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Wann</th>
                <th>Mitarbeiter</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {termineUpcoming.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/termine/${t.id}`} style={{ color: "var(--fg)" }}>
                      {t.start.toLocaleString("de-DE", {
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Link>
                    <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                      {t.dauerMinuten} min
                    </div>
                  </td>
                  <td>
                    {t.mitarbeiter
                      ? `${t.mitarbeiter.nachname}, ${t.mitarbeiter.vorname}`
                      : <span style={{ color: "var(--fg-subtle)" }}>—</span>}
                  </td>
                  <td>
                    <span className="pill">{t.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PageScaffold>
  );
}

function FlashMessage({ msg }: { msg: string }) {
  const map: Record<string, { tone: "success" | "info" | "warn" | "danger"; text: string }> = {
    angelegt: { tone: "success", text: "✓ Patient angelegt." },
    aktualisiert: { tone: "success", text: "✓ Stammdaten gespeichert." },
    "status-aktiv": { tone: "success", text: "Status auf AKTIV gesetzt." },
    "status-inaktiv": { tone: "warn", text: "Status auf INAKTIV gesetzt — zukünftige Termine sind auf Wiedervorlage." },
    "status-gekuendigt": { tone: "warn", text: "Status auf GEKÜNDIGT — alle zukünftigen Termine storniert." },
    "status-gestorben": { tone: "info", text: "Status auf VERSTORBEN — alle zukünftigen Termine storniert." },
    unchanged: { tone: "info", text: "Status unverändert." },
  };
  const entry = map[msg];
  if (!entry) return null;
  const cls = entry.tone === "success" ? "success-card" : entry.tone === "warn" ? "warn-card" : entry.tone === "danger" ? "danger-card" : "info-card";
  return <div className={`${cls} mb-4 text-sm`}>{entry.text}</div>;
}

const STATUS_OPTIONS_PATIENT = [
  { value: "AKTIV", label: "Aktiv", emoji: "✓" },
  { value: "INAKTIV", label: "Inaktiv (Pause)", emoji: "⏸" },
  { value: "GEKUENDIGT", label: "Gekündigt", emoji: "✕" },
  { value: "GESTORBEN", label: "Verstorben", emoji: "✝" },
];

function PatientStatusCard({
  patientId,
  aktuell,
}: {
  patientId: string;
  aktuell: string;
}) {
  return (
    <div className="card">
      <div className="flex items-baseline justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h3 className="card-header text-base">Patient-Status</h3>
          <p className="card-sub">
            Aktuell:{" "}
            <span className={statusPillCls(aktuell)}>{statusLabel(aktuell)}</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {STATUS_OPTIONS_PATIENT.map((s) => {
          const isCurrent = aktuell === s.value;
          if (isCurrent) return null;
          return (
            <PatientStatusButton
              key={s.value}
              patientId={patientId}
              status={s.value as "AKTIV" | "INAKTIV" | "GEKUENDIGT" | "GESTORBEN"}
              label={`${s.emoji} ${s.label}`}
            />
          );
        })}
      </div>
      <p
        className="text-xs mt-2"
        style={{ color: "var(--fg-subtle)" }}
      >
        Statuswechsel wirkt sich auf zukünftige Termine aus:
        Inaktiv → Wiedervorlage, Gekündigt/Verstorben → Storniert,
        Reaktivierung → Wiedervorlage zurück auf Offen.
      </p>
    </div>
  );
}

function PatientStatusButton({
  patientId,
  status,
  label,
}: {
  patientId: string;
  status: "AKTIV" | "INAKTIV" | "GEKUENDIGT" | "GESTORBEN";
  label: string;
}) {
  const action = async (formData: FormData) => {
    "use server";
    const { changePatientStatus } = await import("@/lib/actions/patienten");
    await changePatientStatus(patientId, formData);
  };
  const variant =
    status === "GEKUENDIGT" || status === "GESTORBEN"
      ? "btn-danger"
      : status === "AKTIV"
        ? "btn-primary"
        : "btn-secondary";
  return (
    <form action={action} style={{ display: "inline" }}>
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={`${variant} btn-sm`}>
        {label}
      </button>
    </form>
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
function statusPillCls(s: string): string {
  if (s === "AKTIV") return "pill pill-success";
  if (s === "INAKTIV") return "pill pill-warn";
  return "pill pill-danger";
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt
        className="text-xs uppercase tracking-wide"
        style={{ color: "var(--fg-subtle)" }}
      >
        {label}
      </dt>
      <dd className="text-sm mt-0.5" style={{ color: "var(--fg)" }}>
        {value}
      </dd>
    </div>
  );
}

const WOCHENTAG_LABELS = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
function wochentageLabel(wt: number[]): string {
  return wt
    .slice()
    .sort()
    .map((d) => WOCHENTAG_LABELS[d] ?? "")
    .join(" + ");
}
