/**
 * Seed fuer den Musterstandort (Demo-Daten fuer Sales-Videos und Funktionstests).
 *
 * Erzeugt:
 *  - 17 Mitarbeiter (mit Pfleger-Accounts, Passwort "demo1234")
 *  - ~100 Patienten (Status-Mix, Pflegegrade verteilt)
 *  - Termin-Serien ueber 8 Wochen (4 zurueck + 4 voraus)
 *  - Termin-Status-Mix (durchgefuehrt / eingeplant / Entwurf / Ausfall / offen)
 *  - 1 MA-Blockung + Feiertags-Termine -> Klaerungs-Queue lebendig
 *  - Owner-Membership fuer Platform-Admin (kevin@kflow.systems)
 *
 * Idempotent ueber Kundennummern + Personalnummern. Mit --reset wird alles
 * im Musterstandort-Tenant vorher geleert.
 *
 * Aufruf:
 *   pnpm ab-planung seed:musterstandort
 *   pnpm ab-planung seed:musterstandort --reset
 */

import argon2 from "argon2";
import { addDays, addWeeks, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { loadKey, encrypt, decrypt } from "../packages/core/src/crypto";
import { feiertagsSet } from "../packages/core/src/feiertage";
import { generateSerieDates } from "../packages/core/src/date";
import { getRegistryClient } from "../packages/prisma-registry/src/index";
import { getTenantClient } from "../packages/prisma-tenant/src/index";

const TENANT_SLUG = "musterstandort";
const DEMO_PASSWORD = "demo1234";
const PLATFORM_ADMIN_EMAIL = "kevin@kflow.systems";

// ─── Adressen-Pool (Berlin-Twin, 30 Eintraege ueber die Stadt verteilt) ─────
const ADRESSEN: { strasse: string; plz: string; ort: string; lat: number; lng: number }[] = [
  { strasse: "Friedrichstrasse 100", plz: "10117", ort: "Berlin", lat: 52.5170, lng: 13.3889 },
  { strasse: "Kantstrasse 15", plz: "10623", ort: "Berlin", lat: 52.5063, lng: 13.3267 },
  { strasse: "Schoenhauser Allee 50", plz: "10437", ort: "Berlin", lat: 52.5414, lng: 13.4119 },
  { strasse: "Hermannstrasse 200", plz: "12049", ort: "Berlin", lat: 52.4716, lng: 13.4308 },
  { strasse: "Tempelhofer Damm 80", plz: "12101", ort: "Berlin", lat: 52.4658, lng: 13.3858 },
  { strasse: "Karl-Marx-Allee 100", plz: "10243", ort: "Berlin", lat: 52.5176, lng: 13.4359 },
  { strasse: "Muellerstrasse 60", plz: "13353", ort: "Berlin", lat: 52.5474, lng: 13.3656 },
  { strasse: "Greifswalder Strasse 90", plz: "10405", ort: "Berlin", lat: 52.5337, lng: 13.4377 },
  { strasse: "Kurfuerstenstrasse 30", plz: "10785", ort: "Berlin", lat: 52.5031, lng: 13.3556 },
  { strasse: "Frankfurter Allee 200", plz: "10365", ort: "Berlin", lat: 52.5145, lng: 13.4708 },
  { strasse: "Sonnenallee 100", plz: "12045", ort: "Berlin", lat: 52.4837, lng: 13.4506 },
  { strasse: "Prenzlauer Allee 70", plz: "10405", ort: "Berlin", lat: 52.5343, lng: 13.4205 },
  { strasse: "Warschauer Strasse 40", plz: "10243", ort: "Berlin", lat: 52.5099, lng: 13.4485 },
  { strasse: "Skalitzer Strasse 80", plz: "10999", ort: "Berlin", lat: 52.4995, lng: 13.4209 },
  { strasse: "Boxhagener Strasse 30", plz: "10245", ort: "Berlin", lat: 52.5123, lng: 13.4587 },
  { strasse: "Mehringdamm 50", plz: "10961", ort: "Berlin", lat: 52.4940, lng: 13.3886 },
  { strasse: "Yorckstrasse 70", plz: "10965", ort: "Berlin", lat: 52.4920, lng: 13.3792 },
  { strasse: "Bornholmer Strasse 10", plz: "10439", ort: "Berlin", lat: 52.5534, lng: 13.4084 },
  { strasse: "Schoenhauser Strasse 120", plz: "13355", ort: "Berlin", lat: 52.5520, lng: 13.4014 },
  { strasse: "Wedding Reinickendorfer Strasse 40", plz: "13347", ort: "Berlin", lat: 52.5474, lng: 13.3597 },
  { strasse: "Badstrasse 25", plz: "13357", ort: "Berlin", lat: 52.5500, lng: 13.3866 },
  { strasse: "Pasewalker Strasse 80", plz: "13127", ort: "Berlin", lat: 52.5934, lng: 13.4185 },
  { strasse: "Tegelweg 5", plz: "13507", ort: "Berlin", lat: 52.5894, lng: 13.2891 },
  { strasse: "Spandauer Damm 200", plz: "14059", ort: "Berlin", lat: 52.5217, lng: 13.2799 },
  { strasse: "Heerstrasse 100", plz: "14055", ort: "Berlin", lat: 52.5168, lng: 13.2671 },
  { strasse: "Potsdamer Strasse 130", plz: "10783", ort: "Berlin", lat: 52.4998, lng: 13.3635 },
  { strasse: "Hauptstrasse 50", plz: "10827", ort: "Berlin", lat: 52.4849, lng: 13.3522 },
  { strasse: "Bundesallee 80", plz: "10717", ort: "Berlin", lat: 52.4886, lng: 13.3263 },
  { strasse: "Konstanzer Strasse 20", plz: "10707", ort: "Berlin", lat: 52.4937, lng: 13.3158 },
  { strasse: "Stresemannstrasse 40", plz: "10963", ort: "Berlin", lat: 52.5046, lng: 13.3784 },
];

// ─── Namen-Pools (deutsch, je 30 Eintraege) ─────────────────────────────────
const VORNAMEN_M = [
  "Klaus", "Heinz", "Wolfgang", "Guenter", "Manfred", "Helmut", "Werner", "Karl",
  "Horst", "Dieter", "Peter", "Hans", "Gerhard", "Juergen", "Bernd", "Walter",
  "Rolf", "Eberhard", "Joachim", "Friedrich", "Martin", "Andreas", "Stefan",
  "Thomas", "Michael", "Christian", "Markus", "Frank", "Bernhard", "Erich",
];
const VORNAMEN_F = [
  "Brigitte", "Ingrid", "Helga", "Christa", "Renate", "Erika", "Ursula",
  "Marianne", "Edith", "Hilde", "Gisela", "Inge", "Karin", "Monika", "Gertrud",
  "Hannelore", "Waltraud", "Elisabeth", "Margarete", "Doris", "Sabine",
  "Petra", "Andrea", "Susanne", "Birgit", "Claudia", "Heike", "Martina",
  "Angelika", "Gabriele",
];
const NACHNAMEN = [
  "Mueller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner",
  "Becker", "Schulz", "Hoffmann", "Schaefer", "Koch", "Bauer", "Richter",
  "Klein", "Wolf", "Schroeder", "Neumann", "Schwarz", "Zimmermann", "Krueger",
  "Hartmann", "Lange", "Schmitt", "Werner", "Krause", "Lehmann", "Koehler",
  "Herrmann", "Walter",
];
const MA_VORNAMEN = [
  "Anita", "Sabine", "Petra", "Andrea", "Susanne", "Birgit", "Karin", "Monika",
  "Stefan", "Thomas", "Michael", "Andreas", "Frank", "Jens", "Martina",
  "Heike", "Bettina",
];
const MA_NACHNAMEN = [
  "Bornmann", "Werner", "Roth", "Lange", "Koehler", "Vogel", "Frank", "Walter",
  "Jung", "Hahn", "Becker", "Hoffmann", "Schmitt", "Krause", "Richter",
  "Meyer", "Schwarz",
];

const QUALIS = [
  { name: "Pflegefachkraft", rang: 5 },
  { name: "Pflegehilfskraft", rang: 3 },
  { name: "Hauswirtschaftliche Fachkraft", rang: 2 },
  { name: "Betreuungsassistenz §43b", rang: 1 },
];

const ANSTELLUNGSARTEN = [
  { code: "VZ40", stunden: 40, label: "Vollzeit 40h" },
  { code: "TZ30", stunden: 30, label: "Teilzeit 30h" },
  { code: "TZ25", stunden: 25, label: "Teilzeit 25h" },
  { code: "TZ20", stunden: 20, label: "Teilzeit 20h" },
  { code: "GFB", stunden: 10, label: "Geringfuegig" },
];

const VERSICHERER = ["AOK", "Barmer", "TK", "DAK", "IKK", "Privatversicherung"];

const BESONDERHEITEN_POOL = [
  null, null, null, null, null, // 60% kein Eintrag
  "Schwerhoerig, bitte deutlich sprechen",
  "Schluessel beim Nachbarn (Familie Schmidt, OG)",
  "Hat einen kleinen Hund - Vorsicht beim Klingeln",
  "Bevorzugt morgens",
  "Geduldig sein, redet langsam",
  "Diabetes - Vorsicht mit Suessigkeiten",
  "Rollator, braucht Hilfe beim Aufstehen",
  "Sehr ordentlich, bitte alles zurueck an seinen Platz",
];

// ─── Demo-Pfleger-Hash einmalig vorab generieren ────────────────────────────
async function hashDemoPassword(): Promise<string> {
  return argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    timeCost: 3,
    memoryCost: 1 << 16,
    parallelism: 1,
    hashLength: 32,
  });
}

