// The Ryder Cup page (/ryder-cup/): Team USA vs Team Europe at Draft Weekend, a scorecard per year.
// Data = Supabase ryder_years (migration 070): read by anyone, live through Realtime, written only by the
// scorekeepers (the commish + ryder_editors) through ryder_set_match / ryder_save_setup.
// Views: Matches (this year's scorecard; editors get an Edit pencil on each match), Players (this year), All time (every year).
import { sb, currentMember } from './supabase.js';
import { RYDER } from '../data/ryder.js';
import { pFace, pName } from './profile-link.js';
import { I_MARK } from './info-mark.js';
import { keepPlace, noteTap } from './keep-place.js';

const root = document.getElementById('rc');
const BASE = root.dataset.base, DATA = root.dataset.data;
const NAMES = JSON.parse(root.dataset.names);          // member key -> NAME (caps)
const HAS_AV = new Set(JSON.parse(root.dataset.avatars));
const FLAG = { usa: document.getElementById('rcFlagUsa').innerHTML, eur: document.getElementById('rcFlagEur').innerHTML };
const T = RYDER.teams, SIDES = ['usa', 'eur'];
const ARROW = '<svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';

const S = { years: {}, list: [], year: null, view: 'matches', me: null, editor: false, sort: 'pts', open: new Set(), pick: {}, all: new Set(), saving: 0, updated: null };

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const guest = (k) => RYDER.guests[k] || (S.years[S.year]?.setup?.guests || {})[k];
const allGuests = () => Object.assign({}, RYDER.guests, ...Object.values(S.years).map((y) => y.setup?.guests || {}));
const nice = (k) => { const g = allGuests()[k]; if (g) return g.name; const n = NAMES[k] || k || ''; return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
// halves drawn with Rotundo's own digits (the font has no ½ glyph, so the browser swapped fonts)
const fmtT = (n) => (Number.isInteger(n) ? String(n) : (Math.floor(n) ? Math.floor(n) : '') + '½');
const fmt = (n) => (Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}<span class="hf" aria-label="and a half"><sup>1</sup><i>/</i><sub>2</sub></span>`);
const face = (k, cls = '') => {
  const g = allGuests()[k];
  const src = HAS_AV.has(k) ? `${BASE}/avatars/${k}.svg` : g?.face ? DATA + g.face : '';
  const img = src ? `<img class="rc-fc ${cls}" src="${src}" alt="" loading="lazy">` : `<span class="rc-fc rc-ini ${cls}">${esc((nice(k) || '?')[0])}</span>`;
  return img;
};
const who = (k, link = true) => (link ? pName(k, esc(nice(k))) : esc(nice(k)));
const flag = (s, cls = '') => `<span class="rc-flag ${cls}" aria-hidden="true">${FLAG[s]}</span>`;
const other = (s) => (s === 'usa' ? 'eur' : 'usa');
const W = (w) => (w === 'USA' ? 'usa' : w === 'EUR' ? 'eur' : w === 'TIE' ? 'tie' : null);

// events -> numbered matches: [{id:'bg1.1', no:1, ev}]
function matchesOf(setup) {
  const out = []; let no = 0;
  for (const ev of setup?.events || []) for (let i = 1; i <= (ev.n || 0); i++) out.push({ id: `${ev.id}.${i}`, no: ++no, ev });
  return out;
}
// match play: who's up, and whether it's over
function golf(holes = [], n = 9) {
  let diff = 0, played = 0, clinched = false;
  for (let i = 0; i < n; i++) {
    const h = holes[i]; if (h == null) break;
    played++; if (h === 'USA') diff++; else if (h === 'EUR') diff--;
    if (n - played > 0 && Math.abs(diff) > n - played) { clinched = true; break; }
  }
  const lead = diff > 0 ? 'USA' : 'EUR', left = n - played;
  if (clinched) return { winner: lead, label: `${lead} wins ${Math.abs(diff)} & ${left}`, played, diff, clinched };
  if (played === n) return diff === 0 ? { winner: 'TIE', label: 'Halved', played, diff } : { winner: lead, label: `${lead} wins ${Math.abs(diff)} up`, played, diff };
  if (!played) return { winner: null, label: 'Not started', played, diff };
  return { winner: null, label: diff === 0 ? `All square thru ${played}` : `${lead} ${Math.abs(diff)} up thru ${played}`, played, diff };
}
function result(m, ev) {
  if (!m) return { winner: null, label: 'Not started' };
  if (ev.type === 'golf') return golf(m.holes, ev.holes || 9);
  const w = m.winner || null;
  if (ev.type === 'race' && !w && m.score && (m.score.usa || m.score.eur)) return { winner: null, label: `${m.score.usa}–${m.score.eur}` };
  return { winner: w, label: w === 'USA' ? 'USA wins' : w === 'EUR' ? 'Europe wins' : w === 'TIE' ? 'Halved' : (m.usa?.some(Boolean) ? 'Up next' : 'Not started') };
}
function tally(y) {
  const t = { usa: 0, eur: 0, done: 0, total: 0 };
  for (const x of matchesOf(y.setup)) {
    t.total++;
    const w = W(result(y.matches?.[x.id], x.ev).winner);
    if (w === 'tie') { t.usa += 0.5; t.eur += 0.5; } else if (w) t[w] += 1;
    if (w) t.done++;
  }
  t.target = t.total / 2 + 0.5;
  t.champ = t.usa >= t.target ? 'usa' : t.eur >= t.target ? 'eur' : t.done === t.total && t.total ? (t.usa === t.eur ? 'tie' : t.usa > t.eur ? 'usa' : 'eur') : null;
  return t;
}

// ---------- load ----------
async function load(year) {
  let q = sb.from('ryder_years').select('year, setup, matches, updated_at, updated_by');
  if (year) q = q.eq('year', year);
  const { data, error } = await q;
  if (error) { if (!year) document.getElementById('rcBody').innerHTML = `<p class="rc-empty">The Ryder Cup couldn't load (${esc(error.message)}).</p>`; return; }
  for (const r of data || []) S.years[r.year] = r;
  S.list = Object.keys(S.years).map(Number).sort((a, b) => a - b);
}
const pickYear = () => {
  const want = +(new URLSearchParams(location.search).get('year') || 0);
  if (S.years[want]) return want;
  const played = S.list.filter((y) => Object.keys(S.years[y].matches || {}).length);
  // the newest year that has started, else the newest year with results
  const started = S.list.filter((y) => Object.values(S.years[y].matches || {}).some((m) => m?.winner || m?.holes?.some(Boolean) || m?.score?.usa || m?.score?.eur));
  return started.length ? started[started.length - 1] : played.length ? played[played.length - 1] : S.list[S.list.length - 1];
};

