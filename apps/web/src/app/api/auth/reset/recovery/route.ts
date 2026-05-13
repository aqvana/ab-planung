/**
 * POST /api/auth/reset/recovery
 *
 * Body: email, recoveryKey, password
 *
 * Self-Service-Reset über den 12-Wörter-Recovery-Key. Funktioniert auch
 * komplett ohne Mail-Versand.
 *
 * Rate-Limit über LoginAttempt-Tabelle: max 5 falsche Recovery-Versuche
 * pro E-Mail / 15 min → Account-Lockout (wie beim normalen Login).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { decrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import { logAudit } from "@/lib/audit";
import { isLockedOut, recordFailedLogin, clearLockout } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const recoveryKey = String(form.get("recoveryKey") ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const password = String(form.get("password") ?? "");

  if (!email || !recoveryKey || password.length < 10) {
    return NextResponse.json({ error: "invalid-input" }, { status: 400 });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    null;

  // Lockout-Check (wie beim Login)
  if (await isLockedOut(email)) {
    return NextResponse.json({ error: "locked" }, { status: 429 });
  }

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { email },
    select: {
      id: true,
      recoveryKeyWrapped: true,
      status: true,
    },
  });

  // Konstante-Zeit-Verhalten: immer einen verify-Roundtrip machen, auch wenn
  // User nicht existiert (verhindert Timing-Attacks gegen Account-Existenz)
  const encKey = loadKey(env().ENCRYPTION_KEY);
  let valid = false;
  if (user?.recoveryKeyWrapped && user.status !== "DISABLED") {
    try {
      const storedHash = decrypt(Buffer.from(user.recoveryKeyWrapped), encKey);
      valid = await verifyPassword(storedHash, recoveryKey);
    } catch {
      valid = false;
    }
  } else {
    // Dummy-Verify gegen statischen Hash, gleiche CPU-Zeit
    await verifyPassword(
      "$argon2id$v=19$m=65536,t=3,p=1$YWJjZGVmZ2g$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      recoveryKey,
    );
  }

  if (!valid || !user) {
    await recordFailedLogin(email);
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  await clearLockout(email);

  // Passwort setzen + Recovery-Key invalidieren (User soll neuen erzeugen)
  const passwordHash = await hashPassword(password);
  await registry.globalUser.update({
    where: { id: user.id },
    data: {
      passwordHash,
      status: "ACTIVE",
      // Recovery-Key wird invalidiert — User muss in den Settings einen
      // neuen erzeugen (kommt mit 2FA-Setup-Block).
      recoveryKeyWrapped: null,
      recoveryKeyHint: null,
    },
  });

  await logAudit({
    action: "PASSWORD_RESET_COMPLETED",
    globalUserId: user.id,
    tenantId: null,
    ip,
    userAgent: req.headers.get("user-agent") ?? undefined,
    metadata: { email, via: "RECOVERY_KEY" },
  });
  await logAudit({
    action: "RECOVERY_KEY_USED",
    globalUserId: user.id,
    tenantId: null,
    ip,
    metadata: { email },
  });

  return NextResponse.redirect(
    new URL("/login?msg=password-reset-ok", req.url),
    { status: 303 },
  );
}
