/**
 * Cleanup-Skript für Schwerin-Daten-Import.
 *
 * Liest die 3 CSV-Dateien (Mitarbeiter, Patients, Appointments),
 * bereinigt + joined + erkennt Termin-Pattern, schreibt:
 *   scripts/imports/sn/staged/{mitarbeiter,patienten,serien,rejects}.json
 *   scripts/imports/sn/report.md
 *
 * KEIN DB-Zugriff. Phase 3 (inject-sn.ts) schreibt dann tatsächlich in die DB.
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/clean-sn.ts [<mitarbeiter.csv> <patients.csv> <appointments.csv>]
 *
 * Default-Pfade:
 *   <mitarbeiter> = scripts/imports/sn/raw/Mitarbeiter.csv
 *   <patients>    = scripts/imports/sn/raw/Patients.csv
 *   <appointments>= scripts/imports/sn/raw/Appointments.csv
 *
 * Fallback wenn raw/ nicht existiert: nutzt C:\Users\Kevin\Downloads\export.SN - *.csv
 */

import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsvFile, type CsvRow } from "./csv-parser";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, "..", "..");

const STAGED_DIR = join(PROJECT_ROOT, "scripts", "imports", "sn", "staged");
const REPORT_PATH = join(PROJECT_ROOT, "scripts", "imports", "sn", "report.md");

const DEFAULT_RAW_DIR = join(PROJECT_ROOT, "scripts", "imports", "sn", "raw");
const DOWNLOADS_FALLBACK = "C:\\Users\\Kevin\\Downloads";

const HEUTE = new Date();
HEUTE.setHours(0, 0, 0, 0);
const ZEITRAUM_ENDE = new Date(HEUTE);
ZEITRAUM_ENDE.setDate(ZEITRAUM_ENDE.getDate() + 60);

// ─── Output-Typen ─────────────────────────────────────────────────────────

type StagedMitarbeiter = {
  personalnummer: string;
  vorname: string;
  nachname: string;
  email: string;
  fahrzeug: "PKW" | "OEPNV";
  anstellungsCode: string;
  anstellungsStunden: number;
  qualifikationen: string[];
  startdatumAZ: string | null; // ISO YYYY-MM-DD
  status: "AKTIV" | "INAKTIV";
  /** Quell-Daten zur Nachverfolgung */
  _source: { csvId: string; rawName: string };
};

type StagedPatient = {
  kundennummer: string | null;
  vorname: string;
  nachname: string;
  strasse: string;
  plz: string;
  ort: string;
  geburtsdatum: string; // ISO YYYY-MM-DD
  telefon: string;
  email: string;
  versichertennummer: string;
  versicherung: string;
  pflegegrad: number | null;
  besonderheiten: string;
  zeitraumBeginn: string; // ISO YYYY-MM-DD
  zeitraumEnde: string; // ISO YYYY-MM-DD (heute + 60d)
  präferenzMa: string | null; // MA-Name (Match per Name)
  qualifikationen: string[];
  _source: { csvId: string; rawName: string };
};

type StagedSerie = {
  patientKundennummer: string | null;
  patientName: string;
  wochentage: number[]; // 1=Mo, 7=So
  uhrzeit: string; // "HH:MM"
  dauerMinuten: number;
  intervallWochen: 1 | 2 | 4;
  beginn: string; // ISO YYYY-MM-DD
  ende: string;
  confidence: 1 | 2 | 3;
  vergangeneTermineCount: number;
  /** Häufigster Mitarbeiter aus den CSV-Terminen — wird beim Inject als MA zugewiesen */
  mitarbeiterName: string;
  mitarbeiterCount: number;
  /** Bei Multi-MA-Patienten: alle MA mit Count, für Co-MA-Anlage später */
  mitarbeiterBreakdown: Record<string, number>;
};

type Reject = {
  kategorie: "patient" | "termin" | "mitarbeiter";
  rawName: string;
  rawId?: string;
  reason: string;
  details?: Record<string, string>;
};

// ─── Helpers ───────────────────────────────────────────────────────────────

function parseGermanDate(s: string): string | null {
  // "DD/MM/YYYY" oder "DD.MM.YYYY"
  const t = s.trim();
  if (!t) return null;
  const m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(t);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = `${yyyy}-${mm!.padStart(2, "0")}-${dd!.padStart(2, "0")}`;
  if (Number.isNaN(new Date(`${d}T00:00:00`).getTime())) return null;
  return d;
}

