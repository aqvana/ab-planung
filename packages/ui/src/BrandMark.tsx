import type { SVGProps } from "react";

// BrandLogo wird separat aus BrandLogoClient exportiert (siehe index.ts),
// damit hier keine zirkuläre Import-Abhängigkeit entsteht.

/**
 * Einsatzplanung — BrandMark (SVG-Fallback wenn /logo.png fehlt).
 * Abgerundetes Quadrat im Signature-Gradient (Akzent → Akzent-2) mit zwei
 * weißen, ineinandergreifenden Händen — Alltagsbegleiter-Motiv.
 */
export function BrandMark({
  size = 32,
  ...props
}: { size?: number } & SVGProps<SVGSVGElement>) {
  const id = `ep-brand-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Einsatzplanung"
      role="img"
      {...props}
    >
      <defs>
        <linearGradient
          id={`${id}-bg`}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="var(--accent, #1f8aa0)" />
          <stop offset="1" stopColor="var(--accent-2, #2da678)" />
        </linearGradient>
      </defs>
      {/* Abgerundeter Hintergrund */}
      <rect
        x="0"
        y="0"
        width="64"
        height="64"
        rx="14"
        ry="14"
        fill={`url(#${id}-bg)`}
      />
      {/* Obere Hand — zeigt nach unten/links, umschließt die untere */}
      <path
        d="M 41 14
           C 50 14, 54 22, 49 31
           C 47 35, 44 37, 40 37
           C 35 37, 32 34, 32 30
           C 32 26, 35 24, 38 22
           C 41 20, 41 17, 41 14 Z"
        fill="#ffffff"
      />
      {/* Untere Hand — Spiegelung, zeigt nach oben/rechts */}
      <path
        d="M 23 50
           C 14 50, 10 42, 15 33
           C 17 29, 20 27, 24 27
           C 29 27, 32 30, 32 34
           C 32 38, 29 40, 26 42
           C 23 44, 23 47, 23 50 Z"
        fill="#ffffff"
      />
      {/* Subtle Daumen-Akzente für mehr Erkennbarkeit */}
      <path
        d="M 41 14 Q 44 11 47 14"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M 23 50 Q 20 53 17 50"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Wortmarke „Einsatzplanung" — Manrope 700.
 * Optional mit BrandMark links daneben.
 */
export function BrandWord({
  size = 18,
  showMark = false,
  markSize,
}: {
  size?: number;
  showMark?: boolean;
  markSize?: number;
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: showMark ? Math.round(size * 0.5) : 0,
        fontFamily: "var(--font-display, 'Manrope'), sans-serif",
        fontWeight: 700,
        letterSpacing: "-0.02em",
        fontSize: size,
        lineHeight: 1,
        color: "var(--fg)",
      }}
    >
      {showMark && <BrandMark size={markSize ?? Math.round(size * 1.6)} />}
      <span>Einsatzplanung</span>
    </span>
  );
}