// ---------- draw: header bits ----------
function drawYears() {
  const el = document.getElementById('rcYears');
  el.innerHTML = `<span class="thumb"></span>` + S.list.map((y) => `<button type="button" data-year="${y}" class="${y === S.year ? 'on' : ''}">${y}</button>`).join('')
    + (S.editor ? `<button type="button" class="rc-add" data-newyear aria-label="Start ${S.list[S.list.length - 1] + 1}">+</button>` : '');
  slide(el);
}
function slide(seg, from) {
  const th = seg.querySelector('.thumb'), on = seg.querySelector('button.on');
  if (!th || !on) return;
  if (from) { th.style.transition = 'none'; th.style.left = from.offsetLeft + 'px'; th.style.width = from.offsetWidth + 'px'; th.offsetWidth; th.style.transition = ''; }
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
}

function drawBoard() {
  const y = S.years[S.year], t = tally(y), el = document.getElementById('rcBoard');
  const pct = (n) => (t.total ? (n / t.total) * 100 : 0);
  const live = S.updated && Date.now() - S.updated < 15 * 60000 && !t.champ;
  const banner = t.champ === 'tie' ? `<div class="rc-champ tie">The ${S.year} Ryder Cup is tied, ${fmt(t.usa)} to ${fmt(t.eur)}</div>`
    : t.champ ? `<div class="rc-champ ${t.champ}">${flag(t.champ)}<span>${T[t.champ].name} wins the ${S.year} Ryder Cup</span></div>` : '';
  // the scoreboard on its own: flag, team, score each side; one mark in the middle of the bar
  el.innerHTML = `
    <div class="rc-sb">
      ${SIDES.map((s, i) => `${i ? '<div class="rc-vs"><b>vs</b></div>' : ''}
        <div class="rc-tm ${s}${t.champ === s ? ' won' : ''}">
          ${flag(s, 'big')}
          <div class="rc-tn">${T[s].name}</div>
          <div class="rc-num">${fmt(t[s])}</div>
        </div>`).join('')}
    </div>
    <div class="rc-bar" role="img" aria-label="${T.usa.name} ${fmtT(t.usa)}, ${T.eur.name} ${fmtT(t.eur)}">
      <span class="u" style="width:${pct(t.usa)}%"></span><span class="e" style="width:${pct(t.eur)}%"></span><i></i>
    </div>
    <div class="rc-note">${live ? '<span class="rc-live"><b></b>Live</span>' : ''}<span>First to ${fmt(t.target)} wins the cup · ${t.total} matches${t.done && t.done < t.total ? ` · ${t.done} played` : ''}</span></div>
    ${banner}`;
}
// the teams, their own box under the scoreboard: flag + name over each roster
function drawTeams() {
  const y = S.years[S.year], el = document.getElementById('rcTeams');
  el.innerHTML = `<div class="rc-ch"><h3>The teams</h3><span class="rc-sub">${S.year}</span></div>
    <div class="rc-tms">${SIDES.map((s) => {
      const cap = y.setup[s === 'usa' ? 'capUsa' : 'capEur'];
      return `<div class="rc-tc ${s}"><div class="rc-tch">${flag(s)}<b>${T[s].name}</b></div>
        <div class="rc-team">${(y.setup[s] || []).map((k) => `<div class="rc-tp"><span class="rc-tf">${pFace(k, face(k, 'tm'))}${cap === k ? '<span class="rc-c" title="Captain" aria-label="Captain">C</span>' : ''}</span><span class="nm">${who(k)}</span></div>`).join('') || '<p class="rc-empty">Players to come</p>'}</div></div>`;
    }).join('')}</div>`;
}

