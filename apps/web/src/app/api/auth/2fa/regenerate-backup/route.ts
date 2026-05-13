/**
 * POST /api/auth/2fa/regenerate-backup
 *
 * Generiert 10 frische Backup-Codes für den User, alte werden ungültig.
 * Plain-Codes werden in URL als ?codes=... übergeben — bewusst nur einmal
 * angezeigt (Page rendert sie und vergisst sie).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { encrypt, loadKey } from "@abp/core";
import { env } from "@/lib/env";
import { requireSession } from "@/lib/auth/guards";
import { generateBackupCodes, hashBackupCode } from "@/lib/auth/totp";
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
  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { id: session.globalUserId },
    select: { id: true, totpEnabled: true, email: true },
  });
  if (!user || !user.totpEnabled) {
    return NextResponse.redirect(
      new URL("/settings/security", req.url),
      { status: 303 },
    );
  }

  const backupCodes = generateBackupCodes();
  const hashes = backupCodes.map(hashBackupCode);
  const encKey = loadKey(env().ENCRYPTION_KEY);
  const encBackup = encrypt(JSON.stringify(hashes), encKey);

  await registry.globalUser.update({
    where: { id: user.id },
    data: { backupCodesEnc: bufToUint8(encBackup) },
  });

  await logAudit({
    action: "TWO_FACTOR_ENABLED",
    globalUserId: user.id,
    tenantId: null,
    metadata: { kind: "backup-codes-regenerated", email: user.email },
  });

  return NextResponse.redirect(
    new URL(
      `/settings/security/backup-codes?codes=${encodeURIComponent(backupCodes.join("\n"))}`,
      req.url,
    ),
    { status: 303 },
  );
}
