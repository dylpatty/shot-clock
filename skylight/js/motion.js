/* Skylight: movement. One small spring engine drives the sheets, the time dial and every press, so nothing starts or stops with a jerk
   and any movement can be caught and turned round half way, as on the phone itself. */
export const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const awake = new Set();
/* response: seconds for one swing. damping: 1 stops without passing the mark, less than 1 passes it a little. */
export class Spring {
  constructor(x = 0, on = null, response = .42, damping = .86) { this.x = this.to = x; this.v = 0; this.on = on; this.r = response; this.z = damping; this.end = null; }
  set(x) { this.x = this.to = x; this.v = 0; awake.delete(this); this.on?.(x); return this; }
  go(to, v = this.v, end = null) { this.to = to; this.v = v; this.end = end; if (reduced) { this.set(to); end?.(); } else awake.add(this); return this; }
  step(dt) { const w = 6.2832 / this.r, n = Math.max(1, Math.ceil(dt / .006)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-w * w * (this.x - this.to) - 2 * this.z * w * this.v) * h; this.x += this.v * h; } if (Math.abs(this.x - this.to) < 4e-4 && Math.abs(this.v) < 4e-3) { this.x = this.to; this.v = 0; awake.delete(this); this.on?.(this.x); const e = this.end; this.end = null; e?.(); } else this.on?.(this.x); }
}
export const tick = dt => { for (const s of [...awake]) s.step(dt); };
export const moving = () => awake.size > 0;

/* The sheets: they rise on a spring, follow the finger down, and the screen behind steps back a little */
const ui = document.getElementById('ui'), P = new Map();
export let veil = 0;   // how far the page is dimmed behind a sheet
function lay(d, p) { d.style.transform = 'translate3d(0,' + (p * 100).toFixed(3) + '%,0)'; const k = Math.max(0, Math.min(1, 1 - p)); d.style.setProperty('--p', k.toFixed(3)); if (d.classList.contains('sheet')) { veil = .46 * k; ui.style.transform = k > .001 ? 'scale(' + (1 - .055 * k).toFixed(4) + ')' : ''; ui.style.opacity = (1 - .35 * k).toFixed(3); } }
export function openSheet(d) { if (d.open && !P.get(d)?.leaving) return; const s = P.get(d) ?? new Spring(1, p => lay(d, p), .46, .88); P.set(d, s); s.leaving = false; if (!d.open) { s.set(1); d.showModal(); d.scrollTop = 0; } s.go(0); }
export function closeSheet(d, v = 0) { const s = P.get(d); if (!d.open) return; if (!s) return d.close(); s.leaving = true; s.r = .4; s.z = 1; s.go(1.02, Math.max(v, s.v), () => { if (s.leaving) { d.close(); lay(d, 1); ui.style.transform = ui.style.opacity = ''; } s.r = .46; s.z = .88; }); if (reduced) d.close(); }
export function sheet(d) {
  d.addEventListener('cancel', e => { e.preventDefault(); closeSheet(d); });
  d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) closeSheet(d); } if (e.target.closest('[data-close]')) closeSheet(d); });
  let a = null; const s = () => P.get(d);
  d.addEventListener('touchstart', e => { a = e.touches.length === 1 && !e.target.closest('input,[data-drag],.scroll') ? { y: e.touches[0].clientY, x: e.touches[0].clientX, on: false, h: d.offsetHeight, p: s()?.x ?? 0, l: [] } : null; }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (!a) return; const y = e.touches[0].clientY - a.y, x = Math.abs(e.touches[0].clientX - a.x); if (!a.on) { if (y < 0 || d.scrollTop > 0 || x > Math.abs(y)) { if (Math.abs(y) > 8 || x > 8) a = null; return; } if (y < 3) return; a.on = true; a.y += y; s()?.set(a.p); return void e.preventDefault(); }
    e.preventDefault(); a.l.push([e.timeStamp, y]); if (a.l.length > 5) a.l.shift(); s()?.set(y > 0 ? y / a.h : -.03 * (1 - Math.exp(y / 90)));
  }, { passive: false });
  const up = () => { if (!a?.on) return void (a = null); const l = a.l, q = l.length > 1 ? (l.at(-1)[1] - l[0][1]) / Math.max(8, l.at(-1)[0] - l[0][0]) : 0, p = s().x, v = q * 1000 / a.h; a = null; q > .45 || (p > .3 && q > -.2) ? closeSheet(d, v) : s().go(0, v); };
  d.addEventListener('touchend', up); d.addEventListener('touchcancel', up);
}

