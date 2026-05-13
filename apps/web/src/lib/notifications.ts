/**
 * Notification-Helper — Inbox-only.
 *
 * Schreibt einen Eintrag in die Registry-Tabelle `Notification`, der via
 * InboxBell-Komponente (60-s-Polling) in der TopBar angezeigt wird.
 *
 * KEIN E-Mail-Versand. SMTP/Resend-Integration ist aktuell deaktiviert —
 * sobald Versand-Daten verfuegbar sind, kann hier ein zusaetzlicher
 * Job-Trigger ergaenzt werden (das `emailSentAt`-Feld in der DB bleibt
 * dafuer reserviert).
 */

import { getRegistryClient } from "@abp/prisma-registry";
import type { Prisma, NotificationType } from "@abp/prisma-registry";

export type NotifyInput = {
  /** Empfänger als globalUserId-Liste */
  globalUserIds: string[];
  tenantSlug?: string;
  type: NotificationType;
  titel: string;
  text: string;
  /** Deep-Link für Inbox-Klick (z.B. /termine/[id]) */
  href?: string;
  payload?: Prisma.InputJsonValue;
};

export async function notify(input: NotifyInput): Promise<void> {
  if (input.globalUserIds.length === 0) return;
  const db = getRegistryClient();
  // Dedupe — gleicher User soll nicht mehrfach für gleiches Event spammen
  const uniqUserIds = [...new Set(input.globalUserIds)];
  await db.notification.createMany({
    data: uniqUserIds.map((globalUserId) => ({
      globalUserId,
      tenantSlug: input.tenantSlug,
      type: input.type,
      titel: input.titel,
      text: input.text,
      href: input.href,
      payload: input.payload ?? {},
    })),
  });
}

/**
 * Holt alle Planer + Owner für einen Tenant (für Klärungs-relevante Notifs).
 */
export async function getPlannersForTenant(tenantId: string): Promise<string[]> {
  const db = getRegistryClient();
  const memberships = await db.membership.findMany({
    where: {
      tenantId,
      role: { in: ["OWNER", "PLANER"] },
    },
    select: { globalUserId: true },
  });
  return memberships.map((m) => m.globalUserId);
}

/**
 * Holt globalUserId eines Mitarbeiters (falls verknüpft).
 */
export async function findMaGlobalUserId(
  tenantSlug: string,
  mitarbeiterEmail: string | null | undefined,
): Promise<string | null> {
  if (!mitarbeiterEmail) return null;
  const db = getRegistryClient();
  const user = await db.globalUser.findUnique({
    where: { email: mitarbeiterEmail.toLowerCase() },
    select: { id: true },
  });
  void tenantSlug; // tenant-Sicherung läuft über Mitarbeiter-Match in der Tenant-DB
  return user?.id ?? null;
}