// ---------- Matches ----------
const PENCIL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 2.6l2.8 2.8-7.6 7.6-3.4.6.6-3.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
function sideHtml(x, m, side, r) {
  const ps = (m?.[side] || []).filter(Boolean), w = W(r.winner);
  const mark = w === side ? 'w' : w === 'tie' ? 't' : w ? 'l' : '';
  if (!ps.length) return `<div class="rc-side ${side}"><span class="rc-tbd">${flag(side, 'xs')}${x.ev.size === 1 ? 'Player' : 'Players'} to come</span></div>`;
  return `<div class="rc-side ${side} ${mark}">
    <span class="rc-fcs">${ps.map((k) => pFace(k, face(k))).join('')}</span>
    <span class="rc-nms">${ps.map((k) => `<span>${who(k)}</span>`).join('')}</span>
  </div>`;
}
function resPill(r) {
  const w = W(r.winner);
  return `<span class="rc-res ${w || (r.diff ? (r.diff > 0 ? 'lead-usa' : 'lead-eur') : '')}">${w && w !== 'tie' ? flag(w, 'sm') : ''}${esc(r.label)}</span>`;
}
function holesHtml(x, m, r, edit) {
  const n = x.ev.holes || 9, hs = m?.holes || [];
  const cells = Array.from({ length: n }, (_, i) => {
    const h = W(hs[i]), dead = !h && r.clinched && i >= r.played;
    const inner = `<span class="no">${i + 1}</span><span class="dot ${h || ''}${dead ? ' dead' : ''}">${h === 'tie' ? '<i></i>' : ''}</span>`;
    return edit ? `<button type="button" class="rc-h" data-hole="${i}" data-m="${x.id}" aria-label="Hole ${i + 1}: ${h ? (h === 'tie' ? 'halved' : T[h].short) : 'not played'}">${inner}</button>`
      : `<span class="rc-h">${inner}</span>`;
  }).join('');
  return `<div class="rc-holes${edit ? ' edit' : ''}" style="--n:${n}">${cells}</div>`;
}
function raceHtml(x, m, edit) {
  const sc = m?.score || { usa: 0, eur: 0 };
  if (!edit) return (sc.usa || sc.eur) ? `<div class="rc-score"><b class="usa">${sc.usa}</b><span>–</span><b class="eur">${sc.eur}</b><em>to ${x.ev.to}</em></div>` : '';
  const one = (s) => `<div class="rc-ctr ${s}"><span class="lb">${flag(s, 'sm')}</span><button type="button" data-m="${x.id}" data-sc="${s}" data-d="-1" aria-label="${T[s].short} minus one">–</button><b>${sc[s]}</b><button type="button" data-m="${x.id}" data-sc="${s}" data-d="1" aria-label="${T[s].short} plus one">+</button></div>`;
  return `<div class="rc-ctrs">${one('usa')}<span class="to">First to ${x.ev.to}</span>${one('eur')}</div>`;
}
function pickHtml(x, m) {
  const w = m?.winner || null;
  return `<div class="rc-pick">${[['USA', `${T.usa.short} won`], ['TIE', 'Halved'], ['EUR', `Europe won`]]
    .map(([v, l]) => `<button type="button" data-m="${x.id}" data-win="${v}" class="${w === v ? 'on ' + W(v) : ''}">${v !== 'TIE' ? flag(W(v), 'sm') : ''}${l}</button>`).join('')}</div>`;
}
function matchRow(x, y, no = x.no) {
  const m = y.matches?.[x.id], r = result(m, x.ev), w = W(r.winner);
  const extra = x.ev.type === 'golf' ? holesHtml(x, m, r, false) : x.ev.type === 'race' ? raceHtml(x, m, false) : '';
  return `<div class="rc-m${w ? ' won-' + w : ''}" data-id="${x.id}">
    <div class="rc-mh"><span class="rc-mt"><span class="rc-mno">Match ${no}</span>${x.ev.format ? `<span class="rc-mf">${esc(x.ev.format)}</span>` : ''}</span>
      <span class="rc-mr">${resPill(r)}${S.editor ? `<button type="button" class="rc-edb" data-edm="${x.id}" aria-label="Edit match ${no}">${PENCIL}<span>Edit</span></button>` : ''}</span></div>
    <div class="rc-vsrow">${sideHtml(x, m, 'usa', r)}<span class="rc-v">vs</span>${sideHtml(x, m, 'eur', r)}</div>
    ${extra}
  </div>`;
}
// One full-width box per game, in the order they're played (all of Bucket Golf together, whatever its formats);
// a switch steps through its matches, "All N matches" stacks them.
// back-to-back events of the same game share a box (Bucket Golf pairs), in play order; a game played again later
// (Bucket Golf singles at the end) gets its own box there. Key = game + its run number.
function gamesOf(y) {
  const out = new Map(); let last = null, run = {};
  for (const x of matchesOf(y.setup)) {
    const g = x.ev.game || 'Game';
    if (g !== last) { run[g] = (run[g] || 0) + 1; last = g; }
    const key = run[g] > 1 ? `${g}#${run[g]}` : g;
    if (!out.has(key)) out.set(key, []); out.get(key).push(x);
  }
  return out;
}
function shownMatch(game, list, y) {
  const key = `${S.year}|${game}`, cur = list.find((x) => x.id === S.pick[key]);
  if (cur) return cur;
  const played = list.some((x) => W(result(y.matches?.[x.id], x.ev).winner));
  return (played && list.find((x) => !W(result(y.matches?.[x.id], x.ev).winner))) || list[0];
}
function drawMatches() {
  const y = S.years[S.year], rules = { ...RYDER.rules, ...(y.setup.rules || {}) };
  let html = '';
  for (const [key, list] of gamesOf(y)) {
    const game = list[0].ev.game || 'Game', fmts = [...new Set(list.map((x) => x.ev.format).filter(Boolean))];
    const t = { usa: 0, eur: 0 };
    list.forEach((x) => { const w = W(result(y.matches?.[x.id], x.ev).winner); if (w === 'tie') { t.usa += .5; t.eur += .5; } else if (w) t[w]++; });
    const gid = key.toLowerCase().replace(/[^a-z0-9]+/g, '-'), rid = `rcR-${gid}`, rule = rules[game];
    const all = S.all.has(`${S.year}|${key}`), pick = shownMatch(key, list, y);
    const sw = list.length > 1 && !all ? `<div class="rc-seg rc-mseg" role="tablist" aria-label="${esc(game)} matches"><span class="thumb"></span>${list.map((x, i) => {
      const w = W(result(y.matches?.[x.id], x.ev).winner);
      return `<button type="button" role="tab" data-pick="${esc(key)}" data-id="${x.id}" class="${x === pick ? 'on' : ''}" aria-selected="${x === pick}" aria-label="Match ${i + 1}${w ? (w === 'tie' ? ', halved' : `, ${T[w].short} won`) : ''}">${i + 1}${w ? `<i class="${w}"></i>` : ''}</button>`;
    }).join('')}</div>` : '';
    const body = all || list.length === 1 ? list.map((x, i) => matchRow(x, y, i + 1)).join('') : matchRow(pick, y, list.indexOf(pick) + 1);
    html += `<section class="rc-card rc-ev" data-game="${esc(key)}">
      <div class="rc-evh">
        <div class="rc-evt"><span class="rc-eye">${fmts.length && fmts.length < 3 ? `<span class="f">${esc(fmts.join(' · '))} · </span>` : ''}${list.length} ${list.length === 1 ? 'match' : 'matches'}</span>
          <div class="rc-evn"><h3>${esc(game)}</h3>${rule ? `<button type="button" class="rc-ib" aria-expanded="${S.open.has(rid)}" aria-controls="${rid}" aria-label="How to play ${esc(game)}" data-rules="${rid}">${I_MARK}</button>` : ''}</div></div>
        <div class="rc-evs"><span class="usa">${fmt(t.usa)}</span><span class="dash">–</span><span class="eur">${fmt(t.eur)}</span></div>
      </div>
      ${rule ? `<div class="rc-rules" id="${rid}"${S.open.has(rid) ? '' : ' hidden'}>${esc(rule).split(/\n\n+/).map((p) => `<p>${p}</p>`).join('')}</div>` : ''}
      ${sw}
      <div class="rc-ms${all ? ' all' : ''}">${body}</div>
      ${list.length > 1 ? `<button type="button" class="rc-allb${all ? ' open' : ''}" data-all="${esc(key)}" aria-expanded="${all}">${all ? 'One at a time' : `All ${list.length} matches`}${ARROW}</button>` : ''}
    </section>`;
  }
  return html || '<p class="rc-empty">No games set up for this year yet.</p>';
}

