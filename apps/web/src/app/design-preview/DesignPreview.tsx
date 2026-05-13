"use client";

import { useState } from "react";

type Variant = "aurora" | "carbon" | "vital";

const VARIANTS: { id: Variant; name: string; tagline: string; vibe: string }[] = [
  {
    id: "aurora",
    name: "Aurora",
    tagline: "Calm Tech",
    vibe: "Klar, vertraut, ruhig — die heutige Linie, schärfer und zarter.",
  },
  {
    id: "carbon",
    name: "Carbon",
    tagline: "Neon Ops",
    vibe: "Dark-first, Mint-Akzent, präzise — wie ein Mission-Control-Cockpit.",
  },
  {
    id: "vital",
    name: "Vital",
    tagline: "Soft Care",
    vibe: "Weiß, weich, ruhig, mit warmem Lime-Akzent — Pflege-modern.",
  },
];

export function DesignPreview() {
  const [variant, setVariant] = useState<Variant>("aurora");
  const v = VARIANTS.find((x) => x.id === variant)!;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Manrope:wght@500;600;700;800&display=swap');

        .dp-root {
          --dp-radius: 10px;
          --dp-radius-sm: 6px;
          --dp-radius-lg: 14px;
          font-family: "Inter", -apple-system, "Segoe UI", sans-serif;
          font-feature-settings: "cv11", "ss01", "ss03";
          letter-spacing: -0.005em;
        }
        .dp-mono { font-family: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace; font-feature-settings: "zero", "tnum"; }
        .dp-display { font-family: "Manrope", "Inter", sans-serif; letter-spacing: -0.025em; }
        .dp-num { font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "zero"; }

        /* ── Aurora ─────────────────────────────────────────── */
        .dp-root[data-variant="aurora"] {
          --dp-bg: #f4f7f8;
          --dp-surface: #ffffff;
          --dp-surface-2: #eef3f5;
          --dp-surface-hi: #ffffff;
          --dp-border: #dee7e9;
          --dp-border-strong: #c0d2d6;
          --dp-fg: #0b1d22;
          --dp-fg-muted: #3e6772;
          --dp-fg-subtle: #6a8a92;
          --dp-accent: #137b91;
          --dp-accent-hover: #0e6477;
          --dp-accent-soft: #d6ecf0;
          --dp-accent-2: #2da678;
          --dp-accent-grad: linear-gradient(135deg, #1d8fa3 0%, #2da678 100%);
          --dp-success: #2da678;
          --dp-warn: #c38108;
          --dp-danger: #c43c3c;
          --dp-shadow-sm: 0 1px 2px rgba(13,31,36,.06);
          --dp-shadow: 0 8px 24px -8px rgba(13,31,36,.15), 0 2px 6px rgba(13,31,36,.05);
          --dp-ring: 0 0 0 3px rgba(19,123,145,.18);
        }
        /* ── Carbon ─────────────────────────────────────────── */
        .dp-root[data-variant="carbon"] {
          --dp-bg: #07090c;
          --dp-surface: #0e1216;
          --dp-surface-2: #131820;
          --dp-surface-hi: #181f28;
          --dp-border: #1d2530;
          --dp-border-strong: #2a3645;
          --dp-fg: #e6edf3;
          --dp-fg-muted: #95a3b3;
          --dp-fg-subtle: #5d6a78;
          --dp-accent: #4adfb5;
          --dp-accent-hover: #6ce8c4;
          --dp-accent-soft: rgba(74,223,181,.12);
          --dp-accent-2: #5aa9ff;
          --dp-accent-grad: linear-gradient(135deg, #4adfb5 0%, #5aa9ff 100%);
          --dp-success: #4adfb5;
          --dp-warn: #f5b950;
          --dp-danger: #f06464;
          --dp-shadow-sm: 0 1px 2px rgba(0,0,0,.5);
          --dp-shadow: 0 12px 32px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.02);
          --dp-ring: 0 0 0 3px rgba(74,223,181,.25), 0 0 16px rgba(74,223,181,.15);
        }
        /* ── Vital ──────────────────────────────────────────── */
        .dp-root[data-variant="vital"] {
          --dp-bg: #f6f7f3;
          --dp-surface: #ffffff;
          --dp-surface-2: #ecede6;
          --dp-surface-hi: #ffffff;
          --dp-border: #e2e4dc;
          --dp-border-strong: #c4c8b9;
          --dp-fg: #11151b;
          --dp-fg-muted: #4a5360;
          --dp-fg-subtle: #777f8a;
          --dp-accent: #0b2545;
          --dp-accent-hover: #133862;
          --dp-accent-soft: #e0e8f4;
          --dp-accent-2: #6cd664;
          --dp-accent-grad: linear-gradient(135deg, #0b2545 0%, #14457f 60%, #6cd664 100%);
          --dp-success: #2e9550;
          --dp-warn: #d68a13;
          --dp-danger: #b53737;
          --dp-shadow-sm: 0 1px 2px rgba(17,21,27,.05);
          --dp-shadow: 0 20px 40px -20px rgba(17,21,27,.18), 0 4px 12px rgba(17,21,27,.06);
          --dp-ring: 0 0 0 4px rgba(11,37,69,.10);
        }

        .dp-root {
          background: var(--dp-bg);
          color: var(--dp-fg);
          min-height: 100vh;
        }
        .dp-section { padding: 40px 28px; max-width: 1280px; margin: 0 auto; }
        .dp-section-label {
          font-size: 11px;
          letter-spacing: .14em;
          text-transform: uppercase;
          color: var(--dp-fg-subtle);
          margin-bottom: 8px;
          display: flex; align-items: center; gap: 8px;
        }
        .dp-section-label::before {
          content: "";
          width: 16px; height: 1px;
          background: var(--dp-border-strong);
          display: inline-block;
        }
        .dp-section-title { font-size: 20px; font-weight: 600; margin: 0 0 4px; color: var(--dp-fg); }
        .dp-section-caption { font-size: 13px; color: var(--dp-fg-muted); margin: 0 0 20px; max-width: 680px; }

        .dp-card {
          background: var(--dp-surface);
          border: 1px solid var(--dp-border);
          border-radius: var(--dp-radius);
          padding: 20px;
          box-shadow: var(--dp-shadow-sm);
        }
        .dp-card-hi {
          background: var(--dp-surface-hi);
          border: 1px solid var(--dp-border);
          border-radius: var(--dp-radius-lg);
          padding: 24px;
          box-shadow: var(--dp-shadow);
        }

        /* Buttons */
        .dp-btn {
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          letter-spacing: -0.005em;
          border-radius: var(--dp-radius-sm);
          padding: 0 14px;
          height: 34px;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          border: 1px solid transparent;
          cursor: pointer;
          transition: all .15s ease;
          white-space: nowrap;
        }
        .dp-btn:focus-visible { outline: none; box-shadow: var(--dp-ring); }
        .dp-btn-primary {
          background: var(--dp-accent-grad);
          color: white;
          border-color: color-mix(in srgb, var(--dp-accent) 70%, black);
          box-shadow: 0 1px 0 rgba(255,255,255,.18) inset, var(--dp-shadow-sm);
        }
        .dp-btn-primary:hover { filter: brightness(1.05); transform: translateY(-1px); }
        .dp-btn-secondary {
          background: var(--dp-surface);
          color: var(--dp-fg);
          border-color: var(--dp-border-strong);
        }
        .dp-btn-secondary:hover { background: var(--dp-surface-2); }
        .dp-btn-ghost {
          background: transparent;
          color: var(--dp-fg-muted);
        }
        .dp-btn-ghost:hover { background: var(--dp-surface-2); color: var(--dp-fg); }
        .dp-btn-danger {
          background: var(--dp-surface);
          color: var(--dp-danger);
          border-color: color-mix(in srgb, var(--dp-danger) 40%, var(--dp-border));
        }
        .dp-btn-danger:hover { background: color-mix(in srgb, var(--dp-danger) 8%, var(--dp-surface)); }
        .dp-btn-lg { height: 42px; font-size: 14px; padding: 0 18px; border-radius: var(--dp-radius); }
        .dp-btn-sm { height: 28px; font-size: 12px; padding: 0 10px; }

        /* Inputs */
        .dp-input, .dp-select {
          font-family: inherit;
          font-size: 13px;
          height: 34px;
          padding: 0 12px;
          background: var(--dp-surface);
          color: var(--dp-fg);
          border: 1px solid var(--dp-border-strong);
          border-radius: var(--dp-radius-sm);
          outline: none;
          transition: border-color .15s, box-shadow .15s;
          width: 100%;
        }
        .dp-input::placeholder { color: var(--dp-fg-subtle); }
        .dp-input:focus, .dp-select:focus { border-color: var(--dp-accent); box-shadow: var(--dp-ring); }

        /* Pills */
        .dp-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11px;
          font-weight: 500;
          letter-spacing: .01em;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid transparent;
          line-height: 1.4;
        }
        .dp-pill-dot { width: 6px; height: 6px; border-radius: 999px; flex-shrink: 0; }
        .dp-pill-success { background: color-mix(in srgb, var(--dp-success) 14%, var(--dp-surface)); color: var(--dp-success); border-color: color-mix(in srgb, var(--dp-success) 30%, transparent); }
        .dp-pill-warn { background: color-mix(in srgb, var(--dp-warn) 14%, var(--dp-surface)); color: var(--dp-warn); border-color: color-mix(in srgb, var(--dp-warn) 30%, transparent); }
        .dp-pill-danger { background: color-mix(in srgb, var(--dp-danger) 14%, var(--dp-surface)); color: var(--dp-danger); border-color: color-mix(in srgb, var(--dp-danger) 30%, transparent); }
        .dp-pill-info { background: var(--dp-accent-soft); color: var(--dp-accent); border-color: color-mix(in srgb, var(--dp-accent) 30%, transparent); }
        .dp-pill-neutral { background: var(--dp-surface-2); color: var(--dp-fg-muted); border-color: var(--dp-border); }

        /* Hero block */
        .dp-hero {
          position: relative;
          overflow: hidden;
          border-radius: var(--dp-radius-lg);
          background:
            radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--dp-accent) 14%, transparent), transparent 50%),
            radial-gradient(80% 60% at 100% 100%, color-mix(in srgb, var(--dp-accent-2) 12%, transparent), transparent 50%),
            var(--dp-surface-hi);
          border: 1px solid var(--dp-border);
          padding: 36px 36px 40px;
          box-shadow: var(--dp-shadow);
        }
        .dp-hero-grid {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(var(--dp-border) 1px, transparent 1px),
            linear-gradient(90deg, var(--dp-border) 1px, transparent 1px);
          background-size: 36px 36px;
          opacity: .35;
          mask-image: radial-gradient(60% 60% at 50% 40%, black 0%, transparent 80%);
          pointer-events: none;
        }

        /* Score bar */
        .dp-scorebar {
          display: flex;
          height: 10px;
          border-radius: 999px;
          overflow: hidden;
          background: var(--dp-surface-2);
          border: 1px solid var(--dp-border);
        }
        .dp-scorebar > span {
          display: block;
          transition: width .3s;
        }

        /* Stat tile */
        .dp-stat {
          padding: 18px 20px;
          background: var(--dp-surface);
          border: 1px solid var(--dp-border);
          border-radius: var(--dp-radius);
          position: relative;
          overflow: hidden;
        }
        .dp-stat::before {
          content: "";
          position: absolute;
          inset: 0 auto 0 0;
          width: 3px;
          background: var(--dp-accent-grad);
          opacity: 0;
          transition: opacity .2s;
        }
        .dp-stat[data-accent]::before { opacity: 1; }

        /* Termin-Card */
        .dp-termin {
          display: flex;
          gap: 14px;
          padding: 14px 16px;
          background: var(--dp-surface);
          border: 1px solid var(--dp-border);
          border-radius: var(--dp-radius);
          transition: all .15s;
          cursor: pointer;
        }
        .dp-termin:hover {
          border-color: var(--dp-border-strong);
          transform: translateY(-1px);
          box-shadow: var(--dp-shadow);
        }
        .dp-termin-time {
          font-family: "JetBrains Mono", monospace;
          font-feature-settings: "tnum", "zero";
          font-size: 13px;
          font-weight: 500;
          color: var(--dp-accent);
          padding: 2px 0;
          border-left: 2px solid var(--dp-accent);
          padding-left: 12px;
          line-height: 1.2;
        }

        /* MA avatar */
        .dp-avatar {
          width: 36px; height: 36px;
          border-radius: 50%;
          background: var(--dp-accent-grad);
          color: white;
          font-weight: 600;
          font-size: 13px;
          display: flex;
          align-items: center;
          justify-content: center;
          letter-spacing: -.01em;
          flex-shrink: 0;
          box-shadow: 0 0 0 2px var(--dp-surface), 0 0 0 3px var(--dp-border);
        }

        /* Switcher */
        .dp-switcher {
          display: inline-flex;
          padding: 4px;
          background: var(--dp-surface-2);
          border: 1px solid var(--dp-border);
          border-radius: 999px;
          gap: 2px;
        }
        .dp-switcher button {
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          padding: 6px 14px;
          border-radius: 999px;
          background: transparent;
          color: var(--dp-fg-muted);
          border: none;
          cursor: pointer;
          transition: all .15s;
        }
        .dp-switcher button[data-on="true"] {
          background: var(--dp-surface);
          color: var(--dp-fg);
          box-shadow: var(--dp-shadow-sm), 0 0 0 1px var(--dp-border);
        }

        /* Animated dotted route preview */
        .dp-route-track {
          stroke: var(--dp-accent);
          stroke-width: 2.5;
          stroke-dasharray: 4 6;
          stroke-linecap: round;
          fill: none;
          animation: dp-march 1.5s linear infinite;
        }
        @keyframes dp-march {
          to { stroke-dashoffset: -10; }
        }

        .dp-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
        .dp-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .dp-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
        @media (max-width: 880px) { .dp-grid-3, .dp-grid-4 { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 540px) { .dp-grid-2, .dp-grid-3, .dp-grid-4 { grid-template-columns: 1fr; } }
      `}</style>

      <div className="dp-root" data-variant={variant}>
        {/* ─── Variant switcher ─────────────────────────────────── */}
        <div className="dp-section" style={{ paddingBottom: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 28,
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <div>
              <div className="dp-section-label">3 Konzept-Linien</div>
              <h1 className="dp-display" style={{ fontSize: 34, margin: "4px 0 6px", fontWeight: 700, color: "var(--dp-fg)" }}>
                Such dir eine Richtung aus.
              </h1>
              <p style={{ fontSize: 14, color: "var(--dp-fg-muted)", margin: 0, maxWidth: 540 }}>
                Jede Variante ist ein eigenes vollständiges System: Farbe, Typo, Form, Bewegung. Klicke durch und sieh dieselben Komponenten in jeder Linie.
              </p>
            </div>
            <div className="dp-switcher">
              {VARIANTS.map((x) => (
                <button
                  key={x.id}
                  data-on={variant === x.id ? "true" : "false"}
                  onClick={() => setVariant(x.id)}
                >
                  {x.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ─── Hero ─────────────────────────────────────────────── */}
        <div className="dp-section" style={{ paddingTop: 0 }}>
          <div className="dp-hero">
            <div className="dp-hero-grid" />
            <div style={{ position: "relative", display: "flex", gap: 40, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 380px", minWidth: 0 }}>
                <div
                  className="dp-pill dp-pill-info"
                  style={{ marginBottom: 18 }}
                >
                  <span className="dp-pill-dot" style={{ background: "var(--dp-accent)" }} />
                  {v.tagline}
                </div>
                <h2
                  className="dp-display"
                  style={{
                    fontSize: 52,
                    fontWeight: 700,
                    lineHeight: 1.02,
                    margin: "0 0 14px",
                    color: "var(--dp-fg)",
                  }}
                >
                  Pflege planen,<br />
                  <span
                    style={{
                      background: "var(--dp-accent-grad)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      backgroundClip: "text",
                    }}
                  >
                    bevor sie schwer wird.
                  </span>
                </h2>
                <p style={{ fontSize: 15, color: "var(--dp-fg-muted)", margin: "0 0 24px", lineHeight: 1.55, maxWidth: 480 }}>
                  {v.vibe}
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="dp-btn dp-btn-primary dp-btn-lg">
                    Auto-Zuweisung starten
                    <Arrow />
                  </button>
                  <button className="dp-btn dp-btn-secondary dp-btn-lg">
                    Klärungs-Queue öffnen
                  </button>
                </div>
              </div>

              <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                <PreviewMiniMap />
              </div>
            </div>
          </div>
        </div>

        {/* ─── Color tokens ─────────────────────────────────────── */}
        <Section
          label="Farbsystem"
          title="Tokens, keine Spielerei"
          caption="11 Tokens reichen für die ganze App: 4 Oberflächen, 3 Texte, 1 Akzent + 1 Akzent-2 für den Gradient, und 3 Status-Farben (Erfolg / Warnung / Fehler). Alles andere ist computed."
        >
          <div className="dp-grid-4">
            <Swatch token="--dp-accent" label="Accent" desc="Primär, CTA, Marken-Element" />
            <Swatch token="--dp-accent-2" label="Accent-2" desc="Endfarbe des Gradienten" />
            <Swatch token="--dp-success" label="Success" desc="≥70 % Score, Pflegestatus AKTIV" />
            <Swatch token="--dp-warn" label="Warn" desc="50–69 % Score, Wartezustand" />
            <Swatch token="--dp-danger" label="Danger" desc="<50 % Score, Ausfall, Konflikt" />
            <Swatch token="--dp-fg" label="Foreground" desc="Primärtext" />
            <Swatch token="--dp-fg-muted" label="Muted" desc="Sekundärtext, Labels" />
            <Swatch token="--dp-border-strong" label="Border" desc="Input-Rahmen, Trennlinien" />
          </div>
          <div style={{ marginTop: 16, padding: 18, borderRadius: "var(--dp-radius)", background: "var(--dp-accent-grad)", color: "white" }}>
            <div style={{ fontSize: 12, opacity: .85, letterSpacing: ".08em", textTransform: "uppercase", marginBottom: 4 }}>Signature-Gradient</div>
            <div style={{ fontSize: 17, fontWeight: 600 }}>accent → accent-2 · 135° · einziger Verlauf der App</div>
          </div>
        </Section>

        {/* ─── Typography ───────────────────────────────────────── */}
        <Section
          label="Typografie"
          title="Drei Stimmen. Mehr braucht es nicht."
          caption="Manrope für Display (groß, geometrisch, ruhig). Inter für UI-Text (klar, regular). JetBrains Mono für Zahlen, Zeiten, IDs — alles, was tabellarisch sein muss."
        >
          <div className="dp-card-hi">
            <TypeRow label="Display 52" font="Manrope" weight={700} size={52} sample="Heute 23 offene Termine." />
            <TypeRow label="H1 28" font="Manrope" weight={600} size={28} sample="Routenoptimierung Mittwoch" />
            <TypeRow label="H2 20" font="Inter" weight={600} size={20} sample="Anita Bornmann · PKW · TZ35" />
            <TypeRow label="Body 14" font="Inter" weight={400} size={14} sample="Vorgänger-Termin 09:30 bei Herrn Schmidt. Anfahrt 12 min vom Wohnort." />
            <TypeRow label="Small 12" font="Inter" weight={500} size={12} sample="Wegzeit · Distanz · Pflegegrad" upper />
            <TypeRow label="Mono 14" font="JetBrains Mono" weight={500} size={14} sample="10:00–10:45 · 4.2 km · 12 min · 78 / 100" mono />
          </div>
        </Section>

        {/* ─── Icons ────────────────────────────────────────────── */}
        <Section
          label="Ikonografie"
          title="Linien, 1.75 Stroke, kein Rauschen."
          caption="Alle Icons im selben System: 24×24, Stroke 1.75, runde Linienenden, runde Verbindungen. So fühlt sich jede Stelle der App wie aus einem Guss an."
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
              gap: 12,
            }}
          >
            {ICONS.map((ic) => (
              <div
                key={ic.name}
                className="dp-card"
                style={{ padding: 14, textAlign: "center" }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    color: "var(--dp-accent)",
                    marginBottom: 8,
                  }}
                >
                  {ic.svg}
                </div>
                <div style={{ fontSize: 11, color: "var(--dp-fg-muted)" }}>{ic.name}</div>
              </div>
            ))}
          </div>
        </Section>

        {/* ─── Buttons ──────────────────────────────────────────── */}
        <Section
          label="Buttons"
          title="Primär, Sekundär, Geist, Gefahr."
          caption="Vier Rollen, drei Größen. Primär trägt den Gradient — eine einzige davon pro Bildschirm. Alles andere ist sekundär oder Geist."
        >
          <div className="dp-card-hi">
            <Row label="Primär">
              <button className="dp-btn dp-btn-primary dp-btn-sm">Speichern</button>
              <button className="dp-btn dp-btn-primary">Zuweisen <Arrow /></button>
              <button className="dp-btn dp-btn-primary dp-btn-lg">Bulk-Analyse starten <Sparkle /></button>
            </Row>
            <Row label="Sekundär">
              <button className="dp-btn dp-btn-secondary dp-btn-sm">Abbrechen</button>
              <button className="dp-btn dp-btn-secondary">Bearbeiten <Pencil /></button>
              <button className="dp-btn dp-btn-secondary dp-btn-lg">Vorschau öffnen</button>
            </Row>
            <Row label="Geist">
              <button className="dp-btn dp-btn-ghost dp-btn-sm">Mehr</button>
              <button className="dp-btn dp-btn-ghost">Verwerfen</button>
              <button className="dp-btn dp-btn-ghost dp-btn-lg">Zurück zur Liste</button>
            </Row>
            <Row label="Gefahr">
              <button className="dp-btn dp-btn-danger dp-btn-sm">Löschen</button>
              <button className="dp-btn dp-btn-danger">Termin stornieren</button>
              <button className="dp-btn dp-btn-danger dp-btn-lg">Patient als gestorben markieren</button>
            </Row>
          </div>
        </Section>

        {/* ─── Inputs ───────────────────────────────────────────── */}
        <Section
          label="Eingabe"
          title="Inputs, die führen — nicht stören."
          caption="34 px hoch, 12 px Padding, Border erst stärker beim Hover, Akzent-Ring im Fokus. Icons stehen im Input, niemals davor."
        >
          <div className="dp-card-hi">
            <div className="dp-grid-2">
              <Field label="Patient">
                <div style={{ position: "relative" }}>
                  <Search
                    style={{
                      position: "absolute",
                      left: 11,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--dp-fg-subtle)",
                    }}
                  />
                  <input
                    className="dp-input"
                    style={{ paddingLeft: 32 }}
                    defaultValue="Schmidt"
                    placeholder="Name oder Kundennr."
                  />
                </div>
              </Field>
              <Field label="Wochentag">
                <select className="dp-select" defaultValue="2">
                  <option value="1">Montag</option>
                  <option value="2">Dienstag</option>
                  <option value="3">Mittwoch</option>
                </select>
              </Field>
              <Field label="Uhrzeit">
                <input className="dp-input dp-num" defaultValue="10:00" />
              </Field>
              <Field label="Dauer (min)">
                <input className="dp-input dp-num" defaultValue="45" />
              </Field>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
              <button className="dp-btn dp-btn-ghost">Verwerfen</button>
              <button className="dp-btn dp-btn-primary">Termin anlegen <Arrow /></button>
            </div>
          </div>
        </Section>

        {/* ─── Pills / Status ───────────────────────────────────── */}
        <Section
          label="Status"
          title="Sieben Zustände. Sofort lesbar."
          caption="Pflege braucht klare Signale. Jeder Pflege-Status hat eine Farbe + einen Dot. Dot ist redundant zur Farbe — das hilft bei Farb-Schwäche und auf grauen Druck-Exports."
        >
          <div className="dp-card-hi" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <Pill tone="success" dot>OFFEN — passt</Pill>
            <Pill tone="info" dot>MA zugewiesen</Pill>
            <Pill tone="success" dot>Durchgeführt</Pill>
            <Pill tone="warn" dot>Wiedervorlage</Pill>
            <Pill tone="danger" dot>Ausfall</Pill>
            <Pill tone="neutral" dot>Storniert</Pill>
            <Pill tone="warn" dot>Klärung: Feiertag</Pill>
            <Pill tone="info" dot>Co-Einsatz</Pill>
          </div>
        </Section>

        {/* ─── Score-Bar ────────────────────────────────────────── */}
        <Section
          label="Multi-Score"
          title="Die 5 Sub-Scores, fünf Segmente."
          caption="Route 40 · Kontinuität 25 · Auslastung 15 · Quali-Match 10 · Präferenz 10. Die Balken-Länge zeigt nicht den Score, sondern das Gewicht — die Sättigung zeigt die Erfüllung."
        >
          <div className="dp-card-hi">
            <ScoreRow name="Anita Bornmann" score={87} parts={[0.92, 0.95, 0.7, 1.0, 1.0]} />
            <ScoreRow name="Marek Janicki" score={71} parts={[0.6, 0.85, 0.55, 0.9, 0.7]} />
            <ScoreRow name="Sabine Lange" score={59} parts={[0.4, 0.5, 0.8, 0.6, 0.85]} />
            <ScoreRow name="Tobias Renz" score={42} parts={[0.2, 0.3, 0.95, 0.7, 0.5]} />
          </div>
        </Section>

        {/* ─── Stats / KPI ──────────────────────────────────────── */}
        <Section
          label="KPI"
          title="Zahlen, die im Tagesplan zählen."
          caption="Drei Layer Information: Kategorie (klein, oben), Wert (groß, monospace, tabular), Trend (klein, mit Pfeil). Akzent-Strich links, wenn die Kachel klickbar ist."
        >
          <div className="dp-grid-4">
            <Stat title="Offene Termine morgen" value="23" trend="+3" tone="warn" accent />
            <Stat title="Ausfälle heute" value="2" trend="-1" tone="danger" />
            <Stat title="Ø Wegzeit / MA" value="14m" trend="-2m" tone="success" />
            <Stat title="Auto-zugewiesen" value="78%" trend="+12%" tone="success" />
          </div>
        </Section>

        {/* ─── Cards: Termin + MA ──────────────────────────────── */}
        <Section
          label="Komponenten in Aktion"
          title="So sehen Termine und Mitarbeiter aus."
          caption="Echte Komponenten, ohne Mock-Magie: die linke Zeitleiste mit Akzentstrich ist der Anker, Pills tragen den Status, Mono-Font verankert Zeit und Distanz."
        >
          <div className="dp-grid-2">
            <div>
              <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)", letterSpacing: ".1em", textTransform: "uppercase", marginBottom: 8 }}>
                Termin-Karte
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <TerminCard
                  time="08:30"
                  end="09:15"
                  patient="Maria Schmidt"
                  ort="12527 Berlin · Köpenick"
                  status="success"
                  statusLabel="Anita zugewiesen"
                  wegzeit="12 min · 4.2 km"
                />
                <TerminCard
                  time="10:00"
                  end="10:45"
                  patient="Helga Brandt"
                  ort="12435 Berlin · Treptow"
                  status="warn"
                  statusLabel="Klärung: Feiertag"
                  wegzeit="ungeplant"
                />
                <TerminCard
                  time="11:30"
                  end="12:30"
                  patient="Karl Werner"
                  ort="10967 Berlin · Kreuzberg"
                  status="danger"
                  statusLabel="Ausfall — Wiedervorlage"
                  wegzeit="—"
                />
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)", letterSpacing: ".1em", textTransform: "uppercase", marginBottom: 8 }}>
                Mitarbeiter-Karte
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <MaCard name="Anita Bornmann" anstellung="TZ35 · PKW" auslastung={82} ampel="success" />
                <MaCard name="Marek Janicki" anstellung="VZ40 · ÖPNV" auslastung={97} ampel="warn" />
                <MaCard name="Sabine Lange" anstellung="TZ20 · PKW" auslastung={43} ampel="success" />
              </div>
            </div>
          </div>
        </Section>

        {/* ─── Modal-Preview ────────────────────────────────────── */}
        <Section
          label="Dialog"
          title="Klärungs-Vorschlag — fokussiert, nicht laut."
          caption="Modals sind nie Hindernisse. Header trägt Kategorie + Smart-Vorschlag, Body trägt die Alternativen, Footer zwei Aktionen: Vorschlag annehmen oder neu entscheiden."
        >
          <div className="dp-card-hi" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "18px 22px", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 18, borderBottom: "1px solid var(--dp-border)" }}>
              <div>
                <Pill tone="warn" dot>Feiertag · Karfreitag</Pill>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8, color: "var(--dp-fg)" }} className="dp-display">
                  Termin mit Herrn Werner verschieben?
                </div>
                <div style={{ fontSize: 13, color: "var(--dp-fg-muted)", marginTop: 4 }}>
                  Fr 18.04. · 10:00–10:45 · Karl Werner · 10967 Berlin
                </div>
              </div>
              <button className="dp-btn dp-btn-ghost dp-btn-sm">
                <Close />
              </button>
            </div>
            <div style={{ padding: 22 }}>
              <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)", letterSpacing: ".1em", textTransform: "uppercase", marginBottom: 10 }}>
                Smart-Vorschlag
              </div>
              <div
                style={{
                  padding: 14,
                  borderRadius: "var(--dp-radius)",
                  background: "var(--dp-accent-soft)",
                  border: "1px solid color-mix(in srgb, var(--dp-accent) 30%, transparent)",
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Sparkle style={{ color: "var(--dp-accent)" }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 500, color: "var(--dp-fg)" }}>
                    Verschieben auf Do 17.04. · 14:00 · Anita Bornmann
                  </div>
                  <div style={{ fontSize: 12, color: "var(--dp-fg-muted)", marginTop: 2 }} className="dp-num">
                    Score 84 / 100 · Anfahrt 8 min vom Vorgänger
                  </div>
                </div>
                <button className="dp-btn dp-btn-primary">Übernehmen <Arrow /></button>
              </div>
              <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)", letterSpacing: ".1em", textTransform: "uppercase", marginTop: 18, marginBottom: 10 }}>
                Alternativen
              </div>
              <Alt time="Mi 16.04. · 10:00" who="Marek Janicki" score={71} />
              <Alt time="Sa 19.04. · 11:00" who="Sabine Lange" score={59} />
            </div>
            <div style={{ padding: "14px 22px", borderTop: "1px solid var(--dp-border)", display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--dp-surface-2)" }}>
              <button className="dp-btn dp-btn-ghost">Termin überspringen</button>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="dp-btn dp-btn-secondary">Selbst entscheiden</button>
                <button className="dp-btn dp-btn-primary">Vorschlag übernehmen</button>
              </div>
            </div>
          </div>
        </Section>

        {/* ─── Brand mark ───────────────────────────────────────── */}
        <Section
          label="Marke"
          title="Logo-Idee, ableitbar in Sekunden."
          caption={`Ein „a + b" als Linie + Punkt: die Linie ist die Route, der Punkt der Stop. Funktioniert als Favicon (16 px), App-Icon (180 px), Briefkopf (400 px+) und im UI als Marker.`}
        >
          <div className="dp-grid-3">
            <BrandTile size={28} />
            <BrandTile size={56} />
            <BrandTile size={96} withWord />
          </div>
        </Section>

        {/* ─── Footer ───────────────────────────────────────────── */}
        <div className="dp-section" style={{ paddingTop: 0, paddingBottom: 60 }}>
          <div
            className="dp-card"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div className="dp-display" style={{ fontSize: 18, fontWeight: 600 }}>
                Aktuelle Wahl: <span style={{ color: "var(--dp-accent)" }}>{v.name}</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--dp-fg-muted)", marginTop: 4 }}>
                Sag mir, was passt und was du verändert haben willst — ich baue es in die globals.css ein.
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {VARIANTS.map((x) => (
                <button
                  key={x.id}
                  className={`dp-btn ${variant === x.id ? "dp-btn-primary" : "dp-btn-secondary"}`}
                  onClick={() => setVariant(x.id)}
                >
                  {x.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ────────────────────── Helpers ────────────────────── */

function Section({
  label,
  title,
  caption,
  children,
}: {
  label: string;
  title: string;
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <div className="dp-section">
      <div className="dp-section-label">{label}</div>
      <h3 className="dp-section-title dp-display">{title}</h3>
      <p className="dp-section-caption">{caption}</p>
      {children}
    </div>
  );
}

function Swatch({ token, label, desc }: { token: string; label: string; desc: string }) {
  return (
    <div className="dp-card" style={{ padding: 14 }}>
      <div
        style={{
          height: 56,
          borderRadius: "var(--dp-radius-sm)",
          background: `var(${token})`,
          marginBottom: 10,
          boxShadow: "inset 0 0 0 1px rgba(0,0,0,.06)",
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 500, color: "var(--dp-fg)" }}>{label}</div>
      <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)", marginTop: 2 }} className="dp-mono">
        {token}
      </div>
      <div style={{ fontSize: 11, color: "var(--dp-fg-muted)", marginTop: 6, lineHeight: 1.4 }}>{desc}</div>
    </div>
  );
}

function TypeRow({
  label,
  font,
  weight,
  size,
  sample,
  mono,
  upper,
}: {
  label: string;
  font: string;
  weight: number;
  size: number;
  sample: string;
  mono?: boolean;
  upper?: boolean;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "120px 1fr",
        gap: 24,
        padding: "10px 0",
        borderBottom: "1px solid var(--dp-border)",
        alignItems: "baseline",
      }}
    >
      <div style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--dp-fg-subtle)" }} className="dp-mono">
        {label}<br />
        <span style={{ color: "var(--dp-fg-muted)", textTransform: "none", letterSpacing: 0 }}>{font}</span>
      </div>
      <div
        className={mono ? "dp-mono" : font === "Manrope" ? "dp-display" : ""}
        style={{
          fontSize: size,
          fontWeight: weight,
          lineHeight: 1.2,
          color: "var(--dp-fg)",
          textTransform: upper ? "uppercase" : "none",
          letterSpacing: upper ? ".06em" : undefined,
        }}
      >
        {sample}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "100px 1fr",
        gap: 18,
        alignItems: "center",
        padding: "10px 0",
        borderBottom: "1px solid var(--dp-border)",
      }}
    >
      <div style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--dp-fg-subtle)" }} className="dp-mono">
        {label}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 500, color: "var(--dp-fg-muted)", marginBottom: 6 }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function Pill({
  tone,
  dot,
  children,
}: {
  tone: "success" | "warn" | "danger" | "info" | "neutral";
  dot?: boolean;
  children: React.ReactNode;
}) {
  const colorVar =
    tone === "success" ? "var(--dp-success)" :
    tone === "warn" ? "var(--dp-warn)" :
    tone === "danger" ? "var(--dp-danger)" :
    tone === "info" ? "var(--dp-accent)" : "var(--dp-fg-muted)";
  return (
    <span className={`dp-pill dp-pill-${tone}`}>
      {dot && <span className="dp-pill-dot" style={{ background: colorVar }} />}
      {children}
    </span>
  );
}

