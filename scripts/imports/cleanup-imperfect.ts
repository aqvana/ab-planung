/**
 * Cleanup-Skript: löscht alle Patienten/MA/Termine die NICHT "perfekt" sind.
 *
 * Definition „perfekt":
 *   - Patient: status=AKTIV, Name + Adresse + Geburtsdatum + Kundennummer + Pflegegrad + lat/lng
 *   - Mitarbeiter: status=AKTIV, echte Adresse (kein Placeholder) + lat/lng
 *   - Termin: konsistenter Status (kein ZUGEWIESEN ohne MA, kein OFFEN mit MA), Patient + MA
 *     müssen existieren und „perfekt" sein
 *
 * Cascade-Verhalten (laut Schema):
 *   - Patient gelöscht → Serie + Termine + Quali-/Präferenz-Joins automatisch weg (Cascade)
 *   - Mitarbeiter gelöscht → Quali-/Co-MA-Joins weg (Cascade). Termine bekommen mitarbeiterId=null
 *     (Termin.mitarbeiterId ist nullable, Prisma-Default SetNull) → wir löschen sie VORHER manuell
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/cleanup-imperfect.ts [--tenant=schwerin] [--dry-run]
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// .env laden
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

function isPlaceholderAddress(strasse: string | null | undefined): boolean {
  if (!strasse) return true;
  const s = strasse.trim().toLowerCase();
  return (
    s === "" ||
    s.startsWith("(") ||
    s.includes("nachpflegen") ||
    s.includes("adresse") && s.length < 30
  );
}

async function main() {
  console.log(
    `🧹 Imperfect-Cleanup für Tenant '${tenantSlug}'${dryRun ? " — DRY-RUN" : ""}`,
  );
  console.log();

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant) throw new Error(`Tenant ${tenantSlug} nicht gefunden`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(tenantSlug, dbUrl);

  // ─── 1. STATUS VOR CLEANUP ──────────────────────────────────────────────
  const [patBefore, maBefore, terminBefore, serieBefore] = await Promise.all([
    db.patient.count(),
    db.mitarbeiter.count(),
    db.termin.count(),
    db.terminSerie.count(),
  ]);
  console.log(`📊 Vor Cleanup:`);
  console.log(`   Patienten:    ${patBefore}`);
  console.log(`   Mitarbeiter:  ${maBefore}`);
  console.log(`   Termine:      ${terminBefore}`);
  console.log(`   Serien:       ${serieBefore}`);
  console.log();

  // ─── 2. IMPERFEKTE PATIENTEN IDENTIFIZIEREN ─────────────────────────────
  const allPatients = await db.patient.findMany({
    select: {
      id: true,
      vorname: true,
      nachname: true,
      kundennummer: true,
      strasse: true,
      latitude: true,
      longitude: true,
      pflegegrad: true,
      status: true,
      geburtsdatumEnc: true,
    },
  });

  const imperfectPatients = allPatients.filter((p) => {
    if (p.status !== "AKTIV") return true;
    if (!p.kundennummer) return true;
    if (!p.strasse || p.strasse.trim() === "") return true;
    if (p.latitude == null || p.longitude == null) return true;
    if (p.pflegegrad == null) return true;
    if (!p.geburtsdatumEnc) return true;
    return false;
  });

  console.log(`🏥 Imperfekte Patienten: ${imperfectPatients.length}`);
  for (const p of imperfectPatients.slice(0, 10)) {
    const reasons: string[] = [];
    if (p.status !== "AKTIV") reasons.push(`status=${p.status}`);
    if (!p.kundennummer) reasons.push("kein Kundennummer");
    if (!p.strasse) reasons.push("keine Adresse");
    if (p.latitude == null || p.longitude == null) reasons.push("kein lat/lng");
    if (p.pflegegrad == null) reasons.push("kein PG");
    if (!p.geburtsdatumEnc) reasons.push("kein Geburtsdatum");
    console.log(`   - ${p.vorname} ${p.nachname}: ${reasons.join(", ")}`);
  }
  if (imperfectPatients.length > 10) {
    console.log(`   … und ${imperfectPatients.length - 10} weitere`);
  }
  console.log();

  // ─── 3. IMPERFEKTE MITARBEITER ──────────────────────────────────────────
  const allMa = await db.mitarbeiter.findMany({
    select: {
      id: true,
      vorname: true,
      nachname: true,
      personalnummer: true,
      strasse: true,
      latitude: true,
      longitude: true,
      status: true,
    },
  });

  const imperfectMa = allMa.filter((m) => {
    if (m.status !== "AKTIV") return true;
    if (isPlaceholderAddress(m.strasse)) return true;
    if (m.latitude == null || m.longitude == null) return true;
    return false;
  });

  console.log(`👷 Imperfekte Mitarbeiter: ${imperfectMa.length}`);
  for (const m of imperfectMa) {
    const reasons: string[] = [];
    if (m.status !== "AKTIV") reasons.push(`status=${m.status}`);
    if (isPlaceholderAddress(m.strasse))
      reasons.push(`Adresse "${m.strasse}"`);
    if (m.latitude == null || m.longitude == null) reasons.push("kein lat/lng");
    console.log(`   - ${m.vorname} ${m.nachname} (${m.personalnummer}): ${reasons.join(", ")}`);
  }
  console.log();

  // ─── 4. IMPERFEKTE TERMINE (Inkonsistenzen) ─────────────────────────────
  // a) ZUGEWIESEN ohne MA
  // b) OFFEN mit MA
  // c) klärungsTyp=NEU_ANGELEGT_KEIN_MA + status=OFFEN
  // d) Termine deren Patient gelöscht wird (Cascade nimmt automatisch mit)
  // e) Termine deren MA gelöscht wird (manuell, weil SetNull)
  const imperfectTermineByMa = await db.termin.findMany({
    where: {
      mitarbeiterId: { in: imperfectMa.map((m) => m.id) },
    },
    select: { id: true },
  });
  const inkonsistente = await db.termin.findMany({
    where: {
      OR: [
        { status: "MITARBEITER_ZUGEWIESEN", mitarbeiterId: null },
        { status: "OFFEN", mitarbeiterId: { not: null } },
        { status: "OFFEN", klärungsTyp: "NEU_ANGELEGT_KEIN_MA" },
      ],
    },
    select: { id: true },
  });
  const toDeleteTermineIds = new Set([
    ...imperfectTermineByMa.map((t) => t.id),
    ...inkonsistente.map((t) => t.id),
  ]);
  console.log(
    `📅 Termine die mit zu löschenden MA verknüpft sind: ${imperfectTermineByMa.length}`,
  );
  console.log(`📅 Inkonsistente Termine (ZUGEWIESEN ohne MA etc.): ${inkonsistente.length}`);
  console.log(`📅 Termine die direkt gelöscht werden: ${toDeleteTermineIds.size}`);
  console.log();

  if (dryRun) {
    const expectedRemainingPatients = patBefore - imperfectPatients.length;
    const expectedRemainingMa = maBefore - imperfectMa.length;
    console.log("═".repeat(60));
    console.log(`DRY-RUN — würde löschen:`);
    console.log(`   ${imperfectPatients.length} Patienten (Cascade nimmt deren Serien+Termine mit)`);
    console.log(`   ${imperfectMa.length} Mitarbeiter`);
    console.log(`   ${toDeleteTermineIds.size} weitere Termine`);
    console.log();
    console.log(`   Übrig (geschätzt): ${expectedRemainingPatients} Patienten, ${expectedRemainingMa} MA`);
    console.log("═".repeat(60));
    await registry.$disconnect();
    return;
  }

  // ─── 5. ECHTES LÖSCHEN ──────────────────────────────────────────────────
  console.log("🔥 Lösche imperfekte Records …");
  console.log();

  // a) Termine direkt löschen (die mit zu-löschenden MA verknüpft sind +
  //    inkonsistente)
  if (toDeleteTermineIds.size > 0) {
    // History + Co-MA-Joins werden via Cascade mitgelöscht (siehe Schema 276+295)
    const r = await db.termin.deleteMany({
      where: { id: { in: [...toDeleteTermineIds] } },
    });
    console.log(`   ✓ ${r.count} Termine direkt gelöscht`);
  }

  // b) Imperfekte MA löschen — Cascade nimmt jetzt nur noch Quali/Co-MA-Joins +
  //    BLOCKUNGEN mit. Termine wurden in (a) schon entfernt.
  if (imperfectMa.length > 0) {
    const r = await db.mitarbeiter.deleteMany({
      where: { id: { in: imperfectMa.map((m) => m.id) } },
    });
    console.log(`   ✓ ${r.count} Mitarbeiter gelöscht`);
  }

  // c) Imperfekte Patienten löschen
  //    Termin → Patient hat KEIN onDelete: Cascade im Schema — daher Termine
  //    der zu-löschenden Patienten erst explizit weg. Serien werden via
  //    Cascade automatisch weggeräumt (Schema Zeile 189).
  if (imperfectPatients.length > 0) {
    const patIds = imperfectPatients.map((p) => p.id);
    const tDel = await db.termin.deleteMany({
      where: { patientId: { in: patIds } },
    });
    console.log(`   ✓ ${tDel.count} Patient-Termine vor-gelöscht`);
    // Quali-/Präferenz-Joins haben Cascade — räumt der Patient-Delete weg.
    const r = await db.patient.deleteMany({
      where: { id: { in: patIds } },
    });
    console.log(`   ✓ ${r.count} Patienten gelöscht (Cascade nahm Serien mit)`);
  }

  // d) Verwaiste Serien aufräumen (z.B. wenn alle ihre Termine via MA-Pfad
  //    gelöscht wurden aber Patient existiert noch)
  const verwaisteSerien = await db.terminSerie.findMany({
    where: { termine: { none: {} } },
    select: { id: true },
  });
  if (verwaisteSerien.length > 0) {
    await db.terminSerie.deleteMany({
      where: { id: { in: verwaisteSerien.map((s) => s.id) } },
    });
    console.log(`   ✓ ${verwaisteSerien.length} verwaiste Serien gelöscht`);
  }

  console.log();

  // ─── 6. STATUS NACH CLEANUP ─────────────────────────────────────────────
  const [patAfter, maAfter, terminAfter, serieAfter] = await Promise.all([
    db.patient.count(),
    db.mitarbeiter.count(),
    db.termin.count(),
    db.terminSerie.count(),
  ]);
  console.log(`📊 Nach Cleanup:`);
  console.log(`   Patienten:    ${patBefore} → ${patAfter} (${patAfter - patBefore})`);
  console.log(`   Mitarbeiter:  ${maBefore} → ${maAfter} (${maAfter - maBefore})`);
  console.log(`   Termine:      ${terminBefore} → ${terminAfter} (${terminAfter - terminBefore})`);
  console.log(`   Serien:       ${serieBefore} → ${serieAfter} (${serieAfter - serieBefore})`);
  console.log("═".repeat(60));
  console.log(`✅ Cleanup abgeschlossen für '${tenantSlug}'`);

  await registry.$disconnect();
}

main().catch((err) => {
  console.error("❌ Fehler:", err);
  process.exit(1);
});
