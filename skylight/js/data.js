/* Skylight: settings, places, and every number the app shows.
   All data is public and needs no key: Open-Meteo (forecast, air, history, place search), Environment Canada and the
   US National Weather Service (alerts). Everything is asked for in metric and turned into the chosen units here. */

/* ---------- settings ---------- */
const KEY = 'skylight.settings.v1', region = (navigator.language || 'en-CA').split('-')[1] || '';
const CANADA = /Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Moncton|Whitehorse|Iqaluit|Yellowknife/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '');   // a phone set to US English in Canada still wants metric
const US = region === 'US' && !CANADA, h12 = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 !== false;
export const CARDS = { next: 'Next hours', days: 'Daily forecast', map: 'Radar', best: 'Best time to', air: 'Air quality', sun: 'Sun', moon: 'Moon', normal: 'Averages', wear: 'What to wear', humidity: 'Humidity', uv: 'UV index', visibility: 'Visibility', pressure: 'Pressure' };
const DEFAULTS = {
  places: [], at: 0, follow: true, tilt: false, look: 'natural', ground: 'hills', font: 'system', weight: 200, fx: 1, glass: .5, quality: 'auto', motion: true, lines: false, days: 10, activity: 'run',
  units: { t: US ? 'f' : 'c', w: US || region === 'GB' ? 'mph' : 'km/h', p: US ? 'in' : 'mm', pr: US ? 'inHg' : 'hPa', d: US || region === 'GB' ? 'mi' : 'km', h: h12 ? 12 : 24 },
  cards: Object.keys(CARDS), hidden: [],
};
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode, or full: the app works without */ } };
const kept = read(KEY, {}); export const firstRun = !Object.keys(kept).length;
export const S = { ...DEFAULTS, ...kept, units: { ...DEFAULTS.units, ...kept.units } };
S.cards = [...S.cards.filter(c => CARDS[c]), ...Object.keys(CARDS).filter(c => !S.cards.includes(c))];
export const setUnits = f => Object.assign(S.units, f ? { t: 'f', w: 'mph', p: 'in', pr: 'inHg', d: 'mi' } : { t: 'c', w: 'km/h', p: 'mm', pr: 'hPa', d: 'km' });
export const save = () => write(KEY, S);
export const reset = () => { const { places, at, follow } = S; Object.assign(S, structuredClone(DEFAULTS), { places, at, follow }); save(); };

/* ---------- small maths ---------- */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
export const sst = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const now = () => (window.__now || Date.now()) / 1000;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- units and words ---------- */
export const T = c => (S.units.t === 'f' ? c * 1.8 + 32 : c);
export const deg = c => (Math.round(T(c)) || 0).toString().replace('-', '−') + '°';
export const span = c => Math.round(Math.abs(c) * (S.units.t === 'f' ? 1.8 : 1));   // a difference, in degrees
export const spd = k => Math.round({ 'km/h': k, mph: k / 1.609, 'm/s': k / 3.6, kn: k / 1.852 }[S.units.w]);
export const rainN = p => (S.units.p === 'in' ? (p / 25.4).toFixed(p && p < 2.5 ? 2 : 1) : p < 1 ? (p ? p.toFixed(1) : '0') : String(Math.round(p)));
export const rain = p => rainN(p) + ' ' + S.units.p;
export const snow = cm => (S.units.p === 'in' ? (cm / 2.54).toFixed(1) + ' in' : (cm < 1 ? cm.toFixed(1) : Math.round(cm)) + ' cm');
export const press = h => (S.units.pr === 'inHg' ? (h / 33.864).toFixed(2) : S.units.pr === 'kPa' ? (h / 10).toFixed(1) : String(Math.round(h)));
export const dist = km => { const d = S.units.d === 'mi' ? km / 1.609 : km; return (d < 3 ? d.toFixed(1) : Math.round(d)) + ' ' + S.units.d; };
export const snowy = c => (c >= 71 && c <= 77) || c === 85 || c === 86, wet = c => c >= 51 && !snowy(c);
export const word = c => c === 0 ? 'Clear' : c === 1 ? 'Mostly clear' : c === 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 55 ? 'Drizzle' : [56, 57, 66, 67].includes(c) ? 'Freezing rain' : c === 61 ? 'Light rain' : c === 63 ? 'Rain' : c === 65 ? 'Heavy rain' : c === 71 ? 'Light snow' : c === 73 ? 'Snow' : c === 75 ? 'Heavy snow' : c === 77 ? 'Snow grains' : c <= 81 ? 'Showers' : c === 82 ? 'Heavy showers' : c <= 86 ? 'Snow showers' : c === 95 ? 'Thunderstorm' : 'Storm with hail';
export const kind = c => c <= 1 ? 'clear' : c === 2 ? 'partly' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 57 ? 'drizzle' : snowy(c) ? 'snow' : c >= 95 ? 'storm' : 'rain';
export const compass = d => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(d / 45) % 8];
const SCALE = [[-25, '#8f7bff'], [-12, '#5b8cff'], [-3, '#58c4ff'], [4, '#5fe0d8'], [11, '#a6e66f'], [18, '#ffd84a'], [25, '#ff9d3c'], [33, '#ff5a4a']], rgb = s => [1, 3, 5].map(j => parseInt(s.slice(j, j + 2), 16));
export const heat = c => { let i = 0; while (i < SCALE.length - 2 && SCALE[i + 1][0] < c) i++; const [a, x] = SCALE[i], [b, y] = SCALE[i + 1], k = clamp((c - a) / (b - a)), q = rgb(y); return rgb(x).map((v, j) => Math.round(mix(v, q[j], k))); };
export const heatC = c => 'rgb(' + heat(c) + ')';

