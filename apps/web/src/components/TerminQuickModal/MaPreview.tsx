"use client";

import { useEffect, useState } from "react";

type Tagesplan = {
  mitarbeiter: { id: string; name: string; anstellung: string };
  auslastung: { ist: number; soll: number; prozent: number };
  termine: {
    id: string;
    start: string;
    ende: string;
    dauer: number;
    patient: string;
    ort: string;
    status: string;
  }[];
  anfahrt: {
    minuten: number;
    distanzMeter: number;
    vonWohnort: boolean;
  } | null;
};

export function MaPreview({
  maId,
  terminStart,
  terminEnde,
  terminId,
  currentMaId: _currentMaId,
}: {
  maId: string;
  terminStart: string;
  terminEnde: string;
  terminId: string;
  currentMaId?: string | null;
}) {
  void _currentMaId;
  const [data, setData] = useState<Tagesplan | null>(null);
  const [loading, setLoading] = useState(true);
  const datum = terminStart.slice(0, 10);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    fetch(
      `/api/mitarbeiter/${maId}/tagesplan?datum=${datum}&terminId=${encodeURIComponent(terminId)}`,
    )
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
  }, [maId, datum, terminId]);

  if (loading) {
    return (
      <div
        className="text-xs p-3 rounded-md text-center"
        style={{ background: "var(--surface-2)", color: "var(--fg-subtle)" }}
      >
        Tagesplan wird geladen …
      </div>
    );
  }
  if (!data) return null;

  const tStart = new Date(terminStart);
  const tEnde = new Date(terminEnde);
  const dayStart = new Date(tStart);
  dayStart.setHours(6, 0, 0, 0);
  const dayEnd = new Date(tStart);
  dayEnd.setHours(20, 0, 0, 0);
  const totalSec = (dayEnd.getTime() - dayStart.getTime()) / 1000;

  const auslastungClass =
    data.auslastung.prozent > 100
      ? "pill-danger"
      : data.auslastung.prozent > 85
        ? "pill-warn"
        : "pill-success";

  // Konflikt-Check: gibt es überlappende Termine (außer der aktuelle Termin selbst)?
  const conflict = data.termine.some((t) => {
    if (t.id === terminId) return false;
    const s = new Date(t.start);
    const e = new Date(t.ende);
    return !(tEnde <= s || tStart >= e);
  });

  return (
    <div
      className="rounded-md p-3"
      style={{
        background: "var(--surface)",
        border: `1px solid ${conflict ? "var(--danger)" : "var(--border)"}`,
      }}
    >
      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
        <div className="text-sm font-medium" style={{ color: "var(--fg)" }}>
          Tagesplan {data.mitarbeiter.name}
        </div>
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <span style={{ color: "var(--fg-muted)" }}>
            {data.mitarbeiter.anstellung}
          </span>
          <span className={`pill ${auslastungClass}`}>
            Woche {data.auslastung.prozent}%
          </span>
          {conflict && (
            <span className="pill pill-danger">⚠ Überlappung</span>
          )}
          {data.termine.filter((t) => t.id !== terminId).length === 0 && (
            <span className="pill pill-success">Tag frei</span>
          )}
        </div>
      </div>

      {data.anfahrt && <AnfahrtWarning anfahrt={data.anfahrt} />}

      {/* Mini-Timeline */}
      <div
        style={{
          position: "relative",
          height: 32,
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: 4,
          overflow: "hidden",
        }}
      >
        {/* Stunden-Marker */}
        {Array.from({ length: 14 }, (_, i) => 6 + i).map((h) => {
          const left =
            ((new Date(dayStart).setHours(h, 0, 0, 0) - dayStart.getTime()) /
              1000 /
              totalSec) *
            100;
          return (
            <div
              key={h}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${left}%`,
                width: 1,
                background: "var(--border)",
                opacity: 0.7,
              }}
            />
          );
        })}

        {/* Bestehende Termine */}
        {data.termine
          .filter((t) => t.id !== terminId)
          .map((t) => {
            const s = new Date(t.start);
            const e = new Date(t.ende);
            const startSec = Math.max(
              0,
              (s.getTime() - dayStart.getTime()) / 1000,
            );
            const endSec = Math.min(totalSec, (e.getTime() - dayStart.getTime()) / 1000);
            const left = (startSec / totalSec) * 100;
            const width = ((endSec - startSec) / totalSec) * 100;
            return (
              <div
                key={t.id}
                title={`${formatTime(s)}–${formatTime(e)} · ${t.patient}`}
                style={{
                  position: "absolute",
                  top: 2,
                  bottom: 2,
                  left: `${left}%`,
                  width: `${Math.max(0.5, width)}%`,
                  background: "var(--accent)",
                  borderRadius: 2,
                  opacity: 0.6,
                }}
              />
            );
          })}

        {/* Aktueller Termin (orange) */}
        {(() => {
          const startSec = Math.max(
            0,
            (tStart.getTime() - dayStart.getTime()) / 1000,
          );
          const endSec = Math.min(
            totalSec,
            (tEnde.getTime() - dayStart.getTime()) / 1000,
          );
          const left = (startSec / totalSec) * 100;
          const width = ((endSec - startSec) / totalSec) * 100;
          return (
            <div
              title={`Neuer Termin: ${formatTime(tStart)}–${formatTime(tEnde)}`}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${left}%`,
                width: `${Math.max(0.5, width)}%`,
                background: conflict ? "var(--danger)" : "var(--warn)",
                border: "2px solid white",
                borderRadius: 2,
                boxShadow: "0 0 0 1px " + (conflict ? "var(--danger)" : "var(--warn)"),
                zIndex: 2,
              }}
            />
          );
        })()}
      </div>
      <div className="flex justify-between mt-1 text-[10px]" style={{ color: "var(--fg-subtle)" }}>
        <span>06:00</span>
        <span>12:00</span>
        <span>20:00</span>
      </div>

      {/* Termin-Liste */}
      {data.termine.filter((t) => t.id !== terminId).length > 0 ? (
        <ul className="mt-2 space-y-0.5">
          {data.termine
            .filter((t) => t.id !== terminId)
            .map((t) => (
              <li
                key={t.id}
                className="text-xs flex items-baseline gap-2"
                style={{ color: "var(--fg-muted)" }}
              >
                <span
                  className="tabular-nums"
                  style={{ color: "var(--fg)", fontWeight: 500 }}
                >
                  {formatTime(new Date(t.start))}–{formatTime(new Date(t.ende))}
                </span>
                <span className="truncate">
                  {t.patient}{" "}
                  <span style={{ color: "var(--fg-subtle)" }}>· {t.ort}</span>
                </span>
              </li>
            ))}
        </ul>
      ) : (
        <div
          className="mt-2 text-xs text-center"
          style={{ color: "var(--fg-subtle)" }}
        >
          Keine weiteren Termine an diesem Tag.
        </div>
      )}
    </div>
  );
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function AnfahrtWarning({
  anfahrt,
}: {
  anfahrt: { minuten: number; distanzMeter: number; vonWohnort: boolean };
}) {
  const { minuten, distanzMeter, vonWohnort } = anfahrt;
  const km = (distanzMeter / 1000).toFixed(1);

  let tone: "ok" | "info" | "warn" | "danger" = "ok";
  if (minuten > 40) tone = "danger";
  else if (minuten > 25) tone = "warn";
  else if (minuten > 15) tone = "info";

  const palette = {
    ok: { bg: "var(--success-soft)", fg: "var(--success)", border: "var(--success)" },
    info: { bg: "var(--surface-2)", fg: "var(--fg-muted)", border: "var(--border)" },
    warn: { bg: "var(--warn-soft)", fg: "var(--warn)", border: "var(--warn)" },
    danger: { bg: "var(--danger-soft)", fg: "var(--danger)", border: "var(--danger)" },
  }[tone];

  const label =
    tone === "danger"
      ? "Sehr lange Anfahrt"
      : tone === "warn"
        ? "Lange Anfahrt"
        : tone === "info"
          ? "Anfahrt OK"
          : "Kurze Anfahrt";

  const origin = vonWohnort ? "vom Wohnort" : "vom vorherigen Termin";

  return (
    <div
      className="rounded-md p-2 mb-2 flex items-center gap-2 text-xs"
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.fg,
      }}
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
        <path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12Z" />
        <circle cx="12" cy="9" r="2.5" />
      </svg>
      <div className="flex-1 min-w-0">
        <span style={{ fontWeight: 600 }}>{label}:</span>{" "}
        <span className="tabular-nums">{minuten} min</span>{" "}
        <span style={{ opacity: 0.8 }}>· {km} km {origin}</span>
      </div>
    </div>
  );
}
