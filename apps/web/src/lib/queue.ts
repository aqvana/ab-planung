/**
 * Queue-Producer für BullMQ-Jobs aus dem Web-Layer.
 *
 * Der Worker (apps/worker) hat seinen eigenen Queue/Connection-Code.
 * Hier produzieren wir nur Jobs aus Server-Actions/API-Routes.
 *
 * Lazy-init der Connection, weil Next.js die Datei mehrfach laden kann.
 */

import { Queue } from "bullmq";
import IORedis from "ioredis";

let _connection: IORedis | null = null;
function getConnection(): IORedis {
  if (!_connection) {
    _connection = new IORedis(
      process.env.REDIS_URL ?? "redis://localhost:6379",
      { maxRetriesPerRequest: null },
    );
  }
  return _connection;
}

let _queues: Record<string, Queue> = {};
function getQueue(name: string): Queue {
  if (!_queues[name]) {
    _queues[name] = new Queue(name, { connection: getConnection() });
  }
  return _queues[name]!;
}

// ─── Queue-Namen (müssen mit apps/worker/src/index.ts übereinstimmen) ─────
export const QUEUE_GEOCODING = "abp.geocoding";

// ─── Job-Payload-Typen ─────────────────────────────────────────────────────

export type GeocodingJobPayload = {
  tenantSlug: string;
  entity: "patient" | "mitarbeiter";
  id: string;
};

// ─── Producer-Funktionen ───────────────────────────────────────────────────

/**
 * Reiht einen Geocoding-Job für einen Patienten oder Mitarbeiter ein.
 *
 * Failsafe: bei Redis-Fehler wird der Fehler geloggt, aber NICHT geworfen —
 * das Anlegen/Bearbeiten soll nicht scheitern nur weil das Geocoding nicht
 * eingereiht werden konnte. Der Backfill-Cron fängt das später nach.
 */
export async function enqueueGeocoding(
  payload: GeocodingJobPayload,
): Promise<void> {
  try {
    const q = getQueue(QUEUE_GEOCODING);
    await q.add(`${payload.entity}:${payload.id}`, payload, {
      // Idempotent: gleiche Job-ID überschreibt den vorigen
      jobId: `${payload.tenantSlug}:${payload.entity}:${payload.id}`,
      attempts: 3,
      backoff: { type: "exponential", delay: 30_000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 100 },
    });
  } catch (e) {
    console.error("[queue] enqueueGeocoding failed", e);
  }
}