// ─── Reset (loescht alle Daten im Tenant + Memberships) ─────────────────────
async function resetTenant(db: ReturnType<typeof getTenantClient>): Promise<void> {
  console.log("[reset] Loesche alle Tenant-Daten ...");
  await db.terminMitarbeiter.deleteMany({});
  await db.terminHistory.deleteMany({});
  await db.termin.deleteMany({});
  await db.terminSerie.deleteMany({});
  await db.mitarbeiterBlockung.deleteMany({});
  await db.qualifikationOnMitarbeiter.deleteMany({});
  await db.patientMitarbeiterPräferenz.deleteMany({});
  await db.qualifikationOnPatient.deleteMany({});
  await db.patient.deleteMany({});
  await db.mitarbeiter.deleteMany({});
  await db.qualifikation.deleteMany({});
  await db.anstellungsart.deleteMany({});
  await db.distanceCache.deleteMany({});

  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: TENANT_SLUG } });
  if (tenant) {
    // Memberships fuer Pfleger-GlobalUser (mit Email auf @musterstandort.de) raus
    const memberships = await registry.membership.findMany({
      where: { tenantId: tenant.id },
      include: { globalUser: true },
    });
    for (const m of memberships) {
      if (m.globalUser.email.endsWith(`@${TENANT_SLUG}.example`)) {
        // Membership zuerst loeschen wegen FK
        await registry.membership.delete({ where: { id: m.id } });
        // Wenn der GlobalUser keine anderen Memberships hat -> User loeschen
        const otherMemberships = await registry.membership.count({
          where: { globalUserId: m.globalUserId },
        });
        if (otherMemberships === 0) {
          await registry.globalUser.delete({ where: { id: m.globalUserId } });
        }
      }
    }
  }
  console.log("[reset] OK");
}

