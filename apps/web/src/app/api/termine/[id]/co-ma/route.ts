import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const AddSchema = z.object({
  mitarbeiterId: z.string().min(1),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const form = await req.formData();
  const action = String(form.get("_action") ?? "add");

  const db = await getTenantDb(ctx.tenantSlug);

  if (action === "remove") {
    const maId = String(form.get("mitarbeiterId") ?? "");
    if (!maId) {
      return NextResponse.redirect(new URL(`/termine/${id}?msg=invalid`, req.url), { status: 303 });
    }
    await db.terminMitarbeiter.deleteMany({
      where: { terminId: id, mitarbeiterId: maId },
    });
    await logAudit({
      action: "TERMIN_ZUGEWIESEN",
      globalUserId: ctx.session.globalUserId,
      tenantId: ctx.tenantId,
      entityType: "Termin",
      entityId: id,
      metadata: { kind: "co-ma-removed", mitarbeiterId: maId },
    });
    return NextResponse.redirect(new URL(`/termine/${id}?msg=co-ma-entfernt`, req.url), { status: 303 });
  }

  const parsed = AddSchema.safeParse({ mitarbeiterId: form.get("mitarbeiterId") });
  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/termine/${id}?msg=invalid`, req.url), { status: 303 });
  }
  await db.terminMitarbeiter.upsert({
    where: {
      terminId_mitarbeiterId: { terminId: id, mitarbeiterId: parsed.data.mitarbeiterId },
    },
    create: {
      terminId: id,
      mitarbeiterId: parsed.data.mitarbeiterId,
      rolle: "UNTERSTUETZUNG",
    },
    update: {},
  });
  await logAudit({
    action: "TERMIN_ZUGEWIESEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: { kind: "co-ma-added", mitarbeiterId: parsed.data.mitarbeiterId },
  });
  return NextResponse.redirect(new URL(`/termine/${id}?msg=co-ma-hinzugefuegt`, req.url), { status: 303 });
}
