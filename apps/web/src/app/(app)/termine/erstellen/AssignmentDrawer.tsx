"use client";

import { useEffect, useMemo, useState } from "react";
import { ScoreBreakdown, type ScoreBreakdownData } from "@/components/Scoring/ScoreBreakdown";
import type { MitarbeiterRef } from "./page";

export type AssignmentDrawerData = {
  isoKey: string;
  dateLabel: string; // z.B. "Mo · 12.05. · 10:00"
  vorschlag: ScoreBreakdownData | null;
  alternativen: ScoreBreakdownData[];
  ablehnungsGrund?: string | null;
};

export function AssignmentDrawer({
  open,
  onClose,
  data,
  currentOverride,
  mitarbeiterList,
  onAssign,
  onClear,
}: {
  open: boolean;
  onClose: () => void;
  data: AssignmentDrawerData | null;
  /** Aktuell aktiver Override für diesen Termin (mitarbeiterId oder null) — von WizardState */
  currentOverride: string | null | undefined;
  mitarbeiterList: MitarbeiterRef[];
  /** Übernimmt MA-ID für diesen Termin (auch wenn Konflikt — Caller entscheidet UX) */
  onAssign: (mitarbeiterId: string) => void;
  /** Setzt Termin auf „in Klärung" (mitarbeiterId = null) */
  onClear: () => void;
}) {
  const [manualSearch, setManualSearch] = useState("");
  const [confirmConflict, setConfirmConflict] = useState<string | null>(null);

  // Reset Filter wenn Drawer wechselt
  useEffect(() => {
    setManualSearch("");
    setConfirmConflict(null);
  }, [data?.isoKey]);

  const filteredMa = useMemo(() => {
    const q = manualSearch.toLowerCase().trim();
    if (!q) return mitarbeiterList;
    return mitarbeiterList.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.anstellungsCode.toLowerCase().includes(q),
    );
  }, [manualSearch, mitarbeiterList]);

  // Map gefundener Kandidaten zur schnellen Status-Anzeige
  const knownIds = useMemo(() => {
    if (!data) return new Set<string>();
    const ids = new Set<string>();
    if (data.vorschlag) ids.add(data.vorschlag.mitarbeiterId);
    for (const a of data.alternativen) ids.add(a.mitarbeiterId);
    return ids;
  }, [data]);

  if (!open || !data) return null;

  function handleManualPick(maId: string) {
    // Wenn dieser MA NICHT in den simulierten Kandidaten ist → wahrscheinlich
    // Hard-Filter-Verstoß. Bestätigung verlangen (Server prüft beim Submit nochmal).
    if (!knownIds.has(maId)) {
      setConfirmConflict(maId);
      return;
    }
    onAssign(maId);
    onClose();
  }

  function confirmAndAssign() {
    if (confirmConflict) {
      onAssign(confirmConflict);
      setConfirmConflict(null);
      onClose();
    }
  }

  return (
    <>
      {/* Backdrop — Klick schließt, Propagation stoppen damit ein
          umschließendes Modal nicht mit-schließt. */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(8, 21, 26, 0.5)",
          zIndex: 9000,
        }}
      />
      {/* Drawer — Click-Propagation stoppen damit Klicks im Inhalt
          (z.B. „Manuell wählen"-Toggle) nicht zum umschließenden Modal
          bubblen und es schließen. */}
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: 460,
          maxWidth: "100vw",
          background: "var(--surface)",
          borderLeft: "1px solid var(--border)",
          boxShadow: "var(--shadow-lg)",
          zIndex: 9001,
          display: "flex",
          flexDirection: "column",
          animation: "abp-drawer-slide .2s ease",
        }}
      >
        <style>{`
          @keyframes abp-drawer-slide {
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
          <div>
            <div className="section-label">Zuweisung anpassen</div>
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
              {data.dateLabel}
            </h3>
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
          {confirmConflict && (
            <ConflictConfirm
              maName={mitarbeiterList.find((m) => m.id === confirmConflict)?.name ?? "MA"}
              onCancel={() => setConfirmConflict(null)}
              onConfirm={confirmAndAssign}
            />
          )}

          {!confirmConflict && (
            <>
              {data.vorschlag ? (
                <>
                  <div className="section-label" style={{ marginBottom: 8 }}>
                    Vorschlag
                  </div>
                  <ScoreBreakdown
                    s={data.vorschlag}
                    isCurrent={currentOverride === data.vorschlag.mitarbeiterId}
                    variant="full"
                    rightSlot={
                      currentOverride !== data.vorschlag.mitarbeiterId && (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          onClick={() => {
                            onAssign(data.vorschlag!.mitarbeiterId);
                            onClose();
                          }}
                        >
                          Übernehmen
                        </button>
                      )
                    }
                  />
                </>
              ) : (
                <div className="warn-card" style={{ fontSize: 13 }}>
                  <strong>Kein passender Mitarbeiter gefunden.</strong>
                  {data.ablehnungsGrund && (
                    <div
                      style={{
                        fontSize: 12,
                        marginTop: 4,
                        color: "var(--warn-soft-fg)",
                        opacity: 0.85,
                      }}
                    >
                      Grund: {humanReason(data.ablehnungsGrund)}
                    </div>
                  )}
                </div>
              )}

              {data.alternativen.length > 0 && (
                <>
                  <div
                    className="section-label"
                    style={{ marginTop: 18, marginBottom: 8 }}
                  >
                    Alternativen
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {data.alternativen.map((alt, i) => (
                      <ScoreBreakdown
                        key={alt.mitarbeiterId}
                        rank={i + 2}
                        s={alt}
                        isCurrent={currentOverride === alt.mitarbeiterId}
                        variant="compact"
                        rightSlot={
                          currentOverride !== alt.mitarbeiterId && (
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => {
                                onAssign(alt.mitarbeiterId);
                                onClose();
                              }}
                            >
                              Wählen
                            </button>
                          )
                        }
                      />
                    ))}
                  </div>
                </>
              )}

              <div className="section-label" style={{ marginTop: 18, marginBottom: 8 }}>
                Manuell wählen
              </div>
              <input
                className="input"
                placeholder="Mitarbeiter suchen …"
                value={manualSearch}
                onChange={(e) => setManualSearch(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              <div
                style={{
                  maxHeight: 200,
                  overflowY: "auto",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-sm)",
                  background: "var(--surface)",
                }}
              >
                {filteredMa.length === 0 && (
                  <div
                    style={{
                      padding: 14,
                      textAlign: "center",
                      color: "var(--fg-subtle)",
                      fontSize: 12,
                    }}
                  >
                    Kein Mitarbeiter gefunden.
                  </div>
                )}
                {filteredMa.map((m) => {
                  const known = knownIds.has(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleManualPick(m.id)}
                      style={{
                        display: "flex",
                        width: "100%",
                        alignItems: "center",
                        gap: 10,
                        padding: "8px 12px",
                        background:
                          currentOverride === m.id
                            ? "var(--accent-soft)"
                            : "transparent",
                        border: "none",
                        borderBottom: "1px solid var(--border)",
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                        color: "var(--fg)",
                      }}
                    >
                      <div
                        className="avatar avatar-sm"
                        style={{ background: "var(--accent-gradient)" }}
                      >
                        {initials(m.name)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{m.name}</div>
                        <div
                          style={{ fontSize: 11, color: "var(--fg-muted)" }}
                        >
                          {m.anstellungsCode} · {m.fahrzeug}
                        </div>
                      </div>
                      {!known && (
                        <span
                          className="pill pill-danger"
                          style={{ fontSize: 10 }}
                        >
                          ⚠ Konflikt
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                style={{
                  marginTop: 18,
                  width: "100%",
                  padding: "8px 12px",
                  border: "1px dashed var(--border-strong)",
                  borderRadius: "var(--radius-sm)",
                  background: "transparent",
                  color: "var(--fg-muted)",
                  fontFamily: "inherit",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Diesen Termin in Klärung lassen
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

function ConflictConfirm({
  maName,
  onCancel,
  onConfirm,
}: {
  maName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="danger-card"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div>
        <strong>{maName}</strong> ist für diesen Termin laut Simulation nicht
        verfügbar (Quali fehlt, blockiert oder Konflikt mit anderem Termin).
      </div>
      <div style={{ fontSize: 12, opacity: 0.85 }}>
        Wenn du trotzdem zuweist, prüft der Server beim Speichern erneut. Bei
        weiterhin bestehendem Konflikt landet der Termin in der Klärungs-Queue.
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="btn-secondary btn-sm" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="button" className="btn-danger btn-sm" onClick={onConfirm}>
          Trotzdem versuchen
        </button>
      </div>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return ((parts[0]![0] ?? "") + (parts[parts.length - 1]![0] ?? "")).toUpperCase();
}

function humanReason(reason: string): string {
  switch (reason) {
    case "KEIN_PASSENDER_MA":
      return "Kein Mitarbeiter erfüllt Quali oder ist verfügbar";
    case "KEIN_KANDIDAT_OHNE_KONFLIKT":
      return "Verfügbare Mitarbeiter haben Termin-Konflikt";
    case "FIXED_MA_KONFLIKT":
      return "Der gewählte Mitarbeiter hat Konflikt oder Blockung";
    case "FIXED_MA_QUALI":
      return "Der gewählte Mitarbeiter erfüllt die Qualifikation nicht";
    default:
      return reason;
  }
}
