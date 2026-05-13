import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getRegistryClient } from "@abp/prisma-registry";
import { getSession, tenantCookieName, updateSession } from "@/lib/session";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const Schema = z.object({ slug: z.string().min(1), redirect: z.string().optional() });

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), { status: 303 });

  const form = await req.formData();
  const parsed = Schema.safeParse({
    slug: form.get("slug"),
    redirect: form.get("redirect") ?? undefined,
  });
  if (!parsed.success) return NextResponse.redirect(new URL("/dashboard", req.url), { status: 303 });

  const db = getRegistryClient();
  const tenant = await db.tenant.findUnique({ where: { slug: parsed.data.slug } });
  if (!tenant || tenant.status !== "AKTIV") {
    return NextResponse.redirect(new URL("/dashboard", req.url), { status: 303 });
  }

  const m = await db.membership.findFirst({
    where: { globalUserId: session.globalUserId, tenantId: tenant.id },
  });
  if (!m && !session.isPlatformAdmin) {
    return NextResponse.redirect(new URL("/dashboard", req.url), { status: 303 });
  }

  await updateSession({ tenantSlug: tenant.slug });
  const target = parsed.data.redirect ?? "/dashboard";
  const res = NextResponse.redirect(new URL(target, req.url), { status: 303 });
  res.cookies.set(tenantCookieName(), tenant.slug, {
    httpOnly: false, // lesbar im Client für UI-Highlights
    sameSite: "lax",
    secure: env().COOKIE_SECURE === "true",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
