"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type NotifItem = {
  id: string;
  type: string;
  titel: string;
  text: string;
  href: string | null;
  tenantSlug: string | null;
  readAt: string | null;
  createdAt: string;
};

type InboxData = {
  unreadCount: number;
  items: NotifItem[];
};

/**
 * Bell-Icon in der TopBar mit ungelesen-Counter + Dropdown.
 * Polled alle 60 Sek den ungelesen-Counter; lädt volle Liste beim Öffnen.
 */
export function InboxBell() {
  const [data, setData] = useState<InboxData | null>(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as InboxData;
      setData(json);
    } catch {
      // silent
    }
  }, []);

  // Initial-Load + Polling alle 60 Sek
  useEffect(() => {
    void load();
    const handle = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(handle);
  }, [load]);

  // Klick außerhalb schließt Dropdown
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  async function markAllRead() {
    await fetch("/api/notifications", { method: "POST" });
    void load();
  }

  async function clickItem(n: NotifItem) {
    if (!n.readAt) {
      void fetch(`/api/notifications/${n.id}/read`, { method: "POST" });
    }
    setOpen(false);
    if (n.href) router.push(n.href);
  }

  const unread = data?.unreadCount ?? 0;

  return (
    <div ref={wrapperRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Benachrichtigungen${unread > 0 ? ` (${unread} ungelesen)` : ""}`}
        title="Benachrichtigungen"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span
            className="font-mono"
            style={{
              position: "absolute",
              top: 2,
              right: 2,
              minWidth: 16,
              height: 16,
              padding: "0 4px",
              borderRadius: 8,
              background: "var(--danger)",
              color: "white",
              fontSize: 9,
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              lineHeight: 1,
            }}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            right: 0,
            marginTop: 6,
            width: 360,
            maxHeight: 480,
            background: "var(--surface)",
            border: "1px solid var(--border-strong)",
            borderRadius: "var(--radius)",
            boxShadow: "var(--shadow-lg)",
            zIndex: 100,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <header
            style={{
              padding: "10px 14px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              className="font-display"
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: "var(--fg)",
              }}
            >
              Benachrichtigungen
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="btn-ghost btn-sm"
                style={{ fontSize: 11, height: 24, padding: "0 8px" }}
              >
                Alle gelesen
              </button>
            )}
          </header>
          <div style={{ flex: 1, overflowY: "auto" }}>
            {!data ? (
              <div
                style={{
                  padding: 20,
                  textAlign: "center",
                  color: "var(--fg-subtle)",
                  fontSize: 13,
                }}
              >
                Lade …
              </div>
            ) : data.items.length === 0 ? (
              <div
                style={{
                  padding: 28,
                  textAlign: "center",
                  color: "var(--fg-subtle)",
                  fontSize: 13,
                }}
              >
                Keine Benachrichtigungen.
              </div>
            ) : (
              data.items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void clickItem(n)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 14px",
                    background: n.readAt ? "transparent" : "var(--accent-soft)",
                    border: "none",
                    borderBottom: "1px solid var(--border)",
                    cursor: n.href ? "pointer" : "default",
                    fontFamily: "inherit",
                    color: "var(--fg)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: n.readAt ? 400 : 600,
                    }}
                  >
                    {n.titel}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--fg-muted)",
                      lineHeight: 1.4,
                    }}
                  >
                    {n.text}
                  </span>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: 10,
                      color: "var(--fg-subtle)",
                      marginTop: 2,
                    }}
                  >
                    {formatRelative(n.createdAt)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `vor ${h} Std`;
  const d = Math.floor(h / 24);
  if (d < 7) return `vor ${d} Tag${d === 1 ? "" : "en"}`;
  return new Date(iso).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}
