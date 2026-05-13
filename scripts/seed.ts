/**
 * Seed-Daten pro Tenant. Wird aufgerufen aus scripts/cli.ts:seed.
 * Idempotent: re-runnable, nutzt upsert/skipDuplicates wo möglich.
 */

import { addDays, addWeeks, startOfWeek } from "date-fns";
import { de } from "date-fns/locale";
import { loadKey, encrypt, decrypt } from "../packages/core/src/crypto";
import { feiertagsSet, bundeslandForTenant } from "../packages/core/src/feiertage";
import { generateSerieDates } from "../packages/core/src/date";
import { getRegistryClient } from "../packages/prisma-registry/src/index";
import { getTenantClient } from "../packages/prisma-tenant/src/index";

// ─── Stadt-Adressen (für Geocoding-Simulation) ─────────────────────────────
const ADRESSEN: Record<string, { strasse: string; plz: string; ort: string; lat: number; lng: number }[]> = {
  berlin: [
    { strasse: "Friedrichstraße 100", plz: "10117", ort: "Berlin", lat: 52.5170, lng: 13.3889 },
    { strasse: "Kantstraße 15", plz: "10623", ort: "Berlin", lat: 52.5063, lng: 13.3267 },
    { strasse: "Schönhauser Allee 50", plz: "10437", ort: "Berlin", lat: 52.5414, lng: 13.4119 },
    { strasse: "Hermannstraße 200", plz: "12049", ort: "Berlin", lat: 52.4716, lng: 13.4308 },
    { strasse: "Tempelhofer Damm 80", plz: "12101", ort: "Berlin", lat: 52.4658, lng: 13.3858 },
    { strasse: "Karl-Marx-Allee 100", plz: "10243", ort: "Berlin", lat: 52.5176, lng: 13.4359 },
    { strasse: "Müllerstraße 60", plz: "13353", ort: "Berlin", lat: 52.5474, lng: 13.3656 },
    { strasse: "Greifswalder Straße 90", plz: "10405", ort: "Berlin", lat: 52.5337, lng: 13.4377 },
    { strasse: "Kurfürstenstraße 30", plz: "10785", ort: "Berlin", lat: 52.5031, lng: 13.3556 },
    { strasse: "Frankfurter Allee 200", plz: "10365", ort: "Berlin", lat: 52.5145, lng: 13.4708 },
    { strasse: "Sonnenallee 100", plz: "12045", ort: "Berlin", lat: 52.4837, lng: 13.4506 },
    { strasse: "Prenzlauer Allee 70", plz: "10405", ort: "Berlin", lat: 52.5343, lng: 13.4205 },
  ],
  dresden: [
    { strasse: "Prager Straße 10", plz: "01069", ort: "Dresden", lat: 51.0427, lng: 13.7330 },
    { strasse: "Bautzner Straße 50", plz: "01099", ort: "Dresden", lat: 51.0658, lng: 13.7600 },
    { strasse: "Königsbrücker Straße 30", plz: "01099", ort: "Dresden", lat: 51.0726, lng: 13.7491 },
    { strasse: "Wiener Platz 5", plz: "01069", ort: "Dresden", lat: 51.0399, lng: 13.7329 },
    { strasse: "Schillerplatz 1", plz: "01309", ort: "Dresden", lat: 51.0480, lng: 13.7838 },
    { strasse: "Großenhainer Straße 100", plz: "01127", ort: "Dresden", lat: 51.0796, lng: 13.7237 },
    { strasse: "Pillnitzer Landstraße 200", plz: "01326", ort: "Dresden", lat: 51.0254, lng: 13.8484 },
    { strasse: "Münchner Platz 3", plz: "01187", ort: "Dresden", lat: 51.0334, lng: 13.7244 },
  ],
  schwerin: [
    { strasse: "Schlossstraße 1", plz: "19053", ort: "Schwerin", lat: 53.6253, lng: 11.4147 },
    { strasse: "Wismarsche Straße 50", plz: "19053", ort: "Schwerin", lat: 53.6309, lng: 11.4148 },
    { strasse: "Lübecker Straße 100", plz: "19059", ort: "Schwerin", lat: 53.6471, lng: 11.3877 },
    { strasse: "Goethestraße 20", plz: "19053", ort: "Schwerin", lat: 53.6291, lng: 11.4191 },
    { strasse: "Werderstraße 75", plz: "19055", ort: "Schwerin", lat: 53.6299, lng: 11.4279 },
    { strasse: "Plater Straße 15", plz: "19063", ort: "Schwerin", lat: 53.6087, lng: 11.4438 },
  ],
};

const VORNAMEN_M = ["Klaus", "Heinz", "Wolfgang", "Günter", "Manfred", "Helmut", "Werner", "Karl", "Horst", "Dieter"];
const VORNAMEN_F = ["Brigitte", "Ingrid", "Helga", "Christa", "Renate", "Erika", "Ursula", "Marianne", "Edith", "Hilde"];
const NACHNAMEN = ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Schäfer", "Koch", "Bauer", "Richter", "Klein"];
const MA_VORNAMEN_F = ["Anita", "Sabine", "Petra", "Andrea", "Susanne", "Birgit", "Karin", "Monika"];
const MA_VORNAMEN_M = ["Stefan", "Thomas", "Michael", "Andreas", "Frank", "Jens"];
const MA_NACHNAMEN = ["Bornmann", "Werner", "Roth", "Lange", "Köhler", "Vogel", "Frank", "Walter", "Jung", "Hahn"];

