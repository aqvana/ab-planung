"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MaPreview } from "./MaPreview";
import {
  RescheduleDrawer,
  type RescheduleTerminInfo,
  type ManualMaOption,
} from "@/components/TerminReschedule/RescheduleDrawer";
import { TerminStatusActions } from "@/components/TerminStatusActions/TerminStatusActions";

type TerminData = {
  termin: {
    id: string;
    start: string;
    ende: string;
    dauerMinuten: number;
    status: string;
    ampelStatus: string;
    zuweisungsTyp: string | null;
    klärungsTyp: string | null;
    wegzeitStart: number | null;
    pflegerNotiz: string | null;
    ausfallGrund: string | null;
    patient: {
      vorname: string;
      nachname: string;
      strasse: string;
      plz: string;
      ort: string;
      pflegegrad: number | null;
      besonderheiten: string | null;
      benötigteQualis: { qualifikationId: string; qualifikation: { name: string } }[];
    };
    mitarbeiter: { id: string; vorname: string; nachname: string } | null;
    coMitarbeiter: { id: string; vorname: string; nachname: string }[];
    scores: Array<{
      mitarbeiterId: string;
      name: string;
      gesamt: number;
      ampel: "GRUEN" | "GELB" | "ROT";
      breakdown: {
        route: number;
        kontinuität: number;
        auslastung: number;
        qualiMatch: number;
        präferenz: number;
      };
      wegzeitMinutenAnfahrt: number;
      notes?: string[];
      disqualified?: boolean;
      disqualifiedReason?: string;
    }>;
  };
  allMa: { id: string; vorname: string; nachname: string; anstellungsart: { code: string } }[];
};

// Status-Optionen werden jetzt durch <TerminStatusActions> abgebildet
// (Button-getriebene State Machine — kein freies Dropdown mehr).

