/**
 * Update Mitarbeiter-Adressen für Schwerin nach dem Initial-Import.
 *
 * Die CSV enthielt keine MA-Adressen. Hier werden die echten Adressen
 * nachgepflegt — Match per `personalnummer` (mit SN-Prefix).
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/update-sn-ma-addresses.ts [--tenant=schwerin] [--dry-run]
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// .env aus Repo-Root laden
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ENV_PATH = resolve(__dirname, "..", "..", ".env");
if (existsSync(ENV_PATH)) {
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
  }
}

import { loadKey, decrypt } from "../../packages/core/src/crypto";
import { getRegistryClient } from "../../packages/prisma-registry/src/index";
import { getTenantClient } from "../../packages/prisma-tenant/src/index";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const tenantSlug =
  args.find((a) => a.startsWith("--tenant="))?.split("=")[1] ?? "schwerin";

// Quelle: Screenshots vom User. Match per personalnummer (mit SN-Prefix).
// Sarah Gebert (178), Sarah-Michelle Trostmann (ohne PerNr) und Sabine Diestler (179)
// sind im Screenshot, aber wir haben sie nicht im Initial-Import — siehe NEW_MA.
type AddressUpdate = {
  perNr: string; // CSV-Per.-Nr. (mit führenden Nullen wie "018", "069")
  name: string;
  strasse: string;
  plz: string;
  ort: string;
};

const UPDATES: AddressUpdate[] = [
  { perNr: "172", name: "Denise Heuer", strasse: "Hegelstr. 38", plz: "19063", ort: "Schwerin" },
  { perNr: "136", name: "Anita Bornmann", strasse: "Eutiner Straße 22", plz: "19057", ort: "Schwerin" },
  { perNr: "070", name: "Katrin Reincke", strasse: "Willi-Bredel-Straße 24", plz: "19059", ort: "Schwerin" },
  { perNr: "088", name: "Lidiya Asamenew", strasse: "Robert-Havemann-Straße 1", plz: "19061", ort: "Schwerin" },
  { perNr: "140", name: "Kati Rathsack", strasse: "Anne-Frank-Straße 11", plz: "19061", ort: "Schwerin" },
  { perNr: "176", name: "Katja Krüger", strasse: "Rudolf-Tarnow-Str. 3", plz: "19061", ort: "Schwerin" },
  { perNr: "069", name: "Reem Al Jet", strasse: "Justus-von-Liebig-Str. 20", plz: "19063", ort: "Schwerin" },
  { perNr: "139", name: "Nadine Framke", strasse: "Justus-von-Liebig-Straße 6", plz: "19063", ort: "Schwerin" },
  { perNr: "096", name: "Kirsten Krikowski", strasse: "Schwerinerstr. 62", plz: "19412", ort: "Brüel" },
  { perNr: "141", name: "Michael Engel", strasse: "Pestalozzistraße 25", plz: "19053", ort: "Schwerin" },
  { perNr: "146", name: "Christina Winkel", strasse: "Lübecker Str. 71", plz: "19053", ort: "Schwerin" },
  { perNr: "018", name: "Julia Mittelstädt", strasse: "Slüterufer 2", plz: "19053", ort: "Schwerin" },
];

// MA aus dem Screenshot, die noch NICHT im System sind (separat anlegen
// nach User-Approval, da AV/Bereich/Email fehlen).
const NEW_MA: AddressUpdate[] = [
  { perNr: "178", name: "Sarah Gebert", strasse: "Dr.- Martin-Luther-King-Str. 47", plz: "19061", ort: "Schwerin" },
  { perNr: "—", name: "Sarah - Michelle Trostmann", strasse: "Karl-Kleinschmitt- Str. 16", plz: "19061", ort: "Schwerin" },
  { perNr: "179", name: "Sabine Diestler", strasse: "Wend-Dörp 9", plz: "19073", ort: "Dümmer" },
];

async function main() {
  console.log(`📍 Update MA-Adressen für ${tenantSlug}${dryRun ? " — DRY-RUN" : ""}`);
  console.log();

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant) throw new Error(`Tenant ${tenantSlug} nicht gefunden`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(tenantSlug, dbUrl);

  let updated = 0;
  let notFound = 0;
  for (const u of UPDATES) {
    // Probiere verschiedene Personalnummern-Varianten (mit/ohne führende Null)
    const candidates = [
      `SN-${u.perNr}`,
      `SN-${u.perNr.replace(/^0+/, "")}`,
      `SN-${u.perNr.padStart(3, "0")}`,
    ];
    let ma = null;
    for (const candidate of [...new Set(candidates)]) {
      ma = await db.mitarbeiter.findUnique({ where: { personalnummer: candidate } });
      if (ma) break;
    }
    if (!ma) {
      console.warn(`   ⚠ ${u.name} (PerNr ${u.perNr}): nicht gefunden`);
      notFound++;
      continue;
    }
    if (!dryRun) {
      await db.mitarbeiter.update({
        where: { id: ma.id },
        data: {
          strasse: u.strasse,
          plz: u.plz,
          ort: u.ort,
          geocodedAddress: `${u.strasse}, ${u.plz} ${u.ort}`,
          // Geocoding-Coords werden vom späteren Geocoding-Lauf gesetzt
          latitude: null,
          longitude: null,
        },
      });
    }
    console.log(
      `   ${dryRun ? "WOULD UPDATE" : "✓"} ${ma.vorname} ${ma.nachname} (${ma.personalnummer}) → ${u.strasse}, ${u.plz} ${u.ort}`,
    );
    updated++;
  }
  console.log();
  console.log("═".repeat(60));
  console.log(`${dryRun ? "DRY-RUN" : "UPDATE"} abgeschlossen:`);
  console.log(`   Adressen aktualisiert: ${updated}`);
  console.log(`   Nicht gefunden:        ${notFound}`);
  console.log("═".repeat(60));
  console.log();
  console.log(
    `Im Screenshot sind ${NEW_MA.length} weitere MA, die noch NICHT im System sind:`,
  );
  for (const n of NEW_MA) {
    console.log(`   - ${n.name} (PerNr ${n.perNr}) — ${n.strasse}, ${n.plz} ${n.ort}`);
  }
  console.log();
  console.log(
    `Diese müssen separat angelegt werden (Anstellungsart, Bereich, Email, Eintrittsdatum fehlen).`,
  );

  await registry.$disconnect();
}

main().catch((err) => {
  console.error("❌ Fehler:", err);
  process.exit(1);
});
