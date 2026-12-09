// Season Medals, shared by the Medals page (build time) and the profile's MEDALS drawer (browser).
// Data: 440-data history/medals.json (pull_medal_stats.py): seasons -> position -> the medalist,
// the team that got the medal (manager), how (draft / commish / none), his stats.
// Art: the owner's season panels, 440-data medals/rows/<year>.svg; medals/rows/cards.json says where
// each card sits in its panel, so a card is cropped straight out of the panel (no copies of the art).
// Everything here returns plain HTML strings, so it runs in Astro and in the browser alike.
import { MEDALS } from '../data/league.js';

export const POS = MEDALS.positions;
export const POS_NAME = { QB: 'Quarterback', RB: 'Running Back', WR: 'Wide Receiver', TE: 'Tight End', K: 'Kicker', DEF: 'Defense' };
export const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
export const POS_INK = { QB: '#fff', RB: '#fff', WR: '#fff', TE: '#fff', K: '#fff', DEF: '#fff' };   // owner: position pills always white text
const GOLD = '#f6c835';
const ORDER = ['QB', 'RB', 'WR', 'TE'];   // card order inside the owner's panels

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap = (s) => String(s || '').charAt(0) + String(s || '').slice(1).toLowerCase();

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

// medal count per team: [{who, n, by: {QB: 2, ...}, list, rank}], most medals first (ties share a
// place, the next place skips: 4, 4, 4, 7), then who got there first, then A-Z. only = keys to keep.
export function medalTable(list, only) {
  const t = {};
  list.forEach((m) => {
    if (!m.who || (only && !only.has(m.who))) return;
    const r = (t[m.who] = t[m.who] || { who: m.who, n: 0, by: Object.fromEntries(POS.map((p) => [p, 0])), list: [] });
    r.n++; r.by[m.pos]++; r.list.push(m);
  });
  const rows = Object.values(t).sort((a, b) => b.n - a.n || Math.max(...b.list.map((m) => m.year)) - Math.max(...a.list.map((m) => m.year)) || a.who.localeCompare(b.who));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].n === r.n ? rows[i - 1].rank : i + 1; });
  return rows;
}

// the owner's ribboned medal (cut from his Wix medal squares): 440-data medals/medal-<POS>.svg; base = DATA_URL
export const medalImg = (pos, base, cls = 'md-medal') => `<img class="${cls}" src="${base}medals/medal-${esc(pos)}.svg" alt="${esc(POS_NAME[pos] || pos)} medal" width="52" height="97" loading="lazy">`;
// a medal square: the owner's own (440-data medals/tiles/<year>-<POS>.svg, m.tile) or, where he hasn't drawn
// one yet, medalTile() below in the same look
// ---- Super Dots: each medal is shown as one of the owner's animated dots (440-data docs/super-dots/, synced to
// src/data/live/super-dots/). Which dot = a fixed pick among that position's dots from the year + player, so a medal
// always wears the same one. Every copy gets its own ids and its own clock (they never move in step); liveDots()
// in src/lib/super-dots.js makes them hop at random and on a tap. No dot for a position = the medal square.
const SD_SVG = import.meta.glob('../data/live/super-dots/*.svg', { query: '?raw', import: 'default', eager: true });
const SD_LIST = Object.values(import.meta.glob('../data/live/super-dots/dots.json', { import: 'default', eager: true }))[0] || [];
const sdSvg = (n) => SD_SVG[`../data/live/super-dots/${n}.svg`];
const hash = (t) => [...String(t)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
let sdN = 0;
export function superDot(m) {
  const opts = SD_LIST.filter((d) => d.pos === m.pos && sdSvg(d.name));
  if (!opts.length) return '';
  const h = hash(`${m.year}${m.pos}${m.player}`), d = opts[h % opts.length], id = `sd-${d.name}`, k = `${id}-${sdN++}`;
  const shift = (h % 900) / 100;   // 0-9 s into its own loops
  return sdSvg(d.name).split(id).join(k)
    .replace(/(animation:[^;}]*? )-([\d.]+)s/g, (x, a, v) => `${a}-${(+v + shift).toFixed(2)}s`)
    .replace(/begin="-([\d.]+)s"/g, (x, v) => `begin="-${(+v + shift).toFixed(2)}s"`)
    .replace('<svg ', '<svg class="sdot" ');
}
export const tileArt = (m, base) => (m.tile ? `<img class="mdt" src="${base}medals/${esc(m.tile)}" alt="" loading="lazy">` : medalTile(m));

