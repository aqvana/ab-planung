import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ctx = await requireTenantContext();
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 1) return NextResponse.json({ results: [] });

  const db = await getTenantDb(ctx.tenantSlug);
  const limit = 5;

  // Pfleger sehen nur ihre eigenen Termine
  if (ctx.role === "PFLEGER") {
    const ma =
      (await db.mitarbeiter.findFirst({ where: { globalUserId: ctx.session.globalUserId } })) ??
      (await db.mitarbeiter.findFirst({ where: { email: ctx.session.email } }));
    if (!ma) return NextResponse.json({ results: [] });
    const termine = await db.termin.findMany({
      where: {
        mitarbeiterId: ma.id,
        patient: {
          OR: [
            { vorname: { contains: q, mode: "insensitive" } },
            { nachname: { contains: q, mode: "insensitive" } },
          ],
        },
      },
      include: { patient: { select: { vorname: true, nachname: true, ort: true } } },
      orderBy: { start: "asc" },
      take: limit,
    });
    return NextResponse.json({
      results: termine.map((t) => ({
        type: "termin",
        id: t.id,
        title: `${t.patient.vorname} ${t.patient.nachname}`,
        sub: `${t.start.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${t.patient.ort}`,
        href: `/me/heute`,
      })),
    });
  }

  const [patienten, mitarbeiter, termine] = await Promise.all([
    db.patient.findMany({
      where: {
        status: { not: "GESTORBEN" },
        OR: [
          { vorname: { contains: q, mode: "insensitive" } },
          { nachname: { contains: q, mode: "insensitive" } },
          { kundennummer: { contains: q, mode: "insensitive" } },
          { ort: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        vorname: true,
        nachname: true,
        ort: true,
        kundennummer: true,
        status: true,
      },
      take: limit,
    }),
    db.mitarbeiter.findMany({
      where: {
        OR: [
          { vorname: { contains: q, mode: "insensitive" } },
          { nachname: { contains: q, mode: "insensitive" } },
          { personalnummer: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        vorname: true,
        nachname: true,
        personalnummer: true,
        status: true,
      },
      take: limit,
    }),
    db.termin.findMany({
      where: {
        OR: [
          { patient: { vorname: { contains: q, mode: "insensitive" } } },
          { patient: { nachname: { contains: q, mode: "insensitive" } } },
          { mitarbeiter: { nachname: { contains: q, mode: "insensitive" } } },
          { mitarbeiter: { vorname: { contains: q, mode: "insensitive" } } },
        ],
      },
      include: {
        patient: { select: { vorname: true, nachname: true } },
        mitarbeiter: { select: { vorname: true, nachname: true } },
      },
      orderBy: { start: "desc" },
      take: limit,
    }),
  ]);

  const results = [
    ...patienten.map((p) => ({
      type: "patient" as const,
      id: p.id,
      title: `${p.vorname} ${p.nachname}`,
      sub: `Patient · ${p.ort}${p.kundennummer ? ` · ${p.kundennummer}` : ""}`,
      href: `/patienten/${p.id}`,
    })),
    ...mitarbeiter.map((m) => ({
      type: "mitarbeiter" as const,
      id: m.id,
      title: `${m.vorname} ${m.nachname}`,
      sub: `Mitarbeiter · ${m.personalnummer}`,
      href: `/mitarbeiter/${m.id}`,
    })),
    ...termine.map((t) => ({
      type: "termin" as const,
      id: t.id,
      title: `${t.patient.vorname} ${t.patient.nachname}`,
      sub: `Termin · ${t.start.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}${t.mitarbeiter ? ` · ${t.mitarbeiter.vorname} ${t.mitarbeiter.nachname}` : ""}`,
      href: `/termine/${t.id}`,
    })),
  ];

  return NextResponse.json({ results });
}
