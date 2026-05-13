"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";

const ALL_STATUS = [
  { value: "OFFEN", label: "Offen", color: "var(--fg)" },
  { value: "ENTWURF", label: "Entwurf", color: "#8b5cf6" },
  { value: "EINGEPLANT", label: "Eingeplant", color: "var(--success-soft-fg)" },
  { value: "WIEDERVORLAGE", label: "Wiedervorlage", color: "var(--warn-soft-fg)" },
  { value: "DURCHGEFUEHRT", label: "Durchgeführt", color: "var(--success-soft-fg)" },
  { value: "AUSFALL", label: "Ausfall", color: "var(--danger-soft-fg)" },
  { value: "STORNIERT", label: "Storniert", color: "var(--fg-subtle)" },
];

export function StatusPillsFilter({
  paramName = "status",
}: {
  paramName?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = (searchParams.get(paramName) ?? "").split(",").filter(Boolean);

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
          background:
            current.length === 0 ? "var(--accent-soft)" : "transparent",
          color:
            current.length === 0 ? "var(--accent-soft-fg)" : "var(--fg-muted)",
        }}
      >
        Alle
      </button>
      {ALL_STATUS.map((s) => {
        const active = current.includes(s.value);
        return (
          <button
            key={s.value}
            type="button"
            onClick={() => toggle(s.value)}
            className="pill"
            style={{
              cursor: "pointer",
              border: `1px solid ${active ? "var(--accent)" : "var(--border-strong)"}`,
              background: active ? statusBg(s.value) : "transparent",
              color: active ? statusFg(s.value) : "var(--fg-muted)",
            }}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

function statusBg(s: string): string {
  if (s === "EINGEPLANT" || s === "DURCHGEFUEHRT") return "var(--success-soft)";
  if (s === "ENTWURF")
    return "color-mix(in srgb, #8b5cf6 14%, var(--surface))";
  if (s === "AUSFALL") return "var(--danger-soft)";
  if (s === "STORNIERT") return "var(--surface-2)";
  if (s === "WIEDERVORLAGE") return "var(--warn-soft)";
  return "var(--surface-2)";
}
function statusFg(s: string): string {
  if (s === "EINGEPLANT" || s === "DURCHGEFUEHRT") return "var(--success-soft-fg)";
  if (s === "ENTWURF") return "#8b5cf6";
  if (s === "AUSFALL") return "var(--danger-soft-fg)";
  if (s === "STORNIERT") return "var(--fg-muted)";
  if (s === "WIEDERVORLAGE") return "var(--warn-soft-fg)";
  return "var(--fg)";
}
