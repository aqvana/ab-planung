import { requireSession } from "@/lib/auth/guards";
import Link from "next/link";
import { DesignPreview } from "./DesignPreview";

export const dynamic = "force-dynamic";

export default async function DesignPreviewPage() {
  await requireSession();
  return (
    <main className="min-h-screen" style={{ background: "var(--bg)", color: "var(--fg)" }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          background: "color-mix(in srgb, var(--bg) 90%, transparent)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "14px 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Link
              href="/dashboard"
              style={{
                color: "var(--fg-muted)",
                fontSize: 13,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
              zurück
            </Link>
            <div
              style={{
                width: 1,
                height: 18,
                background: "var(--border)",
              }}
            />
            <div style={{ fontSize: 13, color: "var(--fg-muted)" }}>
              <span style={{ fontWeight: 600, color: "var(--fg)" }}>Design-Lab</span>
              <span style={{ margin: "0 8px", opacity: 0.4 }}>/</span>
              Artstyles &amp; Branding
            </div>
          </div>
          <div style={{ fontSize: 12, color: "var(--fg-subtle)", letterSpacing: ".06em", textTransform: "uppercase" }}>
            Test &amp; Vorschau
          </div>
        </div>
      </header>
      <DesignPreview />
    </main>
  );
}
