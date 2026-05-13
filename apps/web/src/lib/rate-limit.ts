/**
 * Redis-basiertes Sliding-Window-Rate-Limit + Account-Lockout.
 * Phase 1 nutzt einfache fixed-window via INCR + EX.
 */
import { redis } from "./redis";

type Result = { allowed: boolean; remaining: number; retryAfter: number };

export async function rateLimit(opts: {
  key: string;
  max: number;
  windowSec: number;
}): Promise<Result> {
  const r = redis();
  const fullKey = `rl:${opts.key}`;
  const count = await r.incr(fullKey);
  if (count === 1) await r.expire(fullKey, opts.windowSec);
  const ttl = await r.ttl(fullKey);
  if (count > opts.max) {
    return { allowed: false, remaining: 0, retryAfter: ttl };
  }
  return { allowed: true, remaining: opts.max - count, retryAfter: ttl };
}

const LOCKOUT_KEY = (email: string) => `lockout:${email.toLowerCase()}`;
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_DURATION_SEC = 15 * 60;

export async function recordFailedLogin(email: string): Promise<{ locked: boolean }> {
  const r = redis();
  const key = LOCKOUT_KEY(email);
  const count = await r.incr(key);
  if (count === 1) await r.expire(key, LOCKOUT_DURATION_SEC);
  return { locked: count >= LOCKOUT_THRESHOLD };
}

export async function isLockedOut(email: string): Promise<boolean> {
  const r = redis();
  const v = await r.get(LOCKOUT_KEY(email));
  return v !== null && Number(v) >= LOCKOUT_THRESHOLD;
}

export async function clearLockout(email: string): Promise<void> {
  await redis().del(LOCKOUT_KEY(email));
}
