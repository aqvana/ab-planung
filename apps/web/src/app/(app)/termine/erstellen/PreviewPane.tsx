"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PreselectedPatient, MitarbeiterRef } from "./page";
import type { WizardState, ZuweisungsModus } from "./Wizard";
import { createTerminBatch } from "@/lib/actions/termine";
import {
  generateClientPreview,
  type ClientPreviewTermin,
} from "@/lib/termine/preview-client";
import {
  AssignmentDrawer,
  type AssignmentDrawerData,
} from "./AssignmentDrawer";
import type { ScoreBreakdownData } from "@/components/Scoring/ScoreBreakdown";

type Feiertag = { date: string; name: string };

type ServerAssignment = {
  isoKey: string;
  date: string; // ISO
  endDate: string;
  dauerMinuten: number;
  vorschlag: ScoreBreakdownData | null;
  alternativen: ScoreBreakdownData[];
  ablehnungsGrund: string | null;
};

type ServerBulkResult = {
  termine: ServerAssignment[];
  stats: { gesamt: number; zugewiesen: number; klärung: number; konflikte: number };
};

export function PreviewPane({
  patient,
  state,
  onChange,
  onToggleAusnahme,
  feiertage,
  mitarbeiterList,
}: {
  tenantSlug?: string;
  patient: PreselectedPatient;
  state: WizardState;
  onChange: (s: WizardState) => void;
  onToggleAusnahme: (iso: string) => void;
  feiertage: Feiertag[];
  mitarbeiterList: MitarbeiterRef[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Assignments-State: pro isoKey → Server-Vorschlag (oder null = Klärung)
  // Wird zurückgesetzt sobald sich pattern/zeitraum/modus ändert.
  const [assignments, setAssignments] = useState<Map<string, ServerAssignment> | null>(
    null,
  );
  const [computing, setComputing] = useState(false);
  // Manuelle Overrides pro isoKey (mitarbeiterId oder null = explizit „Klärung")
  const [overrides, setOverrides] = useState<Record<string, string | null>>({});
  // Drawer-State
  const [drawerIso, setDrawerIso] = useState<string | null>(null);

  const feiertageByIso = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of feiertage) m.set(f.date, f.name);
    return m;
  }, [feiertage]);

  const result = useMemo(() => {
    return generateClientPreview({
      pattern: {
        wochentage: state.wochentage,
        uhrzeit: state.uhrzeit,
        dauerMinuten: state.dauerMinuten,
        intervallWochen: state.intervallWochen,
      },
      beginnIso: state.beginnIso,
      endeIso: state.endeIso,
      ausnahmen: state.ausnahmen,
      feiertageSkippen: state.feiertageSkippen,
      feiertageByIso,
      bestehende: patient.bestehendeTermine.map((t) => ({
        id: t.id,
        start: new Date(t.start),
        ende: new Date(t.ende),
      })),
    });
  }, [state, feiertageByIso, patient.bestehendeTermine]);

  // Anlegbare Termine (nicht skipped, nicht Konflikt, nicht bereits vorhanden)
  const anlegbarTermine = useMemo(
    () =>
      result.termine.filter(
        (t) => !t.skipped && !t.conflictsWith && !t.matchesExisting,
      ),
    [result.termine],
  );

  // Reset assignments wenn sich Pattern, Zeitraum, Ausnahmen, Modus oder FixedMA ändert
  const resetKey = useMemo(
    () =>
      [
        state.wochentage.join(","),
        state.uhrzeit,
        state.dauerMinuten,
        state.intervallWochen,
        state.beginnIso,
        state.endeIso,
        [...state.ausnahmen].sort().join(","),
        state.feiertageSkippen,
        state.zuweisungsModus,
        state.fixedMitarbeiterId ?? "",
      ].join("|"),
    [state],
  );
  useEffect(() => {
    setAssignments(null);
    setOverrides({});
    setError(null);
  }, [resetKey]);

  async function computeVorschlag() {
    if (state.zuweisungsModus === "OFFEN") return;
    if (state.zuweisungsModus === "FIXED_MA" && !state.fixedMitarbeiterId) {
      setError("Bitte einen Mitarbeiter auswählen.");
      return;
    }
    if (anlegbarTermine.length === 0) return;

    setComputing(true);
    setError(null);
    try {
      const res = await fetch("/api/termine/bulk-vorschau", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient.id,
          pattern: {
            wochentage: state.wochentage,
            uhrzeit: state.uhrzeit,
            dauerMinuten: state.dauerMinuten,
            intervallWochen: state.intervallWochen,
          },
          zeitraum: { beginn: state.beginnIso, ende: state.endeIso },
          ausnahmen: [...state.ausnahmen],
          feiertageSkippen: state.feiertageSkippen,
          modus: state.zuweisungsModus,
          fixedMitarbeiterId: state.fixedMitarbeiterId,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as ServerBulkResult;
      const map = new Map<string, ServerAssignment>();
      for (const t of data.termine) map.set(t.isoKey, t);
      setAssignments(map);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Vorschlag konnte nicht berechnet werden.",
      );
    } finally {
      setComputing(false);
    }
  }

  function effektiverMaFor(isoKey: string): string | null | undefined {
    // Override hat Vorrang (auch wenn explizit null = „Klärung")
    if (isoKey in overrides) return overrides[isoKey];
    const a = assignments?.get(isoKey);
    if (a) return a.vorschlag?.mitarbeiterId ?? null;
    // Fallback: im Manuell-Modus mit gewähltem Mitarbeiter den fixen MA
    // direkt nutzen — auch ohne dass „Vorschlag berechnen" geklickt wurde.
    // Server validiert die Hard-Filter (Quali, Blockung, Konflikt) beim
    // Anlegen ohnehin neu; passt es nicht, landet der Termin in Klärung.
    if (
      state.zuweisungsModus === "FIXED_MA" &&
      state.fixedMitarbeiterId
    ) {
      return state.fixedMitarbeiterId;
    }
    return undefined;
  }

  // Stats für sticky-Header
  const dynStats = useMemo(() => {
    let zugewiesen = 0;
    let klärung = 0;
    if (state.zuweisungsModus !== "OFFEN" && assignments) {
      for (const t of anlegbarTermine) {
        const ma = effektiverMaFor(t.isoKey);
        if (ma === undefined) continue;
        if (ma === null) klärung++;
        else zugewiesen++;
      }
    }
    return { zugewiesen, klärung };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments, overrides, anlegbarTermine, state.zuweisungsModus]);

  function submit() {
    if (state.wochentage.length === 0) {
      setError("Mindestens einen Wochentag wählen");
      return;
    }
    if (anlegbarTermine.length === 0) {
      setError("Keine anlegbaren Termine — alles geskippt oder kollidiert");
      return;
    }
    setError(null);

    const zuweisungen =
      state.zuweisungsModus === "OFFEN"
        ? []
        : anlegbarTermine.map((t) => ({
            isoKey: t.isoKey,
            mitarbeiterId: effektiverMaFor(t.isoKey) ?? null,
          }));

    startTransition(async () => {
      const res = await createTerminBatch({
        patientId: patient.id,
        pattern: {
          wochentage: state.wochentage,
          uhrzeit: state.uhrzeit,
          dauerMinuten: state.dauerMinuten,
          intervallWochen: state.intervallWochen,
        },
        zeitraum: { beginn: state.beginnIso, ende: state.endeIso },
        ausnahmen: [...state.ausnahmen],
        feiertageSkippen: state.feiertageSkippen,
        zuweisungen,
        zuweisungsModus: state.zuweisungsModus,
      });
      if (!res.ok) {
        setError(res.error ?? "Unbekannter Fehler");
        return;
      }
      const params = new URLSearchParams();
      params.set("msg", "batch-ok");
      params.set("n", String(res.created ?? 0));
      if (res.zugewiesen != null) params.set("z", String(res.zugewiesen));
      if (res.klärung != null) params.set("k", String(res.klärung));
      if (res.serieId) params.set("serie", res.serieId);
      router.push(`/termine?${params.toString()}`);
    });
  }

  const submitLabel = useMemo(() => {
    if (state.zuweisungsModus === "OFFEN") {
      return `${anlegbarTermine.length} ${anlegbarTermine.length === 1 ? "Termin" : "Termine"} erstellen`;
    }
    // Manuell-Modus mit MA-Auswahl: Submit nutzt den gewählten MA direkt,
    // auch ohne dass „Vorschlag berechnen" geklickt wurde.
    if (
      !assignments &&
      state.zuweisungsModus === "FIXED_MA" &&
      state.fixedMitarbeiterId
    ) {
      return `${anlegbarTermine.length} Termine als Entwurf anlegen`;
    }
    if (!assignments) {
      return `${anlegbarTermine.length} ${anlegbarTermine.length === 1 ? "Termin" : "Termine"} erstellen — alle in Klärung`;
    }
    if (dynStats.klärung === 0) {
      return `${dynStats.zugewiesen} Termine als Entwurf anlegen`;
    }
    return `${dynStats.zugewiesen + dynStats.klärung} Termine — ${dynStats.klärung} in Klärung`;
  }, [
    state.zuweisungsModus,
    state.fixedMitarbeiterId,
    anlegbarTermine.length,
    assignments,
    dynStats.zugewiesen,
    dynStats.klärung,
  ]);

  // Drawer-Daten
  const drawerData: AssignmentDrawerData | null = useMemo(() => {
    if (!drawerIso) return null;
    const a = assignments?.get(drawerIso);
    if (!a) return null;
    const date = new Date(a.date);
    const dateLabel = date.toLocaleDateString("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
    });
    const timeLabel = date.toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      isoKey: a.isoKey,
      dateLabel: `${dateLabel} · ${timeLabel}`,
      vorschlag: a.vorschlag,
      alternativen: a.alternativen,
      ablehnungsGrund: a.ablehnungsGrund,
    };
  }, [drawerIso, assignments]);

  const showMaSpalte = state.zuweisungsModus !== "OFFEN";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Zuweisungs-Modus Switcher */}
      <ModusSwitcher
        modus={state.zuweisungsModus}
        fixedMitarbeiterId={state.fixedMitarbeiterId}
        mitarbeiterList={mitarbeiterList}
        onModusChange={(m) => onChange({ ...state, zuweisungsModus: m })}
        onFixedMaChange={(id) => onChange({ ...state, fixedMitarbeiterId: id })}
        onComputeClick={() => void computeVorschlag()}
        hasVorschlag={assignments !== null}
        computing={computing}
        anlegbarCount={anlegbarTermine.length}
        alreadyExistsCount={result.alreadyExists}
      />

      {/* Kennzahlen-Strip */}
      <div
        className="card"
        style={{
          padding: "14px 18px",
          display: "flex",
          gap: 16,
          alignItems: "center",
          flexWrap: "wrap",
          position: "sticky",
          top: 0,
          zIndex: 5,
        }}
      >
        <StatPill
          tone="info"
          big
          value={anlegbarTermine.length}
          label="neue Termine"
        />
        <StatPill
          tone="neutral"
          value={patient.bestehendeTermine.length}
          label="bestehend"
        />
        <StatPill
          tone={result.holidays > 0 ? "warn" : "neutral"}
          value={result.holidays}
          label={state.feiertageSkippen ? "Feiertage übersprungen" : "Feiertage → Klärung"}
        />
        {result.alreadyExists > 0 && (
          <StatPill
            tone="neutral"
            value={result.alreadyExists}
            label="bereits angelegt"
          />
        )}
        <StatPill
          tone={result.conflicts > 0 ? "danger" : "neutral"}
          value={result.conflicts}
          label="Konflikte"
        />
        <StatPill tone="neutral" value={result.skipped} label="manuell geskippt" />
        {showMaSpalte && assignments && (
          <>
            <div style={{ width: 1, height: 24, background: "var(--border)" }} />
            <StatPill tone="success" value={dynStats.zugewiesen} label="zugewiesen" />
            <StatPill
              tone={dynStats.klärung > 0 ? "warn" : "neutral"}
              value={dynStats.klärung}
              label="in Klärung"
            />
          </>
        )}
        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="btn-primary"
          disabled={pending || anlegbarTermine.length === 0}
          onClick={submit}
        >
          {pending ? "Lege Termine an …" : submitLabel}
        </button>
      </div>

      {error && <div className="danger-card">{error}</div>}

      {/* Kalender */}
      <CalendarView
        termine={result.termine}
        bestehende={patient.bestehendeTermine.map((t) => ({
          id: t.id,
          start: new Date(t.start),
          ende: new Date(t.ende),
        }))}
        beginnIso={state.beginnIso}
        endeIso={state.endeIso}
        feiertageByIso={feiertageByIso}
        onToggle={(iso) => onToggleAusnahme(iso)}
      />

      {/* Liste */}
      <TerminListe
        termine={result.termine}
        feiertageByIso={feiertageByIso}
        showMaSpalte={showMaSpalte}
        assignments={assignments}
        overrides={overrides}
        onToggleSkip={onToggleAusnahme}
        onOpenDrawer={(iso) => setDrawerIso(iso)}
        mitarbeiterList={mitarbeiterList}
      />

      <AssignmentDrawer
        open={drawerIso !== null}
        onClose={() => setDrawerIso(null)}
        data={drawerData}
        currentOverride={
          drawerIso ? (effektiverMaFor(drawerIso) ?? null) : null
        }
        mitarbeiterList={mitarbeiterList}
        onAssign={(maId) => {
          if (drawerIso) {
            setOverrides((prev) => ({ ...prev, [drawerIso]: maId }));
          }
        }}
        onClear={() => {
          if (drawerIso) {
            setOverrides((prev) => ({ ...prev, [drawerIso]: null }));
          }
        }}
      />
    </div>
  );
}

