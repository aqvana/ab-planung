import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { findRescheduleSlots } from "@/lib/scoring/find-slots";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    suchRangeTage: z.number().int().min(1).max(60).optional(),
    bevorzugSelbenMa: z.boolean().optional(),
    bevorzugSelbeUhrzeit: z.boolean().optional(),
    bevorzugSelbenWochentag: z.boolean().optional(),
    topN: z.number().int().min(1).max(20).optional(),
    skipFeiertage: z.boolean().optional(),
  })
  .default({});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);

  let json: unknown = {};
  try {
    if (req.headers.get("content-length") && req.headers.get("content-length") !== "0") {
      json = await req.json();
    }
  } catch {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "validation-failed" },
      { status: 400 },
    );
  }

  try {
    const result = await findRescheduleSlots(ctx.tenantSlug, id, parsed.data);
    return NextResponse.json({
      slots: result.slots.map((s) => ({
        start: s.start.toISOString(),
        ende: s.ende.toISOString(),
        mitarbeiterId: s.mitarbeiterId,
        mitarbeiterName: s.mitarbeiterName,
        gesamt: s.gesamt,
        gesamtRaw: s.gesamtRaw,
        ampel: s.ampel,
        breakdown: s.breakdown,
        wegzeitMinutenAnfahrt: s.wegzeitMinutenAnfahrt,
        delta: s.delta,
        notes: s.notes,
      })),
      currentMaBlockungen: result.currentMaBlockungen,
      currentMaName: result.currentMaName,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown-error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
