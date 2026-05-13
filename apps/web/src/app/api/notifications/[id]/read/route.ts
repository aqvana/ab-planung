import { NextResponse, type NextRequest } from "next/server";
import { requireSession } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";

export const dynamic = "force-dynamic";

/**
 * Markiert eine einzelne Notification als gelesen (nur wenn sie dem User gehört).
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const session = await requireSession();
  const db = getRegistryClient();

  const n = await db.notification.findUnique({ where: { id } });
  if (!n || n.globalUserId !== session.globalUserId) {
    return NextResponse.json({ error: "not-found" }, { status: 404 });
  }
  if (n.readAt) return NextResponse.json({ ok: true, already: true });

  await db.notification.update({
    where: { id },
    data: { readAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