/* A number that changes like the wheels of a counter: each digit rolls to the next, and the wheels carry each other along */
export class Roll {
  constructor(e) { this.e = e; this.x = null; this.v = 0; this.t = null; }
  to(txt, dt, jump) {
    const n = Number(txt.replace('−', '-')); if (!Number.isFinite(n)) { this.x = null; if (this.t !== txt) this.e.textContent = this.t = txt; return; }
    if (this.x === null || jump || Math.abs(n - this.x) > 25) { this.x = n; this.v = 0; } else if (this.x !== n) { const w = 15, h = Math.min(dt, .05) / 4; for (let i = 0; i < 4; i++) { this.v += (-w * w * (this.x - n) - 2 * .92 * w * this.v) * h; this.x += this.v * h; } if (Math.abs(this.x - n) < .004 && Math.abs(this.v) < .05) { this.x = n; this.v = 0; } }
    if (this.x === n) { if (this.t !== txt) { this.e.textContent = this.t = txt; this.e.classList.remove('rolling'); this.c = null; this.e.style.width = ''; } return; }
    const a = Math.floor(this.x), f = this.x - a, k = f * f * (3 - 2 * f), s = q => (q < 0 ? '−' : '') + Math.abs(q), A = s(a), B = s(a + 1), N = Math.max(A.length, B.length); this.t = null;
    if (!this.c || this.c.length !== N) { this.e.classList.add('rolling'); this.e.innerHTML = '<span><b></b><b></b></span>'.repeat(N); this.c = [...this.e.children].map(q => ({ q, a: q.firstChild, b: q.lastChild })); this.w = {}; }
    this.c.forEach((c, i) => { const x = A[i - N + A.length] ?? '', y = B[i - N + B.length] ?? '', same = x === y, wx = this.wide(x), wy = this.wide(y); if (c.a._t !== x) c.a.textContent = c.a._t = x; if (c.b._t !== y) c.b.textContent = c.b._t = y; c.q.style.width = (wx + (wy - wx) * k).toFixed(2) + 'px'; const p = same ? 0 : k; c.a.style.transform = 'translate3d(0,' + (-p * 44).toFixed(2) + '%,0) scale(' + (1 - .14 * p).toFixed(3) + ')'; c.a.style.opacity = same ? 1 : ((1 - p) ** 1.7).toFixed(3); c.b.style.transform = 'translate3d(0,' + ((1 - p) * 44).toFixed(2) + '%,0) scale(' + (.86 + .14 * p).toFixed(3) + ')'; c.b.style.opacity = same ? 0 : (p ** 1.4).toFixed(3); });
  }
  wide(ch) { if (!ch) return 0; return this.w[ch] ??= (() => { const m = document.createElement('span'); m.style.cssText = 'position:absolute;visibility:hidden'; m.textContent = ch; this.e.append(m); const w = m.getBoundingClientRect().width / (this.e.parentNode.getBoundingClientRect().width / this.e.parentNode.offsetWidth || 1); m.remove(); return w; })(); }
}

/* Light where the finger touches glass */
document.addEventListener('pointerdown', e => {
  if (reduced) return; const g = e.target.closest?.('.card,.orb,.bub,#dock,.wide-btn,.city .go,.chip,.alert,.done'); if (!g) return; const t = g.classList.contains('bub') ? g.querySelector('.orb') : g, r = t.getBoundingClientRect(), i = document.createElement('i'), d = Math.max(150, Math.min(340, Math.max(r.width, r.height) * 1.3)); i.className = 'shine'; const w = document.createElement('i'); w.className = 'shines'; w.append(i); i.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px'; t.append(w);
  const a = i.animate([{ opacity: 0, transform: 'scale(.35)' }, { opacity: 1, transform: 'scale(.8)', offset: .22 }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 850, easing: 'cubic-bezier(.2,.7,.3,1)' }); a.onfinish = a.oncancel = () => w.remove();
}, { passive: true });

/* Words that change fade through each other */
export function swap(e, s) { if (e._s === s) return; const first = e._s === undefined; e._s = s; if (first || reduced || document.hidden) { e.textContent = s; return; } e._a?.cancel(); const a = e._a = e.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(5px)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' }); a.onfinish = () => { e.textContent = e._s; a.cancel(); e._a = e.animate([{ opacity: 0, filter: 'blur(5px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 320, easing: 'ease-out' }); }; }
document.addEventListener('touchstart', () => {}, { passive: true });   // lets a press show on an iPhone