/* ─── Modus-Switcher ───────────────────────────────────────────────────────── */

function ModusSwitcher({
  modus,
  fixedMitarbeiterId,
  mitarbeiterList,
  onModusChange,
  onFixedMaChange,
  onComputeClick,
  hasVorschlag,
  computing,
  anlegbarCount,
  alreadyExistsCount,
}: {
  modus: ZuweisungsModus;
  fixedMitarbeiterId: string | null;
  mitarbeiterList: MitarbeiterRef[];
  onModusChange: (m: ZuweisungsModus) => void;
  onFixedMaChange: (id: string | null) => void;
  onComputeClick: () => void;
  hasVorschlag: boolean;
  computing: boolean;
  anlegbarCount: number;
  alreadyExistsCount: number;
}) {
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="section-label" style={{ marginBottom: 8 }}>
        Wie zuweisen?
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <ModusButton
          active={modus === "SMART"}
          onClick={() => onModusChange("SMART")}
          icon={
            <svg
              width="14"
              height="14"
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
          }
          title="Automatisch"
          sub="System schlägt pro Termin den passenden Mitarbeiter vor"
        />
        <ModusButton
          active={modus === "FIXED_MA"}
          onClick={() => onModusChange("FIXED_MA")}
          icon={
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          }
          title="Manuell"
          sub="Ein gewählter Mitarbeiter für alle Termine"
        />
        <ModusButton
          active={modus === "OFFEN"}
          onClick={() => onModusChange("OFFEN")}
          icon={
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
            </svg>
          }
          title="Alle offen lassen"
          sub="Termine bleiben OFFEN — Zuweisung später"
        />
      </div>

      {modus === "FIXED_MA" && (
        <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}>
          <select
            className="select"
            value={fixedMitarbeiterId ?? ""}
            onChange={(e) => onFixedMaChange(e.target.value || null)}
            style={{ maxWidth: 320 }}
          >
            <option value="">— Mitarbeiter wählen —</option>
            {mitarbeiterList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.anstellungsCode}
              </option>
            ))}
          </select>
        </div>
      )}

      {modus !== "OFFEN" && (
        <div
          style={{
            marginTop: 10,
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className={hasVorschlag ? "btn-secondary btn-sm" : "btn-primary btn-sm"}
            onClick={onComputeClick}
            disabled={
              computing ||
              anlegbarCount === 0 ||
              (modus === "FIXED_MA" && !fixedMitarbeiterId)
            }
            title={
              anlegbarCount === 0
                ? "Keine neuen Termine zum Zuweisen — alles bereits vorhanden oder im Konflikt"
                : undefined
            }
          >
            {computing
              ? "Berechne …"
              : hasVorschlag
                ? "Erneut berechnen"
                : "Vorschlag berechnen"}
          </button>
          {!hasVorschlag && !computing && anlegbarCount === 0 && (
            <span style={{ fontSize: 12, color: "var(--warn)" }}>
              {alreadyExistsCount > 0
                ? `Keine neuen Termine — ${alreadyExistsCount} bereits vorhanden. Zeitraum anpassen, um neue zu erzeugen.`
                : "Keine neuen Termine im Zeitraum (alles geskippt / im Konflikt)."}
            </span>
          )}
          {!hasVorschlag && !computing && anlegbarCount > 0 && (
            <span style={{ fontSize: 12, color: "var(--fg-muted)" }}>
              Mitarbeiter-Spalte erscheint nach Berechnung.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function ModusButton({
  active,
  onClick,
  icon,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        flex: "1 1 200px",
        textAlign: "left",
        padding: "10px 12px",
        border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
        background: active ? "var(--accent-soft)" : "var(--surface)",
        borderRadius: "var(--radius-sm)",
        cursor: "pointer",
        display: "flex",
        gap: 10,
        alignItems: "center",
        fontFamily: "inherit",
        color: "var(--fg)",
        transition: "all .12s",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: active ? "var(--accent)" : "var(--surface-2)",
          color: active ? "white" : "var(--fg-muted)",
          flexShrink: 0,
        }}
      >
        {icon}
      </span>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{title}</span>
        <span style={{ fontSize: 11, color: "var(--fg-muted)" }}>{sub}</span>
      </span>
    </button>
  );
}

/* ─── Kalender ─────────────────────────────────────────────────────────────── */

function CalendarView({
  termine,
  bestehende,
  beginnIso,
  endeIso,
  feiertageByIso,
  onToggle,
}: {
  termine: ClientPreviewTermin[];
  bestehende: { id: string; start: Date; ende: Date }[];
  beginnIso: string;
  endeIso: string;
  feiertageByIso: Map<string, string>;
  onToggle: (iso: string) => void;
}) {
  const months = useMemo(() => {
    const b = new Date(`${beginnIso}T00:00:00`);
    const e = new Date(`${endeIso}T00:00:00`);
    const arr: { year: number; month: number }[] = [];
    const cursor = new Date(b.getFullYear(), b.getMonth(), 1);
    while (cursor <= e) {
      arr.push({ year: cursor.getFullYear(), month: cursor.getMonth() });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return arr;
  }, [beginnIso, endeIso]);

  const terminByIso = useMemo(() => {
    const m = new Map<string, ClientPreviewTermin>();
    for (const t of termine) m.set(t.isoKey, t);
    return m;
  }, [termine]);

  const bestehendeByIso = useMemo(() => {
    const m = new Map<string, typeof bestehende>();
    for (const t of bestehende) {
      const k = toIso(t.start);
      const arr = m.get(k) ?? [];
      arr.push(t);
      m.set(k, arr);
    }
    return m;
  }, [bestehende]);

  return (
    <div
      className="card"
      style={{
        padding: 18,
        maxHeight: 520,
        overflowY: "auto",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        {months.map((m) => (
          <MonthGrid
            key={`${m.year}-${m.month}`}
            year={m.year}
            month={m.month}
            terminByIso={terminByIso}
            bestehendeByIso={bestehendeByIso}
            feiertageByIso={feiertageByIso}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}

function MonthGrid({
  year,
  month,
  terminByIso,
  bestehendeByIso,
  feiertageByIso,
  onToggle,
}: {
  year: number;
  month: number;
  terminByIso: Map<string, ClientPreviewTermin>;
  bestehendeByIso: Map<string, unknown[]>;
  feiertageByIso: Map<string, string>;
  onToggle: (iso: string) => void;
}) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDow = ((firstDay.getDay() + 6) % 7) + 1;
  const daysInMonth = lastDay.getDate();
  const cells: ({ day: number; iso: string } | null)[] = [];
  for (let i = 1; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: `${year}-${pad(month + 1)}-${pad(d)}`,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const monthLabel = firstDay.toLocaleDateString("de-DE", {
    month: "long",
    year: "numeric",
  });

  return (
    <div>
      <div
        className="font-display"
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: "var(--fg)",
          marginBottom: 8,
          letterSpacing: "-.01em",
        }}
      >
        {monthLabel}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: 4,
        }}
      >
        {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
          <div
            key={d}
            style={{
              fontSize: 10,
              letterSpacing: ".08em",
              textTransform: "uppercase",
              color: "var(--fg-subtle)",
              textAlign: "center",
              padding: "4px 0",
            }}
          >
            {d}
          </div>
        ))}
        {cells.map((c, i) => {
          if (!c) return <div key={i} />;
          const termin = terminByIso.get(c.iso);
          const hasExisting = bestehendeByIso.has(c.iso);
          const holiday = feiertageByIso.get(c.iso);
          return (
            <DayCell
              key={i}
              day={c.day}
              iso={c.iso}
              termin={termin}
              hasExisting={hasExisting}
              holidayName={holiday}
              onToggle={onToggle}
            />
          );
        })}
      </div>
    </div>
  );
}

function DayCell({
  day,
  iso,
  termin,
  hasExisting,
  holidayName,
  onToggle,
}: {
  day: number;
  iso: string;
  termin: ClientPreviewTermin | undefined;
  hasExisting: boolean;
  holidayName: string | undefined;
  onToggle: (iso: string) => void;
}) {
  const isHolidaySkipped = termin === undefined && holidayName !== undefined;
  const clickable = termin !== undefined;

  const baseStyle: React.CSSProperties = {
    minHeight: 56,
    padding: "5px 6px",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-sm)",
    background: "var(--surface)",
    display: "flex",
    flexDirection: "column",
    gap: 3,
    cursor: clickable ? "pointer" : "default",
    transition: "all .12s",
    fontFamily: "inherit",
    textAlign: "left",
    color: "var(--fg)",
    position: "relative",
  };

  let style = baseStyle;

  if (termin) {
    if (termin.matchesExisting) {
      // Bereits angelegt — neutral, nicht alarmierend
      style = {
        ...baseStyle,
        background: "var(--surface-2)",
        opacity: 0.55,
      };
    } else if (termin.conflictsWith) {
      style = {
        ...baseStyle,
        background: "color-mix(in srgb, var(--danger) 8%, var(--surface))",
        border: "1px solid color-mix(in srgb, var(--danger) 35%, transparent)",
      };
    } else if (termin.skipped) {
      style = { ...baseStyle, background: "var(--surface-2)", opacity: 0.55 };
    } else if (termin.isHoliday) {
      style = {
        ...baseStyle,
        background: "color-mix(in srgb, var(--warn) 10%, var(--surface))",
        border: "1px solid color-mix(in srgb, var(--warn) 35%, transparent)",
      };
    } else {
      style = {
        ...baseStyle,
        background: "color-mix(in srgb, var(--accent) 10%, var(--surface))",
        border: "1px solid color-mix(in srgb, var(--accent) 35%, transparent)",
      };
    }
  } else if (isHolidaySkipped) {
    style = { ...baseStyle, background: "var(--surface-2)", opacity: 0.6 };
  }

  const Element = clickable ? "button" : "div";

  return (
    <Element
      type={clickable ? "button" : undefined}
      onClick={clickable ? () => onToggle(iso) : undefined}
      title={
        holidayName
          ? `Feiertag: ${holidayName}`
          : termin?.matchesExisting
            ? "Termin existiert bereits — wird übersprungen"
            : termin?.conflictsWith
              ? "Konflikt mit bestehendem Termin"
              : termin?.skipped
                ? "Klicken um zu reaktivieren"
                : termin
                  ? "Klicken um zu skippen"
                  : undefined
      }
      style={style}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 500,
          color: termin?.skipped ? "var(--fg-subtle)" : "var(--fg-muted)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span>{day}</span>
        {hasExisting && (
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              background: "var(--fg-subtle)",
            }}
            title="Bestehender Termin"
          />
        )}
      </div>
      {termin && !termin.skipped && (
        <div
          className="font-mono"
          style={{
            fontSize: 10,
            color: termin.matchesExisting
              ? "var(--fg-subtle)"
              : termin.conflictsWith
                ? "var(--danger)"
                : termin.isHoliday
                  ? "var(--warn)"
                  : "var(--accent)",
            fontWeight: 500,
          }}
        >
          {termin.timeLabel}
          {termin.matchesExisting && (
            <span style={{ marginLeft: 4, opacity: 0.7 }}>·da</span>
          )}
        </div>
      )}
      {termin?.skipped && (
        <div style={{ fontSize: 10, color: "var(--fg-subtle)" }}>geskippt</div>
      )}
      {isHolidaySkipped && (
        <div style={{ fontSize: 9, color: "var(--fg-subtle)", lineHeight: 1.2 }}>
          Feiertag
        </div>
      )}
    </Element>
  );
}

/* ─── Termin-Liste mit MA-Spalte ──────────────────────────────────────────── */

function TerminListe({
  termine,
  feiertageByIso,
  showMaSpalte,
  assignments,
  overrides,
  onToggleSkip,
  onOpenDrawer,
  mitarbeiterList,
}: {
  termine: ClientPreviewTermin[];
  feiertageByIso: Map<string, string>;
  showMaSpalte: boolean;
  assignments: Map<string, ServerAssignment> | null;
  overrides: Record<string, string | null>;
  onToggleSkip: (iso: string) => void;
  onOpenDrawer: (iso: string) => void;
  mitarbeiterList: MitarbeiterRef[];
}) {
  const [collapsed, setCollapsed] = useState(true);

  const maById = useMemo(() => {
    const m = new Map<string, MitarbeiterRef>();
    for (const x of mitarbeiterList) m.set(x.id, x);
    return m;
  }, [mitarbeiterList]);

  if (termine.length === 0) {
    return (
      <div
        className="card"
        style={{
          padding: 20,
          textAlign: "center",
          color: "var(--fg-subtle)",
        }}
      >
        Keine Termine im aktuellen Zeitraum. Wähle mindestens einen Wochentag.
      </div>
    );
  }
  const shown = collapsed ? termine.slice(0, 8) : termine;
  const cols = showMaSpalte
    ? "120px 80px minmax(0, 1fr) auto auto"
    : "120px 80px 80px 1fr auto";

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div
        style={{
          padding: "12px 18px",
          borderBottom: "1px solid var(--border)",
          background: "var(--surface-2)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div className="section-label">{termine.length} vorgeschlagene Termine</div>
        {termine.length > 8 && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? "Alle anzeigen" : "Einklappen"}
          </button>
        )}
      </div>
      <div>
        {shown.map((t) => (
          <ListRow
            key={t.isoKey + t.timeLabel}
            t={t}
            cols={cols}
            holidayName={feiertageByIso.get(t.isoKey)}
            showMaSpalte={showMaSpalte}
            assignment={assignments?.get(t.isoKey) ?? null}
            overrideMaId={t.isoKey in overrides ? overrides[t.isoKey] : undefined}
            maById={maById}
            onToggleSkip={onToggleSkip}
            onOpenDrawer={onOpenDrawer}
          />
        ))}
      </div>
    </div>
  );
}

function ListRow({
  t,
  cols,
  holidayName,
  showMaSpalte,
  assignment,
  overrideMaId,
  maById,
  onToggleSkip,
  onOpenDrawer,
}: {
  t: ClientPreviewTermin;
  cols: string;
  holidayName: string | undefined;
  showMaSpalte: boolean;
  assignment: ServerAssignment | null;
  overrideMaId: string | null | undefined;
  maById: Map<string, MitarbeiterRef>;
  onToggleSkip: (iso: string) => void;
  onOpenDrawer: (iso: string) => void;
}) {
  const day = new Date(t.date);
  const dayLabel = day.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
  let statusBadge: React.ReactNode;
  if (t.matchesExisting) {
    statusBadge = (
      <span className="pill pill-neutral">
        <span className="pill-dot" />
        bereits da
      </span>
    );
  } else if (t.conflictsWith) {
    statusBadge = (
      <span className="pill pill-danger">
        <span className="pill-dot" />
        Konflikt
      </span>
    );
  } else if (t.skipped) {
    statusBadge = (
      <span className="pill pill-neutral">
        <span className="pill-dot" />
        geskippt
      </span>
    );
  } else if (t.isHoliday) {
    statusBadge = (
      <span className="pill pill-warn">
        <span className="pill-dot" />
        Feiertag {holidayName ? `· ${holidayName}` : ""}
      </span>
    );
  } else {
    statusBadge = (
      <span className="pill pill-success">
        <span className="pill-dot" />
        neu
      </span>
    );
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: cols,
        gap: 12,
        alignItems: "center",
        padding: "10px 18px",
        borderBottom: "1px solid var(--border)",
        fontSize: 13,
      }}
    >
      <span style={{ color: "var(--fg-muted)" }}>{dayLabel}</span>
      <span className="font-mono" style={{ color: "var(--fg)" }}>
        {t.timeLabel}
      </span>
      {showMaSpalte ? (
        <MaCell
          isoKey={t.isoKey}
          assignment={assignment}
          overrideMaId={overrideMaId}
          maById={maById}
          disabled={
            t.skipped || t.conflictsWith != null || t.matchesExisting != null
          }
          onOpenDrawer={onOpenDrawer}
        />
      ) : (
        <span style={{ color: "var(--fg-subtle)", fontSize: 12 }}>
          {t.dauerMinuten} Min
        </span>
      )}
      {statusBadge}
      <button
        type="button"
        className="btn-ghost btn-sm"
        onClick={() => onToggleSkip(t.isoKey)}
        title={t.skipped ? "Reaktivieren" : "Skippen"}
      >
        {t.skipped ? "Zurück" : "Skip"}
      </button>
    </div>
  );
}

