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
const key = loadKey(process.env.ENCRYPTION_KEY);
const reg = getRegistryClient();
const t = await reg.tenant.findUnique({ where: { slug: "schwerin" } });
const db = getTenantClient("schwerin", decrypt(Buffer.from(t!.dbUrlEnc), key));
// Patienten mit Kundennummer-Prefix SN.* = echte Schwerin-Daten
const echtPat = await db.patient.count({ where: { kundennummer: { startsWith: "SN." } } });
const echtMa = await db.mitarbeiter.count({ where: { personalnummer: { startsWith: "SN-" } } });
const totalPat = await db.patient.count();
const totalMa = await db.mitarbeiter.count();
// Termine mit createdAt heute = von diesem Inject
const today = new Date(); today.setHours(0,0,0,0);
const heutigeTermine = await db.termin.count({ where: { createdAt: { gte: today } } });
const heutigeSerien = await db.terminSerie.count({ where: { createdAt: { gte: today } } });
console.log(JSON.stringify({
  echtMa, totalMa, fakeMa: totalMa - echtMa,
  echtPat, totalPat, fakePat: totalPat - echtPat,
  heutigeTermine, heutigeSerien,
}, null, 2));
await reg.$disconnect(); await db.$disconnect();
