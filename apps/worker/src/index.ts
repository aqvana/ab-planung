import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import pino from "pino";
import { processGeocoding, type GeocodingJobPayload } from "./jobs/geocode";

// .env aus Repo-Root laden (Worker hat keinen Next.js-Loader)
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
for (const envPath of [
  resolve(__dirname, "..", "..", "..", ".env"),
  resolve(__dirname, "..", "..", ".env"),
]) {
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
      if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2];
    }
    break;
  }
}

const log = pino({ level: process.env.LOG_LEVEL ?? "info" });

const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

// Queue-Namen.
// Anmerkung: kein QUEUE_EMAIL — Benachrichtigungen laufen aktuell nur ueber
// die In-App-Inbox (Notification-Tabelle + InboxBell). SMTP/Resend kommt in
// einer spaeteren Phase.
export const QUEUE_GEOCODING = "abp.geocoding";
export const QUEUE_SCORING = "abp.scoring";
export const QUEUE_OVERLOAD = "abp.overload";

const queues = {
  geocoding: new Queue(QUEUE_GEOCODING, { connection }),
  scoring: new Queue(QUEUE_SCORING, { connection }),
  overload: new Queue(QUEUE_OVERLOAD, { connection }),
};

// Geocoding-Worker: laeuft via Nominatim, 1.1s Rate-Limit
new Worker<GeocodingJobPayload>(
  QUEUE_GEOCODING,
  async (job) => {
    return processGeocoding(job, log);
  },
  {
    connection,
    concurrency: 1, // single-flight wegen Rate-Limit
  },
);

new Worker(
  QUEUE_SCORING,
  async (job) => {
    log.info({ jobId: job.id, name: job.name }, "scoring stub");
  },
  { connection },
);

new Worker(
  QUEUE_OVERLOAD,
  async (job) => {
    log.info({ jobId: job.id, name: job.name }, "overload stub");
  },
  { connection },
);

log.info(
  { queues: Object.keys(queues) },
  "abp-worker started; waiting for jobs",
);

// Graceful shutdown
process.on("SIGTERM", async () => {
  log.info("SIGTERM received, draining queues");
  await Promise.all(Object.values(queues).map((q) => q.close()));
  await connection.quit();
  process.exit(0);
});
