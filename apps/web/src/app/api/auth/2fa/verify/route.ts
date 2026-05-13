/**
 * POST /api/auth/2fa/verify
 *
 * Body: code, mode=totp|backup
 *
 * Pending-2FA-Session wird zu voller Session aufgewertet, sobald der Code
 * stimmt. Bei Backup-Code wird er aus der Liste verbraucht.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { decrypt, encrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import {
  getSession,
  createSession,
  setSessionCookie,
  clearSessionCookie,
} from "@/lib/session";
import { verifyTotp, verifyBackupCode } from "@/lib/auth/totp";
import { tenantCookieName } from "@/lib/session";
import { recordFailedLogin, clearLockout } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

function bufToUint8(buf: Buffer): Uint8Array<ArrayBuffer> {
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || !session.pending2fa) {
    return NextResponse.json({ error: "no-pending-2fa" }, { status: 401 });
  }
  const form = await req.formData();
  const code = String(form.get("code") ?? "").trim();
  const mode = String(form.get("mode") ?? "totp");
  if (!code) {
    return NextResponse.json({ error: "missing-code" }, { status: 400 });
  }

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { id: session.globalUserId },
  });
  if (!user || !user.totpEnabled || !user.totpSecretEnc) {
    return NextResponse.json(
      { error: "2fa-not-configured" },
      { status: 400 },
    );
  }

  const encKey = loadKey(env().ENCRYPTION_KEY);
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    null;
  const ua = req.headers.get("user-agent") ?? undefined;

  let valid = false;
  if (mode === "totp") {
    try {
      const secret = decrypt(Buffer.from(user.totpSecretEnc), encKey);
      valid = verifyTotp(secret, code);
    } catch {
      valid = false;
    }
  } else if (mode === "backup") {
    if (!user.backupCodesEnc) {
      valid = false;
    } else {
      try {
        const stored = decrypt(Buffer.from(user.backupCodesEnc), encKey);
        const hashes: string[] = JSON.parse(stored);
        const result = verifyBackupCode(code, hashes);
        if (result.ok) {
          valid = true;
          // Backup-Code verbrauchen
          const encNew = encrypt(JSON.stringify(result.remainingHashes), encKey);
          await registry.globalUser.update({
            where: { id: user.id },
            data: { backupCodesEnc: bufToUint8(encNew) },
          });
          await logAudit({
            action: "BACKUP_CODE_USED",
            globalUserId: user.id,
            tenantId: null,
            ip,
            userAgent: ua,
            metadata: { remaining: result.remainingHashes.length },
          });
        }
      } catch {
        valid = false;
      }
    }
  }

  if (!valid) {
    await recordFailedLogin(user.email);
    await logAudit({
      action: "TWO_FACTOR_VERIFY_FAILED",
      globalUserId: user.id,
      tenantId: null,
      ip,
      userAgent: ua,
      metadata: { email: user.email, mode },
    });
    return NextResponse.redirect(
      new URL("/login/2fa?msg=invalid", req.url),
      { status: 303 },
    );
  }

  await clearLockout(user.email);

  // Volle Session ausstellen (pending2fa weg)
  const memberships = await registry.membership.findMany({
    where: { globalUserId: user.id },
    include: { tenant: { select: { id: true, slug: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const cookieSlug = req.cookies.get(tenantCookieName())?.value;
  const tenantSlug =
    memberships.find(
      (m) => m.tenant.slug === cookieSlug && m.tenant.status === "AKTIV",
    )?.tenant.slug ??
    memberships.find((m) => m.tenant.status === "AKTIV")?.tenant.slug;

  // Alte pending-Session löschen + neue ausstellen
  await clearSessionCookie();
  const jwt = await createSession({
    globalUserId: user.id,
    email: user.email,
    isPlatformAdmin: user.isPlatformAdmin,
    tenantSlug,
  });
  await setSessionCookie(jwt);

  await registry.globalUser.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await logAudit({
    action: "USER_LOGIN",
    globalUserId: user.id,
    tenantId: memberships.find((m) => m.tenant.slug === tenantSlug)?.tenant.id,
    ip,
    userAgent: ua,
    metadata: { email: user.email, with2fa: true, mode },
  });

  if (!tenantSlug && user.isPlatformAdmin) {
    return NextResponse.redirect(new URL("/admin/global", req.url), {
      status: 303,
    });
  }
  if (!tenantSlug) {
    return NextResponse.redirect(new URL("/login?msg=no-tenant", req.url), {
      status: 303,
    });
  }
  return NextResponse.redirect(new URL("/dashboard", req.url), {
    status: 303,
  });
}
