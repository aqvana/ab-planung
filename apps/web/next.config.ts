import type { NextConfig } from "next";
import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";

// Root-.env laden (Monorepo: liegt zwei Ebenen über apps/web)
loadEnv({ path: resolve(import.meta.dirname, "..", "..", ".env") });

// In Production darf die Server-Action-Origin nicht hartkodiert sein.
// APP_URL aus der Umgebung (z.B. https://planung.example.de) wird als
// allowedOrigin akzeptiert; localhost bleibt für Dev erlaubt.
const allowedOrigins = ["localhost:4100"];
if (process.env.APP_URL) {
  try {
    const u = new URL(process.env.APP_URL);
    allowedOrigins.push(u.host);
  } catch {
    // Ungültiges APP_URL → ignorieren, fällt auf localhost zurück
  }
}

// Security-Headers: konservative CSP mit Whitelist für die Tile-Server,
// OSRM und Nominatim. In Production werden HSTS-Header zusätzlich auch
// auf Traefik-Ebene gesetzt (siehe docker/compose.prod.yml).
const isProd = process.env.NODE_ENV === "production";

const cspDirectives = [
  "default-src 'self'",
  // Next.js benötigt 'unsafe-inline' für Inline-Scripts/Styles + 'unsafe-eval'
  // für die Dev-Tools. In Prod könnten wir das auf Hashes umstellen, aber
  // der Aufwand lohnt für eine interne App nicht.
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com",
  "connect-src 'self' https://router.project-osrm.org https://nominatim.openstreetmap.org",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

if (isProd) {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  });
}

const config: NextConfig = {
  reactStrictMode: true,
  // Standalone-Output: Next packt einen minimalen Server in
  // .next/standalone/, der ohne node_modules im Container läuft.
  output: "standalone",
  transpilePackages: ["@abp/core", "@abp/ui", "@abp/prisma-registry", "@abp/prisma-tenant"],
  experimental: {
    serverActions: { allowedOrigins },
  },
  serverExternalPackages: ["@prisma/client", "argon2"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default config;
