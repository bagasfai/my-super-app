import type { NextConfig } from "next";

// Local dev only. On Vercel, vercel.json routes /api/v1 to the Go service before this rewrite runs.
const API_URL = process.env.API_URL ?? "http://localhost:8080";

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
  // Routes were Indonesian before; old bookmarks and installed shortcuts still land on the right page.
  async redirects() {
    const moved: [string, string][] = [
      ["anggaran", "budget"], ["tagihan", "bills"], ["tabungan", "savings"], ["laporan", "reports"],
      ["pensiun", "retirement"], ["atur", "settings"], ["kategori", "category"],
    ];
    return moved.map(([from, to]) => ({ source: `/${from}`, destination: `/${to}`, permanent: true }));
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};

export default nextConfig;
