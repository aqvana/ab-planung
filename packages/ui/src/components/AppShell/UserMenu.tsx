"use client";

import { useState, useRef, useEffect } from "react";
import { LogoutIcon, MoreIcon } from "../../icons";

export type TenantOption = {
  slug: string;
  name: string;
  current: boolean;
};

export function UserMenu({
  user,
  tenants,
  onTenantSwitch,
  onLogout,
  onProfileClick,
  onSecurityClick,
}: {
  user: { email: string; displayName?: string; role: string };
  tenants?: TenantOption[];
  onTenantSwitch?: (slug: string) => void;
  onLogout: () => void;
  onProfileClick?: () => void;
  onSecurityClick?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [open]);

  const display = user.displayName ?? user.email.split("@")[0] ?? user.email;
  const initials = display
    .split(/[\s.\-_]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const showSwitcher = tenants && tenants.length > 1;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2 p-1.5 rounded-md transition-colors text-left"
        style={{
          background: open ? "var(--surface-2)" : "transparent",
          color: "var(--fg)",
          border: "none",
          cursor: "pointer",
        }}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <div
          className="rounded-full flex items-center justify-center text-xs font-semibold shrink-0 brand-bg"
          style={{ width: 32, height: 32, color: "#fff", flexShrink: 0 }}
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className="truncate font-medium text-sm leading-tight"
            style={{ color: "var(--fg)" }}
          >
            {display}
          </div>
          <div
            className="text-[11px] truncate uppercase tracking-wide"
            style={{ color: "var(--fg-subtle)" }}
          >
            {user.role}
          </div>
        </div>
        <MoreIcon size={16} />
      </button>

      {open && (
        <div
          className="absolute bottom-full left-0 right-0 mb-1 rounded-md border overflow-hidden"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow)",
          }}
        >
          {showSwitcher && (
            <>
              <div
                className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide font-medium"
                style={{ color: "var(--fg-subtle)" }}
              >
                Standort wechseln
              </div>
              {tenants.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onTenantSwitch?.(t.slug);
                  }}
                  className="w-full text-left px-3 py-2 text-sm flex items-center justify-between transition-colors"
                  style={{
                    color: t.current ? "var(--accent-soft-fg)" : "var(--fg)",
                    background: t.current ? "var(--accent-soft)" : "transparent",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  <span>{t.name}</span>
                  {t.current && (
                    <span style={{ color: "var(--accent)" }}>●</span>
                  )}
                </button>
              ))}
              <div className="my-1 border-t" style={{ borderColor: "var(--border)" }} />
            </>
          )}
          <div
            className="px-3 py-2 text-xs truncate"
            style={{ color: "var(--fg-subtle)" }}
            title={user.email}
          >
            {user.email}
          </div>
          <div className="border-t" style={{ borderColor: "var(--border)" }} />
          {onSecurityClick && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSecurityClick();
              }}
              className="w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors"
              style={{
                color: "var(--fg)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--surface-2)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              Sicherheit & 2FA
            </button>
          )}
          {onProfileClick /* reserviert für Profil-Page später */ && null}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors"
            style={{
              color: "var(--danger)",
              background: "transparent",
              border: "none",
              cursor: "pointer",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "var(--surface-2)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
            }}
          >
            <LogoutIcon size={16} />
            Abmelden
          </button>
        </div>
      )}
    </div>
  );
}