/* ---------- one place's weather ---------- */
const HOURLY = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,snowfall,snow_depth,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,sunrise,sunset,uv_index_max,wind_gusts_10m_max';
const NAMES = { T: 'temperature_2m', F: 'apparent_temperature', rh: 'relative_humidity_2m', dp: 'dew_point_2m', pop: 'precipitation_probability', p: 'precipitation', sn: 'snowfall', gs: 'snow_depth', c: 'weather_code', pr: 'pressure_msl', cl: 'cloud_cover', v: 'visibility', w: 'wind_speed_10m', d: 'wind_direction_10m', g: 'wind_gusts_10m', uv: 'uv_index' };
const EMPTY = { rh: 50, dp: 0, pop: 0, p: 0, sn: 0, gs: 0, c: 3, pr: 1013, cl: 50, v: 24000, w: 0, d: 0, g: 0, uv: 0 };
export const idOf = p => p.lat.toFixed(2) + ',' + p.lon.toFixed(2);
const get = async (url, ms = 12000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const where = p => 'latitude=' + p.lat.toFixed(2) + '&longitude=' + p.lon.toFixed(2);

export class Weather {
  constructor(place, raw) {
    this.place = place; this.raw = raw; const f = raw.f, h = f.hourly;
    this.lat = f.latitude; this.lon = f.longitude ?? place.lon; this.tz = f.timezone || 'UTC'; this.off = f.utc_offset_seconds || 0; this.t0 = h.time[0]; this.got = raw.at; this.offs = new Map();
    // Forecast days that the service has not filled to the end are left out
    let n = h.time.length; while (n > 30 && h.temperature_2m[n - 1] == null) n--;
    this.n = n; this.t1 = this.t0 + (n - 1) * 3600; this.h = {};
    for (const k in NAMES) { const a = h[NAMES[k]] || []; let last = EMPTY[k] ?? h.temperature_2m[0]; this.h[k] = Array.from({ length: n }, (_, i) => (last = a[i] ?? last)); }
    const y = f.daily; this.days = y.time.map((t, i) => ({ t, c: y.weather_code[i] ?? 3, hi: y.temperature_2m_max[i], lo: y.temperature_2m_min[i], pop: y.precipitation_probability_max?.[i] || 0, p: y.precipitation_sum?.[i] || 0, sn: y.snowfall_sum?.[i] || 0, uv: y.uv_index_max?.[i] || 0, g: y.wind_gusts_10m_max?.[i] || 0, rise: y.sunrise[i], set: y.sunset[i] })).filter(d => d.hi != null && d.lo != null && d.t < this.t1);
    const c = f.current; this.cur = { t: c.time, T: c.temperature_2m, F: c.apparent_temperature ?? c.temperature_2m, c: c.weather_code ?? 3, cl: c.cloud_cover ?? 50, w: c.wind_speed_10m ?? 0, g: c.wind_gusts_10m ?? 0, d: c.wind_direction_10m ?? 0, rh: c.relative_humidity_2m ?? 50, pr: c.pressure_msl ?? 1013 };
    const m = f.minutely_15; this.soon = m ? m.time.map((t, i) => ({ t, p: (m.precipitation?.[i] || 0) * 4, sn: (m.snowfall?.[i] || 0) * 4 })) : [];
    this.air = raw.a?.hourly?.us_aqi ? { t0: raw.a.hourly.time[0], h: raw.a.hourly.us_aqi, now: raw.a.current || {} } : null;
    this.alerts = raw.w || [];
  }
  // The offset from UTC of the place's own clock, right also after a change to or from summer time
  offset(t) { const k = Math.floor(t / 43200); let o = this.offs.get(k); if (o === undefined) { const p = {}; try { for (const { type, value } of new Intl.DateTimeFormat('en-US', { timeZone: this.tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t * 1000))) p[type] = +value; o = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) / 1000 - Math.floor(t / 60) * 60; } catch { o = this.off; } this.offs.set(k, o); } return o; }
  local(t) { return new Date((t + this.offset(t)) * 1000); }
  dayI(t) { let i = 0; while (i < this.days.length - 1 && this.days[i + 1].t <= t) i++; return i; }
  day(t) { return this.days[this.dayI(t)]; }
  clock(t, minutes = true) { const d = this.local(t + 30), h = d.getUTCHours(), m = d.getUTCMinutes(), mm = String(m).padStart(2, '0'); return S.units.h === 24 ? String(h).padStart(2, '0') + ':' + (minutes ? mm : '00') : (h % 12 || 12) + (minutes && m ? ':' + mm : '') + (h < 12 ? ' AM' : ' PM'); }
  weekday(t, short) { return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][this.local(t).getUTCDay()].slice(0, short ? 3 : 9); }
  date(t, short) { return new Intl.DateTimeFormat('en', { month: short ? 'short' : 'long', day: 'numeric', timeZone: 'UTC' }).format(this.local(t)); }
  isToday(t) { return this.dayI(t) === this.dayI(now()); }
  // Any moment. Amounts belong to the hour that runs at t: the service gives each hour's sum at its end.
  at(t) {
    const x = clamp((t - this.t0) / 3600, 0, this.n - 1.001), i = Math.floor(x), k = x - i, s = k * k * (3 - 2 * k), o = { t }, h = this.h;
    for (const q of ['T', 'F', 'rh', 'dp', 'pr', 'cl', 'v', 'w', 'g', 'uv', 'gs']) o[q] = mix(h[q][i], h[q][i + 1], q === 'T' ? s : k);
    o.d = (h.d[i] + ((h.d[i + 1] - h.d[i] + 540) % 360 - 180) * k + 360) % 360; o.p = h.p[i + 1]; o.sn = h.sn[i + 1]; o.pop = h.pop[i + 1]; o.c = h.c[k < .5 ? i : i + 1]; o.v /= 1000;
    if (o.p >= .15 && o.c < 51) o.c = o.sn > .05 ? 71 : 61;
    const a = this.air, j = a ? (t - a.t0) / 3600 : -1; o.aq = a && j >= 0 && j < a.h.length ? a.h[Math.floor(j)] : null;
    return o;
  }
  live(t) { const v = this.at(t); if (t - this.cur.t < 5400) { const p = v.p; Object.assign(v, this.cur, { t }); v.p = v.c >= 51 ? Math.max(p, .15) : 0; } return v; }
}

