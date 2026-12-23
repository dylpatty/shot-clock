/* Skylight: the time scroller. The finger moves an empty strip, with the phone's own momentum; this canvas draws what is under the needle.
   Four lanes share one clock: conditions, temperature, rain and snow, wind. The hours near the needle swell as they pass. */
import { S, clamp, mix, sst, now, deg, spd, heat, heavens, kind } from './data.js';
export const PX = 18, H = 218;
const ICON = 59, TT = 72, TB = 107, PB = 131, PH = 18, WB = 152, WH = 15, LAB = 166, RAIN = '116,192,255', IMG = new Map();
let glyph = null; export const use = g => (glyph = g);
function image(k, night) { const id = k + (night ? 'n' : ''); let i = IMG.get(id); if (!i) { i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none">' + glyph(k, night) + '</svg>'); IMG.set(id, i); } return i; }
export class Dial {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.D = null; this.born = 0; }
  set(W, end, fresh) {
    const h = W.h, n = Math.round((end - W.t0) / 3600), a = []; this.W = W; this.n = n; this.t0 = W.t0;
    for (let i = 0; i <= n; i++) { const q = W.t0 + i * 3600, l = W.local(q + 30).getUTCHours(), m = (h.T[i] + h.T[Math.min(i + 1, W.n - 1)]) / 2, k = Math.min(i + 1, W.n - 1); a.push({ t: q, l, y: m, c: heat(m), p: clamp(Math.sqrt(h.p[k] / 9)), pop: h.pop[k] / 100, sn: h.sn[k] > .05, w: h.w[i], g: h.g[i], d: h.d[i], k: kind(h.c[k]), e: heavens(W, q).sun.el, day: l === 0 ? W.weekday(q + 9, true) : null, lab: S.units.h === 24 ? String(l).padStart(2, '0') : (l % 12 || 12) + (l < 12 ? ' AM' : ' PM') }); }
    this.D = a; if (fresh) { this.born = 0; this.R = null; } this.face = getComputedStyle(document.body).fontFamily; this.key = '';
  }
  draw(s, v, ms, live) {   // s: hours from the start, v: the weather at the needle
    const { cv, c, D } = this; if (!D) return; const w = cv.clientWidth, r = Math.min(3, devicePixelRatio || 1); if (!w) return; if (!this.born) this.born = ms; const age = (ms - this.born) / 1000, nowS = (now() - this.t0) / 3600, key = [s.toFixed(3), w, Math.round(nowS * 30), age < 2.4 || this.busy ? ms : 0, v.T.toFixed(1)].join(); if (key === this.key) return; this.key = key;
    if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); } c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, H);
    const mid = w / 2, i0 = Math.max(0, Math.floor(s - mid / PX) - 1), i1 = Math.min(this.n, Math.ceil(s + mid / PX) + 1), X = i => { const d = (i - s) * PX; return mid + d + 3.5 * Math.tanh(d / 20); }, near = x => Math.exp(-(((x - mid) / 30) ** 2)), grow = x => { const q = clamp((age - Math.abs(x - mid) / 520) / .75); return q >= 1 ? 1 : 1 - Math.exp(-6 * q) * Math.cos(7 * q); };
    // the scale fits the hours in view, and breathes as they change
    let lo = 1e9, hi = -1e9, gm = 24; for (let i = i0; i < i1; i++) { const d = Math.abs((i + .5 - s) * PX) / mid; if (d > 1.05) continue; lo = Math.min(lo, D[i].y); hi = Math.max(hi, D[i].y); gm = Math.max(gm, D[i].g); } const sp = Math.max(7, hi - lo) + 1, go = [(lo + hi) / 2 - sp / 2, sp, gm * 1.04], dt = clamp((ms - (this.ms ?? ms)) / 1000, 0, .1); this.ms = ms; if (!this.R) this.R = go; this.busy = false; this.R = this.R.map((x, i) => { const d = (go[i] - x) * (1 - Math.exp(-dt * 7)); if (Math.abs(go[i] - x) > .02) this.busy = true; return x + d; }); const [L0, L1, G0] = this.R, Ty = v => clamp(.20 + .80 * (v - L0) / L1, .08, 1.06);
    const rr = (x, y, W, h, k) => { c.beginPath(); c.roundRect(x, y, W, h, Math.min(k, W / 2, Math.max(0, h / 2))); c.fill(); };
    c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    for (let i = i0; i < i1; i++) {
      const o = D[i], x = X(i + .5), m = near(x), G = grow(x), past = i + 1 <= nowS ? .5 : 1, bw = PX - 7 + 4.5 * m, h = (TB - TT) * Ty(o.y) * G * (1 + .05 * m), al = (.52 + .48 * m) * past, y = TB - h, q = c.createLinearGradient(0, y, 0, TB); q.addColorStop(0, 'rgba(' + o.c + ',' + al.toFixed(2) + ')'); q.addColorStop(1, 'rgba(' + o.c + ',' + (al * .28).toFixed(2) + ')'); c.fillStyle = q; rr(x - bw / 2, y, bw, h, 4.5);
      // rain: the pale bar is the chance, the solid bar the amount
      const col = o.sn ? '255,255,255' : RAIN; if (o.pop > .1) { c.fillStyle = 'rgba(' + col + ',' + (.20 * past + .06 * m).toFixed(2) + ')'; rr(x - bw / 2, PB - PH * o.pop * G, bw, PH * o.pop * G, 3.5); } if (o.p > .06) { c.fillStyle = 'rgba(' + col + ',' + ((.72 + .28 * m) * past).toFixed(2) + ')'; const ph = Math.max(3, PH * o.p) * G; rr(x - bw / 2, PB - ph, bw, ph, 3.5); }
      c.fillStyle = 'rgba(255,255,255,.13)'; rr(x - bw / 2, PB + .5, bw, 1, .5);
    }
    // wind: a line, and its gusts as a haze above it
    const line = f => { for (let i = i0; i <= i1; i++) { const x = X(i), y = WB - WH * f(D[i]) / G0 * grow(x); if (i === i0) c.moveTo(x, y); else { const a = X(i - 1), b = WB - WH * f(D[i - 1]) / G0 * grow(a), k = (a + x) / 2; c.bezierCurveTo(k, b, k, y, x, y); } } };
    c.beginPath(); line(o => o.g); c.lineTo(X(i1), WB); c.lineTo(X(i0), WB); c.closePath(); c.fillStyle = 'rgba(190,226,240,.17)'; c.fill(); c.beginPath(); line(o => o.w); c.strokeStyle = 'rgba(214,240,248,.92)'; c.lineWidth = 1.8; c.stroke();
    // conditions, hours and days
    const nx = X(nowS); for (let i = i0; i < i1; i++) {
      const o = D[i], x = X(i + .5), m = near(x); if (o.l % 3 === 1 || (i === i0 && false)) { const z = 19 + 6 * m, im = image(o.k, o.e < -1); if (im.complete && im.naturalWidth) { c.globalAlpha = (i + 1 <= nowS ? .55 : .92) + .08 * m; c.drawImage(im, x - z / 2, ICON - z / 2 - m, z, z); c.globalAlpha = 1; } else this.key = '';
        const a = (o.d + 180) * Math.PI / 180, y = WB - WH * mix(o.w, D[i + 1].w, .5) / G0 * grow(x); c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -5); c.lineTo(3.6, 3.6); c.lineTo(0, 1.6); c.lineTo(-3.6, 3.6); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.restore(); }
      if (o.day) { c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(X(i) - .5, TT - 4, 1, WB - TT + 4); }
      if (o.l % 3 === 0) { const lx = X(i), hide = clamp((Math.abs(lx - nx) - 24) / 10); if (hide > 0) { c.globalAlpha = hide * (o.day ? 1 : .68 + .32 * near(lx)); c.fillStyle = '#fff'; c.font = (o.day ? '700 12.5px ' : '500 11.5px ') + this.face; c.fillText(o.day ?? o.lab, lx, LAB); c.globalAlpha = 1; } }
    }
    if (nx > -30 && nx < w + 30) { c.fillStyle = '#fff'; c.font = '700 12.5px ' + this.face; c.fillText('Now', nx, LAB); if (!live) { c.setLineDash([1.5, 4]); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(nx, TT - 2); c.lineTo(nx, WB); c.stroke(); c.setLineDash([]); } }
    // both ends melt away; the values at the needle stand in the free space on the left
    c.globalCompositeOperation = 'destination-out'; let g = c.createLinearGradient(0, 0, 100, 0); g.addColorStop(0, '#000'); g.addColorStop(.68, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, 0, 100, LAB - 13); g = c.createLinearGradient(0, 0, 44, 0); g.addColorStop(.2, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, LAB - 13, 44, 20); g = c.createLinearGradient(w, 0, w - 46, 0); g.addColorStop(.12, '#000'); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(w - 46, 0, 46, H); c.globalCompositeOperation = 'source-over';
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '600 17px ' + this.face; c.fillText(deg(v.T), 17, 96); c.font = '600 12px ' + this.face; c.fillStyle = v.sn > .05 ? '#fff' : '#93d3ff'; c.fillText(Math.round(v.pop) + '%', 17, 127); c.fillStyle = '#d6f0f8'; c.fillText(spd(v.w) + ' ' + S.units.w, 17, 149);
    g = c.createLinearGradient(0, TT - 6, 0, WB + 3); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,.35)'); c.fillStyle = g; c.shadowColor = 'rgba(8,16,40,.55)'; c.shadowBlur = 4; rr(mid - 1, TT - 6, 2, WB - TT + 9, 1); c.beginPath(); c.arc(mid, TT - 6, 3.4, 0, 6.29); c.fill(); c.shadowBlur = 0;
    // behind it all: the light of the day, warm at both ends, and the needle's own column
    c.globalCompositeOperation = 'destination-over'; g = c.createLinearGradient(mid - 10, 0, mid + 10, 0); c.fillStyle = 'rgba(255,255,255,.075)'; rr(mid - 13, TT - 6, 26, WB - TT + 9, 13);
    g = c.createLinearGradient(X(i0), 0, X(i1), 0); const W0 = X(i1) - X(i0); for (let i = i0; i <= i1; i++) { const e = D[i].e, d = sst(-5, 7, e), tw = Math.exp(-(((e - .5) / 8) ** 2)); g.addColorStop(clamp((X(i) - X(i0)) / W0), 'rgba(' + [mix(150, 255, tw), mix(200, 196, tw), mix(255, 160, tw)].map(Math.round) + ',' + (.17 * d + .05 * tw).toFixed(3) + ')'); } c.fillStyle = g; c.fillRect(0, 0, w, H); c.globalCompositeOperation = 'source-over';
  }
}
