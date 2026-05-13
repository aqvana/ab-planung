"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

/**
 * Mobile-Nav-Sichtbarkeit. Auf großen Bildschirmen (>= lg) bleibt die Sidebar
 * permanent sichtbar und der Context wird nicht benutzt. Auf Tablet/Mobile
 * dient der Provider als zentraler Schalter, den der Hamburger-Button toggelt
 * und der Sidebar-Overlay liest.
 */

type Ctx = {
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
};

const MobileNavCtx = createContext<Ctx | null>(null);

export function MobileNavProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  // ESC-Taste schließt
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Beim Resize auf Desktop automatisch schließen
  useEffect(() => {
    function onResize() {
      if (window.innerWidth >= 1024) setOpen(false);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Body-Scroll sperren wenn offen
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  const toggle = useCallback(() => setOpen((v) => !v), []);

  return (
    <MobileNavCtx.Provider value={{ open, setOpen, toggle }}>
      {children}
    </MobileNavCtx.Provider>
  );
}

export function useMobileNav(): Ctx {
  const ctx = useContext(MobileNavCtx);
  if (!ctx) {
    // Fallback: ohne Provider passiert nichts (No-op)
    return {
      open: false,
      setOpen: () => {},
      toggle: () => {},
    };
  }
  return ctx;
}