// Alerts: Canada from Environment Canada, the United States from the National Weather Service
async function alerts(p) {
  const la = p.lat, lo = p.lon, out = [], ca = la > 41.6 && la < 84 && lo > -141.1 && lo < -52, us = (la > 24 && la < 49.6 && lo > -125 && lo < -66) || (la > 51 && lo < -129.9 && lo > -180) || (la > 18 && la < 23 && lo < -154 && lo > -161);
  const jobs = [];
  if (ca) jobs.push(get('https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=20&bbox=' + [lo - .01, la - .01, lo + .01, la + .01].map(x => x.toFixed(3)), 9000).then(r => { for (const { properties: a } of r.features || []) if (!/ended|cancel/i.test(a.status_en || '')) out.push({ name: a.alert_name_en || a.alert_short_name_en, level: /warning/i.test(a.alert_type || a.alert_name_en) ? 2 : /watch/i.test(a.alert_type || a.alert_name_en) ? 1 : 0, area: a.feature_name_en, text: a.alert_text_en, end: a.event_end_datetime || a.expiration_datetime, by: 'Environment Canada' }); }));
  if (us) jobs.push(get('https://api.weather.gov/alerts/active?point=' + la.toFixed(3) + ',' + lo.toFixed(3), 9000).then(r => { for (const { properties: a } of r.features || []) out.push({ name: a.event, level: /warning/i.test(a.event) ? 2 : /watch/i.test(a.event) ? 1 : 0, area: a.areaDesc, text: [a.description, a.instruction].filter(Boolean).join('\n\n'), end: a.ends || a.expires, by: a.senderName }); }));
  const done = await Promise.allSettled(jobs); if (jobs.length && done.every(d => d.status === 'rejected')) return null; const seen = new Set();
  return out.filter(a => a.name && !seen.has(a.name) && seen.add(a.name)).sort((a, b) => b.level - a.level).map(a => ({ ...a, name: a.name[0].toUpperCase() + a.name.slice(1), text: (a.text || '').slice(0, 6000) }));
}
const cacheKey = p => 'skylight.w1.' + idOf(p);
export const cached = p => { const r = read(cacheKey(p), null); try { return r && now() - r.at < 9 * 86400 && r.f?.hourly ? new Weather(p, r) : null; } catch { return null; } };
// The forecast comes first and alone. Air and alerts follow in their own time through later(weather), so a slow service holds nothing up.
export async function load(p, later) {
  const w = where(p), old = read(cacheKey(p), {}), side = [
    get('https://air-quality-api.open-meteo.com/v1/air-quality?' + w + '&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&hourly=us_aqi&past_days=1&forecast_days=5&timezone=auto&timeformat=unixtime').then(a => ({ a })), alerts(p).then(q => (q ? { w: q } : {})),
  ]; for (const q of side) q.catch(() => {});
  const f = await get('https://api.open-meteo.com/v1/forecast?' + w + '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl&minutely_15=precipitation,snowfall&forecast_minutely_15=24&hourly=' + HOURLY + '&daily=' + DAILY + '&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=15');
  if (!f?.hourly?.time?.length || !f.current || !f.daily) throw new Error('The forecast came in another shape');
  const raw = { at: now(), f, a: old.a ?? null, w: (old.w || []).filter(a => !a.end || Date.parse(a.end) / 1000 > now()) }; write(cacheKey(p), raw);
  for (const q of side) q.then(x => { Object.assign(raw, x); write(cacheKey(p), raw); setTimeout(() => later?.(new Weather(p, raw)), 0); }).catch(() => {});
  return new Weather(p, raw);
}
export const lend = (a, b) => { const r = read(cacheKey(a), null); if (r && !read(cacheKey(b), null)) write(cacheKey(b), { ...r, at: Math.min(r.at, now() - 601) }); };   // the forecast from round the corner, until the exact one is here
export const forget = p => { try { localStorage.removeItem(cacheKey(p)); } catch { /* nothing kept */ } };

