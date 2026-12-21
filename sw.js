/* Full Court's service worker: the Home Screen app opens at once, and still opens without a connection.
   - The page itself comes from the network first, so a new build always arrives; with no answer in 4 seconds (or no
     connection) the last copy opens instead.
   - The scripts, styles and icons have the build in their address (?v=...), so a copy never goes stale: they come from
     here first, and each new build's copies replace the old ones.
   - Live data is never kept here: the app keeps its own copies of the slow-changing feeds (core.js) and says how old
     the scores on screen are. */
const PAGE = 'fc-page-v1', ASSETS = 'fc-assets-v1';
const home = () => new URL('./', self.registration.scope).href;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keep = new Set([PAGE, ASSETS]);
  for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') e.respondWith(page(req));
  else if (url.search.includes('v=') && /\.(js|css|png|webmanifest)$/.test(url.pathname)) e.respondWith(asset(req, url));
});

async function page(req) {
  const cache = await caches.open(PAGE);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
    if (r.ok) cache.put(home(), r.clone());
    return r;
  });
  const kept = await cache.match(home());
  if (!kept) return net;
  // A slow network gets 4 seconds, then the last copy opens (the fetch carries on and saves the new page for next time)
  return Promise.race([net.catch(() => kept), new Promise(ok => setTimeout(() => ok(kept), 4000))]);
}

async function asset(req, url) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) {
    // An older build's copy of the same file goes
    for (const k of await cache.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) cache.delete(k); }
    cache.put(req, r.clone());
  }
  return r;
}
