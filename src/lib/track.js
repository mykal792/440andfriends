// The site's own analytics (no Google): every page logs one row in Supabase `site_visits` (migration 039) with
// the page, member or guest, phone / tablet / desktop, where the visit came from (site name only), the visitor's
// rough area (city / region / country from the Edge Function `where`; NO IP is ever stored) and how long the page
// was on screen. The commish reads it all in Settings > Analytics (src/lib/analytics.js).
// A guest is a random id kept in this browser (localStorage s4-vid). A visit = pages with less than 30 minutes
// between them. Podcast plays log a row too (`track('podcast', episodeId)`), so the page can tell league
// listeners from everyone else. Skipped for bots, automated browsers and a site running on this computer.
import { sb } from './supabase.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

const IDLE = 30 * 60e3, GEO_FOR = 6 * 3600e3;
const off = (() => {
  try {
    if (window.S4_FWD) return true;   // the not-found page sending an old address on (src/pages/404.astro)
    if (navigator.webdriver || /bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(navigator.userAgent)) return true;
    if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname)) return true;
    return localStorage.getItem('s4-notrack') === '1';
  } catch { return true; }
})();
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

function vid() { let v = ls.get('s4-vid'); if (!v) { v = uid(); ls.set('s4-vid', v); } return v; }
function sid() {
  const s = ls.get('s4-ses'), now = Date.now();
  const n = s && now - s.last < IDLE ? { id: s.id, last: now, src: s.src } : { id: uid(), last: now, src: null, fresh: true };
  ls.set('s4-ses', { id: n.id, last: n.last, src: n.src }); return n;
}
function device() {
  const coarse = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;
  if (!coarse) return 'desktop';
  return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';
}
function source() {
  const q = new URLSearchParams(location.search).get('utm_source');
  if (q) return q.slice(0, 80);
  try { const h = new URL(document.referrer).hostname.replace(/^www\./, ''); return h && h !== location.hostname.replace(/^www\./, '') ? h : null; } catch { return null; }
}
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const path = () => { let p = location.pathname; if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length); return p || '/'; };
const title = () => { const t = document.title.replace(/\s*\|\s*440 & Friends\s*$/, '').trim(); return !t || t === '440 & Friends' ? 'Home' : t; };

// the rough area, asked once every few hours per browser (an empty answer is kept too, so a missing function isn't asked again and again)
let geoP = null;
function geo() {
  if (geoP) return geoP;
  const c = ls.get('s4-geo');
  if (c && Date.now() - c.at < (c.city || c.country ? GEO_FOR : 3600e3)) return (geoP = Promise.resolve(c));
  geoP = fetch(`${SUPABASE_URL}/functions/v1/where`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, signal: AbortSignal.timeout?.(4000) })
    .then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    // owner: rather no place than a guess. No town = a country-only answer (servers, VPNs), so no place at all for that visit
    .then((g) => { const ok = !!(g.city && g.region && g.country && g.lat != null && g.lon != null);
      const v = ok ? { at: Date.now(), city: g.city, region: g.region, country: g.country, lat: g.lat, lon: g.lon } : { at: Date.now(), city: null, region: null, country: null, lat: null, lon: null };
      ls.set('s4-geo', v); return v; });
  return geoP;
}

async function log(kind, ref) {
  if (off) return null;
  const s = sid();
  let src = s.src;
  if (s.fresh) { src = source(); ls.set('s4-ses', { id: s.id, last: s.last, src }); }
  const g = await geo();
  const { data, error } = await sb.rpc('log_visit', {
    p_kind: kind, p_path: path().slice(0, 200), p_title: title().slice(0, 120), p_ref: ref || null, p_vid: vid(), p_sid: s.id,
    p_device: device(), p_source: kind === 'page' && s.fresh ? src : null,
    p_city: g.city, p_region: g.region, p_country: g.country, p_lat: g.lat, p_lon: g.lon,
  });
  return error ? null : { id: data, sid: s.id };
}

// a podcast play (src/lib/podcast.js): member or guest + rough area
export function track(kind, ref) { return log(kind, ref).catch(() => null); }

// ---- this page: one row, then the time it's on screen ----
if (!off) {
  let row = null, shown = 0, from = document.visibilityState === 'visible' ? performance.now() : 0, sent = -1;
  // the page under the keep-playing frame (song-player.js) is out of sight while the frame shows
  const seen = () => document.visibilityState === 'visible' && !document.documentElement.classList.contains('s4-shell');
  const secs = () => Math.round((shown + (from ? performance.now() - from : 0)) / 1000);
  const send = () => {
    if (!row?.id) return;
    const n = Math.min(secs(), 7200);
    if (n === sent) return; sent = n;
    fetch(`${SUPABASE_URL}/rest/v1/rpc/visit_time`, {
      method: 'POST', keepalive: true,
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: row.id, p_sid: row.sid, p_secs: n }),
    }).catch(() => {});
  };
  const tick = () => {
    const on = seen();
    if (on && !from) from = performance.now();
    else if (!on && from) { shown += performance.now() - from; from = 0; send(); }
  };
  const still = () => { const s = ls.get('s4-ses'); if (s) { s.last = Date.now(); ls.set('s4-ses', s); } };   // still on: the visit goes on
  document.addEventListener('visibilitychange', tick);
  addEventListener('pagehide', () => { tick(); send(); });
  setInterval(() => { tick(); if (seen()) { still(); send(); } }, 60e3);
  setInterval(tick, 2000);
  const go = () => log('page').then((r) => { row = r; }).catch(() => {});
  if (document.readyState === 'complete') setTimeout(go, 300); else addEventListener('load', () => setTimeout(go, 300), { once: true });
}