// The usual high and low, and the extremes, of each day of the year: from the last 10 years. Asked for once a season.
export async function normals(p) {
  p = { lat: Math.round(p.lat * 10) / 10, lon: Math.round(p.lon * 10) / 10 }; const k = 'skylight.n1.' + idOf(p), had = read(k, null);   // one answer for each tenth of a degree: a drive doesn't ask again at every turn if (had && now() - had.at < 60 * 86400) return had;
  const y = new Date(now() * 1000).getUTCFullYear(), r = await get('https://archive-api.open-meteo.com/v1/archive?' + where(p) + '&start_date=' + (y - 10) + '-01-01&end_date=' + (y - 1) + '-12-31&daily=temperature_2m_max,temperature_2m_min&timezone=auto', 25000), hi = Array.from({ length: 366 }, () => []), lo = Array.from({ length: 366 }, () => []);
  r.daily.time.forEach((d, i) => { const n = doy(d), a = r.daily.temperature_2m_max[i], b = r.daily.temperature_2m_min[i]; if (a != null) hi[n].push(a); if (b != null) lo[n].push(b); });
  const near = (a, i, w, f) => { const v = []; for (let j = -w; j <= w; j++) v.push(...a[(i + j + 366) % 366]); return Math.round(f(v) * 10) / 10; }, avg = v => v.reduce((x, z) => x + z, 0) / v.length;
  const out = { at: now(), hi: hi.map((_, i) => near(hi, i, 7, avg)), lo: lo.map((_, i) => near(lo, i, 7, avg)), top: hi.map((_, i) => near(hi, i, 1, v => Math.max(...v))), low: lo.map((_, i) => near(lo, i, 1, v => Math.min(...v))) }; write(k, out); tidy('skylight.n1.', 12); return out;
}
const tidy = (head, most) => { try { const l = Object.keys(localStorage).filter(k => k.startsWith(head)).map(k => [read(k, {}).at || 0, k]).sort((a, b) => b[0] - a[0]); for (const [, k] of l.slice(most)) localStorage.removeItem(k); } catch { /* nothing kept */ } };
export const doy = s => { const [, m, d] = s.split('-').map(Number); return [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335][m - 1] + d - 1; };

