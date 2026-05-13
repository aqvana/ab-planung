"use client";

import { useMemo, useState } from "react";
import { TerminQuickModal } from "../TerminQuickModal/TerminQuickModal";
import { useKalenderFilter } from "../Filters/KalenderFilterContext";

export type CalendarTermin = {
  id: string;
  start: Date | string;
  ende: Date | string;
  patientName: string;
  patientOrt: string;
  status: string;
  ampel: string;
  mitarbeiterName?: string | null;
  klärung?: boolean;
  dauerMinuten?: number;
};

export function WeekCalendar({
  weekStart,
  termine,
  hoursFrom = 6,
  hoursTo = 22,
}: {
  weekStart: Date | string;
  termine: CalendarTermin[];
  hoursFrom?: number;
  hoursTo?: number;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const ws = typeof weekStart === "string" ? new Date(weekStart) : weekStart;
  const { matches, q } = useKalenderFilter();

  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(ws);
    d.setDate(ws.getDate() + i);
    d.setHours(0, 0, 0, 0);
    days.push(d);
  }
  const hours = Array.from(
    { length: hoursTo - hoursFrom + 1 },
    (_, i) => hoursFrom + i,
  );
  const pxPerHour = 64;
  const todayIso = isoDay(new Date());

  // Filter per Personen-Suche (Token-Match)
  const filteredTermine = useMemo(() => {
    if (!q.trim()) return termine;
    return termine.filter((t) => matches(t.patientName, t.mitarbeiterName));
  }, [termine, matches, q]);

  const byDay = new Map<string, CalendarTermin[]>();
  for (const raw of filteredTermine) {
    const t = {
      ...raw,
      start: typeof raw.start === "string" ? new Date(raw.start) : raw.start,
      ende: typeof raw.ende === "string" ? new Date(raw.ende) : raw.ende,
    };
    const key = isoDay(t.start as Date);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(t);
  }

  return (
    <>
      <div
        className="card p-0 overflow-hidden"
        style={{ background: "var(--surface)" }}
      >
        <div
          className="grid border-b sticky top-0 z-10"
          style={{
            gridTemplateColumns: `64px repeat(7, minmax(0, 1fr))`,
            borderColor: "var(--border)",
            background: "var(--surface-2)",
          }}
        >
          <div></div>
          {days.map((d) => {
            const isToday = isoDay(d) === todayIso;
            return (
              <div
                key={d.toISOString()}
                className="px-2 py-2 text-center"
                style={{
                  borderLeft: "1px solid var(--border)",
                  background: isToday ? "var(--accent-soft)" : undefined,
                }}
              >
                <div
                  className="text-[11px] uppercase tracking-wide"
                  style={{
                    color: isToday ? "var(--accent-soft-fg)" : "var(--fg-subtle)",
                  }}
                >
                  {d.toLocaleDateString("de-DE", { weekday: "short" })}
                </div>
                <div
                  className="text-base font-semibold tabular-nums"
                  style={{
                    color: isToday ? "var(--accent-soft-fg)" : "var(--fg)",
                  }}
                >
                  {d.getDate()}.{d.getMonth() + 1}.
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="grid relative"
          style={{ gridTemplateColumns: `64px repeat(7, minmax(0, 1fr))` }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateRows: `repeat(${hours.length}, ${pxPerHour}px)`,
              borderRight: "1px solid var(--border)",
            }}
          >
            {hours.map((h) => (
              <div
                key={h}
                style={{
                  position: "relative",
                  color: "var(--fg-subtle)",
                  fontSize: 11,
                  paddingTop: 2,
                  paddingRight: 4,
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {String(h).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {days.map((d, dayIdx) => {
            const isToday = isoDay(d) === todayIso;
            const dayTermine = byDay.get(isoDay(d)) ?? [];
            return (
              <div
                key={dayIdx}
                style={{
                  position: "relative",
                  borderLeft: "1px solid var(--border)",
                  background: isToday
                    ? "color-mix(in srgb, var(--accent-soft) 25%, transparent)"
                    : undefined,
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateRows: `repeat(${hours.length}, ${pxPerHour}px)`,
                  }}
                >
                  {hours.map((h) => (
                    <div
                      key={h}
                      style={{ borderBottom: "1px solid var(--border)" }}
                    />
                  ))}
                </div>

                {dayTermine.map((t) => {
                  const s = t.start as Date;
                  const e = t.ende as Date;
                  const startHour = s.getHours() + s.getMinutes() / 60;
                  const endHour = e.getHours() + e.getMinutes() / 60;
                  const top = (startHour - hoursFrom) * pxPerHour;
                  const height = Math.max(
                    20,
                    (endHour - startHour) * pxPerHour - 2,
                  );
                  const colors = ampelTokens(t.ampel, t.status);
                  const compact = height < 50;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOpenId(t.id)}
                      title={`${t.patientName} · ${t.mitarbeiterName ?? "ohne MA"} · ${statusLabel(t.status)}`}
                      style={{
                        position: "absolute",
                        top,
                        left: 2,
                        right: 2,
                        height,
                        background: colors.bg,
                        border: `1px solid ${colors.border}`,
                        borderLeft: `3px solid ${colors.accent}`,
                        borderRadius: 6,
                        padding: compact ? "2px 6px" : "4px 8px",
                        fontSize: 11,
                        lineHeight: 1.3,
                        overflow: "hidden",
                        cursor: "pointer",
                        textAlign: "left",
                        color: colors.fg,
                        boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 1,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                          fontWeight: 600,
                          fontSize: compact ? 10 : 11,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        <span>
                          {s.toLocaleTimeString("de-DE", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {!compact && t.dauerMinuten && (
                          <span
                            style={{
                              opacity: 0.65,
                              fontWeight: 400,
                              fontSize: 10,
                            }}
                          >
                            · {t.dauerMinuten}m
                          </span>
                        )}
                        {t.klärung && (
                          <span style={{ marginLeft: "auto", fontSize: 10 }}>⚠</span>
                        )}
                      </div>
                      <div
                        className="truncate"
                        style={{
                          fontWeight: 600,
                          color: colors.fg,
                          fontSize: compact ? 11 : 12,
                        }}
                      >
                        {t.patientName}
                      </div>
                      {!compact && (
                        <div
                          className="truncate"
                          style={{
                            opacity: 0.78,
                            fontSize: 10.5,
                            color: colors.fg,
                          }}
                        >
                          {t.mitarbeiterName ?? "— kein MA"}
                        </div>
                      )}
                      {height >= 90 && (
                        <div
                          style={{
                            marginTop: "auto",
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 9,
                              padding: "1px 5px",
                              borderRadius: 3,
                              background: "rgba(255,255,255,0.45)",
                              color: colors.fg,
                              fontWeight: 600,
                              letterSpacing: 0.3,
                            }}
                          >
                            {statusLabel(t.status).toUpperCase()}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {openId && (
        <TerminQuickModal terminId={openId} onClose={() => setOpenId(null)} />
      )}
    </>
  );
}

function isoDay(d: Date | string): string {
  const dd = typeof d === "string" ? new Date(d) : d;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dd.getFullYear()}-${pad(dd.getMonth() + 1)}-${pad(dd.getDate())}`;
}

function statusLabel(s: string): string {
  switch (s) {
    case "OFFEN":
      return "Offen";
    case "ENTWURF":
      return "Entwurf";
    case "EINGEPLANT":
      return "Eingeplant";
    case "DURCHGEFUEHRT":
      return "Durchgeführt";
    case "AUSFALL":
      return "Ausfall";
    case "WIEDERVORLAGE":
      return "Wiedervorlage";
    case "STORNIERT":
      return "Storniert";
    case "MITARBEITER_ZUGEWIESEN":
      return "Eingeplant"; // Legacy
    default:
      return s;
  }
}

function ampelTokens(ampel: string, status: string) {
  if (status === "STORNIERT") {
    return {
      bg: "var(--surface-2)",
      border: "var(--border)",
      accent: "var(--fg-subtle)",
      fg: "var(--fg-subtle)",
    };
  }
  if (status === "AUSFALL") {
    return {
      bg: "var(--danger-soft)",
      border: "color-mix(in srgb, var(--danger) 30%, transparent)",
      accent: "var(--danger)",
      fg: "var(--danger-soft-fg)",
    };
  }
  if (status === "DURCHGEFUEHRT") {
    return {
      bg: "var(--success-soft)",
      border: "color-mix(in srgb, var(--success) 30%, transparent)",
      accent: "var(--success)",
      fg: "var(--success-soft-fg)",
    };
  }
  if (status === "WIEDERVORLAGE") {
    return {
      bg: "var(--warn-soft)",
      border: "color-mix(in srgb, var(--warn) 30%, transparent)",
      accent: "var(--warn)",
      fg: "var(--warn-soft-fg)",
    };
  }
  if (ampel === "GRUEN") {
    return {
      bg: "var(--success-soft)",
      border: "color-mix(in srgb, var(--success) 30%, transparent)",
      accent: "var(--success)",
      fg: "var(--success-soft-fg)",
    };
  }
  if (ampel === "GELB") {
    return {
      bg: "var(--warn-soft)",
      border: "color-mix(in srgb, var(--warn) 30%, transparent)",
      accent: "var(--warn)",
      fg: "var(--warn-soft-fg)",
    };
  }
  if (ampel === "ROT") {
    return {
      bg: "var(--danger-soft)",
      border: "color-mix(in srgb, var(--danger) 30%, transparent)",
      accent: "var(--danger)",
      fg: "var(--danger-soft-fg)",
    };
  }
  return {
    bg: "var(--accent-soft)",
    border: "color-mix(in srgb, var(--accent) 25%, transparent)",
    accent: "var(--accent)",
    fg: "var(--accent-soft-fg)",
  };
}
