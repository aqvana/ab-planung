/**
 * Cookie-Session.
 * JWT enthält nur `{ sub: globalUserId, sid: opaqueSessionId }`.
 * Echte Session-Daten (User-Profile, Memberships) liegen in Redis unter `sid:<sid>`.
 * Cookie ist httpOnly + SameSite=Lax + (Secure in Prod).
 */
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { redis } from "./redis";
import { randomToken } from "@abp/core";

const COOKIE_NAME = "abp-session";
const COOKIE_TTL_S = 60 * 60 * 12; // 12h
const REDIS_PREFIX = "sid:";

export type SessionData = {
  globalUserId: string;
  email: string;
  isPlatformAdmin: boolean;
  /** Aktiver Tenant-Slug, aus Cookie `abp-tenant` oder default-first-Membership */
  tenantSlug?: string;
  /** True wenn der User Stage-1 (Passwort) bestanden hat, aber noch die
   *  2FA-Challenge offen ist. Solche Sessions duerfen NUR /login/2fa,
   *  /api/auth/2fa/verify und /logout besuchen. */
  pending2fa?: boolean;
};

function secretKey(): Uint8Array {
  return new TextEncoder().encode(env().JWT_SECRET);
}

export async function createSession(data: SessionData): Promise<string> {
  const sid = randomToken(32);
  await redis().set(`${REDIS_PREFIX}${sid}`, JSON.stringify(data), "EX", COOKIE_TTL_S);
  const jwt = await new SignJWT({ sub: data.globalUserId, sid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${COOKIE_TTL_S}s`)
    .sign(secretKey());
  return jwt;
}

export async function setSessionCookie(jwt: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().COOKIE_SECURE === "true",
    path: "/",
    maxAge: COOKIE_TTL_S,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  const cookie = jar.get(COOKIE_NAME);
  jar.delete(COOKIE_NAME);
  if (cookie?.value) {
    try {
      const { payload } = await jwtVerify(cookie.value, secretKey());
      if (typeof payload.sid === "string") {
        await redis().del(`${REDIS_PREFIX}${payload.sid}`);
      }
    } catch {
      // ignore
    }
  }
}

export async function getSession(): Promise<SessionData | null> {
  const jar = await cookies();
  const cookie = jar.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  try {
    const { payload } = await jwtVerify(cookie.value, secretKey());
    if (typeof payload.sid !== "string") return null;
    const raw = await redis().get(`${REDIS_PREFIX}${payload.sid}`);
    if (!raw) return null;
    return JSON.parse(raw) as SessionData;
  } catch {
    return null;
  }
}

export async function updateSession(patch: Partial<SessionData>): Promise<void> {
  const jar = await cookies();
  const cookie = jar.get(COOKIE_NAME);
  if (!cookie?.value) return;
  const { payload } = await jwtVerify(cookie.value, secretKey());
  if (typeof payload.sid !== "string") return;
  const raw = await redis().get(`${REDIS_PREFIX}${payload.sid}`);
  if (!raw) return;
  const data = { ...(JSON.parse(raw) as SessionData), ...patch };
  await redis().set(`${REDIS_PREFIX}${payload.sid}`, JSON.stringify(data), "EX", COOKIE_TTL_S);
}

export function tenantCookieName() {
  return "abp-tenant";
}
