/**
 * Aufräumen + frische Test-Daten erzeugen.
 *
 * 1) Alle Termine + Serien + (optional) Patienten löschen
 * 2) 50 frische Patienten mit Berlin-Adressen anlegen
 * 3) Pro Patient eine Serie mit 2 Wochentagen anlegen
 * 4) Termine für 4 Wochen ab Montag dieser Woche generieren
 * 5) Alle Termine an quali-passende MAs zuweisen (Round-Robin pro Tag,
 *    Konflikt-vermeidend, Wegzeit berechnet)
 *
 * Aufruf: pnpm ab-planung seed:fresh [--tenant=berlin] [--count=50] [--weeks=4]
 */
import { loadKey, decrypt, encrypt } from "../packages/core/src/crypto";
import { getRegistryClient } from "../packages/prisma-registry/src/index";
import { getTenantClient } from "../packages/prisma-tenant/src/index";
import { estimateDurationSec, type LatLng } from "../packages/core/src/distance";
import {
  feiertagsSet,
  bundeslandForTenant,
} from "../packages/core/src/feiertage";

// Berlin-Adressen (Cluster über verschiedene Bezirke)
const BERLIN_ADRESSEN: Array<{
  strasse: string;
  plz: string;
  ort: string;
  lat: number;
  lng: number;
}> = [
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
  { strasse: "Bismarckstraße 80", plz: "10627", ort: "Berlin", lat: 52.5108, lng: 13.3045 },
  { strasse: "Potsdamer Straße 120", plz: "10785", ort: "Berlin", lat: 52.4972, lng: 13.3617 },
  { strasse: "Karl-Liebknecht-Straße 20", plz: "10178", ort: "Berlin", lat: 52.5230, lng: 13.4099 },
  { strasse: "Warschauer Straße 50", plz: "10243", ort: "Berlin", lat: 52.5103, lng: 13.4485 },
  { strasse: "Skalitzer Straße 100", plz: "10999", ort: "Berlin", lat: 52.4985, lng: 13.4276 },
  { strasse: "Hauptstraße 130", plz: "10827", ort: "Berlin", lat: 52.4853, lng: 13.3531 },
  { strasse: "Berliner Allee 80", plz: "13088", ort: "Berlin", lat: 52.5560, lng: 13.4534 },
  { strasse: "Gartenfelder Straße 50", plz: "13599", ort: "Berlin", lat: 52.5410, lng: 13.2502 },
  { strasse: "Storkower Straße 130", plz: "10407", ort: "Berlin", lat: 52.5331, lng: 13.4546 },
  { strasse: "Britzer Damm 100", plz: "12347", ort: "Berlin", lat: 52.4471, lng: 13.4334 },
  { strasse: "Adalbertstraße 80", plz: "10999", ort: "Berlin", lat: 52.5026, lng: 13.4181 },
  { strasse: "Charlottenstraße 60", plz: "10117", ort: "Berlin", lat: 52.5108, lng: 13.3917 },
  { strasse: "Pankower Allee 50", plz: "13439", ort: "Berlin", lat: 52.5928, lng: 13.4106 },
  { strasse: "Buschallee 100", plz: "13088", ort: "Berlin", lat: 52.5645, lng: 13.4534 },
  { strasse: "Forckenbeckstraße 70", plz: "14199", ort: "Berlin", lat: 52.4825, lng: 13.2823 },
  { strasse: "Spandauer Damm 200", plz: "14059", ort: "Berlin", lat: 52.5165, lng: 13.2858 },
  { strasse: "Holzmarktstraße 30", plz: "10243", ort: "Berlin", lat: 52.5135, lng: 13.4232 },
  { strasse: "Wisbyer Straße 50", plz: "10439", ort: "Berlin", lat: 52.5532, lng: 13.4209 },
  { strasse: "Eisenbahnstraße 20", plz: "10997", ort: "Berlin", lat: 52.5025, lng: 13.4396 },
  { strasse: "Heinrich-Heine-Straße 40", plz: "10179", ort: "Berlin", lat: 52.5119, lng: 13.4115 },
  { strasse: "Innsbrucker Platz 5", plz: "10825", ort: "Berlin", lat: 52.4795, lng: 13.3409 },
  { strasse: "Pestalozzistraße 60", plz: "10625", ort: "Berlin", lat: 52.5108, lng: 13.3082 },
  { strasse: "Rathausstraße 12", plz: "10178", ort: "Berlin", lat: 52.5202, lng: 13.4080 },
  { strasse: "Kleiststraße 30", plz: "10787", ort: "Berlin", lat: 52.5024, lng: 13.3445 },
  { strasse: "Kastanienallee 50", plz: "10435", ort: "Berlin", lat: 52.5366, lng: 13.4070 },
  { strasse: "Torstraße 100", plz: "10119", ort: "Berlin", lat: 52.5305, lng: 13.3970 },
  { strasse: "Wrangelstraße 50", plz: "10997", ort: "Berlin", lat: 52.5009, lng: 13.4385 },
  { strasse: "Brunnenstraße 150", plz: "10115", ort: "Berlin", lat: 52.5403, lng: 13.3962 },
  { strasse: "Köpenicker Straße 80", plz: "10179", ort: "Berlin", lat: 52.5101, lng: 13.4196 },
  { strasse: "Rigaer Straße 30", plz: "10247", ort: "Berlin", lat: 52.5183, lng: 13.4595 },
  { strasse: "Gneisenaustraße 40", plz: "10961", ort: "Berlin", lat: 52.4924, lng: 13.3962 },
  { strasse: "Yorckstraße 80", plz: "10965", ort: "Berlin", lat: 52.4912, lng: 13.3829 },
  { strasse: "Bornholmer Straße 30", plz: "10439", ort: "Berlin", lat: 52.5519, lng: 13.4029 },
  { strasse: "Stralauer Allee 100", plz: "10245", ort: "Berlin", lat: 52.5043, lng: 13.4527 },
  { strasse: "Reinickendorfer Straße 60", plz: "13347", ort: "Berlin", lat: 52.5510, lng: 13.3724 },
  { strasse: "Lichtenrader Damm 80", plz: "12305", ort: "Berlin", lat: 52.4035, lng: 13.4019 },
  { strasse: "Gormannstraße 10", plz: "10119", ort: "Berlin", lat: 52.5267, lng: 13.4061 },
  { strasse: "Sredzkistraße 25", plz: "10435", ort: "Berlin", lat: 52.5403, lng: 13.4148 },
];

