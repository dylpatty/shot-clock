/* Skylight: the maps. Radar is what fell in the last two hours (RainViewer). The other layers are the forecast for the next
   two days, asked for on a grid over the part of the map in view (Open-Meteo) and drawn as a smooth field. */
import { S, clamp, mix, now, deg, spd, rainN, heat, glance } from './data.js';
const $ = id => document.getElementById(id), CDN = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl';
let M, W, layer = 'radar', frames = [], timer = null, grid = null, asked = 0, at = 0, raf = 0, tag = 0, field = document.createElement('canvas'), pins = [], ready = null;
field.width = 144; field.height = 162; const NX = 8, NY = 9;
const ramp = (st, x) => { let i = 0; while (i < st.length - 2 && st[i + 1][0] < x) i++; const [a, p] = st[i], [b, q] = st[i + 1], k = clamp((x - a) / (b - a)); return p.map((v, j) => mix(v, q[j], k)); };
const RAIN = [[0, [80, 160, 255, 0]], [.15, [90, 170, 255, 60]], [1, [60, 140, 255, 165]], [4, [90, 90, 245, 200]], [10, [190, 70, 220, 215]], [25, [255, 80, 110, 230]]];
const LAYERS = {
  radar: { n: 'Radar', key: 'Rain and snow, last 2 hours', css: '#88ddee,#0099cc,#005588,#ffee00,#ff4400,#ff77ff', ends: ['Light', 'Heavy'] },
  p: { n: 'Rain', v: 'precipitation', f: x => ramp(RAIN, x), key: () => 'Rain in an hour, ' + S.units.p, css: '#5aaaff,#3c8cff,#5a5af5,#be46dc,#ff506e', ends: () => [rainN(.2), rainN(25)], say: x => (x >= .1 ? rainN(x) : '') },
  T: { n: 'Temp', v: 'temperature_2m', f: x => [...heat(x), 165], key: 'Temperature', css: '#8f7bff,#5b8cff,#58c4ff,#5fe0d8,#a6e66f,#ffd84a,#ff9d3c,#ff5a4a', ends: () => [deg(-25), deg(33)], say: deg },
  w: { n: 'Wind', v: 'wind_speed_10m', f: x => ramp([[0, [60, 90, 190, 60]], [15, [60, 150, 230, 110]], [30, [70, 210, 180, 140]], [50, [250, 210, 80, 165]], [80, [255, 90, 80, 190]]], x), key: () => 'Wind, ' + S.units.w, css: '#3c5abe,#3c96e6,#46d2b4,#fad250,#ff5a50', ends: () => ['0', String(spd(80))], say: x => String(spd(x)) },
  cl: { n: 'Cloud', v: 'cloud_cover', f: x => [225, 233, 250, x * 1.7], key: 'Cloud cover', css: '#1a2748,#dfe7f8', ends: ['Clear', 'Overcast'], say: () => '' },
  aq: { n: 'Air', v: 'us_aqi', f: x => ramp([[0, [80, 210, 120, 110]], [50, [150, 220, 90, 130]], [100, [255, 215, 70, 155]], [150, [255, 150, 60, 175]], [200, [255, 85, 75, 190]], [300, [165, 80, 205, 205]]], x), key: 'Air quality, US index', css: '#50d278,#ffd746,#ff963c,#ff554b,#a550cd', ends: ['0', '300'], say: x => String(Math.round(x)) },
};
const val = x => (typeof x === 'function' ? x() : x);
const script = () => ready ??= new Promise((ok, no) => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: CDN + '.css', crossOrigin: 'anonymous', integrity: 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK' }), s = Object.assign(document.createElement('script'), { src: CDN + '.js', crossOrigin: 'anonymous', integrity: 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL' }); s.onload = ok; s.onerror = () => { ready = null; no(new Error('no map library')); }; document.head.append(l, s); });

