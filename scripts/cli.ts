#!/usr/bin/env tsx
/**
 * `pnpm ab-planung <command>` — Subcommands für Tenant-/Admin-/Seed-Operationen.
 *
 * Verfügbare Befehle:
 *   tenant:create   --slug=<s> --name=<n> [--bundesland=BE|SN|MV]
 *   tenant:list
 *   admin:create    --email=<e>
 *   invite          --email=<e> --tenant=<slug> --role=OWNER|PLANER|PFLEGER
 *   migrate:tenants
 *   seed            --tenant=<slug>
 *   import:csv      --tenant=<slug> --table=<t> --file=<path>
 */

import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Lade .env aus dem Repo-Root (zwei Ebenen über scripts/cli.ts)
const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, "..", ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
  }
}

const { loadKey, encrypt } = await import("../packages/core/src/crypto.js");
const { getRegistryClient } = await import("../packages/prisma-registry/src/index.js");

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];

if (!cmd) {
  printHelp();
  process.exit(1);
}

try {
  switch (cmd) {
    case "tenant:create":
      await tenantCreate(args);
      break;
    case "tenant:list":
      await tenantList();
      break;
    case "admin:create":
      await adminCreate(args);
      break;
    case "invite":
      await invite(args);
      break;
    case "migrate:tenants":
      await migrateTenants();
      break;
    case "seed":
      await seed(args);
      break;
    case "seed:today":
      await seedTodayCmd(args);
      break;
    case "seed:fresh":
      await seedFreshCmd(args);
      break;
    case "seed:musterstandort":
      await seedMusterstandortCmd(args);
      break;
    case "seed:berlin-demo":
      await seedBerlinDemoCmd();
      break;
    case "import:csv":
      console.log("import:csv: not yet implemented (M24)");
      break;
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exit(1);
  }
} catch (err) {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  const { disconnectRegistry } = await import(
    "../packages/prisma-registry/src/index.js"
  );
  await disconnectRegistry();
}

// ─── Commands ────────────────────────────────────────────────────────────

async function tenantCreate(args: ParsedArgs) {
  const slug = req(args, "slug");
  const name = req(args, "name");
  const bundesland = (args.bundesland as string) ?? "BE";
  if (!["BE", "SN", "MV"].includes(bundesland)) {
    throw new Error("--bundesland must be BE | SN | MV");
  }
  const dbUrl =
    args["db-url"] ??
    process.env[`DATABASE_${slug.toUpperCase()}_URL`] ??
    `postgresql://abp:abp@localhost:5432/ab_planung_${slug}?schema=public`;
  if (typeof dbUrl !== "string") throw new Error("dbUrl missing");

  console.log(`Creating tenant "${slug}" (${name}, ${bundesland}) ...`);
  console.log(`  dbUrl: ${dbUrl.replace(/:[^:@]+@/, ":***@")}`);

  const key = loadKey(process.env.ENCRYPTION_KEY);
  const dbUrlEnc = encrypt(dbUrl, key);

  const prisma = getRegistryClient();
  const tenant = await prisma.tenant.upsert({
    where: { slug },
    create: { slug, name, dbUrlEnc, bundesland, status: "AKTIV" },
    update: { name, bundesland },
  });
  console.log(`✓ Tenant ${tenant.slug} (id=${tenant.id}) registered`);

  console.log(`Running migrations against ${slug} DB ...`);
  execSync(
    `pnpm --filter @abp/prisma-tenant exec prisma migrate deploy --schema=./prisma/schema.prisma`,
    {
      stdio: "inherit",
      env: { ...process.env, DATABASE_TENANT_URL: dbUrl },
    },
  );
  console.log(`✓ Tenant ${slug} DB migrated`);
}

async function tenantList() {
  const prisma = getRegistryClient();
  const tenants = await prisma.tenant.findMany({ orderBy: { slug: "asc" } });
  for (const t of tenants) {
    console.log(`  ${t.slug.padEnd(12)} ${t.status.padEnd(12)} ${t.bundesland}   ${t.name}`);
  }
  if (tenants.length === 0) console.log("(no tenants yet)");
}

async function adminCreate(args: ParsedArgs) {
  const email = req(args, "email").toLowerCase();
  const password = (args["password"] as string | undefined) ?? null;
  const argon2 = (await import("argon2")).default;
  const prisma = getRegistryClient();

  const existing = await prisma.globalUser.findUnique({ where: { email } });
  if (existing) {
    console.log(`User ${email} existiert bereits (id=${existing.id})`);
    if (password) {
      const hash = await argon2.hash(password, { type: argon2.argon2id });
      await prisma.globalUser.update({
        where: { id: existing.id },
        data: { passwordHash: hash, status: "ACTIVE", isPlatformAdmin: true },
      });
      console.log(`✓ Passwort + Admin-Flag aktualisiert`);
    } else {
      await prisma.globalUser.update({
        where: { id: existing.id },
        data: { isPlatformAdmin: true, status: "ACTIVE" },
      });
      console.log(`✓ Admin-Flag gesetzt (kein Passwort übergeben)`);
    }
    return;
  }

  if (!password) {
    throw new Error(
      "Erstes Anlegen eines Admins braucht --password=<plaintext>. (Aufruf-Beispiel: pnpm ab-planung admin:create --email=kevin@kflow.systems --password=mySecret)",
    );
  }
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  const user = await prisma.globalUser.create({
    data: {
      email,
      passwordHash: hash,
      status: "ACTIVE",
      isPlatformAdmin: true,
    },
  });
  console.log(`✓ Platform-Admin angelegt: ${user.email} (id=${user.id})`);
  console.log(`  Login: ${process.env.APP_URL ?? "http://localhost:3000"}/login`);
}

