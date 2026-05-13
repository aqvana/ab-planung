import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const Schema = z.object({
  start: z.string().datetime().or(z.string().min(10)),
  dauerMinuten: z.coerce.number().int().min(10).max(480),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const form = await req.formData();
  const parsed = Schema.safeParse({
    start: form.get("start"),
    dauerMinuten: form.get("dauerMinuten"),
  });
  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/termine/${id}?msg=invalid`, req.url), {
      status: 303,
    });
  }
  const db = await getTenantDb(ctx.tenantSlug);
  const t = await db.termin.findUnique({ where: { id } });
  if (!t) {
    return NextResponse.redirect(new URL(`/termine/${id}?msg=not-found`, req.url), {
      status: 303,
    });
  }

  const newStart = new Date(parsed.data.start);
  const newEnde = new Date(newStart.getTime() + parsed.data.dauerMinuten * 60_000);

  await db.termin.update({
    where: { id },
    data: {
      start: newStart,
      ende: newEnde,
      dauerMinuten: parsed.data.dauerMinuten,
      // Analyse-Resultat invalidieren, da Zeit-Slot geändert
      analyseScores: null as never,
      ampelStatus: "NICHT_ANALYSIERT",
    },
  });
  await db.terminHistory.create({
    data: {
      terminId: id,
      globalUserId: ctx.session.globalUserId,
      diff: {
        start: { from: t.start.toISOString(), to: newStart.toISOString() },
        dauerMinuten: { from: t.dauerMinuten, to: parsed.data.dauerMinuten },
      },
    },
  });
  await logAudit({
    action: "TERMIN_VERSCHOBEN",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: {
      kind: "termin-updated",
      start: newStart.toISOString(),
      dauerMinuten: parsed.data.dauerMinuten,
    },
  });

  return NextResponse.redirect(new URL(`/termine/${id}?msg=aktualisiert`, req.url), {
    status: 303,
  });
}
