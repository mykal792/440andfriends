// Settings > Commissioner > Analytics (commish only): the site's own visit counts, from Supabase `site_visits` (migration 039,
// logged by src/lib/track.js) through `site_stats(days)`. Totals, visits by day, a US / world map with a dot per
// town, top pages, hours, devices, where visits came from, the podcast (league vs outside listeners), members.
// Base maps: /analytics-maps.json (src/lib/analytics-maps.js), projected here with the same d3-geo numbers.
import { geoAlbersUsa, geoNaturalEarth1 } from 'd3-geo';
import { sb } from './supabase.js';
import { I_MARK } from './info-mark.js';

const RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('en-US');
const DROP = '<svg class="an-drop" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="#c4c4c4"/></svg>';
const dur = (s) => {
  s = Math.round(s || 0);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};
const ST = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', 'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };
const US = (c) => /^(United States|US|USA)$/i.test(c || '');
const place = (p) => {
  const where = US(p.country) ? (ST[p.region] || p.region) : (p.country || '');
  return [p.city || p.region, where].filter(Boolean).join(', ') || 'Somewhere';
};
const ago = (t) => {
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  if (m < 60) return m <= 1 ? 'just now' : `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`;
};

let root, days = 30, data = null, maps = null, mapKind = 'us', placeBy = 'city', pagesAll = false, wired = false;
const FACES = {}, NAMES = {};
let faceN = 0;
const face = (k) => {
  const svg = FACES[k]; const n = ++faceN;
  if (!svg) return `<span class="an-av an-ini">${esc(String(NAMES[k] || k).slice(0, 2))}</span>`;
  return `<span class="an-av">${svg.replace(/id="([^"]+)"/g, `id="a${n}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#a${n}-$1)`).replace(/href="#([^"]+)"/g, `href="#a${n}-$1"`)}</span>`;
};

export function startAnalytics(el) {
  if (!el) return;
  if (root === el && data) { slideAll(false); sizeDots(); return; }   // opened again: keep what's there
  root = el;
  try { days = Number(localStorage.getItem('an-days') ?? 30); if (!RANGES.some(([d]) => d === days)) days = 30; } catch {}
  document.getElementById('cmFaces')?.content.querySelectorAll('[data-k]').forEach((f) => { FACES[f.dataset.k] = f.innerHTML; NAMES[f.dataset.k] = f.dataset.n; });
  if (!wired) {
    wired = true;
    root.addEventListener('click', onClick);
    root.addEventListener('pointermove', onHover);
    root.addEventListener('pointerleave', () => readout(null), true);
    addEventListener('resize', () => { if (!root.hidden) { slideAll(); sizeDots(); sideFade(); } });
  }
  if (!root.dataset.drawn) { root.dataset.drawn = '1'; root.innerHTML = shell(); slideAll(false); }
  if (!maps) fetch(`${root.dataset.base || ''}/analytics-maps.json`).then((r) => r.json()).then((m) => { maps = m; drawMap(); }).catch(() => {});
  load();
}

async function load() {
  const box = root.querySelector('#anBody');
  box.classList.add('busy');
  const { data: d, error } = await sb.rpc('site_stats', { p_days: days });
  box.classList.remove('busy');
  if (error) {
    const missing = /site_stats|PGRST202|does not exist/i.test(`${error.code} ${error.message}`);
    box.innerHTML = `<div class="an-card an-span"><p class="an-empty">${missing
      ? 'Analytics isn’t switched on yet. Run migration 039 (Actions &gt; Database update &gt; apply), then deploy the <b>where</b> Edge Function for the map.'
      : 'Couldn’t load the numbers. Try again in a minute.'}</p></div>`;
    return;
  }
  data = d;
  root.dispatchEvent(new CustomEvent('an-totals', { detail: d, bubbles: true }));
  box.innerHTML = body(d);
  root.querySelector('#anNow').innerHTML = `<i></i>${num(d.now)} on the site now`;
  drawMap();
  sideFade();
}
// league members on phones: the numbers slide sideways, the names stay; the right edge fades while there's more to see
function sideFade() {
  const b = root?.querySelector('.an-xs'), l = b?.firstElementChild; if (!l) return;
  const f = () => { b.classList.toggle('more', l.scrollWidth - l.clientWidth - l.scrollLeft > 2); b.classList.toggle('slid', l.scrollLeft > 1);
    const s = l.scrollLeft > 1, t = root.querySelector('[data-slide]'); t.classList.toggle('bk', s); t.firstElementChild.textContent = s ? 'Pages' : 'Last on'; t.hidden = l.scrollWidth - l.clientWidth <= 2; };
  l.onscroll = f; f();
}

