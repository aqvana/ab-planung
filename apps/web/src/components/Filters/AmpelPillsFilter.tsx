"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";

const ALL_AMPEL = [
  { value: "ROT", label: "Rot", className: "ampel-rot" },
  { value: "GELB", label: "Gelb", className: "ampel-gelb" },
  { value: "GRUEN", label: "Grün", className: "ampel-gruen" },
  { value: "NICHT_ANALYSIERT", label: "Noch nicht bewertet", className: "ampel-neutral" },
] as const;

/**
 * Ampel-Filter-Pillen analog zum Status-Filter.
 * Liest und schreibt den `ampel`-Query-Parameter (Komma-getrennt).
 */
export function AmpelPillsFilter({
  paramName = "ampel",
}: {
  paramName?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = (searchParams.get(paramName) ?? "")
    .split(",")
    .filter(Boolean);

  function toggle(value: string) {
    const next = new Set(current);
    if (next.has(value)) next.delete(value);
    else next.add(value);

    const params = new URLSearchParams(searchParams.toString());
    if (next.size === 0) {
      params.delete(paramName);
    } else {
      params.set(paramName, [...next].join(","));
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function reset() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(paramName);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button
        type="button"
        onClick={reset}
        className="pill"
        style={{
          cursor: "pointer",
          border: "1px solid var(--border-strong)",
          background: current.length === 0 ? "var(--accent-soft)" : "transparent",
          color:
            current.length === 0 ? "var(--accent-soft-fg)" : "var(--fg-muted)",
        }}
      >
        Alle
      </button>
      {ALL_AMPEL.map((a) => {
        const active = current.includes(a.value);
        return (
          <button
            key={a.value}
            type="button"
            onClick={() => toggle(a.value)}
            className={`pill ${active ? a.className : ""}`}
            style={{
              cursor: "pointer",
              border: active
                ? "1px solid currentColor"
                : "1px solid var(--border-strong)",
              opacity: active ? 1 : 0.7,
            }}
          >
            <span className="pill-dot" />
            {a.label}
          </button>
        );
      })}
    </div>
  );
}
