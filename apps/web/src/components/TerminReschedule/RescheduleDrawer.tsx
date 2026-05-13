"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { SlotCard, type RescheduleSlotData } from "./SlotCard";
import { MaPreview } from "@/components/TerminQuickModal/MaPreview";

export type RescheduleTerminInfo = {
  id: string;
  start: string; // ISO
  ende: string;
  dauerMinuten: number;
  patientName: string;
  patientOrt?: string;
  mitarbeiterId: string | null;
  mitarbeiterName?: string | null;
  status: string;
};

export type ManualMaOption = {
  id: string;
  name: string;
  anstellungsCode?: string;
};

type CurrentMaBlockung = {
  vonDatum: string;
  bisDatum: string;
  grund: string;
  notiz: string | null;
};

export function RescheduleDrawer({
  open,
  termin,
  mitarbeiterList,
  onClose,
  onDone,
}: {
  open: boolean;
  termin: RescheduleTerminInfo | null;
  mitarbeiterList: ManualMaOption[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [slots, setSlots] = useState<RescheduleSlotData[] | null>(null);
  const [currentMaBlockungen, setCurrentMaBlockungen] = useState<CurrentMaBlockung[]>([]);
  const [currentMaName, setCurrentMaName] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [showManual, setShowManual] = useState(false);

  // Manual-Form-State
  const [manualDate, setManualDate] = useState<string>("");
  const [manualTime, setManualTime] = useState<string>("");
  const [manualDauer, setManualDauer] = useState<number>(45);
  const [manualMaId, setManualMaId] = useState<string>("");

  // Wenn alle vier Felder gesetzt sind: Start/Ende für die MA-Vorschau berechnen
  const manualWindow = useMemo(() => {
    if (!manualMaId || !manualDate || !manualTime || !manualDauer) return null;
    // Lokale Zeit-Interpretation (analog zu Wizard / Karte)
    const start = new Date(`${manualDate}T${manualTime}:00`);
    if (Number.isNaN(start.getTime())) return null;
    const ende = new Date(start.getTime() + manualDauer * 60_000);
    return { start: start.toISOString(), ende: ende.toISOString() };
  }, [manualMaId, manualDate, manualTime, manualDauer]);

  // Init nur wenn Drawer NEU geöffnet wird oder eine andere Termin-ID kommt.
  // ACHTUNG: `termin` ist ein Object-Literal vom Parent — wenn wir das als
  // dep nehmen, feuert dieser Effect bei JEDEM Parent-Re-Render und resetet
  // die User-Eingaben (z.B. Manuell-Toggle wieder zu, Datum zurück auf Original).
  // Daher: nur die ID + open als deps.
  const terminId = termin?.id ?? null;
  const terminStart = termin?.start ?? null;
  const terminDauer = termin?.dauerMinuten ?? null;
  const terminMaId = termin?.mitarbeiterId ?? null;

  useEffect(() => {
    if (!open || !terminId || !terminStart || terminDauer == null) return;
    setSlots(null);
    setError(null);
    // ACHTUNG: setShowManual NICHT auf false zurücksetzen hier — der initial-Wert
    // von useState(false) macht das beim ersten Mount; spätere Effect-Runs sollen
    // den User-Toggle nicht überschreiben (häufige Bug-Quelle bei HMR).
    // Manual-Defaults vom aktuellen Termin
    const d = new Date(terminStart);
    setManualDate(toIsoDate(d));
    setManualTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
    setManualDauer(terminDauer);
    setManualMaId(terminMaId ?? "");

    setLoadingSlots(true);
    setCurrentMaBlockungen([]);
    setCurrentMaName(null);
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/termine/${terminId}/verschiebe-vorschlaege`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topN: 5 }),
        });
        if (cancelled) return;
        if (!res.ok) {
          const j = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(j?.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          slots: RescheduleSlotData[];
          currentMaBlockungen?: CurrentMaBlockung[];
          currentMaName?: string | null;
        };
        if (cancelled) return;
        setSlots(data.slots);
        setCurrentMaBlockungen(data.currentMaBlockungen ?? []);
        setCurrentMaName(data.currentMaName ?? null);
      } catch (e) {
        if (cancelled) return;
        setError(
          e instanceof Error ? e.message : "Vorschläge konnten nicht geladen werden.",
        );
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Wichtig: NUR auf open + terminId reagieren. terminStart/Dauer/MaId
    // sind nur Default-Werte beim Öffnen — Änderungen am User-Input dürfen
    // den Effect nicht erneut triggern.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, terminId]);

  if (!open || !termin) return null;

  const blocked =
    termin.status === "DURCHGEFUEHRT" ||
    termin.status === "STORNIERT" ||
    termin.status === "AUSFALL";

  async function applySlot(slot: RescheduleSlotData) {
    if (!termin) return;
    setError(null);
    startTransition(async () => {
      const res = await fetch(`/api/termine/${termin.id}/verschieben`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStart: slot.start,
          newDauerMinuten: termin.dauerMinuten,
          newMitarbeiterId: slot.mitarbeiterId,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as {
          reason?: string;
          error?: string;
        } | null;
        setError(humanReason(j?.reason ?? j?.error ?? "unknown"));
        return;
      }
      onDone();
    });
  }

  async function applyManual() {
    if (!termin) return;
    setError(null);
    if (!manualDate || !manualTime) {
      setError("Datum und Uhrzeit erforderlich.");
      return;
    }
    const isoStart = `${manualDate}T${manualTime}:00`;
    const startDate = new Date(isoStart);
    if (Number.isNaN(startDate.getTime())) {
      setError("Datum/Uhrzeit ungültig.");
      return;
    }
    startTransition(async () => {
      const res = await fetch(`/api/termine/${termin.id}/verschieben`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newStart: startDate.toISOString(),
          newDauerMinuten: manualDauer,
          newMitarbeiterId: manualMaId || null,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as {
          reason?: string;
          error?: string;
        } | null;
        setError(humanReason(j?.reason ?? j?.error ?? "unknown"));
        return;
      }
      onDone();
    });
  }

  const currentStart = new Date(termin.start);

  return (
    <>
      {/* Backdrop — Klick schließt den Drawer, aber Propagation stoppen,
          damit das darunterliegende Quick-Modal (falls vorhanden) nicht
          mitgeschlossen wird. */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(8, 21, 26, 0.5)",
          zIndex: 9100,
        }}
      />
      {/* Drawer-Aside — Clicks im Inhalt dürfen nicht durch React-DOM-Tree
          zum Quick-Modal-Backdrop bubblen (sonst schließt der Modal-Container
          beim ersten Klick auf z.B. „Manuell wählen"). */}
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: 480,
          maxWidth: "100vw",
          background: "var(--surface)",
          borderLeft: "1px solid var(--border)",
          boxShadow: "var(--shadow-lg)",
          zIndex: 9101,
          display: "flex",
          flexDirection: "column",
          animation: "abp-reschedule-slide .2s ease",
        }}
      >
        <style>{`
          @keyframes abp-reschedule-slide {
            from { transform: translateX(100%); }
            to { transform: translateX(0); }
          }
        `}</style>

        {/* Header */}
        <header
          style={{
            padding: "18px 22px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div className="section-label">Termin verschieben</div>
            <h3
              className="font-display"
              style={{
                fontSize: 17,
                fontWeight: 600,
                color: "var(--fg)",
                margin: "6px 0 0",
                letterSpacing: "-.02em",
              }}
            >
              {termin.patientName}
            </h3>
            <div
              style={{ fontSize: 12, color: "var(--fg-muted)", marginTop: 2 }}
            >
              <span className="font-mono">
                {currentStart.toLocaleDateString("de-DE", {
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}{" "}
                ·{" "}
                {currentStart.toLocaleTimeString("de-DE", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              {termin.mitarbeiterName && (
                <span> · MA {termin.mitarbeiterName}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Schließen"
            onClick={onClose}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>
          {blocked && (
            <div className="danger-card" style={{ fontSize: 13 }}>
              Termine im Status <strong>{termin.status}</strong> können nicht
              verschoben werden.
            </div>
          )}

          {!blocked && (
            <>
              {error && (
                <div
                  className="danger-card"
                  style={{ marginBottom: 12, fontSize: 13 }}
                >
                  {error}
                </div>
              )}

              {/* MA-Krank-Banner — wenn der aktuelle MA in der Suchspanne Blockungen hat */}
              {currentMaBlockungen.length > 0 && (
                <div
                  className="warn-card"
                  style={{
                    marginBottom: 14,
                    fontSize: 13,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    ⚠ {currentMaName ?? "Aktueller MA"} hat im Suchzeitraum
                    Blockungen
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: "none",
                      fontSize: 12,
                      lineHeight: 1.5,
                    }}
                  >
                    {currentMaBlockungen.map((b, i) => (
                      <li key={i} className="font-mono">
                        {formatDateRange(b.vonDatum, b.bisDatum)} ·{" "}
                        <span style={{ fontFamily: "inherit" }}>
                          {humanGrund(b.grund)}
                          {b.notiz ? ` — ${b.notiz}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>
                    An diesen Tagen werden automatisch andere Mitarbeiter
                    vorgeschlagen.
                  </div>
                </div>
              )}

              {/* Block A: Smart-Vorschläge */}
              <div className="section-label" style={{ marginBottom: 8 }}>
                Smart-Vorschläge
              </div>
              {loadingSlots && (
                <div
                  style={{
                    padding: 14,
                    color: "var(--fg-subtle)",
                    fontSize: 13,
                    textAlign: "center",
                    background: "var(--surface-2)",
                    borderRadius: "var(--radius-sm)",
                  }}
                >
                  Vorschläge werden berechnet …
                </div>
              )}
              {!loadingSlots && slots && slots.length === 0 && (
                <div
                  className="warn-card"
                  style={{ fontSize: 13 }}
                >
                  Keine geeigneten alternativen Slots gefunden. Bitte manuell
                  unten eingeben.
                </div>
              )}
              {slots && slots.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  {slots.map((s, i) => (
                    <SlotCard
                      key={`${s.start}-${s.mitarbeiterId}-${i}`}
                      slot={s}
                      onPick={() => void applySlot(s)}
                    />
                  ))}
                </div>
              )}

              {/* Block B: Manuell */}
              <div style={{ marginTop: 18 }}>
                <button
                  type="button"
                  onClick={() => setShowManual((prev) => !prev)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: showManual ? "var(--surface-2)" : "transparent",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)",
                    color: "var(--fg)",
                    fontFamily: "inherit",
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <span>Manuell wählen</span>
                  <span style={{ fontSize: 11, color: "var(--fg-muted)" }}>
                    {showManual ? "▲" : "▼"}
                  </span>
                </button>

                {showManual && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 14,
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--surface)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 100px",
                        gap: 8,
                      }}
                    >
                      <div>
                        <label
                          className="label"
                          htmlFor="manual-date"
                        >
                          Datum
                        </label>
                        <input
                          id="manual-date"
                          type="date"
                          className="input font-mono"
                          value={manualDate}
                          onChange={(e) => setManualDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <label
                          className="label"
                          htmlFor="manual-time"
                        >
                          Uhrzeit
                        </label>
                        <input
                          id="manual-time"
                          type="time"
                          className="input font-mono"
                          value={manualTime}
                          onChange={(e) => setManualTime(e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="manual-dauer">
                        Dauer (Min)
                      </label>
                      <input
                        id="manual-dauer"
                        type="number"
                        min={5}
                        max={480}
                        step={5}
                        className="input font-mono"
                        value={manualDauer}
                        onChange={(e) => setManualDauer(Number(e.target.value) || 45)}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="manual-ma">
                        Mitarbeiter
                      </label>
                      <select
                        id="manual-ma"
                        className="select"
                        value={manualMaId}
                        onChange={(e) => setManualMaId(e.target.value)}
                      >
                        <option value="">— ohne MA (Klärung) —</option>
                        {mitarbeiterList.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                            {m.anstellungsCode ? ` · ${m.anstellungsCode}` : ""}
                          </option>
                        ))}
                      </select>
                      <p
                        style={{
                          fontSize: 11,
                          color: "var(--fg-subtle)",
                          marginTop: 4,
                        }}
                      >
                        Der Server prüft Qualifikation, Blockung und Konflikt
                        beim Speichern noch einmal. Bei Verstoß landet der
                        Termin in der Wiedervorlage.
                      </p>
                    </div>

                    {/* Tagesplan-Vorschau für die manuelle Auswahl —
                        Auslastung, Konflikt-Check, Anfahrtszeit, alle
                        anderen Termine des MA an dem Tag */}
                    {manualMaId && manualWindow && termin && (
                      <MaPreview
                        maId={manualMaId}
                        terminStart={manualWindow.start}
                        terminEnde={manualWindow.ende}
                        terminId={termin.id}
                        currentMaId={termin.mitarbeiterId}
                      />
                    )}

                    <button
                      type="button"
                      className="btn-primary"
                      disabled={pending}
                      onClick={() => void applyManual()}
                    >
                      {pending ? "Speichere …" : "Manuell verschieben"}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <footer
          style={{
            padding: "14px 22px",
            borderTop: "1px solid var(--border)",
            background: "var(--surface-2)",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={pending}
          >
            Schließen
          </button>
        </footer>
      </aside>
    </>
  );
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}
function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateRange(vonIso: string, bisIso: string): string {
  const von = new Date(`${vonIso}T00:00:00`);
  const bis = new Date(`${bisIso}T00:00:00`);
  const fmt = (d: Date) =>
    d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" });
  if (vonIso === bisIso) return fmt(von);
  return `${fmt(von)} – ${fmt(bis)}`;
}

function humanGrund(grund: string): string {
  switch (grund) {
    case "URLAUB":
      return "Urlaub";
    case "KRANKHEIT":
      return "Krankheit";
    case "FORTBILDUNG":
      return "Fortbildung";
    case "ANDERES":
      return "Andere Blockung";
    default:
      return grund;
  }
}

function humanReason(reason: string): string {
  switch (reason) {
    case "TERMIN_NICHT_GEFUNDEN":
      return "Termin existiert nicht mehr.";
    case "TERMIN_ABGESCHLOSSEN":
      return "Termin ist bereits durchgeführt, ausgefallen oder storniert.";
    case "PATIENT_INAKTIV":
      return "Patient ist nicht aktiv.";
    case "DATUM_VERGANGENHEIT":
      return "Termin kann nicht in die Vergangenheit verschoben werden.";
    case "MA_NICHT_GEFUNDEN":
      return "Mitarbeiter existiert nicht.";
    case "MA_NICHT_AKTIV":
      return "Mitarbeiter ist nicht aktiv.";
    case "MA_BLOCKIERT":
      return "Mitarbeiter ist an diesem Datum blockiert (Urlaub/Krankheit).";
    case "QUALI_FEHLT":
      return "Mitarbeiter erfüllt nicht alle benötigten Qualifikationen.";
    case "TERMIN_KONFLIKT":
      return "Mitarbeiter hat um diese Uhrzeit bereits einen anderen Termin.";
    default:
      return `Fehler: ${reason}`;
  }
}
