import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { analyseTermin } from "@/lib/scoring/analyse-termin";

export const dynamic = "force-dynamic";

const Body = z.object({
  von: z.string().min(10),
  bis: z.string().min(10),
  ampelMin: z.enum(["GRUEN", "GELB"]).default("GELB"),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  let json: unknown;
  try {
    json = await req.json();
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

  const von = new Date(`${parsed.data.von}T00:00:00`);
  const bis = new Date(`${parsed.data.bis}T23:59:59`);
  if (Number.isNaN(von.getTime()) || Number.isNaN(bis.getTime()) || von >= bis) {
    return NextResponse.json({ error: "datum-ungueltig" }, { status: 400 });
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const offen = await db.termin.findMany({
    where: {
      status: "OFFEN",
      mitarbeiterId: null,
      start: { gte: von, lt: bis },
    },
    include: {
      patient: { select: { vorname: true, nachname: true, ort: true } },
    },
    orderBy: { start: "asc" },
    take: 80, // Performance-Limit
  });

  // Pro Termin: analyseTermin (DB-read heavy). Bei großen Mengen besser
  // parallel. Hier sequenziell zur Vorsicht; eventueller Worker-Mode in Sprint 3.
  const ampelOk = (a: string) =>
    parsed.data.ampelMin === "GRUEN"
      ? a === "GRUEN"
      : a === "GRUEN" || a === "GELB";

  const items = await Promise.all(
    offen.map(async (t) => {
      try {
        const r = await analyseTermin(ctx.tenantSlug, t.id);
        const top = r.candidates[0] ?? null;
        const passt = top ? ampelOk(top.ampel) : false;
        return {
          terminId: t.id,
          start: t.start.toISOString(),
          dauerMinuten: t.dauerMinuten,
          patientName: `${t.patient.vorname} ${t.patient.nachname}`,
          patientOrt: t.patient.ort,
          klärungsTyp: t.klärungsTyp,
          topMaId: top?.mitarbeiterId ?? null,
          topMaName: top?.name ?? null,
          topScore: top?.gesamt ?? null,
          topAmpel: top?.ampel ?? null,
          passt,
          alternativen: r.candidates.slice(1, 4).map((c) => ({
            id: c.mitarbeiterId,
            name: c.name,
            score: c.gesamt,
            ampel: c.ampel,
          })),
        };
      } catch {
        return {
          terminId: t.id,
          start: t.start.toISOString(),
          dauerMinuten: t.dauerMinuten,
          patientName: `${t.patient.vorname} ${t.patient.nachname}`,
          patientOrt: t.patient.ort,
          klärungsTyp: t.klärungsTyp,
          topMaId: null,
          topMaName: null,
          topScore: null,
          topAmpel: null,
          passt: false,
          alternativen: [],
        };
      }
    }),
  );

  return NextResponse.json({
    total: offen.length,
    items,
  });
}
