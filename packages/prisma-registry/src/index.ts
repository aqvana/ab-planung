import { PrismaClient } from "../generated/client/index.js";

export * from "../generated/client/index.js";

/**
 * Singleton via globalThis — überlebt Next.js HMR.
 * Ohne diesen Trick erzeugt jeder Hot-Reload einen neuen Client
 * und füllt die Postgres-Connections in Sekunden auf 100.
 */
type GlobalForPrisma = typeof globalThis & {
  __abpRegistryPrisma?: PrismaClient;
};

const g = globalThis as GlobalForPrisma;

export function getRegistryClient(): PrismaClient {
  if (!g.__abpRegistryPrisma) {
    g.__abpRegistryPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
      datasources: {
        db: {
          // connection_limit minimal: Registry braucht wenig parallele Queries.
          url: withConnectionLimit(process.env.DATABASE_REGISTRY_URL ?? "", 5),
        },
      },
    });
  }
  return g.__abpRegistryPrisma;
}

export async function disconnectRegistry() {
  if (g.__abpRegistryPrisma) {
    await g.__abpRegistryPrisma.$disconnect();
    g.__abpRegistryPrisma = undefined;
  }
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
