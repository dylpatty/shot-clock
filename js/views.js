/* Tab views: Schedule, Standings, Stats, Odds, Injuries & News, team pages, Teams, Fun Facts */
(() => {
'use strict';

const NBA = window.NBA, UI = NBA.ui, st = UI.st;
const { esc } = NBA;
const V = NBA.views;
Object.assign(st, { standMode: 'conf', tsSort: { k: 'ppg', desc: true }, psort: { k: 'pts', desc: true }, pq: '', pteam: '', plimit: 50, injStatus: 'all', injTeam: '', injShut: new Set(), injOpen: new Set(), newsPane: 'inj' });
// Teams folded shut in the injury report stay shut through repaints (the news headlines' "5m ago" changes every minute),
// and on phones, where most teams start folded, the ones you open stay open. toggle doesn't bubble, hence the capture
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!d.matches || !d.matches('details.inj-team')) return;
  const id = d.dataset.id;
  // (A wide screen draws every team open, which fires this too; those don't count as opened on a phone)
  if (d.open) { st.injShut.delete(id); if (matchMedia('(max-width:640px)').matches) st.injOpen.add(id); } else { st.injShut.add(id); st.injOpen.delete(id); }
}, true);

const loading = what => `<p class="loading">Loading ${what}…</p>`;
const failed = what => `<p class="empty">Couldn't load ${what} from ESPN. It will try again shortly.</p>`;
const stateOf = (key, what) => NBA.status(key).err ? failed(what) : loading(what);
const seg = (act, cur, opts, label) => `<div class="seg sm" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
const statusPill = s => {
  const c = /out/i.test(s) ? 'out' : /day|question|doubt|prob/i.test(s) ? 'dtd' : 'neutral';
  return `<span class="pill ${c}">${esc(s || 'Listed')}</span>`;
};
const conferenceName = c => c === 'East' ? 'East' : c === 'West' ? 'West' : c;

/* ================= Schedule ================= */
// The view itself is a fixed frame; NBA.after.schedule paints the day's games and Upcoming into it separately,
// so a live poll only rebuilds the part that changed
let schParts = { main: '', up: '' };
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.fold[data-fold="up"]')) { st.upOpen = d.open; if (d.open) d.querySelectorAll('.days').forEach(ruleRows); } }, true);
V.schedule = () => {
  const key = 'day:' + NBA.dayParam;
  const day = NBA.use(key);
  const isToday = !NBA.dayParam;
  const iso = day ? day.day : (NBA.dayParam ? NBA.isoFromParam(NBA.dayParam) : NBA.today);
  const label = (iso === NBA.today ? 'Today · ' : '') + NBA.fmtDay(iso, { weekday: 'short', month: 'short', day: 'numeric' });
  // Games still to come say who's out (one league-wide report) and who played the day before (that day's scoreboard,
  // usually loaded already)
  if (day && day.games.some(g => g.state === 'pre')) {
    NBA.use('injuries');
    const eve = NBA.shiftIso(iso, -1);
    NBA.use(eve === NBA.today ? 'day:' : 'day:' + NBA.paramOf(eve));
  }
  let main;
  if (!day) main = stateOf(key, 'games');
  else if (!day.games.length) main = `<div class="empty-day"><p class="empty">No games on ${esc(NBA.fmtDay(iso, { weekday: 'long', month: 'long', day: 'numeric' }))}.</p>${NBA.dayJumps(iso)}</div>`;
  else {
    const games = NBA.sortGames(day.games);
    const live = games.filter(g => g.state === 'in'), next = games.filter(g => g.state === 'pre');
    // Order finals by when they actually ended (last play's clock time); estimate from tip-off until that loads
    const endOf = g => {
      const s = NBA.use('summary:' + g.id);
      if (s && s.ended) return new Date(s.ended).getTime();
      return new Date(g.date).getTime() + (140 + 15 * Math.max(0, g.home.lines.length - 4)) * 60000;
    };
    const done = games.filter(NBA.isFinal).map(g => [g, endOf(g)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const off = games.filter(g => g.state === 'post' && g.completed === false);
    const group = (label, list) => list.length ? `<div class="sub-h">${label} · ${list.length}</div><div class="games">${list.map(g => UI.gameCard(g, false)).join('')}</div>` : '';
    main = (live.length ? `<div class="sub-h live"><i class="dot blink"></i>Live now · ${live.length}</div><div class="games live-grid">${live.map(g => UI.gameCard(g, true)).join('')}</div>` : '')
      + group('Up next by tip-off', next)
      + group('Final · most recent first', done)
      + group('Postponed or canceled', off);
  }
  const head = `<div class="sec-h"><h2>${isToday ? 'Schedule' : 'Games'}</h2>
    <div class="datenav" role="group" aria-label="Choose a day">
      <button class="ib" data-act="date" data-v="-1" aria-label="Previous day">${UI.I.left}</button>
      <button class="datelbl" data-act="cal" aria-haspopup="dialog" title="Pick a day">${UI.I.cal}<span>${esc(label)}</span></button>
      <button class="ib" data-act="date" data-v="1" aria-label="Next day">${UI.I.right}</button></div>
    ${isToday ? '' : `<button class="chip" data-act="date" data-v="0">Back to today</button>`}
    <span class="end sub">Times in ${esc(NBA.tzLabel())}</span></div>`;
  const slate = performerSlate(day);
  const side = performers(slate) + myTeamCard();
  // The phone band lives in its own spot above the view (#pband), painted in NBA.after.schedule, so live refreshes
  // of the games below don't rebuild it in the middle of a swipe
  st.bandHtml = perfBand(slate);
  // A week at a glance around the day being shown: one tap for another day's games. The dot marks days with games
  const hasGames = new Set(NBA.calendar || []);
  const week = `<div class="wk" role="group" aria-label="Days around this one">${Array.from({ length: 7 }, (_, i) => {
    const d = NBA.shiftIso(iso, i - 3);
    return `<button class="wk-d${hasGames.has(d) ? ' has' : ''}${d === NBA.today ? ' today' : ''}" data-act="calday" data-v="${d}" aria-pressed="${d === iso}" aria-label="${esc(NBA.fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' }))}"><small>${esc(d === NBA.today ? 'Today' : NBA.fmtDay(d, { weekday: 'short' }))}</small><b>${+d.slice(8)}</b></button>`;
  }).join('')}</div>`;
  schParts = { main: `<div class="sched"><div class="sec" style="gap:12px">${head}${week}${main}</div><aside class="sched-side">${side}</aside></div>`, up: upcoming() };
  return '<section class="sec" id="sch-main"></section><section class="sec" id="sch-up"></section>';
};
/* Top performers come from the day being viewed. On today's slate, last night's leaders stay up until the
   first game of the new day tips off; then they clear and fill in as tonight's games are played. */
// A game postponed or canceled ahead of time shows as over before anyone plays, so it doesn't count as tipped off
const tipped = g => g.state === 'in' || (g.state === 'post' && !/postpon|cancel/i.test(g.detail));
function performerSlate(day) {
  const games = day ? day.games : [];
  const live = games.some(g => g.state === 'in');
  // A picked day that's still loading says so, rather than "no games"
  if (NBA.dayParam && !day) return { games: [], live: false, when: '', loading: true };
  if (NBA.dayParam || games.some(tipped)) return { games, live, when: NBA.dayParam ? '' : 'tonight' };
  // Which day is "today" isn't known until its scoreboard loads, so don't guess at last night before then
  if (!day) return { games: [], live: false, when: '', loading: true };
  // After a night with no games (Thanksgiving, Christmas Eve, the All-Star break), go back to the last one that had some
  for (let i = 1; i <= 4; i++) {
    const iso = NBA.shiftIso(NBA.today, -i), prev = NBA.use('day:' + NBA.paramOf(iso));
    if (!prev) return { games: [], live: false, when: 'last night', loading: true };
    if (prev.games.some(tipped)) return { games: prev.games, live: false, when: i === 1 ? 'last night' : NBA.fmtDay(iso, { weekday: 'long' }) };
  }
  return { games: [], live: false, when: 'last night' };
}
function perfRows(games, cat) {
  const rows = [];
  games.filter(g => g.state !== 'pre').forEach(g => [g.away, g.home].forEach(t => {
    const l = t.leaders.find(x => x.cat === cat);
    if (l && l.value != null) rows.push({ l, t, opp: t === g.away ? g.home : g.away, at: t === g.away, g });
  }));
  return rows.sort((a, b) => NBA.num(b.l.value) - NBA.num(a.l.value)).slice(0, 10);
}
function performers(slate) {
  const cats = [['points', 'PTS'], ['rebounds', 'REB'], ['assists', 'AST']];
  const cat = st.perfCat;
  const head = `<div class="card-h"><h3>Top performers${slate.when ? `<small>${esc(slate.when)}</small>` : ''}</h3><div class="end">${seg('perf', cat, cats, 'Stat')}</div></div>`;
  if (NBA.S.spoilers) return `<div class="card perf-card">${head}<div class="card-b"><p class="empty">Hidden while spoiler mode is on.</p></div></div>`;
  const rows = perfRows(slate.games, cat);
  const body = rows.length ? `<ol class="perf">${rows.map((x, i) => `
    <li><span class="rk">${i + 1}</span>${UI.hs(x.l.headshot)}
      <button class="who" data-act="game" data-id="${x.g.id}"><div class="nm">${esc(x.l.full || x.l.short)}</div>
      <div class="mt2">${esc(x.t.abbr)} ${x.at ? '@' : 'vs'} ${esc(x.opp.abbr)} · ${esc(x.g.detail)}</div></button>
      <span class="val">${esc(x.l.value)}</span></li>`).join('')}</ol>`
    : `<p class="empty">${slate.loading ? 'Loading leaders…' : slate.games.length ? 'Leaders show up once games tip off.' : slate.when === 'last night' ? 'No games in the last few nights.' : 'No games on this day.'}</p>`;
  return `<div class="card perf-card">${head}<div class="card-b" style="padding-block:4px">${body}</div></div>`;
}
/* Phones: the top 10 scorers as a band across the top of the Schedule that drifts slowly on its own
   and can be swiped. The list is drawn twice so the drift loops without a jump. */
function perfBand(slate) {
  if (NBA.S.spoilers) return '';
  const rows = perfRows(slate.games, 'points');
  const label = `<div class="pb-label">${slate.live ? '<i class="dot blink"></i>' : ''}Top performers${slate.when ? `<small>${esc(slate.when)}</small>` : ''}</div>`;
  // Keeps the band's height while leaders load or before anyone has scored, so the page below doesn't jump
  if (!rows.length) return `<div class="perf-band">${label}<div class="pb-empty">${slate.loading ? 'Loading leaders…' : slate.games.some(g => g.state !== 'pre') ? 'Leaders show up in a moment.' : slate.games.length ? 'Leaders show up once games tip off.' : slate.when === 'last night' ? 'No games in the last few nights.' : 'No games on this day.'}</div></div>`;
  // Its own action name: a repaint puts keyboard focus back on the first [data-act="game"] for that game,
  // and the band (hidden on desktop) comes before the game cards
  const run = copy => rows.map((x, i) => `<button class="pb-item" data-act="pbgame" data-id="${x.g.id}"${copy ? ' tabindex="-1"' : ''}><span class="pb-rk">${i + 1}</span>${UI.hs(x.l.headshot)}
    <span class="pb-txt"><b>${esc(x.l.short || x.l.full)}</b><small>${esc(x.t.abbr)} ${x.at ? '@' : 'vs'} ${esc(x.opp.abbr)}${x.g.state === 'in' ? ' · live' : ''}</small></span><span class="pb-val">${esc(x.l.value)}<small>PTS</small></span></button>`).join('');
  return `<div class="perf-band" role="region" aria-label="Top performers ${esc(slate.when)}">
    ${label}
    <div class="pb-track" id="pb-track"><div class="pb-run">${run(false)}</div><div class="pb-run" aria-hidden="true">${run(true)}</div></div></div>`;
}
// Time-based, so the drift is the same speed on 60, 120 or 180 Hz screens. A touch, drag or wheel pauses it,
// and it picks up again from wherever you left it a few seconds after you let go.
const PB_SPEED = 26;
let pbRaf = 0, pbLast = 0, pbHold = 0;
const pbReduce = matchMedia('(prefers-reduced-motion: reduce)');
// The copy is only there for the loop. Hide it when the whole list already fits on screen (early in the night,
// or on a tablet) or motion is reduced, so the same players never show twice side by side
// Measured when the band is painted or the window changes size, not every frame: a layout read per frame, while the page
// is scrolling, made the Schedule stutter on iPhones. tr._run is one run's width, 0 when it all fits
function bandFits(tr) {
  const run = tr.firstElementChild ? tr.firstElementChild.offsetWidth : 0;
  // The band stays put (it can still be swiped): drifting on its own kept the phone busy every frame
  const fits = true;
  tr._run = fits ? 0 : run;
  tr.classList.toggle('fits', fits);
  return fits;
}
function bandTick(t) {
  pbRaf = 0;
  const tr = document.getElementById('pb-track');
  if (!tr || !tr._run) { pbLast = 0; return; }
  const dt = pbLast ? Math.min(50, t - pbLast) : 0;
  pbLast = t;
  // It also stands still while the page itself is being scrolled up or down, and picks up again after
  const moving = UI.pageMoving && UI.pageMoving();
  // Measured again every few seconds while still, for a web font or a new name changing the width after it was painted
  if (!moving && t - (tr._mt || 0) > 3000) { tr._mt = t; if (bandFits(tr)) { pbLast = 0; return; } }
  if (Date.now() > pbHold && !moving) {
    // One run along, the copy looks exactly like the start, so wrap back there
    const x = ((st.pbX == null ? tr.scrollLeft : st.pbX) + PB_SPEED * dt / 1000) % tr._run;
    st.pbX = x;
    tr.scrollLeft = x;
  }
  pbRaf = requestAnimationFrame(bandTick);
}
function bindBand(view) {
  const tr = view.querySelector('#pb-track');
  if (!tr) return;
  bandFits(tr);
  if (!tr._bound) {
    tr._bound = true;
    // Re-renders replace the band, so it carries on from the same spot
    if (st.pbX) tr.scrollLeft = st.pbX;
    const hold = () => { pbHold = Infinity; };
    // New leaders that arrived mid-touch are painted as soon as the finger lifts
    const release = () => { pbHold = Date.now() + 3000; if (st.bandDirty) paintBand(); };
    tr.addEventListener('touchstart', hold, { passive: true });
    tr.addEventListener('touchend', release, { passive: true });
    tr.addEventListener('touchcancel', release, { passive: true });
    // The mouse button can come up outside the band, so listen for it on the whole window
    tr.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { hold(); window.addEventListener('pointerup', release, { once: true }); } });
    tr.addEventListener('wheel', release, { passive: true });
    // While paused, follow the hand-scrolled position so the drift resumes from there
    tr.addEventListener('scroll', () => { if (Date.now() < pbHold) st.pbX = tr.scrollLeft; }, { passive: true });
  }
  if (!pbRaf) pbRaf = requestAnimationFrame(bandTick);
}
// The band only repaints when its own HTML changes (a leader's points, a new name), and never under a finger
function paintBand() {
  const host = document.getElementById('pband');
  if (!host) return;
  if (pbHold === Infinity && host._html) { st.bandDirty = true; return; }
  st.bandDirty = false;
  UI.paint(host, st.bandHtml || '');
  bindBand(host);
}
// Turning a tablet or narrowing the window can show the band (or make the list overflow), so measure again. Only a change
// of width counts: Safari's toolbar sliding in and out as you scroll changes the height alone
let pbW = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === pbW) return;
  pbW = innerWidth;
  const tr = document.getElementById('pb-track');
  if (tr) { bandFits(tr); if (!pbRaf) pbRaf = requestAnimationFrame(bandTick); }
});
NBA.actions.pbgame = a => UI.openGame(a.dataset.id, a);
/* A team's schedule is cached for 15 minutes, so lay today's scoreboard (refreshed every 10 s while live) over it.
   A game that just ended then shows as a result right away instead of as live or upcoming. */
NBA.teamEvents = id => {
  const sch = NBA.use('tsched:' + id);
  if (!sch) return null;
  id = String(id);
  const by = new Map(((NBA.data('day:') || {}).games || []).map(g => [g.id, g]));
  // A schedule kept from an earlier visit can still have last night's game as upcoming or live: until the fresh copy
  // lands (seconds later) it's left out rather than shown as the next game
  const old = Date.now() - 5 * 3600000;
  return sch.events.filter(e => e.state === 'post' || by.has(e.id) || new Date(e.date) > old).map(e => {
    const g = by.get(e.id);
    if (!g) return e;
    const me = g.home.id === id ? g.home : g.away, op = me === g.home ? g.away : g.home;
    // completed too: without it a game that just went final would look postponed
    return { ...e, state: g.state, completed: g.completed, detail: g.detail, my: me.score, their: op.score, won: me.winner };
  });
};
function myTeamCard() {
  const id = NBA.S.myTeam, t = NBA.T(id), sch = NBA.use('tsched:' + id);
  if (!sch) return '';
  const today = NBA.data('day:');
  const live = today && today.games.find(g => g.state === 'in' && (g.away.id === id || g.home.id === id));
  if (live) return `<div class="card"><div class="card-h"><h3>${esc(t.name)} live</h3></div><div class="card-b">${UI.gameCard(live, false)}</div></div>`;
  const evs = NBA.teamEvents(id) || [];
  const next = evs.find(e => e.state === 'pre');
  const last = evs.filter(NBA.isFinal).slice(-1)[0];
  return `<div class="card"><div class="card-h"><h3>${esc(t.name || 'Your team')}</h3><div class="end"><a class="chip" href="#myteam">Team page</a></div></div>
    <ul class="glist">${last ? glistItem(last) : ''}${next ? glistItem(next) : ''}</ul>${!next && !last ? '<p class="empty">No games scheduled.</p>' : ''}</div>`;
}
const dayCard = (iso, games) => `<div class="card day"><div class="card-h"><h3>${esc(NBA.fmtDay(iso, { weekday: 'long', month: 'short', day: 'numeric' }))}<small>${games.length} game${games.length > 1 ? 's' : ''}</small></h3></div>
  <ol class="lines">${games.map(UI.line).join('')}</ol></div>`;
function upcoming() {
  const days = Array.from({ length: 7 }, (_, i) => NBA.shiftIso(NBA.today, i + 1));
  const cards = days.map(iso => {
    const d = NBA.use('day:' + NBA.paramOf(iso));
    if (!d) return `<div class="card day"><div class="card-h"><h3>${esc(NBA.fmtDay(iso))}</h3></div>${stateOf('day:' + NBA.paramOf(iso), 'games')}</div>`;
    return d.games.length ? dayCard(iso, NBA.sortGames(d.games)) : '';
  }).join('');
  // On a phone the list starts folded (the week strip above already gets you to any day); a tap on the heading opens
  // it, and it stays as you left it through repaints
  const open = st.upOpen == null ? !matchMedia('(max-width:640px)').matches : st.upOpen;
  return `<details class="fold" data-fold="up"${open ? ' open' : ''}><summary class="sec-h"><h2>Upcoming</h2><span class="sub">Next 7 days · times in ${esc(NBA.tzLabel())} · away team on the left, home team on the right</span></summary><div class="days">${cards}</div></details>`;
}

/* ================= Rest of the season =================
   Lives in its own element under the Schedule view, so live-score repaints above never redraw it.
   Each month loads from ESPN in one request as you scroll near it. */
st.seasonReq = new Set();
const monthLabel = (ym, opts) => NBA.fmtDay(`${ym.slice(0, 4)}-${ym.slice(4)}-15`, opts || { month: 'long', year: 'numeric' });
const seasonDays = () => { const from = NBA.shiftIso(NBA.today, 8); return (NBA.calendar || []).filter(d => d >= from); };
function seasonSkeleton(days, months) {
  const t = NBA.T(NBA.S.myTeam);
  const range = `${NBA.fmtDay(days[0], { month: 'short', day: 'numeric' })} – ${NBA.fmtDay(days[days.length - 1], { month: 'short', day: 'numeric' })}`;
  return `<div class="sbump" id="season-bump">
      <div class="eyebrow">Past the next 7 days</div>
      <h2>Rest of the season</h2>
      <p class="sub">${esc(range)} · ${days.length} game days · times in ${esc(NBA.tzLabel())}</p>
      <div class="bump-tools">${seg('seasonmine', st.seasonMine ? '1' : '', [['', 'All games'], ['1', `${esc(t.name || 'My team')} only`]], 'Show')}
        <nav class="bump-months" aria-label="Jump to a month">${months.map(ym => `<button class="chip" data-act="seasonjump" data-ym="${ym}">${esc(monthLabel(ym, { month: 'short' }))}</button>`).join('')}</nav></div>
      <span class="bump-arrow" aria-hidden="true">${UI.I.down}</span>
    </div>
    ${months.map(ym => `<section class="smonth" id="sm-${ym}" data-ym="${ym}" aria-label="${esc(monthLabel(ym))}"></section>`).join('')}`;
}
function monthHtml(ym, days) {
  const key = 'month:' + ym;
  const m = st.seasonReq.has(ym) ? NBA.use(key) : NBA.data(key);
  const head = sub => `<div class="sm-h"><h3>${esc(monthLabel(ym))}</h3><span class="sub">${sub}</span></div>`;
  if (!m) return head(NBA.status(key).err ? "Couldn't load from ESPN. It will try again shortly." : 'Loading…') + '<div class="sm-wait"></div>';
  const mine = st.seasonMine ? NBA.S.myTeam : '';
  const prefix = `${ym.slice(0, 4)}-${ym.slice(4)}`;
  let n = 0;
  const cards = days.filter(d => d.startsWith(prefix)).map(iso => {
    let games = m.days[iso] || [];
    if (mine) games = games.filter(g => g.away.id === mine || g.home.id === mine);
    n += games.length;
    return games.length ? dayCard(iso, NBA.sortGames(games)) : '';
  }).join('');
  return head(`${n} game${n === 1 ? '' : 's'}`) + (cards ? `<div class="days">${cards}</div>` : '<p class="empty">No games this month.</p>');
}
// Load a month once it comes within about a screen of view
function loadNearMonths() {
  document.querySelectorAll('#season .smonth').forEach(s => {
    if (!st.seasonReq.has(s.dataset.ym) && s.getBoundingClientRect().top < innerHeight + 900) requestMonth(s.dataset.ym);
  });
}
window.addEventListener('scroll', loadNearMonths, { passive: true });
/* Month jumps and the sticky month headers (here and on team pages) sit just under the sticky header, via --top-h.
   The observer fires once right away, then whenever the header changes height (resize, rotation, the 900px breakpoint). */
const topBar = document.getElementById('top');
if (topBar) new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', topBar.offsetHeight + 'px')).observe(topBar);
function requestMonth(ym) {
  if (st.seasonReq.has(ym)) return NBA.need('month:' + ym);
  st.seasonReq.add(ym);
  const p = NBA.need('month:' + ym);
  p.then(paintSeason, paintSeason);
  return p;
}
function paintSeason() {
  const el = document.getElementById('season');
  if (!el || UI.route().tab !== 'schedule') return;
  const days = seasonDays();
  if (!days.length) { UI.paint(el, ''); return; }
  const months = [...new Set(days.map(d => d.slice(0, 4) + d.slice(5, 7)))];
  // Live polls re-render every 10 s; only rebuild the season HTML (about a thousand tip times) when something in it changed.
  // A month refetch after its cache runs out changes the key too.
  // The Canadian TV list (each row's service) counts too, so labels fill in when it loads or refreshes
  const key = [days[0], days.length, st.seasonMine, NBA.S.myTeam, NBA.T(NBA.S.myTeam).name, NBA.S.favorites.join(), NBA.S.tz, NBA.isDark(), NBA.S.spoilers, [...st.seasonReq].join(), NBA.status('catv').t,
    ...months.map(ym => { const s = NBA.status('month:' + ym); return s.t + (s.err ? 'e' : ''); })].join('|');
  // _html is cleared when you leave the tab, so coming back always rebuilds
  if (el._seasonKey === key && el._html) {
    months.forEach(ym => { if (st.seasonReq.has(ym)) NBA.use('month:' + ym); });
    loadNearMonths();
    return;
  }
  // The frame (heading, month buttons, an empty section per month) is only rebuilt when it changes. A month that just
  // loaded repaints its own section and nothing else, so the months above it, where you're reading, stay put.
  // While the page is being scrolled, only months still below the screen are filled in; the rest wait for it to settle
  const skel = [days[0], days.length, months.join(), st.seasonMine, NBA.S.myTeam, NBA.T(NBA.S.myTeam).name, NBA.S.tz].join('|');
  if (el._skel !== skel || !el._html) { el._skel = skel; UI.paint(el, seasonSkeleton(days, months)); }
  const moving = UI.pageMoving && UI.pageMoving();
  let held = false;
  months.forEach(ym => {
    const sec = document.getElementById('sm-' + ym);
    if (!sec) return;
    if (moving && sec._html != null && sec.getBoundingClientRect().top < innerHeight) { held = true; return; }
    if (UI.paint(sec, monthHtml(ym, days))) ruleRows(sec.querySelector('.days'));
  });
  if (held) UI.viewHeld = true;
  else el._seasonKey = key;
  loadNearMonths();
}
/* A faint dotted line between each row of day cards, so a short day sitting next to a long one still reads as one row.
   Rows come from where the cards actually land, so it works at any number of columns; one column needs no lines. */
// Each grid is watched for width changes (window resize, a tablet turning, the scrollbar appearing),
// and grids that a repaint replaced are let go so they don't pile up
const ruled = new Set();
const ruleObs = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => {
  const w = Math.round(e.contentRect.width);
  if (e.target._ruleW !== w) { e.target._ruleW = w; ruleRows(e.target); }
})) : null;
function ruleRows(grid) {
  if (!grid) return;
  if (ruleObs) {
    ruled.forEach(g => { if (!g.isConnected) { ruleObs.unobserve(g); ruled.delete(g); } });
    if (!ruled.has(grid) && grid.isConnected) { grid._ruleW = Math.round(grid.clientWidth); ruled.add(grid); ruleObs.observe(grid); }
  }
  grid.querySelectorAll(':scope > .row-rule').forEach(r => r.remove());
  const cards = [...grid.querySelectorAll(':scope > .day')];
  if (cards.length < 3 || cards[1].offsetTop !== cards[0].offsetTop) return;
  let top = cards[0].offsetTop;
  cards.forEach(c => {
    if (c.offsetTop <= top + 1) return;
    const rule = document.createElement('div');
    rule.className = 'row-rule';
    rule.setAttribute('aria-hidden', 'true');
    grid.insertBefore(rule, c);
    // Read the row's top after the line went in, since adding it moves this row down
    top = c.offsetTop;
  });
}
// Window resizes are also caught directly, as a backstop for browsers that report grid widths late. Only a change of
// width: on an iPhone in Safari the toolbar sliding in and out as you scroll fires a resize every time, and redrawing
// every line in the season list then made scrolling up and down judder
let ruleTimer = 0, ruleW = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === ruleW) return;
  ruleW = innerWidth;
  clearTimeout(ruleTimer); ruleTimer = setTimeout(() => document.querySelectorAll('.days').forEach(ruleRows), 150);
});
NBA.after.schedule = (view, changed) => {
  // iPhone Safari doesn't hold the scroll when the games above change height. renderView keeps it when the frame
  // itself was repainted (changed); otherwise only the parts below change, so measure here: whichever of the rest of
  // the season and the Upcoming list (right under the games) is being read
  const season = document.getElementById('season'), up = view.querySelector('#sch-up');
  const anchor = changed ? null : season && season.getBoundingClientRect().top < 0 ? season : up && up.getBoundingClientRect().top < 0 ? up : null;
  const t0 = anchor ? anchor.getBoundingClientRect().top : 0;
  UI.paint(view.querySelector('#sch-main'), schParts.main, true);
  if (UI.paint(up, schParts.up) || changed) up.querySelectorAll('.days').forEach(ruleRows);
  paintBand(); paintSeason();
  if (anchor) { const dy = anchor.getBoundingClientRect().top - t0; if (dy) window.scrollBy(0, dy); }
};
NBA.actions.seasonmine = a => {
  st.seasonMine = !!a.dataset.v;
  paintSeason();
  const b = document.getElementById('season-bump');
  if (b && b.getBoundingClientRect().top < 0) b.scrollIntoView({ block: 'start' });
};
// Jumping ahead loads every month up to the target first, so the page doesn't shift under the scroll
NBA.actions.seasonjump = a => {
  const ym = a.dataset.ym;
  const before = [...document.querySelectorAll('#season .smonth')].map(s => s.dataset.ym).filter(x => x <= ym);
  Promise.allSettled(before.map(requestMonth)).then(() => {
    paintSeason();
    const s = document.getElementById('sm-' + ym);
    if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
};
NBA.actions.jumpto = a => { const el = document.getElementById(a.dataset.to); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

NBA.actions.date = a => {
  const v = +a.dataset.v;
  if (v === 0) NBA.dayParam = '';
  else {
    const cur = NBA.dayParam ? NBA.isoFromParam(NBA.dayParam) : NBA.today;
    const iso = NBA.shiftIso(cur, v);
    NBA.dayParam = iso === NBA.today ? '' : NBA.paramOf(iso);
  }
  NBA.changed();
  NBA.need('day:' + NBA.dayParam).catch(() => {});
};
/* The calendar under the Schedule's date: tap any day of the season, past or future, for its games. It's a dialog
   outside the view, so the live repaints of the games under it don't close it. Days with games get a dot from ESPN's
   season calendar, then the number of games once that month's scoreboard loads, in your team's color when they play */
let calYm = '';
const calMonths = () => {
  const c = NBA.calendar || [], ends = [c[0], c[c.length - 1], NBA.today].filter(Boolean).map(d => d.slice(0, 7)).sort();
  return [ends[0], ends[ends.length - 1]];
};
function calDialog() {
  let d = document.getElementById('calpop');
  if (d) return d;
  d = document.createElement('dialog');
  d.className = 'calpop'; d.id = 'calpop'; d.setAttribute('aria-label', 'Pick a day');
  document.body.appendChild(d);
  // The panel fills the dialog, so a click on the dialog itself is a click on the backdrop around it
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { const b = document.querySelector('.datelbl'); if (b) b.focus({ preventScroll: true }); });
  // Arrow keys move a day or a week, into the next or last month at the edges
  d.addEventListener('keydown', e => {
    const b = e.target.closest && e.target.closest('.cal-d'), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!b || !step) return;
    e.preventDefault();
    const iso = NBA.shiftIso(b.dataset.v, step), [lo, hi] = calMonths(), ym = iso.slice(0, 7);
    if (ym < lo || ym > hi) return;
    if (ym !== calYm) { calYm = ym; paintCal(); }
    const nb = d.querySelector(`.cal-d[data-v="${iso}"]`); if (nb) nb.focus();
  });
  return d;
}
function paintCal() {
  const d = document.getElementById('calpop');
  if (!d || !d.open) return;
  const sel = NBA.dayParam ? NBA.isoFromParam(NBA.dayParam) : NBA.today, [lo, hi] = calMonths();
  const [y, m] = calYm.split('-').map(Number), key = 'month:' + calYm.replace('-', '');
  const month = NBA.use(key), has = new Set(NBA.calendar || []), my = NBA.S.myTeam;
  // Your team's games: the count sits on their color, with dark or light text to suit it
  const tc = my && NBA.T(my).abbr ? NBA.tone(NBA.T(my)) : '', rgb = parseInt((tc || '#000000').slice(1), 16);
  d.style.setProperty('--team', tc || 'var(--accent)');
  d.style.setProperty('--team-ink', tc && .299 * (rgb >> 16) + .587 * (rgb >> 8 & 255) + .114 * (rgb & 255) > 150 ? '#111' : '#fff');
  const cells = Array.from({ length: new Date(y, m - 1, 1).getDay() }, () => '<span></span>');
  for (let i = 1, n = new Date(y, m, 0).getDate(); i <= n; i++) {
    const iso = `${calYm}-${String(i).padStart(2, '0')}`, games = month ? month.days[iso] || [] : null;
    const count = games ? games.length : has.has(iso) ? -1 : 0;
    const mine = games && my && games.some(g => g.away.id === my || g.home.id === my);
    const say = count > 0 ? `, ${count} game${count === 1 ? '' : 's'}${mine ? `, ${NBA.T(my).name || 'your team'} play` : ''}` : count < 0 ? ', games' : ', no games';
    cells.push(`<button class="cal-d${count ? ' has' : ''}${mine ? ' mine' : ''}${iso === NBA.today ? ' today' : ''}" data-act="calday" data-v="${iso}" aria-pressed="${iso === sel}" aria-label="${esc(NBA.fmtDay(iso, { weekday: 'long', month: 'long', day: 'numeric' }) + say)}"${iso === sel ? ' tabindex="0"' : ''}><b>${i}</b><i>${count > 0 ? count : count < 0 ? '•' : ''}</i></button>`);
  }
  const wk = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span>${x}</span>`).join('');
  d.innerHTML = `<div class="cal">
    <div class="cal-h"><button class="ib" data-act="calmon" data-v="-1" aria-label="Previous month"${calYm <= lo ? ' disabled' : ''}>${UI.I.left}</button>
      <b>${esc(NBA.fmtDay(calYm + '-15', { month: 'long', year: 'numeric' }))}</b>
      <button class="ib" data-act="calmon" data-v="1" aria-label="Next month"${calYm >= hi ? ' disabled' : ''}>${UI.I.right}</button></div>
    <div class="cal-wk" aria-hidden="true">${wk}</div>
    <div class="cal-g">${cells.join('')}</div>
    <div class="cal-f"><button class="chip" data-act="calday" data-v="${NBA.today}">Today</button>
      <span class="cal-key">${my ? `<i class="cal-k mine"></i>${esc(NBA.T(my).abbr || 'Your team')} plays` : '<i class="cal-k"></i>Game day'}</span>
      <button class="chip" data-act="calclose">Close</button></div></div>`;
  // Each month's game counts come from one scoreboard request, kept for 2 hours
  if (!month && !NBA.status(key).err) NBA.need(key).then(() => { if (calYm === key.slice(6, 10) + '-' + key.slice(10)) { const f = document.activeElement && document.activeElement.dataset.v; paintCal(); const b = f && d.querySelector(`.cal-d[data-v="${f}"]`); if (b) b.focus(); } }).catch(() => {});
}
NBA.actions.cal = a => {
  const d = calDialog();
  calYm = (NBA.dayParam ? NBA.isoFromParam(NBA.dayParam) : NBA.today).slice(0, 7);
  // On a wide screen the calendar drops down from the date; on a phone it sits in the middle of the screen
  // A phone on its side is wide but short: it gets the centered calendar too, since the dropdown would run off the bottom
  const r = a.getBoundingClientRect(), wide = matchMedia('(min-width:641px) and (min-height:600px)').matches;
  d.classList.toggle('anch', wide);
  d.style.top = wide ? `${r.bottom + scrollY + 8}px` : '';
  d.style.left = wide ? `${Math.max(12, Math.min(r.left + scrollX + r.width / 2 - 170, document.documentElement.clientWidth - 352))}px` : '';
  d.showModal();
  paintCal();
  const s = d.querySelector('.cal-d[aria-pressed="true"]') || d.querySelector('.cal-d'); if (s) s.focus();
};
NBA.actions.calmon = a => {
  const [y, m] = calYm.split('-').map(Number), dt = new Date(y, m - 1 + +a.dataset.v, 1);
  calYm = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  paintCal();
};
// Also used by the off-day buttons (Schedule and Home), where the calendar was never opened and #calpop may not exist yet.
// From Home it lands on the Schedule; the hashchange handler scrolls to the top and re-renders
NBA.actions.calday = a => {
  const iso = a.dataset.v;
  NBA.dayParam = iso === NBA.today ? '' : NBA.paramOf(iso);
  NBA.actions.calclose();
  NBA.need('day:' + NBA.dayParam).catch(() => {});
  if (UI.route().tab !== 'schedule') location.hash = '#schedule';
  else NBA.changed();
};
NBA.actions.calclose = () => { const c = document.getElementById('calpop'); if (c && c.open) c.close(); };
/* On a day without games: the last game day before it and the next one after, from the season's calendar of game days.
   ESPN leaves NBA Cup knockout days out until their matchups are set, so "next" can skip a day that gets games later */
