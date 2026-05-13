/**
 * Minimaler Demo-Seed fuer den Berlin-Tenant: 5 Mitarbeiter aus Berlin + 1 Test-Patient.
 *
 * Hintergrund: Berlin/Dresden/Schwerin laufen leer (echter Daten-Import folgt).
 * Fuer interne Klick-Tests ist es aber praktisch, ein Minimum an Realitaet zu haben,
 * ohne den volumigen Musterstandort-Seed.
 *
 * Erzeugt:
 *  - 5 Mitarbeiter mit Pfleger-Accounts (Passwort "demo1234"), Adressen aus Berlin
 *  - 1 Testpatient ("Anna Testfrau") mit Berliner Adresse + Pflegegrad 2
 *  - Qualifikationen + Anstellungsarten als Basis-Set falls noch nicht vorhanden
 *
 * Idempotent ueber Personalnummern/Kundennummer. Mehrfache Aufrufe sind safe.
 *
 * Aufruf:
 *   pnpm ab-planung seed:berlin-demo
 */

import argon2 from "argon2";
import { addDays } from "date-fns";
import { loadKey, encrypt, decrypt } from "../packages/core/src/crypto";
import { getRegistryClient } from "../packages/prisma-registry/src/index";
import { getTenantClient } from "../packages/prisma-tenant/src/index";

const TENANT_SLUG = "berlin";
const DEMO_PASSWORD = "demo1234";

const QUALIS = [
  { name: "Pflegefachkraft", rang: 5 },
  { name: "Pflegehilfskraft", rang: 3 },
  { name: "Hauswirtschaftliche Fachkraft", rang: 2 },
];

const ANSTELLUNGSARTEN = [
  { code: "VZ40", stunden: 40, label: "Vollzeit 40h" },
  { code: "TZ30", stunden: 30, label: "Teilzeit 30h" },
  { code: "TZ20", stunden: 20, label: "Teilzeit 20h" },
  { code: "GFB", stunden: 10, label: "Geringfuegig" },
];

// 5 realistische Berliner Mitarbeiter-Adressen
const MITARBEITER = [
  {
    vorname: "Anita",
    nachname: "Bornmann",
    strasse: "Friedrichstrasse 100",
    plz: "10117",
    ort: "Berlin",
    lat: 52.5170,
    lng: 13.3889,
    quali: "Pflegefachkraft",
    anstellung: "VZ40",
    fahrzeug: "PKW" as const,
    telefon: "+49 30 12345601",
  },
  {
    vorname: "Sabine",
    nachname: "Werner",
    strasse: "Schoenhauser Allee 50",
    plz: "10437",
    ort: "Berlin",
    lat: 52.5414,
    lng: 13.4119,
    quali: "Pflegefachkraft",
    anstellung: "TZ30",
    fahrzeug: "PKW" as const,
    telefon: "+49 30 12345602",
  },
  {
    vorname: "Thomas",
    nachname: "Lange",
    strasse: "Karl-Marx-Allee 100",
    plz: "10243",
    ort: "Berlin",
    lat: 52.5176,
    lng: 13.4359,
    quali: "Pflegehilfskraft",
    anstellung: "TZ30",
    fahrzeug: "OEPNV" as const,
    telefon: "+49 30 12345603",
  },
  {
    vorname: "Petra",
    nachname: "Koehler",
    strasse: "Hermannstrasse 200",
    plz: "12049",
    ort: "Berlin",
    lat: 52.4716,
    lng: 13.4308,
    quali: "Pflegehilfskraft",
    anstellung: "TZ20",
    fahrzeug: "PKW" as const,
    telefon: "+49 30 12345604",
  },
  {
    vorname: "Michael",
    nachname: "Roth",
    strasse: "Tempelhofer Damm 80",
    plz: "12101",
    ort: "Berlin",
    lat: 52.4658,
    lng: 13.3858,
    quali: "Hauswirtschaftliche Fachkraft",
    anstellung: "GFB",
    fahrzeug: "PKW" as const,
    telefon: "+49 30 12345605",
  },
];

// 1 Testpatient
const PATIENT = {
  vorname: "Anna",
  nachname: "Testfrau",
  geburtsdatum: "1948-04-12",
  strasse: "Kantstrasse 15",
  plz: "10623",
  ort: "Berlin",
  lat: 52.5063,
  lng: 13.3267,
  telefon: "+49 30 99887766",
  email: "anna.testfrau@example.de",
  kundennummer: "BER-P-DEMO-001",
  versicherung: "AOK",
  versichertennummer: "A123456789",
  pflegegrad: 2,
  besonderheiten: "Schluessel beim Nachbarn (1. OG rechts)",
  notfallkontakt: "Tochter Frau Schmidt, +49 30 11223344",
  benoetigteQuali: "Pflegehilfskraft",
};

async function hashDemoPassword(): Promise<string> {
  return argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    timeCost: 3,
    memoryCost: 1 << 16,
    parallelism: 1,
    hashLength: 32,
  });
}