const QUALIS = [
  { name: "Pflegefachkraft", rang: 5 },
  { name: "Pflegehilfskraft", rang: 3 },
  { name: "Hauswirtschaftliche Fachkraft", rang: 2 },
  { name: "Betreuungsassistenz §43b", rang: 1 },
  { name: "Individuelle Schwerbehindertenbetreuung", rang: 4 },
];

const ANSTELLUNGSARTEN = [
  { code: "VZ40", stunden: 40, label: "Vollzeit 40h" },
  { code: "TZ35", stunden: 35, label: "Teilzeit 35h" },
  { code: "TZ30", stunden: 30, label: "Teilzeit 30h" },
  { code: "TZ25", stunden: 25, label: "Teilzeit 25h" },
  { code: "TZ20", stunden: 20, label: "Teilzeit 20h" },
  { code: "GFB", stunden: 10, label: "Geringfügig (520€)" },
];

export async function seedTenant(slug: string) {
  const adressen = ADRESSEN[slug];
  if (!adressen) throw new Error(`No seed addresses for slug=${slug}`);

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug } });
  if (!tenant) throw new Error(`Tenant ${slug} nicht in Registry. Erst tenant:create.`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(slug, dbUrl);

  console.log(`[${slug}] Seeding Qualifikationen ...`);
  await db.qualifikation.createMany({ data: QUALIS, skipDuplicates: true });

  console.log(`[${slug}] Seeding Anstellungsarten ...`);
  await db.anstellungsart.createMany({ data: ANSTELLUNGSARTEN, skipDuplicates: true });

  const qualis = await db.qualifikation.findMany();
  const anstellung = await db.anstellungsart.findMany();
  const pflegefachkraft = qualis.find((q) => q.name === "Pflegefachkraft")!;
  const hilfskraft = qualis.find((q) => q.name === "Pflegehilfskraft")!;
  const haus = qualis.find((q) => q.name === "Hauswirtschaftliche Fachkraft")!;

  console.log(`[${slug}] Seeding ScoringConfig ...`);
  await db.scoringConfig.upsert({
    where: { id: "singleton" },
    create: { id: "singleton" },
    update: {},
  });

  // ─── Mitarbeiter ───────────────────────────────────────────────────────
  console.log(`[${slug}] Seeding Mitarbeiter ...`);
  const maCount = slug === "berlin" ? 8 : slug === "dresden" ? 6 : 4;
  const maRecords: { id: string; lat: number; lng: number; qualiRang: number; anstellung: { stunden: number } }[] = [];

  for (let i = 0; i < maCount; i++) {
    const female = i % 3 !== 0;
    const vorname = female
      ? MA_VORNAMEN_F[i % MA_VORNAMEN_F.length]!
      : MA_VORNAMEN_M[i % MA_VORNAMEN_M.length]!;
    const nachname = MA_NACHNAMEN[(i * 3) % MA_NACHNAMEN.length]!;
    const adr = adressen[i % adressen.length]!;
    const personalnummer = `${slug.slice(0, 3).toUpperCase()}-${String(1001 + i).padStart(4, "0")}`;
    const email = `${vorname.toLowerCase()}.${nachname.toLowerCase()}@${slug}.example`;
    // Quali-Mix: erste 2 sind Pflegefachkräfte, Mitte Hilfskräfte, Rest Hauswirtschaft
    const quali =
      i < 2 ? pflegefachkraft : i < Math.floor(maCount * 0.7) ? hilfskraft : haus;
    const ansart = anstellung[i % anstellung.length]!;

    const ma = await db.mitarbeiter.upsert({
      where: { personalnummer },
      create: {
        vorname,
        nachname,
        personalnummer,
        email,
        telefonEnc: encrypt(`+49 30 ${1000000 + i}`, key),
        strasse: adr.strasse,
        plz: adr.plz,
        ort: adr.ort,
        latitude: adr.lat,
        longitude: adr.lng,
        geocodedAddress: `${adr.strasse}, ${adr.plz} ${adr.ort}`,
        fahrzeug: i % 4 === 3 ? "OEPNV" : "PKW",
        anstellungsartId: ansart.id,
        status: "AKTIV",
        startdatumAZ: addDays(new Date(), -365),
      },
      update: {},
    });
    await db.qualifikationOnMitarbeiter.upsert({
      where: { mitarbeiterId_qualifikationId: { mitarbeiterId: ma.id, qualifikationId: quali.id } },
      create: { mitarbeiterId: ma.id, qualifikationId: quali.id },
      update: {},
    });
    maRecords.push({ id: ma.id, lat: adr.lat, lng: adr.lng, qualiRang: quali.rang, anstellung: ansart });
  }

  // ─── Patienten + Serien + Termine ──────────────────────────────────────
  console.log(`[${slug}] Seeding Patienten + Serien + Termine ...`);
  const patientCount = slug === "berlin" ? 30 : slug === "dresden" ? 20 : 12;
  const feiertage = feiertagsSet(bundeslandForTenant(slug));
  const today = new Date();
  const heuteMo = startOfWeek(today, { weekStartsOn: 1, locale: de });
  const ende = addWeeks(heuteMo, 8);

  for (let i = 0; i < patientCount; i++) {
    const female = i % 2 === 0;
    const vorname = female ? VORNAMEN_F[i % VORNAMEN_F.length]! : VORNAMEN_M[i % VORNAMEN_M.length]!;
    const nachname = NACHNAMEN[(i * 7) % NACHNAMEN.length]!;
    const adr = adressen[i % adressen.length]!;
    const kundennummer = `${slug.slice(0, 3).toUpperCase()}-P-${String(2000 + i).padStart(4, "0")}`;
    const pflegegrad = (i % 5) + 1;

    const patient = await db.patient.upsert({
      where: { kundennummer },
      create: {
        vorname,
        nachname,
        kundennummer,
        geburtsdatumEnc: encrypt(`19${30 + (i % 30)}-01-${String(1 + (i % 28)).padStart(2, "0")}`, key),
        strasse: adr.strasse,
        plz: adr.plz,
        ort: adr.ort,
        latitude: adr.lat,
        longitude: adr.lng,
        geocodedAddress: `${adr.strasse}, ${adr.plz} ${adr.ort}`,
        telefonEnc: encrypt(`+49 30 ${2000000 + i}`, key),
        email: i % 5 === 0 ? `${vorname.toLowerCase()}.${nachname.toLowerCase()}@example.de` : null,
        versicherung: i % 3 === 0 ? "AOK" : i % 3 === 1 ? "Barmer" : "TK",
        versichertennummerEnc: encrypt(`A${String(100000000 + i * 7).padStart(9, "0")}`, key),
        pflegegrad,
        besonderheiten: i % 7 === 0 ? "Schwerhörig, bitte deutlich sprechen" : null,
        notfallkontakt: i % 4 === 0 ? "Tochter Frau Müller, +49 30 9000000" : null,
        status: i === patientCount - 1 ? "INAKTIV" : "AKTIV",
        zeitraumBeginn: addDays(new Date(), -30),
        zeitraumEnde: addDays(new Date(), 365),
      },
      update: {},
    });

    // Quali-Bedarf: PG 4-5 brauchen Pflegefachkraft, sonst Hilfskraft/Hauswirtschaft
    const benötigteQuali = pflegegrad >= 4 ? pflegefachkraft : i % 3 === 0 ? hilfskraft : haus;
    await db.qualifikationOnPatient.upsert({
      where: { patientId_qualifikationId: { patientId: patient.id, qualifikationId: benötigteQuali.id } },
      create: { patientId: patient.id, qualifikationId: benötigteQuali.id },
      update: {},
    });

    if (patient.status !== "AKTIV") continue;

    // Serie: variiere Pattern
    const intervall = i % 4 === 0 ? 2 : 1;
    const wochentage = i % 3 === 0 ? [1, 4] : i % 3 === 1 ? [2, 5] : [3];
    const uhrzeit = ["08:00", "09:30", "10:00", "11:00", "14:00", "15:30"][i % 6]!;
    const dauer = [30, 45, 60, 90][i % 4]!;

    const serie = await db.terminSerie.create({
      data: {
        patientId: patient.id,
        intervallWochen: intervall,
        wochentage,
        uhrzeit,
        dauerMinuten: dauer,
        beginn: heuteMo,
        ende,
        status: "AKTIV",
      },
    });

    const dates = generateSerieDates({
      beginn: heuteMo,
      ende,
      intervallWochen: intervall,
      wochentage,
      feiertage,
    });

    for (const d of dates) {
      const [h, m] = uhrzeit.split(":").map(Number) as [number, number];
      const start = new Date(d.date);
      start.setHours(h, m, 0, 0);
      const endeT = new Date(start.getTime() + dauer * 60_000);
      await db.termin.create({
        data: {
          patientId: patient.id,
          serieId: serie.id,
          start,
          ende: endeT,
          dauerMinuten: dauer,
          status: "OFFEN",
          ampelStatus: "NICHT_ANALYSIERT",
          klärungsTyp: d.fallsOnFeiertag ? "FEIERTAG" : null,
        },
      });
    }
  }

  const counts = {
    qualis: await db.qualifikation.count(),
    anstellung: await db.anstellungsart.count(),
    mitarbeiter: await db.mitarbeiter.count(),
    patienten: await db.patient.count(),
    serien: await db.terminSerie.count(),
    termine: await db.termin.count(),
    klärungen: await db.termin.count({ where: { klärungsTyp: { not: null } } }),
  };
  console.log(`[${slug}] ✓ Seed complete:`, counts);
}
