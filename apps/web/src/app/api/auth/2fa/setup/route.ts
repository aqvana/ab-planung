/**
 * POST /api/auth/2fa/setup
 *
 * Erzeugt ein neues TOTP-Secret + speichert es (verschlüsselt) am User,
 * solange `totpEnabled=false`. Returnt das Secret + die `otpauth://`-URI
 * für den QR-Code.
 *
 * Wichtig: erst nach erfolgreichem POST /enable wird totpEnabled gesetzt.
 */
import { NextResponse } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { encrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import { requireSession } from "@/lib/auth/guards";
import { generateTotpSecret, totpUri } from "@/lib/auth/totp";

export const dynamic = "force-dynamic";

function bufToUint8(buf: Buffer): Uint8Array<ArrayBuffer> {
  const ab = new ArrayBuffer(buf.length);
  const view = new Uint8Array(ab);
  view.set(buf);
  return view;
}

export async function POST() {
  const session = await requireSession();

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { id: session.globalUserId },
    select: { id: true, email: true, totpEnabled: true },
  });
  if (!user) return NextResponse.json({ ok: false, error: "user-not-found" }, { status: 404 });
  if (user.totpEnabled) {
    return NextResponse.json(
      { ok: false, error: "already-enabled" },
      { status: 400 },
    );
  }

  const secret = generateTotpSecret();
  const encKey = loadKey(env().ENCRYPTION_KEY);
  const encBuf = encrypt(secret, encKey);

  await registry.globalUser.update({
    where: { id: user.id },
    data: { totpSecretEnc: bufToUint8(encBuf) },
  });

  return NextResponse.json({
    ok: true,
    secret,
    uri: totpUri(secret, user.email),
  });
}