// ---------- one match: players + score (scorekeepers) ----------
const mdlg = document.getElementById('rcMatch');
let ME = null;
function openMatch(id) { ME = id; drawMatchEd(); mdlg.showModal(); }
function drawMatchEd() {
  const y = S.years[S.year], ev = evOf(ME); if (!ev) return;
  const list = [...gamesOf(y).values()].find((l) => l.some((q) => q.id === ME)) || [], x = list.find((q) => q.id === ME), no = list.indexOf(x) + 1;
  const m = { ...blank(ev), ...cur(ME) }, r = result(y.matches?.[ME], ev);
  const others = new Set();   // who's already in another match of this event (a hint, not a block)
  for (const q of list) if (q.id !== ME && q.ev === ev) for (const s of SIDES) (y.matches?.[q.id]?.[s] || []).forEach((k) => k && others.add(k));
  const side = (s) => {
    const sel = (m[s] || []).filter(Boolean);
    return `<div class="rm-side ${s}">
      <div class="rm-sh">${flag(s, 'sm')}<b>${T[s].name}</b><span>${sel.length} of ${ev.size} picked</span></div>
      <div class="rm-pk">${(y.setup[s] || []).map((k) => `<button type="button" class="rm-p${sel.includes(k) ? ' on' : ''}${others.has(k) ? ' used' : ''}" data-pp="${s}" data-k="${k}" aria-pressed="${sel.includes(k)}">${face(k)}<span>${esc(nice(k))}</span></button>`).join('')}</div>
    </div>`;
  };
  const score = ev.type === 'golf' ? `<p class="rm-hint">Tap a hole: USA won it, halved, Europe won it, then blank again.</p>${holesHtml(x, m, r, true)}`
    : ev.type === 'race' ? `${raceHtml(x, m, true)}<p class="rm-hint">The winner is set when a team reaches ${ev.to}. You can also pick it below.</p>${pickHtml(x, m)}`
    : pickHtml(x, m);
  mdlg.querySelector('.rs-body').innerHTML = `
    <h2>${esc(ev.game)} · Match ${no}</h2>
    <p class="rm-sub">${esc(ev.format || '')}${ev.format ? ' · ' : ''}${ev.size === 1 ? 'one player a side' : `${ev.size} players a side`}</p>
    <h4>Who's playing</h4>
    <div class="rm-sides">${side('usa')}${side('eur')}</div>
    <h4>Score <span class="rm-res">${resPill(r)}</span></h4>
    ${score}
    <div class="rm-foot"><button type="button" class="rc-clear" data-m="${ME}" data-clear>Clear this match</button></div>`;
}

// ---------- Players (this year) ----------
function playerStats(years) {
  const P = {};
  for (const yr of years) {
    const y = S.years[yr];
    for (const s of SIDES) for (const k of y.setup[s] || []) { P[k] ??= { k, gp: 0, w: 0, l: 0, h: 0, pts: 0, years: {}, games: {}, res: [] }; P[k].years[yr] = s; P[k].team = s; }
    for (const x of matchesOf(y.setup)) {
      const m = y.matches?.[x.id], w = W(result(m, x.ev).winner); if (!m || !w) continue;
      for (const s of SIDES) for (const k of (m[s] || []).filter(Boolean)) {
        const p = (P[k] ??= { k, gp: 0, w: 0, l: 0, h: 0, pts: 0, years: { [yr]: s }, games: {}, res: [], team: s });
        const g = (p.games[x.ev.game] ??= { gp: 0, w: 0, l: 0, h: 0, pts: 0 });
        const o = w === 'tie' ? 'h' : w === s ? 'w' : 'l', pt = o === 'w' ? 1 : o === 'h' ? .5 : 0;
        p.gp++; g.gp++; p[o]++; g[o]++; p.pts += pt; g.pts += pt; p.res.push(o);
      }
    }
  }
  return P;
}
const rec = (p) => `${p.w}-${p.l}${p.h ? '-' + p.h : ''}`;
const MARKS = { w: '<span class="rc-mk w" title="Won"></span>', l: '<span class="rc-mk l" title="Lost"></span>', h: '<span class="rc-mk h" title="Halved"></span>' };
function drawPlayers() {
  const y = S.years[S.year], P = playerStats([S.year]);
  const col = (s) => `<section class="rc-card rc-team">
    <div class="rc-th">${flag(s)}<h3>${T[s].name}</h3><span class="rc-tsum">${fmt(tally(y)[s])} pts</span></div>
    ${(y.setup[s] || []).map((k) => { const p = P[k] || { gp: 0, w: 0, l: 0, h: 0, pts: 0, res: [] }; return `<div class="rc-pr">
      ${pFace(k, face(k))}<div class="rc-pn"><span class="nm">${who(k)}${(y.setup[s === 'usa' ? 'capUsa' : 'capEur'] === k) ? '<span class="rc-cap">Captain</span>' : ''}</span>
      <span class="rc-mks">${p.res.map((o) => MARKS[o]).join('')}</span></div>
      <div class="rc-ps"><b>${fmt(p.pts)}</b><span>${p.gp ? rec(p) : '–'}</span></div></div>`; }).join('')}
  </section>`;
  return `<div class="rc-two">${col('usa')}${col('eur')}</div>
    <p class="rc-key">${MARKS.w} won ${MARKS.h} halved ${MARKS.l} lost · points = 1 a win, ½ a halved match</p>`;
}