// a medal tile, after the owner's Wix pop-up: a square in the position's color, the player's name
// arched over a ribboned medal in a laurel, the year under it
let tileN = 0;
export function medalTile(m) {
  const c = POS_COLOR[m.pos] || '#989898', id = `mdt${++tileN}-${m.year}${m.pos}`;
  const full = m.player.trim().toUpperCase(), w = full.split(/\s+/);
  const name = full.length > 14 && w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : full;   // "C. MCCAFFREY"
  const fs = Math.min(8.6, 112 / Math.max(10, name.length));
  const leaf = (a, side) => {   // one laurel leaf on a circle around the medal
    const r = (a * Math.PI) / 180, x = 50 + side * 21 * Math.sin(r), y = 63 - 21 * Math.cos(r);
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.4" ry="4.6" transform="rotate(${(side * a + (side > 0 ? 35 : -35)).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  };
  const leaves = [70, 92, 114, 136, 158].map((a) => leaf(a, -1) + leaf(a, 1)).join('');
  return `<svg class="mdt" viewBox="0 0 100 100" aria-hidden="true">`
    + `<path id="${id}" d="M17 37 A34 27 0 0 1 83 37" fill="none"/>`
    + `<text font-size="${fs.toFixed(1)}" letter-spacing=".4" fill="#333" style="font-family:'Rotundo 440','Rotundo',system-ui,sans-serif"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(name)}</textPath></text>`
    + `<g fill="#8aebc1">${leaves}</g>`
    + `<g transform="translate(40.5 30) scale(.8)"><path d="M15.49 26.71l7.24-7.24c.3-.3.47-.71.47-1.14V2.28c0-.66-.53-1.19-1.19-1.19H3.34c-.66 0-1.19.53-1.19 1.19v16.04c0 .43.17.84.47 1.14l7.24 7.24z" fill="${c}"/><path d="M7.6 1.09V21.5M17.75 1.09V21.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".85"/><circle cx="12.67" cy="37.94" r="11.58" fill="${GOLD}"/><circle cx="12.67" cy="37.94" r="8.9" fill="none" stroke="#fff" stroke-width="1.1" opacity=".75"/><text x="12.67" y="38.1" text-anchor="middle" dominant-baseline="central" font-size="7.4" fill="#333" style="font-family:'Rotundo 440','Rotundo',system-ui,sans-serif">${esc(m.pos)}</text></g>`
    + `<text x="50" y="94" text-anchor="middle" font-size="8.5" letter-spacing=".5" fill="#6f6f6c" style="font-family:'Rotundo 440','Rotundo',system-ui,sans-serif">${m.year}</text>`
    + `</svg>`;
}

// ---- the owner's card, cropped out of his season panel ----
// geo = medals/rows/cards.json, art = base URL of medals/rows/. Returns '' when that season has no panel.
export function cardArt(m, geo, art, cls = 'md-art') {
  const g = geo && geo[String(m.year)];
  const i = ORDER.indexOf(m.pos);
  if (!g || i < 0 || !g[i]) return '';
  const [PW, PH] = geo.view, IN = 1.2;   // a hair inside the card, so no panel gray shows at its edge
  const [x, y, w, h] = [g[i][0] + IN, g[i][1] + IN, g[i][2] - 2 * IN, g[i][3] - 2 * IN];
  const st = `background-image:url(${art}${m.year}.svg);background-size:${(PW / w * 100).toFixed(3)}% ${(PH / h * 100).toFixed(3)}%;background-position:${(x / (PW - w) * 100).toFixed(3)}% ${(y / (PH - h) * 100).toFixed(3)}%;aspect-ratio:${w.toFixed(2)}/${h.toFixed(2)}`;
  return `<span class="${cls}" style="${st}" role="img" aria-label="${esc(m.player)}, ${m.year} ${esc(POS_NAME[m.pos])}"></span>`;
}
export function ribbonArt(year, geo, art, cls = 'md-rib') {
  if (!geo || !geo[String(year)]) return '';
  const [PW, PH] = geo.view, [x, y, w, h] = geo.ribbon;
  return `<span class="${cls}" style="background-image:url(${art}${year}.svg);background-size:${(PW / w * 100).toFixed(3)}% ${(PH / h * 100).toFixed(3)}%;background-position:${(x / (PW - w) * 100).toFixed(3)}% ${(y / (PH - h) * 100).toFixed(3)}%;aspect-ratio:${w}/${h}" role="img" aria-label="${year}"></span>`;
}
// no panel for that season: a plain card in the same shape (banner, medal, name, manager)
export function plainCard(m, nameOf, base = '') {
  const w = m.player.trim().split(/\s+/);
  return `<span class="md-art md-plain" style="--pc:${POS_COLOR[m.pos]};--pi:${POS_INK[m.pos]}">`
    + `<span class="md-pban">${esc(POS_NAME[m.pos])}</span>`
    + `<span class="md-pmed">${base ? medalImg(m.pos, base) : ''}</span>`
    + `<span class="md-pnm"><small>${esc(w.length > 1 ? w[0] : '')}</small><b>${esc(w.length > 1 ? w.slice(1).join(' ') : w[0])}</b></span>`
    + `<span class="md-pmg"><small>Manager</small><b>${esc(nameOf(m.who))}</b></span></span>`;
}

// ---- the season, for a card's back and the medals view ----
export const num = (v, d = 0) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
export function seasonStats(m) {
  const rec = [['Receptions', num(m.rec)], ['Rec yards', num(m.rec_yds)], ['Rec TD', num(m.rec_td)]];
  if (m.pos === 'QB') return [['Pass yards', num(m.pass_yds)], ['Pass TD', num(m.pass_td)], ['Interceptions', num(m.int)], ['Rush yards', num(m.rush_yds)]];
  if (m.pos === 'RB') return [['Rush yards', num(m.rush_yds)], ['Rush TD', num(m.rush_td)], ['Rec yards', num(m.rec_yds)], ['Rec TD', num(m.rec_td)]];
  return [['Targets', num(m.tgt)], ...rec];
}
export const fantasyLine = (m) => [['Points', num(m.pts, 1)], ['Games', num(m.g)], ['Per game', m.pts != null && m.g ? num(m.pts / m.g, 1) : '—'], ['Finished', m.finish ? `${m.pos}${m.finish}` : '—']];
export const howLine = (m, nameOf) => m.how === 'draft' ? `Drafted round ${m.round}, pick ${m.pick}`
  : m.how === 'commish' ? `Commish's call${m.drafted_by ? ` (drafted by ${cap(nameOf(m.drafted_by))})` : ', not drafted'}`
  : 'Not drafted';

// ---- the medals view: the profile's MEDALS drawer, and a team's row on the Medals page ----
// First the owner's medal squares, nothing picked. Tap one = his player profile for that season opens under
// them (like a Yahoo player page): the drawing from the NFL player library (440-data nfl-players/, m.face,
// sized by its gray box), name, position pill, team, bio, manager, how the team got him, the fantasy numbers and
// the season's stats. Tap it again (or X) to close. Wire it up with wireMedals().
const BIO = (m) => [m.ht && m.wt ? `${m.ht}, ${m.wt} lb` : m.ht || '', m.age ? `Age ${m.age}` : '', m.college || ''].filter(Boolean);
const dotTile = (m, base) => {
  const sv = superDot(m);
  if (!sv) return tileArt(m, base);
  return `<span class="mdv-dt" style="--pc:${POS_COLOR[m.pos]}"><i class="mdv-dp">${m.pos}</i>${sv}<span class="mdv-dy">${m.year}</span><span class="mdv-dn">${esc(m.player)}</span></span>`;
};
export function medalsView(who, data, { base = '', nameOf = (k) => String(k || '').toUpperCase(), nice = '' } = {}) {
  const mine = medalList(data).filter((m) => m.who === who);
  if (!mine.length) return `<div class="mdv mdv-none">${base ? medalImg('QB', base, 'mdv-empty') : ''}<p>${esc(nice || 'He')} hasn't won a ${MEDALS.one || 'medal'} yet.</p></div>`;
  const by = Object.fromEntries(POS.map((p) => [p, mine.filter((m) => m.pos === p).length]));
  const sum = `<div class="mdv-sum"><span class="mdv-tot"><b>${mine.length}</b><span>${mine.length === 1 ? (MEDALS.one || 'medal') : (MEDALS.name || 'medals')}</span></span>${POS.map((p) => `<span class="mdv-pc${by[p] ? '' : ' none'}" style="--pc:${POS_COLOR[p]}"><i>${p}</i><b>${by[p]}</b></span>`).join('')}</div>`;
  // even rows: up to 6 across on a wide screen (10 = 5 + 5, 8 = 4 + 4), 3 on a phone (a short last row is centered)
  const rows = Math.ceil(mine.length / 6), cols = Math.ceil(mine.length / rows);
  const tiles = `<ol class="mdv-tiles" style="--cols:${cols}">${mine.map((m, i) => `<li><button type="button" class="mdv-t" data-i="${i}" aria-expanded="false" aria-label="${m.year} ${esc(POS_NAME[m.pos])}: ${esc(m.player)}">${dotTile(m, base)}</button></li>`).join('')}</ol>`;
  const detail = mine.map((m, i) => {
    const face = m.face ? `<span class="mdv-face"><img src="${base}nfl-players/${esc(m.face)}" alt="" loading="lazy"></span>` : `<span class="mdv-face mdv-face-none">${tileArt(m, base)}</span>`;
    const box = ([l, v]) => `<span><small>${esc(l)}</small><b>${esc(v)}</b></span>`;
    return `<section class="mdv-d" data-i="${i}" hidden aria-label="${esc(m.player)}, ${m.year}">
      <div class="mdv-top">
        ${face}
        <div class="mdv-id">
          <h4 class="mdv-nm">${esc(m.player)}</h4>
          <p class="mdv-meta"><i class="mdv-pos" style="--pc:${POS_COLOR[m.pos]}">${m.pos}</i>${m.team ? `<b>${esc(m.team)}</b>` : ''}<span>${m.year} season</span></p>
          ${BIO(m).length ? `<p class="mdv-bio">${BIO(m).map((b) => `<span>${esc(b)}</span>`).join('')}</p>` : ''}
          <p class="mdv-mgr"><span>Manager</span><b>${esc(nameOf(m.who))}</b><em>${esc(howLine(m, nameOf))}</em></p>
        </div>
        ${(() => { const sv = superDot(m); return sv ? `<span class="mdv-cd" style="--pc:${POS_COLOR[m.pos]}">${sv}</span>` : ''; })()}
        <button type="button" class="mdv-x" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </div>
      <div class="mdv-stats">
        <div class="mdv-g"><p class="mdv-sh">Fantasy</p><div class="mdv-boxes">${fantasyLine(m).map(box).join('')}</div></div>
        <div class="mdv-g"><p class="mdv-sh">${m.year} season</p><div class="mdv-boxes">${seasonStats(m).map(box).join('')}</div></div>
      </div>
    </section>`;
  }).join('');
  return `<div class="mdv">${sum}${tiles}<div class="mdv-p">${detail}</div></div>`;
}
// tap a square: open that season's profile under the squares (tap again or X closes it)
export function wireMedals(root) {
  if (!root || root.dataset.mdv) return;
  root.dataset.mdv = '1';
  root.addEventListener('click', (e) => {
    const t = e.target.closest('.mdv-t, .mdv-x');
    if (!t || !root.contains(t)) return;
    const v = t.closest('.mdv');
    const i = t.classList.contains('mdv-x') || t.getAttribute('aria-expanded') === 'true' ? null : t.dataset.i;
    v.querySelectorAll('.mdv-t').forEach((x) => { const on = x.dataset.i === i; x.classList.toggle('on', on); x.setAttribute('aria-expanded', String(on)); });
    v.classList.toggle('open', i != null);
    v.querySelectorAll('.mdv-t').forEach((x) => {
      const still = i != null && x.dataset.i !== i;
      x.toggleAttribute('data-still', still);
      x.querySelectorAll('svg.sdot').forEach((sv) => { if (still) { sv.pauseAnimations?.(); sv.setCurrentTime?.(0); } else sv.unpauseAnimations?.(); });
    });
    v.querySelectorAll('.mdv-d').forEach((d) => { d.hidden = d.dataset.i !== i; });
    if (i == null) { if (t.classList.contains('mdv-x')) v.querySelector('.mdv-t')?.focus({ preventScroll: true }); return; }
    const d = v.querySelector(`.mdv-d[data-i="${i}"]`), r = d.getBoundingClientRect();
    if (r.bottom > innerHeight - 20 || r.top < 60) d.scrollIntoView({ behavior: 'smooth', block: r.height > innerHeight * 0.8 ? 'start' : 'nearest' });
  });
}