// ─── Helper: tagesgenaues Datum auf Uhrzeit setzen ──────────────────────────
function withTime(date: Date, uhrzeit: string, dauerMinuten: number): { start: Date; ende: Date } {
  const [h, m] = uhrzeit.split(":").map(Number) as [number, number];
  const start = new Date(date);
  start.setHours(h, m, 0, 0);
  const ende = new Date(start.getTime() + dauerMinuten * 60_000);
  return { start, ende };
}

// ─── Status fuer Termin abhaengig vom Datum ─────────────────────────────────
function pickTerminStatus(
  start: Date,
  now: Date,
  i: number,
): { status: "DURCHGEFUEHRT" | "EINGEPLANT" | "ENTWURF" | "OFFEN" | "AUSFALL"; needsAssign: boolean } {
  const daysFromNow = (start.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);

  if (daysFromNow < -1) {
    // Vergangenheit: 92% durchgefuehrt, 5% Ausfall, sonst durchgefuehrt
    if (i % 20 === 0) return { status: "AUSFALL", needsAssign: true };
    return { status: "DURCHGEFUEHRT", needsAssign: true };
  }
  if (daysFromNow < 14) {
    // Naechste 2 Wochen: alles eingeplant (mit MA)
    return { status: "EINGEPLANT", needsAssign: true };
  }
  if (daysFromNow < 28) {
    // 2-4 Wochen voraus: 70% eingeplant, 25% Entwurf, 5% offen
    if (i % 20 === 0) return { status: "OFFEN", needsAssign: false };
    if (i % 4 === 0) return { status: "ENTWURF", needsAssign: true };
    return { status: "EINGEPLANT", needsAssign: true };
  }
  // 4+ Wochen voraus: 60% Entwurf, 40% offen
  if (i % 5 < 2) return { status: "OFFEN", needsAssign: false };
  return { status: "ENTWURF", needsAssign: true };
}