NBA.dayJumps = (iso, back = true) => {
  const cal = NBA.calendar || [], nx = cal.find(d => d > iso), pv = back ? cal.filter(d => d < iso).pop() : null;
  const fmt = d => esc(NBA.fmtDay(d, { weekday: 'short', month: 'short', day: 'numeric' }));
  if (!nx && !pv) return '';
  return `<div class="empty-acts">${pv ? `<button class="chip" data-act="calday" data-v="${esc(pv)}">← ${fmt(pv)}</button>` : ''}${nx ? `<button class="btn primary" data-act="calday" data-v="${esc(nx)}">Next games: ${fmt(nx)} →</button>` : ''}</div>`;
};
NBA.actions.perf = a => { st.perfCat = a.dataset.v; NBA.changed(); };

/* ================= Standings ================= */
V.standings = () => {
  const confs = NBA.use('standings');
  const head = `<div class="sec-h"><h2>Standings</h2><span class="sub">${esc(NBA.SEASON_LABEL)} regular season</span>
    <div class="end">${seg('standmode', st.standMode, [['conf', 'Conference'], ['league', 'League'], ['odds', 'Playoff odds'], ['bracket', 'Bracket']], 'View')}</div></div>`;
  if (!confs) return `<section class="sec">${head}${stateOf('standings', 'standings')}</section>`;
  const fav = new Set(NBA.S.favorites);
  // ESPN BPI projections, as extra columns once they load
  const bpi = NBA.use('bpi'), hasBpi = !!(bpi && bpi.size);
  const bpiCells = r => {
    const b = bpi.get(r.id);
    return `<td class="x1">${b ? projRec(b) : '–'}</td><td class="x1">${b ? esc(b.probmakeplayoffsD || '–') : '–'}</td><td class="x2">${b ? esc(b.probwintitleD || '–') : '–'}</td>`;
  };
  const table = (caption, rows, opts = {}) => `<div class="card"><div class="card-b st-wrap"><div class="tblwrap"><table class="tbl"><caption>${esc(caption)}</caption>
    <thead><tr><th class="n" scope="col">#</th><th class="tm" scope="col">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">Pct</th><th scope="col">GB</th>
      ${opts.conf ? '<th scope="col">Conf</th>' : ''}<th class="x1" scope="col">Home</th><th class="x1" scope="col">Road</th><th scope="col">L10</th><th scope="col">Strk</th>
      <th class="x2" scope="col">PPG</th><th class="x2" scope="col">Opp</th><th class="x2" scope="col">Diff</th>
      ${hasBpi ? '<th class="x1" scope="col" title="ESPN BPI projected record">Proj</th><th class="x1" scope="col">Playoffs</th><th class="x2" scope="col">Title</th>' : ''}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="click${fav.has(r.id) ? ' fav' : ''}${!opts.conf && r.seed === 6 ? ' cut' : ''}${!opts.conf && r.seed === 10 ? ' cut2' : ''}" data-act="team" data-id="${r.id}">
      <td class="n">${opts.conf ? i + 1 : r.seed ?? ''}</td><td class="tm"><span>${UI.logo(NBA.T(r.id).logo ? NBA.T(r.id) : r, 22)}<span class="full">${esc(r.name)}</span><span class="abbr">${esc(r.abbr)}</span></span></td>
      <td>${r.w}</td><td>${r.l}</td><td>${esc(r.pct)}</td><td>${esc(opts.gb ? opts.gb(r) : r.gb)}</td>${opts.conf ? `<td>${esc(r.conf)} ${r.seed ?? ''}</td>` : ''}
      <td class="x1">${esc(r.home)}</td><td class="x1">${esc(r.road)}</td><td>${esc(r.l10)}</td>
      ${NBA.S.spoilers ? '<td>–</td>' : `<td class="${/^W/.test(r.strk) ? 'w' : /^L/.test(r.strk) ? 'lo' : ''}">${esc(r.strk)}</td>`}
      <td class="x2">${NBA.fix(r.ppg)}</td><td class="x2">${NBA.fix(r.opp)}</td><td class="x2">${r.diff > 0 ? '+' : ''}${NBA.fix(r.diff)}</td>${hasBpi ? bpiCells(r) : ''}</tr>`).join('')}</tbody></table></div></div></div>`;
  const bpiNote = hasBpi ? '<span>Proj, Playoffs and Title are ESPN BPI projections</span>' : '';
  let body;
  if (st.standMode === 'odds') body = playoffOdds(confs, bpi, fav);
  else if (st.standMode === 'bracket' && UI.bracket) body = UI.bracket(confs, bpi);
  else if (st.standMode === 'league') {
    const all = confs.flatMap(c => c.rows).sort((a, b) => b.pctV - a.pctV || b.diff - a.diff);
    // ESPN's gamesBehind is per conference, so measure league GB from the league leader. The leader is the best
    // wins-minus-losses, not the top pct, so an early 4-0 above a 5-0 can't put anyone at a negative GB.
    const L = all.reduce((a, b) => b.w - b.l > a.w - a.l ? b : a, all[0]);
    const gb = r => { const g = ((L.w - r.w) + (r.l - L.l)) / 2; return g ? String(g) : '-'; };
    body = table('League', all, { conf: true, gb }) + (bpiNote ? `<div class="legend">${bpiNote}</div>` : '');
  } else {
    // On phones the two conferences sit side by side in a swipe track; it opens on your team's conference.
    // The selected tab is set after each paint (after.standings), so swiping doesn't change this HTML and force a rebuild.
    if (st.confIdx == null) st.confIdx = Math.max(0, confs.findIndex(c => c.rows.some(r => r.id === NBA.S.myTeam)));
    body = `<div class="conf-tabs" role="tablist" aria-label="Conference">${confs.map((c, i) => `<button role="tab" data-act="confgo" data-i="${i}" aria-selected="false">${esc(conferenceName(c.abbr))}</button>`).join('')}</div>
      <div class="st-pair" id="st-pair">${confs.map(c => table(c.name, c.rows)).join('')}</div>
      <div class="legend"><span><i class="l1"></i>Top 6 make the playoffs</span><span><i class="l2"></i>7–10 go to the play-in</span>${fav.size ? '<span>Your highlighted teams are shaded</span>' : ''}${bpiNote}<span class="ph-only">Swipe sideways to switch conferences</span><span>Click a team for its page</span></div>`;
  }
  return `<section class="sec">${head}${body}</section>`;
};
NBA.actions.standmode = a => { st.standMode = a.dataset.v; NBA.changed(); };
// BPI's projected record, rounded so the two halves still add up to the full season
function projRec(b) {
  const w = Math.round(b.projectedw), l = Math.round(b.projectedw + b.projectedl) - w;
  return Number.isFinite(w) && Number.isFinite(l) ? `${w}-${l}` : '–';
}
/* Playoff odds from ESPN's BPI season simulation: each conference in projected order, with the chance of a top-6 seed,
   of the play-in, of making the playoffs (play-in wins included), of each round and of the title. These BPI stats are
   0-100 (the per-seed ones are 0-1 fractions and aren't used here). Narrow cards show the columns that fit: the
   round-by-round ones drop first. On phones the conferences swipe like the Conference view */
const oddsPct = v => !Number.isFinite(v) ? '–' : v >= 99.5 ? '>99%' : v === 0 ? '0%' : v < 0.1 ? '<0.1%' : v < 10 ? v.toFixed(1) + '%' : Math.round(v) + '%';
function playoffOdds(confs, bpi, fav) {
  if (!bpi || !bpi.size) return stateOf('bpi', "ESPN's playoff odds");
  const COLS = [['top6seed', 'Top 6', ''], ['playinchance', 'Play-in', ''], ['probmakeplayoffs', 'Playoffs', ''], ['probmakeconfsemi', '2nd rd', 'x1'],
    ['probmakeconfchamp', 'Conf finals', 'x1'], ['probmaketitlegame', 'Finals', 'x2'], ['probwintitle', 'Title', '']];
  // Each chance is tinted by its size, so the contenders and the long shots read at a glance
  const cell = (b, [k, , x]) => { const v = b ? b[k] : NaN; return `<td class="pc${x ? ' ' + x : ''}" style="--a:${Number.isFinite(v) ? Math.round(Math.min(100, v) * .3) : 0}%">${oddsPct(v)}</td>`; };
  const table = c => {
    const rows = c.rows.map(r => ({ r, b: bpi.get(r.id) })).sort((x, y) => ((y.b && y.b.projectedw) ?? -1) - ((x.b && x.b.projectedw) ?? -1));
    return `<div class="card"><div class="card-b st-wrap"><div class="tblwrap"><table class="tbl odds-tbl"><caption>${esc(c.name)}</caption>
      <thead><tr><th class="n" scope="col">#</th><th class="tm" scope="col">Team</th><th scope="col" title="Projected record">Proj</th>${COLS.map(([, l, x]) => `<th scope="col"${x ? ` class="${x}"` : ''}>${l}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(({ r, b }, i) => `<tr class="click${fav.has(r.id) ? ' fav' : ''}${i === 5 ? ' cut' : ''}${i === 9 ? ' cut2' : ''}" data-act="team" data-id="${r.id}">
        <td class="n">${i + 1}</td><td class="tm"><span>${UI.logo(NBA.T(r.id).logo ? NBA.T(r.id) : r, 22)}<span class="full">${esc(r.name)}</span><span class="abbr">${esc(r.abbr)}</span></span></td>
        <td>${b ? projRec(b) : '–'}</td>${COLS.map(col => cell(b, col)).join('')}</tr>`).join('')}</tbody></table></div></div></div>`;
  };
  if (st.confIdx == null) st.confIdx = Math.max(0, confs.findIndex(c => c.rows.some(r => r.id === NBA.S.myTeam)));
  return `<div class="conf-tabs" role="tablist" aria-label="Conference">${confs.map((c, i) => `<button role="tab" data-act="confgo" data-i="${i}" aria-selected="false">${esc(conferenceName(c.abbr))}</button>`).join('')}</div>
    <div class="st-pair odds-pair" id="st-pair">${confs.map(table).join('')}</div>
    <div class="legend"><span>ESPN BPI simulation of the rest of the season · updates hourly</span><span>Ordered by projected wins</span><span><i class="l1"></i>Projected top 6</span><span><i class="l2"></i>Projected play-in</span>
      <span>Playoffs includes getting in through the play-in</span><span class="ph-only">Swipe sideways to switch conferences</span><span>Click a team for its page</span></div>`;
}
const confSlides = track => [...track.children];
const markConf = (view, i) => view.querySelectorAll('.conf-tabs [role=tab]').forEach((b, k) => b.setAttribute('aria-selected', String(k === i)));
NBA.actions.confgo = a => {
  const track = document.getElementById('st-pair'), i = +a.dataset.i;
  if (!track) return;
  st.confIdx = i;
  markConf(document, i);
  const s = confSlides(track);
  track.scrollTo({ left: s[i].offsetLeft - s[0].offsetLeft, behavior: 'smooth' });
};
NBA.after.standings = (view, changed) => {
  const track = view.querySelector('#st-pair');
  if (!track) return;
  const s = confSlides(track);
  // Re-renders replace the track, so put it back on the conference being viewed
  if (changed && s[st.confIdx] && track.scrollWidth > track.clientWidth + 4) track.scrollLeft = s[st.confIdx].offsetLeft - s[0].offsetLeft;
  if (changed) markConf(view, st.confIdx);
  if (track._bound) return;
  track._bound = true;
  track.addEventListener('scroll', () => {
    const x = track.scrollLeft;
    let best = 0;
    s.forEach((el, k) => { if (Math.abs(el.offsetLeft - s[0].offsetLeft - x) < Math.abs(s[best].offsetLeft - s[0].offsetLeft - x)) best = k; });
    if (best !== st.confIdx) { st.confIdx = best; markConf(view, best); }
  }, { passive: true });
};
NBA.actions.team = a => { location.hash = '#teams/' + a.dataset.id; };