function ScoreRow({
  name,
  score,
  parts,
}: {
  name: string;
  score: number;
  parts: [number, number, number, number, number] | number[];
}) {
  const weights = [40, 25, 15, 10, 10];
  const tones = ["var(--dp-accent)", "var(--dp-accent-2)", "var(--dp-warn)", "var(--dp-success)", "var(--dp-fg-muted)"];
  const ampel: "success" | "warn" | "danger" =
    score >= 70 ? "success" : score >= 50 ? "warn" : "danger";
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(160px, 200px) 1fr 80px", gap: 14, alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--dp-border)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div className="dp-avatar" style={{ width: 28, height: 28, fontSize: 11 }}>
          {name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
        </div>
        <div>
          <div style={{ fontSize: 13, fontWeight: 500, color: "var(--dp-fg)" }}>{name}</div>
          <div style={{ fontSize: 11, color: "var(--dp-fg-subtle)" }}>5 Sub-Scores</div>
        </div>
      </div>
      <div className="dp-scorebar">
        {weights.map((w, i) => (
          <span
            key={i}
            style={{
              width: `${w}%`,
              background: tones[i],
              opacity: 0.25 + 0.75 * (parts[i] ?? 0),
            }}
          />
        ))}
      </div>
      <div style={{ textAlign: "right" }}>
        <div className="dp-mono dp-num" style={{ fontSize: 17, fontWeight: 600, color: "var(--dp-fg)" }}>
          {score}<span style={{ fontSize: 12, color: "var(--dp-fg-subtle)" }}>/100</span>
        </div>
        <Pill tone={ampel} dot>
          {ampel === "success" ? "Grün" : ampel === "warn" ? "Gelb" : "Rot"}
        </Pill>
      </div>
    </div>
  );
}

