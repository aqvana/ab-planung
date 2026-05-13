"use client";

import { SearchIcon } from "@abp/ui";

export function SearchButton() {
  function open() {
    // simuliert Cmd+K
    const evt = new KeyboardEvent("keydown", {
      key: "k",
      ctrlKey: true,
      bubbles: true,
    });
    window.dispatchEvent(evt);
  }
  return (
    <button
      type="button"
      onClick={open}
      data-tour="search"
      className="flex items-center gap-2 px-3 h-9 rounded-md transition-colors text-sm"
      style={{
        background: "var(--surface-2)",
        color: "var(--fg-muted)",
        border: "1px solid var(--border)",
        cursor: "pointer",
        minWidth: 200,
      }}
      title="Suche · Cmd+K / Ctrl+K"
    >
      <SearchIcon size={14} />
      <span style={{ flex: 1, textAlign: "left" }}>Suchen…</span>
      <kbd
        style={{
          fontSize: 10,
          padding: "2px 5px",
          borderRadius: 3,
          background: "var(--surface)",
          color: "var(--fg-subtle)",
          fontFamily: "ui-monospace, monospace",
          border: "1px solid var(--border)",
        }}
      >
        Ctrl K
      </kbd>
    </button>
  );
}
