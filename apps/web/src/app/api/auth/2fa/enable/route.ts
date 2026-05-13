/**
 * POST /api/auth/2fa/enable
 *
 * Body: code (6-stellig)
 *
 * Validiert TOTP-Code gegen gespeichertes Secret und aktiviert 2FA für den
 * User. Erzeugt 10 Backup-Codes (hashed gespeichert, plain einmalig zurück).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { decrypt, encrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import { requireSession } from "@/lib/auth/guards";
import {
  verifyTotp,
  generateBackupCodes,
  hashBackupCode,
} from "@/lib/auth/totp";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

function bufToUint8(buf: Buffer): Uint8Array<ArrayBuffer> {
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

export async function POST(req: NextRequest) {
  const session = await requireSession();
  const form = await req.formData();
  const code = String(form.get("code") ?? "").trim();
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { ok: false, error: "invalid-code-format" },
      { status: 400 },
    );
  }

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { id: session.globalUserId },
    select: { id: true, totpEnabled: true, totpSecretEnc: true, email: true },
  });
  if (!user || !user.totpSecretEnc) {
    return NextResponse.json(
      { ok: false, error: "no-setup-pending" },
      { status: 400 },
    );
  }
  if (user.totpEnabled) {
    return NextResponse.json(
      { ok: false, error: "already-enabled" },
      { status: 400 },
    );
  }

  const encKey = loadKey(env().ENCRYPTION_KEY);
  const secret = decrypt(Buffer.from(user.totpSecretEnc), encKey);
  if (!verifyTotp(secret, code)) {
    return NextResponse.json(
      { ok: false, error: "invalid-code" },
      { status: 400 },
    );
  }

  // Backup-Codes generieren
  const backupCodes = generateBackupCodes();
  const hashes = backupCodes.map(hashBackupCode);
  const encBackup = encrypt(JSON.stringify(hashes), encKey);

  await registry.globalUser.update({
    where: { id: user.id },
    data: {
      totpEnabled: true,
      backupCodesEnc: bufToUint8(encBackup),
    },
  });

  await logAudit({
    action: "TWO_FACTOR_ENABLED",
    globalUserId: user.id,
    tenantId: null,
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      null,
    userAgent: req.headers.get("user-agent") ?? undefined,
    metadata: { email: user.email },
  });

  return NextResponse.json({ ok: true, backupCodes });
}
