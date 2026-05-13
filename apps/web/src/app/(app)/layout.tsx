import type { ReactNode } from "react";
import { requireSession } from "@/lib/auth/guards";
import { getRegistryClient } from "@abp/prisma-registry";
import { AppSidebar } from "@/components/AppShell/AppSidebar";
import { CommandPalette } from "@/components/CommandPalette/CommandPalette";
import { OnboardingProvider } from "@/components/Onboarding";
import type { TourRole } from "@/components/Onboarding";
import { BackgroundAnalyser } from "@/components/BackgroundAnalyser/BackgroundAnalyser";
import { MobileNavProvider } from "@abp/ui";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  const db = getRegistryClient();
  const memberships = await db.membership.findMany({
    where: { globalUserId: session.globalUserId },
    include: { tenant: { select: { slug: true, name: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const tenants = memberships
    .filter((m) => m.tenant.status === "AKTIV")
    .map((m) => ({ slug: m.tenant.slug, name: m.tenant.name, role: m.role }));

  const activeTenant = tenants.find((t) => t.slug === session.tenantSlug) ?? tenants[0];
  const activeRole =
    memberships.find((m) => m.tenant.slug === activeTenant?.slug)?.role ?? "PLANER";

  const tourRole: TourRole = session.isPlatformAdmin
    ? "PLATFORM_ADMIN"
    : (activeRole as TourRole);

  // Hintergrund-Bewertung läuft nur für Owner und Planer — Pfleger braucht
  // keine Bewertungs-Daten und soll auch keine Last erzeugen.
  const runBackgroundAnalyse =
    activeRole === "OWNER" || activeRole === "PLANER";

  return (
    <OnboardingProvider role={tourRole} globalUserId={session.globalUserId}>
      <MobileNavProvider>
        <div className="flex h-screen" style={{ background: "var(--bg)" }}>
          <AppSidebar
            activeTenant={activeTenant}
            tenants={tenants}
            user={{
              email: session.email,
              isPlatformAdmin: session.isPlatformAdmin,
              role: activeRole,
            }}
          />
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {children}
          </div>
          <CommandPalette />
          {runBackgroundAnalyse && <BackgroundAnalyser />}
        </div>
      </MobileNavProvider>
    </OnboardingProvider>
  );
}