export async function seedBerlinDemo(): Promise<void> {
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: TENANT_SLUG } });
  if (!tenant) {
    throw new Error(`Tenant '${TENANT_SLUG}' nicht in Registry.`);
  }
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(TENANT_SLUG, dbUrl);

  console.log(`[berlin-demo] Hash Demo-Passwort ...`);
  const demoPasswordHash = await hashDemoPassword();

  console.log(`[berlin-demo] Qualifikationen + Anstellungsarten ...`);
  await db.qualifikation.createMany({ data: QUALIS, skipDuplicates: true });
  await db.anstellungsart.createMany({ data: ANSTELLUNGSARTEN, skipDuplicates: true });

  const qualis = await db.qualifikation.findMany();
  const anstellungen = await db.anstellungsart.findMany();

  // ScoringConfig falls noch nicht vorhanden
  await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });

  // ─── 5 Mitarbeiter ────────────────────────────────────────────────────────
  console.log(`[berlin-demo] 5 Mitarbeiter mit Pfleger-Accounts ...`);
  for (let i = 0; i < MITARBEITER.length; i++) {
    const m = MITARBEITER[i]!;
    const personalnummer = `BER-${String(1001 + i).padStart(4, "0")}`;
    const email = `${m.vorname.toLowerCase()}.${m.nachname.toLowerCase()}@berlin.example`;
    const quali = qualis.find((q) => q.name === m.quali)!;
    const ansArt = anstellungen.find((a) => a.code === m.anstellung)!;

    // 1. GlobalUser mit Demo-Passwort
    const globalUser = await registry.globalUser.upsert({
      where: { email },
      create: {
        email,
        displayName: `${m.vorname} ${m.nachname}`,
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
        vorname: m.vorname,
        nachname: m.nachname,
        personalnummer,
        email,
        telefonEnc: encrypt(m.telefon, key),
        strasse: m.strasse,
        plz: m.plz,
        ort: m.ort,
        latitude: m.lat,
        longitude: m.lng,
        geocodedAddress: `${m.strasse}, ${m.plz} ${m.ort}`,
        fahrzeug: m.fahrzeug,
        anstellungsartId: ansArt.id,
        status: "AKTIV",
        startdatumAZ: addDays(new Date(), -365 - i * 30),
      },
      update: { globalUserId: globalUser.id },
    });
    await db.qualifikationOnMitarbeiter.upsert({
      where: {
        mitarbeiterId_qualifikationId: { mitarbeiterId: ma.id, qualifikationId: quali.id },
      },
      create: { mitarbeiterId: ma.id, qualifikationId: quali.id },
      update: {},
    });
    console.log(`  ✓ ${m.vorname} ${m.nachname} (${m.quali}, ${m.anstellung}) — Pfleger-Account ${email}`);
  }

  // ─── 1 Testpatient ────────────────────────────────────────────────────────
  console.log(`[berlin-demo] 1 Testpatient ...`);
  const quali = qualis.find((q) => q.name === PATIENT.benoetigteQuali)!;
  const patient = await db.patient.upsert({
    where: { kundennummer: PATIENT.kundennummer },
    create: {
      vorname: PATIENT.vorname,
      nachname: PATIENT.nachname,
      kundennummer: PATIENT.kundennummer,
      geburtsdatumEnc: encrypt(PATIENT.geburtsdatum, key),
      strasse: PATIENT.strasse,
      plz: PATIENT.plz,
      ort: PATIENT.ort,
      latitude: PATIENT.lat,
      longitude: PATIENT.lng,
      geocodedAddress: `${PATIENT.strasse}, ${PATIENT.plz} ${PATIENT.ort}`,
      telefonEnc: encrypt(PATIENT.telefon, key),
      email: PATIENT.email,
      versicherung: PATIENT.versicherung,
      versichertennummerEnc: encrypt(PATIENT.versichertennummer, key),
      pflegegrad: PATIENT.pflegegrad,
      besonderheiten: PATIENT.besonderheiten,
      notfallkontakt: PATIENT.notfallkontakt,
      status: "AKTIV",
    },
    update: {},
  });
  await db.qualifikationOnPatient.upsert({
    where: {
      patientId_qualifikationId: { patientId: patient.id, qualifikationId: quali.id },
    },
    create: { patientId: patient.id, qualifikationId: quali.id },
    update: {},
  });
  console.log(`  ✓ ${PATIENT.vorname} ${PATIENT.nachname} (PG ${PATIENT.pflegegrad}, ${PATIENT.benoetigteQuali})`);

  // ─── Zusammenfassung ──────────────────────────────────────────────────────
  const counts = {
    mitarbeiter: await db.mitarbeiter.count(),
    patienten: await db.patient.count(),
  };
  console.log("");
  console.log(`✅ Berlin-Demo-Seed komplett:`);
  console.log(`   ${counts.mitarbeiter} Mitarbeiter, ${counts.patienten} Patient`);
  console.log("");
  console.log(`👥 Pfleger-Login: <vorname>.<nachname>@berlin.example / ${DEMO_PASSWORD}`);
  console.log(`   z.B. anita.bornmann@berlin.example / demo1234`);
}