// ---------- All time ----------
// Points leaderboard first (the stat everyone asks about), then the cup by year, then each game.
function drawAll() {
  const done = S.list.filter((yr) => tally(S.years[yr]).done);
  if (!done.length) return '<p class="rc-empty">No results yet.</p>';
  // players
  const P = Object.values(playerStats(done)).filter((p) => p.gp);
  const key = S.sort, dir = key === 'nm' ? 1 : -1;
  const val = { pts: (p) => p.pts, gp: (p) => p.gp, pct: (p) => (p.gp ? (p.w + p.h / 2) / p.gp : 0), nm: (p) => nice(p.k) };
  P.sort((a, b) => { const A = val[key](a), B = val[key](b); return (A < B ? -1 : A > B ? 1 : 0) * dir || b.pts - a.pts || a.gp - b.gp; });
  const top = Math.max(...P.map((p) => p.pts), 1);
  const th = (k, l, c = '') => `<button type="button" class="rc-sort ${c}${S.sort === k ? ' on' : ''}" data-sort="${k}">${l}</button>`;
  const prow = (p, i) => {
    const open = S.open.has('p-' + p.k), yrs = Object.keys(p.years), now = p.years[yrs[yrs.length - 1]];
    return `<div class="rc-ap ${now}${open ? ' open' : ''}">
      <button type="button" class="rc-apr" data-po="${p.k}" aria-expanded="${open}">
        <span class="rk">${i + 1}</span>${face(p.k)}
        <span class="nm"><span class="n">${esc(nice(p.k))}</span><span class="tm">${yrs.map((yr) => flag(p.years[yr], 'xs')).join('')}</span></span>
        <span class="c gp">${p.gp}</span><span class="c">${rec(p)}</span><span class="c pc">${Math.round((p.w + p.h / 2) / p.gp * 100)}%</span>
        <span class="c pt"><b>${fmt(p.pts)}</b><span class="pb"><i style="width:${(p.pts / top) * 100}%"></i></span></span>
        <span class="ar">${ARROW}</span></button>
      ${open ? `<div class="rc-apx">${Object.entries(p.games).map(([g, s]) => `<div><span>${esc(g)}</span><span>${s.gp} played</span><span>${rec(s)}</span><b>${fmt(s.pts)} ${s.pts === 1 ? 'pt' : 'pts'}</b></div>`).join('')}
        <div class="yrs">${yrs.map((yr) => `${yr}: ${T[p.years[yr]].name}`).join(' · ')}</div></div>` : ''}
    </div>`;
  };
  // cups
  const cups = { usa: 0, eur: 0 };
  const rows = [...done].reverse().map((yr) => {
    const t = tally(S.years[yr]); if (t.champ === 'usa' || t.champ === 'eur') cups[t.champ]++;
    const lead = t.champ || (t.usa > t.eur ? 'usa' : t.eur > t.usa ? 'eur' : null);
    return `<button type="button" class="rc-yr ${lead || ''}" data-year="${yr}">
      <span class="y">${yr}</span>
      <span class="wn">${lead ? flag(lead) : ''}<span>${t.champ === 'tie' ? 'Tied' : t.champ ? T[t.champ].name + ' won' : `${lead ? T[lead].short + ' leads' : 'All square'} (${t.done} of ${t.total})`}</span></span>
      <span class="sc"><b class="usa">${fmt(t.usa)}</b><span>–</span><b class="eur">${fmt(t.eur)}</b></span></button>`;
  }).join('');
  // games: every bar is the full width = every match of that game; USA red, halved gray, Europe blue
  const G = {};
  for (const yr of done) { const y = S.years[yr]; for (const x of matchesOf(y.setup)) { const w = W(result(y.matches?.[x.id], x.ev).winner); if (!w) continue; const g = (G[x.ev.game] ??= { usa: 0, eur: 0, tie: 0, n: 0 }); g[w]++; g.n++; } }
  const games = Object.entries(G).sort((a, b) => b[1].n - a[1].n).map(([name, g]) => {
    const pc = (n) => (n / g.n) * 100;
    return `<div class="rc-gr"><span class="gn">${esc(name)}<em>${g.n} matches</em></span>
      <span class="gv usa">${g.usa}</span>
      <span class="gb"><span class="u" style="width:${pc(g.usa)}%"></span>${g.tie ? `<span class="t" style="width:${pc(g.tie)}%"></span>` : ''}<span class="e" style="width:${pc(g.eur)}%"></span></span>
      <span class="gv eur">${g.eur}</span></div>`;
  }).join('');
  const anyTie = Object.values(G).some((g) => g.tie);
  return `
    <section class="rc-card rc-allp"><div class="rc-ch"><h3>All-time points</h3><span class="rc-sub">${done.length === 1 ? done[0] : `${done[0]}–${done[done.length - 1]}`} · 1 a win, ½ a halved match</span></div>
      <div class="rc-aph"><span class="rk"></span><span></span>${th('nm', 'Player', 'nmh')}${th('gp', 'GP', 'gp')}<span class="c">W-L-H</span>${th('pct', 'Win %', 'pc')}${th('pts', 'Points', 'pt')}<span></span></div>
      ${P.map(prow).join('')}</section>
    <div>
      <section class="rc-card"><div class="rc-ch"><h3>The cup</h3><span class="rc-cups">${SIDES.map((s) => `<span class="${s}">${flag(s, 'sm')}<b>${cups[s]}</b></span>`).join('')}</span></div>${rows}</section>
      <section class="rc-card"><div class="rc-ch"><h3>By game</h3><span class="rc-sub">Matches won, every year</span></div>${games}
        <p class="rc-gkey"><span class="usa"></span>${T.usa.short}${anyTie ? '<span class="t"></span>Halved' : ''}<span class="eur"></span>Europe</p></section>
    </div>`;
}

// ---------- draw everything ----------
function draw() {
  if (!S.year) return;
  drawYears(); drawBoard(); drawTeams();
  const seg = document.getElementById('rcSeg');
  seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.view)); slide(seg);
  const tools = document.getElementById('rcTools');
  tools.hidden = !S.editor;
  if (S.editor) {
    tools.innerHTML = `<button type="button" class="rc-btn ghost" data-setup>Set up teams &amp; games</button>
      <span class="rc-save" id="rcSave">${S.saving ? 'Saving…' : ''}</span>`;
  }
  const body = document.getElementById('rcBody');
  keepPlace(() => { body.innerHTML = S.view === 'players' ? drawPlayers() : S.view === 'all' ? drawAll() : drawMatches(); });
  body.querySelectorAll('.rc-mseg').forEach((ms) => { slide(ms); const on = ms.querySelector('button.on'); if (on && ms.scrollWidth > ms.clientWidth) ms.scrollLeft = on.offsetLeft - (ms.clientWidth - on.offsetWidth) / 2; });
}

