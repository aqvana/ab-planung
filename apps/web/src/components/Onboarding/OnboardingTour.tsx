"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { useOnboarding } from "./OnboardingProvider";
import type { Placement } from "./steps";

const SPOT_PADDING = 8;
const TOOLTIP_GAP = 14;
const TOOLTIP_W = 340;

/** Anchor-Rect ist immer in VIEWPORT-Koordinaten (matching position:fixed-Overlay). */
type Rect = { top: number; left: number; width: number; height: number };

export function OnboardingTour() {
  const { step, stepIndex, totalSteps, next, prev, skipForever } = useOnboarding();
  const [anchorRect, setAnchorRect] = useState<Rect | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [tick, setTick] = useState(0);

  // Anchor-Rect berechnen — mit Retry, falls Element noch nicht im DOM ist
  // (z.B. weil wir gerade auf die Zielseite navigiert sind).
  useLayoutEffect(() => {
    setRetryCount(0);
  }, [step?.key]);

  useEffect(() => {
    if (!step) return;
    if (!step.anchor || step.placement === "center") {
      setAnchorRect(null);
      return;
    }
    const el = document.querySelector(step.anchor) as HTMLElement | null;
    if (el) {
      // Viewport-Koordinaten — passend zum fixed-positionierten Overlay.
      const r = el.getBoundingClientRect();
      // Bei zu großen Elementen (z.B. ganze Sidebar): nur in Viewport sichtbarer
      // Bereich highlighten, sonst frisst der Frame den halben Screen.
      const clampedTop = Math.max(0, r.top);
      const clampedLeft = Math.max(0, r.left);
      const clampedBottom = Math.min(window.innerHeight, r.bottom);
      const clampedRight = Math.min(window.innerWidth, r.right);
      setAnchorRect({
        top: clampedTop,
        left: clampedLeft,
        width: Math.max(0, clampedRight - clampedLeft),
        height: Math.max(0, clampedBottom - clampedTop),
      });
      // Sicherstellen, dass Anker sichtbar ist
      if (r.top < 0 || r.bottom > window.innerHeight) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    // Retry — Element kommt evtl. nach Navigation in den DOM
    if (retryCount < 12) {
      const t = window.setTimeout(() => setRetryCount((c) => c + 1), 200);
      return () => window.clearTimeout(t);
    }
    setAnchorRect(null); // Fallback: zentriert anzeigen
  }, [step, retryCount, tick]);

  // Reposition bei resize/scroll — wir lassen das Rect via tick neu berechnen.
  useEffect(() => {
    if (!step?.anchor) return;
    const fn = () => setTick((t) => t + 1);
    window.addEventListener("resize", fn);
    window.addEventListener("scroll", fn, true);
    return () => {
      window.removeEventListener("resize", fn);
      window.removeEventListener("scroll", fn, true);
    };
  }, [step]);

  if (!step) return null;

  const centered = step.placement === "center" || !anchorRect;
  const tooltipPos = centered ? null : computeTooltipPos(anchorRect, step.placement ?? "bottom");
  const isLast = stepIndex >= totalSteps - 1;

  // 4 Frame-Rectangles um den Anker bauen. Dadurch bleibt der Anker
  // GARANTIERT komplett unverdeckt — keine clip-path-Browser-Bugs,
  // kein backdrop-filter im Highlight-Bereich.
  const frame = anchorRect
    ? buildFrame(anchorRect, SPOT_PADDING)
    : null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        pointerEvents: "none",
      }}
    >
      {/* Frame-Overlay (4 Rechtecke um den Anker) ODER Vollflächen-Dim wenn kein Anker */}
      {frame ? (
        <>
          <DimRect rect={frame.top} onClick={skipForever} />
          <DimRect rect={frame.bottom} onClick={skipForever} />
          <DimRect rect={frame.left} onClick={skipForever} />
          <DimRect rect={frame.right} onClick={skipForever} />
        </>
      ) : (
        <div
          onClick={() => {
            /* clicks fallen durch — Skip nur über Button */
          }}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(8, 21, 26, 0.65)",
            backdropFilter: "blur(3px)",
            WebkitBackdropFilter: "blur(3px)",
            pointerEvents: "auto",
          }}
        />
      )}

      {/* Spot-Border um den Anker — KEIN background, nur Outline + Glow */}
      {anchorRect && (
        <div
          style={{
            position: "absolute",
            top: anchorRect.top - SPOT_PADDING,
            left: anchorRect.left - SPOT_PADDING,
            width: anchorRect.width + SPOT_PADDING * 2,
            height: anchorRect.height + SPOT_PADDING * 2,
            border: "2px solid var(--accent)",
            borderRadius: "var(--radius)",
            boxShadow:
              "0 0 0 2px rgba(255,255,255,0.45), 0 0 32px rgba(19, 123, 145, 0.6)",
            pointerEvents: "none",
            transition: "all .2s ease",
            background: "transparent",
          }}
        />
      )}

      {/* Tooltip */}
      <div
        style={{
          position: "absolute",
          width: TOOLTIP_W,
          maxWidth: "calc(100vw - 24px)",
          top: centered
            ? "50%"
            : (tooltipPos?.top ?? window.innerHeight / 2),
          left: centered
            ? "50%"
            : (tooltipPos?.left ?? window.innerWidth / 2),
          transform: centered
            ? "translate(-50%, -50%)"
            : "translate(0, 0)",
          pointerEvents: "auto",
          background: "var(--surface)",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "0 20px 48px rgba(8, 21, 26, .55), 0 0 0 1px var(--accent-soft)",
          padding: 22,
          color: "var(--fg)",
          animation: "abp-tour-pop .25s ease",
        }}
      >
        <style>{`
          @keyframes abp-tour-pop {
            from { opacity: 0; transform: ${centered ? "translate(-50%, calc(-50% + 8px))" : "translateY(8px)"}; }
            to { opacity: 1; transform: ${centered ? "translate(-50%, -50%)" : "translateY(0)"}; }
          }
        `}</style>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <span
            className="font-mono"
            style={{
              fontSize: 10,
              letterSpacing: ".1em",
              color: "var(--fg-subtle)",
            }}
          >
            {String(stepIndex + 1).padStart(2, "0")} / {String(totalSteps).padStart(2, "0")}
          </span>
          <div
            style={{
              flex: 1,
              height: 2,
              background: "var(--surface-2)",
              borderRadius: 999,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${((stepIndex + 1) / totalSteps) * 100}%`,
                background: "var(--accent-gradient)",
                transition: "width .25s ease",
              }}
            />
          </div>
          <button
            type="button"
            onClick={skipForever}
            className="btn-ghost btn-sm"
            style={{ padding: "0 6px", height: 22, fontSize: 11 }}
            title="Tour beenden"
          >
            ✕
          </button>
        </div>

        <h3
          className="font-display"
          style={{
            fontSize: 18,
            fontWeight: 600,
            color: "var(--fg)",
            margin: "0 0 6px",
            letterSpacing: "-0.02em",
          }}
        >
          {step.title}
        </h3>
        <p
          style={{
            fontSize: 13.5,
            color: "var(--fg-muted)",
            lineHeight: 1.55,
            margin: "0 0 16px",
          }}
        >
          {step.body}
        </p>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={skipForever}
            className="btn-ghost btn-sm"
            style={{ fontSize: 12 }}
          >
            Tour überspringen
          </button>
          <div style={{ display: "flex", gap: 6 }}>
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={prev}
                className="btn-secondary btn-sm"
              >
                Zurück
              </button>
            )}
            <button
              type="button"
              onClick={next}
              className="btn-primary btn-sm"
            >
              {isLast ? (step.ctaLabel ?? "Fertig") : (step.ctaLabel ?? "Weiter →")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Ein einzelnes Dim-Rechteck (eine der 4 Seiten des Frames). */
function DimRect({
  rect,
  onClick,
}: {
  rect: Rect;
  onClick: () => void;
}) {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return (
    <div
      onClick={onClick}
      style={{
        position: "absolute",
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        background: "rgba(8, 21, 26, 0.62)",
        backdropFilter: "blur(3px)",
        WebkitBackdropFilter: "blur(3px)",
        pointerEvents: "auto",
      }}
    />
  );
}

/**
 * Baut 4 Rechtecke (oben, unten, links, rechts) die das Anker-Element
 * frame-artig umschließen. So bleibt der Anker komplett unverdeckt.
 */
function buildFrame(
  rect: Rect,
  pad: number,
): { top: Rect; bottom: Rect; left: Rect; right: Rect } {
  if (typeof window === "undefined") {
    return {
      top: { top: 0, left: 0, width: 0, height: 0 },
      bottom: { top: 0, left: 0, width: 0, height: 0 },
      left: { top: 0, left: 0, width: 0, height: 0 },
      right: { top: 0, left: 0, width: 0, height: 0 },
    };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const hiTop = Math.max(0, rect.top - pad);
  const hiLeft = Math.max(0, rect.left - pad);
  const hiBottom = Math.min(vh, rect.top + rect.height + pad);
  const hiRight = Math.min(vw, rect.left + rect.width + pad);

  return {
    top: { top: 0, left: 0, width: vw, height: hiTop },
    bottom: { top: hiBottom, left: 0, width: vw, height: Math.max(0, vh - hiBottom) },
    left: { top: hiTop, left: 0, width: hiLeft, height: hiBottom - hiTop },
    right: {
      top: hiTop,
      left: hiRight,
      width: Math.max(0, vw - hiRight),
      height: hiBottom - hiTop,
    },
  };
}

function computeTooltipPos(
  rect: Rect | null,
  placement: Placement,
): { top: number; left: number } | null {
  if (!rect) return null;
  if (typeof window === "undefined") return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let top = rect.top;
  let left = rect.left;
  const tooltipH = 220; // Schätzung
  const tooltipW = TOOLTIP_W;

  switch (placement) {
    case "top":
      top = rect.top - tooltipH - TOOLTIP_GAP;
      left = rect.left + rect.width / 2 - tooltipW / 2;
      break;
    case "bottom":
      top = rect.top + rect.height + TOOLTIP_GAP;
      left = rect.left + rect.width / 2 - tooltipW / 2;
      break;
    case "left":
      top = rect.top + rect.height / 2 - tooltipH / 2;
      left = rect.left - tooltipW - TOOLTIP_GAP;
      break;
    case "right":
      top = rect.top + rect.height / 2 - tooltipH / 2;
      left = rect.left + rect.width + TOOLTIP_GAP;
      break;
    default:
      break;
  }

  // Clamp innerhalb Viewport (viewport-Koordinaten, kein scrollY/X mehr).
  const minTop = 12;
  const maxTop = vh - 24 - tooltipH;
  const minLeft = 12;
  const maxLeft = vw - 12 - tooltipW;
  top = Math.max(minTop, Math.min(top, maxTop));
  left = Math.max(minLeft, Math.min(left, maxLeft));

  return { top, left };
}