function MaCell({
  isoKey,
  assignment,
  overrideMaId,
  maById,
  disabled,
  onOpenDrawer,
}: {
  isoKey: string;
  assignment: ServerAssignment | null;
  overrideMaId: string | null | undefined;
  maById: Map<string, MitarbeiterRef>;
  disabled: boolean;
  onOpenDrawer: (iso: string) => void;
}) {
  if (disabled) {
    return <span style={{ color: "var(--fg-subtle)", fontSize: 12 }}>—</span>;
  }
  if (!assignment) {
    return (
      <span style={{ color: "var(--fg-subtle)", fontSize: 12 }}>
        Vorschlag noch nicht berechnet
      </span>
    );
  }
  // Welcher MA gilt für diese Zeile?
  const effektiverMaId =
    overrideMaId !== undefined ? overrideMaId : assignment.vorschlag?.mitarbeiterId ?? null;
  const isOverridden = overrideMaId !== undefined;

  if (!effektiverMaId) {
    return (
      <button
        type="button"
        onClick={() => onOpenDrawer(isoKey)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "4px 8px",
          background: "var(--warn-soft)",
          color: "var(--warn-soft-fg)",
          border: "1px solid color-mix(in srgb, var(--warn) 30%, transparent)",
          borderRadius: 999,
          fontSize: 11,
          fontFamily: "inherit",
          cursor: "pointer",
        }}
        title="Klären — keinen passenden MA gefunden"
      >
        <span className="pill-dot" style={{ background: "currentColor" }} />
        Klärung
      </button>
    );
  }
  const ma = maById.get(effektiverMaId);
  const name = ma?.name ?? "?";
  const initialsTxt = initials(name);
  const score = assignment.vorschlag;
  const showScore =
    score && score.mitarbeiterId === effektiverMaId ? score.gesamt : null;
  const ampelClass = score
    ? score.ampel === "GRUEN"
      ? "ampel-gruen"
      : score.ampel === "GELB"
        ? "ampel-gelb"
        : "ampel-rot"
    : "";

  return (
    <button
      type="button"
      onClick={() => onOpenDrawer(isoKey)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "4px 8px 4px 4px",
        background: isOverridden ? "var(--accent-soft)" : "var(--surface-2)",
        border: `1px solid ${isOverridden ? "var(--accent)" : "var(--border)"}`,
        borderRadius: 999,
        cursor: "pointer",
        fontFamily: "inherit",
        color: "var(--fg)",
        minWidth: 0,
      }}
    >
      <span
        className="avatar"
        style={{
          width: 22,
          height: 22,
          fontSize: 9,
          background: "var(--accent-gradient)",
          boxShadow: "none",
        }}
      >
        {initialsTxt}
      </span>
      <span
        style={{
          fontSize: 12,
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          maxWidth: 130,
        }}
      >
        {name}
      </span>
      {showScore != null && (
        <span
          className={`pill ${ampelClass} font-mono`}
          style={{ fontSize: 10, padding: "1px 6px" }}
        >
          {Math.round(showScore * 100)}
        </span>
      )}
      {isOverridden && (
        <span
          className="pill pill-info"
          style={{ fontSize: 9, padding: "1px 4px" }}
        >
          manuell
        </span>
      )}
    </button>
  );
}

/* ─── Helpers ─────────────────────────────────────────────────────────────── */

function StatPill({
  tone,
  value,
  label,
  big,
}: {
  tone: "info" | "success" | "warn" | "danger" | "neutral";
  value: number;
  label: string;
  big?: boolean;
}) {
  const colorMap = {
    info: "var(--accent)",
    success: "var(--success)",
    warn: "var(--warn)",
    danger: "var(--danger)",
    neutral: "var(--fg-muted)",
  };
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
      <span
        className="font-mono"
        style={{
          fontSize: big ? 22 : 16,
          fontWeight: 600,
          color: colorMap[tone],
          lineHeight: 1,
        }}
      >
        {value}
      </span>
      <span style={{ fontSize: 11.5, color: "var(--fg-muted)" }}>{label}</span>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return ((parts[0]![0] ?? "") + (parts[parts.length - 1]![0] ?? "")).toUpperCase();
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function pad(n: number): string {
  return n.toString().padStart(2, "0");
}
