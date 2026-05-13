import { z } from "zod";

const Schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  API_URL: z.string().url().default("http://localhost:3001"),
  DATABASE_REGISTRY_URL: z.string().min(1),
  ENCRYPTION_KEY: z.string().length(64),
  JWT_SECRET: z.string().min(32),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  // E-Mail-Versand (optional). Wenn RESEND_API_KEY gesetzt, wird via Resend
  // verschickt; sonst fällt der Mailer auf "loggen + Setup-Link im UI" zurück.
  // Inbox-Benachrichtigungen funktionieren immer (InboxBell-Polling).
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("onboarding@resend.dev"),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  COOKIE_DOMAIN: z.string().default("localhost"),
  COOKIE_SECURE: z.string().default("false"),
  CRON_SECRET: z.string().min(16).optional(),
});

export type Env = z.infer<typeof Schema>;

let _env: Env | undefined;
export function env(): Env {
  if (!_env) _env = Schema.parse(process.env);
  return _env;
}