/* ---------- places ---------- */
export async function search(q) {
  const ask = s => get('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(s) + '&count=12&language=en&format=json').then(r => r.results || []);
  const [head, ...tail] = q.split(',').map(s => s.trim()), hint = tail.join(' ').toLowerCase(); let r = await ask(head);
  if (hint) { const m = r.filter(x => [x.admin1, x.country, x.country_code].some(s => (s || '').toLowerCase().startsWith(hint))); if (m.length) r = m; }
  return r.slice(0, 8).map(x => ({ name: x.name, sub: [x.admin1 !== x.name && x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}
export const far = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371; };   // km
// The phone's own position, for as long as the app is open. It is rounded to about a kilometre before anything else sees it.
export function watch(ok, no) {
  if (!navigator.geolocation) { no({ code: 2 }); return () => {}; }
  const id = navigator.geolocation.watchPosition(g => ok({ lat: +g.coords.latitude.toFixed(2), lon: +g.coords.longitude.toFixed(2), km: (g.coords.accuracy || 0) / 1000 }), no, { enableHighAccuracy: false, maximumAge: 30000 });
  return () => navigator.geolocation.clearWatch(id);
}
// What that spot is called: the city, or outside of one the town, then the county or region. Two services, and the names it has had before.
const NK = 'skylight.names.v1', neat = s => String(s || '').replace(/^\(Old\)\s*/i, '').replace(/^Old Toronto$/, 'Toronto').replace(/^(?:Regional Municipality|Region) of (.+)$/, '$1 Region').replace(/^(?:City|Town|Township|Municipality) of (.+)$/, '$1').trim();
const NAMERS = [
  async p => { const r = await get('https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en&' + where(p), 5000), area = (r.localityInfo?.administrative || []).filter(a => a.adminLevel > 4).sort((a, b) => b.adminLevel - a.adminLevel)[0]?.name; return [r.city || r.locality || area || r.principalSubdivision, r.principalSubdivision || r.countryName]; },
  async p => { const r = await get('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=' + p.lat.toFixed(2) + '&lon=' + p.lon.toFixed(2), 6000), a = r.address || {}; return [a.city || a.town || a.village || a.municipality || a.township || a.county || a.state_district || a.state, a.state || a.country]; },
];
export async function nameOf(p) {
  const kept = read(NK, {}), k = idOf(p); if (kept[k]) return kept[k];
  for (const f of NAMERS) try { const [a, b] = await f(p), name = neat(a); if (name) { const n = { name, sub: b && b !== name ? b : '' }, l = Object.entries(kept).slice(-79); write(NK, { ...Object.fromEntries(l), [k]: n }); return n; } } catch { /* ask the next one */ }
  return { name: 'My location', sub: '' };
}
export async function glance(list) {   // the city list: now, high and low of all places in one request
  const r = await get('https://api.open-meteo.com/v1/forecast?latitude=' + list.map(p => p.lat.toFixed(2)) + '&longitude=' + list.map(p => p.lon.toFixed(2)) + '&current=temperature_2m,weather_code,cloud_cover,is_day&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&timeformat=unixtime&forecast_days=1');
  return (Array.isArray(r) ? r : [r]).map(x => ({ T: x.current.temperature_2m, c: x.current.weather_code, cl: x.current.cloud_cover, hi: x.daily.temperature_2m_max[0], lo: x.daily.temperature_2m_min[0], rise: x.daily.sunrise[0], set: x.daily.sunset[0], off: x.utc_offset_seconds }));
}

/* ---------- sun and moon ---------- */
const R = Math.PI / 180;
export function heavens(w, t) {
  const n = t / 86400 - 10957.5, sin = x => Math.sin(x * R), g = 357.528 + .9856003 * n, ls = 280.46 + .9856474 * n + 1.915 * sin(g) + .02 * sin(2 * g), e = 23.439 * R, day = w.day(t), noon = (day.set > day.rise ? (day.rise + day.set) / 2 : day.t + 43200);
  const eq = (l, b) => { l *= R; b *= R; return [Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)), Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l))]; };
  const [ra, dec] = eq(ls, 0), H = (t - noon) / 240 * R, M = 134.963 + 13.064993 * n, F = 93.272 + 13.22935 * n, D = 297.85 + 12.190749 * n;
  const lm = 218.316 + 13.176396 * n + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + .658 * sin(2 * D) - .186 * sin(g), [mra, mdec] = eq(lm, 5.128 * sin(F)), f = w.lat * R;
  const pos = (h, d) => ({ el: Math.asin(clamp(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(h), -1, 1)) / R, az: Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(d) * Math.cos(f)) / R });
  const ph = ((lm - ls) % 360 + 360) % 360; return { sun: pos(H, dec), moon: pos(H + ra - mra, mdec), ph, lit: (1 - Math.cos(ph * R)) / 2, lat: w.lat, lst: ((280.46061837 + 360.98564736629 * n + w.lon) % 360 + 360) % 360 };   // lst: how far the stars have turned
}
export const crossings = (f, a, b) => { const out = []; let p = f(a); for (let x = a + 600; x <= b; x += 600) { const q = f(x); if (p < 0 !== q < 0) out.push({ t: x - 600 * q / (q - p), up: q > 0 }); p = q; } return out; };
export const moonName = p => p < 7 || p > 353 ? 'New moon' : p < 83 ? 'Waxing crescent' : p < 97 ? 'First quarter' : p < 173 ? 'Waxing gibbous' : p < 187 ? 'Full moon' : p < 263 ? 'Waning gibbous' : p < 277 ? 'Last quarter' : 'Waning crescent';