// The base map (OpenFreeMap: free, no key) in Skylight's own night blue
const STYLE = 'https://tiles.openfreemap.org/styles/dark';
function tint(M) { const set = (l, k, v) => { try { M.setPaintProperty(l.id, k, v); } catch { /* a layer without that property */ } }; for (const l of M.getStyle().layers) { const w = /water/.test(l.id); if (l.type === 'background') set(l, 'background-color', '#1a2752'); else if (l.type === 'fill') set(l, 'fill-color', w ? '#0a1230' : /building/.test(l.id) ? '#22315f' : '#1e2c5a'); else if (l.type === 'line') set(l, 'line-color', w ? '#0a1230' : /bound/.test(l.id) ? '#6f82bd' : '#2e3e76'); else if (l.type === 'symbol') { set(l, 'text-color', '#dfe7fb'); set(l, 'text-halo-color', '#0c1534'); } } }
// A picture of the map for the radar card: drawn once, then the map is let go
const kept = new Map(); export async function still(p, w, h) {
  const k = [p.lat, p.lon, w, h].join(); if (kept.has(k)) return kept.get(k); await script(); const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:' + w + 'px;height:' + h + 'px'; document.body.append(e);
  const m = new maplibregl.Map({ container: e, style: STYLE, center: [p.lon, p.lat], zoom: 5, interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(3, devicePixelRatio || 1), canvasContextAttributes: { preserveDrawingBuffer: true } });
  try { await new Promise((ok, no) => { m.once('load', () => { tint(m); for (const l of m.getStyle().layers) if (l.type === 'symbol' && !/^place_(city|town)/.test(l.id)) m.setLayoutProperty(l.id, 'visibility', 'none'); m.once('idle', ok); }); setTimeout(() => no(new Error('the map took too long')), 20000); }); const u = m.getCanvas().toDataURL('image/jpeg', .9); kept.set(k, u); return u; } finally { m.remove(); e.remove(); }
}

export async function open(w, places, here) {
  W = w; await script(); const c = [here.lon, here.lat]; chips(); legend();
  if (!M) {
    M = new maplibregl.Map({ container: 'map', style: STYLE, center: c, zoom: 5.6, minZoom: 2.5, maxZoom: 11, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: true });
    M.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '<a href="https://www.rainviewer.com/">RainViewer</a>, <a href="https://open-meteo.com/">Open-Meteo</a>' }), 'bottom-right'); M.touchZoomRotate.disableRotation(); M.keyboard.disableRotation();
    M.on('error', e => console.warn('Skylight map:', e.error?.message)); await new Promise((ok, no) => { M.once('load', ok); setTimeout(() => no(new Error('the map took too long')), 20000); }).catch(e => { M.remove(); M = null; throw e; });
    tint(M);
    M.on('moveend', () => { if (layer !== 'radar') ask(); }); M.on('move', () => { if (raf) clear(); });
  } else { M.resize(); M.jumpTo({ center: c, zoom: 5.6 }); }
  mark(places); await pick(layer);
}
export function close() { play(false); cancelAnimationFrame(raf); raf = 0; }

function mark(places) { for (const p of pins) p.remove(); pins = []; glance(places).then(g => { if (!$('mapbox').open) return; pins = places.map((p, i) => { const e = document.createElement('div'); e.className = 'pin'; e.textContent = deg(g[i].T); e.title = p.name; return new maplibregl.Marker({ element: e }).setLngLat([p.lon, p.lat]).addTo(M); }); }).catch(() => {}); }
const chips = () => { $('layers').innerHTML = Object.entries(LAYERS).map(([k, l]) => '<button class="chip' + (k === layer ? ' on' : '') + '" data-l="' + k + '" aria-pressed="' + (k === layer) + '">' + l.n + '</button>').join(''); };
const legend = () => { const l = LAYERS[layer], [a, b] = val(l.ends); $('legend').innerHTML = val(l.key) + '<i style="background:linear-gradient(90deg,' + l.css + ')"></i><span><b>' + a + '</b><b>' + b + '</b></span>'; };
$('layers').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) pick(b.dataset.l); });
const top = () => M.getStyle().layers.find(l => l.type === 'symbol')?.id;

async function pick(k) {
  layer = k; chips(); legend(); play(false); cancelAnimationFrame(raf); raf = 0; clear(); const T = $('mTime'); if (M.getLayer('field')) M.setLayoutProperty('field', 'visibility', k === 'radar' ? 'none' : 'visible');
  if (k === 'radar') { await radar(); T.max = Math.max(0, frames.length - 1); T.value = T.max; seek(+T.value); }
  else { for (const f of frames) if (M.getLayer(f.id)) M.setPaintProperty(f.id, 'raster-opacity', 0); T.max = 47; T.value = 0; at = 0; seek(0); await ask(true); if (k === 'w') stream(); }
}
async function radar() {
  if (frames.length && now() - frames.at(-1).t < 900) return; const r = await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json(); if (!/^https:\/\/[a-z0-9.-]+\.rainviewer\.com$/.test(r.host)) return;
  for (const f of frames) { if (M.getLayer(f.id)) M.removeLayer(f.id); if (M.getSource(f.id)) M.removeSource(f.id); }
  frames = r.radar.past.concat(r.radar.nowcast || []).filter(f => /^\/[\w/]+$/.test(f.path)).map(f => ({ t: f.time, id: 'r' + f.time, url: r.host + f.path + '/512/{z}/{x}/{y}/2/1_1.png' })); const b = top();
  for (const f of frames) { M.addSource(f.id, { type: 'raster', tiles: [f.url], tileSize: 256, maxzoom: 7 }); M.addLayer({ id: f.id, type: 'raster', source: f.id, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0 } }, b); }
}

