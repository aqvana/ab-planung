import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getRegistryClient } from "@abp/prisma-registry";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, setSessionCookie, tenantCookieName } from "@/lib/session";
import { isLockedOut, rateLimit, recordFailedLogin, clearLockout } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function redirectTo(req: NextRequest, target: string, msg?: string) {
  const url = new URL(target, req.url);
  if (msg) url.searchParams.set("msg", msg);
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const parsed = Schema.safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return redirectTo(req, "/login", "invalid");

  const { email, password } = parsed.data;
  const emailLow = email.toLowerCase();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = req.headers.get("user-agent") ?? null;

  const ipLimit = await rateLimit({
    key: `login:ip:${ip ?? "anon"}`,
    max: 20,
    windowSec: 15 * 60,
  });
  if (!ipLimit.allowed) {
    await logAudit({ action: "RATE_LIMIT_EXCEEDED", ip, userAgent, metadata: { kind: "login-ip" } });
    return redirectTo(req, "/login", "rate-limited");
  }

  const emailLimit = await rateLimit({
    key: `login:email:${emailLow}`,
    max: 5,
    windowSec: 15 * 60,
  });
  if (!emailLimit.allowed) {
    await logAudit({ action: "RATE_LIMIT_EXCEEDED", ip, userAgent, metadata: { kind: "login-email", email: emailLow } });
    return redirectTo(req, "/login", "rate-limited");
  }

  if (await isLockedOut(emailLow)) {
    await logAudit({ action: "USER_LOGIN_FAILED", ip, userAgent, metadata: { email: emailLow, reason: "locked" } });
    return redirectTo(req, "/login", "locked");
  }

  const db = getRegistryClient();
  const user = await db.globalUser.findUnique({ where: { email: emailLow } });

  if (!user || !user.passwordHash) {
    await verifyPassword(
      "$argon2id$v=19$m=65536,t=3,p=1$YWFhYWFhYWFhYWFhYWFhYQ$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      password,
    ).catch(() => false);
    await recordFailedLogin(emailLow);
    await logAudit({
      action: "USER_LOGIN_FAILED",
      ip,
      userAgent,
      metadata: { email: emailLow, reason: user ? "no-password-set" : "unknown-user" },
    });
    return redirectTo(req, "/login", "invalid");
  }

  if (user.status !== "ACTIVE") {
    await logAudit({
      action: "USER_LOGIN_FAILED",
      ip,
      userAgent,
      globalUserId: user.id,
      metadata: { email: emailLow, reason: `status-${user.status}` },
    });
    return redirectTo(req, "/login", "invalid");
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    const { locked } = await recordFailedLogin(emailLow);
    if (locked) {
      await db.globalUser.update({ where: { id: user.id }, data: { status: "LOCKED" } });
      await logAudit({
        action: "ACCOUNT_LOCKED",
        ip,
        userAgent,
        globalUserId: user.id,
        metadata: { email: emailLow },
      });
      return redirectTo(req, "/login", "locked");
    }
    await logAudit({
      action: "USER_LOGIN_FAILED",
      ip,
      userAgent,
      globalUserId: user.id,
      metadata: { email: emailLow, reason: "bad-password" },
    });
    return redirectTo(req, "/login", "invalid");
  }

  await clearLockout(emailLow);

  // 2FA: wenn aktiviert, nur pending2fa-Session ausstellen und zu Challenge
  // umleiten. Erst nach erfolgreichem Verify wird die Session "voll".
  if (user.totpEnabled) {
    const pendingJwt = await createSession({
      globalUserId: user.id,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
      pending2fa: true,
    });
    await setSessionCookie(pendingJwt);
    return redirectTo(req, "/login/2fa");
  }

  await db.globalUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  const memberships = await db.membership.findMany({
    where: { globalUserId: user.id },
    include: { tenant: { select: { id: true, slug: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const cookieSlug = req.cookies.get(tenantCookieName())?.value;
  const tenantSlug =
    memberships.find((m) => m.tenant.slug === cookieSlug && m.tenant.status === "AKTIV")?.tenant.slug ??
    memberships.find((m) => m.tenant.status === "AKTIV")?.tenant.slug;

  const jwt = await createSession({
    globalUserId: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    tenantSlug,
  });
  await setSessionCookie(jwt);

  await logAudit({
    action: "USER_LOGIN",
    globalUserId: user.id,
    tenantId: memberships.find((m) => m.tenant.slug === tenantSlug)?.tenant.id,
    ip,
    userAgent,
    metadata: { email: emailLow },
  });

  if (!tenantSlug && user.isPlatformAdmin) return redirectTo(req, "/admin/global");
  if (!tenantSlug) return redirectTo(req, "/login", "no-tenant");

  // Pfleger → eigener Bereich, alle anderen → Dashboard
  const activeMembership = memberships.find((m) => m.tenant.slug === tenantSlug);
  if (activeMembership?.role === "PFLEGER") return redirectTo(req, "/me/heute");
  return redirectTo(req, "/dashboard");
}
