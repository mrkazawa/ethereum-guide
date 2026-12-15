// Service worker: instant repeat visits and offline reading.
// CI replaces VERSION with the commit id, so each deploy gets its own cache.
// One cache = one deploy: a cached file is served as is and never swapped for a
// newer copy in the background (that mixed old and new modules and broke pages).
// A new deploy ships a new sw.js → new cache → the page reloads once (app.js).
const VERSION = '99d03820';
const PREFIX = 'ethereum-guide-'; // other sites on this origin keep their own caches
const CACHE = PREFIX + VERSION;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req); // exact URL: file URLs carry the deploy id (?v=)
    if (hit) return hit;
    // skip the HTTP cache so a file from an older deploy never enters this cache
    const res = await fetch(req, { cache: 'no-cache' }).catch(() => null);
    if (!res) return (req.mode === 'navigate' && await cache.match('./', { ignoreSearch: true })) || Response.error();
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  })());
});
