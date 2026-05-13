import Link from "next/link";
import { BrandLogo } from "../../BrandLogoClient";

export function Brand({
  version,
  tenantBadge,
  href = "/dashboard",
}: {
  /** Versions-Label wird derzeit nicht angezeigt (Sidebar-Platz). */
  version?: string;
  tenantBadge?: string;
  href?: string;
}) {
  // version absichtlich ungenutzt — Brand bleibt clean
  void version;
  return (
    <Link
      href={href}
      className="flex items-center gap-3 h-16 px-4 border-b shrink-0"
      style={{ borderColor: "var(--border)", textDecoration: "none" }}
    >
      <BrandLogo size={36} style={{ flexShrink: 0 }} />
      <div className="flex flex-col leading-tight min-w-0 flex-1">
        <span
          style={{
            color: "var(--fg)",
            fontFamily: "var(--font-display, 'Manrope'), sans-serif",
            fontWeight: 700,
            fontSize: 14.5,
            letterSpacing: "-0.015em",
            whiteSpace: "nowrap",
          }}
        >
          Einsatzplanung
        </span>
        {tenantBadge && (
          <span
            className="uppercase truncate"
            style={{
              color: "var(--accent)",
              fontSize: 11,
              letterSpacing: "0.14em",
              fontWeight: 700,
              marginTop: 3,
            }}
          >
            {tenantBadge}
          </span>
        )}
      </div>
    </Link>
  );
}

/** Kompatibilitäts-Export */
export const BrandWithLogo = Brand;
