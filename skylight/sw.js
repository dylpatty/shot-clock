/* Skylight's service worker: the app opens from the phone itself, at once, with or without a connection.
   A new version is fetched whole, in the background, under a new name, and is there the next time the app opens. V changes with every version. Weather is never kept here. */
const V = '4a1f380584', NAME = 'skylight-app-' + V, LIB = 'skylight-lib', FILES = ['./', 'css/app.css', 'js/app.js', 'js/data.js', 'js/sky.js', 'js/sound.js', 'js/map.js', 'js/motion.js', 'js/dial.js', 'js/bubbles.js', 'data/stars.bin', 'manifest.webmanifest', 'icons/icon-192.png'];
const HERE = new URL(self.registration.scope), OURS = new Set(FILES.map(f => new URL(f, HERE).pathname));
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('skylight-') && k !== NAME && k !== LIB) await caches.delete(k); await self.clients.claim(); })()));
const first = async (name, key, req) => { const c = await caches.open(name), had = await c.match(key); if (had) return had; const r = await fetch(req); if (r.ok) c.put(key, r.clone()); return r; };
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (u.origin === HERE.origin) { const page = q.mode === 'navigate' && u.pathname.startsWith(HERE.pathname); if (page || OURS.has(u.pathname)) e.respondWith(first(NAME, page ? HERE.pathname : u.pathname, q)); }
  else if (/^https:\/\/cdn\.jsdelivr\.net\/npm\/maplibre-gl@[\d.]+\//.test(q.url) && q.mode === 'cors') e.respondWith(first(LIB, q.url, q));   // the map's own program: one fixed version, so the map opens fast after the first time
});
