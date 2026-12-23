/* Skylight: the weather as sound. No recordings: rain, wind, thunder and crickets are made from noise and tones, and follow the forecast. */
import { clamp, snowy } from './data.js';
let ac, out, rain, patter, wind, gust, cricket, on = false;
const loop = (buf, ...chain) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration); chain.reduce((a, b) => (a.connect(b), b), s).connect(out); return s; };
const filter = (type, f, q = .7) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }, gain = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; };
function build() {
  ac = new (window.AudioContext || window.webkitAudioContext)(); out = gain(0); const lim = ac.createDynamicsCompressor(); out.connect(lim); lim.connect(ac.destination);
  const n = ac.sampleRate * 5, white = ac.createBuffer(2, n, ac.sampleRate), drops = ac.createBuffer(2, n, ac.sampleRate), brown = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const a = white.getChannelData(c), d = drops.getChannelData(c), b = brown.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { a[i] = Math.random() * 2 - 1; y = (y + .02 * a[i]) / 1.02; b[i] = y * 3.4; } for (let k = 0; k < 900; k++) { const p = Math.floor(Math.random() * (n - 900)), f = 900 + Math.random() * 3800, v = Math.random() ** 3 * .5; for (let i = 0; i < 700; i++) d[p + i] += Math.sin(i * f * 6.283 / ac.sampleRate) * Math.exp(-i / 90) * v; } const e = 4000; for (let i = 0; i < e; i++) { const k = i / e; b[i] = b[i] * k + b[n - e + i] * (1 - k) * .5; } }
  rain = gain(); patter = gain(); wind = gain(); loop(white, filter('highpass', 700), filter('lowpass', 6200), rain); loop(drops, filter('lowpass', 5200), patter); gust = filter('bandpass', 320, .9); loop(brown, gust, wind);
  cricket = gain(); const osc = ac.createOscillator(), am = gain(.5), lfo = ac.createOscillator(), dep = gain(.5), slow = ac.createOscillator(), sd = gain(.5), am2 = gain(.5); osc.frequency.value = 4350; lfo.type = 'square'; lfo.frequency.value = 23; slow.type = 'square'; slow.frequency.value = .9; lfo.connect(dep); dep.connect(am.gain); slow.connect(sd); sd.connect(am2.gain); osc.connect(am); am.connect(am2); am2.connect(cricket); cricket.connect(out); [osc, lfo, slow].forEach(o => o.start());
}
export async function toggle(want = !on) { if (want && !ac) build(); if (!ac) return false; if (want) await ac.resume(); on = want; out.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, on ? .5 : .15); if (!on) setTimeout(() => { if (!on) ac.suspend(); }, 900); return on; }
export const playing = () => on;
let last = 0;
export function follow(v, night, ms) {
  if (!on || ms - last < 120) return; last = ms; const to = (p, x, s = .5) => p.setTargetAtTime(x, ac.currentTime, s), wet = v.c >= 51 && !snowy(v.c), r = wet ? clamp(Math.sqrt(Math.max(v.p, .15) / 8), .14) : 0, w = clamp((v.w - 3) / 55), sway = .5 + .5 * Math.sin(ms / 2300) * Math.sin(ms / 911);
  to(rain.gain, r * .34); to(patter.gain, r * .8); to(wind.gain, (.05 + w * 1.25) * (.55 + .6 * sway * clamp(v.g / 50))); to(gust.frequency, 190 + w * 420 + sway * 200 * clamp(v.g / 60)); to(cricket.gain, night && v.T > 13 && !wet ? .012 : 0, 1.5);
}
export function thunder() {
  if (!on) return; const t = ac.currentTime + .4 + Math.random() * 2.4, s = ac.createBufferSource(), n = ac.sampleRate * 4, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < n; i++) { y = (y + .03 * (Math.random() * 2 - 1)) / 1.03; d[i] = y * 9 * Math.exp(-i / ac.sampleRate * 1.3) * (.6 + .4 * Math.sin(i / 2600)); }
  s.buffer = b; const f = filter('lowpass', 210), g = gain(0); s.connect(f); f.connect(g); g.connect(out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.3, t + .08); s.start(t);
}
document.addEventListener('visibilitychange', () => { if (ac && on) document.hidden ? ac.suspend() : ac.resume(); });
