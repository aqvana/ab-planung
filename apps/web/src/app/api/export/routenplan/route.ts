/**
 * GET /api/export/routenplan?mitarbeiter=<id>&von=<YYYY-MM-DD>&bis=<YYYY-MM-DD>
 *
 * Liefert einen Routenplan als Excel-Datei für den angegebenen Mitarbeiter
 * im Zeitraum. Nur EINGEPLANT + DURCHGEFUEHRT-Termine (keine Entwürfe, keine
 * Klärungs-Daten — Pfleger soll mit dem Sheet zum Patienten gehen können).
 *
 * Auth: OWNER oder PLANER.
 */

import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { getRegistryClient } from "@abp/prisma-registry";
import { buildRoutenplan } from "@/lib/export/excel";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = req.nextUrl.searchParams;
  const maId = sp.get("mitarbeiter");
  const von = sp.get("von");
  const bis = sp.get("bis");
  if (!maId || !von || !bis) {
    return NextResponse.json(
      { error: "missing-params: mitarbeiter, von, bis" },
      { status: 400 },
    );
  }
  const vonD = new Date(`${von}T00:00:00`);
  const bisD = new Date(`${bis}T23:59:59`);
  if (Number.isNaN(vonD.getTime()) || Number.isNaN(bisD.getTime())) {
    return NextResponse.json({ error: "invalid-date" }, { status: 400 });
  }
  if (vonD > bisD) {
    return NextResponse.json(
      { error: "von must be before bis" },
      { status: 400 },
    );
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const ma = await db.mitarbeiter.findUnique({ where: { id: maId } });
  if (!ma) {
    return NextResponse.json({ error: "mitarbeiter not found" }, { status: 404 });
  }

  const termine = await db.termin.findMany({
    where: {
      OR: [
        { mitarbeiterId: maId },
        { coMitarbeiter: { some: { mitarbeiterId: maId } } },
      ],
      start: { gte: vonD, lte: bisD },
      status: { in: ["EINGEPLANT", "DURCHGEFUEHRT"] },
      archived: false,
    },
    include: {
      patient: {
        select: {
          vorname: true,
          nachname: true,
          strasse: true,
          plz: true,
          ort: true,
        },
      },
    },
    orderBy: { start: "asc" },
  });

  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { name: true },
  });

  const buf = await buildRoutenplan({
    mitarbeiterName: `${ma.vorname} ${ma.nachname}`,
    standortName: tenant?.name ?? ctx.tenantSlug,
    von: vonD,
    bis: bisD,
    rows: termine.map((t) => ({
      start: t.start,
      ende: t.ende,
      patientName: `${t.patient.vorname} ${t.patient.nachname}`,
      adresse: `${t.patient.strasse}, ${t.patient.plz} ${t.patient.ort}`,
      dauerMinuten: t.dauerMinuten,
      wegzeitMinuten: t.wegzeitStart,
    })),
  });

  const filename = `routenplan_${slug(ma.nachname)}_${von}_${bis}.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
