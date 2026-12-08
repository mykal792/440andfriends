// Season Medals, shared by the Medals page (build time) and the profile's MEDALS drawer (browser).
// Data: 440-data history/medals.json (pull_medal_stats.py): seasons -> position -> the medalist,
// the team that got the medal (manager), how (draft / commish / none), his stats.
// Everything here returns plain HTML strings, so it runs in Astro and in the browser alike.
import { MEDALS } from '../data/league.js';

export const POS = MEDALS.positions;
export const POS_NAME = { QB: 'Quarterback', RB: 'Running Back', WR: 'Wide Receiver', TE: 'Tight End', K: 'Kicker', DEF: 'Defense' };
export const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
export const POS_INK = { QB: '#fff', RB: '#fff', WR: '#333', TE: '#333', K: '#fff', DEF: '#fff' };   // never white on green / orange
const GOLD = '#f6c835';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// every medal, newest season first, positions in order: {year, pos, player, who, how, ...stats}
export function medalList(data) {
  const out = [];
  const S = (data && data.seasons) || {};
  Object.keys(S).sort((a, b) => b - a).forEach((y) => POS.forEach((p) => {
    const m = S[y][p];
    if (m) out.push({ ...m, year: +y, pos: p, who: m.manager || null });
  }));
  return out;
}

// medal count per team: [{who, n, by: {QB: 2, ...}, years: [..]}], most medals first,
// ties to the one who got there first (fewer seasons needed = earliest last medal), then A-Z
export function medalTable(list) {
  const t = {};
  list.forEach((m) => {
    if (!m.who) return;
    const r = (t[m.who] = t[m.who] || { who: m.who, n: 0, by: Object.fromEntries(POS.map((p) => [p, 0])), list: [] });
    r.n++; r.by[m.pos]++; r.list.push(m);
  });
  return Object.values(t).sort((a, b) => b.n - a.n || Math.max(...b.list.map((m) => m.year)) - Math.max(...a.list.map((m) => m.year)) || a.who.localeCompare(b.who));
}

// the medal: the menu icon's ribbon in the position's color (white stripes) on a gold disc
// with the position on it. size = rendered height in px (width is half of it).
export function medalSvg(pos, { size = 48, label = true, cls = 'md-medal' } = {}) {
  const c = POS_COLOR[pos] || '#989898';
  return `<svg class="${cls}" viewBox="0 0 25.35 50.62" width="${(size * 25.35 / 50.62).toFixed(1)}" height="${size}" role="img" aria-label="${esc(POS_NAME[pos] || pos)} medal">`
    + `<path d="M15.49 26.71l7.24-7.24c.3-.3.47-.71.47-1.14V2.28c0-.66-.53-1.19-1.19-1.19H3.34c-.66 0-1.19.53-1.19 1.19v16.04c0 .43.17.84.47 1.14l7.24 7.24z" fill="${c}"/>`
    + `<path d="M7.6 1.09V21.5M17.75 1.09V21.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>`
    + `<circle cx="12.67" cy="37.94" r="11.58" fill="${GOLD}"/><circle cx="12.67" cy="37.94" r="8.9" fill="none" stroke="#fff" stroke-width="1.1" opacity=".75"/>`
    + (label ? `<text x="12.67" y="38.1" text-anchor="middle" dominant-baseline="central" font-size="7.4" letter-spacing=".3" fill="#333" style="font-family:'Rotundo 440','Rotundo',system-ui,sans-serif">${esc(pos)}</text>` : '')
    + `</svg>`;
}

// the profile's MEDALS drawer: the count per position, then every medal he won
// (medal, ribbon in the position color, year, player), newest first.
export function medalsProfile(who, data, nice) {
  const box = typeof document !== 'undefined' ? document.createElement('div') : null;
  const mine = medalList(data).filter((m) => m.who === who);
  const by = Object.fromEntries(POS.map((p) => [p, mine.filter((m) => m.pos === p).length]));
  const tiles = `<div class="mdp-tiles">
    <div class="mdp-tile mdp-all"><small>Medals</small><b>${mine.length}</b></div>
    ${POS.map((p) => `<div class="mdp-tile${by[p] ? '' : ' none'}" style="--pc:${POS_COLOR[p]}">${medalSvg(p, { size: 34, label: false, cls: 'mdp-mini' })}<small>${p}</small><b>${by[p]}</b></div>`).join('')}
  </div>`;
  const grid = mine.length
    ? `<ol class="mdp-grid">${mine.map((m) => {
        const w = m.player.trim().split(/\s+/);
        const note = m.how === 'commish' ? `<i class="mdp-note">Commish's call</i>` : '';
        return `<li class="mdp-m" style="--pc:${POS_COLOR[m.pos]}">${medalSvg(m.pos, { size: 86 })}<span class="mdp-yr">${m.year}</span><span class="mdp-pl"><small>${esc(w.length > 1 ? w[0] : '')}</small><b>${esc(w.length > 1 ? w.slice(1).join(' ') : w[0])}</b></span><span class="mdp-pos">${esc(m.pos)}1</span>${note}</li>`;
      }).join('')}</ol>`
    : `<div class="mdp-none">${medalSvg('QB', { size: 70, label: false, cls: 'mdp-empty' })}<p>${esc(nice || 'He')} hasn't won a medal yet.</p></div>`;
  const html = `<div class="mdp">${tiles}<h3 class="mdp-h">Season medals<small>The top scorer at each position, season long</small></h3>${grid}</div>`;
  if (!box) return html;
  box.innerHTML = html;
  return box.firstElementChild;
}