const VORNAMEN_M = [
  "Klaus", "Heinz", "Wolfgang", "Günter", "Manfred", "Helmut", "Werner",
  "Karl", "Horst", "Dieter", "Hans", "Peter", "Walter", "Hermann", "Otto",
];
const VORNAMEN_F = [
  "Brigitte", "Ingrid", "Helga", "Christa", "Renate", "Erika", "Ursula",
  "Marianne", "Edith", "Hilde", "Annelore", "Gisela", "Lotte", "Gerda", "Inge",
];
const NACHNAMEN = [
  "Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner",
  "Becker", "Schulz", "Hoffmann", "Schäfer", "Koch", "Bauer", "Richter",
  "Klein", "Wolf", "Schröder", "Neumann", "Schwarz", "Braun", "Hofmann",
  "Zimmermann", "Schmitt", "Hartmann", "Krause", "Lehmann", "Schmid", "Schulze",
  "Maier", "Köhler", "Herrmann", "König", "Walter", "Mayer", "Huber",
];

// Wochentag-Paare für Patienten (gleichmäßige Verteilung Mo–Fr)
// Mo=1, Di=2, Mi=3, Do=4, Fr=5
const WOCHENTAG_PAARE: number[][] = [
  [1, 3], // Mo+Mi
  [1, 4], // Mo+Do
  [2, 4], // Di+Do
  [2, 5], // Di+Fr
  [3, 5], // Mi+Fr
];

const UHRZEITEN = [
  "07:30",
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
];

const DAUERN = [30, 30, 45, 45, 45, 60, 60, 60, 90];

