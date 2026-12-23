/* Skylight's service worker: the app opens at once, and still opens without a connection (with the last forecast it saved).
   Its own files come from the network first, for 3 seconds, so a new version always arrives. Weather is never kept here. */
const NAME = 'skylight-app-v2', FILES = ['./', 'css/app.css', 'js/app.js', 'js/data.js', 'js/sky.js', 'js/sound.js', 'js/map.js', 'js/motion.js', 'js/dial.js', 'js/bubbles.js', 'data/stars.bin', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('skylight-app-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), key = e.request.mode === 'navigate' ? './' : e.request, had = await c.match(key), net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!had) return net; return Promise.race([net.catch(() => had), new Promise(ok => setTimeout(() => ok(had), 3000))]);
  })());
});
