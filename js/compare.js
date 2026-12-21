/* The Compare tab: two players side by side. A shape for each (percentiles in six skills among rotation players), then
   every number with the better one lit, for the season or the last 10 games. #compare/3975-3945274 opens a pair, so a
   comparison can be shared. */
(() => {
'use strict';

const NBA = window.NBA, UI = NBA.ui, st = UI.st;
const { esc } = NBA;
const S = st.cmp = st.cmp || { ids: ['', ''], range: 'season', slot: -1, q: '' };

const ROWS = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['tpm', 'Threes made'], ['fgp', 'FG%'], ['tpp', '3P%'], ['ftp', 'FT%'], ['ts', 'True shooting %'],
  ['tov', 'Turnovers', true], ['min', 'Minutes']];
const AXES = [['Scoring', ['pts']], ['Playmaking', ['ast']], ['Rebounding', ['reb']], ['Defense', ['stl', 'blk']], ['Shooting', ['tpm', 'tpp']], ['Efficiency', ['ts']]];

/* A player's numbers for the range: from the season stats, or averaged from his last 10 games' log */
function line(id) {
  const p = NBA.playerById(id);
  if (!p) return null;
  if (S.range === 'season') return Object.assign({ gp: p.gp }, Object.fromEntries(ROWS.map(([k]) => [k, NBA.statValue(k, p, 'game')])));
  // No spoilers: a game from the last 2 days stays out until it's opened
  const log = NBA.use('gamelog:' + id), g = log && log.filter(x => !NBA.masked(x.id, x.date)).slice(0, 10);
  if (!g || !g.length) return log ? { gp: 0 } : null;
  const n = g.length, sum = k => g.reduce((s, x) => s + (parseFloat(x[k]) || 0), 0);
  const ma = k => g.reduce((s, x) => { const m = /^(\d+)-(\d+)$/.exec(x[k] || ''); return m ? [s[0] + +m[1], s[1] + +m[2]] : s; }, [0, 0]);
  const fg = ma('fg'), tp = ma('tp'), ft = ma('ft'), pct = a => a[1] ? a[0] / a[1] * 100 : NaN;
  return { gp: n, pts: sum('pts') / n, reb: sum('reb') / n, ast: sum('ast') / n, stl: sum('stl') / n, blk: sum('blk') / n, tov: sum('tov') / n, min: sum('min') / n, tpm: tp[0] / n,
    fgp: pct(fg), tpp: pct(tp), ftp: pct(ft), ts: fg[1] + ft[1] ? sum('pts') / (2 * (fg[1] + .44 * ft[1])) * 100 : NaN };
}
// The share of rotation players (3+ games, 10+ minutes) a number beats
const pool = () => (NBA.players() || []).filter(x => x.gp >= 3 && x.min >= 10);
function pctl(ps, k, v) {
  if (!Number.isFinite(v)) return 0;
  let n = 0, t = 0;
  ps.forEach(x => { const w = NBA.statValue(k, x, 'game'); if (Number.isFinite(w)) { t++; if (w < v) n++; } });
  return t ? n / t * 100 : 0;
}

/* The two shapes, one over the other */
function radar(a, b, tones) {
  const ps = pool(), C = 150, R = 104, pt = (i, v) => { const w = -Math.PI / 2 + i * Math.PI / 3; return [C + Math.cos(w) * R * v / 100, C + Math.sin(w) * R * v / 100]; };
  const val = (l, ks) => ks.reduce((s, k) => s + pctl(ps, k, l[k]), 0) / ks.length;
  const poly = vs => vs.map((v, i) => pt(i, Math.max(4, v)).map(n => n.toFixed(1)).join(',')).join(' ');
  const va = AXES.map(([, ks]) => val(a, ks)), vb = AXES.map(([, ks]) => val(b, ks));
  const rings = [25, 50, 75, 100].map(v => `<polygon class="rg" points="${poly(AXES.map(() => v))}"/>`).join('');
  const labels = AXES.map(([l], i) => { const [x, y] = pt(i, 122); return `<text x="${x.toFixed(0)}" y="${(y + 4).toFixed(0)}" text-anchor="${Math.abs(x - C) < 12 ? 'middle' : x > C ? 'start' : 'end'}">${l}</text>`; }).join('');
  return `<svg class="pv-radar" viewBox="-42 0 384 300" role="img" aria-label="${esc(AXES.map(([l], i) => `${l}: ${Math.round(va[i])} and ${Math.round(vb[i])}`).join(', '))}">${rings}${AXES.map((_, i) => { const [x, y] = pt(i, 100); return `<line class="rg" x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}
    <polygon points="${poly(va)}" style="--c:${tones[0]}" class="sh"/><polygon points="${poly(vb)}" style="--c:${tones[1]}" class="sh"/>${labels}</svg>`;
}

function slot(i, tone) {
  const p = S.ids[i] && NBA.playerById(S.ids[i]);
  if (S.slot === i || !p) {
    const hits = S.slot === i && S.q.trim().length > 1 && NBA.find ? NBA.find.players(S.q).slice(0, 6) : [];
    return `<div class="pv-s pick"><label class="sr" for="pv-q${i}">Player ${i + 1}</label><input class="field" id="pv-q${i}" type="search" data-in="cmpq" data-i="${i}" value="${S.slot === i ? esc(S.q) : ''}" placeholder="${i ? 'Against…' : 'Pick a player'}" autocomplete="off" autocorrect="off" spellcheck="false">
      ${hits.length ? `<div class="pv-hits">${hits.map(h => `<button data-act="cmppick" data-i="${i}" data-id="${esc(h.id)}">${UI.hs(h.headshot)}<b>${esc(h.name)}</b><small>${esc((NBA.T(h.teamId) || {}).abbr || '')}</small></button>`).join('')}</div>` : ''}</div>`;
  }
  const t = NBA.T(p.teamId), inj = NBA.injuryNow(NBA.injuryOf(p.id));
  return `<div class="pv-s" style="--tone:${tone}"><button class="pv-x ib" data-act="cmpclear" data-i="${i}" aria-label="Change player ${i + 1}">${UI.I.close}</button>
    <button class="pv-p" data-act="player" data-id="${esc(p.id)}">${UI.hs(p.headshot, 'pv-hs', 330)}<b>${esc(p.name)}</b><small>${esc(t.abbr)} · ${esc(p.pos || '')} · ${p.gp} games${inj ? ` · <span class="${inj.out ? 'out' : 'dtd'}">${esc(inj.label)}</span>` : ''}</small></button></div>`;
}

NBA.views.compare = arg => {
  NBA.use('players'); NBA.use('injuries'); NBA.use('standings');
  const m = /^(\d*)-(\d*)$/.exec(arg || '');
  if (m) S.ids = [m[1], m[2]];
  const head = `<div class="sec-h"><h2>Compare</h2><span class="sub">Any two players, side by side</span></div>`;
  if (!NBA.players()) return `<section class="sec">${head}<p class="loading">Loading players…</p></section>`;
  const [pa, pb] = S.ids.map(id => id && NBA.playerById(id));
  // Two shades that tell apart, even for teammates
  let tones = ['var(--accent)', '#4C8DFF'];
  if (pa && pb && pa.teamId !== pb.teamId) tones = NBA.tones(NBA.T(pa.teamId), NBA.T(pb.teamId));
  const pickers = `<div class="pv-pair">${slot(0, tones[0])}<span class="pv-vs">vs</span>${slot(1, tones[1])}</div>`;
  const top = NBA.topPlayers(10).map(x => x.p), mine = NBA.topPlayers(60).map(x => x.p).find(p => p.teamId === NBA.S.myTeam), last = p => NBA.surname(p.name);
  const pairs = [[top[0], top[1]], [top[2], top[3]], mine && top[0] && mine !== top[0] ? [mine, top[0]] : null, [top[4], top[5]], [top[6], top[7]]].filter(x => x && x[0] && x[1]);
  const sugg = `<div class="pv-sugg">${pairs.map(([x, y]) => `<a class="chip" href="#compare/${esc(x.id)}-${esc(y.id)}">${esc(last(x))} vs ${esc(last(y))}</a>`).join('')}</div>`;
  // Nothing picked yet: a few face-offs to start from, with faces and scoring averages
  const face = p => `<span class="pv-f">${UI.hs(p.headshot, 'pv-fh', 200)}<b>${esc(last(p))}</b><small>${esc(NBA.T(p.teamId).abbr || '')} · ${NBA.fix(p.pts)} PTS</small></span>`;
  const faces = `<h3 class="pv-try">Try one of these</h3><div class="pv-faces">${pairs.map(([x, y]) => `<a class="card pv-fo" href="#compare/${esc(x.id)}-${esc(y.id)}">${face(x)}<i>vs</i>${face(y)}</a>`).join('')}</div>`;
  if (!pa || !pb) return `<section class="sec">${head}<div class="card pv-card">${pickers}</div>${S.slot < 0 ? faces : ''}</section>`;
  const a = line(pa.id), b = line(pb.id);
  const seg = `<div class="seg sm" role="group" aria-label="Range">${[['season', 'This season'], ['last10', 'Last 10 games']].map(([v, l]) => `<button data-act="cmprange" data-v="${v}" aria-pressed="${S.range === v}">${l}</button>`).join('')}</div>`;
  let body;
  if (!a || !b) body = '<p class="loading">Loading their last 10 games…</p>';
  else if (!a.gp || !b.gp) body = `<p class="empty">${esc((!a.gp ? pa : pb).name)} has no games to compare yet.</p>`;
  else {
    let wa = 0, wb = 0;
    const rows = ROWS.map(([k, l, low]) => {
      const x = a[k], y = b[k], ok = Number.isFinite(x) && Number.isFinite(y), r = v => Math.round(v * 10) / 10;
      const side = !ok || r(x) === r(y) || k === 'min' ? 0 : (low ? x < y : x > y) ? 1 : 2;
      if (side === 1) wa++; else if (side === 2) wb++;
      const max = Math.max(x || 0, y || 0) || 1, f = v => Number.isFinite(v) ? v.toFixed(1) : '–';
      return `<div class="pv-r"><b class="${side === 1 ? 'w' : ''}">${f(x)}</b><span class="pv-b l"><i style="width:${Math.round((x || 0) / max * 100)}%"></i></span><em>${l}</em><span class="pv-b"><i style="width:${Math.round((y || 0) / max * 100)}%"></i></span><b class="${side === 2 ? 'w' : ''}">${f(y)}</b></div>`;
    }).join('');
    const lead = wa === wb ? `Even: ${wa} categories each` : `${wa > wb ? pa.name : pb.name} leads ${Math.max(wa, wb)} of ${wa + wb} categories`;
    body = `<p class="pv-lead">${esc(lead)}</p>${radar(a, b, tones)}<div class="pv-rows">${rows}</div><p class="note">The shapes are percentiles among players in a rotation this season (10+ minutes a game): the edge is the best in the league. For turnovers, fewer is better.</p>`;
  }
  return `<section class="sec">${head}<div class="card pv-card" style="--a:${tones[0]};--b:${tones[1]}">${pickers}<div class="pv-tools">${seg}<button class="chip" data-act="cmpshare">${UI.I.share} Share</button></div>${body}</div>${sugg}</section>`;
};
const go = () => { const h = '#compare/' + S.ids.join('-'); S.slot = -1; S.q = ''; if (location.hash === h) NBA.changed(); else location.hash = h; };
Object.assign(NBA.actions, {
  cmppick: a => { S.ids[+a.dataset.i] = a.dataset.id; go(); },
  cmpclear: a => { S.slot = +a.dataset.i; S.q = ''; NBA.render(); const n = document.getElementById('pv-q' + S.slot); if (n) n.focus(); },
  cmprange: a => { S.range = a.dataset.v; NBA.changed(); },
  // From a player's card: him against whoever's picked next
  compare: a => { UI.closeAll(); S.ids = [a.dataset.id, '']; S.slot = 1; S.q = ''; setTimeout(() => { location.hash = '#compare/' + a.dataset.id + '-'; }, 60); },
  cmpshare: async () => {
    const [pa, pb] = S.ids.map(id => NBA.playerById(id)), text = `${pa.name} vs ${pb.name}`;
    try { if (navigator.share) await navigator.share({ title: 'Full Court', text, url: location.href }); else { await navigator.clipboard.writeText(text + ' ' + location.href); UI.toast('Link copied'); } } catch (e) { if (e && e.name !== 'AbortError') UI.toast("Couldn't share the link"); }
  },
});
NBA.changes.cmpq = t => { S.slot = +t.dataset.i; S.q = t.value; NBA.changed(); };
})();
