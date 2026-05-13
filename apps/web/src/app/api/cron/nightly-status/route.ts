/**
 * Nightly-Status-Cron.
 *
 * Setzt vergangene Termine mit Status EINGEPLANT (und kein Ausfall gemeldet)
 * automatisch auf DURCHGEFUEHRT. Pfleger muss aktiv „Ausfall" melden, wenn
 * der Termin nicht stattgefunden hat — andernfalls gilt er als durchgeführt.
 *
 * Auth: erwartet CRON_SECRET im Authorization-Header oder als `?key=...`-Query.
 *
 * Empfohlener Cron: täglich 02:00 lokale Zeit, z.B. via Dokploy-Schedules
 * oder externem Pinger (UptimeRobot, Cronitor) auf
 * `https://<host>/api/cron/nightly-status?key=$CRON_SECRET`.
 */
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = env().CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET not configured" },
      { status: 503 },
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const queryKey = req.nextUrl.searchParams.get("key") ?? "";
  const provided = bearer || queryKey;

  if (provided !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const registry = getRegistryClient();
  const tenants = await registry.tenant.findMany({
    where: { status: "AKTIV" },
    select: { id: true, slug: true },
  });

  const perTenant: Array<{ slug: string; updated: number; error?: string }> = [];
  let totalUpdated = 0;

  for (const t of tenants) {
    try {
      const db = await getTenantDb(t.slug);
      // ENDE liegt in der Vergangenheit, Status ist EINGEPLANT, nicht archiviert
      const result = await db.termin.updateMany({
        where: {
          status: "EINGEPLANT",
          ende: { lt: now },
          archived: false,
        },
        data: {
          status: "DURCHGEFUEHRT",
        },
      });
      perTenant.push({ slug: t.slug, updated: result.count });
      totalUpdated += result.count;
    } catch (e) {
      perTenant.push({
        slug: t.slug,
        updated: 0,
        error: e instanceof Error ? e.message : "unknown",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    ts: now.toISOString(),
    totalUpdated,
    perTenant,
  });
}