/* the forecast on a grid: rows are even on the map, so the picture needs no bending */
const my = l => Math.asinh(Math.tan(l * Math.PI / 180)), ly = y => Math.atan(Math.sinh(y)) * 180 / Math.PI;
async function ask(force) {
  const b = M.getBounds(), z = LAYERS[layer], w0 = b.getWest(), e0 = b.getEast(), s0 = my(Math.max(-80, b.getSouth())), n0 = my(Math.min(80, b.getNorth())); const set = layer === 'aq' ? 'aq' : 'wx';
  if (!force && grid && grid.set === set && w0 >= grid.w && e0 <= grid.e && s0 >= grid.s && n0 <= grid.n && (e0 - w0) * 2.6 > grid.e - grid.w) return; if (force && grid?.set === set && w0 >= grid.w && e0 <= grid.e && s0 >= grid.s && n0 <= grid.n) { paint(); return; }
  const wait = asked + 1500 - performance.now(), me = ++tag; if (wait > 0) await new Promise(r => setTimeout(r, wait)); if (me !== tag || !$('mapbox').open || layer === 'radar') return; asked = performance.now();
  const px = (e0 - w0) * .22, py = (n0 - s0) * .16, g = { set, w: w0 - px, e: e0 + px, s: s0 - py, n: n0 + py }, la = [], lo = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { la.push(ly(mix(g.n, g.s, j / (NY - 1))).toFixed(2)); lo.push((((mix(g.w, g.e, i / (NX - 1)) + 540) % 360 + 360) % 360 - 180).toFixed(2)); }
  try {
    const r = await (await fetch((set === 'aq' ? 'https://air-quality-api.open-meteo.com/v1/air-quality?hourly=us_aqi' : 'https://api.open-meteo.com/v1/forecast?hourly=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m') + '&latitude=' + la + '&longitude=' + lo + '&forecast_hours=49&timeformat=unixtime')).json(); if (!Array.isArray(r)) throw new Error(r.reason || 'no grid');
    if (me !== tag || !$('mapbox').open) return; g.t0 = r[0].hourly.time[0]; g.h = r.map(x => x.hourly); grid = g; paint();
  } catch (e) { console.warn('Skylight map:', e.message); $('mWhen').textContent = 'No data'; }
}
const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function table(name, hr) { const h = clamp(hr + 1, 0, 48), i = Math.floor(h), k = h - i; return grid.h.map(x => { const a = x[name]?.[i] ?? 0, b = x[name]?.[Math.min(48, i + 1)] ?? a; return mix(a, b, k); }); }
function sample(tb, x, y) { const X = clamp(x, 0, .9999) * (NX - 1), Y = clamp(y, 0, .9999) * (NY - 1), i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, q = (a, b) => tb[clamp(b, 0, NY - 1) * NX + clamp(a, 0, NX - 1)], r = n => cr(q(i - 1, n), q(i, n), q(i + 1, n), q(i + 2, n), u); return cr(r(j - 1), r(j), r(j + 1), r(j + 2), v); }
function paint() {
  if (!grid || layer === 'radar' || !!(layer === 'aq') !== (grid.set === 'aq')) return; const l = LAYERS[layer], tb = table(l.v, at), c = field.getContext('2d'), w = field.width, h = field.height, im = c.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = l.f(Math.max(layer === 'T' ? -99 : 0, sample(tb, x / (w - 1), y / (h - 1)))), k = (y * w + x) * 4; im.data[k] = p[0]; im.data[k + 1] = p[1]; im.data[k + 2] = p[2]; im.data[k + 3] = p[3]; } c.putImageData(im, 0, 0);
  const co = [[grid.w, ly(grid.n)], [grid.e, ly(grid.n)], [grid.e, ly(grid.s)], [grid.w, ly(grid.s)]], s = M.getSource('field'); if (!s) { M.addSource('field', { type: 'canvas', canvas: field, coordinates: co, animate: false }); M.addLayer({ id: 'field', type: 'raster', source: 'field', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, top()); } else { s.setCoordinates(co); s.play(); s.pause(); M.triggerRepaint(); }
  if (layer !== 'w') numbers(tb, l);
}
const pt = (i, j) => M.project([mix(grid.w, grid.e, i), ly(mix(grid.n, grid.s, j))]);
function cv() { const e = $('stream'), r = Math.min(2, devicePixelRatio || 1), w = e.clientWidth, h = e.clientHeight; if (e.width !== Math.round(w * r)) { e.width = Math.round(w * r); e.height = Math.round(h * r); } const c = e.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); return { c, w, h }; }
const clear = () => { const { c, w, h } = cv(); c.clearRect(0, 0, w, h); };
function numbers(tb, l) { clear(); if (!l.say || M.isMoving()) return; const { c } = cv(); c.font = '600 15px -apple-system,system-ui,sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round'; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const s = l.say(tb[j * NX + i]); if (!s) continue; const p = pt(i / (NX - 1), j / (NY - 1)); c.strokeStyle = 'rgba(10,18,48,.75)'; c.strokeText(s, p.x, p.y); c.fillStyle = '#fff'; c.fillText(s, p.x, p.y); } }

