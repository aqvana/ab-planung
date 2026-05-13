import { NextResponse } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import IORedis from "ioredis";

export const dynamic = "force-dynamic";

/**
 * Health-Check für Container-Orchestrator (Dokploy / Traefik).
 *
 *   200 — Postgres + Redis erreichbar
 *   503 — mindestens ein Backend nicht erreichbar (Details im Body)
 *
 * Wird vom Healthcheck im Dockerfile (siehe docker/Dockerfile.web) aufgerufen.
 */

let redisClient: IORedis | null = null;
function getRedis(): IORedis {
  if (!redisClient) {
    redisClient = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: false,
      connectTimeout: 3000,
    });
    redisClient.on("error", () => {
      // Stille Fehler — werden beim nächsten ping erkannt
    });
  }
  return redisClient;
}

export async function GET() {
  const checks: Record<string, "ok" | string> = {};
  let allOk = true;

  // ── Postgres (Registry-DB) ───────────────────────────────────────────────
  try {
    const db = getRegistryClient();
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("postgres timeout")), 3000),
      ),
    ]);
    checks.postgres = "ok";
  } catch (e) {
    checks.postgres = e instanceof Error ? e.message : "unknown";
    allOk = false;
  }

  // ── Redis ────────────────────────────────────────────────────────────────
  try {
    const r = getRedis();
    const pong = await Promise.race([
      r.ping(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("redis timeout")), 3000),
      ),
    ]);
    checks.redis = pong === "PONG" ? "ok" : `unexpected: ${pong}`;
    if (pong !== "PONG") allOk = false;
  } catch (e) {
    checks.redis = e instanceof Error ? e.message : "unknown";
    allOk = false;
  }

  const body = {
    status: allOk ? "ok" : "unhealthy",
    ts: new Date().toISOString(),
    checks,
  };

  return NextResponse.json(body, { status: allOk ? 200 : 503 });
}
