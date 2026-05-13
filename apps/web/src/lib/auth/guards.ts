import { redirect } from "next/navigation";
import { getSession, type SessionData } from "../session";
import { getRegistryClient } from "@abp/prisma-registry";
import type { TenantRole } from "@abp/prisma-registry";

export async function requireSession(redirectTo = "/login"): Promise<SessionData> {
  const s = await getSession();
  if (!s) redirect(redirectTo);
  // Pending-2FA-Sessions duerfen nicht in die App — sie muessen erst die
  // Challenge bestehen. Login-Page + /login/2fa duerfen sie aber sehen,
  // damit wir die Challenge anzeigen koennen.
  if (s.pending2fa) redirect("/login/2fa");
  return s;
}

export async function requirePlatformAdmin(): Promise<SessionData> {
  const s = await requireSession();
  if (!s.isPlatformAdmin) redirect("/dashboard");
  return s;
}

export type ActiveContext = {
  session: SessionData;
  tenantSlug: string;
  tenantId: string;
  role: TenantRole;
};

/**
 * Erwartet aktive Tenant-Membership. Falls Platform-Admin ohne Membership
 * für diesen Tenant → 404-equivalent (kein Zugriff auf Tenant-Daten ohne Membership;
 * Admin nutzt /admin/* für Cross-Tenant-Sicht).
 */
export async function requireTenantContext(
  roles?: TenantRole[],
): Promise<ActiveContext> {
  const session = await requireSession();
  if (!session.tenantSlug) {
    if (session.isPlatformAdmin) redirect("/admin/global");
    redirect("/login?msg=no-tenant");
  }

  const db = getRegistryClient();
  const tenant = await db.tenant.findUnique({ where: { slug: session.tenantSlug } });
  if (!tenant || tenant.status !== "AKTIV") {
    if (session.isPlatformAdmin) redirect("/admin/global");
    redirect("/login?msg=no-tenant");
  }

  const m = await db.membership.findFirst({
    where: { globalUserId: session.globalUserId, tenantId: tenant.id },
  });
  if (!m) {
    if (session.isPlatformAdmin) redirect("/admin/global");
    redirect("/login?msg=no-tenant");
  }
  if (roles && !roles.includes(m.role)) {
    if (m.role === "PFLEGER") redirect("/me/heute");
    redirect("/dashboard");
  }

  return { session, tenantSlug: tenant.slug, tenantId: tenant.id, role: m.role };
}

/** Pfleger dürfen NICHT auf Planer/Owner-Routes. Bei Falschnav → /me/heute. */
export async function requirePlanerOrOwner(): Promise<ActiveContext> {
  return requireTenantContext(["OWNER", "PLANER"]);
}
