/**
 * POST /api/auth/2fa/disable — Deaktiviert 2FA für den eingeloggten User.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { requireSession } from "@/lib/auth/guards";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await requireSession();
  const registry = getRegistryClient();

  await registry.globalUser.update({
    where: { id: session.globalUserId },
    data: {
      totpEnabled: false,
      totpSecretEnc: null,
      backupCodesEnc: null,
    },
  });

  await logAudit({
    action: "TWO_FACTOR_DISABLED",
    globalUserId: session.globalUserId,
    tenantId: null,
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      null,
    userAgent: req.headers.get("user-agent") ?? undefined,
    metadata: { email: session.email },
  });

  return NextResponse.redirect(
    new URL("/settings/security?msg=2fa-off", req.url),
    { status: 303 },
  );
}
