import type { ReactNode } from "react";
import Link from "next/link";
import { requireTenantContext } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

const OWNER_NAV = [
  { href: "/settings/qualifikationen", label: "Qualifikationen" },
  { href: "/settings/anstellungsarten", label: "Anstellungsarten" },
  { href: "/settings/scoring", label: "Score-Konfiguration" },
  // Team wurde in einen eigenen Top-Level-Tab /team verschoben
];

// Archiv ist für Planer + Owner sichtbar
const SHARED_NAV = [{ href: "/settings/archiv", label: "Archiv" }];

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const ctx = await requireTenantContext(["OWNER", "PLANER"]);
  const nav = ctx.role === "OWNER" ? [...OWNER_NAV, ...SHARED_NAV] : SHARED_NAV;
  return (
    <div className="flex-1 flex overflow-hidden">
      <aside
        className="w-56 border-r overflow-y-auto p-3 shrink-0"
        style={{
          borderColor: "var(--border)",
          background: "var(--surface)",
        }}
      >
        <div
          className="text-xs uppercase tracking-wide font-medium px-2 py-1 mb-1"
          style={{ color: "var(--fg-subtle)" }}
        >
          Einstellungen
        </div>
        <nav className="space-y-0.5">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="block px-3 py-2 rounded-md text-sm transition-colors"
              style={{ color: "var(--fg-muted)", textDecoration: "none" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
