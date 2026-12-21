/* What a game's play-by-play says beyond the box score, from the summary ESPN sends anyway: the shot chart (every shot
   where it was taken, live), how exciting the game was, and the plays that swung it. ui.js shows them in the game
   window; the rating also goes on finished games' cards. */
(() => {
'use strict';

const NBA = window.NBA, UI = NBA.ui;
const { esc } = NBA;

/* ---------- how exciting it was ---------- */
/* Every play moves ESPN's win chance; a tight game moves it all night. The rating adds up those swings, counts the 4th
   quarter and overtime twice, and puts it on a 1-10 scale (set on 44 games from December 2026: a 25-point win comes out
   under 3, a one-possession finish around 8 or 9). It says nothing about who won, so it's safe in spoiler mode */
const LABELS = [[9, 'Instant classic'], [7.5, 'Great game'], [5.5, 'Good game'], [3.5, 'Had its moments'], [0, 'One-sided']];
const memo = new WeakMap();
NBA.excite = s => {
  if (!s || !s.wp || s.wp.length < 60) return null;
  if (memo.has(s)) return memo.get(s);
  const per = new Map(s.plays.map(p => [p.id, p.period]));
  let sum = 0, late = 0, top = 4;
  for (let i = 1; i < s.wp.length; i++) {
    const d = Math.abs(s.wp[i].homeWinPercentage - s.wp[i - 1].homeWinPercentage), p = per.get(String(s.wp[i].playId)) || 0;
    if (!Number.isFinite(d)) continue;
    sum += d;
    if (p >= 4) late += d;
    top = Math.max(top, p);
  }
  const r = Math.round(Math.min(10, 1 + (sum + late) * .4 + (top > 4 ? .5 : 0)) * 10) / 10;
  const out = { r, label: LABELS.find(x => r >= x[0])[1] };
  memo.set(s, out);
  return out;
};
/* A finished game's rating by its id, from its play-by-play or as worked out on an earlier visit (kept 30 days), so the
   cards and Home's recap don't download a game's whole play-by-play again just for this */
const GX_KEY = 'nba.gx.v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(GX_KEY) || '{}') || {}; } catch (e) { saved = {}; }
NBA.rating = id => {
  const s = NBA.data('summary:' + id), e = s && s.state === 'post' && s.completed !== false ? NBA.excite(s) : null;
  if (e) {
    if (!saved[id] || saved[id][0] !== e.r) {
      saved[id] = [e.r, Date.now()];
      const keep = Object.entries(saved).filter(([, v]) => Date.now() - v[1] < 30 * 864e5).slice(-300);
      saved = Object.fromEntries(keep);
      try { localStorage.setItem(GX_KEY, JSON.stringify(saved)); } catch (x) { /* storage blocked: worked out again next time */ }
    }
    return e;
  }
  return saved[id] ? { r: saved[id][0], label: LABELS.find(x => saved[id][0] >= x[0])[1] } : null;
};
const FLAME = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M8.6 1.2c.4 2.3-.6 3.4-1.7 4.6C5.700 7.100 4.300 8.400 4.300 10.600a3.900 3.900 0 0 0 7.800 0c0-1.700-.8-2.900-1.500-3.900-.2.900-.6 1.500-1.300 1.900.3-2.900-.3-5.700-.7-7.400z" fill="currentColor"/></svg>';
// The badge on a finished game's card, once its summary is in: a flame and the number, lit from 7.5 up
UI.exciteBadge = g => {
  if (g.state !== 'post' || g.completed === false) return '';
  const e = NBA.rating(g.id);
  return e ? `<span class="gx${e.r >= 7.5 ? ' hot' : ''}" title="${esc(`Excitement ${e.r.toFixed(1)} of 10: ${e.label}`)}" aria-label="${esc(`Excitement ${e.r.toFixed(1)} of 10`)}">${FLAME}${e.r.toFixed(1)}</span>` : '';
};

/* ---------- the plays that swung it ---------- */
// The biggest moves in win chance, one per play, in the order they happened: { i (index into s.wp), play, d (home's
// change), v (home's chance after it) }
const turnMemo = new WeakMap();
NBA.turns = (s, n = 5) => {
  if (!s || !s.wp || s.wp.length < 20) return [];
  if (turnMemo.has(s)) return turnMemo.get(s);
  const pm = new Map(s.plays.map(p => [p.id, p])), all = [];
  for (let i = 1; i < s.wp.length; i++) {
    const play = pm.get(String(s.wp[i].playId)), v = s.wp[i].homeWinPercentage, d = v - s.wp[i - 1].homeWinPercentage;
    if (play && play.text && Math.abs(d) >= .05 && !/^end\b|timeout|enters the game/i.test(play.text)) all.push({ i, play, d, v });
  }
  const out = all.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, n).sort((a, b) => a.i - b.i);
  turnMemo.set(s, out);
  return out;
};
// Under the win chance chart: the rating (finals) and the turning points, numbered as on the chart
UI.turnsHtml = data => {
  const e = data.state === 'post' ? NBA.excite(data) : null, t = NBA.turns(data);
  const rate = e ? `<div class="gx-card"><span class="gx-n${e.r >= 7.5 ? ' hot' : ''}">${e.r.toFixed(1)}</span><div><b>${esc(e.label)}</b><small>Excitement out of 10, from how much the win chance swung</small></div></div>` : '';
  if (!t.length) return rate;
  const row = (x, k) => {
    const up = x.d > 0 ? data.home : data.away, pct = Math.round(Math.abs(x.d) * 100), now = Math.round((x.d > 0 ? x.v : 1 - x.v) * 100);
    return `<li><span class="trn-n">${k + 1}</span><div class="trn-t"><b>${esc(x.play.text)}</b><small>${NBA.perLabel(x.play.period)} ${esc(x.play.clock)}${x.play.away != null ? ` · ${esc(data.away.abbr)} ${esc(x.play.away)}, ${esc(data.home.abbr)} ${esc(x.play.home)}` : ''}</small></div>
      <span class="trn-d">${UI.logo(NBA.T(up.id).logo ? NBA.T(up.id) : up, 20)}<b>+${pct}%</b><small>to ${now}%</small></span></li>`;
  };
  return `${rate}<div class="trn-sec"><h3 class="bx-team">Turning points</h3><ol class="trn">${t.map(row).join('')}</ol><p class="note">The plays that moved the win chance most, numbered on the chart.</p></div>`;
};

/* ---------- the shot chart ---------- */
// ESPN gives a shot in feet: x across the court (0-50), y out from the rim. The rim is 5.25 feet from the baseline
const RIM = 5.25, H = 41;
const COURT = `<g class="ct"><rect x=".1" y=".1" width="49.800" height="${H + 6}" class="fl"/><rect x="17" y="0" width="16" height="19" class="pt"/><path d="M19 19a6 6 0 0 0 12 0"/><path d="M19 19a6 6 0 0 1 12 0" stroke-dasharray="1 1"/>
  <path d="M3 0V14.200A23.750 23.750 0 0 0 47 14.200V0"/><path d="M21 5.250a4 4 0 0 0 8 0"/><path d="M22 4h6"/><circle cx="25" cy="${RIM}" r=".75" class="rim"/></g>`;
const isThree = p => p.pts === 3 || /three point|3-pt/i.test(p.text);
// How the NBA usually shoots from each spot; a player or team well above it is green, below it red (3+ tries)
const ZONES = [['rim', 'At the rim', 66], ['paint', 'In the paint', 44], ['mid', 'Mid-range', 42], ['corner', 'Corner 3', 38], ['above', 'Other 3s', 35]];
function zoneOf(p) {
  const d = Math.hypot(p.x - 25, p.y), by = p.y + RIM;
  if (isThree(p)) return by <= 14.2 ? 'corner' : 'above';
  return d <= 4.5 ? 'rim' : by <= 19 && p.x >= 17 && p.x <= 33 ? 'paint' : 'mid';
}
const shotsOf = (data, teamId, who) => data.plays.filter(p => p.shot && p.x != null && p.teamId === teamId && (!who || p.who === who));
const nameOf = (data, id) => { for (const b of data.box) { const p = b.players.find(x => x.id === id); if (p) return p.name || p.full; } return ''; };

UI.paneShots = (d, data) => {
  const any = data.plays.some(p => p.shot && p.x != null);
  if (!any) return `<p class="empty">${data.state === 'pre' ? 'Every shot shows up here once the game tips off.' : "ESPN has no shot locations for this game."}</p>`;
  const [ca, ch] = NBA.tones(data.away, data.home), my = NBA.S.myTeam;
  // Opens on your team when it's playing
  if (d.shTeam == null) d.shTeam = data.home.id === my ? data.home.id : data.away.id;
  const who = d.shWho || '';
  const people = t => { const m = new Map(); shotsOf(data, t.id).forEach(p => { if (p.who) m.set(p.who, (m.get(p.who) || 0) + 1); }); return [...m].map(([id, n]) => ({ id, n, name: nameOf(data, id) })).filter(p => p.name).sort((a, b) => b.n - a.n); };
  const opts = t => `<optgroup label="${esc(t.name || t.abbr)}">${people(t).map(p => `<option value="${esc(p.id)}"${p.id === who ? ' selected' : ''}>${esc(p.name)} (${p.n})</option>`).join('')}</optgroup>`;
  const tm = t => NBA.T(t.id).logo ? NBA.T(t.id) : t;
  const panel = (t, tone) => {
    const list = shotsOf(data, t.id, who), made = list.filter(p => p.scoring);
    const sel = list.find(p => p.id === d.shSel) || (data.state === 'in' ? list[list.length - 1] : null);
    const dot = p => {
      const x = Math.max(.8, Math.min(49.2, p.x)), y = Math.min(H - .8, p.y + RIM), on = sel && sel.id === p.id;
      return (p.scoring ? `<circle class="mk" cx="${x}" cy="${y}" r="${on ? 1.150 : .8}"/>` : `<path class="ms" d="M${x - .6} ${y - .6}l1.200 1.200M${x + .6} ${y - .6}l-1.200 1.200"/>`) + (on ? `<circle class="sl" cx="${x}" cy="${y}" r="1.800"/>` : '');
    };
    // Misses first, so a make on the same spot stays visible on top
    const dots = [...list.filter(p => !p.scoring), ...made].map(dot).join('');
    const z = ZONES.map(([k, l, avg]) => {
      const zs = list.filter(p => zoneOf(p) === k), m = zs.filter(p => p.scoring).length, pct = zs.length ? Math.round(m / zs.length * 100) : null;
      const cls = zs.length >= 3 ? (pct >= avg + 5 ? ' up' : pct <= avg - 5 ? ' dn' : '') : '';
      return `<div class="sh-z${cls}"><b>${pct == null ? '–' : pct + '%'}</b><span>${l}</span><small>${m}-${zs.length}</small></div>`;
    }).join('');
    const threes = list.filter(isThree), m3 = threes.filter(p => p.scoring).length;
    const cap = sel ? `<b>${NBA.perLabel(sel.period)} ${esc(sel.clock)}</b> ${esc(sel.text)}` : `<span class="mut">Tap a shot to see it</span>`;
    return `<div class="sh-t${d.shTeam === t.id ? ' on' : ''}" style="--tone:${tone}"><h3 class="bx-team">${UI.logo(tm(t), 26)}${esc(t.full || t.abbr)}<small>${made.length}-${list.length} FG · ${m3}-${threes.length} from three</small></h3>
      <svg class="shot-svg" data-t="${esc(t.id)}" viewBox="0 0 50 ${H}" role="img" aria-label="${esc(`${t.abbr} shot chart: ${made.length} of ${list.length} made`)}">${COURT}${dots}</svg>
      <p class="sh-cap" aria-live="polite">${cap}</p><div class="sh-zs">${z}</div></div>`;
  };
  const btn = t => `<button data-act="shteam" data-v="${esc(t.id)}" aria-pressed="${d.shTeam === t.id}">${UI.logo(tm(t), 22)}<span>${esc(t.name || t.abbr)}</span></button>`;
  return `<div class="pane-tools"><select data-ch="shwho" aria-label="Player">${`<option value="">Everyone</option>`}${opts(data.away)}${opts(data.home)}</select>
      <span class="sh-key"><i class="k-mk"></i>Made <i class="k-ms">×</i>Missed</span></div>
    <div class="box-tabs">${btn(data.away)}${btn(data.home)}</div>
    <div class="sh-pair">${panel(data.away, ca)}${panel(data.home, ch)}</div>
    <p class="note">Green zones are above the NBA's usual rate from that spot, red ones below: about 66% at the rim, 44% in the paint, 42% mid-range, 38% on corner threes and 35% on the rest. Zones with fewer than 3 shots aren't colored.</p>`;
};

Object.assign(NBA.actions, {
  shteam: a => { const d = UI.drawer; if (!d) return; d.shTeam = a.dataset.v; d.shWho = ''; d.shSel = null; UI.redraw(); },
});
Object.assign(NBA.changes, {
  shwho: t => {
    const d = UI.drawer, data = d && NBA.data('summary:' + d.id);
    if (!data) return;
    d.shWho = t.value; d.shSel = null;
    // Picking a player brings up his team's half on a phone
    if (t.value) { const p = data.plays.find(x => x.shot && x.who === t.value); if (p) d.shTeam = p.teamId; }
    UI.redraw();
  },
});
// A tap anywhere on the court picks the nearest shot: the dots are too small to hit with a finger
document.getElementById('drawer').addEventListener('click', e => {
  const svg = e.target.closest && e.target.closest('.shot-svg'), d = UI.drawer;
  if (!svg || !d) return;
  const data = NBA.data('summary:' + d.id), r = svg.getBoundingClientRect();
  if (!data || !r.width) return;
  const x = (e.clientX - r.left) / r.width * 50, y = (e.clientY - r.top) / r.height * H;
  let best = null, bd = 4;
  shotsOf(data, svg.dataset.t, d.shWho).forEach(p => { const q = Math.hypot(p.x - x, Math.min(H - .8, p.y + RIM) - y); if (q < bd) { bd = q; best = p; } });
  d.shSel = best ? best.id : null;
  UI.redraw();
});
})();