function Stat({
  title,
  value,
  trend,
  tone,
  accent,
}: {
  title: string;
  value: string;
  trend: string;
  tone: "success" | "warn" | "danger";
  accent?: boolean;
}) {
  const color =
    tone === "success" ? "var(--dp-success)" :
    tone === "warn" ? "var(--dp-warn)" : "var(--dp-danger)";
  return (
    <div className="dp-stat" data-accent={accent ? "true" : undefined}>
      <div style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--dp-fg-subtle)", marginBottom: 8 }}>{title}</div>
      <div className="dp-mono dp-num" style={{ fontSize: 30, fontWeight: 600, lineHeight: 1, color: "var(--dp-fg)" }}>{value}</div>
      <div style={{ fontSize: 12, color, marginTop: 8, display: "inline-flex", alignItems: "center", gap: 4 }}>
        <Arrow size={12} />
        <span className="dp-num">{trend}</span>
        <span style={{ color: "var(--dp-fg-subtle)" }}>vs. Vorwoche</span>
      </div>
    </div>
  );
}

function TerminCard({
  time,
  end,
  patient,
  ort,
  status,
  statusLabel,
  wegzeit,
}: {
  time: string;
  end: string;
  patient: string;
  ort: string;
  status: "success" | "warn" | "danger";
  statusLabel: string;
  wegzeit: string;
}) {
  return (
    <div className="dp-termin">
      <div className="dp-termin-time dp-mono">
        {time}<br />
        <span style={{ fontSize: 11, color: "var(--dp-fg-subtle)", fontWeight: 400 }}>{end}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ fontSize: 14, fontWeight: 500, color: "var(--dp-fg)" }}>{patient}</div>
          <Pill tone={status} dot>{statusLabel}</Pill>
        </div>
        <div style={{ fontSize: 12, color: "var(--dp-fg-muted)", display: "flex", gap: 14, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><MapPin size={12} />{ort}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }} className="dp-mono"><Route size={12} />{wegzeit}</span>
        </div>
      </div>
    </div>
  );
}