async function invite(args: ParsedArgs) {
  const email = req(args, "email").toLowerCase();
  const slug = req(args, "tenant");
  const role = req(args, "role").toUpperCase();
  if (!["OWNER", "PLANER", "PFLEGER"].includes(role)) {
    throw new Error("--role must be OWNER | PLANER | PFLEGER");
  }
  const password = (args["password"] as string | undefined) ?? null;

  const prisma = getRegistryClient();
  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) throw new Error(`Tenant "${slug}" nicht gefunden`);

  let user = await prisma.globalUser.findUnique({ where: { email } });
  if (!user) {
    if (password) {
      const argon2 = (await import("argon2")).default;
      const hash = await argon2.hash(password, { type: argon2.argon2id });
      user = await prisma.globalUser.create({
        data: { email, passwordHash: hash, status: "ACTIVE" },
      });
      console.log(`✓ User ${email} angelegt mit gesetztem Passwort`);
    } else {
      user = await prisma.globalUser.create({ data: { email, status: "INVITED" } });
      console.log(`✓ User ${email} als INVITED angelegt (Setup-Token-Mail kommt in Phase 2)`);
    }
  }

  await prisma.membership.upsert({
    where: {
      globalUserId_tenantId_role: {
        globalUserId: user.id,
        tenantId: tenant.id,
        role: role as "OWNER" | "PLANER" | "PFLEGER",
      },
    },
    create: {
      globalUserId: user.id,
      tenantId: tenant.id,
      role: role as "OWNER" | "PLANER" | "PFLEGER",
    },
    update: {},
  });
  console.log(`✓ Membership ${role} in ${tenant.name} (${slug}) für ${email} gesetzt`);
}

async function migrateTenants() {
  const prisma = getRegistryClient();
  const key = loadKey(process.env.ENCRYPTION_KEY);
  const tenants = await prisma.tenant.findMany({ where: { status: "AKTIV" } });
  for (const t of tenants) {
    const { decrypt } = await import("../packages/core/src/crypto.js");
    const dbUrl = decrypt(Buffer.from(t.dbUrlEnc), key);
    console.log(`Migrating ${t.slug} ...`);
    execSync(
      `pnpm --filter @abp/prisma-tenant exec prisma migrate deploy --schema=./prisma/schema.prisma`,
      { stdio: "inherit", env: { ...process.env, DATABASE_TENANT_URL: dbUrl } },
    );
  }
  console.log("✓ all tenants migrated");
}

async function seed(args: ParsedArgs) {
  const slug = req(args, "tenant");
  const { seedTenant } = await import("./seed");
  await seedTenant(slug);
}

async function seedTodayCmd(args: ParsedArgs) {
  const slug = (args.tenant as string | undefined) ?? "berlin";
  const count = Number((args.count as string | undefined) ?? "30");
  const { seedToday } = await import("./seed-today");
  await seedToday({ slug, count });
}

async function seedFreshCmd(args: ParsedArgs) {
  const slug = (args.tenant as string | undefined) ?? "berlin";
  const count = Number((args.count as string | undefined) ?? "50");
  const weeks = Number((args.weeks as string | undefined) ?? "4");
  const { seedFresh } = await import("./seed-fresh");
  await seedFresh({ slug, count, weeks });
}

async function seedMusterstandortCmd(args: ParsedArgs) {
  const reset = args.reset === "true";
  const { seedMusterstandort } = await import("./seed-musterstandort");
  await seedMusterstandort({ reset });
}

async function seedBerlinDemoCmd() {
  const { seedBerlinDemo } = await import("./seed-berlin-demo");
  await seedBerlinDemo();
}

// ─── Helpers ──────────────────────────────────────────────────────────────

type ParsedArgs = { _: string[]; [k: string]: string | string[] };

function parseArgs(argv: string[]): ParsedArgs {
  const out: ParsedArgs = { _: [] };
  for (const a of argv) {
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq > -1) out[a.slice(2, eq)] = a.slice(eq + 1);
      else out[a.slice(2)] = "true";
    } else {
      out._.push(a);
    }
  }
  return out;
}

function req(args: ParsedArgs, key: string): string {
  const v = args[key];
  if (typeof v !== "string") throw new Error(`Missing required --${key}`);
  return v;
}

function printHelp() {
  console.log(`Usage: pnpm ab-planung <command> [options]

Commands:
  tenant:create   --slug=<s> --name=<n> [--bundesland=BE|SN|MV]
  tenant:list
  admin:create    --email=<e>
  invite          --email=<e> --tenant=<slug> --role=OWNER|PLANER|PFLEGER
  migrate:tenants
  seed            --tenant=<slug>
  seed:fresh      --tenant=<slug> [--count=50] [--weeks=4]
  seed:today      --tenant=<slug> [--count=30]
  seed:musterstandort [--reset]
  seed:berlin-demo
  import:csv      --tenant=<slug> --table=<t> --file=<path>
`);
}
