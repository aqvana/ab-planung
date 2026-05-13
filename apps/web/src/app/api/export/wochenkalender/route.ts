/**
 * GET /api/export/wochenkalender?von=<YYYY-MM-DD>&bis=<YYYY-MM-DD>
 *
 * Pivot-Excel: Zeilen = Mitarbeiter, Spalten = Tage. Zellen enthalten
 * pro Termin "HH:MM Patient-Nachname". Nur EINGEPLANT + DURCHGEFUEHRT.
 *
 * Auth: OWNER oder PLANER.
 */

import { NextResponse, type NextRequest } from "next/server";
import { requireTenantContext } from "@/lib/auth/guards";
import { getTenantDb } from "@/lib/tenant";
import { getRegistryClient } from "@abp/prisma-registry";
import { buildWochenkalender } from "@/lib/export/excel";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const sp = req.nextUrl.searchParams;
  const von = sp.get("von");
  const bis = sp.get("bis");
  if (!von || !bis) {
    return NextResponse.json(
      { error: "missing-params: von, bis" },
      { status: 400 },
    );
  }
  const vonD = new Date(`${von}T00:00:00`);
  const bisD = new Date(`${bis}T23:59:59`);
  if (Number.isNaN(vonD.getTime()) || Number.isNaN(bisD.getTime())) {
    return NextResponse.json({ error: "invalid-date" }, { status: 400 });
  }
  if (bisD.getTime() - vonD.getTime() > 32 * 24 * 60 * 60 * 1000) {
    return NextResponse.json(
      { error: "range too large (max 32 Tage)" },
      { status: 400 },
    );
  }

  const db = await getTenantDb(ctx.tenantSlug);
  const termine = await db.termin.findMany({
    where: {
      start: { gte: vonD, lte: bisD },
      status: { in: ["EINGEPLANT", "DURCHGEFUEHRT"] },
      mitarbeiterId: { not: null },
      archived: false,
    },
    include: {
      mitarbeiter: { select: { vorname: true, nachname: true } },
      patient: { select: { vorname: true, nachname: true } },
    },
    orderBy: [{ mitarbeiterId: "asc" }, { start: "asc" }],
  });

  const registry = getRegistryClient();
  const tenant = await registry.tenant.findUnique({
    where: { id: ctx.tenantId },
    select: { name: true },
  });

  const buf = await buildWochenkalender({
    standortName: tenant?.name ?? ctx.tenantSlug,
    von: vonD,
    bis: bisD,
    termine: termine
      .filter((t) => t.mitarbeiter)
      .map((t) => ({
        mitarbeiterName: `${t.mitarbeiter!.nachname}, ${t.mitarbeiter!.vorname}`,
        start: t.start,
        patientName: t.patient.nachname,
      })),
  });

  const filename = `wochenkalender_${von}_${bis}.xlsx`;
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
