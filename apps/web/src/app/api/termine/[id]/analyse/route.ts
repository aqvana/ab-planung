import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { analyseTermin } from "@/lib/scoring/analyse-termin";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const result = await analyseTermin(ctx.tenantSlug, id);
  await logAudit({
    action: "TERMIN_ANALYSIERT",
    globalUserId: ctx.session.globalUserId,
    tenantId: ctx.tenantId,
    entityType: "Termin",
    entityId: id,
    metadata: {
      kind: "termin-analysiert",
      candidatesAfterFilter: result.candidatesAfterFilter,
      candidatesTotalActive: result.candidatesTotalActive,
      ampel: result.ampel,
    },
  });
  return NextResponse.redirect(new URL(`/termine/${id}`, req.url), { status: 303 });
}