/* ---------- the best time for something ---------- */
const band = (x, a, b, c, d) => sst(a, b, x) * (1 - sst(c, d, x)), dry = v => (1 - sst(.05, .5, v.p)) * (1 - sst(20, 70, v.pop) * .7);
export const ACTIVITIES = {
  run: ['Run', (v, H) => band(v.F, -14, 3, 17, 31) * dry(v) * (1 - sst(20, 50, v.w) * .7) * (1 - sst(100, 180, v.aq ?? 50)) * (H.sun.el > -6 ? 1 : .55)],
  bike: ['Bike ride', (v, H) => band(v.F, -5, 10, 25, 35) * dry(v) * (1 - sst(14, 38, v.w)) * (H.sun.el > -3 ? 1 : .3) * (1 - sst(100, 180, v.aq ?? 50))],
  walk: ['Walk', (v, H) => band(v.F, -18, 6, 25, 34) * dry(v) * (1 - sst(25, 55, v.g) * .6) * (H.sun.el > -4 ? 1 : .5)],
  patio: ['Patio', (v, H) => band(v.F, 11, 19, 28, 36) * dry(v) * (1 - sst(15, 40, v.g)) * (H.sun.el > -8 ? 1 : .6)],
  photo: ['Photos', (v, H) => band(H.sun.el, -7, -2, 6, 13) * (1 - v.p) * band(v.cl, -1, 25, 70, 101)],
  stars: ['Stargazing', (v, H) => (1 - sst(-16, -9, H.sun.el)) * (1 - sst(10, 60, v.cl)) * (1 - .55 * H.lit * +(H.moon.el > 0)) * dry(v)],
  snow: ['Skiing', (v, H) => band(v.T, -24, -9, -1, 4) * (1 - sst(30, 65, v.g)) * (H.sun.el > -2 ? 1 : .35) * (snowy(v.c) || v.gs > .08 ? 1 : .15)],
  car: ['Car wash', (v, H) => sst(-1, 4, v.T) * dry(v) * (H.sun.el > 0 ? 1 : .3)],
};
export function best(w, id) {   // each of the next 48 hours from 0 to 1, and the best run of hours in them
  const f = ACTIVITIES[id][1], a = Math.ceil(now() / 3600) * 3600, list = []; for (let t = a; t < Math.min(a + 48 * 3600, w.t1 - 3600); t += 3600) { const v = w.at(t + 1800); list.push({ t, s: clamp(f(v, heavens(w, t + 1800))), v }); }
  if (id === 'car') list.forEach((x, i) => { x.s *= 1 - Math.min(.8, list.slice(i, i + 24).reduce((q, z) => q + z.v.p, 0) / 4); });
  let top = null; for (let i = 0; i < list.length; i++) for (let n = 1; n <= 3 && i + n <= list.length; n++) { const s = list.slice(i, i + n).reduce((q, x) => q + x.s, 0) / n + (n - 1) * .025; if (!top || s > top.s + .01) top = { s, a: list[i].t, b: list[i].t + n * 3600, v: list[i + (n >> 1)].v }; }
  return { list, top };
}
