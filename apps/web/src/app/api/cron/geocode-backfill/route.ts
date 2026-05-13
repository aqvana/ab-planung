/**
 * Geocoding-Backfill-Cron.
 *
 * Sucht in jedem aktiven Tenant nach Patienten + Mitarbeitern ohne
 * lat/lng (aber mit vollständiger Adresse) und reiht sie in die
 * Geocoding-Queue ein. Fängt Fälle nach, bei denen das initiale
 * enqueue beim createPatient/MA fehlgeschlagen ist (z.B. Redis-down).
 *
 * Auth: CRON_SECRET im Bearer-Header oder als `?key=`-Query.
 *
 * Empfohlene Frequenz: stündlich.
 */
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getRegistryClient } from "@abp/prisma-registry";
import { getTenantDb } from "@/lib/tenant";
import { enqueueGeocoding } from "@/lib/queue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PRO_TENANT = 50;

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
  if ((bearer || queryKey) !== secret) {
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }

  const registry = getRegistryClient();
  const tenants = await registry.tenant.findMany({
    where: { status: "AKTIV" },
    select: { id: true, slug: true },
  });

  const perTenant: Array<{
    slug: string;
    queued: number;
    error?: string;
  }> = [];
  let totalQueued = 0;

  for (const t of tenants) {
    try {
      const db = await getTenantDb(t.slug);
      const [patienten, mitarbeiter] = await Promise.all([
        db.patient.findMany({
          where: {
            latitude: null,
            strasse: { not: "" },
            plz: { not: "" },
            ort: { not: "" },
            archived: false,
          },
          select: { id: true },
          take: MAX_PRO_TENANT,
        }),
        db.mitarbeiter.findMany({
          where: {
            latitude: null,
            strasse: { not: "" },
            plz: { not: "" },
            ort: { not: "" },
            archived: false,
          },
          select: { id: true },
          take: MAX_PRO_TENANT,
        }),
      ]);

      for (const p of patienten) {
        await enqueueGeocoding({
          tenantSlug: t.slug,
          entity: "patient",
          id: p.id,
        });
      }
      for (const m of mitarbeiter) {
        await enqueueGeocoding({
          tenantSlug: t.slug,
          entity: "mitarbeiter",
          id: m.id,
        });
      }

      const queued = patienten.length + mitarbeiter.length;
      perTenant.push({ slug: t.slug, queued });
      totalQueued += queued;
    } catch (e) {
      perTenant.push({
        slug: t.slug,
        queued: 0,
        error: e instanceof Error ? e.message : "unknown",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    ts: new Date().toISOString(),
    totalQueued,
    perTenant,
  });
}
