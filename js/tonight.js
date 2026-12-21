/* The night at a glance, on Home: which of tonight's games to watch and why, what happened last night, and who's about to
   pass whom on the all-time lists. Plus the Standings' "if the season ended today" bracket. All of it is worked out from
   feeds the site already has. */
(() => {
'use strict';

const NBA = window.NBA, UI = NBA.ui, st = UI.st;
const { esc } = NBA;
const isPP = g => g.state === 'post' && g.completed === false;
const hidden = g => NBA.S.spoilers && g.state !== 'pre' && !isPP(g) && !st.revealed.has(g.id);
const T = t => NBA.T(t.id).logo ? NBA.T(t.id) : t;
const list2 = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

/* ---------- what to watch ---------- */
/* A game is worth watching when both teams are good, the line says it'll be close, and stars are playing. Once it's on,
   how close it is counts most, more so late. Your team gets a nudge. Returns { g, s (the score), why: [reasons] } */
function rate(g, stars) {
  const sm = NBA.standingsMap(), a = sm.get(g.away.id) || {}, h = sm.get(g.home.id) || {}, why = [];
  const q = ((a.pctV || 0) + (h.pctV || 0)) / 2;
  const det = (g.odds && g.odds.details) || '', m = /-(\d+(?:\.\d+)?)/.exec(det), line = m ? +m[1] : /even|pk/i.test(det) ? 0 : null;
  let close = line != null ? Math.max(0, 1 - line / 13) : Math.max(0, 1 - Math.abs((a.pctV || 0) - (h.pctV || 0)) * 2.2);
  // Stars, less anyone the injury report rules out of this one
  const inj = NBA.data('injuries') || [];
  const out = new Set(inj.filter(t => t.teamId === g.away.id || t.teamId === g.home.id).flatMap(t => t.list).filter(i => UI.injCall(i, UI.injWord(i, g)) === 'out').map(i => i.id));
  const here = stars.filter(x => (x.p.teamId === g.away.id || x.p.teamId === g.home.id) && !out.has(x.p.id));
  let s = 38 * q + Math.min(6, here.reduce((n, x) => n + (x.i < 10 ? 2 : 1), 0)) * 5 + (UI.isMine(g) ? 8 : 0);
  if (g.state === 'in' && !hidden(g)) {
    const d = Math.abs((+g.away.score || 0) - (+g.home.score || 0)), late = (g.period || 1) >= 4;
    close = Math.max(0, 1 - d / 18) * (late ? 1.8 : 1.15);
    why.push(d === 0 ? `Tied, ${NBA.detail(g)}` : `${d}-point game, ${NBA.detail(g)}`);
  } else if (g.state === 'pre' && line != null && line <= 6) why.push(line <= 3 ? `Toss-up (${det})` : `Close line (${det})`);
  s += 34 * close;
  if (a.conf && a.conf === h.conf && a.seed && h.seed && Math.max(a.seed, h.seed) <= 6) why.push(`${NBA.ord(a.seed)} against ${NBA.ord(h.seed)} in the ${a.conf}`);
  else if ((a.pctV || 0) >= .58 && (h.pctV || 0) >= .58 && !NBA.S.spoilers) why.push(`Two good teams (${a.w}-${a.l} and ${h.w}-${h.l})`);
  if (here.length) why.push(list2(here.slice(0, 2).map(x => x.p.name)));
  if (g.note && !/^\s*$/.test(g.note)) why.push(g.note);
  return { g, s, why: why.slice(0, 3) };
}
NBA.watchGuide = () => {
  const d = NBA.data('day:');
  if (!d || !NBA.data('players') || !NBA.data('standings')) return '';
  const open = d.games.filter(g => g.state === 'in' || (g.state === 'pre' && !/TBD/i.test(g.detail)));
  if (open.length < 2) return '';
  NBA.use('injuries');
  const stars = NBA.topPlayers(30).map((x, i) => ({ p: x.p, i }));
  const best = open.map(g => rate(g, stars)).sort((x, y) => y.s - x.s).slice(0, 3);
  const row = ({ g, why }, i) => {
    const ca = NBA.caTv(g);
    return `<li><button class="wg${i ? '' : ' top'}" data-act="game" data-id="${esc(g.id)}"><span class="wg-n">${i + 1}</span>
      <span class="wg-l">${UI.logo(T(g.away), 34)}${UI.logo(T(g.home), 34)}</span>
      <span class="wg-t"><b>${esc(g.away.name || g.away.abbr)} at ${esc(g.home.name || g.home.abbr)}</b><small>${why.map(esc).join(' · ')}</small></span>
      <span class="wg-w">${g.state === 'in' ? '<b class="live"><i class="dot blink"></i>Live</b>' : `<b>${esc(NBA.fmtTime(g.date).replace(' ET', ''))}</b>`}${ca ? `<small>${esc(ca.short)}</small>` : ''}</span></button></li>`;
  };
  return `<div class="card wg-card"><div class="card-h"><h3>What to watch</h3><div class="end"><span class="eyebrow">${best.some(x => x.g.state === 'in') ? 'Right now' : 'Tonight'}</span></div></div><ol class="wg-list">${best.map(row).join('')}</ol></div>`;
};

/* ---------- last night ---------- */
/* The story of the last finished night, from its scoreboard: the best game, the biggest line, a comeback and an upset.
   Shown until the first game of the new day tips off, and again once every game is over. In spoiler mode it's only which
   games are worth watching back, with no scores */
NBA.lastNight = () => {
  const today = NBA.data('day:');
  if (!today) return '';
  const real = today.games.filter(g => !isPP(g));
  if (real.some(g => g.state === 'in') || (real.some(NBA.isFinal) && real.some(g => g.state === 'pre'))) return '';
  let games = real.filter(NBA.isFinal), when = 'Tonight';
  if (!games.length) { const y = NBA.use('day:' + NBA.paramOf(NBA.shiftIso(NBA.today, -1))); 
    // Its space is held while it loads, so the page below doesn't jump when it lands
    if (!y) return NBA.status('day:' + NBA.paramOf(NBA.shiftIso(NBA.today, -1))).err ? '' : `<div class="card ln2-card" aria-hidden="true"><div class="card-h"><h3>Last night</h3></div><div class="ln2-grid">${'<div class="ln2 wait"><i></i><i></i><i></i></div>'.repeat(4)}</div></div>`;
    games = y.games.filter(NBA.isFinal); when = 'Last night'; }
  if (games.length < 2) return '';
  const margin = g => Math.abs((+g.away.score || 0) - (+g.home.score || 0)), ot = g => g.home.lines.length > 4;
  // The rating needs a game's play-by-play, so only the closest few are read for it (each is kept once worked out)
  games.slice().sort((a, b) => (ot(b) - ot(a)) || margin(a) - margin(b)).slice(0, 4).forEach(g => { if (!NBA.rating(g.id)) NBA.use('summary:' + g.id); });
  const rated = games.map(g => ({ g, r: (NBA.rating(g.id) || {}).r || 0 })).filter(x => x.r).sort((a, b) => b.r - a.r);
  const hl = g => { const v = NBA.fullHl(g.id); return v ? `<button class="chip hl-chip" ${NBA.ytAttrs(v, g)}>▶ Highlights</button>` : ''; };
  const pair = g => `<span class="ln2-l">${UI.logo(T(g.away), 26)}${UI.logo(T(g.home), 26)}</span>`;
  const badge = r => r ? `<span class="gx${r >= 7.5 ? ' hot' : ''}">${r.toFixed(1)}</span>` : '';
  const tile = (g, kick, title, sub, extra = '', r = 0) => `<div class="ln2" role="button" tabindex="0" data-act="game" data-id="${esc(g.id)}"><span class="ln2-k">${kick}${badge(r)}</span><div class="ln2-h">${extra || pair(g)}<b>${title}</b></div><small>${sub}</small>${hl(g)}</div>`;
  const head = `<div class="card-h"><h3>${when}</h3><div class="end"><a class="chip" href="#schedule"${when === 'Last night' ? ` data-act="calday" data-v="${NBA.shiftIso(NBA.today, -1)}"` : ''}>All ${games.length} games</a></div></div>`;
  if (NBA.S.spoilers) {
    const top = rated.filter(x => x.r >= 5.5).slice(0, 3);
    return top.length ? `<div class="card ln2-card">${head}<div class="ln2-grid">${top.map(x => tile(x.g, 'Worth watching back', `${esc(x.g.away.abbr)} at ${esc(x.g.home.abbr)}`, 'No scores here: spoiler mode is on', '', x.r)).join('')}</div></div>` : '';
  }
  const fin = g => `<span class="nb">${esc(g.away.abbr)} ${esc(g.away.score)},</span> <span class="nb">${esc(g.home.abbr)} ${esc(g.home.score)}</span>`;
  const win = g => g.home.winner ? g.home : g.away, lose = g => g.home.winner ? g.away : g.home;
  const tiles = [], used = new Set();
  const best = rated[0] || { g: games.slice().sort((a, b) => margin(a) - margin(b))[0], r: 0 };
  tiles.push(tile(best.g, 'Game of the night', fin(best.g), esc((best.r && NBA.rating(best.g.id).label) || `Decided by ${margin(best.g)}`) + (ot(best.g) ? ' · overtime' : ''), '', best.r));
  used.add(best.g.id);
  // The biggest scoring night, with his rebounds or assists when he led his team in those too
  const lines = games.flatMap(g => [g.away, g.home].map(t => ({ g, t, l: t.leaders.find(x => x.cat === 'points') }))).filter(x => x.l && +x.l.value).sort((a, b) => b.l.value - a.l.value);
  if (lines[0]) {
    const { g, t, l } = lines[0], also = [['rebounds', 'REB'], ['assists', 'AST']].map(([c, u]) => { const o = t.leaders.find(x => x.cat === c); return o && (o.pid && l.pid ? o.pid === l.pid : o.full === l.full) ? `${o.value} ${u}` : ''; }).filter(Boolean);
    tiles.push(tile(g, 'Top scorer', `${esc(l.value)} PTS${also.length ? ' · ' + esc(also.join(' · ')) : ''}`, `${esc(l.full || l.short)}, ${esc(t.name || t.abbr)} (${win(g) === t ? 'W' : 'L'})`, UI.hs(l.headshot, 'hs ln2-hs')));
  }
  // The deepest hole a winner climbed out of, by the score at the end of each quarter
  const back = games.map(g => {
    let a = 0, b = 0, worst = 0, at = 0;
    win(g).lines.slice(0, 3).forEach((v, i) => { a += +v || 0; b += +lose(g).lines[i] || 0; if (b - a > worst) { worst = b - a; at = i + 1; } });
    return { g, worst, at };
  }).sort((x, y) => y.worst - x.worst)[0];
  if (back && back.worst >= 9) used.add(back.g.id);
  if (back && back.worst >= 9) tiles.push(tile(back.g, 'Comeback', `${esc(win(back.g).name)} from ${back.worst} down`, `Behind ${back.worst} ${back.at === 2 ? 'at the half' : back.at === 1 ? 'after one quarter' : 'after three quarters'}, won ${esc(win(back.g).score)}-${esc(lose(back.g).score)}`));
  const pct = t => { const m = /^(\d+)-(\d+)/.exec(t.record || ''); return m && +m[1] + +m[2] > 5 ? +m[1] / (+m[1] + +m[2]) : null; };
  const ups = games.map(g => ({ g, d: pct(win(g)) == null || pct(lose(g)) == null ? 0 : pct(lose(g)) - pct(win(g)) })).filter(x => x.d >= .18 && x.g !== (back && back.worst >= 9 && back.g)).sort((x, y) => y.d - x.d)[0];
  if (ups) used.add(ups.g.id);
  if (ups) tiles.push(tile(ups.g, 'Upset', `${esc(win(ups.g).name)} beat the ${esc(lose(ups.g).name)}`, `${fin(ups.g)} · ${esc(win(ups.g).record)} over ${esc(lose(ups.g).record)}`));
  // Room left: the next most exciting game, then your team's, then the biggest win, so the grid is never lopsided
  const more = [[rated.find(x => !used.has(x.g.id) && x.r >= 6), 'Also worth a look'], [games.map(g => ({ g, r: 0 })).find(x => UI.isMine(x.g) && !used.has(x.g.id)), 'Your team'], [games.slice().sort((a, b) => margin(b) - margin(a)).filter(g => !used.has(g.id)).map(g => ({ g, r: 0 }))[0], 'Biggest win']];
  more.forEach(([x, k]) => { if (x && tiles.length < 4 && !used.has(x.g.id)) { used.add(x.g.id); tiles.push(tile(x.g, k, fin(x.g), esc(x.r ? NBA.rating(x.g.id).label : `${win(x.g).name} by ${margin(x.g)}`), '', x.r)); } });
  return `<div class="card ln2-card">${head}<div class="ln2-grid">${tiles.slice(0, 4).join('')}</div></div>`;
};

/* ---------- history watch ---------- */
// The all-time file is big, so it's asked for just after everything else on Home; the app keeps a copy (sw.js)
let asked = false;
NBA.historyCard = () => {
  if (!asked) { asked = true; setTimeout(() => { NBA.need('alltime').catch(() => {}); }, 1500); }
  const list = NBA.chases ? NBA.chases(5) : [];
  return list.length ? `<div class="card hm hm-hist"><div class="card-h"><h3>History watch</h3><div class="end"><a class="chip" href="#stats" data-act="alltime">All-time leaders</a></div></div>${NBA.chaseList(list)}</div>` : '';
};
NBA.actions.alltime = () => { st.statsView = 'alltime'; if (UI.route().tab === 'stats') NBA.changed(); else location.hash = '#stats'; };

/* ---------- the bracket ---------- */
// The playoffs if they started today: seeds 1-6 are in, 7-10 play in for the last two spots
UI.bracket = (confs, bpi) => {
  if (st.confIdx == null) st.confIdx = Math.max(0, confs.findIndex(c => c.rows.some(r => r.id === NBA.S.myTeam)));
  const odds = r => { const b = bpi && bpi.get && bpi.get(r.id); return b && b.probwintitle != null ? `${esc(b.probwintitleD || '')} title` : ''; };
  const team = r => r ? `<button class="bk-t${r.id === NBA.S.myTeam ? ' mine' : ''}" data-act="team" data-id="${esc(r.id)}"><i>${r.seed}</i>${UI.logo(T(r), 24)}<b>${esc(r.name)}</b><small>${r.w}-${r.l}</small><em>${odds(r)}</em></button>` : '';
  const slot = (n, a, b) => `<div class="bk-t tbd"><i>${n}</i><span class="bk-two">${UI.logo(T(a), 20)}${UI.logo(T(b), 20)}</span><b>${n === 7 ? `${esc(a.abbr)} or ${esc(b.abbr)}` : 'Play-in winner'}</b><small></small><em></em></div>`;
  const conf = c => {
    const s = n => c.rows.find(r => r.seed === n);
    if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every(s)) return `<div class="card"><div class="card-b"><p class="empty">The ${esc(c.name)} seeds aren't set yet.</p></div></div>`;
    const m = (a, b, note = '') => `<div class="bk-m">${a}${b}${note ? `<p>${note}</p>` : ''}</div>`;
    return `<div class="card bk"><div class="card-h"><h3>${esc(c.name)}</h3></div><div class="bk-b">
      <div class="bk-c"><h4>First round</h4>${m(team(s(1)), slot(8, s(9), s(10)))}${m(team(s(4)), team(s(5)))}${m(team(s(3)), team(s(6)))}${m(team(s(2)), slot(7, s(7), s(8)))}</div>
      <div class="bk-c"><h4>Play-in</h4>${m(team(s(7)), team(s(8)), 'The winner is the 7 seed. The loser gets one more chance, against the winner below.')}${m(team(s(9)), team(s(10)), 'The winner plays the loser above for the 8 seed. The loser is out.')}
        <h4>Just outside</h4><div class="bk-m">${c.rows.filter(r => r.seed > 10).slice(0, 3).map(team).join('')}</div></div></div></div>`;
  };
  return `<div class="conf-tabs" role="tablist" aria-label="Conference">${confs.map((c, i) => `<button role="tab" data-act="confgo" data-i="${i}" aria-selected="false">${esc(c.abbr)}</button>`).join('')}</div>
    <div class="st-pair bk-pair" id="st-pair">${confs.map(conf).join('')}</div>
    <div class="legend"><span>The matchups if the regular season ended today</span><span>Title chances are ESPN BPI's</span><span class="ph-only">Swipe sideways to switch conferences</span></div>`;
};
})();