// ---------- saving ----------
const pend = {};
function setMatch(id, m) {
  const y = S.years[S.year];
  y.matches = { ...(y.matches || {}) };
  if (m) y.matches[id] = m; else delete y.matches[id];
  draw(); if (mdlg.open) drawMatchEd();
  clearTimeout(pend[id]);
  S.saving++; status();
  const yr = S.year;
  pend[id] = setTimeout(async () => {
    const { error } = await sb.rpc('ryder_set_match', { p_year: yr, p_id: id, p_match: S.years[yr].matches?.[id] ?? null });
    S.saving = Math.max(0, S.saving - 1); status(error ? `Didn't save: ${error.message}` : 'Saved');
  }, 350);
}
function status(msg) { const el = document.getElementById('rcSave'); if (el) { el.textContent = S.saving ? 'Saving…' : msg || ''; el.classList.toggle('err', /Didn't/.test(msg || '')); } }
const cur = (id) => JSON.parse(JSON.stringify(S.years[S.year].matches?.[id] || {}));
const evOf = (id) => S.years[S.year].setup.events.find((e) => e.id === id.split('.')[0]);
function blank(ev) { const m = { usa: Array(ev.size).fill(''), eur: Array(ev.size).fill(''), winner: null }; if (ev.type === 'golf') m.holes = Array(ev.holes || 9).fill(null); if (ev.type === 'race') m.score = { usa: 0, eur: 0 }; return m; }

// ---------- Teams & games (editors) ----------
const dlg = document.getElementById('rcSetup');
let D = null;   // the setup being edited
function openSetup(year, from) {
  const src = S.years[from ?? year]?.setup || { usa: [], eur: [], events: RYDER.template };
  D = { year, isNew: !S.years[year], ...JSON.parse(JSON.stringify(src)) };
  D.rules = { ...RYDER.rules, ...(D.rules || {}) };
  D.guests = { ...(D.guests || {}) };
  drawSetup(); dlg.showModal();
}
function drawSetup() {
  const everyone = [...Object.keys(NAMES), ...Object.keys(allGuests()), ...Object.keys(D.guests)].filter((k, i, a) => a.indexOf(k) === i);
  const taken = new Set([...D.usa, ...D.eur]);
  const team = (s) => {
    const cap = D[s === 'usa' ? 'capUsa' : 'capEur'];
    return `<div class="rs-team ${s}"><div class="rs-tt">${flag(s, 'sm')}<b>${T[s].name}</b><span>${D[s].length} players</span></div>
    ${D[s].map((k, i) => `<div class="rs-p">${face(k, 'sm')}<span class="nm">${esc(nice(k))}</span>
      <button type="button" class="rs-cap${cap === k ? ' on' : ''}" data-cap="${s}" data-k="${k}" aria-pressed="${cap === k}" title="Captain">${cap === k ? 'Captain' : 'C'}</button>
      <button type="button" class="rs-x" data-rm="${s}" data-i="${i}" aria-label="Take ${esc(nice(k))} off">×</button></div>`).join('')}
    ${D.gin === s ? `<div class="rs-gin"><input class="rs-in" placeholder="Fill-in's name" aria-label="Fill-in's name"><button type="button" class="rc-btn" data-guest="${s}">Add</button></div>` : ''}
    <select class="rs-add" data-addto="${s}"><option value="">+ Add a player</option>${everyone.filter((k) => !taken.has(k)).map((k) => `<option value="${k}">${esc(nice(k))}</option>`).join('')}<option value="+guest">+ Someone else (fill-in)…</option></select></div>`;
  };
  const chips = (f, cur, opts) => `<span class="rs-chips">${opts.map(([v, l]) => `<button type="button" data-set="${f}" data-val="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
  const step = (f, v, lo, hi) => `<span class="rs-step"><button type="button" data-step="${f}" data-d="-1" aria-label="Fewer"${v <= lo ? ' disabled' : ''}>–</button><b>${v}</b><button type="button" data-step="${f}" data-d="1" aria-label="More"${v >= hi ? ' disabled' : ''}>+</button></span>`;
  const evRow = (e, i) => `<div class="rs-ev" data-ev="${i}">
    <div class="rs-evh"><span class="rs-no">${i + 1}</span>
      <input class="rs-in g" data-f="game" value="${esc(e.game)}" placeholder="Game (Bucket Golf)" aria-label="Game">
      <span class="rs-mv"><button type="button" data-mv="-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" data-mv="1" aria-label="Move down"${i < D.events.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="del" data-del aria-label="Remove this game">×</button></span></div>
    <input class="rs-in f" data-f="format" value="${esc(e.format || '')}" placeholder="Format (Two Man Best Ball)" aria-label="Format">
    <div class="rs-evo">
      <div class="rs-o"><span class="l">Scored by</span>${chips('type', e.type, RYDER.types.map((t) => [t.key, { golf: 'Holes', race: 'First to', win: 'Winner' }[t.key] || t.name]))}</div>
      <div class="rs-o"><span class="l">Players a side</span>${chips('size', e.size, [[1, '1'], [2, '2']])}</div>
      <div class="rs-o"><span class="l">Matches</span>${step('n', e.n, 1, 12)}</div>
      ${e.type === 'golf' ? `<div class="rs-o"><span class="l">Holes</span>${step('holes', e.holes || 9, 1, 18)}</div>` : ''}
      ${e.type === 'race' ? `<div class="rs-o"><span class="l">Play to</span>${step('to', e.to || 21, 1, 99)}</div>` : ''}
    </div></div>`;
  const games = [...new Set(D.events.map((e) => e.game).filter(Boolean))];
  const n = D.events.reduce((a, e) => a + (+e.n || 0), 0);
  dlg.querySelector('.rs-body').innerHTML = `
    <h2>Set up ${D.year}</h2>
    <p class="rs-lead">Who's on each team, and the games in the order you play them. Pick who plays each match later, with the Edit pencil on the match.</p>
    <h3 class="rs-h"><span>1</span>Teams</h3>
    <div class="rs-teams">${team('usa')}${team('eur')}</div>
    <h3 class="rs-h"><span>2</span>Games<em>${n} matches · first to ${fmt(n / 2 + .5)} wins</em></h3>
    ${D.events.map(evRow).join('')}
    <button type="button" class="rc-btn ghost rs-addev" data-addev>+ Add a game</button>
    <details class="rs-more"${D.ro ? ' open' : ''}><summary>${ARROW}How to play (the rules shown on each game)</summary>
    ${games.map((g) => `<label class="rs-rule"><span>${esc(g)}</span><textarea data-rule="${esc(g)}" rows="5">${esc(D.rules[g] || '')}</textarea></label>`).join('')}</details>
    ${S.me?.is_commish ? `<h3 class="rs-h"><span>3</span>Scorekeepers<em>who can edit besides you</em></h3><div class="rs-eds" id="rsEds">Loading…</div>` : ''}
    <p class="rs-msg" id="rsMsg"></p>`;
  if (S.me?.is_commish) drawEditors();
}
async function drawEditors() {
  const el = document.getElementById('rsEds'); if (!el) return;
  const { data } = await sb.from('ryder_editors').select('member_key');
  const eds = (data || []).map((r) => r.member_key);
  el.innerHTML = eds.map((k) => `<span class="rs-ed">${face(k, 'xs')}${esc(nice(k))}<button type="button" data-unedit="${k}" aria-label="Remove ${esc(nice(k))}">×</button></span>`).join('')
    + `<select data-edit><option value="">+ Let someone keep score</option>${Object.keys(NAMES).filter((k) => k !== S.me.key && !eds.includes(k)).map((k) => `<option value="${k}">${esc(nice(k))}</option>`).join('')}</select>`;
}
dlg.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.addto) {
    let k = t.value; if (!k) return;
    if (k === '+guest') { D.gin = t.dataset.addto; drawSetup(); dlg.querySelector('.rs-gin input')?.focus(); return; }
    D[t.dataset.addto].push(k); drawSetup(); return;
  }
  if (t.dataset.rule != null) { D.rules[t.dataset.rule] = t.value; return; }
  if (t.dataset.edit !== undefined && t.matches('[data-edit]')) {
    if (!t.value) return;
    const { error } = await sb.from('ryder_editors').insert({ member_key: t.value });
    if (error) document.getElementById('rsMsg').textContent = error.message;
    drawEditors(); return;
  }
  const row = t.closest('.rs-ev'); if (!row || !t.dataset.f) return;
  const ev = D.events[+row.dataset.ev], f = t.dataset.f;
  ev[f] = ['size', 'n', 'holes', 'to'].includes(f) ? Math.max(1, +t.value || 1) : t.value;
  if (f === 'type') { if (ev.type === 'golf') ev.holes ||= 9; if (ev.type === 'race') ev.to ||= 21; }
  drawSetup();
});
dlg.addEventListener('toggle', (e) => { if (e.target.matches?.('.rs-more')) D.ro = e.target.open; }, true);
dlg.addEventListener('input', (e) => {   // text boxes keep their typing without a redraw
  const t = e.target, row = t.closest('.rs-ev');
  if (row && (t.dataset.f === 'game' || t.dataset.f === 'format')) D.events[+row.dataset.ev][t.dataset.f] = t.value;
  if (t.dataset.rule != null) D.rules[t.dataset.rule] = t.value;
});
dlg.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cap) { const f = b.dataset.cap === 'usa' ? 'capUsa' : 'capEur'; D[f] = D[f] === b.dataset.k ? '' : b.dataset.k; drawSetup(); return; }
  if (b.dataset.set || b.dataset.step) {
    const ev = D.events[+b.closest('.rs-ev').dataset.ev];
    if (b.dataset.set) { const f = b.dataset.set; ev[f] = f === 'size' ? +b.dataset.val : b.dataset.val; if (ev.type === 'golf') ev.holes ||= 9; if (ev.type === 'race') ev.to ||= 21; }
    else { const f = b.dataset.step, lim = { n: 12, holes: 18, to: 99 }[f], def = { n: 1, holes: 9, to: 21 }[f]; ev[f] = Math.min(lim, Math.max(1, (+ev[f] || def) + +b.dataset.d)); }
    drawSetup(); return;
  }
  if (b.dataset.rm) { const s = b.dataset.rm, k = D[s][+b.dataset.i]; D[s].splice(+b.dataset.i, 1); if (D.capUsa === k) D.capUsa = ''; if (D.capEur === k) D.capEur = ''; drawSetup(); }
  else if (b.dataset.mv) { const i = +b.closest('.rs-ev').dataset.ev, j = i + +b.dataset.mv; [D.events[i], D.events[j]] = [D.events[j], D.events[i]]; drawSetup(); }
  else if (b.hasAttribute('data-del')) {
    const i = +b.closest('.rs-ev').dataset.ev;
    if (hasResults(D.events[i]) && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Remove it and its results?'; return; }
    D.events.splice(i, 1); drawSetup();
  }
  else if (b.hasAttribute('data-addev')) {
    let id = 'ev' + (D.events.length + 1); while (D.events.some((x) => x.id === id)) id += 'x';
    D.events.push({ id, game: '', format: '', type: 'win', size: 2, n: 3 }); drawSetup();
  }
  else if (b.dataset.guest) {
    const name = (b.previousElementSibling.value || '').trim(); if (!name) return;
    let k = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guest';
    if (!NAMES[k] && !allGuests()[k]) D.guests[k] = { name };
    if (!D.usa.includes(k) && !D.eur.includes(k)) D[b.dataset.guest].push(k);
    D.gin = null; drawSetup();
  }
  else if (b.dataset.unedit) { await sb.from('ryder_editors').delete().eq('member_key', b.dataset.unedit); drawEditors(); }
  else if (b.hasAttribute('data-close')) dlg.close();
  else if (b.hasAttribute('data-save')) saveSetup();
});
function hasResults(ev) {
  const y = S.years[D.year];
  return !!y && Object.keys(y.matches || {}).some((id) => id.startsWith(ev.id + '.'));
}
async function saveSetup() {
  const msg = document.getElementById('rsMsg');
  if (D.events.some((e) => !e.game.trim())) { msg.textContent = 'Every event needs a game name.'; return; }
  const rules = {}; for (const [g, txt] of Object.entries(D.rules)) if (D.events.some((e) => e.game === g) && txt.trim() && txt.trim() !== (RYDER.rules[g] || '').trim()) rules[g] = txt.trim();
  const setup = { usa: D.usa, eur: D.eur, capUsa: D.capUsa || '', capEur: D.capEur || '', events: D.events.map((e) => ({ ...e, game: e.game.trim(), format: (e.format || '').trim() })) };
  if (Object.keys(rules).length) setup.rules = rules;
  const used = new Set([...D.usa, ...D.eur]), g = Object.fromEntries(Object.entries(D.guests).filter(([k]) => used.has(k)));
  if (Object.keys(g).length) setup.guests = g;
  msg.textContent = 'Saving…';
  const { error } = await sb.rpc('ryder_save_setup', { p_year: D.year, p_setup: setup });
  if (error) { msg.textContent = `Didn't save: ${error.message}`; return; }
  await load(D.year); S.year = D.year; dlg.close(); draw();
}