/* wind as streams of light */
function stream() {
  const N = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 900, P = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), l: Math.random() })); let last = performance.now(), hr = -1, sp, dr;
  const f = ms => { if (layer !== 'w' || !$('mapbox').open) { raf = 0; return; } raf = requestAnimationFrame(f); const dt = Math.min(.05, (ms - last) / 1000); last = ms; if (!grid || grid.set !== 'wx' || M.isMoving()) return; const { c, w, h } = cv(); c.globalCompositeOperation = 'destination-in'; c.fillStyle = 'rgba(0,0,0,' + Math.pow(.05, dt * 1.7).toFixed(3) + ')'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; c.lineWidth = 1.5; c.lineCap = 'round';
    if (hr !== at + grid.t0) { hr = at + grid.t0; const s = table('wind_speed_10m', at), d = grid.h.map(x => x.wind_direction_10m?.[Math.round(at) + 1] ?? 0); sp = s.map((v, i) => v * Math.sin((d[i] + 180) * Math.PI / 180)); dr = s.map((v, i) => -v * Math.cos((d[i] + 180) * Math.PI / 180)); }
    const a = pt(0, 0), b = pt(1, 1), gw = b.x - a.x, gh = b.y - a.y; for (const p of P) { const gx = (p.x * w - a.x) / gw, gy = (p.y * h - a.y) / gh, u = sample(sp, gx, gy), v = sample(dr, gx, gy), x = p.x * w, y = p.y * h, X = x + u * dt * 2.6, Y = y + v * dt * 2.6; c.strokeStyle = 'rgba(255,255,255,' + clamp(.28 + Math.hypot(u, v) / 70, 0, .95).toFixed(2) + ')'; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); p.x = X / w; p.y = Y / h; p.l += dt * .4; if (p.l > 1 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) { p.x = Math.random(); p.y = Math.random(); p.l = 0; } } };
  raf = requestAnimationFrame(f);
}

/* time */
function seek(i) {
  if (layer === 'radar') { const n = Math.round(i); frames.forEach((f, k) => M.getLayer(f.id) && M.setPaintProperty(f.id, 'raster-opacity', k === n ? .82 : 0)); const f = frames[n]; $('mWhen').textContent = f ? (n === frames.length - 1 ? 'Latest' : Math.round((now() - f.t) / 60) + ' min ago') : 'No radar'; }
  else { at = i; const t = Math.floor(now() / 3600) * 3600 + i * 3600; $('mWhen').textContent = i < .5 ? 'Now' : W.weekday(t, true) + ' ' + W.clock(Math.round(t / 3600) * 3600, false); if (grid) paint(); }
}
$('mTime').addEventListener('input', e => { play(false); seek(+e.target.value); });
function play(on) { clearInterval(timer); timer = null; $('mPlayI').setAttribute('d', on ? 'M4.5 3h4v14h-4zM11.5 3h4v14h-4z' : 'M5 2.6v14.8L17.4 10z'); $('mPlay').setAttribute('aria-label', on ? 'Pause' : 'Play'); if (!on) return; const T = $('mTime'); let hold = 0; timer = setInterval(() => { const m = +T.max; if (+T.value >= m) { if (hold++ < 3) return; hold = 0; T.value = 0; } else T.value = +T.value + 1; seek(+T.value); }, layer === 'radar' ? 280 : 340); }
$('mPlay').addEventListener('click', () => play(!timer));
