import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { ScoreList } from "@/components/ScoreList/ScoreList";
import { analyseTermin, type ScoredCandidate } from "@/lib/scoring/analyse-termin";
import { RescheduleButton } from "@/components/TerminReschedule/RescheduleButton";
import { TerminStatusActions } from "@/components/TerminStatusActions/TerminStatusActions";
import {
  MaPickerWithPreview,
  type MaScoreHint,
} from "@/components/TerminAssign/MaPickerWithPreview";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  OFFEN: "Offen",
  ENTWURF: "Entwurf",
  EINGEPLANT: "Eingeplant",
  DURCHGEFUEHRT: "Durchgeführt",
  AUSFALL: "Ausfall",
  WIEDERVORLAGE: "Wiedervorlage",
  STORNIERT: "Storniert",
  // Deprecated (Backwards-Compat falls noch alte Daten existieren):
  MITARBEITER_ZUGEWIESEN: "Zugewiesen",
};

export default async function TerminDetailPage({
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

  // Auto-Analyse beim ersten Aufruf wenn noch keine Scores
  const initial = await db.termin.findUnique({
    where: { id },
    select: { id: true, analyseScores: true, status: true },
  });
  if (!initial) notFound();
  if (!initial.analyseScores && initial.status !== "STORNIERT") {
    try {
      await analyseTermin(ctx.tenantSlug, id);
    } catch {
      // wenn Analyse fehlschlägt (z. B. keine Geo-Daten), trotzdem rendern
    }
  }

  const t = await db.termin.findUnique({
    where: { id },
    include: {
      patient: { include: { benötigteQualis: { include: { qualifikation: true } } } },
      mitarbeiter: true,
      coMitarbeiter: { include: { mitarbeiter: true } },
      serie: true,
      history: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });
  if (!t) notFound();

  // Alle aktiven MA (für den manuellen Picker — auch der aktuelle Haupt-MA
  // soll im Dropdown erscheinen, falls man ihn z.B. nur zur Tagesplan-Kontrolle
  // anschauen will).
  const alleAktivenMa = await db.mitarbeiter.findMany({
    where: { status: "AKTIV" },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      anstellungsart: { select: { code: true } },
    },
    orderBy: [{ nachname: "asc" }, { vorname: "asc" }],
  });
  // Mögliche Co-MA: alle aktiven außer Haupt-MA und bereits hinzugefügte
  const ausgeschlossen = new Set(
    [t.mitarbeiterId, ...t.coMitarbeiter.map((c) => c.mitarbeiterId)].filter(
      Boolean,
    ) as string[],
  );
  const möglicheCoMa = alleAktivenMa.filter((m) => !ausgeschlossen.has(m.id));

  // Score-Hints aus analyseScores extrahieren — fürs Dropdown-Label
  const scoreHints: MaScoreHint[] = Array.isArray(t.analyseScores)
    ? (t.analyseScores as unknown as ScoredCandidate[]).map((s) => ({
        mitarbeiterId: s.mitarbeiterId,
        gesamt: s.gesamt,
        ampel: s.ampel,
      }))
    : [];

  const startLocal = toLocalDateTimeString(t.start);

  const flashMessages: Record<
    string,
    { tone: "success" | "warn" | "danger" | "info"; text: string }
  > = {
    zugewiesen: {
      tone: "success",
      text: "✓ Mitarbeiter zugewiesen, Wegzeit aktualisiert.",
    },
    aktualisiert: {
      tone: "success",
      text: "✓ Termin aktualisiert. Analyse wurde zurückgesetzt.",
    },
    "status-storniert": { tone: "warn", text: "Termin wurde storniert." },
    "status-durchgefuehrt": {
      tone: "success",
      text: "Termin als durchgeführt markiert.",
    },
    "status-ausfall": {
      tone: "danger",
      text: "Ausfall gemeldet. Wiedervorlage entsteht beim nächsten Cron-Lauf.",
    },
    "co-ma-hinzugefuegt": { tone: "success", text: "Co-Mitarbeiter hinzugefügt." },
    "co-ma-entfernt": { tone: "info", text: "Co-Mitarbeiter entfernt." },
    invalid: { tone: "danger", text: "Ungültige Eingabe." },
    "not-found": { tone: "danger", text: "Eintrag nicht gefunden." },
  };
  const flash = sp.msg ? flashMessages[sp.msg] : undefined;

  const klärungsTexte: Record<string, string> = {
    FEIERTAG: "Dieser Termin fällt auf einen Feiertag — bitte verschieben oder überspringen.",
    MA_BLOCKIERT: "Zugewiesener Mitarbeiter ist blockiert.",
    NEU_ANGELEGT_KEIN_MA: "Neu angelegt, noch kein MA zugewiesen.",
    AUSFALL_NEUPLANUNG: "Wiedervorlage nach Ausfall — neu planen.",
    PATIENT_STATUS_CHANGE: "Patient-Status hat sich geändert.",
    UEBERLAST: "MA-Auslastung kritisch — Umverteilung empfohlen.",
  };

  return (
    <PageScaffold
      title={`${t.patient.vorname} ${t.patient.nachname}`}
      description={t.start.toLocaleString("de-DE", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}
      actions={
        <>
          <Link href="/termine" className="btn-secondary btn-sm">
            ← Zur Liste
          </Link>
          <RescheduleButton
            termin={{
              id: t.id,
              start: t.start.toISOString(),
              ende: t.ende.toISOString(),
              dauerMinuten: t.dauerMinuten,
              patientName: `${t.patient.vorname} ${t.patient.nachname}`,
              patientOrt: t.patient.ort,
              mitarbeiterId: t.mitarbeiterId,
              mitarbeiterName: t.mitarbeiter
                ? `${t.mitarbeiter.vorname} ${t.mitarbeiter.nachname}`
                : null,
              status: t.status,
            }}
            mitarbeiterList={[
              ...(t.mitarbeiter
                ? [
                    {
                      id: t.mitarbeiter.id,
                      name: `${t.mitarbeiter.vorname} ${t.mitarbeiter.nachname}`,
                    },
                  ]
                : []),
              ...möglicheCoMa.map((m) => ({
                id: m.id,
                name: `${m.vorname} ${m.nachname}`,
              })),
            ]}
            label="Verschieben"
            variant="primary"
          />
        </>
      }
    >
      {flash && (
        <div
          className={`${
            flash.tone === "success"
              ? "success-card"
              : flash.tone === "warn"
                ? "warn-card"
                : flash.tone === "danger"
                  ? "danger-card"
                  : "info-card"
          } mb-4 text-sm`}
        >
          {flash.text}
        </div>
      )}

      {t.klärungsTyp && (
        <div className="warn-card mb-4 text-sm flex items-baseline gap-2">
          <span>⚠</span>
          <span>
            <strong>Klärung erforderlich:</strong>{" "}
            {klärungsTexte[t.klärungsTyp] ?? t.klärungsTyp}
          </span>
        </div>
      )}

      {/* Hero mit Patient + Status */}
      <div className="card mb-4">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="min-w-0">
            <div
              className="text-xs uppercase tracking-wide font-medium mb-1"
              style={{ color: "var(--fg-subtle)" }}
            >
              Termin bei
            </div>
            <h2 className="text-2xl font-semibold" style={{ color: "var(--fg)" }}>
              {t.patient.vorname} {t.patient.nachname}
            </h2>
            <div className="text-sm mt-1" style={{ color: "var(--fg-muted)" }}>
              {t.patient.strasse}, {t.patient.plz} {t.patient.ort}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={statusPillClass(t.status)}>
              {STATUS_LABELS[t.status] ?? t.status}
            </span>
            <span className={ampelPillClass(t.ampelStatus)}>
              Ampel: {ampelLabel(t.ampelStatus)}
            </span>
            {t.serie && <span className="pill">Serie · {t.serie.intervallWochen}-Wochen</span>}
            {t.einmalig && <span className="pill">Einzeltermin</span>}
          </div>
        </div>

        {t.mitarbeiter && (
          <div
            className="mt-4 p-3 rounded-md flex items-center justify-between"
            style={{
              background: "var(--accent-soft)",
              border: "1px solid color-mix(in srgb, var(--accent) 25%, transparent)",
            }}
          >
            <div>
              <div
                className="text-xs uppercase tracking-wide font-medium"
                style={{ color: "var(--accent-soft-fg)" }}
              >
                Aktuell zugewiesen
              </div>
              <Link
                href={`/mitarbeiter/${t.mitarbeiter.id}`}
                className="text-base font-semibold"
                style={{ color: "var(--accent-soft-fg)" }}
              >
                {t.mitarbeiter.vorname} {t.mitarbeiter.nachname}
              </Link>
              <div
                className="text-xs mt-0.5"
                style={{ color: "var(--accent-soft-fg)", opacity: 0.85 }}
              >
                {t.zuweisungsTyp === "AUTOMATISCH" ? "automatisch" : "manuell"}
                {t.wegzeitStart != null && ` · Anfahrt ${t.wegzeitStart} min`}
                {t.wegzeitEnde != null && ` · Abfahrt ${t.wegzeitEnde} min`}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Linke Spalte: Daten + Edit-Form */}
        <div className="space-y-4 lg:col-span-2">
          {/* Edit-Termin-Form */}
          <div className="card">
            <h3 className="card-header text-base mb-3">Termin bearbeiten</h3>
            <form
              action={`/api/termine/${t.id}/update`}
              method="POST"
              className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-3 items-end"
            >
              <div>
                <label className="label" htmlFor="start">
                  Start (Datum + Uhrzeit)
                </label>
                <input
                  id="start"
                  name="start"
                  type="datetime-local"
                  defaultValue={startLocal}
                  required
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="dauerMinuten">
                  Dauer (Min)
                </label>
                <input
                  id="dauerMinuten"
                  name="dauerMinuten"
                  type="number"
                  min={10}
                  max={480}
                  step={5}
                  defaultValue={t.dauerMinuten}
                  required
                  className="input"
                />
              </div>
              <button type="submit" className="btn-primary">
                Speichern
              </button>
            </form>
            <p className="text-xs mt-2" style={{ color: "var(--fg-subtle)" }}>
              Änderung verwirft die Analyse — Neuberechnung beim nächsten Aufruf.
            </p>
          </div>

          {/* Status-Aktionen — button-getriebene State Machine */}
          <div className="card">
            <h3 className="card-header text-base mb-3">Status & Aktionen</h3>
            <TerminStatusActions
              terminId={t.id}
              status={t.status}
              mitarbeiterId={t.mitarbeiterId}
              back={`/termine/${t.id}`}
            />
          </div>

          {/* Termin-Daten */}
          <div className="card">
            <h3 className="card-header text-base mb-3">Termin-Daten</h3>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <Row label="Patient">
                <Link href={`/patienten/${t.patientId}`} style={{ color: "var(--accent)" }}>
                  {t.patient.vorname} {t.patient.nachname}
                </Link>
              </Row>
              <Row label="Pflegegrad">{t.patient.pflegegrad ?? "—"}</Row>
              <Row label="Dauer">{t.dauerMinuten} min</Row>
              <Row label="Beginn">
                {t.start.toLocaleString("de-DE", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </Row>
              <Row label="Ende">
                {t.ende.toLocaleString("de-DE", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </Row>
              <Row label="Wegzeit Anfahrt">
                {t.wegzeitStart != null ? `${t.wegzeitStart} min` : "—"}
              </Row>
              <Row label="Zuweisungs-Typ">{t.zuweisungsTyp ?? "—"}</Row>
              <Row label="Aus Serie">
                {t.serie
                  ? `${t.serie.intervallWochen}-wöch. (${t.serie.uhrzeit})`
                  : "Einzeltermin"}
              </Row>
              <Row label="Einmalig">{t.einmalig ? "Ja" : "Nein"}</Row>
            </dl>

            {t.pflegerNotiz && (
              <div className="info-card mt-3 text-sm">
                <strong>Pfleger-Notiz:</strong> {t.pflegerNotiz}
              </div>
            )}
            {t.ausfallGrund && (
              <div className="danger-card mt-3 text-sm">
                <strong>Ausfall-Grund:</strong> {t.ausfallGrund}
              </div>
            )}
          </div>

          {/* Co-MA-Verwaltung */}
          <div className="card">
            <h3 className="card-header text-base mb-3">
              Co-Mitarbeiter (Doppel-Einsatz)
            </h3>
            {t.coMitarbeiter.length === 0 ? (
              <p className="card-sub mb-3">Aktuell keine Co-Mitarbeiter.</p>
            ) : (
              <ul className="space-y-1.5 mb-3">
                {t.coMitarbeiter.map((c) => (
                  <li
                    key={c.mitarbeiterId}
                    className="flex items-center justify-between text-sm py-2 px-3 rounded-md"
                    style={{ background: "var(--surface-2)" }}
                  >
                    <Link
                      href={`/mitarbeiter/${c.mitarbeiter.id}`}
                      style={{ color: "var(--fg)", fontWeight: 500 }}
                    >
                      {c.mitarbeiter.vorname} {c.mitarbeiter.nachname}
                    </Link>
                    <form
                      action={`/api/termine/${t.id}/co-ma`}
                      method="POST"
                      style={{ display: "inline" }}
                    >
                      <input type="hidden" name="_action" value="remove" />
                      <input
                        type="hidden"
                        name="mitarbeiterId"
                        value={c.mitarbeiterId}
                      />
                      <button
                        type="submit"
                        className="btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                      >
                        Entfernen
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}

            <form
              action={`/api/termine/${t.id}/co-ma`}
              method="POST"
              className="flex gap-2 items-end"
            >
              <div className="flex-1">
                <label className="label" htmlFor="co-ma-add">
                  Mitarbeiter hinzufügen
                </label>
                <select id="co-ma-add" name="mitarbeiterId" className="select" required>
                  <option value="">— auswählen —</option>
                  {möglicheCoMa.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nachname}, {m.vorname}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn-secondary">
                Hinzufügen
              </button>
            </form>
          </div>
        </div>

        {/* Rechte Spalte: Patient + Multi-Score */}
        <div className="space-y-4">
          <div className="card">
            <h3 className="card-header text-base mb-2">Patient-Anforderungen</h3>
            <div className="text-sm space-y-2">
              {t.patient.pflegegrad && (
                <div>
                  Pflegegrad: <span className="pill pill-info">{t.patient.pflegegrad}</span>
                </div>
              )}
              {t.patient.benötigteQualis.length > 0 && (
                <div>
                  Qualifikationen:
                  <div className="mt-1 flex flex-wrap gap-1">
                    {t.patient.benötigteQualis.map((q) => (
                      <span key={q.qualifikationId} className="pill pill-info">
                        {q.qualifikation.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {t.patient.besonderheiten && (
                <div className="warn-card text-xs">{t.patient.besonderheiten}</div>
              )}
            </div>
          </div>

          {/* Manueller MA-Picker mit Tagesplan-Vorschau */}
          {!["STORNIERT", "AUSFALL", "DURCHGEFUEHRT"].includes(t.status) && (
            <div className="card">
              <MaPickerWithPreview
                terminId={t.id}
                terminStart={t.start.toISOString()}
                terminEnde={t.ende.toISOString()}
                currentMaId={t.mitarbeiterId}
                maList={alleAktivenMa.map((m) => ({
                  id: m.id,
                  vorname: m.vorname,
                  nachname: m.nachname,
                  anstellungsCode: m.anstellungsart?.code,
                }))}
                scores={scoreHints}
              />
            </div>
          )}

          <div className="card">
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="card-header text-base">Multi-Score-Analyse</h3>
              <form action={`/api/termine/${t.id}/analyse`} method="POST">
                <button type="submit" className="btn-ghost btn-sm">
                  {t.analyseScores == null ? "Analysieren" : "Neu berechnen"}
                </button>
              </form>
            </div>
            {t.analyseScores == null ? (
              <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
                Keine Score-Daten — vermutlich fehlen Geo-Daten oder keine MA verfügbar.
              </div>
            ) : (
              <ScoreList
                candidates={t.analyseScores as unknown as ScoredCandidate[]}
                terminId={t.id}
                currentMaId={t.mitarbeiterId}
              />
            )}
          </div>
        </div>
      </div>

      {/* Historie */}
      <div className="card mt-4">
        <h3 className="card-header text-base mb-2">Historie</h3>
        {t.history.length === 0 ? (
          <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
            Keine Änderungen aufgezeichnet.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {t.history.map((h) => (
              <li
                key={h.id}
                className="text-sm flex items-start gap-3 py-1.5 border-b last:border-0"
                style={{ borderColor: "var(--border)" }}
              >
                <span
                  className="text-xs tabular-nums shrink-0"
                  style={{ color: "var(--fg-subtle)" }}
                >
                  {h.createdAt.toLocaleString("de-DE", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
                <span style={{ color: "var(--fg-muted)" }}>{formatDiff(h.diff)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageScaffold>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt
        className="text-[11px] uppercase tracking-wide"
        style={{ color: "var(--fg-subtle)" }}
      >
        {label}
      </dt>
      <dd className="text-sm mt-0.5" style={{ color: "var(--fg)" }}>
        {children}
      </dd>
    </div>
  );
}

function statusPillClass(s: string): string {
  if (s === "EINGEPLANT" || s === "DURCHGEFUEHRT") return "pill pill-success";
  if (s === "ENTWURF") return "pill pill-violet";
  if (s === "AUSFALL") return "pill pill-danger";
  if (s === "STORNIERT") return "pill pill-neutral";
  if (s === "WIEDERVORLAGE" || s === "OFFEN") return "pill pill-warn";
  // Deprecated:
  if (s === "MITARBEITER_ZUGEWIESEN") return "pill pill-success";
  return "pill";
}
function ampelPillClass(a: string) {
  if (a === "GRUEN") return "pill ampel-gruen";
  if (a === "GELB") return "pill ampel-gelb";
  if (a === "ROT") return "pill ampel-rot";
  return "pill ampel-neutral";
}
function ampelLabel(a: string) {
  return a === "NICHT_ANALYSIERT"
    ? "—"
    : a === "GRUEN"
      ? "Grün"
      : a === "GELB"
        ? "Gelb"
        : "Rot";
}

function toLocalDateTimeString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDiff(diff: unknown): string {
  if (typeof diff !== "object" || !diff) return JSON.stringify(diff);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(diff as Record<string, unknown>)) {
    if (typeof v === "object" && v && "from" in v && "to" in v) {
      const from = (v as { from: unknown }).from;
      const to = (v as { to: unknown }).to;
      parts.push(`${k}: ${fmtVal(from)} → ${fmtVal(to)}`);
    }
  }
  return parts.join(" · ");
}
function fmtVal(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    return new Date(v).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
  }
  return String(v);
}