// ---------------------------------------------------------------- the page ---
function shell() {
  return `<div class="an-top">
      <div class="an-seg" id="anRange" role="radiogroup" aria-label="How far back"><span class="thumb"></span>${RANGES.map(([d, t]) => `<button type="button" role="radio" class="s4-label${d === days ? ' on' : ''}" aria-checked="${d === days}" data-days="${d}">${t}</button>`).join('')}</div>
      <div class="an-tr"><span class="an-now" id="anNow"><i></i>&nbsp;</span>
      <button type="button" class="ib" id="anInfo" aria-expanded="false" aria-controls="anInfoBox" aria-label="How these numbers work">${I_MARK}</button></div>
    </div>
    <div class="an-ibox" id="anInfoBox" hidden>
      <p>The site counts its own visits. Nothing goes to Google or anyone else.</p>
      <p><b>Visitors</b> are browsers: a member is counted once however many phones he uses; a guest is counted once per phone or computer. A <b>visit</b> is a run of pages with less than 30 minutes between them. <b>Time</b> only counts while the page is on screen.</p>
      <p><b>Where</b> comes from a look-up of the visitor's internet address, turned into a town and rounded to about 10 km. The address itself is never kept. Phones on mobile data often show up as the nearest big city.</p>
      <p><b>Podcast</b>: every press of play. Outside the league = not signed in.</p>
      <p>Bots and the site's own tests aren't counted. Days and hours are Eastern time.</p>
    </div>
    <div class="an-grid" id="anBody"><div class="an-card an-span"><p class="an-empty">Loading…</p></div></div>`;
}

function body(d) {
  const T = d.totals || {}, P = d.prev;
  if (!T.views && !(d.podcast?.plays)) {
    return `<div class="an-card an-span"><p class="an-empty">No visits ${days ? `in the last ${days} days` : 'yet'}.${d.first ? '' : ' Counting starts once the site is published with analytics on.'}</p></div>`;
  }
  const ch = (now, was) => {
    if (!P || !was) return '';
    const pc = Math.round(((now - was) / was) * 100);
    if (!pc) return `<small class="an-ch">Same as the ${days} days before</small>`;
    return `<small class="an-ch ${pc > 0 ? 'up' : 'dn'}"><svg viewBox="0 0 10 8" aria-hidden="true"><path d="M5 .8 9.2 7.2H.8z"/></svg>${Math.abs(pc)}% vs the ${days} days before</small>`;
  };
  return `
    ${tile('Visitors', num(T.visitors), `${num(T.members)} member${T.members === 1 ? '' : 's'} · ${num(T.guests)} guest${T.guests === 1 ? '' : 's'}`, ch(T.visitors, P?.visitors))}
    ${tile('Page views', num(T.views), `${num(T.visits)} visit${T.visits === 1 ? '' : 's'}`, ch(T.views, P?.views))}
    ${tile('Time per visit', dur(T.visit_s), `${dur(T.page_s)} a page`, '')}
    ${tile('Pages per visit', T.per_visit ?? '—', `${T.one_page ?? 0}% saw one page`, '')}
    ${daysCard(d)}
    ${mapCard(d)}
    ${pagesCard(d)}
    ${hoursCard(d)}
    ${devCard(d)}
    ${srcCard(d)}
    ${podCard(d.podcast || {})}
    ${peopleCard(d)}`;
}
const tile = (t, n, sub, ch) => `<div class="an-card an-tile"><h3 class="an-lbl">${t}</h3><b class="an-big">${n}</b><span class="an-sub">${sub}</span>${ch}</div>`;
const head = (t, extra = '') => `<div class="an-hd"><h2 class="an-h2">${t}</h2>${extra}</div>`;