function parseIsoDate(s: string): string | null {
  // "1937-04-06"
  const t = s.trim();
  if (!t) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (!m) return null;
  const [, y, mo, d] = m;
  const iso = `${y}-${mo!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  if (Number.isNaN(new Date(`${iso}T00:00:00`).getTime())) return null;
  return iso;
}

function parseDateTime(s: string): Date | null {
  // "2025-11-03 07:00"
  const t = s.trim();
  if (!t) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const iso = `${y}-${mo!.padStart(2, "0")}-${d!.padStart(2, "0")}T${h!.padStart(2, "0")}:${mi!.padStart(2, "0")}:00`;
  const dt = new Date(iso);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function splitName(full: string): { vorname: string; nachname: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { vorname: "", nachname: "" };
  if (parts.length === 1) return { vorname: "", nachname: parts[0]! };
  const nachname = parts.at(-1)!;
  const vorname = parts.slice(0, -1).join(" ");
  return { vorname, nachname };
}

function parseAdresse(s: string): { strasse: string; plz: string; ort: string } | null {
  // "Speicherstraße 59, 19055 Schwerin"
  // "Obotritenring 91, 19053  Schwerin" (doppelter Space)
  const t = s.trim().replace(/\s+/g, " ");
  if (!t) return null;
  const m = /^(.+?),\s*(\d{5})\s+(.+)$/.exec(t);
  if (!m) return null;
  return {
    strasse: m[1]!.trim(),
    plz: m[2]!,
    ort: m[3]!.trim(),
  };
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

function pflegegradFromStr(s: string): number | null {
  const t = s.replace(/"/g, "").trim();
  if (!t) return null;
  const n = parseInt(t, 10);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
}

function dauerStundenToMinuten(s: string): number | null {
  // "1.00" oder "1,5" → Minuten
  const t = s.replace(",", ".").trim();
  if (!t) return null;
  const f = parseFloat(t);
  if (!Number.isFinite(f) || f <= 0) return null;
  return Math.round(f * 60);
}

function normalizeName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? Math.round((s[mid - 1]! + s[mid]!) / 2) : s[mid]!;
}

// AV-Code → Stunden
function stundenAusAV(code: string): number {
  const c = code.trim().toUpperCase();
  if (c === "GFB") return 10;
  const m = /^(?:TZ|VZ)(\d{1,2})$/.exec(c);
  if (m) return parseInt(m[1]!, 10);
  return 20; // Default
}

// Bereich → Quali-Rang (Heuristik)
function qualiRang(name: string): number {
  const n = name.toLowerCase();
  if (n.includes("pflegefachkraft")) return 4;
  if (n.includes("koordinator")) return 5;
  if (n.includes("hauswirtschaftliche")) return 2;
  return 2;
}

// Insurance-Normalisierung (Top-Mapping)
const INSURANCE_NORM: Record<string, string> = {
  barmer: "BARMER",
  "techniker krankenkasse": "Techniker Krankenkasse",
  tk: "Techniker Krankenkasse",
  "kkh kaufmännische krankenkasse": "KKH",
  kkh: "KKH",
  aok: "AOK",
  "aok nordost": "AOK Nordost",
  dak: "DAK-Gesundheit",
};
function normalizeInsurance(s: string): string {
  const k = s.trim().toLowerCase();
  return INSURANCE_NORM[k] ?? s.trim();
}

// ─── Mitarbeiter-Mapping ───────────────────────────────────────────────────

function mapMitarbeiter(rows: CsvRow[]): {
  mitarbeiter: StagedMitarbeiter[];
  byName: Map<string, StagedMitarbeiter>;
  rejects: Reject[];
} {
  const out: StagedMitarbeiter[] = [];
  const rejects: Reject[] = [];
  const byName = new Map<string, StagedMitarbeiter>();

  for (const r of rows) {
    const rawName = r["Name"] ?? "";
    if (!rawName.trim()) {
      rejects.push({
        kategorie: "mitarbeiter",
        rawName: "(leer)",
        rawId: r["id"],
        reason: "Name leer",
      });
      continue;
    }
    const aktivFlag = (r["Aktiv"] ?? "").trim().toLowerCase() === "true";
    const austritt = (r["Austritt"] ?? "").trim();
    const status = aktivFlag && !austritt ? "AKTIV" : "INAKTIV";

    const { vorname, nachname } = splitName(rawName);
    const av = (r["AV"] ?? "TZ20").trim().toUpperCase();
    const bereich = (r["Bereich"] ?? "").trim();
    const fahrten = (r["Fahrten mit"] ?? "").trim();
    const perNr = (r["Per.-Nr."] ?? r["Per. - Nr."] ?? r["Per. - Nr"] ?? "").trim();
    const email = (r["eMail-Adresse"] ?? "").trim().toLowerCase();
    const eintritt = parseGermanDate(r["Eintritt"] ?? "");

    const ma: StagedMitarbeiter = {
      personalnummer: perNr ? `SN-${perNr}` : `SN-id${r["id"]}`,
      vorname,
      nachname,
      email,
      fahrzeug: fahrten.toUpperCase().includes("PKW") ? "PKW" : "OEPNV",
      anstellungsCode: av || "TZ20",
      anstellungsStunden: stundenAusAV(av),
      qualifikationen: bereich ? [bereich] : ["Hauswirtschaftliche Fachkraft"],
      startdatumAZ: eintritt,
      status,
      _source: { csvId: r["id"] ?? "", rawName },
    };
    out.push(ma);
    byName.set(normalizeName(rawName), ma);
  }
  return { mitarbeiter: out, byName, rejects };
}

// ─── Termin-Pre-Processing (für Pattern-Detection später) ─────────────────

type ParsedAppointment = {
  rawId: string;
  patientNameRaw: string;
  patientNameNorm: string;
  maNameRaw: string;
  maNameNorm: string;
  start: Date | null;
  dauerMinuten: number | null;
  intervall: string; // "Wöchentlich" / "14-tägig" / etc.
};

function preprocessAppointments(rows: CsvRow[]): {
  appointments: ParsedAppointment[];
  rejects: Reject[];
} {
  const out: ParsedAppointment[] = [];
  const rejects: Reject[] = [];

  for (const r of rows) {
    const patientName = (r["Patient"] ?? "").trim();
    const maName = (r["Mitarbeiter"] ?? "").trim();
    const dt = parseDateTime(r["Date/time slot"] ?? "");
    const dauer = dauerStundenToMinuten(r["Einsatzdauer"] ?? "");

    if (!patientName) {
      rejects.push({
        kategorie: "termin",
        rawName: "(leer)",
        rawId: r["id"],
        reason: "Patient-Name leer",
      });
      continue;
    }
    if (!maName) {
      rejects.push({
        kategorie: "termin",
        rawName: patientName,
        rawId: r["id"],
        reason: "Mitarbeiter-Name leer",
      });
      continue;
    }
    if (!dt) {
      rejects.push({
        kategorie: "termin",
        rawName: patientName,
        rawId: r["id"],
        reason: "Datum/Uhrzeit fehlt oder ungültig",
        details: { value: r["Date/time slot"] ?? "" },
      });
      continue;
    }

    out.push({
      rawId: r["id"] ?? "",
      patientNameRaw: patientName,
      patientNameNorm: normalizeName(patientName),
      maNameRaw: maName,
      maNameNorm: normalizeName(maName),
      start: dt,
      dauerMinuten: dauer,
      intervall: (r["Intervall"] ?? "").trim(),
    });
  }
  return { appointments: out, rejects };
}

// ─── Patient-Mapping ──────────────────────────────────────────────────────

function mapPatienten(
  rows: CsvRow[],
  appointmentsByPatient: Map<string, ParsedAppointment[]>,
  maByName: Map<string, StagedMitarbeiter>,
): { patienten: StagedPatient[]; rejects: Reject[] } {
  const out: StagedPatient[] = [];
  const rejects: Reject[] = [];

  for (const r of rows) {
    const rawName = (r["Name"] ?? "").trim();
    if (!rawName) {
      rejects.push({
        kategorie: "patient",
        rawName: "(leer)",
        rawId: r["id"],
        reason: "Name leer",
      });
      continue;
    }
    const adresse = parseAdresse(r["Address"] ?? "");
    const geburt = parseIsoDate(r["Date of birth"] ?? "");

    if (!adresse) {
      rejects.push({
        kategorie: "patient",
        rawName,
        rawId: r["id"],
        reason: "Adresse fehlt oder nicht parsbar",
        details: { Address: r["Address"] ?? "" },
      });
      continue;
    }
    if (!geburt) {
      rejects.push({
        kategorie: "patient",
        rawName,
        rawId: r["id"],
        reason: "Geburtsdatum fehlt oder ungültig",
        details: { "Date of birth": r["Date of birth"] ?? "" },
      });
      continue;
    }

    const { vorname, nachname } = splitName(rawName);
    const pflegegrad = pflegegradFromStr(r["Pflegegrad"] ?? "");
    const nurseRaw = (r["Nurse"] ?? "").trim();
    const präferenzMa =
      nurseRaw && maByName.has(normalizeName(nurseRaw)) ? nurseRaw : null;

    // Zeitraum-Beginn: frühester Termin für diesen Patient, sonst heute
    const myAppts = appointmentsByPatient.get(normalizeName(rawName)) ?? [];
    let zeitraumBeginn = isoDate(HEUTE);
    if (myAppts.length > 0) {
      const earliest = myAppts.reduce(
        (min, a) => (a.start && (!min || a.start < min) ? a.start : min),
        null as Date | null,
      );
      if (earliest) zeitraumBeginn = isoDate(earliest);
    }

    // Quali-Bedarf: alle bekommen mindestens Hauswirtschaftliche Fachkraft,
    // ab Pflegegrad ≥4 zusätzlich Pflegefachkraft
    const qualifikationen: string[] = ["Hauswirtschaftliche Fachkraft"];
    if (pflegegrad != null && pflegegrad >= 4) {
      qualifikationen.push("Pflegefachkraft");
    }

    out.push({
      kundennummer: (r["Kundennummer"] ?? "").trim() || null,
      vorname,
      nachname,
      strasse: adresse.strasse,
      plz: adresse.plz,
      ort: adresse.ort,
      geburtsdatum: geburt,
      telefon: (r["Phone"] ?? "").trim(),
      email: (r["Email"] ?? "").trim().toLowerCase(),
      versichertennummer: (r["Vers.-Nr"] ?? "").trim(),
      versicherung: normalizeInsurance(r["Insurance name"] ?? ""),
      pflegegrad,
      besonderheiten: (r["Besonderheiten"] ?? "").trim(),
      zeitraumBeginn,
      zeitraumEnde: isoDate(ZEITRAUM_ENDE),
      präferenzMa,
      qualifikationen,
      _source: { csvId: r["id"] ?? "", rawName },
    });
  }
  return { patienten: out, rejects };
}

// ─── Pattern-Detection für Serien ──────────────────────────────────────────

function detectSerien(
  patienten: StagedPatient[],
  patientCsvRows: CsvRow[],
  appointmentsByPatient: Map<string, ParsedAppointment[]>,
): StagedSerie[] {
  // Map: Kundennummer → Patient.Intervall (aus CSV)
  const intervallByKnr = new Map<string, string>();
  for (const r of patientCsvRows) {
    const knr = (r["Kundennummer"] ?? "").trim();
    if (knr) intervallByKnr.set(knr, (r["Intervall"] ?? "").trim());
  }

  const out: StagedSerie[] = [];

  for (const p of patienten) {
    const apptKey = normalizeName(p._source.rawName);
    const apts = appointmentsByPatient.get(apptKey) ?? [];
    // Senke Schwelle auf ≥1 Termin — jeder Patient mit CSV-Termin
    // bekommt eine Serie. Confidence reflektiert die Datenlage.
    if (apts.length < 1) continue;

    // Wochentage zählen
    const dayCount = new Map<number, number>();
    const timesByDay = new Map<number, number[]>();
    const dauern: number[] = [];
    // MA-Zuweisung: häufigster MA aus den CSV-Terminen für diesen Patient
    const maCount = new Map<string, number>();
    for (const a of apts) {
      if (!a.start) continue;
      const dow = ((a.start.getDay() + 6) % 7) + 1; // 1=Mo..7=So
      dayCount.set(dow, (dayCount.get(dow) ?? 0) + 1);
      const slot = a.start.getHours() * 60 + a.start.getMinutes();
      const arr = timesByDay.get(dow) ?? [];
      arr.push(slot);
      timesByDay.set(dow, arr);
      if (a.dauerMinuten) dauern.push(a.dauerMinuten);
      if (a.maNameRaw) {
        maCount.set(a.maNameRaw, (maCount.get(a.maNameRaw) ?? 0) + 1);
      }
    }
    if (maCount.size === 0) continue; // ohne MA-Zuweisung keine Serie

    // Wochentage die ≥25% der Termine ausmachen (bei wenig Daten: alle die ≥1x)
    const threshold = apts.length <= 2 ? 1 : Math.max(1, Math.ceil(apts.length * 0.25));
    const wochentage = [...dayCount.entries()]
      .filter(([, c]) => c >= threshold)
      .map(([d]) => d)
      .sort((a, b) => a - b);
    if (wochentage.length === 0) continue;

    // Median-Uhrzeit über alle relevanten Slots
    const allSlots: number[] = [];
    for (const dow of wochentage) {
      const arr = timesByDay.get(dow) ?? [];
      allSlots.push(...arr);
    }
    if (allSlots.length === 0) continue;
    const medSlot = median(allSlots);
    const uhrzeit = `${pad2(Math.floor(medSlot / 60))}:${pad2(medSlot % 60)}`;

    const dauerMinuten = dauern.length > 0 ? median(dauern) : 60;

    // Intervall aus Patient.CSV oder Heuristik
    const knr = p.kundennummer ?? "";
    const intervallRaw = (intervallByKnr.get(knr) ?? "").toLowerCase();
    let intervallWochen: 1 | 2 | 4 = 1;
    if (intervallRaw.includes("14")) intervallWochen = 2;
    else if (intervallRaw.includes("monat")) intervallWochen = 4;

    // Häufigsten MA bestimmen (= zugewiesener Mitarbeiter für diese Serie)
    const sortedMa = [...maCount.entries()].sort((a, b) => b[1] - a[1]);
    const [maName, maHits] = sortedMa[0]!;
    const mitarbeiterBreakdown: Record<string, number> = {};
    for (const [n, c] of sortedMa) mitarbeiterBreakdown[n] = c;

    // Confidence: wie viele Termine passen ins Pattern (Wochentag + Uhrzeit ±30min)
    const targetSlot = medSlot;
    let matched = 0;
    for (const a of apts) {
      if (!a.start) continue;
      const dow = ((a.start.getDay() + 6) % 7) + 1;
      if (!wochentage.includes(dow)) continue;
      const slot = a.start.getHours() * 60 + a.start.getMinutes();
      if (Math.abs(slot - targetSlot) > 30) continue;
      matched++;
    }
    // Bei nur 1 Termin: niedrigste Confidence; ≥0.8 ist 3 Sterne
    let confidence: 1 | 2 | 3;
    if (apts.length === 1) {
      confidence = 1;
    } else {
      const ratio = matched / apts.length;
      confidence = ratio >= 0.8 ? 3 : ratio >= 0.6 ? 2 : 1;
    }

    out.push({
      patientKundennummer: p.kundennummer,
      patientName: p._source.rawName,
      wochentage,
      uhrzeit,
      dauerMinuten,
      intervallWochen,
      beginn: isoDate(HEUTE),
      ende: isoDate(ZEITRAUM_ENDE),
      confidence,
      vergangeneTermineCount: apts.length,
      mitarbeiterName: maName,
      mitarbeiterCount: maHits,
      mitarbeiterBreakdown,
    });
  }
  return out;
}

// ─── Termin-Mismatches finden (orphan-Patients) ────────────────────────────

function findApptMismatches(
  appts: ParsedAppointment[],
  patienten: StagedPatient[],
  maByName: Map<string, StagedMitarbeiter>,
): { rejects: Reject[] } {
  const patientNorm = new Set(
    patienten.map((p) => normalizeName(p._source.rawName)),
  );
  const rejects: Reject[] = [];

  // Eindeutige Patient-Namen aus Termine die NICHT in Patient-Liste sind
  const seenOrphans = new Set<string>();
  const seenMaOrphans = new Set<string>();
  for (const a of appts) {
    if (!patientNorm.has(a.patientNameNorm) && !seenOrphans.has(a.patientNameNorm)) {
      seenOrphans.add(a.patientNameNorm);
      rejects.push({
        kategorie: "termin",
        rawName: a.patientNameRaw,
        rawId: a.rawId,
        reason: "Patient-Name nicht in Patients-CSV gefunden (orphan)",
      });
    }
    if (!maByName.has(a.maNameNorm) && !seenMaOrphans.has(a.maNameNorm)) {
      seenMaOrphans.add(a.maNameNorm);
      rejects.push({
        kategorie: "termin",
        rawName: a.maNameRaw,
        rawId: a.rawId,
        reason: "Mitarbeiter-Name nicht in Mitarbeiter-CSV gefunden",
      });
    }
  }
  return { rejects };
}

// ─── Markdown-Report ───────────────────────────────────────────────────────

function buildReport(args: {
  mitarbeiter: StagedMitarbeiter[];
  patienten: StagedPatient[];
  serien: StagedSerie[];
  rejects: Reject[];
  totalRawPatients: number;
  totalRawTermine: number;
  totalRawMitarbeiter: number;
}): string {
  const { mitarbeiter, patienten, serien, rejects } = args;

  const rejectByKategorie = new Map<string, Reject[]>();
  for (const r of rejects) {
    const list = rejectByKategorie.get(r.kategorie) ?? [];
    list.push(r);
    rejectByKategorie.set(r.kategorie, list);
  }

  const grpReasons = (cat: "patient" | "termin" | "mitarbeiter") => {
    const m = new Map<string, number>();
    for (const r of rejectByKategorie.get(cat) ?? []) {
      m.set(r.reason, (m.get(r.reason) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  const pflegegradStats = new Map<string, number>();
  for (const p of patienten) {
    const k = p.pflegegrad?.toString() ?? "—";
    pflegegradStats.set(k, (pflegegradStats.get(k) ?? 0) + 1);
  }

  const versicherungStats = new Map<string, number>();
  for (const p of patienten) {
    if (p.versicherung) {
      versicherungStats.set(p.versicherung, (versicherungStats.get(p.versicherung) ?? 0) + 1);
    }
  }
  const topVersicherung = [...versicherungStats.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const serienConfidence = new Map<number, number>();
  for (const s of serien) {
    serienConfidence.set(s.confidence, (serienConfidence.get(s.confidence) ?? 0) + 1);
  }

  const orphanPatients = rejects
    .filter((r) => r.kategorie === "termin" && r.reason.includes("orphan"))
    .slice(0, 20);

  // Sample-Patient (1)
  const samplePat = patienten[0];
  const sampleSerie = serien[0];

  const lines: string[] = [];
  lines.push(`# Schwerin-Import — Bereinigungs-Report`);
  lines.push("");
  lines.push(`Generiert: ${new Date().toLocaleString("de-DE")}`);
  lines.push("");
  lines.push(`## Zusammenfassung`);
  lines.push("");
  lines.push(`| Kategorie | Quelle (CSV) | Bereinigt | Reject |`);
  lines.push(`|---|---|---|---|`);
  lines.push(
    `| Mitarbeiter | ${args.totalRawMitarbeiter} | **${mitarbeiter.length}** | ${(rejectByKategorie.get("mitarbeiter") ?? []).length} |`,
  );
  lines.push(
    `| Patienten | ${args.totalRawPatients} | **${patienten.length}** | ${(rejectByKategorie.get("patient") ?? []).length} |`,
  );
  lines.push(
    `| Termine (für Pattern-Detection) | ${args.totalRawTermine} | — | ${(rejectByKategorie.get("termin") ?? []).length} |`,
  );
  lines.push(
    `| Termin-Serien (aus Pattern abgeleitet) | — | **${serien.length}** | — |`,
  );
  lines.push("");
  lines.push(`## Mitarbeiter`);
  lines.push("");
  const aktivCount = mitarbeiter.filter((m) => m.status === "AKTIV").length;
  lines.push(`- Aktiv: **${aktivCount}** · Inaktiv: ${mitarbeiter.length - aktivCount}`);
  lines.push(`- Fahrzeug PKW: ${mitarbeiter.filter((m) => m.fahrzeug === "PKW").length}`);
  lines.push(`- Fahrzeug ÖPNV: ${mitarbeiter.filter((m) => m.fahrzeug === "OEPNV").length}`);
  const avCount = new Map<string, number>();
  for (const m of mitarbeiter) avCount.set(m.anstellungsCode, (avCount.get(m.anstellungsCode) ?? 0) + 1);
  lines.push(`- Anstellungsarten: ${[...avCount.entries()].map(([k, v]) => `${k} (${v})`).join(", ")}`);
  lines.push("");
  lines.push(`### Mitarbeiter-Liste`);
  lines.push("");
  lines.push(`| Per.-Nr. | Name | AV | Bereich | Fahrz. | Eintritt | Status |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  for (const m of mitarbeiter) {
    lines.push(
      `| ${m.personalnummer} | ${m.vorname} ${m.nachname} | ${m.anstellungsCode} | ${m.qualifikationen.join("+")} | ${m.fahrzeug} | ${m.startdatumAZ ?? "—"} | ${m.status} |`,
    );
  }
  lines.push("");
  lines.push(`## Patienten`);
  lines.push("");
  lines.push(`- Mit Telefon: ${patienten.filter((p) => p.telefon).length}`);
  lines.push(`- Mit Versichertennummer: ${patienten.filter((p) => p.versichertennummer).length}`);
  lines.push(`- Mit Pflegegrad: ${patienten.filter((p) => p.pflegegrad != null).length}`);
  lines.push(`- Mit Kundennummer: ${patienten.filter((p) => p.kundennummer).length}`);
  lines.push(`- Mit MA-Präferenz: ${patienten.filter((p) => p.präferenzMa).length}`);
  lines.push("");
  lines.push(`### Pflegegrad-Verteilung`);
  for (const [k, v] of [...pflegegradStats.entries()].sort()) {
    lines.push(`- PG ${k}: ${v}`);
  }
  lines.push("");
  lines.push(`### Top-5 Versicherer`);
  for (const [k, v] of topVersicherung) lines.push(`- ${k}: ${v}`);
  lines.push("");
  lines.push(`### Reject-Gründe — Patienten`);
  for (const [reason, n] of grpReasons("patient")) {
    lines.push(`- ${reason}: **${n}**`);
  }
  lines.push("");
  if ((rejectByKategorie.get("patient") ?? []).length > 0) {
    lines.push(`### Erste 10 abgelehnte Patienten`);
    lines.push("");
    lines.push(`| ID | Name | Grund |`);
    lines.push(`|---|---|---|`);
    for (const r of (rejectByKategorie.get("patient") ?? []).slice(0, 10)) {
      lines.push(`| ${r.rawId ?? "—"} | ${r.rawName} | ${r.reason} |`);
    }
    lines.push("");
  }

  lines.push(`## Termine (nur für Pattern-Detection genutzt — nicht ins System importiert)`);
  lines.push("");
  lines.push(`### Reject-Gründe — Termine`);
  for (const [reason, n] of grpReasons("termin")) {
    lines.push(`- ${reason}: **${n}**`);
  }
  lines.push("");
  if (orphanPatients.length > 0) {
    lines.push(`### Patient-Namen in Termin-CSV ohne Match in Patients-CSV (orphans)`);
    lines.push("");
    for (const r of orphanPatients) lines.push(`- ${r.rawName}`);
    lines.push("");
  }

  lines.push(`## Termin-Serien (aus Pattern abgeleitet)`);
  lines.push("");
  lines.push(`- Confidence 3 (≥80% Match): **${serienConfidence.get(3) ?? 0}**`);
  lines.push(`- Confidence 2 (60–79%): ${serienConfidence.get(2) ?? 0}`);
  lines.push(`- Confidence 1 (<60%): ${serienConfidence.get(1) ?? 0}`);
  lines.push("");
  lines.push(
    `Patienten, die KEINE Serie bekommen (weil <3 Termine in CSV oder kein Pattern): **${patienten.length - serien.length}** — diese müssen vom Owner via „Termine erstellen"-Wizard manuell angelegt werden.`,
  );
  lines.push("");
  if (serien.length > 0) {
    lines.push(`### Erste 25 Serien`);
    lines.push("");
    lines.push(
      `| Patient | Wochentage | Uhrzeit | Dauer | Intervall | MA-Zuweisung | CSV-Termine | Confidence |`,
    );
    lines.push(`|---|---|---|---|---|---|---|---|`);
    const dayLbl = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    for (const s of serien.slice(0, 25)) {
      const days = s.wochentage.map((d) => dayLbl[d]).join("+");
      const interv =
        s.intervallWochen === 1
          ? "wöchentl."
          : s.intervallWochen === 2
            ? "14-tägig"
            : "monatl.";
      const maBreakdown = Object.entries(s.mitarbeiterBreakdown)
        .map(([n, c]) => `${n} (${c})`)
        .join(", ");
      lines.push(
        `| ${s.patientName} | ${days} | ${s.uhrzeit} | ${s.dauerMinuten}min | ${interv} | ${maBreakdown} | ${s.vergangeneTermineCount} | ${"★".repeat(s.confidence)} |`,
      );
    }
    lines.push("");
  }

  // Termin-Generierung-Preview
  lines.push(`### Erwartete Termin-Generierung (ab heute bis ${isoDate(ZEITRAUM_ENDE)})`);
  lines.push("");
  let totalGeneriertTermine = 0;
  for (const s of serien) {
    const wochen = Math.ceil(60 / 7 / s.intervallWochen);
    totalGeneriertTermine += wochen * s.wochentage.length;
  }
  lines.push(
    `Aus ${serien.length} Serien werden beim Inject ~**${totalGeneriertTermine} Termine** angelegt (60 Tage / Intervall × Wochentage pro Serie).`,
  );
  lines.push("");

  if (samplePat) {
    lines.push(`## Sample-Patient (Preview)`);
    lines.push("");
    lines.push("```json");
    // Source ist intern, weglassen aus Preview
    const { _source, ...preview } = samplePat;
    void _source;
    lines.push(JSON.stringify(preview, null, 2));
    lines.push("```");
    lines.push("");
  }
  if (sampleSerie) {
    lines.push(`## Sample-Serie (Preview)`);
    lines.push("");
    lines.push("```json");
    lines.push(JSON.stringify(sampleSerie, null, 2));
    lines.push("```");
    lines.push("");
  }

  lines.push(`---`);
  lines.push("");
  lines.push(`## Nächster Schritt`);
  lines.push("");
  lines.push(`1. Diesen Report sichten — passen die Zahlen und Sample-Daten?`);
  lines.push(`2. Bei Anpassungsbedarf: Cleanup-Regeln in \`scripts/imports/clean-sn.ts\` anpassen und neu ausführen.`);
  lines.push(`3. Wenn OK: \`pnpm tsx scripts/imports/inject-sn.ts --dry-run\` (Phase 3, kommt als nächstes Skript).`);
  lines.push("");

  return lines.join("\n");
}

// ─── Hauptablauf ───────────────────────────────────────────────────────────

function resolvePath(arg: string | undefined, defaultName: string): string {
  if (arg) return arg;
  // 1. raw/ Folder im Project
  const local = join(DEFAULT_RAW_DIR, defaultName);
  if (existsSync(local)) return local;
  // 2. Downloads-Fallback (Windows-spezifisch, für Kevin's Setup)
  const dl = join(DOWNLOADS_FALLBACK, `export.SN - ${defaultName}`);
  if (existsSync(dl)) return dl;
  throw new Error(
    `CSV nicht gefunden. Lege Datei in ${local} ab oder gib Pfad als Argument an.`,
  );
}

function main(): void {
  const [, , maArg, patArg, apptArg] = process.argv;
  const maPath = resolvePath(maArg, "Mitarbeiter.csv");
  const patPath = resolvePath(patArg, "Patients.csv");
  const apptPath = resolvePath(apptArg, "Appointments.csv");

  console.log(`📥 Lade Daten aus:`);
  console.log(`   Mitarbeiter: ${maPath}`);
  console.log(`   Patienten:   ${patPath}`);
  console.log(`   Termine:     ${apptPath}`);
  console.log();

  const ma = parseCsvFile(maPath);
  const pat = parseCsvFile(patPath);
  const appt = parseCsvFile(apptPath);

  console.log(`📊 Rohdaten:`);
  console.log(`   ${ma.rows.length} Mitarbeiter`);
  console.log(`   ${pat.rows.length} Patienten`);
  console.log(`   ${appt.rows.length} Termine`);
  console.log();

  // Pipeline
  const { mitarbeiter, byName: maByName, rejects: maRejects } = mapMitarbeiter(ma.rows);
  const { appointments, rejects: apptParseRejects } = preprocessAppointments(appt.rows);

  // Termine pro Patient gruppieren (für Patient-Mapping + Pattern-Detection)
  const apptsByPatient = new Map<string, ParsedAppointment[]>();
  for (const a of appointments) {
    const list = apptsByPatient.get(a.patientNameNorm) ?? [];
    list.push(a);
    apptsByPatient.set(a.patientNameNorm, list);
  }

  const { patienten, rejects: patRejects } = mapPatienten(
    pat.rows,
    apptsByPatient,
    maByName,
  );

  const { rejects: mismatchRejects } = findApptMismatches(
    appointments,
    patienten,
    maByName,
  );

  const serien = detectSerien(patienten, pat.rows, apptsByPatient);

  const allRejects = [
    ...maRejects,
    ...patRejects,
    ...apptParseRejects,
    ...mismatchRejects,
  ];

  // Output-Verzeichnis
  mkdirSync(STAGED_DIR, { recursive: true });
  writeFileSync(
    join(STAGED_DIR, "mitarbeiter.json"),
    JSON.stringify(mitarbeiter, null, 2),
    "utf-8",
  );
  writeFileSync(
    join(STAGED_DIR, "patienten.json"),
    JSON.stringify(patienten, null, 2),
    "utf-8",
  );
  writeFileSync(
    join(STAGED_DIR, "serien.json"),
    JSON.stringify(serien, null, 2),
    "utf-8",
  );
  writeFileSync(
    join(STAGED_DIR, "rejects.json"),
    JSON.stringify(allRejects, null, 2),
    "utf-8",
  );

  // Report
  const report = buildReport({
    mitarbeiter,
    patienten,
    serien,
    rejects: allRejects,
    totalRawMitarbeiter: ma.rows.length,
    totalRawPatients: pat.rows.length,
    totalRawTermine: appt.rows.length,
  });
  writeFileSync(REPORT_PATH, report, "utf-8");

  console.log(`✅ Bereinigung abgeschlossen:`);
  console.log(`   ${mitarbeiter.length} Mitarbeiter → staged/mitarbeiter.json`);
  console.log(`   ${patienten.length} Patienten   → staged/patienten.json`);
  console.log(`   ${serien.length} Serien        → staged/serien.json`);
  console.log(`   ${allRejects.length} Rejects      → staged/rejects.json`);
  console.log(`   📄 Report:    ${REPORT_PATH}`);
  console.log();
  console.log(`Nächster Schritt: Report sichten, dann Phase 3 (inject-sn.ts).`);
}

main();
