/**
 * Helper: Setup-Einladung für einen GlobalUser erzeugen.
 *
 * 1. SetupToken anlegen (24h gültig)
 * 2. Setup-URL bauen
 * 3. Falls Mail-Versand aktiv: Mail schicken
 * 4. Returnt das Resultat — Aufrufer kann UI entsprechend anzeigen
 *    (z.B. "Mail versendet" vs. "Link kopieren")
 */

import { getRegistryClient } from "@abp/prisma-registry";
import { env } from "@/lib/env";
import { isMailEnabled, sendMail } from "@/lib/mailer";
import { generateToken, hashToken } from "./tokens";
import { InviteSetupEmail } from "../../../emails/InviteSetupEmail";

const TOKEN_TTL_HOURS = 24 * 7; // 7 Tage

export type InviteResult = {
  token: string; // plain — nicht persistent speichern!
  setupUrl: string;
  expiresAt: Date;
  mailSent: boolean;
  mailSkippedReason?: string;
};

export async function createSetupInvite(opts: {
  globalUserId: string;
  email: string;
  displayName: string;
  inviterName: string;
  tenantName: string;
}): Promise<InviteResult> {
  const registry = getRegistryClient();

  // Alte aktive Setup-Tokens für diesen User invalidieren (single-flight)
  await registry.setupToken.updateMany({
    where: { globalUserId: opts.globalUserId, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(
    Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000,
  );

  await registry.setupToken.create({
    data: {
      globalUserId: opts.globalUserId,
      tokenHash,
      expiresAt,
    },
  });

  const setupUrl = `${env().APP_URL}/setup/${token}`;
  const ablaufDatum = expiresAt.toLocaleString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (!isMailEnabled()) {
    return {
      token,
      setupUrl,
      expiresAt,
      mailSent: false,
      mailSkippedReason: "no-key",
    };
  }

  const result = await sendMail({
    to: opts.email,
    subject: `Einladung zur Einsatzplanung · ${opts.tenantName}`,
    react: InviteSetupEmail({
      displayName: opts.displayName,
      setupUrl,
      inviterName: opts.inviterName,
      tenantName: opts.tenantName,
      ablaufDatum,
    }),
  });

  return {
    token,
    setupUrl,
    expiresAt,
    mailSent: result.sent,
    mailSkippedReason: result.sent ? undefined : result.reason,
  };
}
