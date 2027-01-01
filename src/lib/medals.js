// Season Medals, shared by the Medals page (build time) and the profile's MEDALS drawer (browser).
// Data: 440-data history/medals.json (pull_medal_stats.py): seasons -> position -> the medalist,
// the team that got the medal (manager), how (draft / commish / none), his stats.
// Art: the owner's season panels, 440-data medals/rows/<year>.svg; medals/rows/cards.json says where
// each card sits in its panel, so a card is cropped straight out of the panel (no copies of the art).
// Everything here returns plain HTML strings, so it runs in Astro and in the browser alike.
import { MEDALS } from '../data/league.js';
import { bdCard, flipCard } from './bd-card.js';
import { I_MARK } from './info-mark.js';
import BD_TITLE from '../components/icons/big-dots-title.svg?raw';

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
// ---- Big Dots: the owner's animated dots (440-data docs/super-dots/, synced to src/data/live/super-dots/).
// ONE dot per position (owner, Dec 2026): dots.json says which drawing is QB / RB / WR / TE, painted in the
// position's color (--dc). Every copy gets its own ids and its own clock; liveDots() in src/lib/super-dots.js
// makes them hop at random and on a tap. A position with no drawing gets none (the spot stays empty).
const SD_SVG = import.meta.glob('../data/live/super-dots/*.svg', { query: '?raw', import: 'default', eager: true });
const SD_LIST = Object.values(import.meta.glob('../data/live/super-dots/dots.json', { import: 'default', eager: true }))[0] || [];
const sdSvg = (n) => SD_SVG[`../data/live/super-dots/${n}.svg`];
const hash = (t) => [...String(t)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
let sdN = 0;
export function superDot(m, cls = 'sdot') {
  const d = SD_LIST.find((o) => o.pos === m.pos && sdSvg(o.name));
  if (!d) return '';
  const h = hash(`${m.year}${m.pos}${m.player}`), id = `sd-${d.name}`, k = `${id}-${sdN++}`;
  const shift = (h % 900) / 100;   // 0-9 s into its own loops, so two copies never move in step
  return sdSvg(d.name).split(id).join(k)
    .replace(/(animation:[^;}]*? )-([\d.]+)s/g, (x, a, v) => `${a}-${(+v + shift).toFixed(2)}s`)
    .replace('<svg ', `<svg class="${cls}" style="--dc:${POS_COLOR[m.pos] || '#989898'}" `);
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
// the full-page view's season numbers: [label, value, under it] (under = per game, or a rate)
export function seasonFull(m) {
  const g = +m.g || 0, pg = (v, d = 1) => (g && v != null && Number.isFinite(+v) ? `${num(+v / g, +v / g >= 100 ? 0 : d)} a game` : '');
  const rate = (a, b, d = 1) => (b ? num(a / b, d) : '—');
  const pct = (a, b) => (b ? `${num((100 * a) / b, 1)}%` : '—');
  const rush = [['Rush yards', num(m.rush_yds), pg(m.rush_yds)], ['Rush TD', num(m.rush_td), pg(m.rush_td, 2)]];
  if (m.pos === 'QB') return [['Pass yards', num(m.pass_yds), pg(m.pass_yds)], ['Pass TD', num(m.pass_td), pg(m.pass_td)],
    ['Interceptions', num(m.int), pg(m.int)], ['Completions', pct(m.pass_cmp, m.pass_att), m.pass_att ? `${num(m.pass_cmp)} of ${num(m.pass_att)}` : ''],
    ...rush, ['Carries', num(m.rush_att), pg(m.rush_att)], ['Fumbles lost', num(m.fum_lost), '']];
  if (m.pos === 'RB') return [...rush, ['Carries', num(m.rush_att), pg(m.rush_att)], ['Yards a carry', rate(m.rush_yds, m.rush_att), ''],
    ['Receptions', num(m.rec), pg(m.rec)], ['Rec yards', num(m.rec_yds), pg(m.rec_yds)], ['Rec TD', num(m.rec_td), pg(m.rec_td, 2)], ['Targets', num(m.tgt), pg(m.tgt)]];
  return [['Rec yards', num(m.rec_yds), pg(m.rec_yds)], ['Rec TD', num(m.rec_td), pg(m.rec_td, 2)], ['Receptions', num(m.rec), pg(m.rec)],
    ['Targets', num(m.tgt), pg(m.tgt)], ['Catch rate', pct(m.rec, m.tgt), ''], ['Yards a catch', rate(m.rec_yds, m.rec), ''],
    ['Rush yards', num(m.rush_yds), pg(m.rush_yds)], ['Fumbles lost', num(m.fum_lost), '']];
}
export const fantasyLine = (m) => [['Points', num(m.pts, 1)], ['Games', num(m.g)], ['Per game', m.pts != null && m.g ? num(m.pts / m.g, 1) : '—'], ['Finished', m.finish ? `${m.pos}${m.finish}` : '—']];
export const howLine = (m, nameOf) => m.how === 'draft' ? `Drafted round ${m.round}, pick ${m.pick}`
  : m.how === 'commish' ? `Commish's call${m.drafted_by ? ` (drafted by ${cap(nameOf(m.drafted_by))})` : ', not drafted'}`
  : 'Not drafted';

// ---- game by game, under his stats (owner, Dec 2026: the page had empty room below them) ----
// 440-data history/medal-games.json (pull_medal_stats.py games_log): [week, opponent, home, his team's score, theirs,
// league points, [stats]], [week, 'bye'] or [week, 'out', opponent, home, score, theirs]; the stats in this order:
const REC = [['Rec', 1], ['Yards', 2], ['TD', 3]];
const LOG_COLS = {   // [group, [[label, which stat(s)], ...]]
  QB: [['Passing', [['Cmp/Att', 0, 1], ['Yards', 2], ['TD', 3], ['Int', 4]]], ['Rushing', [['Yards', 5], ['TD', 6]]]],
  RB: [['Rushing', [['Carries', 0], ['Yards', 1], ['TD', 2]]], ['Receiving', [['Rec', 3], ['Yards', 4], ['TD', 5]]]],
  WR: [['Receiving', [['Targets', 0], ...REC]]], TE: [['Receiving', [['Targets', 0], ...REC]]],
};
export function gameLog(m, games) {
  const rows = games && games[m.year] && games[m.year][m.pos], G = LOG_COLS[m.pos];
  if (!rows || !rows.length || !G) return '';
  const cols = G.flatMap(([, c]) => c.map(([, i, of], n) => ({ i, of, first: !n }))), best = Math.max(...rows.map((r) => (r.length > 6 ? r[5] : 0)));
  const opp = (o, home) => `<td class="op"><i>${home ? 'vs' : '@'}</i>${esc(o)}</td>`;
  const res = (a, b) => `<td class="rs"><b class="${a > b ? 'w' : a < b ? 'l' : ''}">${a > b ? 'W' : a < b ? 'L' : 'T'}</b>${a}-${b}</td>`;
  const body = rows.map((r) => {
    if (r[1] === 'bye') return `<tr class="off"><th scope="row">${r[0]}</th><td class="no" colspan="${cols.length + 4}">Bye week</td></tr>`;
    if (r[1] === 'out') return `<tr class="off"><th scope="row">${r[0]}</th>${opp(r[2], r[3])}${res(r[4], r[5])}<td class="no" colspan="${cols.length + 2}">Did not play</td></tr>`;
    const [w, o, home, a, b, pts, st] = r;
    return `<tr${pts === best ? ' class="best"' : ''}><th scope="row">${w}</th>${opp(o, home)}${res(a, b)}`
      + cols.map(({ i, of, first }) => `<td class="${first ? 'g1' : ''}${st[i] ? '' : ' z'}">${num(st[i])}${of ? `/${num(st[of])}` : ''}</td>`).join('')
      + `<td class="pt g1"><b>${num(pts, 1)}</b></td><td class="br" aria-hidden="true"><i style="width:${Math.max(2, 100 * Math.max(0, pts) / best).toFixed(1)}%"></i></td></tr>`;
  }).join('');
  return `<div class="mdv-lh"><p class="mdv-sh">Game by game</p><p class="mdv-lk"><i></i>Best game</p></div>
    <table class="mdv-lt"><thead><tr class="gp"><td colspan="3"></td>${G.map(([g, c]) => `<th class="g1" scope="colgroup" colspan="${c.length}">${g}</th>`).join('')}<td class="g1" colspan="2"></td></tr>
    <tr><th scope="col">Week</th><th class="op" scope="col">Opp</th><th class="rs" scope="col">Result</th>${G.flatMap(([, c]) => c.map(([l], i) => `<th scope="col"${i ? '' : ' class="g1"'}>${l}</th>`)).join('')}<th class="pt g1" scope="col">Points</th><td class="br"></td></tr></thead><tbody>${body}</tbody></table>`;
}
let gamesP = null;
const loadGames = (base) => (gamesP = gamesP || fetch(base + 'history/medal-games.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (!d) gamesP = null; return d; }));
// fills the list in once his stats are open (no file = no list)
const fillLog = (d, base) => {
  const box = d && d.querySelector('.mdv-log');
  if (!box || box.innerHTML) return;
  loadGames(base).then((g) => { if (!box.innerHTML) box.innerHTML = gameLog({ year: box.dataset.y, pos: box.dataset.p }, g); });
};

// ---- the medals view: the profile's BIG DOTS drawer, and a team's row on the Super Dots page ----
// First a player card per medal, nothing picked. Tap one = his player profile for that season opens under
// them (like a Yahoo player page): the drawing from the NFL player library (440-data nfl-players/, m.face,
// sized by its gray box), name, position pill, team, bio, manager, how the team got him, the fantasy numbers and
// the season's stats. Tap it again (or X) to close. Wire it up with wireMedals().
const BIO = (m) => [m.ht && m.wt ? `${m.ht}, ${m.wt} lb` : m.ht || '', m.age ? `Age ${m.age}` : '', m.college || ''].filter(Boolean);
// a player card (owner's Dec 2026 mock-up): the position banner off the card's left edge, his Super Dot top right,
// the player drawing (NFL player library, sized by its gray box), first name, LAST NAME, the year between two rules
const playerFace = (m, base, cls, lazy = true) => (m.face ? `<span class="${cls}"><img src="${base}nfl-players/${esc(m.face)}" alt="" width="130" height="156" decoding="sync"${lazy ? ' loading="lazy"' : ''}></span>`
  : `<span class="${cls} none"><b>${esc(String(m.player).split(/\s+/).map((w) => w[0]).join('').slice(0, 2))}</b></span>`);
const playerCard = (m, base) => {
  const w = String(m.player).trim().split(/\s+/), first = w.length > 1 ? w[0] : '', last = w.length > 1 ? w.slice(1).join(' ') : w[0];
  return `<span class="mdc" style="--pc:${POS_COLOR[m.pos]}"><span class="mdc-ban">${esc(POS_NAME[m.pos] || m.pos)}</span><span class="mdc-dot">${superDot(m, 'sdot calm')}</span>`
    + `${playerFace(m, base, 'mdc-face')}<span class="mdc-fn">${esc(first)}</span><span class="mdc-ln" style="--n:${Math.max(6, last.length)}">${esc(last)}</span>`
    + `<span class="mdc-yr">${m.year}</span></span>`;
};
export function medalsView(who, data, { base = '', nameOf = (k) => String(k || '').toUpperCase(), nice = '', title = false } = {}) {
  const mine = medalList(data).filter((m) => m.who === who);
  if (!mine.length) return `<div class="mdv mdv-none"><p>${esc(nice || 'He')} hasn't won a ${MEDALS.one || 'medal'} yet.</p></div>`;
  const by = Object.fromEntries(POS.map((p) => [p, mine.filter((m) => m.pos === p).length]));
  // the header (owner, Dec 2026): each position's Big Dot, big and bouncing, with how many of them he's won
  // the drawer's title (owner, Dec 2026): the BIG DOTS lettering + an (i) saying what they are
  const one = MEDALS.one || 'Big Dot';
  const head = title ? `<div class="mdv-title"><span class="mdv-tart" role="img" aria-label="${esc(MEDALS.name || 'Big Dots')}">${BD_TITLE}</span>`
    + `<button class="md-ib mdv-ib" type="button" aria-expanded="false" aria-label="What are ${esc(MEDALS.name || 'Big Dots')}?">${I_MARK}</button></div>`
    + `<div class="md-tip mdv-tip" hidden><p>Each season the top-scoring <b>QB</b>, <b>RB</b>, <b>WR</b> and <b>TE</b> in the league (league points over the fantasy weeks, never week 18) earns a ${esc(one)}.</p>`
    + `<p>It goes to the team that drafted him. When a team picked him up and had him most of the season, the commish can give it to that team.</p></div>` : '';
  const sum = head + `<div class="mdv-sum">${POS.map((p) => `<div class="mdv-hc${by[p] ? '' : ' none'}" style="--pc:${POS_COLOR[p]}"><span class="mdv-sd">${superDot({ year: 'hd', pos: p, player: who }, by[p] ? 'sdot' : 'sdot calm')}</span><b>${by[p]}</b><i><span class="mdv-ln">${esc(POS_NAME[p] || p)}</span><span class="mdv-sn">${p}</span></i></div>`).join('')}</div>`
    + `<p class="mdv-hint"><b>${mine.length} Big Dot${mine.length === 1 ? '' : 's'}</b><span>Tap a card for his stats</span></p>`;
  // then one Big Dots card each (bd-card.js; owner, Dec 2026: not grouped by year, the year rides in the chip);
  // a tap opens his full season below; on phones the card flips to its stats instead, like the Dot Pot page's (FLIP)
  const chip = (m) => `${m.year} · ` + (m.how === 'draft' && m.round ? `Rd ${m.round} · Pick ${m.pick}` : m.how === 'commish' ? "Commish's call" : 'Not drafted');
  const tiles = `<ol class="bdr-cards mdv-grid">${mine.map((m, i) => `<li style="--pc:${POS_COLOR[m.pos]}">${bdCard(m, { art: base + 'nfl-players/', year: m.year, mgr: chip(m), attrs: `data-i="${i}"`, label: `${m.year} ${POS_NAME[m.pos]}: ${m.player}. Show his season` })}</li>`).join('')}</ol>`;
  const arrow = (d) => `<svg viewBox="0 0 10 12" aria-hidden="true"><path d="${d > 0 ? 'M2 1.6Q2 .4 3 1l5.4 4.2q.8.8 0 1.6L3 11Q2 11.6 2 10.4Z' : 'M8 1.6Q8 .4 7 1L1.6 5.2q-.8.8 0 1.6L7 11q1 .6 1-.6Z'}" fill="currentColor"/></svg>`;
  const detail = mine.map((m, i) => {
    const box = ([l, v, u]) => `<span><b>${esc(v)}</b><small>${esc(l)}</small>${u ? `<em>${esc(u)}</em>` : ''}</span>`;
    const fan = [['Points', num(m.pts, 1), ''], ['Per game', m.pts != null && m.g ? num(m.pts / m.g, 1) : '—', ''], ['Games', num(m.g), ''], ['Finished', m.finish ? `${m.pos}${m.finish}` : '—', '']];
    const dot = superDot(m, 'sdot');
    return `<section class="mdv-d" data-i="${i}" hidden aria-label="${esc(m.player)}, ${m.year}" style="--pc:${POS_COLOR[m.pos]}">
      <div class="mdv-bar"><button type="button" class="mdv-back">${arrow(-1)}<span>All Big Dots</span></button>
        ${mine.length > 1 ? `<span class="mdv-step"><button type="button" class="mdv-go" data-go="${(i + mine.length - 1) % mine.length}" aria-label="Previous">${arrow(-1)}</button><span>${i + 1} of ${mine.length}</span><button type="button" class="mdv-go" data-go="${(i + 1) % mine.length}" aria-label="Next">${arrow(1)}</button></span>` : ''}</div>
      <div class="mdv-top">
        ${playerFace(m, base, 'mdv-face', !title)}
        <div class="mdv-id">
          <div class="mdv-hd"><div>
          <h4 class="mdv-nm">${esc(m.player)}</h4>
          <p class="mdv-meta"><i class="mdv-pos" style="--pc:${POS_COLOR[m.pos]}">${m.pos}</i>${m.team ? `<b>${esc(m.team)}</b>` : ''}<span>${m.year} season</span></p>
          ${BIO(m).length ? `<p class="mdv-bio">${BIO(m).map((b) => `<span>${esc(b)}</span>`).join('')}</p>` : ''}
          </div>${dot ? `<span class="mdv-cd">${dot}</span>` : ''}</div>
          <p class="mdv-mgr"><span>Manager</span><b>${esc(nameOf(m.who))}</b><em>${esc(howLine(m, nameOf))}</em></p>
        </div>
      </div>
      <div class="mdv-stats">
        <div class="mdv-g"><p class="mdv-sh">Fantasy</p><div class="mdv-boxes">${fan.map(box).join('')}</div></div>
        <div class="mdv-g mdv-full"><p class="mdv-sh">${m.year} season</p><div class="mdv-boxes">${seasonFull(m).map(box).join('')}</div></div>
        <div class="mdv-g mdv-log" data-y="${m.year}" data-p="${m.pos}"></div>
      </div>
    </section>`;
  }).join('');
  return `<div class="mdv" data-base="${esc(base)}">${sum}${tiles}<div class="mdv-p">${detail}</div></div>`;
}
// tap a card: his season takes over the view (the cards, counts and hint step aside, so he isn't shown twice);
// Back returns to the cards where you were; the arrows step through the member's other Big Dots in place.
const scroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; } return document.scrollingElement; };
// the tapped card flies to where his face sits in the stats: the REAL face starts at the card's drawing and moves into
// its own spot (never a copy: a copy showed him twice and landed a few px off), while a faceless copy of the card rides
// along and fades, then the stats rise in under it (owner, Dec 2026: a smoother way in than a cut)
function fly(card, r0, a0, d) {
  const face = d && d.querySelector('.mdv-face');
  if (!face || !face.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!a0 || !a0.width) return;
  d.classList.add('mdv-fly');
  const r1 = face.getBoundingClientRect(), k = r1.width / a0.width;
  const o = { duration: 560, easing: 'cubic-bezier(.3,.7,.2,1)' };
  face.style.transformOrigin = '0 0'; face.style.zIndex = '3';
  const f = face.animate([{ transform: `translate(${a0.left - r1.left}px,${a0.top - r1.top}px) scale(${1 / k})` }, { transform: 'none' }], o);
  // the copy sits in a box the card's width that is its own size container, so its cqw sizes match the card's
  const ghost = document.createElement('div');
  ghost.className = 'mdv-ghost'; ghost.setAttribute('aria-hidden', 'true');
  ghost.style.cssText = `position:fixed;left:${r0.left}px;top:${r0.top}px;width:${r0.width}px;height:${r0.height}px;margin:0;z-index:2147483000;pointer-events:none;transform-origin:0 0;container-type:inline-size`;
  const c = card.cloneNode(true); c.removeAttribute('data-i'); ghost.appendChild(c);
  document.body.appendChild(ghost);
  const dx = r1.left - r0.left - (a0.left - r0.left) * k, dy = r1.top - r0.top - (a0.top - r0.top) * k;
  ghost.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${k})` }], o);
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: o.duration * .45, easing: 'ease-out', fill: 'forwards' });
  // mdv-fly stays on until the view changes: taking it off replays the box's own fade-in (a flash)
  f.onfinish = f.oncancel = () => { ghost.remove(); face.style.transformOrigin = face.style.zIndex = ''; };
}
// phones (owner, Dec 2026): no full page, the card flips to his stats like the cards on the Dot Pot page
const FLIP = '(max-width: 600px)';
export function wireMedals(root) {
  if (!root || root.dataset.mdv) return;
  root.dataset.mdv = '1';
  const show = (v, i) => {
    v.classList.toggle('full', i != null);
    v.querySelectorAll('.mdv-d').forEach((d) => { d.hidden = d.dataset.i !== i; d.classList.remove('mdv-fly'); });
    if (i != null) fillLog(v.querySelector(`.mdv-d[data-i="${i}"]`), v.dataset.base);
  };
  // a phone turned on its side (or back) crosses over: start again from the cards, fronts up
  matchMedia(FLIP).addEventListener('change', () => root.querySelectorAll('.mdv').forEach((v) => { show(v, null); v.querySelectorAll('.bdr-c.flip').forEach(flipCard); }));
  // the stats' own drawing is ready before it has to fly (the drawer loads them up front, the Big Dots tab on the press)
  root.addEventListener('pointerdown', (e) => {
    if (matchMedia(FLIP).matches) return;
    const t = e.target.closest('.mdv .bdr-c[data-i]');
    if (t) loadGames(t.closest('.mdv').dataset.base);
    t?.closest('.mdv').querySelector(`.mdv-d[data-i="${t.dataset.i}"] .mdv-face img`)?.setAttribute('loading', 'eager');
  }, { passive: true });
  root.addEventListener('click', (e) => {
    const ib = e.target.closest('.mdv-ib');
    if (ib && root.contains(ib)) {
      const tip = ib.closest('.mdv').querySelector('.mdv-tip'), open = ib.getAttribute('aria-expanded') !== 'true';
      ib.setAttribute('aria-expanded', String(open)); if (tip) tip.hidden = !open;
      return;
    }
    const t = e.target.closest('.mdv .bdr-c[data-i], .mdv-back, .mdv-go');
    if (!t || !root.contains(t)) return;
    if (t.matches('.bdr-c') && matchMedia(FLIP).matches) { flipCard(t); return; }
    const v = t.closest('.mdv'), sc = scroller(v);
    if (t.matches('.bdr-c')) {
      v.dataset.y = String(sc.scrollTop); v.dataset.from = t.dataset.i;
      const r0 = t.getBoundingClientRect(), a0 = t.querySelector('.bdr-art')?.getBoundingClientRect();
      show(v, t.dataset.i);
      v.scrollIntoView({ block: 'start' });
      fly(t, r0, a0, v.querySelector('.mdv-d:not([hidden])'));
      v.querySelector('.mdv-d:not([hidden]) .mdv-back')?.focus({ preventScroll: true });
    } else if (t.matches('.mdv-go')) {
      show(v, t.dataset.go);
      v.querySelector(`.mdv-d[data-i="${t.dataset.go}"] .mdv-go[aria-label="${t.getAttribute('aria-label')}"]`)?.focus({ preventScroll: true });
    } else {
      show(v, null);
      sc.scrollTop = +(v.dataset.y || 0);
      v.querySelector(`.bdr-c[data-i="${v.dataset.from || 0}"]`)?.focus({ preventScroll: true });
    }
  });
}
