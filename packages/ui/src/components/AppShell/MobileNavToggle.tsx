"use client";

import { useMobileNav } from "./MobileNavContext";

/**
 * Hamburger-Schalter für die mobile Seitenleiste.
 * Nur sichtbar auf Bildschirmen < lg (1024 px).
 */
export function MobileNavToggle() {
  const { open, toggle } = useMobileNav();
  return (
    <button
      type="button"
      onClick={toggle}
      className="icon-btn lg:hidden"
      aria-label={open ? "Navigation schließen" : "Navigation öffnen"}
      aria-expanded={open}
      style={{
        minHeight: 40,
        minWidth: 40,
      }}
    >
      {open ? (
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      ) : (
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      )}
    </button>
  );
}