export async function seedFresh(opts: {
  slug: string;
  count: number;
  weeks: number;
}) {
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: opts.slug } });
  if (!tenant) throw new Error(`Tenant ${opts.slug} nicht gefunden`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(opts.slug, dbUrl);

  console.log(`[${opts.slug}] Lösche alle Termine + Serien + Patienten …`);
  await db.terminHistory.deleteMany({});
  await db.terminMitarbeiter.deleteMany({});
  await db.termin.deleteMany({});
  await db.terminSerie.deleteMany({});
  await db.qualifikationOnPatient.deleteMany({});
  await db.patientMitarbeiterPräferenz.deleteMany({});
  await db.patient.deleteMany({});
  console.log(`[${opts.slug}] ✓ Aufgeräumt`);

  // Stammdaten holen
  const qualis = await db.qualifikation.findMany();
  const pflegefachkraft = qualis.find((q) => q.name === "Pflegefachkraft");
  const hilfskraft = qualis.find((q) => q.name === "Pflegehilfskraft");
  const haus = qualis.find((q) => q.name === "Hauswirtschaftliche Fachkraft");
  if (!pflegefachkraft || !hilfskraft || !haus) {
    throw new Error("Quali-Stammdaten unvollständig. Erst `seed --tenant=…` ausführen.");
  }

  const mitarbeiter = await db.mitarbeiter.findMany({
    where: { status: "AKTIV", latitude: { not: null }, longitude: { not: null } },
    include: {
      qualifikationen: { include: { qualifikation: true } },
      anstellungsart: true,
    },
  });
  if (mitarbeiter.length === 0) {
    throw new Error("Keine aktiven Mitarbeiter mit Geo-Daten. Erst `seed --tenant=…`.");
  }
  console.log(`[${opts.slug}] ${mitarbeiter.length} aktive Mitarbeiter verfügbar`);

  // ─── 50 Patienten anlegen ──────────────────────────────────────────────
  console.log(`[${opts.slug}] Erzeuge ${opts.count} Patienten …`);
  const patienten: Array<{
    id: string;
    name: string;
    adr: (typeof BERLIN_ADRESSEN)[number];
    quali: typeof pflegefachkraft;
    wochentage: number[];
    uhrzeit: string;
    dauer: number;
    pflegegrad: number;
  }> = [];

  for (let i = 0; i < opts.count; i++) {
    const female = i % 2 === 0;
    const vorname = female
      ? VORNAMEN_F[i % VORNAMEN_F.length]!
      : VORNAMEN_M[i % VORNAMEN_M.length]!;
    const nachname = NACHNAMEN[(i * 13) % NACHNAMEN.length]!;
    const adr = BERLIN_ADRESSEN[i % BERLIN_ADRESSEN.length]!;
    const pflegegrad = (i % 5) + 1;
    const kundennummer = `BER-T-${String(3000 + i).padStart(4, "0")}`;
    const wochentage = WOCHENTAG_PAARE[i % WOCHENTAG_PAARE.length]!;
    const uhrzeit = UHRZEITEN[i % UHRZEITEN.length]!;
    const dauer = DAUERN[i % DAUERN.length]!;
    // Quali-Bedarf: PG ≥ 4 → Pflegefachkraft, PG 2–3 → Hilfskraft, PG 1 → Hauswirtschaft
    const quali =
      pflegegrad >= 4 ? pflegefachkraft : pflegegrad >= 2 ? hilfskraft : haus;

    const p = await db.patient.create({
      data: {
        vorname,
        nachname,
        kundennummer,
        geburtsdatumEnc: encrypt(`19${20 + (i % 40)}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, key),
        strasse: adr.strasse,
        plz: adr.plz,
        ort: adr.ort,
        latitude: adr.lat + (Math.random() - 0.5) * 0.002, // leichte Streuung
        longitude: adr.lng + (Math.random() - 0.5) * 0.002,
        geocodedAddress: `${adr.strasse}, ${adr.plz} ${adr.ort}`,
        telefonEnc: encrypt(`+49 30 ${5000000 + i}`, key),
        email: null,
        versicherung: ["AOK", "Barmer", "TK", "Knappschaft"][i % 4]!,
        versichertennummerEnc: encrypt(
          `B${String(100000000 + i * 13).padStart(9, "0")}`,
          key,
        ),
        pflegegrad,
        status: "AKTIV",
        zeitraumBeginn: new Date(),
        zeitraumEnde: addWeeks(new Date(), 52),
      },
    });
    await db.qualifikationOnPatient.create({
      data: { patientId: p.id, qualifikationId: quali.id },
    });
    patienten.push({
      id: p.id,
      name: `${vorname} ${nachname}`,
      adr,
      quali,
      wochentage,
      uhrzeit,
      dauer,
      pflegegrad,
    });
  }
  console.log(`[${opts.slug}] ✓ ${patienten.length} Patienten angelegt`);

  // ─── Termine für 4 Wochen ──────────────────────────────────────────────
  const feiertage = feiertagsSet(bundeslandForTenant(opts.slug));
  const heuteMo = monday(new Date());
  const ende = addWeeks(heuteMo, opts.weeks);
  console.log(
    `[${opts.slug}] Erzeuge Termine ${isoDate(heuteMo)} → ${isoDate(ende)} (${opts.weeks} Wochen)`,
  );

  // Quali-Index: Welche MAs können welche Quali bedienen?
  const maByQuali = new Map<string, typeof mitarbeiter>();
  for (const q of qualis) {
    maByQuali.set(
      q.id,
      mitarbeiter.filter((m) =>
        m.qualifikationen.some((mq) => mq.qualifikationId === q.id),
      ),
    );
  }

  // Belegung pro MA pro Tag (für Konflikt-Vermeidung)
  type Slot = { start: Date; ende: Date };
  const occupied = new Map<string, Map<string, Slot[]>>(); // maId → isoDate → slots[]
  for (const m of mitarbeiter) occupied.set(m.id, new Map());

  // Round-Robin-Counter pro Quali — gleichmäßige Verteilung
  const rrIndex = new Map<string, number>();

  let createdTotal = 0;
  let skippedByConflict = 0;

  // Sortiere Patienten zufällig damit Round-Robin nicht immer dieselben bevorzugt
  const sortedPatienten = shuffle([...patienten]);

  // Pro Patient eine Serie + Termine pro Wochentag generieren
  for (const p of sortedPatienten) {
    const serie = await db.terminSerie.create({
      data: {
        patientId: p.id,
        intervallWochen: 1,
        wochentage: p.wochentage,
        uhrzeit: p.uhrzeit,
        dauerMinuten: p.dauer,
        beginn: heuteMo,
        ende,
        status: "AKTIV",
      },
    });
    const [h, mm] = p.uhrzeit.split(":").map(Number) as [number, number];

    for (let w = 0; w < opts.weeks; w++) {
      const weekStart = addWeeks(heuteMo, w);
      for (const dow of p.wochentage) {
        const day = new Date(weekStart);
        day.setDate(weekStart.getDate() + (dow - 1));
        const iso = isoDate(day);
        if (feiertage.has(iso)) continue;

        // Hole quali-passende MAs
        const candidates = maByQuali.get(p.quali.id) ?? [];
        if (candidates.length === 0) continue;

        // Versuche bestpassenden MA per Round-Robin + Konflikt-Check
        let chosen: typeof mitarbeiter[number] | null = null;
        const rrKey = `${p.quali.id}:${dow}:${p.uhrzeit}`;
        const rrStart = rrIndex.get(rrKey) ?? 0;

        const start = new Date(day);
        start.setHours(h, mm, 0, 0);
        const endTime = new Date(start.getTime() + p.dauer * 60_000);

        // 3-Pass-Strategie: 5min Puffer / 0min Puffer / Uhrzeit-Shift in 15min-Schritten
        let actualStart = start;
        let actualEnd = endTime;

        for (const shiftMin of [0, 30, -30, 60, -60, 90, -90, 120]) {
          if (chosen) break;
          const tryStart = new Date(start.getTime() + shiftMin * 60_000);
          const tryEnd = new Date(tryStart.getTime() + p.dauer * 60_000);
          // Außerhalb des Werktags? max 6:30 - 19:00
          if (tryStart.getHours() < 6 || tryEnd.getHours() >= 19) continue;

          for (const pufferMs of [5 * 60_000, 0]) {
            if (chosen) break;
            for (let attempt = 0; attempt < candidates.length; attempt++) {
              const cand = candidates[(rrStart + attempt) % candidates.length]!;
              const dayMap = occupied.get(cand.id)!;
              const slots = dayMap.get(iso) ?? [];
              const startBuf = new Date(tryStart.getTime() - pufferMs);
              const endBuf = new Date(tryEnd.getTime() + pufferMs);
              const conflict = slots.some(
                (s) => !(endBuf <= s.start || startBuf >= s.ende),
              );
              if (!conflict) {
                chosen = cand;
                actualStart = tryStart;
                actualEnd = tryEnd;
                rrIndex.set(rrKey, rrStart + attempt + 1);
                break;
              }
            }
          }
        }

        if (!chosen) {
          skippedByConflict++;
          continue;
        }
        // Verwende ggf. verschobene Uhrzeit
        start.setTime(actualStart.getTime());
        endTime.setTime(actualEnd.getTime());

        // Wegzeit
        let wegzeit: number | null = null;
        if (
          chosen.latitude != null &&
          chosen.longitude != null &&
          p.adr.lat != null &&
          p.adr.lng != null
        ) {
          const home: LatLng = { lat: chosen.latitude, lng: chosen.longitude };
          const dest: LatLng = { lat: p.adr.lat, lng: p.adr.lng };
          const mode = chosen.fahrzeug === "PKW" ? "DRIVING" : "TRANSIT";
          wegzeit = Math.round(estimateDurationSec(home, dest, mode) / 60);
        }

        await db.termin.create({
          data: {
            patientId: p.id,
            serieId: serie.id,
            mitarbeiterId: chosen.id,
            start,
            ende: endTime,
            dauerMinuten: p.dauer,
            wegzeitStart: wegzeit,
            status: "MITARBEITER_ZUGEWIESEN",
            ampelStatus: "NICHT_ANALYSIERT",
            zuweisungsTyp: "AUTOMATISCH",
          },
        });

        const dayMap = occupied.get(chosen.id)!;
        const slots = dayMap.get(iso) ?? [];
        slots.push({ start, ende: endTime });
        dayMap.set(iso, slots);
        createdTotal++;
      }
    }
  }

  // ─── Statistik ─────────────────────────────────────────────────────────
  console.log(`\n[${opts.slug}] ✓ Termine erzeugt: ${createdTotal}`);
  if (skippedByConflict > 0) {
    console.log(
      `[${opts.slug}] ⚠ ${skippedByConflict} Termine übersprungen wegen MA-Konflikt`,
    );
  }

  // Verteilung pro MA
  const perMa = await db.termin.groupBy({
    by: ["mitarbeiterId"],
    _count: true,
  });
  console.log(`\n[${opts.slug}] Verteilung pro Mitarbeiter:`);
  for (const m of mitarbeiter) {
    const count = perMa.find((p) => p.mitarbeiterId === m.id)?._count ?? 0;
    const sollMin = m.anstellungsart.stunden * 60 * opts.weeks;
    console.log(
      `    ${m.nachname.padEnd(15)} ${m.vorname.padEnd(10)} ${String(count).padStart(3)} Termine · Soll ${m.anstellungsart.code}`,
    );
  }

  // Verteilung pro Wochentag
  const perDay = new Map<number, number>();
  const alle = await db.termin.findMany({ select: { start: true } });
  for (const t of alle) {
    const dow = t.start.getDay() === 0 ? 7 : t.start.getDay();
    perDay.set(dow, (perDay.get(dow) ?? 0) + 1);
  }
  console.log(`\n[${opts.slug}] Verteilung pro Wochentag:`);
  for (const [dow, count] of [...perDay.entries()].sort()) {
    const name = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][dow];
    console.log(`    ${name}  ${String(count).padStart(3)} Termine`);
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

function monday(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? 6 : day - 1;
  x.setDate(x.getDate() - diff);
  return x;
}
function addWeeks(d: Date, w: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + w * 7);
  return x;
}
function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
