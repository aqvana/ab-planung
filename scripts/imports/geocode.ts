/**
 * Geocoding-Skript: lädt lat/lng für Patienten + Mitarbeiter ohne Koordinaten.
 *
 * Provider: OpenStreetMap Nominatim (kostenlos, Fair-Use 1 req/sec).
 * - Idempotent: nur Records ohne lat/lng werden angefasst
 * - Rate-Limit: 1.1 Sek zwischen Calls (Nominatim-Policy)
 * - User-Agent-Header Pflicht (gemäß Nominatim-Usage-Policy)
 * - Setzt `latitude`, `longitude`, `geocodedAddress`
 *
 * Aufruf:
 *   pnpm tsx scripts/imports/geocode.ts [--tenant=schwerin] [--limit=N] [--dry-run] [--type=patient|mitarbeiter|all]
 *
 * Wenn Adresse später per UI geändert wird: lat/lng wird auf null gesetzt → nächster Lauf
 * füllt sie nach.
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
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

import { loadKey, decrypt } from "../../packages/core/src/crypto";
import { getRegistryClient } from "../../packages/prisma-registry/src/index";
import { getTenantClient } from "../../packages/prisma-tenant/src/index";

// ─── CLI ───────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const tenantSlug =
  args.find((a) => a.startsWith("--tenant="))?.split("=")[1] ?? "schwerin";
const limitArg = args.find((a) => a.startsWith("--limit="))?.split("=")[1];
const limit = limitArg ? parseInt(limitArg, 10) : Infinity;
const typeArg =
  args.find((a) => a.startsWith("--type="))?.split("=")[1] ?? "all";
if (!["patient", "mitarbeiter", "all"].includes(typeArg)) {
  console.error(`Ungültiger --type: ${typeArg} (erwartet: patient|mitarbeiter|all)`);
  process.exit(1);
}

// ─── Nominatim ─────────────────────────────────────────────────────────────

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
// Nominatim verlangt einen identifizierbaren User-Agent.
const USER_AGENT = "ab-planung/0.1 (contact: kevin@kflow.systems)";
const RATE_LIMIT_MS = 1100; // 1.1 Sek zwischen Calls (Nominatim-Policy)

type NominatimResult = {
  lat: string;
  lon: string;
  display_name: string;
};

async function geocode(
  strasse: string,
  plz: string,
  ort: string,
): Promise<{ lat: number; lng: number; geocoded: string } | null> {
  const q = `${strasse}, ${plz} ${ort}, Deutschland`;
  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "de");
  url.searchParams.set("addressdetails", "0");

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        "Accept-Language": "de",
      },
    });
    if (!res.ok) {
      console.warn(`   ⚠ Nominatim HTTP ${res.status} für "${q}"`);
      return null;
    }
    const json = (await res.json()) as NominatimResult[];
    if (json.length === 0) return null;
    const r = json[0]!;
    return {
      lat: parseFloat(r.lat),
      lng: parseFloat(r.lon),
      geocoded: r.display_name,
    };
  } catch (e) {
    console.warn(
      `   ⚠ Nominatim-Fehler für "${q}": ${e instanceof Error ? e.message : "unknown"}`,
    );
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ─── Hauptablauf ───────────────────────────────────────────────────────────

async function main() {
  console.log(
    `📍 Geocoding für Tenant '${tenantSlug}' (type=${typeArg}, limit=${limit === Infinity ? "alle" : limit})${dryRun ? " — DRY-RUN" : ""}`,
  );
  console.log();

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({ where: { slug: tenantSlug } });
  if (!tenant) throw new Error(`Tenant '${tenantSlug}' nicht gefunden`);
  const dbUrl = decrypt(Buffer.from(tenant.dbUrlEnc), key);
  const db = getTenantClient(tenantSlug, dbUrl);

  // ── Patienten ────────────────────────────────────────────────────────────
  let patUpdated = 0;
  let patFailed = 0;
  if (typeArg === "patient" || typeArg === "all") {
    const offene = await db.patient.findMany({
      where: {
        OR: [{ latitude: null }, { longitude: null }],
        status: { in: ["AKTIV"] },
        strasse: { not: "" },
      },
      select: {
        id: true,
        vorname: true,
        nachname: true,
        strasse: true,
        plz: true,
        ort: true,
      },
      orderBy: { nachname: "asc" },
      take: Number.isFinite(limit) ? Math.min(limit, 1000) : 1000,
    });
    console.log(`🏥 ${offene.length} Patienten ohne Geo-Daten`);
    for (let i = 0; i < offene.length; i++) {
      const p = offene[i]!;
      const result = await geocode(p.strasse, p.plz, p.ort);
      if (!result) {
        console.log(
          `   ✗ [${i + 1}/${offene.length}] ${p.vorname} ${p.nachname} (${p.strasse}, ${p.plz} ${p.ort}) — nicht gefunden`,
        );
        patFailed++;
      } else {
        if (!dryRun) {
          await db.patient.update({
            where: { id: p.id },
            data: {
              latitude: result.lat,
              longitude: result.lng,
              geocodedAddress: result.geocoded,
            },
          });
        }
        console.log(
          `   ${dryRun ? "WOULD UPDATE" : "✓"} [${i + 1}/${offene.length}] ${p.vorname} ${p.nachname} → ${result.lat.toFixed(4)}, ${result.lng.toFixed(4)}`,
        );
        patUpdated++;
      }
      // Rate-Limit
      if (i < offene.length - 1) await sleep(RATE_LIMIT_MS);
    }
    console.log();
  }

  // ── Mitarbeiter ──────────────────────────────────────────────────────────
  let maUpdated = 0;
  let maFailed = 0;
  if (typeArg === "mitarbeiter" || typeArg === "all") {
    const offen = await db.mitarbeiter.findMany({
      where: {
        OR: [{ latitude: null }, { longitude: null }],
        status: { in: ["AKTIV"] },
        strasse: { not: "" },
      },
      select: {
        id: true,
        vorname: true,
        nachname: true,
        strasse: true,
        plz: true,
        ort: true,
      },
      orderBy: { nachname: "asc" },
      take: Number.isFinite(limit) ? Math.min(limit, 1000) : 1000,
    });
    console.log(`👷 ${offen.length} Mitarbeiter ohne Geo-Daten`);
    for (let i = 0; i < offen.length; i++) {
      const m = offen[i]!;
      // Placeholder-Adresse („(Adresse nachpflegen)") skippen
      if (m.strasse.startsWith("(") || m.strasse.toLowerCase().includes("nachpflegen")) {
        console.log(
          `   ⊝ [${i + 1}/${offen.length}] ${m.vorname} ${m.nachname} — Placeholder-Adresse, skip`,
        );
        continue;
      }
      const result = await geocode(m.strasse, m.plz, m.ort);
      if (!result) {
        console.log(
          `   ✗ [${i + 1}/${offen.length}] ${m.vorname} ${m.nachname} (${m.strasse}, ${m.plz} ${m.ort}) — nicht gefunden`,
        );
        maFailed++;
      } else {
        if (!dryRun) {
          await db.mitarbeiter.update({
            where: { id: m.id },
            data: {
              latitude: result.lat,
              longitude: result.lng,
              geocodedAddress: result.geocoded,
            },
          });
        }
        console.log(
          `   ${dryRun ? "WOULD UPDATE" : "✓"} [${i + 1}/${offen.length}] ${m.vorname} ${m.nachname} → ${result.lat.toFixed(4)}, ${result.lng.toFixed(4)}`,
        );
        maUpdated++;
      }
      if (i < offen.length - 1) await sleep(RATE_LIMIT_MS);
    }
    console.log();
  }

  console.log("═".repeat(60));
  console.log(`${dryRun ? "DRY-RUN" : "GEOCODING"} abgeschlossen:`);
  console.log(`   Patienten:    ${patUpdated} erfolgreich, ${patFailed} nicht gefunden`);
  console.log(`   Mitarbeiter:  ${maUpdated} erfolgreich, ${maFailed} nicht gefunden`);
  console.log("═".repeat(60));

  await registry.$disconnect();
}

main().catch((err) => {
  console.error("❌ Fehler:", err);
  process.exit(1);
});