// visits by day (by week past 60 days): members charcoal, guests mint, stacked
function buckets(d) {
  const byDay = new Map((d.by_day || []).map((x) => [x.d, x]));
  const first = days ? null : (d.by_day?.[0]?.d);
  const end = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const start = days ? new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1) : new Date(`${first}T12:00`);
  const out = []; const span = Math.round((end - start) / 864e5) + 1; const week = span > 60;
  for (let t = new Date(start.getFullYear(), start.getMonth(), start.getDate()); t <= end; t.setDate(t.getDate() + (week ? 7 : 1))) {
    const b = { d: new Date(t), visitors: 0, guests: 0, views: 0, week };
    for (let i = 0; i < (week ? 7 : 1); i++) {
      const k = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i); if (k > end) break;
      const x = byDay.get(`${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`);
      if (x) { b.visitors += x.visitors; b.guests += x.guests; b.views += x.views; }
    }
    out.push(b);
  }
  return out;
}
const dayName = (b) => (b.week ? 'Week of ' : '') + b.d.toLocaleDateString('en-US', b.week ? { month: 'short', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' });
function daysCard(d) {
  const B = buckets(d); const max = Math.max(1, ...B.map((b) => b.visitors));
  const W = 1000, H = 200, gap = B.length > 45 ? 2 : 4, bw = (W - gap * (B.length - 1)) / B.length;
  const step = Math.ceil(max / 4 / 5) * 5 || 1; const top = Math.ceil(max / step) * step;
  const y = (v) => H - (v / top) * H;
  let grid = ''; for (let v = step; v <= top; v += step) grid += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${W}" y="${y(v) - 4}">${v}</text>`;
  const bars = B.map((b, i) => {
    const x = i * (bw + gap), m = b.visitors - b.guests;
    return `<g data-bar="${i}"><rect class="hit" x="${x - gap / 2}" y="0" width="${bw + gap}" height="${H}"/>${m ? `<rect class="m" x="${x}" y="${y(m)}" width="${bw}" height="${H - y(m)}" rx="${Math.min(3, bw / 2)}"/>` : ''}${b.guests ? `<rect class="g" x="${x}" y="${y(b.visitors)}" width="${bw}" height="${y(m) - y(b.visitors)}" rx="${Math.min(3, bw / 2)}"/>` : ''}</g>`;
  }).join('');
  const lab = [0, Math.floor((B.length - 1) / 2), B.length - 1].filter((v, i, a) => a.indexOf(v) === i)
    .map((i) => `<span style="left:${((i * (bw + gap) + bw / 2) / W) * 100}%">${B[i].d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>`).join('');
  root._B = B;
  const tot = B.reduce((a, b) => a + b.visitors, 0);
  return `<section class="an-card an-span an-days">${head(`Visitors by ${B[0]?.week ? 'week' : 'day'}`, `<span class="an-key"><i class="m"></i>Members<i class="g"></i>Guests</span>`)}
    <p class="an-read" id="anRead" data-def="${esc(`Busiest: ${dayName(B.reduce((a, b) => (b.visitors > a.visitors ? b : a), B[0]))}`)}">${esc(`Busiest: ${dayName(B.reduce((a, b) => (b.visitors > a.visitors ? b : a), B[0]))}`)}</p>
    <div class="an-chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="${tot} visitors">${grid}${bars}</svg><div class="an-x">${lab}</div></div></section>`;
}

function mapCard(d) {
  const P = d.places || [];
  const usShare = P.reduce((a, p) => a + (US(p.country) ? p.visitors : 0), 0) / Math.max(1, P.reduce((a, p) => a + p.visitors, 0));
  if (!root._mapPicked) mapKind = !P.length || usShare >= 0.6 ? 'us' : 'world';
  return `<section class="an-card an-map">${head("Where they're from", `<div class="an-seg sm" id="anMapSw" role="radiogroup" aria-label="Map"><span class="thumb"></span><button type="button" role="radio" class="s4-label${mapKind === 'us' ? ' on' : ''}" data-map="us">US</button><button type="button" role="radio" class="s4-label${mapKind === 'world' ? ' on' : ''}" data-map="world">World</button></div>`)}
    <div class="an-mapbox" id="anMap"><p class="an-empty">${P.length ? 'Drawing the map…' : 'No towns yet. The map fills in once the <b>where</b> Edge Function is deployed.'}</p></div>
    <p class="an-read sm" id="anPlace" data-def="${P.length ? 'Tap a dot' : ''}">${P.length ? 'Tap a dot' : ''}</p></section>
    <section class="an-card an-places">${head('Top places', `<div class="an-seg sm" id="anPlaceSw" role="radiogroup" aria-label="Places"><span class="thumb"></span><button type="button" role="radio" class="s4-label${placeBy === 'city' ? ' on' : ''}" data-by="city">Towns</button><button type="button" role="radio" class="s4-label${placeBy === 'state' ? ' on' : ''}" data-by="state">States</button></div>`)}
    <div class="an-list" id="anPlaces">${placesList(d)}</div></section>`;
}
function placesList(d) {
  let rows;
  if (placeBy === 'state') rows = (d.regions || []).map((r) => ({ name: US(r.country) ? (r.region || 'United States') : [r.region, r.country].filter(Boolean).join(', '), n: r.visitors }));
  else rows = (d.places || []).map((p) => ({ name: place(p), n: p.visitors, g: p.guests }));
  if (!rows.length) return '<p class="an-empty sm">Nothing yet.</p>';
  const max = Math.max(...rows.map((r) => r.n));
  return rows.slice(0, 10).map((r, i) => `<div class="an-row"><span class="an-rk">${i + 1}</span><span class="an-nm"><i class="an-bar" style="width:${(r.n / max) * 100}%"></i><span>${esc(r.name)}</span></span><b>${num(r.n)}</b></div>`).join('');
}

function pagesCard(d) {
  const P = d.pages || []; const max = Math.max(1, ...P.map((p) => p.views));
  const rows = (pagesAll ? P : P.slice(0, 8)).map((p, i) => `<div class="an-row an-pg"><span class="an-rk">${i + 1}</span>
    <span class="an-nm"><i class="an-bar" style="width:${(p.views / max) * 100}%"></i><span title="${esc(p.path)}">${esc(p.title || p.path)}</span></span>
    <b>${num(p.views)}</b><span class="an-t">${p.secs ? dur(p.secs) : '—'}</span></div>`).join('');
  return `<section class="an-card an-pages">${head('Top pages')}
    <div class="an-list"><div class="an-row an-pg an-th"><span></span><span>Page</span><span>Views</span><span>Avg time</span></div>${rows}</div>
    ${P.length > 8 ? `<button type="button" class="an-more s4-label" data-more="pages" aria-expanded="${pagesAll}">${pagesAll ? 'Show fewer' : `Show all ${P.length}`}${DROP}</button>` : ''}</section>`;
}

function hoursCard(d) {
  const H = Array.from({ length: 24 }, (_, h) => (d.hours || []).find((x) => x.h === h)?.views || 0);
  const max = Math.max(1, ...H); const peak = H.indexOf(max);
  const hr = (h) => `${h % 12 || 12}${h < 12 ? ' AM' : ' PM'}`;
  return `<section class="an-card an-hours">${head('Time of day')}
    <p class="an-read" id="anHr" data-def="Busiest around ${hr(peak)}">Busiest around ${hr(peak)}</p>
    <div class="an-hbars">${H.map((v, h) => `<i data-hr="${h}" data-v="${v}" class="${h === peak ? 'pk' : ''}" style="height:${Math.max(3, (v / max) * 100)}%" title="${hr(h)}: ${v} page views"></i>`).join('')}</div>
    <div class="an-hx"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div></section>`;
}

const DEV_ICON = {
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 18.3h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  tablet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3" width="17" height="18" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.5 18h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  desktop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 20.5h7M12 16.5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
function devCard(d) {
  const D = d.devices || []; const tot = D.reduce((a, x) => a + x.visitors, 0) || 1;
  const NAME = { phone: 'Phone', tablet: 'iPad / tablet', desktop: 'Computer' };
  return `<section class="an-card an-dev">${head('Devices')}<div class="an-list">${['phone', 'tablet', 'desktop'].map((k) => {
    const v = D.find((x) => x.device === k)?.visitors || 0; const pc = Math.round((v / tot) * 100);
    return `<div class="an-row an-dv"><span class="an-ic">${DEV_ICON[k]}</span><span class="an-nm"><i class="an-bar" style="width:${pc}%"></i><span>${NAME[k]}</span></span><b>${pc}%</b></div>`;
  }).join('')}</div></section>`;
}
function srcCard(d) {
  const S = d.sources || []; const tot = S.reduce((a, x) => a + x.visits, 0) || 1;
  const NAME = (s) => ({ '': 'Typed in / saved link', 't.co': 'X (Twitter)', 'facebook.com': 'Facebook', 'm.facebook.com': 'Facebook', 'l.facebook.com': 'Facebook', 'google.com': 'Google', 'instagram.com': 'Instagram', 'l.instagram.com': 'Instagram' }[s] ?? s);
  return `<section class="an-card an-src">${head('Came from')}<div class="an-list">${S.slice(0, 6).map((x) => {
    const pc = Math.round((x.visits / tot) * 100);
    return `<div class="an-row an-dv"><span class="an-nm"><i class="an-bar" style="width:${pc}%"></i><span>${esc(NAME(x.source))}</span></span><b>${pc}%</b></div>`;
  }).join('') || '<p class="an-empty sm">Nothing yet.</p>'}</div></section>`;
}

function podCard(p) {
  const plays = p.plays || 0, out = p.guest_plays || 0, pc = plays ? Math.round((out / plays) * 100) : 0;
  const eps = (p.episodes || []).map((e) => `<div class="an-row an-ep"><span class="an-nm"><span>${e.number ? `<em>EP ${e.number}</em>` : ''}${esc(e.title || 'Episode')}</span></span><b>${num(e.plays)}</b><span class="an-t">${num(e.guest_plays)}</span></div>`).join('');
  const places = (p.places || []).map((x) => `<div class="an-row"><span class="an-nm"><span>${esc(place(x))}</span></span><b>${num(x.listeners)}</b></div>`).join('');
  return `<section class="an-card an-span an-pod">${head('Podcast')}
    <div class="an-pgrid">
      <div class="an-ptiles">
        <div class="an-pt"><b class="an-big">${num(plays)}</b><span class="an-lbl">Plays</span></div>
        <div class="an-pt"><b class="an-big">${num(p.guests)}</b><span class="an-lbl">Outside listeners</span></div>
        <div class="an-pt"><b class="an-big">${num(p.members)}</b><span class="an-lbl">Members listening</span></div>
        <div class="an-split" aria-label="${pc}% of plays from outside the league"><i class="m" style="flex:${plays - out || 0.0001}"></i><i class="g" style="flex:${out || 0.0001}"></i></div>
        <span class="an-key"><i class="m"></i>League ${100 - pc}%<i class="g"></i>Outside ${pc}%</span>
      </div>
      <div><h3 class="an-h3">Outside listeners from</h3><div class="an-list">${places || '<p class="an-empty sm">No outside listeners yet.</p>'}</div></div>
      <div><h3 class="an-h3">Episodes</h3><div class="an-list">${eps ? `<div class="an-row an-ep an-th"><span>Episode</span><span>Plays</span><span>Outside</span></div>${eps}` : '<p class="an-empty sm">No plays yet.</p>'}</div></div>
    </div></section>`;
}

function peopleCard(d) {
  const L = d.people || [];
  if (!L.length) return '';
  return `<section class="an-card an-span an-people">${head('League members', `<button type="button" class="an-slide s4-label" data-slide><span>Last on</span>${DROP}</button>`)}
    <div class="an-xs"><div class="an-list"><div class="an-row an-pp an-th"><span></span><span>Member</span><span>Pages</span><span>Visits</span><span>Time</span><span>Last on</span></div>
    ${L.map((m) => `<div class="an-row an-pp">${face(m.key)}<span class="an-who">${esc(NAMES[m.key] || m.key)}</span><b>${num(m.views)}</b><span>${num(m.visits)}</span><span>${dur(m.secs)}</span><span class="an-t">${ago(m.last)}</span></div>`).join('')}</div></div></section>`;
}

// ---------------------------------------------------------------- the map ---
// Tap a dot to zoom in on it (towns close together split apart, names show), + / − buttons, drag to move
// around while zoomed, the round arrow goes back to the whole map. Dots and names keep their screen size.
let view = null, full = null, anim = 0;
const PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MINUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const RESET = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5M3.2 2.6v2.6h2.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function drawMap() {
  const box = root?.querySelector('#anMap');
  if (!box || !maps || !data?.places?.length) return;
  const M = maps[mapKind];
  const pr = (M.proj.kind === 'albersUsa' ? geoAlbersUsa() : geoNaturalEarth1()).scale(M.proj.scale).translate(M.proj.translate);
  const P = data.places.map((p, i) => ({ p, i, xy: pr([p.lon, p.lat]) })).filter((x) => x.xy).sort((a, b) => b.p.visitors - a.p.visitors);
  const max = Math.max(1, ...P.map((x) => x.p.visitors));
  full = { x: 0, y: 0, w: M.w, h: M.h }; view = { ...full };
  const outside = mapKind === 'us' ? data.places.filter((p) => !US(p.country)).reduce((a, p) => a + p.visitors, 0) : 0;
  box.innerHTML = `<svg viewBox="0 0 ${M.w} ${M.h}" role="img" aria-label="Map of visitors"><path class="land" d="${M.land}"/><path class="lines" d="${M.lines}"/>
    <g class="dots">${P.map((x) => `<circle data-pl="${x.i}" data-r="${(4 + 9 * Math.sqrt(x.p.visitors / max)).toFixed(1)}" cx="${x.xy[0].toFixed(1)}" cy="${x.xy[1].toFixed(1)}" r="5"><title>${esc(place(x.p))}: ${x.p.visitors} visitor${x.p.visitors === 1 ? '' : 's'}</title></circle>`).join('')}</g>
    <g class="names">${P.map((x) => `<text data-r="${(4 + 9 * Math.sqrt(x.p.visitors / max)).toFixed(1)}" x="${x.xy[0].toFixed(1)}" y="${x.xy[1].toFixed(1)}">${esc(x.p.city || x.p.region || '')}</text>`).join('')}</g></svg>
    <div class="an-zoom"><button type="button" data-zoom="in" aria-label="Zoom in">${PLUS}</button><button type="button" data-zoom="out" aria-label="Zoom out" disabled>${MINUS}</button><button type="button" data-zoom="reset" aria-label="Whole map" hidden>${RESET}</button></div>
    ${outside ? `<button type="button" class="an-mnote" data-map="world">+ ${outside} from outside the US</button>` : ''}`;
  wirePan(box.querySelector('svg'));
  sizeDots();
}
const zk = () => (full ? full.w / view.w : 1);
// dots, rings and names are sized in screen pixels, so they read the same on a phone and a big screen, zoomed or not
function sizeDots() {
  const svg = root?.querySelector('#anMap svg'); if (!svg || !view) return;
  const k = view.w / Math.max(1, svg.clientWidth);
  const z = zk(), names = z >= 2.5, small = Math.min(1, Math.max(0.5, svg.clientWidth / 640));   // smaller dots on a small map
  svg.querySelectorAll('circle').forEach((c) => { c.setAttribute('r', (c.dataset.r * k * small * (z > 1 ? 0.8 : 1)).toFixed(2)); c.style.strokeWidth = (1.6 * k).toFixed(3); });
  svg.classList.toggle('named', names);
  svg.style.touchAction = z > 1.01 ? 'none' : 'pan-y';   // zoomed in: one finger moves the map, not the page
  if (names) svg.querySelectorAll('text').forEach((t) => { t.setAttribute('dx', ((Number(t.dataset.r) * small * 0.8 + 4) * k).toFixed(2)); t.style.fontSize = (11.5 * k).toFixed(3) + 'px'; t.style.strokeWidth = (3 * k).toFixed(3) + 'px'; });
  const zb = root.querySelector('.an-zoom');
  if (zb) { zb.querySelector('[data-zoom=out]').disabled = z <= 1.01; zb.querySelector('[data-zoom=reset]').hidden = z <= 1.01; zb.querySelector('[data-zoom=in]').disabled = z >= maxZ() - 0.01; }
}
const maxZ = () => (mapKind === 'us' ? 14 : 30);
// keep the view on the map
function clampV(v) {
  const w = Math.min(full.w, Math.max(full.w / maxZ(), v.w)), h = w * (full.h / full.w);
  return { w, h, x: Math.min(full.x + full.w - w, Math.max(full.x, v.x)), y: Math.min(full.y + full.h - h, Math.max(full.y, v.y)) };
}
function setView(v) {
  view = v;
  root.querySelector('#anMap svg')?.setAttribute('viewBox', `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`);
  sizeDots();
}
function zoomTo(cx, cy, z) {
  const w = full.w / z, to = clampV({ x: cx - w / 2, y: cy - (w * full.h / full.w) / 2, w });
  const from = { ...view }, t0 = performance.now(), T = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 380;
  cancelAnimationFrame(anim);
  const step = (t) => {
    const p = T ? Math.min(1, (t - t0) / T) : 1, e = 1 - Math.pow(1 - p, 3);
    // zoom in log space so it feels even
    const w2 = Math.exp(Math.log(from.w) + (Math.log(to.w) - Math.log(from.w)) * e), h2 = w2 * full.h / full.w;
    const cx2 = from.x + from.w / 2 + (to.x + to.w / 2 - from.x - from.w / 2) * e, cy2 = from.y + from.h / 2 + (to.y + to.h / 2 - from.y - from.h / 2) * e;
    setView({ x: cx2 - w2 / 2, y: cy2 - h2 / 2, w: w2, h: h2 });
    if (p < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
function zoomBy(f) { zoomTo(view.x + view.w / 2, view.y + view.h / 2, Math.min(maxZ(), Math.max(1, zk() * f))); }
// drag to move around while zoomed in (one finger / mouse); the page still scrolls when the map is not zoomed
function wirePan(svg) {
  let drag = null;
  svg.addEventListener('pointerdown', (e) => {
    if (zk() <= 1.01 || e.button > 0) return;
    drag = { x: e.clientX, y: e.clientY, v: { ...view }, moved: false, id: e.pointerId };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) { drag.moved = true; svg.setPointerCapture?.(e.pointerId); svg.classList.add('drag'); }
    const k = view.w / svg.clientWidth;
    cancelAnimationFrame(anim);
    setView(clampV({ x: drag.v.x - dx * k, y: drag.v.y - dy * k, w: drag.v.w }));
  });
  const end = () => { if (drag?.moved) { svg._dragged = Date.now(); svg.classList.remove('drag'); } drag = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.classList.toggle('pan', true);
}

// ---------------------------------------------------------------- doing things ---
function slide(seg, anim = true) {
  if (!seg) return;
  const on = seg.querySelector('button.on'), th = seg.querySelector('.thumb'); if (!on || !th) return;
  if (!anim) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (!anim) { th.offsetWidth; th.style.transition = ''; }
}
function slideAll(anim = false) { root.querySelectorAll('.an-seg').forEach((s) => slide(s, anim)); }
function pick(seg, btn) {
  seg.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b === btn); b.setAttribute('aria-checked', b === btn); });
  slide(seg);
}
function readout(el) {
  root.querySelectorAll('#anRead,#anHr').forEach((r) => { if (!el || r !== el) r.textContent = r.dataset.def; });
}

function onClick(e) {
  let b = e.target.closest('button');
  const dot = e.target.closest('circle[data-pl]');
  if (dot) {
    const p = data.places[dot.dataset.pl], r = root.querySelector('#anPlace');
    root.querySelectorAll('#anMap circle.on').forEach((c) => c.classList.remove('on')); dot.classList.add('on');
    r.textContent = `${place(p)}: ${p.visitors} visitor${p.visitors === 1 ? '' : 's'}${p.guests ? ` (${p.guests} guest${p.guests === 1 ? '' : 's'})` : ''}, ${num(p.views)} page view${p.views === 1 ? '' : 's'}`;
    if (Date.now() - (dot.ownerSVGElement._dragged || 0) > 300 && zk() < 4) zoomTo(Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy')), Math.min(maxZ(), Math.max(4, zk() * 2.5)));
    return;
  }
  const bar = e.target.closest('[data-bar],[data-hr]');
  if (bar && !b) { showBar(bar); return; }
  if (!b) return;
  if (b.dataset.days != null) {
    if (Number(b.dataset.days) === days) return;
    days = Number(b.dataset.days); try { localStorage.setItem('an-days', days); } catch {}
    pick(b.parentElement, b); pagesAll = false; load(); return;
  }
  if (b.dataset.zoom) { if (b.dataset.zoom === 'reset') zoomTo(full.x + full.w / 2, full.y + full.h / 2, 1); else zoomBy(b.dataset.zoom === 'in' ? 2 : 0.5); return; }
  if (b.dataset.map && b.classList.contains('an-mnote')) { const w = root.querySelector('#anMapSw [data-map=world]'); if (w) b = w; }
  if (b.dataset.map) { if (b.dataset.map === mapKind) return; mapKind = b.dataset.map; root._mapPicked = true; pick(b.parentElement, b); drawMap(); return; }
  if (b.dataset.slide !== undefined) { const l = root.querySelector('.an-xs .an-list'); l.scrollTo({ left: l.scrollLeft > 1 ? 0 : l.scrollWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (b.dataset.by) { if (b.dataset.by === placeBy) return; placeBy = b.dataset.by; pick(b.parentElement, b); root.querySelector('#anPlaces').innerHTML = placesList(data); return; }
  if (b.dataset.more === 'pages') {
    pagesAll = !pagesAll;
    const card = root.querySelector('.an-pages'); const t = document.createElement('div'); t.innerHTML = pagesCard(data);
    card.replaceWith(t.firstElementChild); return;
  }
  if (b.id === 'anInfo') { const o = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', o); root.querySelector('#anInfoBox').hidden = !o; }
}
function showBar(el) {
  if (el.dataset.bar != null) {
    const B = root._B[el.dataset.bar], r = root.querySelector('#anRead');
    root.querySelectorAll('[data-bar].on').forEach((x) => x.classList.remove('on')); el.classList.add('on');
    r.textContent = `${dayName(B)}: ${B.visitors} visitor${B.visitors === 1 ? '' : 's'}${B.guests ? ` (${B.guests} guest${B.guests === 1 ? '' : 's'})` : ''}, ${num(B.views)} page view${B.views === 1 ? '' : 's'}`;
  } else {
    const h = Number(el.dataset.hr), r = root.querySelector('#anHr');
    root.querySelectorAll('[data-hr].on').forEach((x) => x.classList.remove('on')); el.classList.add('on');
    r.textContent = `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}: ${num(el.dataset.v)} page view${el.dataset.v === '1' ? '' : 's'}`;
  }
}
function onHover(e) {
  if (e.pointerType !== 'mouse') return;
  const bar = e.target.closest('[data-bar],[data-hr]');
  if (bar) showBar(bar);
  else { root.querySelectorAll('[data-bar].on,[data-hr].on').forEach((x) => x.classList.remove('on')); readout(null); }
}
