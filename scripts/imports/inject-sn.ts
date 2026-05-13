/**
 * Phase 3 — Inject staged Schwerin-Daten in die Tenant-DB.
 *
 * Liest scripts/imports/sn/staged/{mitarbeiter,patienten,serien}.json
 * und legt im Schwerin-Tenant an:
 *   - Anstellungsarten (auto, idempotent per code)
 *   - Qualifikationen (auto, idempotent per name)
 *   - Mitarbeiter (idempotent per personalnummer)
 *   - Patienten (idempotent per kundennummer)
 *   - QualifikationOnPatient + PatientMitarbeiterPräferenz
 *   - TerminSerien
 *   - Termine ab heute bis zeitraumEnde, mit MA-Zuweisung
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/inject-sn.ts [--tenant=schwerin] [--dry-run]
 */

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// .env aus Repo-Root laden BEVOR Imports auf process.env zugreifen.
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ENV_PATH = resolve(__dirname, "..", "..", ".env");
if (existsSync(ENV_PATH)) {
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
  }
}

import {
  loadKey,
  decrypt,
  encrypt,
} from "../../packages/core/src/crypto";
import { getRegistryClient } from "../../packages/prisma-registry/src/index";
import { getTenantClient } from "../../packages/prisma-tenant/src/index";
import {
  feiertagsSet,
  bundeslandForTenant,
} from "../../packages/core/src/feiertage";

const STAGED_DIR = join(__dirname, "sn", "staged");

// ─── Staged-Typen ─────────────────────────────────────────────────────────

type StagedMitarbeiter = {
  personalnummer: string;
  vorname: string;
  nachname: string;
  email: string;
  fahrzeug: "PKW" | "OEPNV";
  anstellungsCode: string;
  anstellungsStunden: number;
  qualifikationen: string[];
  startdatumAZ: string | null;
  status: "AKTIV" | "INAKTIV";
  _source: { csvId: string; rawName: string };
};

type StagedPatient = {
  kundennummer: string | null;
  vorname: string;
  nachname: string;
  strasse: string;
  plz: string;
  ort: string;
  geburtsdatum: string;
  telefon: string;
  email: string;
  versichertennummer: string;
  versicherung: string;
  pflegegrad: number | null;
  besonderheiten: string;
  zeitraumBeginn: string;
  zeitraumEnde: string;
  präferenzMa: string | null;
  qualifikationen: string[];
  _source: { csvId: string; rawName: string };
};

type StagedSerie = {
  patientKundennummer: string | null;
  patientName: string;
  wochentage: number[];
  uhrzeit: string;
  dauerMinuten: number;
  intervallWochen: 1 | 2 | 4;
  beginn: string;
  ende: string;
  confidence: 1 | 2 | 3;
  vergangeneTermineCount: number;
  mitarbeiterName: string;
  mitarbeiterCount: number;
  mitarbeiterBreakdown: Record<string, number>;
};

// ─── CLI-Args ──────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const tenantSlug =
  args.find((a) => a.startsWith("--tenant="))?.split("=")[1] ?? "schwerin";

console.log(`📦 Inject Schwerin-Daten (Tenant: ${tenantSlug})${dryRun ? " — DRY-RUN" : ""}`);
console.log();

// ─── Helpers ───────────────────────────────────────────────────────────────

