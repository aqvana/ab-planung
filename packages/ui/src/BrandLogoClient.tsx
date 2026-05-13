"use client";

import { useState, type CSSProperties } from "react";
import { BrandMark } from "./BrandMark";

/**
 * BrandLogo (Client-Component): rendert das Original-Logo aus /logo.png mit
 * abgerundeten Ecken. Wenn die Datei fehlt → SVG-Fallback (BrandMark).
 *
 * MUSS Client-Component sein, weil wir mit onError den Fallback steuern.
 * Sobald die User-PNG unter `apps/web/public/logo.png` liegt, übernimmt sie.
 */
export function BrandLogo({
  size = 36,
  style,
}: {
  size?: number;
  style?: CSSProperties;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      style={{
        display: "inline-block",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: Math.round(size * 0.22),
        overflow: "hidden",
        position: "relative",
        background:
          "linear-gradient(135deg, var(--accent, #1f8aa0) 0%, var(--accent-2, #2da678) 100%)",
        ...style,
      }}
    >
      {!imgFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/logo.png"
          alt="Einsatzplanung"
          width={size}
          height={size}
          onError={() => setImgFailed(true)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
      )}
      {imgFailed && (
        <BrandMark
          size={size}
          style={{ position: "absolute", inset: 0 }}
        />
      )}
    </span>
  );
}
