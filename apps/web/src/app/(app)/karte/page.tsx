import { requireTenantContext } from "@/lib/auth/guards";
import { PageScaffold } from "@/components/AppShell/PageScaffold";
import { getTenantDb } from "@/lib/tenant";
import {
  RouteMapClient as RouteMap,
  type MapTour,
} from "@/components/Map/RouteMapClient";
import type { MapSegment } from "@/components/Map/RouteMap";
import { getRouteSegment } from "@/lib/geo/osrm";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  UsersIcon,
  MapPinIcon,
  ClockIcon,
  RouteIcon,
} from "@abp/ui";

export const dynamic = "force-dynamic";

const TOUR_COLORS = [
  "#1f8aa0",
  "#2da678",
  "#d97706",
  "#9333ea",
  "#dc2626",
  "#0891b2",
  "#65a30d",
  "#db2777",
];

export default async function KartePage({
  searchParams,
}: {
  searchParams: Promise<{ datum?: string; ma?: string }>;
}) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = await searchParams;
  const db = await getTenantDb(ctx.tenantSlug);

  // ISO-Date direkt aus dem Query-Param halten — kein Date-Roundtrip,
  // sonst kippt der Tag in Timezones != UTC.
  const datumIso = sp.datum ?? toIsoDate(new Date());
  const datum = new Date(`${datumIso}T00:00:00`);
  const tomorrow = new Date(`${datumIso}T00:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const allMa = await db.mitarbeiter.findMany({
    where: {
      status: "AKTIV",
      archived: false,
      latitude: { not: null },
      longitude: { not: null },
    },
    select: {
      id: true,
      vorname: true,
      nachname: true,
      latitude: true,
      longitude: true,
      strasse: true,
      ort: true,
      fahrzeug: true,
      _count: {
        select: {
          termineHaupt: { where: { start: { gte: datum, lt: tomorrow } } },
        },
      },
    },
    orderBy: { nachname: "asc" },
  });

  const focusedMaIds = sp.ma ? sp.ma.split(",") : allMa.map((m) => m.id);
  const focusedMa = allMa.filter((m) => focusedMaIds.includes(m.id));
  const onlyMaId = sp.ma && !sp.ma.includes(",") ? sp.ma : null;

  const termine = await db.termin.findMany({
    where: {
      mitarbeiterId: { in: focusedMa.map((m) => m.id) },
      start: { gte: datum, lt: tomorrow },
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
          latitude: true,
          longitude: true,
        },
      },
    },
    orderBy: { start: "asc" },
  });

  // Tours mit echten OSRM-Segmenten
  const tours: MapTour[] = (
    await Promise.all(
      focusedMa.map(async (ma, maIdx): Promise<MapTour | null> => {
        const myTermine = termine
          .filter(
            (t) =>
              t.mitarbeiterId === ma.id &&
              t.patient.latitude != null &&
              t.patient.longitude != null,
          )
          .sort((a, b) => a.start.getTime() - b.start.getTime());
        if (myTermine.length === 0 && !sp.ma) return null;
        const color = TOUR_COLORS[maIdx % TOUR_COLORS.length]!;
        const initials = (ma.vorname[0]! + ma.nachname[0]!).toUpperCase();

        const markers = [
          {
            lat: ma.latitude!,
            lng: ma.longitude!,
            label: `${ma.vorname} ${ma.nachname}`,
            sublabel: `Wohnort · ${ma.strasse}, ${ma.ort}`,
            index: 0,
            isHome: true,
            color,
          },
          ...myTermine.map((t, i) => ({
            lat: t.patient.latitude!,
            lng: t.patient.longitude!,
            label: `${t.patient.vorname} ${t.patient.nachname}`,
            sublabel: `${t.start.toLocaleTimeString("de-DE", {
              hour: "2-digit",
              minute: "2-digit",
            })}–${t.ende.toLocaleTimeString("de-DE", {
              hour: "2-digit",
              minute: "2-digit",
            })} · ${t.dauerMinuten} min · ${t.patient.strasse}, ${t.patient.ort}`,
            index: i + 1,
            color,
            terminId: t.id,
          })),
        ];

        const segments: MapSegment[] = [];
        const mode = ma.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";
        let totalDurationSec = 0;
        let totalDistanceM = 0;

        const fetchSegment = async (
          o: { lat: number; lng: number; id: string; type: "MITARBEITER" | "PATIENT" },
          d: { lat: number; lng: number; id: string; type: "MITARBEITER" | "PATIENT" },
        ) => {
          try {
            const r = await getRouteSegment({
              tenantSlug: ctx.tenantSlug,
              originType: o.type,
              originId: o.id,
              destType: d.type,
              destId: d.id,
              origin: { lat: o.lat, lng: o.lng },
              dest: { lat: d.lat, lng: d.lng },
              mode,
            });
            segments.push({
              coordinates: r.coordinates,
              durationSec: r.durationSec,
              distanceM: r.distanceM,
            });
            totalDurationSec += r.durationSec;
            totalDistanceM += r.distanceM;
          } catch {
            // ignore
          }
        };

        if (myTermine.length > 0) {
          // Wohnort → erster Termin
          await fetchSegment(
            { lat: ma.latitude!, lng: ma.longitude!, id: ma.id, type: "MITARBEITER" },
            {
              lat: myTermine[0]!.patient.latitude!,
              lng: myTermine[0]!.patient.longitude!,
              id: myTermine[0]!.patientId,
              type: "PATIENT",
            },
          );
          // Termin → Termin
          for (let i = 0; i < myTermine.length - 1; i++) {
            const a = myTermine[i]!;
            const b = myTermine[i + 1]!;
            await fetchSegment(
              {
                lat: a.patient.latitude!,
                lng: a.patient.longitude!,
                id: a.patientId,
                type: "PATIENT",
              },
              {
                lat: b.patient.latitude!,
                lng: b.patient.longitude!,
                id: b.patientId,
                type: "PATIENT",
              },
            );
          }
          // Letzter Termin → Wohnort
          const last = myTermine[myTermine.length - 1]!;
          await fetchSegment(
            {
              lat: last.patient.latitude!,
              lng: last.patient.longitude!,
              id: last.patientId,
              type: "PATIENT",
            },
            { lat: ma.latitude!, lng: ma.longitude!, id: ma.id, type: "MITARBEITER" },
          );
        }

        // Tour ist "Entwurf" wenn ALLE Termine darin ENTWURF sind —
        // sonst (gemischt oder alles eingeplant) als solide Linie zeichnen.
        const allDraft =
          myTermine.length > 0 &&
          myTermine.every((t) => t.status === "ENTWURF");

        return {
          id: ma.id,
          name: `${ma.vorname} ${ma.nachname}`,
          initials,
          color,
          markers,
          segments,
          totalDurationSec,
          totalDistanceM,
          draft: allDraft,
        };
      }),
    )
  ).filter((t): t is MapTour => t !== null);

  const allHome: MapTour[] =
    tours.length === 0 && allMa.length > 0
      ? [
          {
            id: "home",
            color: TOUR_COLORS[0]!,
            markers: allMa.map((ma) => ({
              lat: ma.latitude!,
              lng: ma.longitude!,
              label: `${ma.vorname} ${ma.nachname}`,
              sublabel: `${ma.strasse}, ${ma.ort} · keine Termine`,
              isHome: true,
              color: TOUR_COLORS[0]!,
            })),
          },
        ]
      : [];

  const displayTours = tours.length > 0 ? tours : allHome;

  // Stats aggregieren
  const aktiveMa = tours.filter((t) => (t.markers.length ?? 0) > 1).length;
  const totalTermine = termine.length;
  const totalDurationSec = tours.reduce(
    (sum, t) => sum + (t.totalDurationSec ?? 0),
    0,
  );
  const totalDistanceM = tours.reduce((sum, t) => sum + (t.totalDistanceM ?? 0), 0);
  const datumLabel = datum.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <PageScaffold
      title="Routen-Karte"
      description={`${datumLabel}`}
      actions={
        <form method="GET" className="flex items-center gap-2">
          <input
            type="date"
            name="datum"
            className="input"
            defaultValue={datumIso}
            style={{ width: 160, height: 32, padding: "0 10px", fontSize: 13 }}
          />
          <button type="submit" className="btn-secondary btn-sm">
            Tag wechseln
          </button>
        </form>
      }
    >
      {/* Stats-Bar */}
      <div
        data-tour="karte-page"
        className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4"
      >
        <StatCard
          icon={<UsersIcon size={20} />}
          label="Aktive Touren"
          value={aktiveMa.toString()}
          accent="var(--accent)"
        />
        <StatCard
          icon={<MapPinIcon size={20} />}
          label="Termine"
          value={totalTermine.toString()}
          accent="var(--accent-2)"
        />
        <StatCard
          icon={<ClockIcon size={20} />}
          label="Σ Fahrzeit"
          value={fmtDuration(totalDurationSec)}
          accent="var(--warn)"
        />
        <StatCard
          icon={<RouteIcon size={20} />}
          label="Σ Distanz"
          value={fmtDistance(totalDistanceM)}
          accent="#9333ea"
        />
      </div>

      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: "minmax(0, 260px) 1fr" }}
      >
        {/* MA-Sidebar */}
        <aside
          className="card p-0"
          style={{
            alignSelf: "start",
            position: "sticky",
            top: 16,
            maxHeight: "calc(100vh - 200px)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between"
            style={{ borderColor: "var(--border)" }}
          >
            <h2 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
              Mitarbeiter
            </h2>
            <Link
              href={`/karte?datum=${datumIso}`}
              className="text-xs"
              style={{
                color: !sp.ma ? "var(--accent)" : "var(--fg-subtle)",
                fontWeight: !sp.ma ? 600 : 400,
              }}
            >
              Alle anzeigen
            </Link>
          </div>
          <div style={{ overflowY: "auto", flex: 1 }}>
            {allMa.map((ma, idx) => {
              const color = TOUR_COLORS[idx % TOUR_COLORS.length]!;
              const isFocused = onlyMaId === ma.id;
              const tour = tours.find((t) => t.id === ma.id);
              return (
                <MaListItem
                  key={ma.id}
                  ma={ma}
                  color={color}
                  isFocused={isFocused}
                  datumIso={datumIso}
                  tour={tour}
                />
              );
            })}
          </div>
        </aside>

        {/* Karte */}
        <div className="min-w-0 space-y-4">
          <RouteMap
            tours={displayTours}
            height={560}
            focusedTourId={onlyMaId}
          />

          {/* Tour-Details Liste */}
          {termine.length > 0 && (
            <div className="card p-0 overflow-hidden">
              <div
                className="px-4 py-3 border-b flex items-baseline justify-between"
                style={{ borderColor: "var(--border)" }}
              >
                <h2 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                  Tagestour-Details
                </h2>
                <span className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                  {termine.length} Stop{termine.length === 1 ? "" : "s"}
                </span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>Zeit</th>
                    <th>Mitarbeiter</th>
                    <th>Patient</th>
                    <th>Adresse</th>
                  </tr>
                </thead>
                <tbody>
                  {termine.map((t, idx) => {
                    const ma = focusedMa.find((m) => m.id === t.mitarbeiterId);
                    const maTourIdx = focusedMa.findIndex(
                      (m) => m.id === t.mitarbeiterId,
                    );
                    const dot = TOUR_COLORS[maTourIdx % TOUR_COLORS.length]!;
                    return (
                      <tr key={t.id}>
                        <td>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 22,
                              height: 22,
                              borderRadius: 999,
                              background: dot,
                              color: "white",
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="tabular-nums">
                          {t.start.toLocaleTimeString("de-DE", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          –
                          {t.ende.toLocaleTimeString("de-DE", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td>{ma ? `${ma.nachname}, ${ma.vorname}` : "—"}</td>
                        <td>
                          <Link
                            href={`/termine/${t.id}`}
                            style={{ color: "var(--fg)", fontWeight: 500 }}
                          >
                            {t.patient.vorname} {t.patient.nachname}
                          </Link>
                        </td>
                        <td className="text-xs" style={{ color: "var(--fg-muted)" }}>
                          {t.patient.strasse}, {t.patient.ort}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PageScaffold>
  );
}

function StatCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div
      className="card"
      style={{
        padding: "14px 16px",
        display: "flex",
        alignItems: "center",
        gap: 12,
        borderLeft: `3px solid ${accent}`,
      }}
    >
      <div
        style={{
          width: 38,
          height: 38,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `color-mix(in srgb, ${accent} 12%, transparent)`,
          color: accent,
          borderRadius: 10,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="text-[10px] uppercase tracking-wide font-medium"
          style={{ color: "var(--fg-subtle)", letterSpacing: "0.08em" }}
        >
          {label}
        </div>
        <div
          className="font-mono"
          style={{
            color: "var(--fg)",
            lineHeight: 1.1,
            fontSize: 20,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

function MaListItem({
  ma,
  color,
  isFocused,
  datumIso,
  tour,
}: {
  ma: {
    id: string;
    vorname: string;
    nachname: string;
    fahrzeug: string;
    _count: { termineHaupt: number };
  };
  color: string;
  isFocused: boolean;
  datumIso: string;
  tour?: MapTour;
}) {
  const initials = (ma.vorname[0]! + ma.nachname[0]!).toUpperCase();
  const dur = tour?.totalDurationSec
    ? fmtDuration(tour.totalDurationSec)
    : null;
  const dist = tour?.totalDistanceM
    ? fmtDistance(tour.totalDistanceM)
    : null;

  return (
    <Link
      href={`/karte?datum=${datumIso}&ma=${ma.id}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        textDecoration: "none",
        borderBottom: "1px solid var(--border)",
        background: isFocused ? "var(--accent-soft)" : "transparent",
        transition: "background 0.15s ease",
      }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: "50%",
          background: color,
          color: "white",
          fontSize: 12,
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          boxShadow: isFocused
            ? `0 0 0 3px ${color}33, 0 2px 6px rgba(0,0,0,0.15)`
            : "0 1px 3px rgba(0,0,0,0.1)",
        }}
      >
        {initials}
      </div>
      <div className="flex-1 min-w-0">
        <div
          className="text-sm font-medium truncate"
          style={{ color: "var(--fg)" }}
        >
          {ma.nachname}, {ma.vorname}
        </div>
        <div
          className="text-[11px] truncate flex items-center gap-2"
          style={{ color: "var(--fg-subtle)" }}
        >
          <span>
            {ma._count.termineHaupt} Termin
            {ma._count.termineHaupt === 1 ? "" : "e"}
          </span>
          {dur && <span>· {dur}</span>}
          {dist && <span>· {dist}</span>}
        </div>
      </div>
      {ma.fahrzeug === "OEPNV" && (
        <span
          title="ÖPNV"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 22,
            height: 22,
            borderRadius: 6,
            background: "var(--surface-2)",
            color: "var(--fg-muted)",
          }}
        >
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
            <rect x="4" y="3" width="16" height="16" rx="3" />
            <path d="M4 11h16" />
            <circle cx="8.5" cy="15.5" r="1" />
            <circle cx="15.5" cy="15.5" r="1" />
            <path d="M9 19l-1.5 2M15 19l1.5 2" />
          </svg>
        </span>
      )}
    </Link>
  );
}

function fmtDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

function fmtDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function toIsoDate(d: Date): string {
  // Lokal-stabiles YYYY-MM-DD (kein UTC-Drift)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