// ─── MA-Zuweisung mit einfacher Konflikt-Avoidance ──────────────────────────
type MaSlot = { maId: string; busyUntil: Map<string, Date> };

function pickMaForTermin(
  mas: MaSlot[],
  start: Date,
  ende: Date,
  preferIndex: number,
): MaSlot | null {
  const dayKey = `${start.getFullYear()}-${start.getMonth()}-${start.getDate()}`;
  // Round-Robin mit Konflikt-Check
  for (let offset = 0; offset < mas.length; offset++) {
    const ma = mas[(preferIndex + offset) % mas.length]!;
    const busy = ma.busyUntil.get(dayKey);
    if (!busy || busy <= start) {
      ma.busyUntil.set(dayKey, ende);
      return ma;
    }
  }
  return null;
}

// ─── Haupt-Seed ─────────────────────────────────────────────────────────────
export async function seedMusterstandort(opts: { reset?: boolean }): Promise<void> {
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: TENANT_SLUG } });
  if (!tenant) {
    throw new Error(
      `Tenant '${TENANT_SLUG}' nicht in Registry. Erst: pnpm ab-planung tenant:create --slug=${TENANT_SLUG} --name="Musterstandort"`,
    );
  }
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(TENANT_SLUG, dbUrl);

  if (opts.reset) await resetTenant(db);

  console.log(`[musterstandort] Hash Demo-Passwort ...`);
  const demoPasswordHash = await hashDemoPassword();

  // ─── Owner-Membership fuer Platform-Admin sicherstellen ───────────────────
  console.log(`[musterstandort] Owner-Membership fuer ${PLATFORM_ADMIN_EMAIL} ...`);
  const platformAdmin = await registry.globalUser.findUnique({
    where: { email: PLATFORM_ADMIN_EMAIL },
  });
  if (!platformAdmin) {
    throw new Error(
      `Platform-Admin '${PLATFORM_ADMIN_EMAIL}' nicht gefunden. Erst admin:create.`,
    );
  }
  // Owner-Membership in ALLEN Tenants (Berlin, Dresden, Schwerin, Musterstandort)
  const allTenants = await registry.tenant.findMany({ where: { status: "AKTIV" } });
  for (const t of allTenants) {
    await registry.membership.upsert({
      where: {
        globalUserId_tenantId_role: {
          globalUserId: platformAdmin.id,
          tenantId: t.id,
          role: "OWNER",
        },
      },
      create: {
        globalUserId: platformAdmin.id,
        tenantId: t.id,
        role: "OWNER",
      },
      update: {},
    });
    console.log(`  ✓ ${PLATFORM_ADMIN_EMAIL} ist OWNER in '${t.slug}'`);
  }

  // ─── Qualifikationen + Anstellungsarten ───────────────────────────────────
  console.log(`[musterstandort] Qualifikationen + Anstellungsarten ...`);
  await db.qualifikation.createMany({ data: QUALIS, skipDuplicates: true });
  await db.anstellungsart.createMany({ data: ANSTELLUNGSARTEN, skipDuplicates: true });

  const qualis = await db.qualifikation.findMany();
  const anstellungen = await db.anstellungsart.findMany();
  const qPflegefach = qualis.find((q) => q.name === "Pflegefachkraft")!;
  const qHilfs = qualis.find((q) => q.name === "Pflegehilfskraft")!;
  const qHaus = qualis.find((q) => q.name === "Hauswirtschaftliche Fachkraft")!;
  const qBetreuung = qualis.find((q) => q.name === "Betreuungsassistenz §43b")!;

  await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });

  // ─── 17 Mitarbeiter ───────────────────────────────────────────────────────
  console.log(`[musterstandort] 17 Mitarbeiter (mit Pfleger-Accounts) ...`);
  // Verteilung: 1 Koordinator (VZ40 + Pflegefach), 2 Pflegefachkraefte (VZ40/TZ30),
  // 8 Hilfs (TZ20/TZ25/TZ30), 4 Hauswirtschaft (TZ20/GFB), 2 Betreuung (GFB/TZ20)
  const maProfile: { qualiId: string; ansCode: string }[] = [
    { qualiId: qPflegefach.id, ansCode: "VZ40" }, // Koordinator
    { qualiId: qPflegefach.id, ansCode: "VZ40" },
    { qualiId: qPflegefach.id, ansCode: "TZ30" },
    { qualiId: qHilfs.id, ansCode: "TZ30" },
    { qualiId: qHilfs.id, ansCode: "TZ30" },
    { qualiId: qHilfs.id, ansCode: "TZ25" },
    { qualiId: qHilfs.id, ansCode: "TZ25" },
    { qualiId: qHilfs.id, ansCode: "TZ25" },
    { qualiId: qHilfs.id, ansCode: "TZ20" },
    { qualiId: qHilfs.id, ansCode: "TZ20" },
    { qualiId: qHilfs.id, ansCode: "TZ20" },
    { qualiId: qHaus.id, ansCode: "TZ20" },
    { qualiId: qHaus.id, ansCode: "TZ20" },
    { qualiId: qHaus.id, ansCode: "GFB" },
    { qualiId: qHaus.id, ansCode: "GFB" },
    { qualiId: qBetreuung.id, ansCode: "GFB" },
    { qualiId: qBetreuung.id, ansCode: "TZ20" },
  ];

  const maRecords: MaSlot[] = [];

  for (let i = 0; i < maProfile.length; i++) {
    const profile = maProfile[i]!;
    const vorname = MA_VORNAMEN[i % MA_VORNAMEN.length]!;
    const nachname = MA_NACHNAMEN[(i * 3) % MA_NACHNAMEN.length]!;
    const adr = ADRESSEN[i % ADRESSEN.length]!;
    const personalnummer = `MST-${String(1001 + i).padStart(4, "0")}`;
    const email = `${vorname.toLowerCase()}.${nachname.toLowerCase()}@${TENANT_SLUG}.example`;
    const ansArt = anstellungen.find((a) => a.code === profile.ansCode)!;

    // 1. GlobalUser anlegen (oder upserten) mit Demo-Passwort
    const globalUser = await registry.globalUser.upsert({
      where: { email },
      create: {
        email,
        displayName: `${vorname} ${nachname}`,
        passwordHash: demoPasswordHash,
        status: "ACTIVE",
      },
      update: {
        passwordHash: demoPasswordHash,
        status: "ACTIVE",
      },
    });

    // 2. Pfleger-Membership
    await registry.membership.upsert({
      where: {
        globalUserId_tenantId_role: {
          globalUserId: globalUser.id,
          tenantId: tenant.id,
          role: "PFLEGER",
        },
      },
      create: {
        globalUserId: globalUser.id,
        tenantId: tenant.id,
        role: "PFLEGER",
      },
      update: {},
    });

    // 3. Mitarbeiter im Tenant
    const ma = await db.mitarbeiter.upsert({
      where: { personalnummer },
      create: {
        globalUserId: globalUser.id,
        vorname,
        nachname,
        personalnummer,
        email,
        telefonEnc: encrypt(`+49 30 ${1000000 + i * 137}`, key),
        strasse: adr.strasse,
        plz: adr.plz,
        ort: adr.ort,
        latitude: adr.lat,
        longitude: adr.lng,
        geocodedAddress: `${adr.strasse}, ${adr.plz} ${adr.ort}`,
        fahrzeug: i % 4 === 3 ? "OEPNV" : "PKW",
        anstellungsartId: ansArt.id,
        status: "AKTIV",
        startdatumAZ: addDays(new Date(), -365 - i * 30),
      },
      update: { globalUserId: globalUser.id },
    });
    await db.qualifikationOnMitarbeiter.upsert({
      where: {
        mitarbeiterId_qualifikationId: { mitarbeiterId: ma.id, qualifikationId: profile.qualiId },
      },
      create: { mitarbeiterId: ma.id, qualifikationId: profile.qualiId },
      update: {},
    });
    maRecords.push({ maId: ma.id, busyUntil: new Map() });
  }

  // ─── MA-Blockung als Demo-Wuerzung (Urlaub) ────────────────────────────────
  const urlaubMaId = maRecords[3]!.maId; // 4. Mitarbeiter hat Urlaub
  const urlaubVon = addDays(new Date(), 7);
  urlaubVon.setHours(0, 0, 0, 0);
  const urlaubBis = addDays(urlaubVon, 7);
  urlaubBis.setHours(23, 59, 59, 999);
  await db.mitarbeiterBlockung.create({
    data: {
      mitarbeiterId: urlaubMaId,
      vonDatum: urlaubVon,
      bisDatum: urlaubBis,
      grund: "URLAUB",
      notiz: "Sommerurlaub geplant",
    },
  });
  console.log(`[musterstandort] Demo-Urlaub fuer MA #4 angelegt (${urlaubVon.toISOString().slice(0, 10)} - ${urlaubBis.toISOString().slice(0, 10)})`);

  // ─── 100 Patienten ────────────────────────────────────────────────────────
  console.log(`[musterstandort] 100 Patienten ...`);
  const feiertage = feiertagsSet("BE");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const heuteMo = startOfWeek(today, { weekStartsOn: 1, locale: de });
  const beginn = addWeeks(heuteMo, -4);
  const ende = addWeeks(heuteMo, 8);

  // Pflegegrad-Verteilung
  const pflegegradVerteilung: number[] = [];
  for (let i = 0; i < 10; i++) pflegegradVerteilung.push(1);
  for (let i = 0; i < 25; i++) pflegegradVerteilung.push(2);
  for (let i = 0; i < 30; i++) pflegegradVerteilung.push(3);
  for (let i = 0; i < 20; i++) pflegegradVerteilung.push(4);
  for (let i = 0; i < 15; i++) pflegegradVerteilung.push(5);

  let terminCounter = 0;
  let serieCounter = 0;

  for (let i = 0; i < 100; i++) {
    const female = i % 2 === 0;
    const vorname = female ? VORNAMEN_F[i % VORNAMEN_F.length]! : VORNAMEN_M[i % VORNAMEN_M.length]!;
    const nachname = NACHNAMEN[(i * 7) % NACHNAMEN.length]!;
    const adr = ADRESSEN[i % ADRESSEN.length]!;
    const kundennummer = `MST-P-${String(2000 + i).padStart(4, "0")}`;
    const pflegegrad = pflegegradVerteilung[i % pflegegradVerteilung.length]!;
    const versicherung = VERSICHERER[i % VERSICHERER.length]!;
    // Status: 90 AKTIV, 5 INAKTIV, 3 GEKUENDIGT, 2 GESTORBEN
    const status: "AKTIV" | "INAKTIV" | "GEKUENDIGT" | "GESTORBEN" =
      i < 90 ? "AKTIV" : i < 95 ? "INAKTIV" : i < 98 ? "GEKUENDIGT" : "GESTORBEN";

    const patient = await db.patient.upsert({
      where: { kundennummer },
      create: {
        vorname,
        nachname,
        kundennummer,
        geburtsdatumEnc: encrypt(
          `19${30 + (i % 35)}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`,
          key,
        ),
        strasse: adr.strasse,
        plz: adr.plz,
        ort: adr.ort,
        latitude: adr.lat + (Math.random() - 0.5) * 0.004,
        longitude: adr.lng + (Math.random() - 0.5) * 0.004,
        geocodedAddress: `${adr.strasse}, ${adr.plz} ${adr.ort}`,
        telefonEnc: encrypt(`+49 30 ${2000000 + i * 173}`, key),
        email: i % 6 === 0 ? `${vorname.toLowerCase()}.${nachname.toLowerCase()}@example.de` : null,
        versicherung,
        versichertennummerEnc: encrypt(`A${String(100000000 + i * 7).padStart(9, "0")}`, key),
        pflegegrad,
        besonderheiten: BESONDERHEITEN_POOL[i % BESONDERHEITEN_POOL.length] ?? null,
        notfallkontakt:
          i % 4 === 0 ? `Tochter Frau ${NACHNAMEN[(i + 5) % NACHNAMEN.length]}, +49 30 ${9000000 + i}` : null,
        status,
        zeitraumBeginn: beginn,
      },
      update: {},
    });

    // Quali-Bedarf
    const benötigteQuali =
      pflegegrad >= 4 ? qPflegefach.id : pflegegrad >= 2 ? qHilfs.id : qHaus.id;
    await db.qualifikationOnPatient.upsert({
      where: {
        patientId_qualifikationId: { patientId: patient.id, qualifikationId: benötigteQuali },
      },
      create: { patientId: patient.id, qualifikationId: benötigteQuali },
      update: {},
    });

    if (status !== "AKTIV") continue;

    // ─── Serie + Termine ────────────────────────────────────────────────────
    const intervall: 1 | 2 = i % 5 === 0 ? 2 : 1;
    const wochentageOptions = [[1, 4], [2, 5], [3], [1, 3, 5], [2], [1, 4]];
    const wochentage = wochentageOptions[i % wochentageOptions.length]!;
    const uhrzeitOptions = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "13:00", "14:00", "15:00", "15:30", "16:00"];
    const uhrzeit = uhrzeitOptions[i % uhrzeitOptions.length]!;
    const dauerOptions = [30, 45, 60, 75, 90];
    const dauer = dauerOptions[i % dauerOptions.length]!;

    const serie = await db.terminSerie.create({
      data: {
        patientId: patient.id,
        intervallWochen: intervall,
        wochentage,
        uhrzeit,
        dauerMinuten: dauer,
        beginn,
        ende,
        status: "AKTIV",
      },
    });
    serieCounter++;

    const dates = generateSerieDates({
      beginn,
      ende,
      intervallWochen: intervall,
      wochentage,
      feiertage,
    });

    for (let dIdx = 0; dIdx < dates.length; dIdx++) {
      const d = dates[dIdx]!;
      const { start, ende: enderT } = withTime(d.date, uhrzeit, dauer);

      const { status: terminStatus, needsAssign } = pickTerminStatus(start, today, i + dIdx);

      let mitarbeiterId: string | null = null;
      if (needsAssign) {
        // Check ob MA wegen Urlaub blockiert ist (vereinfacht: skip wenn im Urlaubs-Zeitraum)
        const skipUrlaub = start >= urlaubVon && start <= urlaubBis;
        const maSlot = pickMaForTermin(
          maRecords.filter((m) => !skipUrlaub || m.maId !== urlaubMaId),
          start,
          enderT,
          i,
        );
        mitarbeiterId = maSlot?.maId ?? null;
        if (!mitarbeiterId) {
          // Konflikt - kann nicht zugewiesen werden, landet in Klaerung
        }
      }

      await db.termin.create({
        data: {
          patientId: patient.id,
          serieId: serie.id,
          mitarbeiterId,
          start,
          ende: enderT,
          dauerMinuten: dauer,
          status: terminStatus,
          ampelStatus: "NICHT_ANALYSIERT",
          zuweisungsTyp: mitarbeiterId ? "AUTOMATISCH" : null,
          klärungsTyp: d.fallsOnFeiertag
            ? "FEIERTAG"
            : terminStatus === "OFFEN" && !mitarbeiterId
              ? "NEU_ANGELEGT_KEIN_MA"
              : null,
          freigegebenAm: terminStatus === "EINGEPLANT" || terminStatus === "DURCHGEFUEHRT"
            ? addDays(start, -1)
            : null,
          freigegebenVon: terminStatus === "EINGEPLANT" || terminStatus === "DURCHGEFUEHRT"
            ? platformAdmin.id
            : null,
          ausfallGrund: terminStatus === "AUSFALL" ? "Krankheit kurzfristig gemeldet" : null,
        },
      });
      terminCounter++;
    }
  }

  // ─── Zusammenfassung ──────────────────────────────────────────────────────
  const counts = {
    qualis: await db.qualifikation.count(),
    anstellung: await db.anstellungsart.count(),
    mitarbeiter: await db.mitarbeiter.count(),
    patienten: await db.patient.count(),
    aktivPatienten: await db.patient.count({ where: { status: "AKTIV" } }),
    serien: await db.terminSerie.count(),
    termine: await db.termin.count(),
    durchgefuehrt: await db.termin.count({ where: { status: "DURCHGEFUEHRT" } }),
    eingeplant: await db.termin.count({ where: { status: "EINGEPLANT" } }),
    entwurf: await db.termin.count({ where: { status: "ENTWURF" } }),
    offen: await db.termin.count({ where: { status: "OFFEN" } }),
    ausfall: await db.termin.count({ where: { status: "AUSFALL" } }),
    klaerungen: await db.termin.count({ where: { klärungsTyp: { not: null } } }),
  };
  console.log("");
  console.log(`✅ Musterstandort-Seed komplett:`);
  console.log(`   ${counts.mitarbeiter} Mitarbeiter (alle mit Pfleger-Account, Passwort: ${DEMO_PASSWORD})`);
  console.log(`   ${counts.patienten} Patienten (${counts.aktivPatienten} aktiv)`);
  console.log(`   ${counts.serien} Termin-Serien, ${counts.termine} Termine`);
  console.log(`   davon ${counts.durchgefuehrt} durchgefuehrt, ${counts.eingeplant} eingeplant, ${counts.entwurf} im Entwurf, ${counts.offen} offen, ${counts.ausfall} Ausfall`);
  console.log(`   ${counts.klaerungen} Termine in Klaerungs-Queue (Feiertage / kein MA)`);
  console.log("");
  console.log(`👤 Owner-Login: ${PLATFORM_ADMIN_EMAIL} (bestehender Platform-Admin)`);
  console.log(`👥 Pfleger-Login: <vorname>.<nachname>@${TENANT_SLUG}.example / ${DEMO_PASSWORD}`);
}