function readStagedJson<T>(name: string): T {
  const path = join(STAGED_DIR, name);
  if (!existsSync(path)) {
    throw new Error(
      `Staged-Datei ${path} nicht gefunden. Erst clean-sn.ts ausführen.`,
    );
  }
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function normalizeName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function qualiRangFor(name: string): number {
  const n = name.toLowerCase();
  if (n.includes("pflegefachkraft")) return 4;
  if (n.includes("koordinator")) return 5;
  if (n.includes("hauswirtschaftliche")) return 2;
  return 2;
}

// ─── Hauptablauf ───────────────────────────────────────────────────────────

async function main() {
  // 1. Staged-Dateien laden
  const mitarbeiter = readStagedJson<StagedMitarbeiter[]>("mitarbeiter.json");
  const patienten = readStagedJson<StagedPatient[]>("patienten.json");
  const serien = readStagedJson<StagedSerie[]>("serien.json");

  console.log(`📂 Staged geladen:`);
  console.log(`   ${mitarbeiter.length} Mitarbeiter`);
  console.log(`   ${patienten.length} Patienten`);
  console.log(`   ${serien.length} Serien`);
  console.log();

  // 2. Tenant-DB-Verbindung
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant) {
    throw new Error(
      `Tenant '${tenantSlug}' nicht in Registry gefunden. Erst Tenant anlegen.`,
    );
  }
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(tenantSlug, dbUrl);

  console.log(`🔌 Verbunden mit ${tenantSlug}-Tenant-DB`);
  console.log();

  // 3. Anstellungsarten anlegen (idempotent)
  console.log("⚙️  Anstellungsarten …");
  const distinctAv = new Map<string, number>();
  for (const m of mitarbeiter) {
    distinctAv.set(m.anstellungsCode, m.anstellungsStunden);
  }
  const anstellungsartByCode = new Map<string, string>(); // code → id
  for (const [code, stunden] of distinctAv) {
    if (!dryRun) {
      const a = await db.anstellungsart.upsert({
        where: { code },
        create: { code, stunden, label: code },
        update: {},
      });
      anstellungsartByCode.set(code, a.id);
    } else {
      anstellungsartByCode.set(code, `dryrun-${code}`);
    }
    console.log(`   ${dryRun ? "WOULD CREATE" : "✓"} ${code} (${stunden}h)`);
  }
  console.log();

  // 4. Qualifikationen anlegen (idempotent)
  console.log("⚙️  Qualifikationen …");
  const distinctQualis = new Set<string>();
  for (const m of mitarbeiter) for (const q of m.qualifikationen) distinctQualis.add(q);
  for (const p of patienten) for (const q of p.qualifikationen) distinctQualis.add(q);
  const qualiByName = new Map<string, string>(); // name → id
  for (const name of distinctQualis) {
    const rang = qualiRangFor(name);
    if (!dryRun) {
      const q = await db.qualifikation.upsert({
        where: { name },
        create: { name, rang },
        update: {},
      });
      qualiByName.set(name, q.id);
    } else {
      qualiByName.set(name, `dryrun-${name}`);
    }
    console.log(`   ${dryRun ? "WOULD CREATE" : "✓"} ${name} (Rang ${rang})`);
  }
  console.log();

  // 5. Mitarbeiter anlegen (idempotent per personalnummer)
  console.log("👷 Mitarbeiter …");
  const maByNameKey = new Map<string, string>(); // normalizeName(raw) → maId
  let maCreated = 0;
  let maSkipped = 0;
  for (const m of mitarbeiter) {
    const existing = dryRun
      ? null
      : await db.mitarbeiter.findUnique({
          where: { personalnummer: m.personalnummer },
        });
    if (existing) {
      maByNameKey.set(normalizeName(m._source.rawName), existing.id);
      maSkipped++;
      continue;
    }
    if (!dryRun) {
      const anstellungsartId = anstellungsartByCode.get(m.anstellungsCode);
      if (!anstellungsartId) {
        console.warn(`   ⚠ ${m._source.rawName}: Anstellungsart fehlt — skip`);
        continue;
      }
      // MA-Adresse fehlt komplett im CSV — Placeholder setzen.
      // Owner muss nachpflegen (Routing/Wegzeiten brauchen Geo).
      const created = await db.mitarbeiter.create({
        data: {
          personalnummer: m.personalnummer,
          vorname: m.vorname,
          nachname: m.nachname,
          email: m.email,
          fahrzeug: m.fahrzeug,
          anstellungsartId,
          status: m.status,
          startdatumAZ: m.startdatumAZ ? new Date(m.startdatumAZ) : null,
          strasse: "(Adresse nachpflegen)",
          plz: tenantSlug === "schwerin" ? "19053" : tenantSlug === "berlin" ? "10115" : "01067",
          ort: tenantSlug === "schwerin" ? "Schwerin" : tenantSlug === "berlin" ? "Berlin" : "Dresden",
          qualifikationen: {
            create: m.qualifikationen
              .map((qn) => qualiByName.get(qn))
              .filter((id): id is string => !!id)
              .map((qualifikationId) => ({ qualifikationId })),
          },
        },
      });
      maByNameKey.set(normalizeName(m._source.rawName), created.id);
    } else {
      maByNameKey.set(normalizeName(m._source.rawName), `dryrun-${m.personalnummer}`);
    }
    maCreated++;
  }
  console.log(
    `   ${dryRun ? "WOULD CREATE" : "✓"} ${maCreated} neue MA · ${maSkipped} bereits vorhanden`,
  );
  console.log();

  // 6. Patienten anlegen (idempotent per kundennummer)
  console.log("🏥 Patienten …");
  const patIdByKnr = new Map<string, string>();
  const patIdByNameKey = new Map<string, string>();
  let patCreated = 0;
  let patSkipped = 0;
  for (const p of patienten) {
    // Skip-Check
    if (!dryRun && p.kundennummer) {
      const existing = await db.patient.findUnique({
        where: { kundennummer: p.kundennummer },
      });
      if (existing) {
        patIdByKnr.set(p.kundennummer, existing.id);
        patIdByNameKey.set(normalizeName(p._source.rawName), existing.id);
        patSkipped++;
        continue;
      }
    }

    if (!dryRun) {
      const created = await db.patient.create({
        data: {
          vorname: p.vorname,
          nachname: p.nachname,
          kundennummer: p.kundennummer,
          strasse: p.strasse,
          plz: p.plz,
          ort: p.ort,
          geocodedAddress: `${p.strasse}, ${p.plz} ${p.ort}`,
          geburtsdatumEnc: encrypt(p.geburtsdatum, key),
          telefonEnc: p.telefon ? encrypt(p.telefon, key) : null,
          email: p.email || null,
          versicherung: p.versicherung || null,
          versichertennummerEnc: p.versichertennummer
            ? encrypt(p.versichertennummer, key)
            : null,
          pflegegrad: p.pflegegrad,
          besonderheiten: p.besonderheiten || null,
          status: "AKTIV",
          zeitraumBeginn: new Date(p.zeitraumBeginn),
          zeitraumEnde: new Date(p.zeitraumEnde),
          benötigteQualis: {
            create: p.qualifikationen
              .map((qn) => qualiByName.get(qn))
              .filter((id): id is string => !!id)
              .map((qualifikationId) => ({ qualifikationId })),
          },
        },
      });
      if (p.kundennummer) patIdByKnr.set(p.kundennummer, created.id);
      patIdByNameKey.set(normalizeName(p._source.rawName), created.id);

      // MA-Präferenz
      if (p.präferenzMa) {
        const maId = maByNameKey.get(normalizeName(p.präferenzMa));
        if (maId) {
          await db.patientMitarbeiterPräferenz.create({
            data: {
              patientId: created.id,
              mitarbeiterId: maId,
              art: "BEVORZUGT",
              grund: "Aus CSV-Import (Nurse-Spalte)",
            },
          });
        }
      }
    } else {
      const id = `dryrun-${p.kundennummer ?? p.vorname}-${p.nachname}`;
      if (p.kundennummer) patIdByKnr.set(p.kundennummer, id);
      patIdByNameKey.set(normalizeName(p._source.rawName), id);
    }
    patCreated++;
  }
  console.log(
    `   ${dryRun ? "WOULD CREATE" : "✓"} ${patCreated} neue Patienten · ${patSkipped} bereits vorhanden`,
  );
  console.log();

  // 7. Serien + Termine anlegen
  console.log("📅 Serien + Termine …");
  const feiertage = feiertagsSet(bundeslandForTenant(tenantSlug));
  let serieCount = 0;
  let terminCount = 0;
  let skippedSerien = 0;

  for (const s of serien) {
    // Patient finden
    let patientId: string | undefined;
    if (s.patientKundennummer) patientId = patIdByKnr.get(s.patientKundennummer);
    if (!patientId)
      patientId = patIdByNameKey.get(normalizeName(s.patientName));
    if (!patientId) {
      console.warn(`   ⚠ Serie für '${s.patientName}': Patient nicht gefunden — skip`);
      skippedSerien++;
      continue;
    }

    // MA finden
    const maId = maByNameKey.get(normalizeName(s.mitarbeiterName));
    if (!maId) {
      console.warn(
        `   ⚠ Serie für '${s.patientName}': MA '${s.mitarbeiterName}' nicht gefunden — skip`,
      );
      skippedSerien++;
      continue;
    }

    const beginn = new Date(s.beginn);
    const ende = new Date(s.ende);
    const [hh, mm] = s.uhrzeit.split(":").map(Number) as [number, number];

    // Generiere Termin-Dates
    const terminDates: Date[] = [];
    let weekStart = new Date(beginn);
    weekStart.setHours(0, 0, 0, 0);
    // auf Montag der aktuellen Woche zurück
    const dow = weekStart.getDay() === 0 ? 7 : weekStart.getDay();
    weekStart.setDate(weekStart.getDate() - (dow - 1));

    while (weekStart <= ende) {
      for (const wochentag of s.wochentage) {
        const day = new Date(weekStart);
        day.setDate(weekStart.getDate() + (wochentag - 1));
        if (day < beginn || day > ende) continue;
        // Feiertage skippen
        const isoDay = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
        if (feiertage.has(isoDay)) continue;
        // Termin-Start mit Uhrzeit
        const start = new Date(day);
        start.setHours(hh, mm, 0, 0);
        terminDates.push(start);
      }
      const next = new Date(weekStart);
      next.setDate(next.getDate() + 7 * s.intervallWochen);
      weekStart = next;
    }

    if (dryRun) {
      serieCount++;
      terminCount += terminDates.length;
      continue;
    }

    // Idempotenz: skip wenn dieser Patient schon eine aktive Serie hat
    const existingSerie = await db.terminSerie.findFirst({
      where: { patientId, status: "AKTIV" },
    });
    if (existingSerie) {
      skippedSerien++;
      continue;
    }

    // Atomic per Serie
    await db.$transaction(async (tx) => {
      const serie = await tx.terminSerie.create({
        data: {
          patientId: patientId!,
          intervallWochen: s.intervallWochen,
          wochentage: s.wochentage,
          uhrzeit: s.uhrzeit,
          dauerMinuten: s.dauerMinuten,
          beginn,
          ende,
          status: "AKTIV",
        },
      });
      for (const start of terminDates) {
        const endTime = new Date(start.getTime() + s.dauerMinuten * 60_000);
        await tx.termin.create({
          data: {
            patientId: patientId!,
            serieId: serie.id,
            mitarbeiterId: maId,
            start,
            ende: endTime,
            dauerMinuten: s.dauerMinuten,
            status: "MITARBEITER_ZUGEWIESEN",
            zuweisungsTyp: "AUTOMATISCH",
            ampelStatus: "NICHT_ANALYSIERT",
          },
        });
      }
    });
    serieCount++;
    terminCount += terminDates.length;
  }
  console.log(
    `   ${dryRun ? "WOULD CREATE" : "✓"} ${serieCount} Serien · ${terminCount} Termine · ${skippedSerien} skipped`,
  );
  console.log();

  // 8. Final-Summary
  console.log("═".repeat(60));
  console.log(`${dryRun ? "DRY-RUN" : "INJECT"} abgeschlossen für '${tenantSlug}':`);
  console.log(`   Anstellungsarten: ${distinctAv.size}`);
  console.log(`   Qualifikationen:  ${distinctQualis.size}`);
  console.log(`   Mitarbeiter:      ${maCreated} neu · ${maSkipped} existed`);
  console.log(`   Patienten:        ${patCreated} neu · ${patSkipped} existed`);
  console.log(`   Serien:           ${serieCount}`);
  console.log(`   Termine:          ${terminCount}`);
  console.log("═".repeat(60));
  if (dryRun) {
    console.log();
    console.log("DRY-RUN — keine DB-Änderungen geschrieben.");
    console.log("Für echten Import: ohne --dry-run erneut starten.");
  }

  await registry.$disconnect();
}

main().catch((err) => {
  console.error("❌ Fehler:", err);
  process.exit(1);
});