function MaCard({
  name,
  anstellung,
  auslastung,
  ampel,
}: {
  name: string;
  anstellung: string;
  auslastung: number;
  ampel: "success" | "warn" | "danger";
}) {
  return (
    <div className="dp-termin" style={{ alignItems: "center" }}>
      <div className="dp-avatar">{name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <div style={{ fontSize: 14, fontWeight: 500, color: "var(--dp-fg)" }}>{name}</div>
          <Pill tone="neutral">{anstellung}</Pill>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, height: 6, borderRadius: 999, background: "var(--dp-surface-2)", overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${Math.min(100, auslastung)}%`,
                background:
                  auslastung > 95 ? "var(--dp-danger)" :
                  auslastung > 85 ? "var(--dp-warn)" : "var(--dp-accent-grad)",
              }}
            />
          </div>
          <div className="dp-mono dp-num" style={{ fontSize: 12, color: "var(--dp-fg-muted)", minWidth: 36, textAlign: "right" }}>
            {auslastung}%
          </div>
        </div>
      </div>
      <Pill tone={ampel} dot>{ampel === "success" ? "OK" : ampel === "warn" ? "Voll" : "Über"}</Pill>
    </div>
  );
}

function Alt({ time, who, score }: { time: string; who: string; score: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "10px 12px",
        borderRadius: "var(--dp-radius-sm)",
        border: "1px solid var(--dp-border)",
        marginBottom: 6,
      }}
    >
      <div className="dp-mono" style={{ fontSize: 12, color: "var(--dp-fg-muted)", minWidth: 130 }}>{time}</div>
      <div style={{ flex: 1, fontSize: 13, color: "var(--dp-fg)" }}>{who}</div>
      <div className="dp-num dp-mono" style={{ fontSize: 12, color: "var(--dp-fg-subtle)" }}>{score}/100</div>
      <button className="dp-btn dp-btn-ghost dp-btn-sm">wählen</button>
    </div>
  );
}

function BrandTile({ size, withWord }: { size: number; withWord?: boolean }) {
  return (
    <div
      className="dp-card"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        padding: 28,
        background: "var(--dp-surface-hi)",
      }}
    >
      <BrandMark size={size} />
      {withWord && (
        <div className="dp-display" style={{ fontSize: 22, fontWeight: 700, color: "var(--dp-fg)" }}>
          ab<span style={{ color: "var(--dp-accent)" }}>·</span>planung
        </div>
      )}
    </div>
  );
}

function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <defs>
        <linearGradient id={`bm-${size}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--dp-accent)" />
          <stop offset="100%" stopColor="var(--dp-accent-2)" />
        </linearGradient>
      </defs>
      <path
        d="M6 22 Q12 4 16 16 T26 10"
        fill="none"
        stroke={`url(#bm-${size})`}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="6" cy="22" r="2.5" fill="var(--dp-accent)" />
      <circle cx="26" cy="10" r="2.5" fill="var(--dp-accent-2)" />
    </svg>
  );
}

