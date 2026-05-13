/**
 * Quick verification: zählt Records im Schwerin-Tenant.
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

const key = loadKey(process.env.ENCRYPTION_KEY);
const reg = getRegistryClient();
const t = await reg.tenant.findUnique({ where: { slug: "schwerin" } });
if (!t) throw new Error("schwerin tenant not found");
const db = getTenantClient("schwerin", decrypt(Buffer.from(t.dbUrlEnc), key));

const [ma, pat, serien, termine, qualis, anstellung] = await Promise.all([
  db.mitarbeiter.count(),
  db.patient.count(),
  db.terminSerie.count(),
  db.termin.count(),
  db.qualifikation.count(),
  db.anstellungsart.count(),
]);
const today = new Date(); today.setHours(0,0,0,0);
const future = new Date(today); future.setDate(future.getDate() + 90);
const futureTermine = await db.termin.count({ where: { start: { gte: today, lt: future } } });
const zugewiesen = await db.termin.count({ where: { status: "MITARBEITER_ZUGEWIESEN" } });
const samplePat = await db.patient.findFirst({ select: { vorname: true, nachname: true, ort: true, plz: true, pflegegrad: true, status: true } });
const sampleTermin = await db.termin.findFirst({
  where: { status: "MITARBEITER_ZUGEWIESEN" },
  include: { patient: { select: { vorname: true, nachname: true } }, mitarbeiter: { select: { vorname: true, nachname: true } } },
  orderBy: { start: "asc" },
});

console.log(JSON.stringify({ ma, pat, serien, termine, qualis, anstellung, futureTermine, zugewiesen, samplePat, sampleTermin }, null, 2));
await reg.$disconnect();
await db.$disconnect();
