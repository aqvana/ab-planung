import { PrismaClient } from "../generated/client/index.js";

export * from "../generated/client/index.js";

/**
 * Cache von Prisma-Clients pro Tenant-Slug — via globalThis HMR-safe.
 */
type GlobalForTenant = typeof globalThis & {
  __abpTenantPrisma?: Map<string, PrismaClient>;
};

const g = globalThis as GlobalForTenant;
if (!g.__abpTenantPrisma) g.__abpTenantPrisma = new Map();
const clientsBySlug = g.__abpTenantPrisma;

export function getTenantClient(slug: string, dbUrl: string): PrismaClient {
  const cached = clientsBySlug.get(slug);
  if (cached) return cached;

  const client = new PrismaClient({
    datasources: { db: { url: withConnectionLimit(dbUrl, 5) } },
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  clientsBySlug.set(slug, client);
  return client;
}

export async function disconnectAllTenants() {
  for (const c of clientsBySlug.values()) {
    await c.$disconnect();
  }
  clientsBySlug.clear();
}

export function listCachedTenants(): string[] {
  return [...clientsBySlug.keys()];
}

function withConnectionLimit(url: string, limit: number): string {
  if (!url) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has("connection_limit")) {
      u.searchParams.set("connection_limit", String(limit));
    }
    return u.toString();
  } catch {
    return url;
  }
}
