import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";

export const dynamic = "force-dynamic";

/**
 * Liefert die letzten 30 Notifications für den aktuellen User + ungelesen-Counter.
 */
export async function GET(): Promise<NextResponse> {
  const session = await requireSession();
  const db = getRegistryClient();

  const [items, unreadCount] = await Promise.all([
    db.notification.findMany({
      where: { globalUserId: session.globalUserId },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.notification.count({
      where: {
        globalUserId: session.globalUserId,
        readAt: null,
      },
    }),
  ]);

  return NextResponse.json({
    unreadCount,
    items: items.map((n) => ({
      id: n.id,
      type: n.type,
      titel: n.titel,
      text: n.text,
      href: n.href,
      tenantSlug: n.tenantSlug,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
  });
}

/**
 * Markiert ALLE Notifications des Users als gelesen.
 */
export async function POST(): Promise<NextResponse> {
  const session = await requireSession();
  const db = getRegistryClient();
  await db.notification.updateMany({
    where: { globalUserId: session.globalUserId, readAt: null },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
