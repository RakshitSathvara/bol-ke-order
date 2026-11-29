import type { NextConfig } from "next";
import { parseEnv } from "./lib/env.schema";

// On Vercel, fail the deploy, not the demo, when a variable is missing. Anywhere
// else (a Docker build, a laptop) the app must build and start with no keys at
// all; a feature that needs a missing key says so when it is used.
if (process.env.VERCEL) parseEnv(process.env, { requireVendorKeys: true });

const isDev = process.env.NODE_ENV === "development";

// Our own origin only. No nonces, so pages can stay static; see the CSP guide
// in node_modules/next/dist/docs before tightening script-src.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "media-src 'self' blob:",
  // Dev only: the hot-reload socket.
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  // The microphone is allowed for our own origin and nothing else.
  {
    key: "Permissions-Policy",
    value: "microphone=(self), camera=(), geolocation=()",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // The Docker image (Dockerfile) runs the self-contained server this produces.
  // Vercel builds without it.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // There is no sign-in, so the front door is the shop's dashboard, and the
  // old sign-in pages lead to their site.
  async redirects() {
    return [
      { source: "/", destination: "/store", permanent: false },
      { source: "/store/login", destination: "/store", permanent: false },
      // The order page is the store's home now (Plan 03, step 6).
      { source: "/store/order", destination: "/store", permanent: false },
      { source: "/distributor/login", destination: "/distributor", permanent: false },
    ];
  },
};

export default nextConfig;
