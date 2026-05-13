import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";

const PORT = Number(process.env.API_PORT ?? 4101);
const HOST = process.env.API_HOST ?? "0.0.0.0";

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? "info",
    redact: {
      paths: [
        "*.password",
        "*.passwordHash",
        "*.token",
        "*.versichertennummerEnc",
        "*.telefonEnc",
        "*.ENCRYPTION_KEY",
        "*.JWT_SECRET",
        "req.headers.authorization",
        "req.headers.cookie",
      ],
      censor: "[REDACTED]",
    },
  },
});

await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, {
  origin: (process.env.APP_URL ?? "http://localhost:3000").split(","),
  credentials: true,
});

app.get("/health", () => ({ status: "ok", ts: new Date().toISOString() }));

// Cron-Trigger-Endpunkte werden in M11/M23 ausgebaut
app.post("/internal/cron/termin-nachgenerierung", async () => ({ status: "stub" }));
app.post("/internal/cron/nightly-status", async () => ({ status: "stub" }));

// Export-Endpunkte werden in M19 ausgebaut
app.get("/export/routenplan", async () => ({ status: "stub" }));
app.get("/export/kalender", async () => ({ status: "stub" }));

app.listen({ port: PORT, host: HOST }, (err, addr) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  app.log.info(`abp-api listening on ${addr}`);
});