function PreviewMiniMap() {
  return (
    <div
      style={{
        position: "relative",
        aspectRatio: "1.3",
        borderRadius: "var(--dp-radius-lg)",
        overflow: "hidden",
        background: "var(--dp-surface)",
        border: "1px solid var(--dp-border)",
        boxShadow: "var(--dp-shadow)",
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
        <defs>
          <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="var(--dp-border)" strokeWidth="1" opacity="0.5" />
          </pattern>
          <linearGradient id="mapglow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--dp-accent)" stopOpacity="0.15" />
            <stop offset="100%" stopColor="var(--dp-accent-2)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="var(--dp-surface-2)" />
        <rect width="400" height="300" fill="url(#grid)" />
        <rect width="400" height="300" fill="url(#mapglow)" />
        <path
          className="dp-route-track"
          d="M 50 240 Q 100 230 130 180 T 220 130 T 300 80 L 350 50"
        />
        {[
          { x: 50, y: 240, label: "M" },
          { x: 130, y: 180, label: "1" },
          { x: 220, y: 130, label: "2" },
          { x: 300, y: 80, label: "3" },
          { x: 350, y: 50, label: "M" },
        ].map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="11" fill="var(--dp-surface)" stroke="var(--dp-accent)" strokeWidth="2" />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--dp-accent)" fontFamily="JetBrains Mono">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      <div
        style={{
          position: "absolute",
          left: 16,
          bottom: 16,
          padding: "8px 12px",
          background: "color-mix(in srgb, var(--dp-surface) 92%, transparent)",
          backdropFilter: "blur(6px)",
          border: "1px solid var(--dp-border)",
          borderRadius: "var(--dp-radius-sm)",
          fontSize: 11,
          color: "var(--dp-fg-muted)",
        }}
        className="dp-mono dp-num"
      >
        Anita · 3 Stops · 1h 16m · 18.4 km
      </div>
    </div>
  );
}

/* ────────────────────── Icons ────────────────────── */

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Arrow({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}
function Sparkle({ size = 16, style }: { size?: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} style={style}>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M5.5 18.5l2-2M16.5 7.5l2-2" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}
function Pencil({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  );
}
function Close({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
function Search({ size = 14, style }: { size?: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} style={style}>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}
function MapPin({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12Z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}
function Route({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M6 17V9a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v0" />
    </svg>
  );
}

const ICONS = [
  { name: "calendar", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 9h18M8 3v4M16 3v4" /></svg> },
  { name: "map-pin", svg: <MapPin size={24} /> },
  { name: "route", svg: <Route size={24} /> },
  { name: "user", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 4-6 8-6s8 2 8 6" /></svg> },
  { name: "users", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><circle cx="9" cy="8" r="4" /><path d="M2 20c0-4 3-6 7-6s7 2 7 6" /><circle cx="17" cy="6" r="3" /><path d="M22 18c0-3-2-4-5-4" /></svg> },
  { name: "sparkles", svg: <Sparkle size={24} /> },
  { name: "search", svg: <Search size={24} /> },
  { name: "bell", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><path d="M6 8a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg> },
  { name: "check", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><path d="M4 12l5 5L20 6" /></svg> },
  { name: "alert", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><path d="M12 4 2 20h20L12 4Z" /><path d="M12 10v5M12 18v.5" /></svg> },
  { name: "sun", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></svg> },
  { name: "moon", svg: <svg width="24" height="24" viewBox="0 0 24 24" {...stroke}><path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10Z" /></svg> },
];
