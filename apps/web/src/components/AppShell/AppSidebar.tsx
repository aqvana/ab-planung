import {
  Sidebar,
  Brand,
  type NavItem,
  HomeIcon,
  UsersIcon,
  HeartIcon,
  CalendarIcon,
  MapIcon,
  SettingsIcon,
  ShieldIcon,
} from "@abp/ui";
import { ClientUserMenu } from "./ClientUserMenu";

export function AppSidebar({
  activeTenant,
  tenants,
  user,
}: {
  activeTenant: { slug: string; name: string } | undefined;
  tenants: { slug: string; name: string; role: string }[];
  user: { email: string; isPlatformAdmin: boolean; role: string };
}) {
  const isOwner = user.role === "OWNER";
  const isPfleger = user.role === "PFLEGER";

  const items: NavItem[] = isPfleger
    ? [
        { href: "/me/heute", label: "Heute", icon: <HomeIcon />, tourKey: "heute" },
        { href: "/me/woche", label: "Diese Woche", icon: <CalendarIcon />, tourKey: "woche" },
      ]
    : [
        { href: "/dashboard", label: "Dashboard", icon: <HomeIcon /> },
        { href: "/termine", label: "Termine", icon: <CalendarIcon /> },
        { href: "/patienten", label: "Patienten", icon: <HeartIcon /> },
        { href: "/mitarbeiter", label: "Mitarbeiter", icon: <UsersIcon /> },
        { href: "/karte", label: "Routen", icon: <MapIcon /> },
      ];

  if (isOwner) {
    items.push(
      {
        href: "/team",
        label: "Team",
        icon: <UsersIcon />,
        dividerAbove: true,
        ownerOnly: true,
        tourKey: "team-link",
      },
      {
        href: "/settings/qualifikationen",
        label: "Einstellungen",
        icon: <SettingsIcon />,
        ownerOnly: true,
        tourKey: "settings-link",
      },
      {
        href: "/audit",
        label: "Audit-Log",
        icon: <ShieldIcon />,
        ownerOnly: true,
        tourKey: "audit-link",
      },
    );
  } else if (!isPfleger) {
    // Planer bekommt Settings-Eintrag, der zu Archiv führt (einziger
    // Setting den Planer aktuell pflegen können)
    items.push({
      href: "/settings/archiv",
      label: "Archiv",
      icon: <SettingsIcon />,
      dividerAbove: true,
    });
  }

  if (user.isPlatformAdmin) {
    items.push({
      href: "/admin/tenants",
      label: "Plattform-Admin",
      icon: <ShieldIcon />,
      dividerAbove: true,
      adminOnly: true,
    });
  }

  return (
    <Sidebar
      items={items}
      brand={<Brand tenantBadge={activeTenant?.name ?? "—"} version="v0.1" />}
      footer={
        <ClientUserMenu
          user={{ email: user.email, displayName: user.email, role: user.role }}
          tenants={tenants.map((t) => ({
            slug: t.slug,
            name: t.name,
            current: t.slug === activeTenant?.slug,
          }))}
        />
      }
    />
  );
}
