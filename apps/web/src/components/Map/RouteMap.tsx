"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapMarker = {
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
  /** 0 = home, 1..n = stop order */
  index?: number;
  color?: string;
  isHome?: boolean;
  terminId?: string;
};

export type MapSegment = {
  /** GeoJSON coordinates: [[lng, lat], ...] */
  coordinates: [number, number][];
  durationSec?: number;
  distanceM?: number;
};

export type MapTour = {
  id: string;
  name?: string;
  initials?: string;
  color: string;
  markers: MapMarker[];
  segments?: MapSegment[];
  totalDurationSec?: number;
  totalDistanceM?: number;
  /** Tour ist noch im Entwurf (nicht freigegeben) → gestrichelte Linie */
  draft?: boolean;
};

const TILE_LIGHT = {
  url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png",
  labels:
    "https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
};
const TILE_DARK = {
  url: "https://{s}.basemaps.cartocdn.com/rastertiles/dark_nolabels/{z}/{x}/{y}{r}.png",
  labels:
    "https://{s}.basemaps.cartocdn.com/rastertiles/dark_only_labels/{z}/{x}/{y}{r}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
};

export function RouteMap({
  tours,
  height = 480,
  focusedTourId,
  highlightTerminId,
}: {
  tours: MapTour[];
  height?: number;
  focusedTourId?: string | null;
  highlightTerminId?: string | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  // Vergrößerte SVG-Renderer-Padding: Default ist 0.1 (10 % Viewport), das
  // sorgt dafür, dass beim schnellen Ziehen Polylines aus der SVG fallen und
  // verschwinden bis das Pannen endet. Padding 2 = doppelte Viewport-Breite.
  const rendererRef = useRef<L.SVG | null>(null);
  // Damit fitBounds nur bei ECHTEM Tour-Wechsel feuert, nicht bei Re-Renders
  // mit gleichem Tour-Set (sonst springt die Map dem User unter der Hand weg).
  const fittedKeyRef = useRef<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      const t = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      setTheme(t);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    const tiles = theme === "dark" ? TILE_DARK : TILE_LIGHT;
    if (baseLayerRef.current) mapRef.current.removeLayer(baseLayerRef.current);
    if (labelLayerRef.current) mapRef.current.removeLayer(labelLayerRef.current);
    baseLayerRef.current = L.tileLayer(tiles.url, {
      attribution: tiles.attribution,
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(mapRef.current);
    labelLayerRef.current = L.tileLayer(tiles.labels, {
      subdomains: "abcd",
      maxZoom: 19,
      pane: "shadowPane",
    }).addTo(mapRef.current);
  }, [theme]);

  useEffect(() => {
    if (!containerRef.current) return;
    const allMarkers = tours.flatMap((t) => t.markers);
    if (allMarkers.length === 0) return;
    const bounds = L.latLngBounds(allMarkers.map((m) => [m.lat, m.lng]));

    if (!mapRef.current) {
      // Großes SVG-Renderer-Padding: verhindert dass Polylines beim Ziehen
      // verschwinden, wenn der Pan über den Default-Buffer hinausgeht.
      rendererRef.current = L.svg({ padding: 2 });
      mapRef.current = L.map(containerRef.current, {
        zoomControl: false,
        scrollWheelZoom: true,
        attributionControl: false,
        // Renderer als Map-Default — Polylines erben es automatisch.
        renderer: rendererRef.current,
      });
      // WICHTIG: Center+Zoom MÜSSEN gesetzt sein BEVOR die erste Polyline
      // hinzugefügt wird — sonst wirft der SVG-Renderer
      // „Set map center and zoom first". Wenn Bounds vorhanden sind,
      // direkt fitten; sonst sinnvoller Default (Berlin).
      if (bounds.isValid()) {
        mapRef.current.fitBounds(bounds, { padding: [60, 60] });
      } else {
        mapRef.current.setView([52.52, 13.405], 11);
      }
      L.control.zoom({ position: "bottomright" }).addTo(mapRef.current);
      L.control
        .attribution({ position: "bottomleft", prefix: false })
        .addTo(mapRef.current);

      const tiles = theme === "dark" ? TILE_DARK : TILE_LIGHT;
      baseLayerRef.current = L.tileLayer(tiles.url, {
        attribution: tiles.attribution,
        subdomains: "abcd",
        maxZoom: 19,
      }).addTo(mapRef.current);
      labelLayerRef.current = L.tileLayer(tiles.labels, {
        subdomains: "abcd",
        maxZoom: 19,
        pane: "shadowPane",
      }).addTo(mapRef.current);
    }

    const map = mapRef.current;
    map.eachLayer((layer) => {
      if (
        layer instanceof L.Marker ||
        layer instanceof L.Polyline ||
        layer instanceof L.CircleMarker
      ) {
        map.removeLayer(layer);
      }
    });

    for (const tour of tours) {
      const isFocused = !focusedTourId || tour.id === focusedTourId;
      const opacity = isFocused ? 1 : 0.18;
      const sortedMarkers = [...tour.markers].sort(
        (a, b) => (a.index ?? 0) - (b.index ?? 0),
      );

      if (tour.segments && tour.segments.length > 0) {
        for (const seg of tour.segments) {
          if (seg.coordinates.length < 2) continue;
          const latlngs = seg.coordinates.map(
            ([lng, lat]) => [lat, lng] as [number, number],
          );
          if (isFocused) {
            L.polyline(latlngs, {
              color: tour.color,
              weight: 9,
              opacity: 0.15,
              lineJoin: "round",
              lineCap: "round",
              renderer: rendererRef.current ?? undefined,
            }).addTo(map);
          }
          const polyline = L.polyline(latlngs, {
            color: tour.color,
            weight: isFocused ? 4 : 2.5,
            opacity: opacity * 0.95,
            lineJoin: "round",
            lineCap: "round",
            className: tour.draft
              ? "abp-route abp-route-draft"
              : isFocused
                ? "abp-route abp-route-animated"
                : "abp-route",
            // Entwurf: gestrichelt (visuelle Trennung von freigegebenen Touren)
            ...(tour.draft ? { dashArray: "8 6" } : {}),
            renderer: rendererRef.current ?? undefined,
          }).addTo(map);
          if (seg.durationSec != null && seg.distanceM != null) {
            const min = Math.round(seg.durationSec / 60);
            const km = (seg.distanceM / 1000).toFixed(1);
            polyline.bindTooltip(`${min} min · ${km} km`, {
              sticky: true,
              direction: "top",
              opacity: 0.95,
              className: "abp-tooltip",
            });
          }
        }
      }

      for (const m of sortedMarkers) {
        const isHighlight =
          highlightTerminId != null && m.terminId === highlightTerminId;
        const icon = createMarkerIcon(m, tour.color, isFocused, isHighlight);
        const marker = L.marker([m.lat, m.lng], { icon, opacity }).addTo(map);
        marker.bindPopup(
          renderPopup({
            title: m.label,
            subtitle: m.sublabel,
            color: tour.color,
            isHome: m.isHome,
          }),
          { className: "abp-popup", offset: [0, -8] },
        );
      }
    }

    // Nur fitBounds wenn sich Tour-Set oder Focus wirklich geändert hat —
    // sonst springt die Map beim Highlight-Wechsel oder Theme-Toggle weg.
    // (Beim allerersten Erzeugen wurde oben bereits gefittet, deswegen den
    //  Initial-fitKey im Ref direkt mitsetzen.)
    const fitKey = `${focusedTourId ?? "all"}|${tours
      .map((t) => t.id)
      .join(",")}`;
    if (fittedKeyRef.current !== fitKey && bounds.isValid()) {
      fittedKeyRef.current = fitKey;
      map.fitBounds(bounds, { padding: [60, 60] });
    }
  }, [tours, focusedTourId, highlightTerminId, theme]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <>
      <style>{ABP_MAP_CSS}</style>
      <div
        ref={containerRef}
        style={{
          height,
          width: "100%",
          borderRadius: 12,
          overflow: "hidden",
          border: "1px solid var(--border)",
          background: "var(--surface-2)",
          position: "relative",
        }}
      />
    </>
  );
}

function createMarkerIcon(
  m: MapMarker,
  defaultColor: string,
  focused: boolean,
  highlighted: boolean,
): L.DivIcon {
  const color = m.color ?? defaultColor;
  const isHome = m.isHome;
  const idx = m.index ?? 0;
  const inner = isHome
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M3 12L12 3l9 9-2 0v8h-5v-6h-4v6H5v-8z"/></svg>`
    : String(idx);
  const size = focused ? (isHome ? 34 : 30) : 22;
  const ring = highlighted
    ? `box-shadow: 0 0 0 4px ${color}55, 0 2px 10px rgba(0,0,0,0.4);`
    : `box-shadow: 0 2px 6px rgba(0,0,0,0.25);`;
  const pulse = highlighted
    ? `<div class="abp-marker-pulse" style="--c:${color}"></div>`
    : "";

  const html = `
    <div class="abp-marker-wrap">
      ${pulse}
      <div class="abp-marker" style="
        width:${size}px;height:${size}px;
        background:${color};
        font-size:${isHome ? 14 : 12}px;
        ${ring}
      ">${inner}</div>
    </div>`;

  return L.divIcon({
    html,
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function renderPopup(opts: {
  title: string;
  subtitle?: string;
  color: string;
  isHome?: boolean;
}): string {
  const safe = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  return `<div class="abp-popup-inner">
    <div class="abp-popup-bar" style="background:${opts.color}"></div>
    <div class="abp-popup-body">
      <div class="abp-popup-title">${opts.isHome ? "🏠 " : ""}${safe(opts.title)}</div>
      ${opts.subtitle ? `<div class="abp-popup-sub">${safe(opts.subtitle)}</div>` : ""}
    </div>
  </div>`;
}

const ABP_MAP_CSS = `
.leaflet-container { font: inherit; }
.leaflet-control-zoom a {
  background: var(--surface) !important;
  color: var(--fg) !important;
  border-color: var(--border) !important;
}
.leaflet-control-zoom a:hover { background: var(--surface-2) !important; }
.leaflet-control-attribution {
  background: rgba(255,255,255,0.6) !important;
  color: var(--fg-subtle) !important;
  font-size: 10px !important;
  padding: 2px 6px !important;
}
[data-theme="dark"] .leaflet-control-attribution {
  background: rgba(15,33,40,0.7) !important;
}
.leaflet-control-attribution a { color: var(--fg-muted) !important; }

.abp-marker-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.abp-marker {
  border-radius: 50%;
  color: white;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #fff;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  position: relative;
  z-index: 2;
  transition: transform 0.15s ease;
}
[data-theme="dark"] .abp-marker { border-color: #0f2128; }
.abp-marker:hover { transform: scale(1.12); }

.abp-marker-pulse {
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: var(--c, #1f8aa0);
  opacity: 0.35;
  animation: abp-pulse 1.6s ease-out infinite;
  z-index: 1;
}
@keyframes abp-pulse {
  0% { transform: scale(0.7); opacity: 0.6; }
  100% { transform: scale(2); opacity: 0; }
}

.abp-route-animated {
  stroke-dasharray: 4 8;
  animation: abp-march 24s linear infinite;
}
@keyframes abp-march {
  to { stroke-dashoffset: -240; }
}

.abp-tooltip {
  background: var(--surface) !important;
  color: var(--fg) !important;
  border: 1px solid var(--border) !important;
  border-radius: 6px !important;
  padding: 4px 8px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  box-shadow: 0 4px 12px rgba(0,0,0,0.15) !important;
}
.abp-tooltip::before { display: none !important; }

.abp-popup .leaflet-popup-content-wrapper,
.leaflet-popup.abp-popup .leaflet-popup-content-wrapper {
  background: var(--surface);
  color: var(--fg);
  border-radius: 10px;
  padding: 0;
  border: 1px solid var(--border);
  box-shadow: 0 8px 24px rgba(0,0,0,0.18);
  overflow: hidden;
}
.abp-popup .leaflet-popup-content {
  margin: 0;
  min-width: 200px;
}
.abp-popup .leaflet-popup-tip {
  background: var(--surface);
}
.abp-popup-inner {
  display: flex;
}
.abp-popup-bar {
  width: 4px;
  flex-shrink: 0;
}
.abp-popup-body {
  padding: 10px 12px;
  flex: 1;
  min-width: 0;
}
.abp-popup-title {
  font-weight: 600;
  font-size: 13px;
  color: var(--fg);
  line-height: 1.3;
}
.abp-popup-sub {
  font-size: 11px;
  color: var(--fg-muted);
  margin-top: 2px;
  line-height: 1.4;
}
`;
