"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { NavItem } from "./types";
import { useMobileNav } from "./MobileNavContext";

export function Sidebar({
  items,
  brand,
  footer,
}: {
  items: NavItem[];
  brand: ReactNode;
  footer?: ReactNode;
}) {
  const pathname = usePathname();
  const { open, setOpen } = useMobileNav();

  return (
    <>
      {/* Backdrop nur auf Mobile + wenn offen */}
      {open && (
        <div
          aria-hidden
          onClick={() => setOpen(false)}
          className="lg:hidden"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(8, 21, 26, 0.55)",
            zIndex: 60,
            backdropFilter: "blur(2px)",
          }}
        />
      )}

      <aside
        data-tour="sidebar"
        className={`
          flex flex-col h-screen border-r
          lg:static lg:translate-x-0 lg:shrink-0
          fixed inset-y-0 left-0 z-[70]
          transition-transform duration-200 ease-out
          ${open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
          width: 240,
        }}
      >
        {brand}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
          {items.map((it, idx) => {
            const isActive =
              pathname === it.href || pathname?.startsWith(`${it.href}/`);
            return (
              <div key={it.href}>
                {it.dividerAbove && idx > 0 && (
                  <div
                    className="my-2 border-t mx-1"
                    style={{ borderColor: "var(--border)" }}
                  />
                )}
                <Link
                  href={it.href}
                  data-tour={it.tourKey}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                  style={
                    isActive
                      ? {
                          background: "var(--accent-soft)",
                          color: "var(--accent-soft-fg)",
                          textDecoration: "none",
                          minHeight: 40,
                        }
                      : {
                          color: "var(--fg-muted)",
                          textDecoration: "none",
                          minHeight: 40,
                        }
                  }
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      color: isActive ? "var(--accent)" : "var(--fg-subtle)",
                    }}
                  >
                    {it.icon}
                  </span>
                  <span>{it.label}</span>
                </Link>
              </div>
            );
          })}
        </nav>
        {footer && (
          <div
            className="border-t p-2 shrink-0"
            style={{ borderColor: "var(--border)" }}
          >
            {footer}
          </div>
        )}
      </aside>
    </>
  );
}
