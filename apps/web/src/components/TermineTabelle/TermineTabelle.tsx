"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useKalenderFilter } from "@/components/Filters/KalenderFilterContext";

export type TabellenTermin = {
  id: string;
  start: string; // ISO
  dauerMinuten: number;
  patient: {
    vorname: string;
    nachname: string;
    plz: string;
    ort: string;
  };
  mitarbeiter: { vorname: string; nachname: string } | null;
  status: string;
  ampelStatus: string;
  klärungsTyp: string | null;
};

type SortField = "start" | "patient" | "mitarbeiter" | "status" | "ampel" | "klärung";
type SortDir = "asc" | "desc";

const STATUS_LABEL: Record<string, string> = {
  OFFEN: "Offen",
  ENTWURF: "Entwurf",
  EINGEPLANT: "Eingeplant",
  DURCHGEFUEHRT: "Durchgeführt",
  AUSFALL: "Ausfall",
  WIEDERVORLAGE: "Wiedervorlage",
  STORNIERT: "Storniert",
  // Deprecated, falls noch alte Daten:
  MITARBEITER_ZUGEWIESEN: "Eingeplant",
};

const AMPEL_LABEL: Record<string, string> = {
  GRUEN: "Grün",
  GELB: "Gelb",
  ROT: "Rot",
  NICHT_ANALYSIERT: "—",
};

// Sort-Rangordnung: ROT zuerst (Probleme oben), dann GELB, GRUEN, NICHT_ANALYSIERT.
const AMPEL_ORDER: Record<string, number> = {
  ROT: 0,
  GELB: 1,
  GRUEN: 2,
  NICHT_ANALYSIERT: 3,
};

const STATUS_ORDER: Record<string, number> = {
  OFFEN: 0,
  WIEDERVORLAGE: 1,
  ENTWURF: 2,
  AUSFALL: 3,
  EINGEPLANT: 4,
  DURCHGEFUEHRT: 5,
  STORNIERT: 6,
  // Deprecated:
  MITARBEITER_ZUGEWIESEN: 4,
};

const KLAERUNG_LABEL: Record<string, string> = {
  FEIERTAG: "Feiertag",
  MA_BLOCKIERT: "MA blockiert",
  NEU_ANGELEGT_KEIN_MA: "Kein MA",
  AUSFALL_NEUPLANUNG: "Wiedervorlage",
  PATIENT_STATUS_CHANGE: "Patient-Status",
  UEBERLAST: "Überlast",
};

