"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "../../icons";

const COOKIE_NAME = "abp-theme";

function setCookie(value: "light" | "dark") {
  if (typeof document === "undefined") return;
  document.cookie = `${COOKIE_NAME}=${value}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

function readCookie(): "light" | "dark" | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=(light|dark)`));
  return (match?.[1] as "light" | "dark") ?? null;
}

export function ThemeToggle({ initialTheme = "light" }: { initialTheme?: "light" | "dark" }) {
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);

  useEffect(() => {
    const cookie = readCookie();
    if (cookie && cookie !== theme) setTheme(cookie);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    setCookie(next);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = next;
    }
  }

  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggle}
      aria-label={theme === "light" ? "Dunkler Modus" : "Heller Modus"}
      title={theme === "light" ? "Dunkler Modus" : "Heller Modus"}
    >
      {theme === "light" ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