/* ================= Stats ================= */
const HERO = { game: ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm'], total: ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm'] };
const MINI = { game: ['fgp', 'tpp', 'ftp', 'ts', 'efg', 'pra', 'stocks', 'astTo', 'min', 'dd', 'td', 'tov'], total: ['fgm', 'ftm', 'pra', 'stocks', 'min', 'dd', 'td', 'tov', 'pf', 'gp'] };
V.stats = () => {
  // This season's leaders, or every season (the all-time leaders, js/alltime.js)
  const view = st.statsView === 'alltime' && NBA.allTimeView ? 'alltime' : 'season';
  const viewSeg = seg('statsview', view, [['season', 'This season'], ['alltime', 'All-time']], 'Leaders from');
  if (view === 'alltime') return NBA.allTimeView(viewSeg);
  const players = NBA.use('players');
  NBA.use('standings');
  const per = NBA.use('per'), teams = NBA.use('teamstats');
  const mode = NBA.S.statsMode === 'total' ? 'total' : 'game';
  const head = `<div class="sec-h"><h2>Stats</h2><span class="sub">${esc(NBA.SEASON_LABEL)} season leaders · ${mode === 'total' ? 'season totals' : 'per game, qualified players'}</span>
    <div class="end">${seg('statsmode', mode, [['game', 'Per game'], ['total', 'Totals']], 'Stat type')}</div></div>
    <div class="stats-view">${viewSeg}</div>`;
  if (!players) return `<section class="sec">${head}${stateOf('players', 'player stats')}</section>`;
  const heroes = HERO[mode].map(k => leadCard(k, mode)).join('');
  let minis = pmCard(NBA.use('pmlead'), mode) + MINI[mode].map(k => miniCard(k, mode)).join('');
  if (mode === 'game' && per && per.length) {
    // ESPN's PER list isn't qualified (a 2-minute cameo can top it), so keep rotation players, as plus-minus does
    const sm = NBA.standingsMap();
    const rows = per.map(p => [p, NBA.playerById(p.id)]).filter(([, pl]) => pl && pl.min >= 20 && NBA.qualifies(pl, null, sm)).slice(0, 5);
    if (rows.length >= 3) minis = `<div class="card mini"><div class="card-h"><h3>Player efficiency</h3><div class="end">PER</div></div><ol class="rank">${rows.map(([p, pl], i) => `<li data-act="player" data-id="${esc(p.id)}" style="cursor:pointer"><span class="rk">${i + 1}</span><span class="nm">${esc(pl.name)}<small>${esc(pl.team)}</small></span><span class="v">${esc(p.display)}</span></li>`).join('')}</ol></div>` + minis;
  }
  return `<section class="sec">${head}<div class="lead-grid">${heroes}</div></section>
    <section class="sec"><div class="sec-h"><h3>More leaders</h3><span class="sub">Shooting and efficiency leaders use the NBA's minimum-attempt rules, scaled to games played so far</span></div><div class="mini-grid">${minis}</div></section>
    <section class="sec">${teamTable(teams)}</section>
    <section class="sec">${playerTable(players, mode)}</section>
    <p class="note">Plus-minus covers rotation players (20+ minutes a game with enough games played) and refreshes every few hours.</p>`;
};
function pmCard(rows, mode) {
  const head = `<div class="card-h"><h3>Plus-minus</h3><div class="end">${mode === 'total' ? 'Season total' : 'Per game'}</div></div>`;
  if (!rows) return `<div class="card mini">${head}<p class="note" style="padding:var(--pad)">${NBA.status('pmlead').err ? "Couldn't load plus-minus from ESPN." : 'Adding up plus-minus for rotation players…'}</p></div>`;
  if (!rows.length) return `<div class="card mini">${head}<p class="note" style="padding:var(--pad)">No plus-minus leaders yet.</p></div>`;
  const val = r => mode === 'total' ? r.total : r.total / Math.max(1, r.gp);
  const list = rows.slice().sort((a, b) => val(b) - val(a)).slice(0, 5);
  return `<div class="card mini">${head}<ol class="rank">${list.map((r, i) => {
    const p = NBA.playerById(r.id) || {};
    const v = val(r);
    return `<li data-act="player" data-id="${r.id}" style="cursor:pointer"><span class="rk">${i + 1}</span><span class="nm">${esc(p.name || '')}<small>${esc(p.team || '')}</small></span><span class="v">${v > 0 ? '+' : ''}${mode === 'total' ? Math.round(v) : NBA.fix(v)}</span></li>`;
  }).join('')}</ol></div>`;
}
function leadCard(k, mode) {
  const d = NBA.STATS[k], list = NBA.leaders({ stat: k, mode, limit: 8 });
  if (!list.length) return '';
  const top = list[0], v = p => NBA.statFmt(k, NBA.statValue(k, p, mode), mode);
  return `<div class="card lead-card"><div class="card-h"><h3>${esc(d.label)}</h3><div class="end"><span class="eyebrow">${mode === 'total' ? 'Total' : 'Per game'}</span></div></div>
    <div class="top1" data-act="player" data-id="${top.id}">${UI.hs(top.headshot, '', 264)}<div><div class="nm">${esc(top.name)}</div><div class="tm">${esc(top.team)} · ${esc(top.pos)} · ${top.gp} GP</div></div><div class="val">${v(top)}</div></div>
    <ol class="rank">${list.slice(1).map((p, i) => `<li data-act="player" data-id="${p.id}" style="cursor:pointer"><span class="rk">${i + 2}</span><span class="nm">${esc(p.name)}<small>${esc(p.team)}</small></span><span class="v">${v(p)}</span></li>`).join('')}</ol></div>`;
}
function miniCard(k, mode) {
  const d = NBA.STATS[k], list = NBA.leaders({ stat: k, mode, limit: 5 });
  if (!list.length) return '';
  return `<div class="card mini"><div class="card-h"><h3>${esc(d.label)}</h3><div class="end">${esc(d.short)}</div></div>
    <ol class="rank">${list.map((p, i) => `<li data-act="player" data-id="${p.id}" style="cursor:pointer"><span class="rk">${i + 1}</span><span class="nm">${esc(p.name)}<small>${esc(p.team)}</small></span><span class="v">${NBA.statFmt(k, NBA.statValue(k, p, mode), mode)}</span></li>`).join('')}</ol></div>`;
}
const TEAM_COLS = [['ppg', 'PPG'], ['oppg', 'Opp PPG'], ['diff', 'Diff'], ['fgp', 'FG%'], ['tpp', '3P%'], ['ftp', 'FT%'], ['rpg', 'REB'], ['apg', 'AST'], ['tov', 'TOV'], ['spg', 'STL'], ['bpg', 'BLK'], ['tpa', '3PA']];
function teamTable(teams) {
  const head = `<div class="sec-h"><h3>Team stats</h3><span class="sub">Per game · click a column to sort, a team to open it</span></div>`;
  if (!teams) return head + stateOf('teamstats', 'team stats');
  const s = st.tsSort;
  const rows = teams.slice().sort((a, b) => (s.desc ? 1 : -1) * ((b[s.k] ?? 0) - (a[s.k] ?? 0)));
  const fmt = (k, v) => k === 'diff' ? (v > 0 ? '+' : '') + NBA.fix(v) : NBA.fix(v);
  return head + `<div class="card"><div class="card-b"><div class="tblwrap"><table class="tbl">
    <thead><tr><th class="n" scope="col">#</th><th class="tm sticky" scope="col">Team</th>${TEAM_COLS.map(([k, l]) => `<th scope="col"><button class="sortb${s.k === k ? ' on' : ''}" data-act="tsort" data-k="${k}">${l}${s.k === k ? (s.desc ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead>
    <tbody>${rows.map((t, i) => `<tr class="click${NBA.S.favorites.includes(t.id) ? ' fav' : ''}" data-act="team" data-id="${t.id}"><td class="n">${i + 1}</td>
      <td class="tm sticky"><span>${UI.logo(NBA.T(t.id), 22)}${esc(NBA.T(t.id).name || t.name)}</span></td>
      ${TEAM_COLS.map(([k]) => `<td title="Ranks ${NBA.ord(t.rank[k])} in the league">${fmt(k, t[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></div>`;
}
const PCOLS = [['gp', 'GP'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['tov', 'TOV'], ['tpm', '3PM'], ['fgp', 'FG%'], ['tpp', '3P%'], ['ftp', 'FT%'], ['ts', 'TS%']];
/* The All players table: the heading and the search field are part of the page, and the count, the table and Show more
   are painted into #ps-body on their own (NBA.after.stats), so typing a name repaints only those and never replaces the
   field being typed in (or the rest of the page) */
let psBody = '';
function playerTable(players, mode) {
  psBody = playerRows(players, mode);
  // Only the 30 real teams carry a conference (from standings); NBA Cup placeholders and All-Star teams don't
  const teams = [...NBA.teams.values()].filter(t => t.abbr && t.conf).sort((a, b) => (a.full || '').localeCompare(b.full || ''));
  return `<div class="sec-h"><h3>All players</h3><span class="sub">${mode === 'total' ? 'Season totals' : 'Per game'}</span>
      <div class="end tools"><label class="sr" for="pq">Find a player</label><input class="field" id="pq" data-in="pq" type="search" placeholder="Find a player">
      <label class="sr" for="pteam">Team</label><select id="pteam" data-ch="pteam"><option value="">All teams</option>${teams.map(t => `<option value="${t.id}" ${st.pteam === t.id ? 'selected' : ''}>${esc(t.full)}</option>`).join('')}</select></div></div>
    <div id="ps-body"></div>`;
}
function playerRows(players, mode) {
  const s = st.psort;
  let list = players.filter(p => p.gp > 0);
  if (st.pteam) list = list.filter(p => p.teamId === st.pteam);
  if (st.pq) { const q = st.pq.toLowerCase(); list = list.filter(p => p.name.toLowerCase().includes(q) || (p.team || '').toLowerCase() === q); }
  const val = p => NBA.statValue(s.k, p, mode);
  list.sort((a, b) => (s.desc ? 1 : -1) * ((Number.isFinite(val(b)) ? val(b) : -1e9) - (Number.isFinite(val(a)) ? val(a) : -1e9)));
  const total = list.length;
  list = list.slice(0, st.plimit);
  return `<p class="note ps-count" aria-live="polite">${total} player${total === 1 ? '' : 's'}${st.pq || st.pteam ? (total === 1 ? ' matches' : ' match') : ''}</p>
    <div class="card"><div class="card-b"><div class="tblwrap" data-sx="ps-tbl"><table class="tbl">
      <thead><tr><th class="l sticky" scope="col">Player</th><th class="l" scope="col">Team</th><th class="l" scope="col">Pos</th>${PCOLS.map(([k, l]) => `<th scope="col"><button class="sortb${s.k === k ? ' on' : ''}" data-act="psort" data-k="${k}">${l}${s.k === k ? (s.desc ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${list.map(p => `<tr class="click" data-act="player" data-id="${p.id}"><td class="l sticky"><b>${esc(p.name)}</b></td><td class="l">${esc(p.team)}</td><td class="l">${esc(p.pos)}</td>
        ${PCOLS.map(([k]) => `<td>${NBA.statFmt(k, NBA.statValue(k, p, mode), mode)}</td>`).join('')}</tr>`).join('') || `<tr><td class="l" colspan="${PCOLS.length + 3}">No players match.</td></tr>`}</tbody></table></div>
      ${total > list.length ? `<div style="padding-top:12px"><button class="btn" data-act="pmore">Show ${Math.min(50, total - list.length)} more</button></div>` : ''}</div></div>`;
}
NBA.actions.statsview = a => { st.statsView = a.dataset.v; window.scrollTo(0, 0); NBA.changed(); };
NBA.actions.statsmode = a => { NBA.S.statsMode = a.dataset.v; NBA.save(); NBA.changed(); };
NBA.actions.tsort = a => { const k = a.dataset.k; st.tsSort = st.tsSort.k === k ? { k, desc: !st.tsSort.desc } : { k, desc: !['oppg', 'tov'].includes(k) }; NBA.changed(); };
NBA.actions.psort = a => { const k = a.dataset.k; st.psort = st.psort.k === k ? { k, desc: !st.psort.desc } : { k, desc: true }; NBA.changed(); };
NBA.actions.pmore = () => { st.plimit += 50; NBA.changed(); };
NBA.after.stats = view => {
  const q = view.querySelector('#pq');
  if (q && q.value !== st.pq) q.value = st.pq;
  UI.paint(view.querySelector('#ps-body'), psBody);
};
NBA.changes.pq = t => {
  st.pq = t.value; st.plimit = 50;
  const players = NBA.data('players'), el = document.getElementById('ps-body');
  if (players && el) UI.paint(el, psBody = playerRows(players, NBA.S.statsMode === 'total' ? 'total' : 'game'));
};
NBA.changes.pteam = t => { st.pteam = t.value; st.plimit = 50; NBA.changed(); };
NBA.actions.player = a => UI.openPlayer(a.dataset.id, a);

/* ================= Odds ================= */
V.odds = () => {
  const markets = NBA.use('futures');
  NBA.use('players'); NBA.use('standings');
  const tomorrow = NBA.paramOf(NBA.shiftIso(NBA.today, 1));
  const days = [NBA.use('day:'), NBA.use('day:' + tomorrow)];
  const head = `<div class="sec-h"><h2>Odds</h2><span class="sub">DraftKings via ESPN · American odds · the % is the implied chance before the sportsbook's margin</span></div>`;
  if (!markets) return `<section class="sec">${head}${stateOf('futures', 'odds')}</section>`;
  const find = re => markets.find(m => re.test(m.name));
  const used = new Set();
  const take = re => { const m = find(re); if (m) used.add(m.id); return m; };
  const champ = take(/^Winner$|Champion/i), east = take(/Eastern Conference - Winner/i), west = take(/Western Conference - Winner/i);
  const mvp = take(/MVP/i), smoy = take(/6th Man|Sixth/i), coy = take(/Coach/i), clutch = take(/Clutch/i), roy = take(/Rookie/i), dpoy = take(/Defensive/i), mip = take(/Improved/i);
  const cup = take(/NBA Cup Winner|Tournament Winner/i);
  const divisions = markets.filter(m => /Division/i.test(m.name)); divisions.forEach(m => used.add(m.id));
  const groups = markets.filter(m => /Group/i.test(m.name)); groups.forEach(m => used.add(m.id));
  const rest = markets.filter(m => !used.has(m.id));
  const card = (m, title, opts = {}) => m ? `<div class="card ${opts.cls || ''}"><div class="card-h"><h3>${esc(title || m.name)}</h3><div class="end"><span class="eyebrow">${esc(m.provider)}</span></div></div>${oddsList(m, opts)}</div>` : '';
  const awards = [[mvp, 'MVP'], [roy, 'Rookie of the Year'], [dpoy, 'Defensive Player of the Year'], [smoy, 'Sixth Man of the Year'], [mip, 'Most Improved Player'], [clutch, 'Clutch Player of the Year'], [coy, 'Coach of the Year']].filter(x => x[0]);
  // When ESPN's feed has no Rookie of the Year market, show the rookie race by the numbers instead
  const rookieRace = () => {
    if (roy) return '';
    NBA.loadRosters();
    const list = NBA.rookies();
    const h = `<div class="card-h"><h3>Rookie of the Year race</h3><div class="end"><span class="eyebrow">No odds posted</span></div></div>`;
    if (!list) return `<div class="card">${h}<p class="loading">Finding this year's rookies…</p></div>`;
    const top = list.filter(p => p.gp >= 2).map(p => ({ p, v: NBA.gameScore(p) })).sort((a, b) => b.v - a.v).slice(0, 8);
    return `<div class="card">${h}<p class="note" style="padding:12px var(--pad) 0">DraftKings isn't offering Rookie of the Year odds through ESPN right now, so this ranks rookies by Game Score per game. Real odds show here as soon as they're posted.</p>
      <ol class="rank">${top.map((x, i) => `<li data-act="player" data-id="${x.p.id}" style="cursor:pointer"><span class="rk">${i + 1}</span><span class="nm">${esc(x.p.name)}<small>${esc(x.p.team)} · ${NBA.fix(x.p.pts)} pts, ${NBA.fix(x.p.reb)} reb, ${NBA.fix(x.p.ast)} ast</small></span><span class="v">${NBA.fix(x.v)}</span></li>`).join('')}</ol></div>`;
  };
  return `<section class="sec">${head}<div class="odds-grid">
      ${card(champ, 'NBA Championship', { cls: 'w8', cols: 2, limit: 30 })}
      ${gameLines(days)}
      ${awards.map(([m, t], i) => card(m, t, { cls: i === 0 ? 'w6' : '', limit: i === 0 ? 15 : 8, athletes: true })).join('')}
      ${rookieRace()}
      ${east || west ? `<div class="card w6"><div class="card-h"><h3>Conference winners</h3><div class="end"><span class="eyebrow">DraftKings</span></div></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))">${[[east, 'East'], [west, 'West']].filter(x => x[0]).map(([m, l]) => `<div><div class="eyebrow" style="padding:12px var(--pad) 0">${l}</div>${oddsList(m, { limit: 15 })}</div>`).join('')}</div></div>` : ''}
      ${card(cup, 'NBA Cup winner', { limit: 12 })}
      ${divisions.length ? `<div class="card w12"><div class="card-h"><h3>Division winners</h3></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${divisions.map(m => `<div><div class="eyebrow" style="padding:12px var(--pad) 0">${esc(m.name.replace(/.*Conference\s*-\s*/i, ''))}</div>${oddsList(m, { limit: 5 })}</div>`).join('')}</div></div>` : ''}
      ${groups.length ? `<div class="card w12"><div class="card-h"><h3>NBA Cup groups</h3></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${groups.map(m => `<div><div class="eyebrow" style="padding:12px var(--pad) 0">${esc(m.name.replace(/NBA Cup\s*/i, ''))}</div>${oddsList(m, { limit: 5 })}</div>`).join('')}</div></div>` : ''}
      ${rest.map(m => card(m, m.name, { limit: 8 })).join('')}
    </div><p class="note">Odds change constantly and are shown for information only. Implied chances across a market add up to more than 100% because of the sportsbook's margin.</p></section>`;
};
function oddsList(m, { limit = 10, cols = 1 } = {}) {
  const list = m.entries.slice(0, limit);
  const max = Math.max(...list.map(e => e.implied), .01);
  const fav = new Set(NBA.S.favorites);
  const coachMarket = /Coach/i.test(m.name || '');
  return `<ol class="olist" style="--cols:${cols}">${list.map((e, i) => {
    let img, name, sub = '', isFav = false, act = '';
    // A row opens the team's page or the player's card (coaches have no card)
    if (e.kind === 'team') {
      const t = NBA.T(e.id); isFav = fav.has(e.id);
      // Phones show the nickname ("Thunder"), which fits where "Oklahoma City Thunder" was cut to a few letters
      const full = t.full || t.name || 'Team ' + e.id;
      img = UI.logo(t, 30); name = `<span class="full">${esc(full)}</span><span class="abbr">${esc(t.name || full)}</span>`;
      if (t.abbr) act = ` data-act="team" data-id="${esc(e.id)}"`;
    } else {
      const a = NBA.athleteInfo(e.id) || {};
      const t = a.teamId ? NBA.T(a.teamId) : null; isFav = !!(t && fav.has(t.id));
      // Coaches get their team's logo rather than a photo
      img = (a.coach || coachMarket) ? (t ? UI.logo(t, 30) : '<span></span>')
        : a.headshot ? `<img class="hs" src="${esc(NBA.img(a.headshot, 132))}" alt="" loading="lazy" decoding="async">` : (t ? UI.logo(t, 30) : '<span></span>');
      name = esc(a.name || 'Loading…'); sub = [t && t.abbr, a.coach ? 'Coach' : ''].filter(Boolean).join(' · ');
      if (!a.coach && !coachMarket) act = ` data-act="player" data-id="${esc(e.id)}"`;
    }
    const pct = e.implied * 100;
    return `<li class="${isFav ? 'fav' : ''}"${act ? `${act} role="button" tabindex="0"` : ''}><span class="rk">${i + 1}</span>${img}<span class="nm">${name}${sub ? `<small>${esc(sub)}</small>` : ''}</span>
      <span class="od">${esc(e.odds)}</span><span class="ibar">${pct < 1 ? '<1' : pct.toFixed(0)}%<i style="width:${(e.implied / max * 100).toFixed(1)}%"></i></span></li>`;
  }).join('')}</ol>`;
}
function gameLines(days) {
  const games = days.filter(Boolean).flatMap(d => d.games).filter(g => g.state === 'pre');
  const withOdds = games.filter(g => g.odds && (g.odds.details || g.odds.awayML));
  const mv = txt => txt ? `<br><small class="mut">${esc(txt)}</small>` : '';
  const body = withOdds.length ? `<div class="tblwrap"><table class="tbl lines-tbl"><thead><tr><th class="l" scope="col">Game</th><th scope="col">Line</th><th scope="col">O/U</th><th scope="col">Moneyline</th></tr></thead>
    <tbody>${withOdds.map(g => {
      const o = g.odds;
      const mlMove = [UI.moved(o.mlAway, g.away.abbr + ' '), UI.moved(o.mlHome, g.home.abbr + ' ')].filter(Boolean).join(', ');
      return `<tr class="click" data-act="game" data-id="${g.id}"><td class="l"><b>${esc(g.away.abbr)} @ ${esc(g.home.abbr)}</b><br><span class="mut">${esc(NBA.fmtDate(g.date, { weekday: 'short' }))} ${esc(NBA.fmtTime(g.date))}</span></td>
      <td>${esc(o.details)}${mv(UI.moved(o.spreadHome, g.home.abbr + ' '))}</td><td>${esc(o.ou)}${mv(UI.moved(o.total))}</td>
      <td>${esc(g.away.abbr)} ${esc(o.awayML)}<br>${esc(g.home.abbr)} ${esc(o.homeML)}${mv(mlMove)}</td></tr>`;
    }).join('')}</tbody></table></div>`
    : `<p class="empty">${games.length ? 'DraftKings posts game lines on game day. None are up yet for the next games.' : 'No upcoming games today or tomorrow.'}</p>`;
  return `<div class="card"><div class="card-h"><h3>Game lines</h3><div class="end"><span class="eyebrow">DraftKings · today & tomorrow</span></div></div><div class="card-b" style="padding-block:6px">${body}
    ${withOdds.length ? '<p class="note" style="padding-top:8px">"Opened" shows where a line started when DraftKings has moved it since. ESPN only carries DraftKings, so other sportsbooks aren\'t listed.</p>' : ''}</div></div>`;
}

/* ================= Injuries & News ================= */
// Home's "More" under the headlines opens on the News side of the phone's Injuries | News switch
NBA.actions.gonews = () => { st.newsPane = 'news'; if (UI.route().tab === 'news') NBA.changed(); else location.hash = '#news'; };
V.news = () => {
  const news = NBA.use('news:'), inj = NBA.use('injuries');
  NBA.use('standings');
  let newsHtml;
  if (!news) newsHtml = stateOf('news:', 'headlines');
  else {
    const items = news.filter(a => a.links && a.links.web && a.links.web.href && NBA.newsSafe(a)).slice(0, 25);
    newsHtml = items.length ? `<div class="news-grid">${items.map((a, i) => storyCard(a, i === 0)).join('')}</div>` : '<p class="empty">No headlines right now.</p>';
  }
  // In one column (phones, narrow windows) the injury report would start below 25 headlines, so a switch shows one or the
  // other, injuries first: checking who's out is what the tab is opened for. Wide screens show both side by side
  const pane = st.newsPane === 'news' ? 'news' : 'inj';
  const sw = `<div class="news-switch" role="group" aria-label="Show">${[['inj', 'Injuries'], ['news', 'News']].map(([v, l]) => `<button data-act="newspane" data-v="${v}" aria-pressed="${pane === v}">${l}</button>`).join('')}</div>`;
  return `${sw}<div class="news-layout pane-${pane}"><section class="sec inj-top">${injuryStars(inj)}</section>
    <section class="sec news-sec"><div class="sec-h"><h2>News</h2><span class="sub">ESPN · updates every few minutes${NBA.S.spoilers ? ' · recaps and result headlines hidden' : ''}</span></div>${newsHtml}</section>
    <section class="sec inj-sec">${injuryPanel(inj)}</section></div>`;
};
NBA.actions.newspane = a => { st.newsPane = a.dataset.v; NBA.changed(); };
/* The 20 biggest names on the injury report and how long they're expected to be out. Star power is this season's
   salary from ESPN rosters, or this season's Game Score for players outplaying their contract, whichever is higher. */
function injuryStars(inj) {
  const head = `<div class="sec-h"><h2>Biggest names out</h2><span class="sub">Top 20 by star power · refreshes every 10 minutes</span></div>`;
  if (!inj) return head + stateOf('injuries', 'the injury report');
  NBA.loadRosters(); NBA.use('players');
  const bio = new Map();
  (NBA.data('standings') || []).flatMap(c => c.rows).forEach(r => { const ro = NBA.data('roster:' + r.id); if (ro) ro.players.forEach(p => bio.set(p.id, p)); });
  const star = i => {
    const salary = ((bio.get(i.id) || {}).salary || 0) / 1e6, p = NBA.playerById(i.id);
    return Math.max(salary / 2.2, p && p.gp >= 2 ? NBA.gameScore(p) : 0);
  };
  const list = inj.flatMap(g => g.list.map(i => ({ ...i, teamId: g.teamId, s: star(i) }))).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 20);
  if (!list.length) return head + `<div class="card"><p class="empty">${bio.size ? 'No one notable is on the injury report.' : 'Ranking the injury report…'}</p></div>`;
  const season = (NBA.calendar || []).slice(-1)[0];
  const howLong = i => {
    const ret = (i.ret || '').slice(0, 10);
    if (!ret) return /out/i.test(i.status) ? 'No timetable yet' : 'Day to day';
    if (season && ret > season) return 'Likely out for the season';
    const days = Math.round((NBA.dateOfIso(ret) - NBA.dateOfIso(NBA.today)) / 86400000);
    const when = NBA.fmtDay(ret, { month: 'short', day: 'numeric' });
    return days <= 1 ? 'Could return any day' : days < 14 ? `About ${days} days · ${when}` : `About ${Math.round(days / 7)} weeks · ${when}`;
  };
  return head + `<div class="card"><ol class="inj-stars">${list.map((i, n) => {
    const t = NBA.T(i.teamId);
    return `<li data-act="player" data-id="${esc(i.id)}"><span class="rk">${n + 1}</span>${UI.hs(i.headshot)}
      <span class="nm"><b>${esc(i.name)}</b><small>${t.logo ? UI.logo(t, 16) : ''}${esc(t.abbr || '')}${i.pos ? ' · ' + esc(i.pos) : ''}${i.type ? ' · ' + esc([i.side, i.type].filter(Boolean).join(' ')) : ''}</small><em>${esc(howLong(i))}</em></span>
      ${statusPill(i.status)}</li>`;
  }).join('')}</ol></div>`;
}
const NEWS_TYPE = { HeadlineNews: 'News', Media: 'Video', Recap: 'Recap', Story: 'Story', Preview: 'Preview' };
function storyImg(im, w) {
  const url = im.url;
  // Story photos sent as PNG stay 0.5-2 MB even resized, so have the resizer send them as JPEG (32 KB at 640 px)
  if (/\.png$/i.test(url)) { const s = NBA.img(url, Math.min(w, im.width || w)); return s === url ? url : s + '&format=jpg'; }
  // Otherwise only ever ask for a smaller copy: many story photos are 600 px wide already, and it would scale those up
  return NBA.img(url, im.width && im.width <= w ? 0 : w);
}
function storyCard(a, lead) {
  const im = a.images && a.images[0], img = im && im.url;
  return `<a class="card story${lead ? ' lead-story' : ''}" href="${esc(a.links.web.href)}" target="_blank" rel="noopener">
    ${img ? `<img class="th" src="${esc(storyImg(im, lead ? 1200 : 640))}" alt="" loading="lazy" decoding="async">` : '<span class="th"></span>'}
    <span class="tx"><span class="eyebrow">${esc(NEWS_TYPE[a.type] || a.type || 'Story')} · <time data-tk="rel" data-t="${Date.parse(a.published) || ''}"></time></span><h3>${esc(a.headline)}</h3>${a.description ? `<p>${esc(a.description)}</p>` : ''}</span></a>`;
}
function injuryPanel(inj) {
  const head = `<div class="sec-h"><h2>Injuries</h2><span class="sub">Full report from ESPN · refreshes every 10 minutes</span></div>`;
  if (!inj) return head + stateOf('injuries', 'the injury report');
  const fav = new Set(NBA.S.favorites);
  const teams = [...NBA.teams.values()].filter(t => t.abbr && t.conf).sort((a, b) => (a.full || '').localeCompare(b.full || ''));
  const match = i => st.injStatus === 'all' || (st.injStatus === 'out' ? /out/i.test(i.status) : !/out/i.test(i.status));
  let groups = inj.map(g => ({ ...g, list: g.list.filter(match) })).filter(g => g.list.length && (!st.injTeam || g.teamId === st.injTeam));
  // On a cold load the injuries can beat standings, and a team known only from saved colors has no full name yet
  groups.sort((a, b) => (fav.has(b.teamId) - fav.has(a.teamId)) || (NBA.T(a.teamId).full || a.teamName || '').localeCompare(NBA.T(b.teamId).full || b.teamName || ''));
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  const tools = `<div class="tools">${seg('injstatus', st.injStatus, [['all', 'All'], ['out', 'Out'], ['dtd', 'Day-to-day & other']], 'Status')}
    <label class="sr" for="injteam">Team</label><select id="injteam" data-ch="injteam"><option value="">All teams</option>${teams.map(t => `<option value="${t.id}" ${st.injTeam === t.id ? 'selected' : ''}>${esc(t.full)}</option>`).join('')}</select>
    <span class="note">${total} players</span></div>`;
  // On a phone 30 open teams make a very long page, so only your favorites, tonight's teams and a team picked in the
  // filter start open; the rest open with a tap. Read at render time, so turning a tablet applies on the next repaint
  const phone = matchMedia('(max-width:640px)').matches;
  const tonight = new Set(((NBA.data('day:') || {}).games || []).flatMap(g => [g.away.id, g.home.id]));
  const isOpen = id => !phone ? !st.injShut.has(id) : st.injOpen.has(id) || ((fav.has(id) || tonight.has(id) || st.injTeam === id) && !st.injShut.has(id));
  const body = groups.length ? groups.map(g => {
    const t = NBA.T(g.teamId);
    return `<details class="inj-team" data-id="${esc(g.teamId)}"${isOpen(String(g.teamId)) ? ' open' : ''}><summary>${UI.logo(t, 24)}${esc(t.full || g.teamName)}<span class="cnt">${g.list.length}</span></summary>
      <ul class="inj">${g.list.map(i => `<li><span class="who2">${esc(i.name)}<small>${esc(i.pos || '')}</small></span>${statusPill(i.status)}
        <span class="what">${esc([i.side, i.type, i.detail].filter(Boolean).join(' '))}${i.ret ? ` · est. return ${esc(NBA.fmtDay(i.ret, { month: 'short', day: 'numeric' }))}` : ''}</span>
        ${i.short ? `<span class="cm" title="${esc(i.long || i.short)}">${esc(i.short)}</span>` : ''}</li>`).join('')}</ul></details>`;
  }).join('') : '<p class="empty">No injuries match.</p>';
  return head + tools + `<div class="card">${body}</div>`;
}
NBA.actions.injstatus = a => { st.injStatus = a.dataset.v; NBA.changed(); };
// A team picked in the filter opens even if it was folded earlier
NBA.changes.injteam = t => { st.injTeam = t.value; st.injShut.delete(t.value); NBA.changed(); };

/* ================= Team pages ================= */
function glistItem(e, tags = '') {
  const op = NBA.T(e.oppId);
  let rs;
  // Postponed and canceled games are 'post' too, but were never played
  if (e.state === 'post' && e.completed === false) rs = `<span class="mut">${esc(e.detail || 'Postponed')}</span>`;
  else if (e.state === 'post') rs = NBA.S.spoilers ? '<span class="mut">Final</span>' : `<span class="${e.won ? 'W' : 'L'}">${e.won ? 'W' : 'L'}</span> ${esc(e.my)}–${esc(e.their)}`;
  else if (e.state === 'in') rs = `<span class="st-live"><i class="dot blink"></i>Live</span>`;
  // Where it streams in Canada sits under the time: inside the opponent's name it was cut off with the name on phones
  else { const ca = NBA.caTv(e); rs = `<span class="mut">${esc(/TBD/i.test(e.detail || '') ? 'TBD' : NBA.fmtTime(e.date))}</span>${ca ? ` <small class="g-tv">${esc(ca.short)}</small>` : ''}`; }
  return `<li data-act="game" data-id="${e.id}" role="button" tabindex="0"><span class="dt">${esc(NBA.fmtDate(e.date, { weekday: 'short', month: 'numeric', day: 'numeric' }))}</span>
    <span class="ha">${e.home ? 'vs' : '@'}</span>${UI.logo(op.abbr ? op : { logo: '' }, 26)}<span class="op">${esc(op.name || e.oppName || e.oppAbbr || '')}${tags}</span><span class="rs">${rs}</span></li>`;
}
/* A team's whole remaining schedule, month by month, behind the same speed-bump divider as the Schedule tab */
function teamSeason(t, evs) {
  const all = evs.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  // The regular season only: playoff games still to come are often "if necessary" ones that may never be played
  // (they're in Upcoming games). Back-to-backs below still count every game played
  const left = all.filter(e => e.state === 'pre' && (e.type || 2) === 2);
  if (!left.length) return '';
  // Second night of a back-to-back: the team also played the day before (a postponed date doesn't count)
  const days = new Set(all.filter(e => !(e.state === 'post' && e.completed === false)).map(e => NBA.etDay(e.date)));
  const b2b = e => days.has(NBA.shiftIso(NBA.etDay(e.date), -1));
  const tags = e => b2b(e) ? '<span class="tag b2b" title="Second night of a back-to-back">B2B</span>' : '';
  const months = [];
  left.forEach(e => { const ym = NBA.etDay(e.date).slice(0, 7).replace('-', ''); const m = months[months.length - 1]; if (m && m[0] === ym) m[1].push(e); else months.push([ym, [e]]); });
  // "On Canadian TV or Prime Video": a national broadcast in Canada, which League Pass blacks out
  const home = left.filter(e => e.home).length, backs = left.filter(b2b).length, tv = left.filter(e => { const ca = NBA.caTv(e); return ca && ca.national; }).length;
  return `<div class="sbump">
      <div class="eyebrow">${esc(t.full)}</div>
      <h2>Rest of the season</h2>
      <p class="sub">${left.length} games left · ${home} home, ${left.length - home} away · ${backs} back-to-backs · ${tv} on Canadian TV or Prime Video</p>
      <nav class="bump-months" aria-label="Jump to a month">${months.map(([ym]) => `<button class="chip" data-act="jumpto" data-to="tm-${ym}">${esc(monthLabel(ym, { month: 'short' }))}</button>`).join('')}</nav>
      <span class="bump-arrow" aria-hidden="true">${UI.I.down}</span>
    </div>
    <div class="season-months">${months.map(([ym, list]) => `<div class="card sm-card" id="tm-${ym}"><div class="card-h"><h3>${esc(monthLabel(ym))}</h3><div class="end"><span class="eyebrow">${list.length} game${list.length > 1 ? 's' : ''} · ${list.filter(e => e.home).length} home</span></div></div>
      <ul class="glist">${list.map(e => glistItem(e, tags(e))).join('')}</ul></div>`).join('')}</div>`;
}
let teamNext = '';
function teamView(id) {
  id = String(id);
  NBA.use('standings');
  const t = NBA.T(id), sm = NBA.standingsMap(), r = sm.get(id);
  const sch = NBA.use('tsched:' + id), roster = NBA.use('roster:' + id), players = NBA.use('players'), ts = NBA.use('teamstats'), inj = NBA.use('injuries');
  const news = t.abbr ? NBA.use('news:' + t.abbr.toLowerCase()) : null;
  if (!t.abbr) return loading('team');
  const tsr = ts && ts.find(x => x.id === id);
  const rank = k => tsr && tsr.rank[k] ? `<small>${NBA.ord(tsr.rank[k])}</small>` : '';
  const isFav = NBA.S.favorites.includes(id);
  const stat = (v, l, extra = '') => `<div><b>${v}</b><span>${l}</span>${extra}</div>`;
  // The team's star, faded into the banner the same way as on Home
  const star = NBA.marqueeOf ? NBA.marqueeOf(id) : null;
  const b = (NBA.use('bpi') || new Map()).get(id);
  const hero = `<section class="team-hero${star && star.headshot ? ' has-star' : ''}" style="--tc:${esc(t.color || '#444')};--logo:url('${esc(t.logo || '')}')">
    ${star && star.headshot ? `<img class="hh-star team-star" src="${esc(star.headshot)}" alt="" aria-hidden="true" loading="lazy" decoding="async">` : ''}
    <img class="big-logo" src="${esc(NBA.img(t.logoDark || t.logo || '', 384))}" alt="">
    <div><h2>${esc(t.full)}</h2><div class="sub2">${esc([sch && sch.standing, roster && roster.coach ? 'Coach ' + roster.coach : ''].filter(Boolean).join(' · '))}</div>
      <div class="hero-stats">${r ? [
        stat(r.seed ? NBA.ord(r.seed) : '–', `In the ${conferenceName(r.conf)}`),
        stat(NBA.S.spoilers ? '–' : esc(r.strk || '–'), 'Streak'), stat(esc(r.l10 || '–'), 'Last 10'), stat(esc(r.home || '–'), 'Home'), stat(esc(r.road || '–'), 'Road'),
        stat(NBA.fix(r.ppg), 'Points', rank('ppg')), stat(NBA.fix(r.opp), 'Allowed', rank('oppg')), stat((r.diff > 0 ? '+' : '') + NBA.fix(r.diff), 'Margin', rank('diff')),
      ].join('') : ''}${b ? [
        stat(projRec(b), 'Projected'), stat(esc(b.probmakeplayoffsD || '–'), 'Playoff odds'), stat(esc(b.top6seedD || '–'), 'Top-6 odds'), stat(esc(b.sosremainingrankD || '–'), 'Toughest schedule left'),
      ].join('') : ''}</div></div>
    <div class="hero-side"><div class="hero-rec">${r ? `${r.w}-${r.l}` : esc((sch && sch.record) || '')}</div>
      ${isFav ? '<span class="btn hero-btn" aria-disabled="true">★ Favorite team</span>' : ''}</div></section>`;

  const today = NBA.data('day:');
  const live = today && today.games.find(g => g.state === 'in' && (g.away.id === id || g.home.id === id));
  const evs = sch ? NBA.teamEvents(id) : [];
  const next = evs.find(e => e.state === 'pre');
  // The live or next game goes in its own part, painted by NBA.after.myteam / teams: during the team's game the score
  // changes on every poll, and that now repaints this one card instead of the whole page (roster, schedule, news)
  if (live) teamNext = `<div class="card-h"><h3>Live now</h3></div><div class="card-b">${UI.gameCard(live, true)}</div>`;
  else if (next) {
    const op = NBA.T(next.oppId), opr = sm.get(next.oppId);
    const me = { t, rec: r ? `${r.w}-${r.l}` : '' }, them = { t: op, rec: opr ? `${opr.w}-${opr.l}` : '' };
    const [left, right] = next.home ? [them, me] : [me, them];
    // A game whose time isn't set yet (playoff "if necessary" games) carries ESPN's placeholder time
    teamNext = `<div class="card-h"><h3>Next game</h3></div><div class="next-game" data-act="game" data-id="${next.id}" role="button" tabindex="0" style="cursor:pointer">
      <div class="eyebrow">${esc(NBA.fmtDate(next.date, { weekday: 'long', month: 'short', day: 'numeric' }))} · ${esc(/TBD/i.test(next.detail || '') ? 'Time TBD' : NBA.fmtTime(next.date))}${NBA.caTv(next) ? ' · ' + esc(NBA.caTv(next).short) : ''}</div>
      <div class="vs"><div>${UI.logo(left.t, 64)}<div class="ab">${esc(left.t.abbr)}</div><div class="mut">${esc(left.rec)}</div></div><div class="mid">@</div>
      <div>${UI.logo(right.t, 64)}<div class="ab">${esc(right.t.abbr)}</div><div class="mut">${esc(right.rec)}</div></div></div></div>`;
  } else teamNext = `<div class="card-h"><h3>Next game</h3></div>${sch ? '<p class="empty">No upcoming games scheduled.</p>' : stateOf('tsched:' + id, 'schedule')}`;

  const LEAD = ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'fgp', 'min'];
  const leadersHtml = players ? `<div class="tleaders">${LEAD.map(k => {
    const p = NBA.leaders({ stat: k, teamId: id, limit: 1 })[0];
    if (!p) return '';
    return `<div class="tleader" data-act="player" data-id="${p.id}" style="cursor:pointer">${UI.hs(p.headshot, '')}<div><div class="k">${esc(NBA.STATS[k].label)}</div><div class="v">${NBA.statFmt(k, NBA.statValue(k, p, 'game'), 'game')}</div><div class="nm">${esc(p.name)}</div></div></div>`;
  }).join('')}</div>` : stateOf('players', 'player stats');

  const upcomingList = evs.filter(e => e.state !== 'post').slice(0, 10);
  const recent = evs.filter(NBA.isFinal).slice(-10).reverse();
  const listCard = (title, list, cls) => `<div class="card ${cls}"><div class="card-h"><h3>${title}</h3></div>${sch ? (list.length ? `<ul class="glist">${list.map(e => glistItem(e)).join('')}</ul>` : '<p class="empty">None yet.</p>') : stateOf('tsched:' + id, 'schedule')}</div>`;

  const RANKS = [['ppg', 'Points', v => NBA.fix(v)], ['oppg', 'Points allowed', v => NBA.fix(v)], ['fgp', 'Field goal %', v => NBA.fix(v) + '%'], ['tpp', '3-point %', v => NBA.fix(v) + '%'], ['ftp', 'Free throw %', v => NBA.fix(v) + '%'],
    ['rpg', 'Rebounds', v => NBA.fix(v)], ['apg', 'Assists', v => NBA.fix(v)], ['tov', 'Turnovers', v => NBA.fix(v)], ['spg', 'Steals', v => NBA.fix(v)], ['bpg', 'Blocks', v => NBA.fix(v)], ['tpm', '3-pointers made', v => NBA.fix(v)]];
  const tone = NBA.tone(t);
  const ranksHtml = tsr ? `<ul class="rankbars">${RANKS.map(([k, l, fmt]) => `<li><span>${l}</span><span class="v">${fmt(tsr[k])}</span><span class="r">${NBA.ord(tsr.rank[k])}</span>
    <span class="bar"><i style="width:${((31 - tsr.rank[k]) / 30 * 100).toFixed(1)}%;background:${tone}"></i></span></li>`).join('')}</ul><p class="note" style="padding:0 var(--pad) var(--pad)">Bars show league rank: longer is better, out of 30 teams.</p>` : stateOf('teamstats', 'team stats');

  let rosterHtml;
  if (!roster) rosterHtml = stateOf('roster:' + id, 'roster');
  else {
    const byId = new Map((players || []).filter(p => p.teamId === id).map(p => [p.id, p]));
    const rows = roster.players.map(p => ({ ...p, s: byId.get(p.id) })).sort((a, b) => ((b.s && b.s.pts) || -1) - ((a.s && a.s.pts) || -1));
    const c = (p, k) => p.s ? NBA.statFmt(k, NBA.statValue(k, p.s, 'game'), 'game') : '–';
    rosterHtml = `<div class="tblwrap"><table class="tbl"><thead><tr><th class="l sticky" scope="col">Player</th><th scope="col">#</th><th class="l" scope="col">Pos</th><th scope="col">Age</th><th class="l" scope="col">Ht</th><th scope="col">Salary</th>
      <th scope="col">GP</th><th scope="col">MIN</th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th><th scope="col">STL</th><th scope="col">BLK</th><th scope="col">FG%</th><th scope="col">3P%</th><th scope="col">FT%</th><th class="l" scope="col">Status</th></tr></thead>
      <tbody>${rows.map(p => `<tr class="click" data-act="player" data-id="${p.id}"><td class="l sticky"><b>${esc(p.name)}</b></td><td>${esc(p.jersey || '')}</td><td class="l">${esc(p.pos || '')}</td><td>${esc(p.age ?? '')}</td><td class="l">${esc(p.ht || '')}</td><td>${NBA.money(p.salary)}</td>
        <td>${p.s ? p.s.gp : 0}</td><td>${c(p, 'min')}</td><td><b>${c(p, 'pts')}</b></td><td>${c(p, 'reb')}</td><td>${c(p, 'ast')}</td><td>${c(p, 'stl')}</td><td>${c(p, 'blk')}</td><td>${c(p, 'fgp')}</td><td>${c(p, 'tpp')}</td><td>${c(p, 'ftp')}</td>
        <td class="l">${p.injury ? statusPill(p.injury) : '<span class="pill ok">Active</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const teamInj = inj ? (inj.find(g => g.teamId === id) || { list: [] }).list : null;
  const injHtml = teamInj == null ? stateOf('injuries', 'injuries') : teamInj.length ? `<ul class="inj" style="padding-top:12px">${teamInj.map(i => `<li><span class="who2">${esc(i.name)}<small>${esc(i.pos || '')}</small></span>${statusPill(i.status)}
    <span class="what">${esc([i.side, i.type, i.detail].filter(Boolean).join(' '))}${i.ret ? ` · est. return ${esc(NBA.fmtDay(i.ret, { month: 'short', day: 'numeric' }))}` : ''}</span>${i.short ? `<span class="cm" title="${esc(i.long || i.short)}">${esc(i.short)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="empty">No one on the injury report.</p>';
  const stories = news ? news.filter(a => a.links && a.links.web && NBA.newsSafe(a)).slice(0, 6) : [];
  const newsHtml = !news ? stateOf('news:' + t.abbr.toLowerCase(), 'news') : stories.length ? `<div class="news-grid" style="padding:var(--pad)">${stories.map(a => storyCard(a, false)).join('')}</div>`
    : '<p class="empty">No headlines right now.</p>';

  // Each card's tg- class sets its place in the single column on phones (see .team-grid in app.css): who's out and
  // the last results come first there, the payroll last
  return `${hero}<div class="team-grid">
    <div class="card tg-next" id="tm-next"></div>
    <div class="card w8 tg-lead"><div class="card-h"><h3>Team leaders</h3><div class="end"><span class="eyebrow">Per game</span></div></div>${leadersHtml}</div>
    ${listCard('Upcoming games', upcomingList, 'tg-up')}
    ${listCard('Recent results', recent, 'tg-recent')}
    <div class="card tg-stats"><div class="card-h"><h3>Team stats</h3><div class="end"><span class="eyebrow">League rank</span></div></div>${ranksHtml}</div>
    ${NBA.payrollCard(id)}
    <div class="card w12 tg-roster"><div class="card-h"><h3>Full roster</h3><div class="end"><span class="eyebrow">Season averages · tap a player for their card</span></div></div><div class="card-b">${rosterHtml}</div></div>
    <div class="card tg-inj"><div class="card-h"><h3>Injuries</h3></div>${injHtml}</div>
    <div class="card w8 tg-news"><div class="card-h"><h3>${esc(t.name)} news</h3></div>${newsHtml}</div>
    ${NBA.teamVideos ? NBA.teamVideos(id) : ''}
  </div>
  ${sch ? `<section class="sec team-season">${teamSeason(t, evs)}</section>` : ''}`;
}
V.myteam = () => teamView(NBA.S.myTeam);
// The live or next game card, into the frame teamView left for it (the Teams list without a team has none)
NBA.after.myteam = NBA.after.teams = view => UI.paint(view.querySelector('#tm-next'), teamNext);
V.teams = arg => {
  if (arg) return `<a class="backlink" href="#teams">${UI.I.left} All teams</a>${teamView(arg)}`;
  const confs = NBA.use('standings');
  if (!confs) return `<section class="sec"><div class="sec-h"><h2>Teams</h2></div>${stateOf('standings', 'teams')}</section>`;
  return `<section class="sec"><div class="sec-h"><h2>Teams</h2><span class="sub">Pick a team for its record, leaders, schedule, roster and injuries</span></div>
    <div class="team-pick">${confs.map(c => `<div class="card"><div class="card-h"><h3>${esc(c.name)}</h3></div><div class="tp-grid">${c.rows.slice().sort((a, b) => a.full.localeCompare(b.full)).map(r => {
      const t = NBA.T(r.id);
      return `<a class="tp" href="#teams/${r.id}">${UI.logo(t.logo ? t : r, 36)}<span><b>${r.name && r.full.endsWith(r.name) ? `<span class="tp-c">${esc(r.full.slice(0, -r.name.length))}</span>${esc(r.name)}` : esc(r.full)}</b><small>${r.w}-${r.l} · ${NBA.ord(r.seed || 0)} ${esc(c.abbr)}</small></span></a>`;
    }).join('')}</div></div>`).join('')}</div></section>${teamsOverview()}`;
};

/* League-wide team comparison: ratings per 100 possessions, recent form, and team stat leaders */
st.prSort = { k: 'net', desc: true };
function teamsOverview() {
  const head = `<div class="sec-h"><h2>Power rankings</h2><span class="sub">All 30 teams by net rating · click a column to sort, a team to open it</span></div>`;
  const rows = NBA.powerRows(NBA.use);
  if (!rows) return `<section class="sec">${head}${stateOf('teamstats', 'team stats')}</section>`;
  const fav = new Set(NBA.S.favorites);
  const s = st.prSort, v = x => (x == null || !Number.isFinite(x) ? -1e9 : x);
  const sorted = rows.slice().sort((a, b) => (s.desc ? 1 : -1) * (v(b[s.k]) - v(a[s.k])));
  const rk = (t, k) => `<small class="mut" style="margin-left:5px">${NBA.ord(t.rank[k])}</small>`;
  const trendCell = t => {
    if (NBA.S.spoilers || t.trend == null) return '<span class="mut">–</span>';
    if (t.trend > 3) return `<span class="w">▲ +${NBA.fix(t.trend)}</span>`;
    if (t.trend < -3) return `<span class="lo">▼ ${NBA.fix(t.trend)}</span>`;
    return `<span class="mut">Steady</span>`;
  };
  const th = (k, l) => `<th scope="col"><button class="sortb${s.k === k ? ' on' : ''}" data-act="prsort" data-k="${k}">${l}${s.k === k ? (s.desc ? ' ↓' : ' ↑') : ''}</button></th>`;
  const table = `<div class="card"><div class="card-b"><div class="tblwrap"><table class="tbl spread">
    <thead><tr><th class="n" scope="col">#</th><th class="tm sticky" scope="col">Team</th><th scope="col">W-L</th>${th('net', 'Net rtg')}${th('ortg', 'Off rtg')}${th('drtg', 'Def rtg')}${th('pace', 'Pace')}${th('fm', 'Last 7 days')}${th('trend', 'Trend')}<th scope="col">Strk</th></tr></thead>
    <tbody>${sorted.map((t, i) => `<tr class="click${fav.has(t.id) ? ' fav' : ''}" data-act="team" data-id="${t.id}"><td class="n">${i + 1}</td>
      <td class="tm sticky"><span>${UI.logo(NBA.T(t.id), 22)}${esc(NBA.T(t.id).name || t.name)}</span></td><td>${t.w ?? '–'}-${t.l ?? '–'}</td>
      <td><b>${t.net > 0 ? '+' : ''}${NBA.fix(t.net)}</b>${rk(t, 'net')}</td><td>${NBA.fix(t.ortg)}${rk(t, 'ortg')}</td><td>${NBA.fix(t.drtg)}${rk(t, 'drtg')}</td><td>${NBA.fix(t.pace)}${rk(t, 'pace')}</td>
      <td>${NBA.S.spoilers || !t.f ? '–' : `${t.f.w}-${t.f.l} <small class="mut">${t.fm > 0 ? '+' : ''}${NBA.fix(t.fm)}</small>`}</td><td>${trendCell(t)}</td>
      ${NBA.S.spoilers ? '<td>–</td>' : `<td class="${/^W/.test(t.strk || '') ? 'w' : /^L/.test(t.strk || '') ? 'lo' : ''}">${esc(t.strk || '')}</td>`}</tr>`).join('')}</tbody></table></div></div></div>
    <p class="note">Offensive and defensive ratings are points scored and allowed per 100 possessions, so fast and slow teams compare fairly. Net rating is the difference. Pace is possessions per game. Trend compares the last 7 days' scoring margin with the season margin.</p>`;

  const formRows = rows.filter(t => t.f && t.f.gp >= 2);
  const formList = (list, kind) => list.length ? `<ol class="rank">${list.map((t, i) => `<li data-act="team" data-id="${t.id}" style="cursor:pointer"><span class="rk">${i + 1}</span>
      <span class="nm" style="display:flex;align-items:center;gap:8px">${UI.logo(NBA.T(t.id), 22)}${esc(NBA.T(t.id).name)}<small>${t.f.w}-${t.f.l} last 7 days${t.strk ? ' · ' + esc(t.strk) : ''}</small></span>
      <span class="v ${kind === 'hot' ? 'w' : 'lo'}">${kind === 'hot' ? (t.fm > 0 ? '+' : '') + NBA.fix(t.fm) : '▼ ' + NBA.fix(t.trend)}</span></li>`).join('')}</ol>` : '<p class="empty">Not enough games in the last week yet.</p>';
  const hot = formRows.filter(t => t.f.w > t.f.l).sort((a, b) => b.fm - a.fm).slice(0, 6);
  const slipping = formRows.filter(t => t.trend < 0 && (t.f.l > t.f.w || /^L/.test(t.strk || ''))).sort((a, b) => a.trend - b.trend).slice(0, 6);
  const formCards = NBA.S.spoilers ? `<div class="card"><div class="card-b"><p class="empty">Hot and slipping teams are hidden while spoiler mode is on.</p></div></div>`
    : `<div class="card mini"><div class="card-h"><h3>Hot right now</h3><div class="end">Margin a game, last 7 days</div></div>${formList(hot, 'hot')}</div>
       <div class="card mini"><div class="card-h"><h3>Slipping</h3><div class="end">Last 7 days vs. season margin</div></div>${formList(slipping, 'slip')}</div>`;

  const BOARDS = [['ortg', 'Best offense', 'Off rtg'], ['drtg', 'Best defense', 'Def rtg', true], ['net', 'Net rating', 'Net'], ['pace', 'Fastest pace', 'Poss.'],
    ['ppg', 'Most points', 'PPG'], ['oppg', 'Fewest allowed', 'Opp PPG', true], ['tpp', '3-point %', '3P%'], ['fgp', 'Field goal %', 'FG%'],
    ['rpg', 'Rebounds', 'RPG'], ['apg', 'Assists', 'APG'], ['tov', 'Fewest turnovers', 'TOV', true], ['spg', 'Steals', 'SPG'], ['bpg', 'Blocks', 'BPG'], ['tpm', '3-pointers made', '3PM']];
  const boards = BOARDS.map(([k, title, short, low]) => {
    const list = rows.slice().sort((a, b) => low ? a[k] - b[k] : b[k] - a[k]).slice(0, 5);
    const fmt = x => (k === 'net' && x > 0 ? '+' : '') + NBA.fix(x) + (['tpp', 'fgp'].includes(k) ? '%' : '');
    return `<div class="card mini"><div class="card-h"><h3>${title}</h3><div class="end">${short}</div></div><ol class="rank">${list.map((t, i) => `<li data-act="team" data-id="${t.id}" style="cursor:pointer"><span class="rk">${i + 1}</span>
      <span class="nm" style="display:flex;align-items:center;gap:8px">${UI.logo(NBA.T(t.id), 22)}${esc(NBA.T(t.id).name || t.name)}</span><span class="v">${fmt(t[k])}</span></li>`).join('')}</ol></div>`;
  }).join('');
  return `<section class="sec">${head}${table}</section>
    <section class="sec"><div class="sec-h"><h2>Form guide</h2><span class="sub">Who's rolling and who's cooling off over the last week</span></div><div class="mini-grid" style="--min:340px">${formCards}</div></section>
    <section class="sec"><div class="sec-h"><h2>Team leaders</h2><span class="sub">Top five teams in each category, per game</span></div><div class="mini-grid">${boards}</div></section>`;
}
NBA.actions.prsort = a => { const k = a.dataset.k; st.prSort = st.prSort.k === k ? { k, desc: !st.prSort.desc } : { k, desc: k !== 'drtg' }; NBA.changed(); };

/* ================= Fun Facts ================= */
/* Every fact card, grouped; Fun Facts and the Home deck both deal from this */
NBA.factGroups = () => {
  const confs = NBA.use('standings'), players = NBA.use('players'), ts = NBA.use('teamstats');
  const pastKeys = Array.from({ length: 7 }, (_, i) => i === 0 ? 'day:' : 'day:' + NBA.paramOf(NBA.shiftIso(NBA.today, -i)));
  const past = pastKeys.map(k => NBA.use(k)).filter(Boolean);
  if (!confs) return null;
  const rows = confs.flatMap(c => c.rows);
  // Facts land in three groups; `into` is the group being filled
  const league = [], people = [], week = [];
  let into = league;
  const fact = (eyebrow, big, text, who) => into.push(`<div class="card fact"><div class="eyebrow">${eyebrow}</div>${who || ''}<div class="big">${big}</div><p>${text}</p></div>`);
  const teamWho = r => r ? `<div class="who3">${UI.logo(NBA.T(r.id).logo ? NBA.T(r.id) : r, 34)}${esc(r.full)}</div>` : '';
  const playerWho = p => `<div class="who3">${UI.hs(p.headshot)}${esc(p.name)} <span class="mut" style="font-weight:600">${esc(p.team)}</span></div>`;
  const rowOf = id => rows.find(r => r.id === id);
  const tname = id => (rowOf(id) || NBA.T(id) || {}).name || '';

  const gamesPlayed = rows.reduce((n, r) => n + r.w + r.l, 0) / 2;
  const totalGames = 1230;
  league.push(`<div class="card fact"><div class="eyebrow">Season progress</div><div class="big">${Math.round(gamesPlayed)}<small>of ${totalGames} games</small></div>
    <div class="progress"><i style="width:${Math.min(100, gamesPlayed / totalGames * 100).toFixed(1)}%"></i></div><p>${(gamesPlayed / totalGames * 100).toFixed(1)}% of the regular season is in the books.</p></div>`);
  const hot = rows.filter(r => r.strkV > 0 && /^W/.test(r.strk)).sort((a, b) => b.strkV - a.strkV)[0];
  // A streak changes the moment a game ends, so it's a result
  if (hot && !NBA.S.spoilers) fact('Hottest team', esc(hot.strk), `${esc(hot.name)} have won ${hot.strkV} straight and sit ${NBA.ord(hot.seed)} in the ${esc(hot.conf)}.`, teamWho(hot));
  const cold = rows.filter(r => /^L/.test(r.strk)).sort((a, b) => Math.abs(b.strkV) - Math.abs(a.strkV))[0];
  if (cold && !NBA.S.spoilers) fact('Coldest team', esc(cold.strk), `${esc(cold.name)} have lost ${Math.abs(cold.strkV)} in a row.`, teamWho(cold));
  const perfect = rows.filter(r => r.l === 0 && r.w > 0);
  if (perfect.length) fact('Still perfect', perfect.map(r => esc(r.abbr)).join(' · '), `${perfect.length === 1 ? 'The only team' : 'The teams'} without a loss so far: ${perfect.map(r => `${esc(r.name)} (${r.w}-0)`).join(', ')}.`);
  const winless = rows.filter(r => r.w === 0 && r.l > 0);
  if (winless.length) fact('Still searching', winless.map(r => esc(r.abbr)).join(' · '), `Still looking for a first win: ${winless.map(r => `${esc(r.name)} (0-${r.l})`).join(', ')}.`);
  const bestO = rows.slice().sort((a, b) => b.ppg - a.ppg)[0], bestD = rows.slice().sort((a, b) => a.opp - b.opp)[0];
  if (bestO) fact('Best offense', NBA.fix(bestO.ppg) + '<small>points a game</small>', `${esc(bestO.name)} score the most points per game in the league.`, teamWho(bestO));
  if (bestD) fact('Stingiest defense', NBA.fix(bestD.opp) + '<small>allowed</small>', `${esc(bestD.name)} allow the fewest points per game.`, teamWho(bestD));
  const blow = rows.slice().sort((a, b) => b.diff - a.diff)[0];
  if (blow) fact('Biggest margin', '+' + NBA.fix(blow.diff), `${esc(blow.name)} outscore opponents by ${NBA.fix(blow.diff)} points a game, the best in the NBA.`, teamWho(blow));

  if (ts && ts.length) {
    const lgTpa = ts.reduce((n, t) => n + t.tpa, 0) / ts.length, lgPpg = ts.reduce((n, t) => n + t.ppg, 0) / ts.length;
    const bomb = ts.slice().sort((a, b) => b.tpa - a.tpa)[0];
    fact('League average', NBA.fix(lgPpg) + '<small>points per team</small>', `Teams average ${NBA.fix(lgTpa)} three-point attempts a game. ${esc(NBA.T(bomb.id).name)} fire the most at ${NBA.fix(bomb.tpa)}.`);
    const byPace = ts.slice().sort((a, b) => b.pace - a.pace), fast = byPace[0], slow = byPace[byPace.length - 1];
    fact('Need for speed', NBA.fix(fast.pace) + '<small>possessions a game</small>', `The ${esc(tname(fast.id))} play the fastest. The ${esc(tname(slow.id))} are the slowest at ${NBA.fix(slow.pace)}.`, teamWho(rowOf(fast.id)));
    const share3 = t => t.tpm * 3 / t.ppg * 100, arc = ts.slice().sort((a, b) => share3(b) - share3(a)), lowArc = arc[arc.length - 1];
    fact('Living by the three', Math.round(share3(arc[0])) + '%<small>of points from 3s</small>', `The ${esc(tname(arc[0].id))} get the biggest share of their points from deep. The ${esc(tname(lowArc.id))} rely on it least, at ${Math.round(share3(lowArc))}%.`, teamWho(rowOf(arc[0].id)));
    const glass = ts.slice().sort((a, b) => b.orpg - a.orpg)[0];
    fact('Second chances', NBA.fix(glass.orpg) + '<small>offensive rebounds</small>', `The ${esc(tname(glass.id))} grab the most offensive rebounds per game.`, teamWho(rowOf(glass.id)));
    const line = ts.slice().sort((a, b) => b.fta - a.fta)[0];
    fact('Living at the line', NBA.fix(line.fta) + '<small>free throws a game</small>', `The ${esc(tname(line.id))} get to the free-throw line most often and make ${NBA.fix(line.ftp)}% of them.`, teamWho(rowOf(line.id)));
  }
  // Best home and road records, noting ties
  const bestRec = key => {
    const pct = o => o.x.w / (o.x.w + o.x.l);
    const list = rows.map(r => ({ r, x: rec(r[key]) })).filter(o => o.x && o.x.w + o.x.l >= 2).sort((a, b) => pct(b) - pct(a) || b.x.w - a.x.w);
    if (!list.length) return null;
    return Object.assign(list[0], { ties: list.filter(o => pct(o) === pct(list[0]) && o.x.w === list[0].x.w).length - 1 });
  };
  const tieNote = n => n > 0 ? ` (tied with ${n} other team${n > 1 ? 's' : ''})` : '';
  const home = bestRec('home'), road = bestRec('road');
  if (home) fact('Home cooking', `${home.x.w}-${home.x.l}<small>at home</small>`, `The ${esc(home.r.name)} have the best home record${tieNote(home.ties)}. They are ${esc(home.r.road || '0-0')} on the road.`, teamWho(home.r));
  if (road) fact('Road warriors', `${road.x.w}-${road.x.l}<small>on the road</small>`, `The ${esc(road.r.name)} have the best road record${tieNote(road.ties)}. They are ${esc(road.r.home || '0-0')} at home.`, teamWho(road.r));
  // Each team's record outside its conference adds up to the East vs. West series
  const inter = { East: { w: 0, l: 0 }, West: { w: 0, l: 0 } };
  const interOk = rows.every(r => { const c = rec(r.confRec); if (!c || !inter[r.conf]) return false; inter[r.conf].w += r.w - c.w; inter[r.conf].l += r.l - c.l; return true; });
  const ew = inter.East;
  if (interOk && ew.w + ew.l > 0) fact('East vs. West', `${Math.max(ew.w, ew.l)}-${Math.min(ew.w, ew.l)}`, ew.w === ew.l ? 'The conferences are dead even in games against each other this season.' : `The ${ew.w > ew.l ? 'East' : 'West'} leads the head-to-head series between the conferences this season.`);
  into = people;
  if (players && players.length) {
    const scorers = NBA.leaders({ stat: 'ts', limit: 50 }).filter(p => p.pts >= 15);
    if (scorers[0]) fact('Most efficient scorer', NBA.fix(scorers[0].ts) + '%<small>true shooting</small>', `Best true shooting among players scoring 15 or more a game, on ${NBA.fix(scorers[0].pts)} points per game.`, playerWho(scorers[0]));
    const tds = players.filter(p => p.td > 0).sort((a, b) => b.td - a.td);
    if (tds.length) fact('Triple-double club', String(tds.reduce((n, p) => n + p.td, 0)), `Triple-doubles so far, led by ${tds.slice(0, 3).map(p => `${esc(p.name)} (${p.td})`).join(', ')}.`, playerWho(tds[0]));
    const young = players.filter(p => p.age && p.pts >= 15 && p.gp >= 2).sort((a, b) => a.age - b.age)[0];
    if (young) fact('Youngest star', `${young.age}<small>years old</small>`, `${esc(young.name)} is the youngest player averaging 15+ points, at ${NBA.fix(young.pts)} a game.`, playerWho(young));
    const iron = NBA.leaders({ stat: 'min', limit: 1 })[0];
    if (iron) fact('Iron man', NBA.fix(iron.min) + '<small>minutes a game</small>', `${esc(iron.name)} logs the most minutes per game.`, playerWho(iron));
    const sniper = NBA.leaders({ stat: 'tpp', limit: 30 }).filter(p => p.tpa >= 5)[0];
    if (sniper) fact('Sharpshooter', NBA.fix(sniper.tpp) + '%<small>from three</small>', `Best 3-point percentage among players taking 5+ threes a game (${NBA.fix(sniper.tpm)} made per game).`, playerWho(sniper));

    // Regulars: players who have appeared in at least half their team's games
    const tsBy = Object.fromEntries((ts || []).map(t => [t.id, t]));
    const regular = players.filter(p => p.gp >= Math.max(2, ((tsBy[p.teamId] || {}).gp || 0) / 2));
    const byTeam = {};
    regular.forEach(p => { (byTeam[p.teamId] = byTeam[p.teamId] || []).push(p); });
    const show = regular.filter(p => tsBy[p.teamId] && tsBy[p.teamId].ppg).map(p => ({ p, s: p.pts / tsBy[p.teamId].ppg * 100 })).sort((a, b) => b.s - a.s)[0];
    if (show) fact('One-man show', Math.round(show.s) + '%<small>of team scoring</small>', `${esc(show.p.name)} averages ${NBA.fix(show.p.pts)} points, ${Math.round(show.s)}% of everything the ${esc(tname(show.p.teamId) || show.p.team)} score. Nobody carries a bigger share.`, playerWho(show.p));
    const allround = Object.values(byTeam).filter(list => list.length >= 5).map(list => {
      const top = k => list.reduce((b, p) => p[k] > b[k] ? p : b, list[0]);
      const a = top('pts');
      return a === top('reb') && a === top('ast') ? a : null;
    }).filter(Boolean).sort((a, b) => b.pra - a.pra);
    if (allround.length) fact('Does it all', String(allround.length) + `<small>${allround.length === 1 ? 'player' : 'players'}</small>`, `${allround.length === 1 ? 'The only player' : 'Players'} leading their team in points, rebounds and assists: ${allround.slice(0, 4).map(p => `${esc(p.name)} (${esc(p.team)})`).join(', ')}${allround.length > 4 ? ` and ${allround.length - 4} more` : ''}.`, playerWho(allround[0]));
    const big = regular.filter(p => p.pos === 'C' && p.tpm > 0).sort((a, b) => b.tpm - a.tpm)[0];
    if (big) fact('Stretch big', NBA.fix(big.tpm) + '<small>threes a game</small>', `The center making the most 3-pointers, shooting ${NBA.fix(big.tpp)}% from deep.`, playerWho(big));
    const ft = regular.slice().sort((a, b) => b.fta - a.fta)[0];
    if (ft) fact('Foul magnet', NBA.fix(ft.fta) + '<small>free throws a game</small>', `Gets to the line more than anyone and makes ${NBA.fix(ft.ftp)}% of them.`, playerWho(ft));
    const vet = regular.filter(p => p.age && p.min >= 24).sort((a, b) => b.age - a.age)[0];
    if (vet) fact('Ageless', `${vet.age}<small>years old</small>`, `The oldest player logging 24+ minutes a game, putting up ${NBA.fix(vet.pts)} points, ${NBA.fix(vet.reb)} rebounds and ${NBA.fix(vet.ast)} assists.`, playerWho(vet));
    const safe = regular.filter(p => p.ast >= 5 && p.tov > 0).sort((a, b) => b.astTo - a.astTo)[0];
    if (safe) fact('Safe hands', NBA.fix(safe.astTo) + '<small>assists per turnover</small>', `Best ratio among players averaging 5+ assists: ${NBA.fix(safe.ast)} assists to ${NBA.fix(safe.tov)} turnovers a game.`, playerWho(safe));

    // Team facts that come from player numbers go in the league group
    into = league;
    const depthAll = Object.keys(byTeam).map(id => ({ id, n: byTeam[id].filter(p => p.pts >= 10).length })).sort((a, b) => b.n - a.n);
    const depth = depthAll[0];
    if (depth && depth.n >= 4) {
      const tied = depthAll.filter(x => x.n === depth.n).length - 1;
      fact('Deepest roster', `${depth.n}<small>double-digit scorers</small>`, `The ${esc(tname(depth.id))} have ${depth.n} players averaging 10 or more points a game, ${tied ? 'tied for the most' : 'the most'} in the league.`, teamWho(rowOf(depth.id)));
    }
    const ageOf = list => { const l = list.filter(p => p.age && p.min >= 10), m = l.reduce((n, p) => n + p.min, 0); return m ? l.reduce((n, p) => n + p.age * p.min, 0) / m : NaN; };
    const ages = Object.keys(byTeam).map(id => ({ id, a: ageOf(byTeam[id]) })).filter(x => Number.isFinite(x.a)).sort((a, b) => a.a - b.a);
    if (ages.length > 1) {
      const y = ages[0], o = ages[ages.length - 1];
      fact('Youngest rotation', NBA.fix(y.a) + '<small>years old</small>', `The ${esc(tname(y.id))} play the youngest lineup, with each player's age weighted by minutes. The ${esc(tname(o.id))} are the oldest at ${NBA.fix(o.a)}.`, teamWho(rowOf(y.id)));
    }
  }
  into = week;
  // Played games between two real teams: no postponed 0-0s, no All-Star exhibitions
  const finals = past.flatMap(d => d.games).filter(g => NBA.isFinal(g) && g.away.score !== '' && g.home.score !== '' && rowOf(g.away.id) && rowOf(g.home.id));
  if (finals.length && !NBA.S.spoilers) {
    const total = g => (+g.away.score) + (+g.home.score), margin = g => Math.abs((+g.away.score) - (+g.home.score));
    const label = g => `${esc(g.away.abbr)} ${esc(g.away.score)}, ${esc(g.home.abbr)} ${esc(g.home.score)} on ${esc(NBA.fmtDate(g.date, { weekday: 'short', month: 'short', day: 'numeric' }))}`;
    const shoot = finals.slice().sort((a, b) => total(b) - total(a))[0];
    fact('Shootout of the week', String(total(shoot)) + '<small>combined points</small>', label(shoot) + '.');
    const rout = finals.slice().sort((a, b) => margin(b) - margin(a))[0];
    fact('Blowout of the week', String(margin(rout)) + '<small>point margin</small>', label(rout) + '.');
    const close = finals.slice().sort((a, b) => margin(a) - margin(b))[0];
    fact('Thriller of the week', String(margin(close)) + '<small>point margin</small>', label(close) + '.');
    const big = finals.flatMap(g => [g.away, g.home].map(t => ({ g, t, l: t.leaders.find(x => x.cat === 'points') }))).filter(x => x.l).sort((a, b) => NBA.num(b.l.value) - NBA.num(a.l.value))[0];
    if (big) fact('Best scoring night', esc(big.l.value) + '<small>points</small>', `${esc(big.l.full)} for ${esc(big.t.abbr)} on ${esc(NBA.fmtDate(big.g.date, { weekday: 'short', month: 'short', day: 'numeric' }))}.`, `<div class="who3">${UI.hs(big.l.headshot)}${esc(big.l.full)}</div>`);
    const close5 = finals.filter(g => margin(g) <= 5).length;
    fact('Nail-biters', `${Math.round(close5 / finals.length * 100)}%`, `${close5} of the last ${finals.length} games were decided by 5 points or fewer.`);
    const day = g => esc(NBA.fmtDate(g.date, { weekday: 'short', month: 'short', day: 'numeric' }));
    const other = (g, t) => g.away === t ? g.home : g.away;
    const qName = i => i < 4 ? NBA.ord(i + 1) + ' quarter' : i === 4 ? 'overtime' : NBA.ord(i - 3) + ' overtime';
    const quarters = finals.flatMap(g => [g.away, g.home].flatMap(t => (t.lines || []).map((v, i) => ({ g, t, i, v: +v })))).filter(x => Number.isFinite(x.v));
    const bigQ = quarters.sort((a, b) => b.v - a.v)[0];
    if (bigQ) fact('Biggest quarter', bigQ.v + '<small>points</small>', `The ${esc(bigQ.t.name)} poured in ${bigQ.v} in the ${qName(bigQ.i)} against ${esc(other(bigQ.g, bigQ.t).abbr)} on ${day(bigQ.g)}.`, teamWho(rowOf(bigQ.t.id)));
    const half = t => (+t.lines[0] || 0) + (+t.lines[1] || 0);
    const comeback = finals.filter(g => g.away.lines.length >= 2 && g.home.lines.length >= 2).map(g => {
      const w = +g.away.score > +g.home.score ? g.away : g.home, l = other(g, w);
      return { g, w, l, d: half(l) - half(w) };
    }).filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0];
    if (comeback) {
      const { g, w, l, d } = comeback;
      fact('Comeback of the week', d + '<small>down at the half</small>', `The ${esc(w.name)} trailed the ${esc(l.name)} ${half(l)}-${half(w)} at halftime and won ${esc(w.score)}-${esc(l.score)} on ${day(g)}.`, teamWho(rowOf(w.id)));
    }
    const roadW = finals.filter(g => +g.away.score > +g.home.score).length, ot = finals.filter(g => g.away.lines.length > 4).length;
    fact('Road vs. home', `${roadW}-${finals.length - roadW}`, `Road teams' record over the last 7 days. ${ot ? `${ot} of the ${finals.length} games went to overtime.` : 'None of them went to overtime.'}`);
  }
  return { rows, league, people, week };
};
V.facts = () => {
  const head = `<div class="sec-h"><h2>Fun facts</h2><span class="sub">Charts, trends, extremes and oddities, recalculated from live ESPN data every time you open the page</span></div>`;
  const f = NBA.factGroups();
  if (!f) return `<section class="sec">${head}${stateOf('standings', 'standings')}</section>`;
  const group = (title, sub, list) => list.length ? `<section class="sec"><div class="sec-h"><h2>${title}</h2><span class="sub">${sub}</span></div><div class="facts">${list.join('')}</div></section>` : '';
  return `<section class="sec">${head}${NBA.chartDeck()}</section>
    <section class="sec">${luckCard(f.rows)}</section>
    ${group('Around the league', 'Team records, styles and extremes', f.league)}
    ${group('Player oddities', 'Season numbers that stand out', f.people)}
    ${group('This week', 'From every game in the last 7 days', f.week)}`;
};
const rec = s => { const m = /^(\d+)-(\d+)/.exec(s || ''); return m ? { w: +m[1], l: +m[2] } : null; };

/* Lucky or good: actual wins against the wins a team's scoring margin predicts (Pythagorean expectation, exponent 14) */
function luckCard(rows) {
  const list = rows.filter(r => r.w + r.l > 0 && r.ppg && r.opp).map(r => {
    const k = 14, exp = (r.w + r.l) * Math.pow(r.ppg, k) / (Math.pow(r.ppg, k) + Math.pow(r.opp, k));
    return { r, exp, d: r.w - exp };
  }).sort((a, b) => b.d - a.d);
  if (list.length < 10) return '';
  const max = Math.max(.5, ...list.map(x => Math.abs(x.d)));
  return `<div class="card luck"><div class="card-h"><h3>Lucky or good?</h3><div class="end"><span class="eyebrow">Wins above or below what the point margin predicts</span></div></div>
    <ol class="luck-list">${list.map(x => {
      const w = (Math.abs(x.d) / max * 50).toFixed(1), up = x.d >= 0;
      return `<li data-act="team" data-id="${x.r.id}" title="${esc(`${x.r.full}: ${x.r.w}-${x.r.l}, margin predicts ${NBA.fix(x.exp)} wins`)}">${UI.logo(NBA.T(x.r.id).logo ? NBA.T(x.r.id) : x.r, 20)}<span class="ab">${esc(x.r.abbr)}</span>
        <span class="bar"><i class="${up ? 'up' : 'dn'}" style="${up ? 'left' : 'right'}:50%;width:${w}%"></i></span><span class="v">${x.d > .05 ? '+' : x.d < -.05 ? '−' : ''}${NBA.fix(Math.abs(x.d))}</span></li>`;
    }).join('')}</ol>
    <p class="note" style="padding:12px var(--pad) var(--pad)">Over a season, points scored and allowed predict a team's record closely. Teams with green bars have won more than their margin suggests, usually by taking close games. Red bars have lost more. It tends to even out. Tap a team for its page.</p></div>`;
}
})();
