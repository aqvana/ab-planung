import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantContext } from "@/lib/auth/guards";
import { simulateBulkAssign } from "@/lib/termine/bulk-assign";

export const dynamic = "force-dynamic";

const Body = z.object({
  patientId: z.string().min(1),
  pattern: z.object({
    wochentage: z.array(z.number().int().min(1).max(7)).min(1),
    uhrzeit: z.string().regex(/^\d{1,2}:\d{2}$/),
    dauerMinuten: z.number().int().min(5).max(480),
    intervallWochen: z.number().int().refine((v) => [1, 2, 4].includes(v)),
  }),
  zeitraum: z.object({
    beginn: z.string().min(10),
    ende: z.string().min(10),
  }),
  ausnahmen: z.array(z.string()).default([]),
  feiertageSkippen: z.boolean().default(true),
  modus: z.enum(["SMART", "FIXED_MA"]),
  fixedMitarbeiterId: z.string().nullable().optional(),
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

  const data = parsed.data;

  if (data.modus === "FIXED_MA" && !data.fixedMitarbeiterId) {
    return NextResponse.json(
      { error: "fixedMitarbeiterId fehlt bei modus FIXED_MA" },
      { status: 400 },
    );
  }

  // Termine generieren (server-seitig, identische Logik wie createTerminBatch)
  // Wir nutzen `generateTermine` aus dem bestehenden Modul, das die Pattern-Liste
  // expandiert + Feiertage + Konflikt-Marker liefert. Wir mappen daraus die
  // anlegbaren Termine (skipped/conflicts werden aussortiert).
  const { generateTermine } = await import("@/lib/termine/generate-termine");

  const beginn = new Date(`${data.zeitraum.beginn}T00:00:00`);
  const ende = new Date(`${data.zeitraum.ende}T23:59:59`);
  if (Number.isNaN(beginn.getTime()) || Number.isNaN(ende.getTime()) || beginn >= ende) {
    return NextResponse.json({ error: "datum-ungueltig" }, { status: 400 });
  }

  // Bestehende Termine im Zeitraum für Konflikt-Filter (analog zu createTerminBatch)
  const { getTenantDb } = await import("@/lib/tenant");
  const db = await getTenantDb(ctx.tenantSlug);
  const bestehende = await db.termin.findMany({
    where: {
      patientId: data.patientId,
      start: { gte: beginn, lt: ende },
      status: { notIn: ["STORNIERT", "AUSFALL"] },
    },
    select: { id: true, start: true, ende: true, status: true },
  });

  const generated = generateTermine({
    pattern: data.pattern,
    zeitraum: { beginn, ende },
    ausnahmen: new Set(data.ausnahmen),
    feiertageSkippen: data.feiertageSkippen,
    tenantSlug: ctx.tenantSlug,
    bestehendeTermine: bestehende,
  });

  // Nur „anlegbare" Termine zur Simulation übergeben (nicht skipped, nicht Konflikt
  // mit bestehendem Patient-Termin, und nicht Feiertag wenn Skip aktiv)
  const anlegbar = generated.termine
    .filter((t) => !t.skipped && !t.conflictsWith)
    .map((t) => ({
      isoKey: t.isoKey,
      date: t.date,
      endDate: t.endDate,
      dauerMinuten: data.pattern.dauerMinuten,
    }));

  const result = await simulateBulkAssign({
    tenantSlug: ctx.tenantSlug,
    patientId: data.patientId,
    generierteTermine: anlegbar,
    modus: data.modus,
    fixedMitarbeiterId: data.fixedMitarbeiterId ?? undefined,
  });

  return NextResponse.json({
    termine: result.termine.map((t) => ({
      isoKey: t.isoKey,
      date: t.date.toISOString(),
      endDate: t.endDate.toISOString(),
      dauerMinuten: t.dauerMinuten,
      vorschlag: t.vorschlag,
      alternativen: t.alternativen,
      ablehnungsGrund: t.ablehnungsGrund ?? null,
    })),
    stats: result.stats,
  });
}
