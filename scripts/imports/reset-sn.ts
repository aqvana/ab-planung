/**
 * Schwerin Hard-Reset.
 *
 * Löscht ALLE Termine + Serien + Patienten + Mitarbeiter + Patient-Beziehungen
 * im Schwerin-Tenant. Qualifikationen + Anstellungsarten bleiben (sind shared
 * Stammdaten).
 *
 * Sicherheitscheck: erwartet --confirm flag, sonst exit.
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/reset-sn.ts --confirm
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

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

const CONFIRMED = process.argv.includes("--confirm");
const TENANT = "schwerin";

async function main() {
  if (!CONFIRMED) {
    console.error("❌ Reset-Skript braucht --confirm flag.");
    console.error("   Beispiel: pnpm tsx scripts/imports/reset-sn.ts --confirm");
    process.exit(1);
  }

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const reg = getRegistryClient();
  const t = await reg.tenant.findUnique({ where: { slug: TENANT } });
  if (!t) throw new Error("schwerin tenant not found");
  const db = getTenantClient(TENANT, decrypt(Buffer.from(t.dbUrlEnc), key));

  console.log(`🧹 Lösche ALLE Daten in Tenant '${TENANT}' …`);

  const counts = await Promise.all([
    db.termin.count(),
    db.terminSerie.count(),
    db.patient.count(),
    db.mitarbeiter.count(),
  ]);
  console.log(
    `   Vorher: ${counts[0]} Termine · ${counts[1]} Serien · ${counts[2]} Patienten · ${counts[3]} MA`,
  );

  // Reihenfolge wichtig wegen FK-Constraints
  await db.terminHistory.deleteMany({});
  await db.terminMitarbeiter.deleteMany({});
  await db.termin.deleteMany({});
  await db.terminSerie.deleteMany({});
  await db.qualifikationOnPatient.deleteMany({});
  await db.patientMitarbeiterPräferenz.deleteMany({});
  await db.mitarbeiterBlockung.deleteMany({});
  await db.patient.deleteMany({});
  await db.qualifikationOnMitarbeiter.deleteMany({});
  await db.mitarbeiter.deleteMany({});

  const after = await Promise.all([
    db.termin.count(),
    db.terminSerie.count(),
    db.patient.count(),
    db.mitarbeiter.count(),
  ]);
  console.log(
    `   Nachher: ${after[0]} Termine · ${after[1]} Serien · ${after[2]} Patienten · ${after[3]} MA`,
  );
  console.log(`✅ Reset abgeschlossen. Qualifikationen + Anstellungsarten bleiben.`);

  await reg.$disconnect();
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
