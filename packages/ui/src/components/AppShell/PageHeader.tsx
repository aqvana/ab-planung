import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
  leading,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Wird vor dem Titel gerendert — z.B. Hamburger-Toggle für Mobile-Nav. */
  leading?: ReactNode;
}) {
  return (
    <header
      className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-2 border-b"
      style={{
        background: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {leading}
        <div className="min-w-0">
          <h1
            className="font-display truncate"
            style={{
              color: "var(--fg)",
              fontSize: 18,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
            }}
          >
            {title}
          </h1>
          {description && (
            <p
              className="truncate"
              style={{ color: "var(--fg-muted)", fontSize: 12, marginTop: 2 }}
            >
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {actions}
        </div>
      )}
    </header>
  );
}
