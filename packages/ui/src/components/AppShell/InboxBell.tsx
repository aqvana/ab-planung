"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { BellIcon } from "../../icons";

export type NotificationItem = {
  id: string;
  titel: string;
  text: string;
  href?: string;
  createdAt: string; // ISO
  read: boolean;
};

export function InboxBell({
  notifications,
  onMarkRead,
  onMarkAllRead,
}: {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="icon-btn relative"
        onClick={() => setOpen((v) => !v)}
        aria-label="Benachrichtigungen"
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 text-[10px] font-bold leading-none w-4 h-4 rounded-full flex items-center justify-center"
            style={{ background: "var(--danger)", color: "white" }}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-80 max-h-[480px] overflow-hidden rounded-md border flex flex-col"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow)",
            zIndex: 50,
          }}
        >
          <div
            className="px-3 py-2 flex items-center justify-between border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <span className="text-sm font-medium" style={{ color: "var(--fg)" }}>
              Benachrichtigungen
            </span>
            {unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-xs"
                style={{ color: "var(--accent)" }}
              >
                Alle gelesen
              </button>
            )}
          </div>
          <div className="overflow-y-auto flex-1">
            {notifications.length === 0 && (
              <div className="px-4 py-8 text-center text-sm" style={{ color: "var(--fg-subtle)" }}>
                Keine Benachrichtigungen
              </div>
            )}
            {notifications.map((n) => {
              const Wrapper = ({ children }: { children: React.ReactNode }) =>
                n.href ? (
                  <Link
                    href={n.href}
                    onClick={() => {
                      setOpen(false);
                      if (!n.read) onMarkRead(n.id);
                    }}
                  >
                    {children}
                  </Link>
                ) : (
                  <div
                    onClick={() => {
                      if (!n.read) onMarkRead(n.id);
                    }}
                  >
                    {children}
                  </div>
                );
              return (
                <Wrapper key={n.id}>
                  <div
                    className="px-3 py-2.5 border-b cursor-pointer transition-colors"
                    style={{
                      borderColor: "var(--border)",
                      background: n.read ? "transparent" : "var(--accent-soft)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-sm" style={{ color: "var(--fg)" }}>
                        {n.titel}
                      </div>
                      {!n.read && (
                        <div
                          className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                          style={{ background: "var(--accent)" }}
                        />
                      )}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
                      {n.text}
                    </div>
                  </div>
                </Wrapper>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
