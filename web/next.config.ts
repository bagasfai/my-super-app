import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:8080";
if (process.env.VERCEL && !process.env.API_URL) {
  throw new Error("Set API_URL in the Vercel project (the Go API's https URL) before building.");
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  devIndicators: { position: "top-left" },
  partialPrefetching: true,
  // The browser only ever talks to this origin; Next forwards /api to Go.
  // One origin means the session cookie is first-party and there is no CORS to configure.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
