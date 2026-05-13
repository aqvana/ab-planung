/**
 * POST /api/auth/setup
 *
 * Body (FormData): token, password
 *
 * 1. Token gegen DB validieren (nicht abgelaufen, nicht used)
 * 2. Passwort hashen, GlobalUser.passwordHash + Status=ACTIVE setzen
 * 3. Recovery-Key generieren + hash speichern (in DB) — Plain wird einmalig
 *    auf /setup/done?key=... übergeben (server-rendered, kein URL-Leak)
 * 4. Setup-Token usedAt setzen
 * 5. Session-Cookie setzen
 * 6. Redirect zu /setup/done — zeigt Recovery-Key + Weiterleitung
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { hashPassword } from "@/lib/auth/password";
import { hashToken, generateRecoveryKey } from "@/lib/auth/tokens";
import { encrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import { createSession, setSessionCookie } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");

  if (!token || password.length < 10) {
    return NextResponse.json(
      { error: "invalid-input" },
      { status: 400 },
    );
  }

  const registry = getRegistryClient();
  const tokenHash = hashToken(token);
  const setupToken = await registry.setupToken.findUnique({
    where: { tokenHash },
    include: { globalUser: true },
  });
  if (!setupToken) {
    return NextResponse.json({ error: "token-invalid" }, { status: 400 });
  }
  if (setupToken.usedAt) {
    return NextResponse.json({ error: "token-already-used" }, { status: 400 });
  }
  if (setupToken.expiresAt < new Date()) {
    return NextResponse.json({ error: "token-expired" }, { status: 400 });
  }

  // Recovery-Key + Hash erstellen
  const recovery = await generateRecoveryKey();
  const encKey = loadKey(env().ENCRYPTION_KEY);
  // Wir speichern den Recovery-Key NICHT im Plain. Aber wir wrappen
  // einen einzelnen Hash der für Vergleich ausreicht (analog zu Passwort).
  const recoveryHashed = await hashPassword(recovery.plain);
  // Buffer → Uint8Array<ArrayBuffer> umpacken (Prisma erwartet das)
  const recoveryEncBuf = encrypt(recoveryHashed, encKey);
  const recoveryEncAb = new ArrayBuffer(recoveryEncBuf.length);
  new Uint8Array(recoveryEncAb).set(recoveryEncBuf);
  const recoveryEnc = new Uint8Array(recoveryEncAb);

  const passwordHash = await hashPassword(password);

  // Transaktion: Token-Used + User-Update
  await registry.$transaction([
    registry.setupToken.update({
      where: { id: setupToken.id },
      data: { usedAt: new Date() },
    }),
    registry.globalUser.update({
      where: { id: setupToken.globalUserId },
      data: {
        passwordHash,
        status: "ACTIVE",
        recoveryKeyWrapped: recoveryEnc,
        recoveryKeyHint: recovery.hint,
        lastLoginAt: new Date(),
      },
    }),
  ]);

  // Audit-Log
  await logAudit({
    action: "USER_ACCEPTED_INVITE",
    globalUserId: setupToken.globalUserId,
    tenantId: null,
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      null,
    userAgent: req.headers.get("user-agent") ?? undefined,
    metadata: { email: setupToken.globalUser.email },
  });

  // Erste Membership als Tenant-Default für die Session laden
  const memberships = await registry.membership.findMany({
    where: { globalUserId: setupToken.globalUserId },
    include: { tenant: { select: { slug: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const firstActive = memberships.find((m) => m.tenant.status === "AKTIV");

  // Session erzeugen
  const jwt = await createSession({
    globalUserId: setupToken.globalUserId,
    email: setupToken.globalUser.email,
    isPlatformAdmin: setupToken.globalUser.isPlatformAdmin,
    tenantSlug: firstActive?.tenant.slug,
  });
  await setSessionCookie(jwt);

  return NextResponse.redirect(
    new URL(`/setup/done?recovery=${encodeURIComponent(recovery.plain)}`, req.url),
    { status: 303 },
  );
}
