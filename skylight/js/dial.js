/* Skylight: the time scroller. The finger moves an empty strip, with the phone's own momentum; this canvas draws what is under the needle.
   Four lanes share one clock: conditions, temperature as a line of light with its degrees, rain and snow as bars, and wind. What is near the needle swells as it passes. */
import { S, clamp, mix, now, deg, spd, heat, heavens, kind } from './data.js';
export const PX = 18, H = 218;
const ICON = 58, TT = 86, TB = 109, PB = 131, PH = 17, WB = 153, WH = 15, LAB = 168, RAIN = '116,192,255', IMG = new Map();
let glyph = null; export const use = g => (glyph = g);
function image(k, night) { const id = k + (night ? 'n' : ''); let i = IMG.get(id); if (!i) { i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none">' + glyph(k, night) + '</svg>'); IMG.set(id, i); } return i; }
export class Dial {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.D = null; this.born = 0; }
  set(W, end, fresh) {
    const h = W.h, n = Math.round((end - W.t0) / 3600), a = []; this.W = W; this.n = n; this.t0 = W.t0;
    for (let i = 0; i <= n; i++) { const q = W.t0 + i * 3600, l = W.local(q + 30).getUTCHours(), k = Math.min(i + 1, W.n - 1); a.push({ t: q, l, y: h.T[Math.min(i, W.n - 1)], c: heat(h.T[Math.min(i, W.n - 1)]), p: clamp(Math.sqrt(h.p[k] / 9)), pop: h.pop[k] / 100, sn: h.sn[k] > .05, w: h.w[i], g: h.g[i], d: h.d[i], k: kind(h.c[k]), e: heavens(W, q).sun.el, day: l === 0 ? W.weekday(q + 9, true) : null, lab: S.units.h === 24 ? String(l).padStart(2, '0') : (l % 12 || 12) + (l < 12 ? ' AM' : ' PM') }); }
    this.D = a; if (fresh) { this.born = 0; this.R = null; } this.face = getComputedStyle(document.body).fontFamily; this.key = '';
  }
  draw(s, v, ms, live) {   // s: hours from the start, v: the weather at the needle
    const { cv, c, D } = this; if (!D) return; const w = cv.clientWidth, r = Math.min(3, devicePixelRatio || 1); if (!w) return; if (!this.born) this.born = ms; const age = (ms - this.born) / 1000, nowS = (now() - this.t0) / 3600, key = [s.toFixed(3), w, Math.round(nowS * 30), age < 2.4 || this.busy ? ms : 0, v.T.toFixed(1)].join(); if (key === this.key) return; this.key = key;
    if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); } c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, H);
    const mid = w / 2, i0 = Math.max(0, Math.floor(s - mid / PX) - 1), i1 = Math.min(this.n, Math.ceil(s + mid / PX) + 1), X = i => { const d = (i - s) * PX; return mid + d + 3.5 * Math.tanh(d / 20); }, near = x => Math.exp(-(((x - mid) / 30) ** 2)), grow = x => { const q = clamp((age - Math.abs(x - mid) / 520) / .75); return q >= 1 ? 1 : 1 - Math.exp(-6 * q) * Math.cos(7 * q); };
    // the scale fits the hours in view, and breathes as they change
    let lo = 1e9, hi = -1e9, gm = 24; for (let i = i0; i <= i1; i++) { const d = Math.abs((i - s) * PX) / mid; if (d > 1.05) continue; lo = Math.min(lo, D[i].y); hi = Math.max(hi, D[i].y); gm = Math.max(gm, D[i].g); } const sp = Math.max(6, hi - lo), go = [(lo + hi) / 2 - sp / 2, sp, gm * 1.04], dt = clamp((ms - (this.ms ?? ms)) / 1000, 0, .1); this.ms = ms; if (!this.R) this.R = go; this.busy = false; this.R = this.R.map((x, i) => { const d = (go[i] - x) * (1 - Math.exp(-dt * 7)); if (Math.abs(go[i] - x) > .02) this.busy = true; return x + d; }); const [L0, L1, G0] = this.R, Ty = v => TB - (TB - TT) * clamp((v - L0) / L1, -.05, 1.05);
    const rr = (x, y, W, h, k) => { c.beginPath(); c.roundRect(x, y, W, h, Math.min(k, W / 2, Math.max(0, h / 2))); c.fill(); }, nx = X(nowS), rgb = (q, a) => 'rgba(' + q + ',' + a.toFixed(3) + ')';
    c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    // one curve through all hours, with no step at any of them and no swing past a value
    const curve = f => { const x = [], y = [], d = [], m = []; for (let i = i0; i <= i1; i++) { const q = X(i); x.push(q); y.push(f(D[i], grow(q))); } const n = x.length; for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i])); for (let i = 0; i < n; i++) m.push(!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); return { x, y, m }; };
    const line = ({ x, y, m }) => { c.moveTo(x[0], y[0]); for (let i = 1; i < x.length; i++) { const h = (x[i] - x[i - 1]) / 3; c.bezierCurveTo(x[i - 1] + h, y[i - 1] + m[i - 1] * h, x[i] - h, y[i] - m[i] * h, x[i], y[i]); } }, ty = (o, G) => TB + 6 - (TB + 6 - Ty(o.y)) * Math.min(1.1, G);
    // temperature: the glow under the line first, fading out downward, then the line in the colour of each hour
    const x0 = X(i0), W0 = X(i1) - x0, tint = (a, b) => { const g = c.createLinearGradient(x0, 0, x0 + W0, 0); for (let i = i0; i <= i1; i++) { const x = X(i); g.addColorStop(clamp((x - x0) / W0), rgb(D[i].c, x < nx - 1 ? a : b)); } return g; };
    const warm = curve(ty), wind = curve((o, G) => WB - WH * o.w / G0 * G); c.beginPath(); line(warm); c.lineTo(X(i1), 124); c.lineTo(x0, 124); c.closePath(); c.fillStyle = tint(.16, .46); c.fill(); let g = c.createLinearGradient(0, TT - 4, 0, 122); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, TT - 4, w, 44); c.globalCompositeOperation = 'source-over';
    c.beginPath(); line(warm); c.strokeStyle = tint(.42, 1); c.lineWidth = 2.9; c.stroke();
    // rain: the pale bar is the chance, the solid bar the amount
    for (let i = i0; i < i1; i++) {
      const o = D[i], x = X(i + .5), m = near(x), G = grow(x), past = i + 1 <= nowS ? .5 : 1, bw = PX - 7 + 3.5 * m, col = o.sn ? '255,255,255' : RAIN;
      if (o.pop > .1) { c.fillStyle = rgb(col, .22 * past + .06 * m); rr(x - bw / 2, PB - PH * o.pop * G, bw, PH * o.pop * G, 4); } if (o.p > .06) { c.fillStyle = rgb(col, (.78 + .22 * m) * past); const ph = Math.max(3, PH * o.p) * G; rr(x - bw / 2, PB - ph, bw, ph, 4); }
    }
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, PB + 1, w, .5);
    // wind: a line, and its gusts as a haze above it
    c.beginPath(); line(curve((o, G) => WB - WH * o.g / G0 * G)); c.lineTo(X(i1), WB); c.lineTo(x0, WB); c.closePath(); c.fillStyle = 'rgba(190,226,240,.16)'; c.fill(); c.beginPath(); line(wind); c.strokeStyle = 'rgba(214,240,248,.88)'; c.lineWidth = 1.7; c.stroke();
    // every third hour, one column: conditions, degrees, wind and the time
    for (let i = i0; i <= i1; i++) {
      const o = D[i], x = X(i), m = near(x), past = x < nx - 1; if (o.day) { c.fillStyle = 'rgba(255,255,255,.17)'; c.fillRect(x - .25, TT - 18, .5, WB - TT + 18); } if (o.l % 3) continue;
      const z = 20 + 5 * m, im = image(o.k, o.e < -1); if (im.complete && im.naturalWidth) { c.globalAlpha = past ? .5 : 1; c.drawImage(im, x - z / 2, ICON - z / 2, z, z); c.globalAlpha = 1; } else this.key = '';
      const far = clamp((Math.abs(x - mid) - 15) / 12); if (far > 0) { c.globalAlpha = far * (past ? .5 : 1) * clamp(grow(x)); c.fillStyle = '#fff'; c.font = '600 12px ' + this.face; const t = deg(o.y); c.fillText(t, x + 2.2, ty(o, grow(x)) - 7); c.globalAlpha = 1; }
      const a = (o.d + 180) * Math.PI / 180, y = WB - WH * o.w / G0 * grow(x); c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -5); c.lineTo(3.6, 3.6); c.lineTo(0, 1.6); c.lineTo(-3.6, 3.6); c.closePath(); c.fillStyle = '#fff'; c.globalAlpha = past ? .6 : 1; c.fill(); c.restore();
      const hide = clamp((Math.abs(x - nx) - 24) / 10); if (hide > 0) { c.globalAlpha = hide * (o.day ? 1 : (past ? .5 : .74) + .26 * m); c.fillStyle = '#fff'; c.font = (o.day ? '700 12.5px ' : '500 11.5px ') + this.face; c.fillText(o.day ?? o.lab, x, LAB); c.globalAlpha = 1; }
    }
    if (nx > -30 && nx < w + 30) { c.fillStyle = '#fff'; c.font = '700 12.5px ' + this.face; c.fillText('Now', nx, LAB); if (!live) { c.setLineDash([1.5, 4]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(nx, TT - 6); c.lineTo(nx, WB); c.stroke(); c.setLineDash([]); } }
    // both ends melt away; the values at the needle stand in the free space on the left
    c.globalCompositeOperation = 'destination-out'; g = c.createLinearGradient(0, 0, 104, 0); g.addColorStop(0, '#000'); g.addColorStop(.62, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, 0, 104, LAB - 13); g = c.createLinearGradient(0, 0, 44, 0); g.addColorStop(.2, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, LAB - 13, 44, 20); g = c.createLinearGradient(w, 0, w - 50, 0); g.addColorStop(.12, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(w - 50, 0, 50, H); c.globalCompositeOperation = 'source-over';
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '600 18px ' + this.face; c.fillText(deg(v.T), 18, 105); c.font = '600 12px ' + this.face; c.fillStyle = v.sn > .05 ? '#fff' : '#9ad6ff'; c.fillText(Math.round(v.pop) + '%', 18, 128); c.fillStyle = '#d6f0f8'; c.fillText(spd(v.w) + ' ' + S.units.w, 18, 151);
    // the needle, with a bead of light that rides on the line
    const i = clamp(Math.floor(s), i0, i1 - 1), j = i - i0, h = warm.x[j + 1] - warm.x[j], k = clamp((mid - warm.x[j]) / h), k2 = k * k, k3 = k2 * k, by = (2 * k3 - 3 * k2 + 1) * warm.y[j] + (k3 - 2 * k2 + k) * h * warm.m[j] + (3 * k2 - 2 * k3) * warm.y[j + 1] + (k3 - k2) * h * warm.m[j + 1], hc = D[k < .5 ? i : i + 1].c;
    g = c.createLinearGradient(0, TT - 14, 0, WB + 4); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.16, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,.28)'); c.fillStyle = g; rr(mid - .8, TT - 14, 1.6, WB - TT + 18, .8);
    g = c.createRadialGradient(mid, by, 0, mid, by, 17); g.addColorStop(0, rgb(hc, .85)); g.addColorStop(1, rgb(hc, 0)); c.fillStyle = g; c.fillRect(mid - 17, by - 17, 34, 34); c.fillStyle = '#fff'; c.beginPath(); c.arc(mid, by, 5.2, 0, 6.29); c.fill();
  }
}
