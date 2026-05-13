"use client";

import dynamic from "next/dynamic";
import type { MapTour } from "./RouteMap";

const RouteMap = dynamic(() => import("./RouteMap").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: 520,
        width: "100%",
        borderRadius: 12,
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--fg-subtle)",
        fontSize: 14,
      }}
    >
      Karte wird geladen …
    </div>
  ),
});

export function RouteMapClient({
  tours,
  height,
  focusedTourId,
  highlightTerminId,
}: {
  tours: MapTour[];
  height?: number;
  focusedTourId?: string | null;
  highlightTerminId?: string | null;
}) {
  return (
    <RouteMap
      tours={tours}
      height={height}
      focusedTourId={focusedTourId}
      highlightTerminId={highlightTerminId}
    />
  );
}

export type { MapTour };
