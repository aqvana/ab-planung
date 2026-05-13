"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Result = {
  type: "patient" | "mitarbeiter" | "termin";
  id: string;
  title: string;
  sub: string;
  href: string;
};

const TYPE_ICONS: Record<Result["type"], string> = {
  patient: "🫶",
  mitarbeiter: "👤",
  termin: "📅",
};

const TYPE_LABELS: Record<Result["type"], string> = {
  patient: "Patienten",
  mitarbeiter: "Mitarbeiter",
  termin: "Termine",
};

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Cmd+K / Ctrl+K Toggle
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQ("");
      setResults([]);
      setSelected(0);
    }
  }, [open]);

  // Debounced fetch
  useEffect(() => {
    if (!open) return;
    if (q.trim().length < 1) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        setResults(data.results ?? []);
        setSelected(0);
      } catch {
        // ignore aborts
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q, open]);

  if (!open) {
    return (
      <CmdKListener />
    );
  }

  function go(r: Result) {
    setOpen(false);
    router.push(r.href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(results.length - 1, s + 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(0, s - 1));
    }
    if (e.key === "Enter" && results[selected]) {
      e.preventDefault();
      go(results[selected]!);
    }
  }

  return (
    <div
      onClick={() => setOpen(false)}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        zIndex: 1000,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "10vh",
        backdropFilter: "blur(2px)",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(640px, 92vw)",
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 12,
          boxShadow: "var(--shadow)",
          overflow: "hidden",
        }}
      >
        <div
          className="flex items-center gap-2 px-4 py-3 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <span style={{ color: "var(--fg-muted)" }}>🔍</span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Patient, Mitarbeiter, Termin suchen …"
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              background: "transparent",
              color: "var(--fg)",
              fontSize: 16,
              padding: 4,
            }}
          />
          <kbd
            style={{
              fontSize: 11,
              padding: "2px 6px",
              borderRadius: 4,
              background: "var(--surface-2)",
              color: "var(--fg-subtle)",
              fontFamily: "ui-monospace, monospace",
            }}
          >
            ESC
          </kbd>
        </div>

        <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
          {q.trim().length === 0 && (
            <div
              className="px-4 py-6 text-center text-sm"
              style={{ color: "var(--fg-subtle)" }}
            >
              Tippen, um zu suchen. ↑↓ zum Navigieren, Enter zum Öffnen.
            </div>
          )}
          {q.trim().length > 0 && loading && (
            <div
              className="px-4 py-3 text-sm"
              style={{ color: "var(--fg-subtle)" }}
            >
              Suche …
            </div>
          )}
          {q.trim().length > 0 && !loading && results.length === 0 && (
            <div
              className="px-4 py-6 text-center text-sm"
              style={{ color: "var(--fg-subtle)" }}
            >
              Keine Treffer für „{q}".
            </div>
          )}
          {groupResults(results).map(([type, items]) => (
            <div key={type}>
              <div
                className="px-4 pt-3 pb-1 text-[11px] uppercase tracking-wide font-medium"
                style={{ color: "var(--fg-subtle)" }}
              >
                {TYPE_LABELS[type]}
              </div>
              {items.map((r) => {
                const globalIdx = results.indexOf(r);
                const isSelected = globalIdx === selected;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onMouseEnter={() => setSelected(globalIdx)}
                    onClick={() => go(r)}
                    className="w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors"
                    style={{
                      background: isSelected ? "var(--accent-soft)" : "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: isSelected ? "var(--accent-soft-fg)" : "var(--fg)",
                    }}
                  >
                    <span style={{ fontSize: 18 }}>{TYPE_ICONS[r.type]}</span>
                    <span className="flex-1 min-w-0">
                      <span
                        className="block font-medium text-sm truncate"
                        style={{
                          color: isSelected ? "var(--accent-soft-fg)" : "var(--fg)",
                        }}
                      >
                        {r.title}
                      </span>
                      <span
                        className="block text-xs truncate"
                        style={{
                          color: isSelected
                            ? "var(--accent-soft-fg)"
                            : "var(--fg-subtle)",
                          opacity: isSelected ? 0.8 : 1,
                        }}
                      >
                        {r.sub}
                      </span>
                    </span>
                    {isSelected && (
                      <kbd
                        style={{
                          fontSize: 11,
                          padding: "2px 6px",
                          borderRadius: 4,
                          background: "var(--surface)",
                          color: "var(--fg-subtle)",
                          fontFamily: "ui-monospace, monospace",
                        }}
                      >
                        ⏎
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div
          className="px-4 py-2 text-[11px] flex items-center gap-3 border-t"
          style={{
            borderColor: "var(--border)",
            color: "var(--fg-subtle)",
            background: "var(--surface-2)",
          }}
        >
          <span>↑↓ Navigation</span>
          <span>⏎ Öffnen</span>
          <span>ESC Schließen</span>
        </div>
      </div>
    </div>
  );
}

function CmdKListener() {
  return null;
}

function groupResults(results: Result[]): [Result["type"], Result[]][] {
  const groups = new Map<Result["type"], Result[]>();
  for (const r of results) {
    if (!groups.has(r.type)) groups.set(r.type, []);
    groups.get(r.type)!.push(r);
  }
  return [...groups.entries()];
}
