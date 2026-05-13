import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function MeWochePage() {
  const ctx = await requireTenantContext();
  const db = await getTenantDb(ctx.tenantSlug);
  const ma =
    (await db.mitarbeiter.findFirst({
      where: { globalUserId: ctx.session.globalUserId },
    })) ??
    (await db.mitarbeiter.findFirst({ where: { email: ctx.session.email } }));

  if (!ma) {
    return (
      <PageScaffold title="Diese Woche" description="Wochenplan">
        <div className="warn-card">
          Kein Mitarbeiter-Profil in diesem Standort gefunden. Bitte beim Owner
          melden.
        </div>
      </PageScaffold>
    );
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);

  const termine = await db.termin.findMany({
    where: {
      OR: [
        { mitarbeiterId: ma.id },
        { coMitarbeiter: { some: { mitarbeiterId: ma.id } } },
      ],
      start: { gte: weekStart, lt: weekEnd },
      status: { in: ["EINGEPLANT", "DURCHGEFUEHRT", "AUSFALL"] },
      archived: false,
    },
    include: {
      patient: {
        select: {
          vorname: true,
          nachname: true,
          strasse: true,
          plz: true,
          ort: true,
          besonderheiten: true,
        },
      },
    },
    orderBy: { start: "asc" },
  });

  const byDay = new Map<string, typeof termine>();
  for (const t of termine) {
    const key = isoDayLocal(t.start);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key)!.push(t);
  }

  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(new Date(weekStart.getTime() + i * 86400000));
  }

  const todayKey = isoDayLocal(today);

  return (
    <PageScaffold
      title="Diese Woche"
      description={`KW ${getWeekNumber(today)} · ${termine.length} Termin${termine.length === 1 ? "" : "e"}`}
    >
      <div className="space-y-3">
        {days.map((d) => {
          const key = isoDayLocal(d);
          const tDay = byDay.get(key) ?? [];
          const isToday = key === todayKey;
          const isVergangen = d.getTime() < today.getTime();
          const tagLabel = d.toLocaleDateString("de-DE", {
            weekday: "long",
            day: "2-digit",
            month: "2-digit",
          });
          return (
            <div
              key={key}
              className="card"
              style={{
                opacity: isVergangen && !isToday ? 0.65 : 1,
                borderLeft: isToday
                  ? "3px solid var(--accent)"
                  : undefined,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  marginBottom: tDay.length === 0 ? 0 : 8,
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <h2
                  className="card-header text-base"
                  style={{ marginBottom: 0 }}
                >
                  {tagLabel}
                  {isToday && (
                    <span
                      className="ml-2 text-xs"
                      style={{ color: "var(--accent)" }}
                    >
                      heute
                    </span>
                  )}
                </h2>
                <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {tDay.length === 0
                    ? "frei"
                    : `${tDay.length} Termin${tDay.length === 1 ? "" : "e"}`}
                </span>
              </div>
              {tDay.length > 0 && (
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {tDay.map((t, i) => {
                    const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${t.patient.strasse}, ${t.patient.plz} ${t.patient.ort}`,
                    )}`;
                    const isAusfall = t.status === "AUSFALL";
                    return (
                      <li
                        key={t.id}
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          gap: 12,
                          padding: "12px 0",
                          borderTop:
                            i > 0 ? "1px solid var(--border)" : undefined,
                          minHeight: 56,
                          opacity: isAusfall ? 0.65 : 1,
                        }}
                      >
                        <Link
                          href={`/me/termin/${t.id}`}
                          className="font-mono"
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--fg)",
                            fontVariantNumeric: "tabular-nums",
                            width: 56,
                            flexShrink: 0,
                            textDecoration: "none",
                          }}
                        >
                          {t.start.toLocaleTimeString("de-DE", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Link>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          {/* Zeile 1: Patient + Status-Badge falls Ausfall */}
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 6,
                              marginBottom: 2,
                            }}
                          >
                            <Link
                              href={`/me/termin/${t.id}`}
                              style={{
                                fontSize: 14,
                                fontWeight: 600,
                                color: "var(--fg)",
                                lineHeight: 1.3,
                                textDecoration: "none",
                              }}
                            >
                              {t.patient.vorname} {t.patient.nachname}
                            </Link>
                            {isAusfall && (
                              <span
                                className="pill pill-danger"
                                style={{ fontSize: 10, padding: "1px 7px" }}
                              >
                                Ausfall
                              </span>
                            )}
                          </div>
                          {/* Zeile 2: Adresse (Tap-to-Maps) */}
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              fontSize: 12.5,
                              color: "var(--accent)",
                              textDecoration: "none",
                              lineHeight: 1.4,
                            }}
                          >
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              style={{ flexShrink: 0 }}
                            >
                              <path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12Z" />
                              <circle cx="12" cy="9" r="2.5" />
                            </svg>
                            {t.patient.strasse}, {t.patient.plz} {t.patient.ort}
                          </a>
                          {/* Zeile 3: Dauer + Wegzeit + Besonderheits-Hint */}
                          <div
                            className="text-xs"
                            style={{
                              color: "var(--fg-muted)",
                              marginTop: 3,
                              display: "flex",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            <span>{t.dauerMinuten} Min</span>
                            {t.wegzeitStart != null && (
                              <span>· Anfahrt ca. {t.wegzeitStart} Min</span>
                            )}
                            {t.patient.besonderheiten && (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  color: "var(--warn)",
                                }}
                                title={t.patient.besonderheiten}
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                                  <line x1="12" y1="9" x2="12" y2="13" />
                                  <line x1="12" y1="17" x2="12.01" y2="17" />
                                </svg>
                                Hinweis
                              </span>
                            )}
                          </div>
                        </div>
                        <Link
                          href={`/me/termin/${t.id}`}
                          style={{
                            color: "var(--accent)",
                            textDecoration: "none",
                            fontSize: 12,
                            fontWeight: 500,
                            padding: "8px 4px",
                            minHeight: 44,
                            display: "inline-flex",
                            alignItems: "center",
                            flexShrink: 0,
                          }}
                          aria-label="Details"
                        >
                          →
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </PageScaffold>
  );
}

function isoDayLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getWeekNumber(d: Date): number {
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}