export function TerminQuickModal({
  terminId,
  onClose,
}: {
  terminId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<TerminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [maPicker, setMaPicker] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    fetch(`/api/termine/${terminId}/quick`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancel) {
          setData(d);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [terminId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 900,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "5vh",
        paddingBottom: "5vh",
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="abp-quick-modal-sheet"
        style={{
          width: "min(720px, 92vw)",
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          boxShadow: "var(--shadow)",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {loading || !data ? (
          <div className="p-8 text-center" style={{ color: "var(--fg-subtle)" }}>
            Lade Termin …
          </div>
        ) : (
          <>
            <ModalHeader
              t={data.termin}
              onClose={onClose}
              onReschedule={() => setRescheduleOpen(true)}
            />
            <div style={{ overflowY: "auto", flex: 1 }}>
              <ModalBody
                data={data}
                maPicker={maPicker}
                setMaPicker={setMaPicker}
              />
            </div>
          </>
        )}
      </div>

      {/* Reschedule-Drawer wird OVER dem Modal gerendert (höherer z-index) */}
      {data && (
        <RescheduleDrawer
          open={rescheduleOpen}
          termin={terminInfoFor(data)}
          mitarbeiterList={data.allMa.map<ManualMaOption>((m) => ({
            id: m.id,
            name: `${m.vorname} ${m.nachname}`,
            anstellungsCode: m.anstellungsart.code,
          }))}
          onClose={() => setRescheduleOpen(false)}
          onDone={() => {
            setRescheduleOpen(false);
            // Re-load Termin-Daten + Page-Refresh
            router.refresh();
            // Modal schließen, damit der Nutzer das frische Bild sieht
            onClose();
          }}
        />
      )}
    </div>
  );
}

function terminInfoFor(data: TerminData): RescheduleTerminInfo {
  const t = data.termin;
  return {
    id: t.id,
    start: t.start,
    ende: t.ende,
    dauerMinuten: t.dauerMinuten,
    patientName: `${t.patient.vorname} ${t.patient.nachname}`,
    patientOrt: t.patient.ort,
    mitarbeiterId: t.mitarbeiter?.id ?? null,
    mitarbeiterName: t.mitarbeiter
      ? `${t.mitarbeiter.vorname} ${t.mitarbeiter.nachname}`
      : null,
    status: t.status,
  };
}

function ModalHeader({
  t,
  onClose,
  onReschedule,
}: {
  t: TerminData["termin"];
  onClose: () => void;
  onReschedule: () => void;
}) {
  const start = new Date(t.start);
  return (
    <div
      className="px-5 py-4 border-b flex items-start justify-between gap-3"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="flex-1 min-w-0">
        <div
          className="text-xs uppercase tracking-wide font-medium"
          style={{ color: "var(--fg-subtle)" }}
        >
          {start.toLocaleString("de-DE", {
            weekday: "long",
            day: "2-digit",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          · {t.dauerMinuten} min
        </div>
        <div
          className="text-xl font-semibold truncate"
          style={{ color: "var(--fg)" }}
        >
          {t.patient.vorname} {t.patient.nachname}
        </div>
        <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
          {t.patient.strasse}, {t.patient.plz} {t.patient.ort}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onReschedule}
          className="btn-secondary btn-sm"
          title="Termin verschieben"
          disabled={
            t.status === "DURCHGEFUEHRT" ||
            t.status === "STORNIERT" ||
            t.status === "AUSFALL"
          }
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
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 9h18M8 3v4M16 3v4M15 14l-3 3-2-2" />
          </svg>
          Verschieben
        </button>
        <a
          href={`/termine/${t.id}`}
          className="btn-secondary btn-sm"
          style={{ textDecoration: "none" }}
        >
          Detail
        </a>
        <button
          type="button"
          onClick={onClose}
          className="icon-btn"
          aria-label="Schließen"
          title="ESC"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

function ModalBody({
  data,
  maPicker,
  setMaPicker,
}: {
  data: TerminData;
  maPicker: string;
  setMaPicker: (v: string) => void;
}) {
  const t = data.termin;
  const klärungsTexte: Record<string, string> = {
    FEIERTAG: "Feiertag — bitte verschieben oder überspringen.",
    MA_BLOCKIERT: "Zugewiesener Mitarbeiter ist blockiert.",
    NEU_ANGELEGT_KEIN_MA: "Neu angelegt, noch kein MA.",
    AUSFALL_NEUPLANUNG: "Wiedervorlage nach Ausfall.",
    PATIENT_STATUS_CHANGE: "Patient-Status hat sich geändert.",
    UEBERLAST: "MA-Auslastung kritisch — Umverteilung empfohlen.",
  };

  return (
    <div className="p-5 space-y-4">
      {t.klärungsTyp && (
        <div className="warn-card text-sm">
          <strong>⚠ Klärung erforderlich:</strong>{" "}
          {klärungsTexte[t.klärungsTyp] ?? t.klärungsTyp}
        </div>
      )}

      {/* Patient + aktuelle Zuweisung */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          className="p-3 rounded-md"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
        >
          <div
            className="text-[11px] uppercase tracking-wide font-medium mb-1.5"
            style={{ color: "var(--fg-subtle)" }}
          >
            Patient-Anforderungen
          </div>
          <div className="flex flex-wrap gap-1.5 items-center text-sm">
            {t.patient.pflegegrad != null && (
              <span className="pill pill-info">PG {t.patient.pflegegrad}</span>
            )}
            {t.patient.benötigteQualis.map((q) => (
              <span key={q.qualifikationId} className="pill pill-info">
                {q.qualifikation.name}
              </span>
            ))}
          </div>
          {t.patient.besonderheiten && (
            <div
              className="warn-card text-xs mt-2"
              style={{ padding: "8px 10px" }}
            >
              {t.patient.besonderheiten}
            </div>
          )}
        </div>

        <div
          className="p-3 rounded-md"
          style={{
            background: t.mitarbeiter ? "var(--accent-soft)" : "var(--surface-2)",
            border: `1px solid ${t.mitarbeiter ? "color-mix(in srgb, var(--accent) 25%, transparent)" : "var(--border)"}`,
          }}
        >
          <div
            className="text-[11px] uppercase tracking-wide font-medium mb-1.5"
            style={{ color: t.mitarbeiter ? "var(--accent-soft-fg)" : "var(--fg-subtle)" }}
          >
            Zugewiesener Mitarbeiter
          </div>
          {t.mitarbeiter ? (
            <>
              <div
                className="text-sm font-semibold"
                style={{ color: "var(--accent-soft-fg)" }}
              >
                {t.mitarbeiter.vorname} {t.mitarbeiter.nachname}
              </div>
              <div
                className="text-[11px] mt-0.5"
                style={{ color: "var(--accent-soft-fg)", opacity: 0.85 }}
              >
                {t.zuweisungsTyp === "AUTOMATISCH" ? "automatisch" : "manuell"}
                {t.wegzeitStart != null && ` · Anfahrt ${t.wegzeitStart} min`}
              </div>
            </>
          ) : (
            <div className="text-sm" style={{ color: "var(--fg-subtle)" }}>
              Noch nicht zugewiesen.
            </div>
          )}
        </div>
      </div>

      {/* Status-Banner + Aktions-Buttons (button-getriebene State Machine) */}
      <TerminStatusActions
        terminId={t.id}
        status={t.status}
        mitarbeiterId={t.mitarbeiter?.id ?? null}
        back={`/termine?modal=${t.id}`}
        onAssignMaClick={() => {
          // Scroll zum MA-Picker unten + focus
          const sel = document.querySelector<HTMLSelectElement>(
            `select[name="mitarbeiterId"]`,
          );
          sel?.scrollIntoView({ behavior: "smooth", block: "center" });
          sel?.focus();
        }}
      />

      {/* MA-Picker mit Vorschau */}
      <div>
        <div
          className="text-[11px] uppercase tracking-wide font-medium mb-2"
          style={{ color: "var(--fg-subtle)" }}
        >
          Mitarbeiter zuweisen / ändern
        </div>
        <form
          action={`/api/termine/${t.id}/zuweisen`}
          method="POST"
          className="flex gap-2 items-end"
        >
          <div className="flex-1">
            <select
              name="mitarbeiterId"
              className="select"
              value={maPicker}
              onChange={(e) => setMaPicker(e.target.value)}
              required
            >
              <option value="">— Mitarbeiter wählen, Tagesplan vergleichen —</option>
              {data.allMa.map((m) => {
                const score = t.scores.find((s) => s.mitarbeiterId === m.id);
                const label = score
                  ? `${m.nachname}, ${m.vorname} · ${m.anstellungsart.code} · Score ${Math.round(score.gesamt * 100)} ${score.ampel === "GRUEN" ? "🟢" : score.ampel === "GELB" ? "🟡" : "🔴"}`
                  : `${m.nachname}, ${m.vorname} · ${m.anstellungsart.code}`;
                return (
                  <option key={m.id} value={m.id}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
          <button type="submit" className="btn-primary" disabled={!maPicker}>
            Zuweisen
          </button>
        </form>

        {maPicker && (
          <div className="mt-3">
            <MaPreview
              maId={maPicker}
              terminStart={t.start}
              terminEnde={t.ende}
              terminId={t.id}
              currentMaId={t.mitarbeiter?.id}
            />
          </div>
        )}
      </div>

      {/* Multi-Score (alle Kandidaten) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div
            className="text-[11px] uppercase tracking-wide font-medium"
            style={{ color: "var(--fg-subtle)" }}
          >
            Multi-Score-Analyse{" "}
            {t.scores.length > 0 && (
              <span style={{ textTransform: "none", fontWeight: 400 }}>
                · {t.scores.length} Kandidat{t.scores.length === 1 ? "" : "en"}
              </span>
            )}
          </div>
          <form action={`/api/termine/${t.id}/analyse`} method="POST">
            <button
              type="submit"
              className="btn-ghost btn-sm"
              style={{ height: 26, padding: "0 8px", fontSize: 11 }}
            >
              {t.scores.length === 0 ? "Analysieren" : "Neu berechnen"}
            </button>
          </form>
        </div>
        {t.scores.length === 0 ? (
          <div
            className="text-sm p-3 rounded-md"
            style={{ background: "var(--surface-2)", color: "var(--fg-subtle)" }}
          >
            Keine Scores berechnet — auf „Analysieren" klicken.
          </div>
        ) : (
          <div className="space-y-1.5">
            {t.scores.map((s, idx) => (
              <ScoreMini
                key={s.mitarbeiterId}
                rank={idx + 1}
                s={s}
                terminId={t.id}
                isCurrent={s.mitarbeiterId === t.mitarbeiter?.id}
              />
            ))}
          </div>
        )}
      </div>

      {t.ausfallGrund && (
        <div className="danger-card text-sm">
          <strong>Ausfall-Grund:</strong> {t.ausfallGrund}
        </div>
      )}
      {t.pflegerNotiz && (
        <div className="info-card text-sm">
          <strong>Pfleger-Notiz:</strong> {t.pflegerNotiz}
        </div>
      )}
    </div>
  );
}

function ScoreMini({
  rank,
  s,
  terminId,
  isCurrent,
}: {
  rank: number;
  s: TerminData["termin"]["scores"][number];
  terminId: string;
  isCurrent: boolean;
}) {
  const pct = Math.round(s.gesamt * 100);
  const ampelClass =
    s.ampel === "GRUEN"
      ? "ampel-gruen"
      : s.ampel === "GELB"
        ? "ampel-gelb"
        : "ampel-rot";

  // 4 Segmente — Präferenz wurde bewusst entfernt (Pflege-Realität).
  const segs = [
    { v: s.breakdown.route, w: 0.45, color: "#1f8aa0", label: "Route" },
    { v: s.breakdown.kontinuität, w: 0.3, color: "#2da678", label: "Kont." },
    { v: s.breakdown.auslastung, w: 0.15, color: "#d97706", label: "Ausl." },
    { v: s.breakdown.qualiMatch, w: 0.1, color: "#9333ea", label: "Quali" },
  ];

  // Disqualifizierte MA (Quali fehlt / blockiert / Konflikt) bekommen eine
  // eigene Optik: warn-Hintergrund, keine Score-Bar, Hinweis + KEIN Zuweisen-Button
  // (nicht „Zuweisen" sondern „Anderen wählen"). Wenn der aktuell zugewiesene
  // MA disqualified ist, soll der Planer sofort sehen, warum.
  if (s.disqualified) {
    return (
      <div
        className="p-2.5 rounded-md"
        style={{
          background: "var(--warn-soft, rgba(195, 129, 8, 0.08))",
          border: `1px solid ${isCurrent ? "var(--warn, #c38108)" : "var(--border)"}`,
        }}
      >
        <div className="flex items-center justify-between gap-3 mb-1 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="text-xs font-semibold tabular-nums"
              style={{ color: "var(--fg-subtle)", width: 18 }}
            >
              #{rank}
            </span>
            <span
              className="text-sm font-medium"
              style={{ color: "var(--fg)" }}
            >
              {s.name}
            </span>
            <span className="pill pill-warn">blockiert</span>
            {isCurrent && <span className="pill pill-info">aktuell</span>}
          </div>
        </div>
        <div
          className="text-[12px]"
          style={{ color: "var(--warn, #c38108)", fontWeight: 500 }}
        >
          ⚠ {s.disqualifiedReason ?? "Hard-Filter ausgeschlossen"}
        </div>
        {isCurrent && (
          <div
            className="text-[11px] mt-1"
            style={{ color: "var(--fg-subtle)" }}
          >
            Aktuell zugewiesen — bitte umplanen oder Konflikt klären.
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="p-2.5 rounded-md"
      style={{
        background: isCurrent ? "var(--accent-soft)" : "var(--surface-2)",
        border: `1px solid ${isCurrent ? "var(--accent)" : "var(--border)"}`,
      }}
    >
      <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-xs font-semibold tabular-nums"
            style={{ color: "var(--fg-subtle)", width: 18 }}
          >
            #{rank}
          </span>
          <span className="text-sm font-medium" style={{ color: "var(--fg)" }}>
            {s.name}
          </span>
          <span className={`pill ${ampelClass}`}>{pct}/100</span>
          {isCurrent && <span className="pill pill-info">aktuell</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Anfahrt {s.wegzeitMinutenAnfahrt} min
          </span>
          {!isCurrent && (
            <form
              action={`/api/termine/${terminId}/zuweisen`}
              method="POST"
              style={{ display: "inline" }}
            >
              <input type="hidden" name="mitarbeiterId" value={s.mitarbeiterId} />
              <button type="submit" className="btn-primary btn-sm">
                Zuweisen
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Score-Bar segmentiert */}
      <div className="score-bar" style={{ height: 6 }}>
        {segs.map((seg, i) => (
          <div
            key={i}
            className="score-bar-seg"
            style={{
              width: `${seg.v * seg.w * 100}%`,
              background: seg.color,
            }}
            title={`${seg.label}: ${Math.round(seg.v * 100)} % (× ${Math.round(seg.w * 100)} % Gewicht)`}
          />
        ))}
      </div>

      {/* Komponenten-Breakdown */}
      <div
        className="grid mt-1.5"
        style={{
          gridTemplateColumns: "repeat(4, 1fr)",
          fontSize: 10,
          gap: 4,
        }}
      >
        {segs.map((seg, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              color: "var(--fg-muted)",
            }}
            title={seg.label}
          >
            <span
              style={{
                display: "inline-block",
                width: 6,
                height: 6,
                borderRadius: 999,
                background: seg.color,
                flexShrink: 0,
              }}
            />
            <span className="tabular-nums">{Math.round(seg.v * 100)}%</span>
          </div>
        ))}
      </div>

      {/* Notes (z. B. "überbucht", "keine Historie") */}
      {s.notes && s.notes.length > 0 && (
        <div
          className="text-[10px] mt-1.5"
          style={{ color: "var(--fg-subtle)" }}
        >
          {s.notes.join(" · ")}
        </div>
      )}
    </div>
  );
}

// statusPillClass entfernt — Status-Anzeige läuft jetzt über <TerminStatusActions>