// ---------- taps ----------
root.addEventListener('click', noteTap, true);
root.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.year && !b.closest('.rc-yr')) { const from = document.querySelector('#rcYears button.on'); S.year = +b.dataset.year; history.replaceState(null, '', `?year=${S.year}${location.hash}`); draw(); slide(document.getElementById('rcYears'), from); return; }
  if (b.closest('.rc-yr')) { S.year = +b.dataset.year; S.view = 'matches'; history.replaceState(null, '', `?year=${S.year}`); draw(); document.getElementById('rcBoard').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (b.hasAttribute('data-newyear')) { const ny = S.list[S.list.length - 1] + 1; openSetup(ny, S.list[S.list.length - 1]); return; }
  if (b.dataset.v) { const from = document.querySelector('#rcSeg button.on'); S.view = b.dataset.v; draw(); slide(document.getElementById('rcSeg'), from); return; }
  if (b.dataset.edm && S.editor) { openMatch(b.dataset.edm); return; }
  if (b.hasAttribute('data-close') && b.closest('#rcMatch')) { mdlg.close(); return; }
  if (b.hasAttribute('data-setup')) { openSetup(S.year); return; }
  if (b.dataset.rules) { const id = b.dataset.rules; S.open.has(id) ? S.open.delete(id) : S.open.add(id); const box = document.getElementById(id); box.hidden = !S.open.has(id); b.setAttribute('aria-expanded', String(S.open.has(id))); return; }
  if (b.dataset.pick != null) { const seg = b.closest('.rc-seg'), from = seg.querySelector('button.on'); S.pick[`${S.year}|${b.dataset.pick}`] = b.dataset.id; draw(); const card = [...root.querySelectorAll('.rc-ev')].find((c) => c.dataset.game === b.dataset.pick); const ns = card?.querySelector('.rc-mseg'); if (ns) { slide(ns, from && ns.querySelector(`[data-id="${from.dataset.id}"]`)); } return; }
  if (b.dataset.all != null) { const k = `${S.year}|${b.dataset.all}`; S.all.has(k) ? S.all.delete(k) : S.all.add(k); draw(); return; }
  if (b.dataset.sort) { S.sort = b.dataset.sort; draw(); return; }
  if (b.dataset.po) { const id = 'p-' + b.dataset.po; S.open.has(id) ? S.open.delete(id) : S.open.add(id); draw(); return; }
  if (!S.editor || !b.closest('#rcMatch')) return;
  if (b.dataset.pp) {   // pick who plays: tap a face; a full side drops its first pick
    const ev = evOf(ME), m = { ...blank(ev), ...cur(ME) }, s = b.dataset.pp, k = b.dataset.k;
    let sel = (m[s] || []).filter(Boolean);
    if (sel.includes(k)) sel = sel.filter((q) => q !== k); else { if (sel.length >= ev.size) sel.shift(); sel.push(k); }
    m[s] = Array.from({ length: ev.size }, (_, i) => sel[i] || '');
    setMatch(ME, m); return;
  }
  const id = b.dataset.m; if (!id) return;
  const ev = evOf(id); if (!ev) return;
  const m = { ...blank(ev), ...cur(id) };
  if (b.dataset.hole != null) {
    const i = +b.dataset.hole, order = [null, 'USA', 'TIE', 'EUR'];
    m.holes = Array.from({ length: ev.holes || 9 }, (_, j) => m.holes?.[j] ?? null);
    m.holes[i] = order[(order.indexOf(m.holes[i] ?? null) + 1) % order.length];
    m.winner = golf(m.holes, ev.holes || 9).winner;
  } else if (b.dataset.sc) {
    const s = b.dataset.sc; m.score = { usa: 0, eur: 0, ...(m.score || {}) };
    m.score[s] = Math.max(0, (m.score[s] || 0) + +b.dataset.d);
    if (!m.winner && ev.to) { if (m.score.usa >= ev.to && m.score.usa > m.score.eur) m.winner = 'USA'; else if (m.score.eur >= ev.to && m.score.eur > m.score.usa) m.winner = 'EUR'; }
  } else if (b.dataset.win) {
    m.winner = m.winner === b.dataset.win ? null : b.dataset.win;
  } else if (b.hasAttribute('data-clear')) {
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tap again to clear'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = 'Clear this match'; } }, 3000); return; }
    setMatch(id, null); return;
  } else return;
  setMatch(id, m);
});
// ---------- start ----------
(async () => {
  await load();
  if (!S.list.length) { document.getElementById('rcBody').innerHTML ||= '<p class="rc-empty">No Ryder Cup yet.</p>'; return; }
  S.year = pickYear();
  S.updated = Date.parse(S.years[S.year].updated_at) || null;
  const h = location.hash.slice(1); if (['matches', 'players', 'all'].includes(h)) S.view = h;
  draw();
  root.classList.add('ready');
  // localhost only: ?editor shows the scorekeeper tools (saves still need a real scorekeeper)
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('editor')) { S.editor = true; S.me = { key: 'schilling', is_commish: true }; draw(); }
  S.me = (await currentMember()) || S.me;
  if (S.me) {
    const { data } = await sb.rpc('is_ryder_editor');
    S.editor = S.editor || !!data;
    if (S.editor) draw();
  }
  // live: any change to any year (a scorekeeper on another phone) redraws, unless it's our own save echoing back
  sb.channel('ryder').on('postgres_changes', { event: '*', schema: 'public', table: 'ryder_years' }, async ({ new: r }) => {
    if (!r?.year) { await load(); draw(); return; }
    if (S.saving && r.updated_by === S.me?.key) return;
    S.years[r.year] = r; S.list = Object.keys(S.years).map(Number).sort((a, b) => a - b);
    if (r.year === S.year) S.updated = Date.parse(r.updated_at) || Date.now();
    draw(); if (mdlg.open && r.year === S.year) drawMatchEd();
  }).subscribe();
  setInterval(() => { if (S.year) drawBoard(); }, 60000);
})();
