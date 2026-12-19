// Service worker: lets the installed app open and show its last data with no signal.
// Pages and API reads go to the network first and fall back to the copy saved last time.
// Writes are never cached here; the app queues them itself (lib/outbox.ts).

const VERSION = "v2";
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const API = `api-${VERSION}`;
const SHELL = ["/", "/budget", "/wallet", "/bills", "/savings", "/reports", "/settings", "/category", "/retirement", "/login"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGES).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => undefined)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => ![STATIC, PAGES, API].includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-api") event.waitUntil(caches.delete(API));
});

function fromCache(res) {
  const headers = new Headers(res.headers);
  headers.set("X-Offline-Cache", "1");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// Keeps a cache from growing without end: RSC payloads get a new URL for each router state.
async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}

async function networkFirst(request, cacheName, key, fallbackKey) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok && res.type === "basic") cache.put(key, res.clone()).then(() => trim(cache, 120));
    return res;
  } catch {
    const hit = (await cache.match(key)) || (fallbackKey && (await cache.match(fallbackKey)));
    return hit ? fromCache(hit) : Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (path.startsWith("/api/")) {
    if (path === "/api/v1/healthz" || path.startsWith("/api/v1/auth/")) return;
    // Downloads and the calendar feed must always be fresh and never sit in the offline cache.
    if (path.startsWith("/api/v1/finance/export/") || path.startsWith("/api/v1/cal/")) return;
    event.respondWith(networkFirst(req, API, req.url));
    return;
  }
  if (path.startsWith("/_next/static/") || /\.(?:png|svg|ico|woff2?)$/.test(path)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, PAGES, path, "/"));
    return;
  }
  if (req.headers.get("RSC") === "1") {
    event.respondWith(networkFirst(req, PAGES, req.url));
  }
});