export function TermineTabelle({ termine }: { termine: TabellenTermin[] }) {
  const { matches, q } = useKalenderFilter();
  const [sortField, setSortField] = useState<SortField>("start");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      // Ampel + Status → desc/asc Default je nach Bedeutung
      setSortDir(field === "ampel" || field === "klärung" ? "asc" : "asc");
    }
  }

  const filtered = useMemo(() => {
    if (!q.trim()) return termine;
    return termine.filter((t) =>
      matches(
        t.patient.vorname,
        t.patient.nachname,
        t.mitarbeiter?.vorname,
        t.mitarbeiter?.nachname,
      ),
    );
  }, [termine, matches, q]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "start":
          cmp = a.start.localeCompare(b.start);
          break;
        case "patient":
          cmp =
            `${a.patient.nachname} ${a.patient.vorname}`.localeCompare(
              `${b.patient.nachname} ${b.patient.vorname}`,
              "de",
            );
          break;
        case "mitarbeiter":
          cmp = maKey(a).localeCompare(maKey(b), "de");
          break;
        case "status":
          cmp = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
          break;
        case "ampel":
          cmp =
            (AMPEL_ORDER[a.ampelStatus] ?? 99) -
            (AMPEL_ORDER[b.ampelStatus] ?? 99);
          break;
        case "klärung":
          cmp =
            (a.klärungsTyp ? 0 : 1) - (b.klärungsTyp ? 0 : 1) ||
            (a.klärungsTyp ?? "").localeCompare(b.klärungsTyp ?? "");
          break;
      }
      if (cmp === 0 && sortField !== "start") {
        // Sekundär nach Start sortieren, damit gleiche Werte sinnvoll bleiben
        cmp = a.start.localeCompare(b.start);
      }
      return cmp * dir;
    });
    return arr;
  }, [filtered, sortField, sortDir]);

  return (
    <table className="data-table">
      <thead>
        <tr>
          <SortHeader
            label="Wann"
            field="start"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
          <SortHeader
            label="Patient"
            field="patient"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
          <SortHeader
            label="Mitarbeiter"
            field="mitarbeiter"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
          <SortHeader
            label="Status"
            field="status"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
          <SortHeader
            label="Ampel"
            field="ampel"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
          <SortHeader
            label="Klärung"
            field="klärung"
            sortField={sortField}
            sortDir={sortDir}
            onClick={toggleSort}
          />
        </tr>
      </thead>
      <tbody>
        {sorted.map((t) => (
          <tr key={t.id}>
            <td>
              <Link href={`/termine/${t.id}`} style={{ color: "var(--fg)" }}>
                {fmtDT(t.start)}
              </Link>
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {t.dauerMinuten} min
              </div>
            </td>
            <td>
              {t.patient.nachname}, {t.patient.vorname}
              <div className="text-xs" style={{ color: "var(--fg-subtle)" }}>
                {t.patient.plz} {t.patient.ort}
              </div>
            </td>
            <td>
              {t.mitarbeiter ? (
                `${t.mitarbeiter.nachname}, ${t.mitarbeiter.vorname}`
              ) : (
                <span style={{ color: "var(--fg-subtle)" }}>—</span>
              )}
            </td>
            <td>
              <span className={statusPillClass(t.status)}>
                {STATUS_LABEL[t.status] ?? t.status}
              </span>
            </td>
            <td>
              <span className={ampelClass(t.ampelStatus)}>
                {AMPEL_LABEL[t.ampelStatus] ?? t.ampelStatus}
              </span>
            </td>
            <td>
              {t.klärungsTyp ? (
                <span className="pill pill-warn">
                  {KLAERUNG_LABEL[t.klärungsTyp] ?? t.klärungsTyp}
                </span>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
        {sorted.length === 0 && (
          <tr>
            <td
              colSpan={6}
              className="text-center"
              style={{ color: "var(--fg-subtle)", padding: 20 }}
            >
              {q.trim()
                ? `Keine Treffer für „${q}" in diesem Zeitraum.`
                : "Keine Termine im Zeitraum."}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function SortHeader({
  label,
  field,
  sortField,
  sortDir,
  onClick,
}: {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDir: SortDir;
  onClick: (f: SortField) => void;
}) {
  const active = sortField === field;
  return (
    <th
      onClick={() => onClick(field)}
      style={{
        cursor: "pointer",
        userSelect: "none",
        whiteSpace: "nowrap",
      }}
      title={`Nach ${label} sortieren`}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          color: active ? "var(--accent)" : undefined,
        }}
      >
        {label}
        <SortArrow active={active} dir={sortDir} />
      </span>
    </th>
  );
}

function SortArrow({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) {
    return (
      <svg
        width="10"
        height="10"
        viewBox="0 0 12 12"
        fill="none"
        style={{ opacity: 0.35 }}
      >
        <path
          d="M3 4.5l3-3 3 3M3 7.5l3 3 3-3"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
      <path
        d={dir === "asc" ? "M3 7.5l3-3 3 3" : "M3 4.5l3 3 3-3"}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function maKey(t: TabellenTermin): string {
  if (!t.mitarbeiter) return "￿"; // unzugewiesene ans Ende bei asc
  return `${t.mitarbeiter.nachname} ${t.mitarbeiter.vorname}`;
}

function fmtDT(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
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

function ampelClass(a: string): string {
  if (a === "GRUEN") return "pill ampel-gruen";
  if (a === "GELB") return "pill ampel-gelb";
  if (a === "ROT") return "pill ampel-rot";
  return "pill ampel-neutral";
}
