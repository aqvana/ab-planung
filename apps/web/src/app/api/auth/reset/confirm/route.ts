/**
 * POST /api/auth/reset/confirm
 *
 * Body: token, password
 *
 * Setzt das Passwort eines Users, falls der Token gültig ist.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { hashPassword } from "@/lib/auth/password";
import { hashToken } from "@/lib/auth/tokens";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  if (!token || password.length < 10) {
    return NextResponse.json({ error: "invalid-input" }, { status: 400 });
  }

  const registry = getRegistryClient();
  const tokenHash = hashToken(token);
  const resetToken = await registry.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { globalUser: { select: { id: true, email: true } } },
  });
  if (!resetToken) {
    return NextResponse.json({ error: "token-invalid" }, { status: 400 });
  }
  if (resetToken.usedAt) {
    return NextResponse.json({ error: "token-already-used" }, { status: 400 });
  }
  if (resetToken.expiresAt < new Date()) {
    return NextResponse.json({ error: "token-expired" }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  await registry.$transaction([
    registry.passwordResetToken.update({
      where: { id: resetToken.id },
      data: { usedAt: new Date() },
    }),
    registry.globalUser.update({
      where: { id: resetToken.globalUserId },
      data: { passwordHash, status: "ACTIVE" },
    }),
  ]);

  await logAudit({
    action: "PASSWORD_RESET_COMPLETED",
    globalUserId: resetToken.globalUserId,
    tenantId: null,
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      null,
    userAgent: req.headers.get("user-agent") ?? undefined,
    metadata: { email: resetToken.globalUser.email, via: resetToken.via },
  });

  return NextResponse.redirect(
    new URL("/login?msg=password-reset-ok", req.url),
    { status: 303 },
  );
}
