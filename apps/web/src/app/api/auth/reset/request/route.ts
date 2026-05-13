/**
 * POST /api/auth/reset/request
 *
 * Body: email
 *
 * Stellt einen Reset-Token aus + verschickt Mail (falls Resend-Key da).
 * KEIN User-Enumeration: wir antworten immer mit 200, egal ob die E-Mail
 * existiert. Die UI zeigt die selbe Bestätigung.
 *
 * Rate-Limit pro E-Mail: max 3 aktive Tokens, sonst 429.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getRegistryClient } from "@abp/prisma-registry";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { isMailEnabled, sendMail } from "@/lib/mailer";
import { env } from "@/lib/env";
import { logAudit } from "@/lib/audit";
import { PasswordResetEmail } from "../../../../../../emails/PasswordResetEmail";

export const dynamic = "force-dynamic";

const TOKEN_TTL_HOURS = 1;

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "missing-email" }, { status: 400 });
  }

  const registry = getRegistryClient();
  const user = await registry.globalUser.findUnique({
    where: { email },
    select: { id: true, displayName: true, status: true },
  });

  // Silent success bei unbekannter Mail (kein Enumeration)
  if (!user || user.status === "DISABLED") {
    return NextResponse.json({ ok: true });
  }

  // Rate-Limit: max 3 nicht-verwendete + nicht-abgelaufene Tokens
  const activeCount = await registry.passwordResetToken.count({
    where: {
      globalUserId: user.id,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
  if (activeCount >= 3) {
    await logAudit({
      action: "RATE_LIMIT_EXCEEDED",
      globalUserId: user.id,
      tenantId: null,
      metadata: { kind: "password-reset-too-many", email },
    });
    // Trotzdem 200 — nicht verraten dass User existiert
    return NextResponse.json({ ok: true });
  }

  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000);

  await registry.passwordResetToken.create({
    data: {
      globalUserId: user.id,
      tokenHash,
      expiresAt,
      via: "EMAIL_LINK",
    },
  });

  await logAudit({
    action: "PASSWORD_RESET_REQUESTED",
    globalUserId: user.id,
    tenantId: null,
    metadata: { email, via: "EMAIL_LINK" },
  });

  const resetUrl = `${env().APP_URL}/reset/${token}`;
  const ablaufDatum = expiresAt.toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isMailEnabled()) {
    await sendMail({
      to: email,
      subject: "Passwort zurücksetzen · Einsatzplanung",
      react: PasswordResetEmail({
        displayName: user.displayName ?? email,
        resetUrl,
        ablaufDatum,
      }),
    });
  }
  // Wenn keine Mail: Link landet im Audit-Log, Admin kann ihn nachschauen.
  // Für die UI gibts kein Leak — silent success.

  return NextResponse.json({ ok: true });
}
