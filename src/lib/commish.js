// The Commissioner tab in Settings (commish only; the database refuses anyone else's changes too).
// Manual overrides for what the site / the bot worked out:
//   Dot Pot     change a settled week's dot: who got it, the player, the points (table dot_overrides,
//               migration 024). 440-data pull_overrides.py copies them into dot-overrides.json and the
//               data scripts lay them over bank-ledger.json, so the Dot Pot and the bank both follow.
//               Undo = delete the fix; the bot's pick (still in the ledger) comes back.
//   Squid Game  what the scores can't decide (Constitution > Squid Game (vii) Commissioner Authority):
//               tie-breaks and double picks ("Needs you"), set a duel for any week, send a team out.
//   Scoring     the Constitution's scoring tables (Article 3, Section 4): change a value, add or take
//               away a row; saved in league_settings 'scoring' (migration 027), shown on /constitution/.
//               "Go back to the agreed tables" deletes it.
//   Constitution text  the words of every article (src/lib/constitution-text.js): one row per changed
//               part in league_settings 'constitution:<part>'; the page shows them at once and the next
//               build bakes them in (the Football Gods read them from then on). "Go back" deletes the row.
//   Analytics   the site's own visit counts (src/lib/analytics.js, migration 039), first tile; drawn when it opens.
//   Inbox       messages from the footer's mail icon + the weekly update drafts Claude writes (src/lib/commish-inbox.js,
//               migration 066); first tile, #inbox opens it.
//   Party Song  the Champions page's "Let's party" song (src/lib/party-song.js, league_settings 'party-song').
//   Dues        a calculator (src/lib/dues-calc.js): prizes in, dues per team out; sliders split the playoff pool.
import { opened } from './notices.js';
import { sb, currentMember } from './supabase.js';
import { loadSquid } from './squid.js';
import { DATA_URL } from '../data/pages.js';
import { DOT_POT } from '../data/league.js';
import ledgerBuilt from '../data/live/bank-ledger.json';
import { SCORING, loadScoring } from './scoring.js';
import { CONSTITUTION } from '../data/constitution.js';
import { drawDues } from './dues-calc.js';
import { EDIT_PREFIX, FORMAT, htmlToText, loadEdits, sectionKey } from './constitution-text.js';
import { I_MARK } from './info-mark.js';
import { startAnalytics } from './analytics.js';
import { drawInbox } from './commish-inbox.js';
import { drawPartySong } from './party-song.js';

const RAW = 'https://raw.githubusercontent.com/mykal792/440-data/main/';
const POS = DOT_POT.positions;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DROP = '<svg class="cm-drop" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="#c4c4c4"/></svg>';


let root, started = false;

// The sections sit behind a grid of tiles (owner's commish icons, src/components/icons/commish/, drawn into
// <template id="cmIcons"> by settings.astro). One section open at a time; which one is kept on this device
// (localStorage `cm-tile`). Tap the open tile, or the section's title, to close it.
const TILES = [
  ['inbox', 'cmInbox', 'Inbox', 'inbox'], ['an', 'cmAn', 'Analytics', 'analytics'], ['dots', 'cmDots', 'Dot Pot', 'dot-pot'], ['squid', 'cmSquid', 'Squid Game', 'squid-game'],
  ['score', 'cmScore', 'Scoring', 'scoring'], ['text', 'cmText', 'Constitution', 'constitution'], ['ai', 'cmAi', 'FB Gods', 'football-gods'],
  ['dues', 'cmDues', 'Dues Calc', 'dues'], ['party', 'cmParty', 'Party Song', 'party-song'],
];
let CUR = (() => { try { return localStorage.getItem('cm-tile') || null; } catch { return null; } })();
if (location.hash === '#analytics') CUR = 'an';
if (location.hash === '#inbox') CUR = 'inbox';
const OPEN = new Proxy({}, { get: (_, k) => k === CUR });
const fold = (key, title, note) => `<button type="button" class="cm-fold" data-fold="${key}" aria-expanded="${!!OPEN[key]}" aria-controls="cmb-${key}" aria-label="Close ${title.replace(/<[^>]*>/g, '')}">
  <h2 class="cm-h2">${title}</h2><span class="cm-note">${note}</span><span class="cm-x" aria-hidden="true"></span></button>`;
const body = (key, html) => `<div class="cm-body" id="cmb-${key}"${OPEN[key] ? '' : ' hidden'}>${html}</div>`;
const tilesHtml = () => {
  const art = {};
  document.getElementById('cmIcons')?.content.querySelectorAll('[data-i]').forEach((el) => { art[el.dataset.i] = el.innerHTML; });
  return `<nav class="cm-tiles" aria-label="Commissioner tools">${TILES.map(([k, , name, i]) => `<button type="button" class="cm-tile" data-tile="${k}" aria-pressed="${k === CUR}" aria-controls="cmb-${k}">
    <span class="cm-tbox">${art[i] || ''}<b class="cm-tn" hidden></b></span><span class="cm-tl">${name}</span></button>`).join('')}</nav>`;
};
// open one section (or none): the tile stays pressed, the card shows under the grid
function pick(k, scroll) {
  CUR = CUR === k ? null : k;
  try { CUR ? localStorage.setItem('cm-tile', CUR) : localStorage.removeItem('cm-tile'); } catch {}
  for (const [key, id] of TILES) {
    const on = key === CUR, card = document.getElementById(id);
    root.querySelector(`[data-tile="${key}"]`)?.setAttribute('aria-pressed', on);
    if (!card) continue;
    card.classList.toggle('cm-cur', on);
    const b = document.getElementById(`cmb-${key}`); if (b) b.hidden = !on;
    card.querySelector('.cm-fold')?.setAttribute('aria-expanded', on);
  }
  if (CUR === 'inbox') opened({ inbox: true });
  if (CUR === 'an') startAnalytics(document.getElementById('an'));
  const card = CUR && document.getElementById(TILES.find((t) => t[0] === CUR)[1]);
  if (card && scroll) {
    const r = card.getBoundingClientRect();
    if (r.top > innerHeight - 160) scrollTo({ top: scrollY + r.top - 140, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
}
// a tile shows a count when its section needs the commish (Squid Game picks / tie-breaks)
function badges() {
  for (const [k, id] of TILES) {
    const t = root.querySelector(`[data-tile="${k}"] .cm-tn`); if (!t) continue;
    const n = k === 'squid' ? parseInt(document.getElementById(id)?.querySelector('.cm-fold .cm-nfix')?.textContent, 10) : k === 'inbox' ? +(document.getElementById(id)?.dataset.n || 0) : 0;
    const v = n > 9 ? '9+' : String(n || '');
    if (t.hidden !== !n) t.hidden = !n;
    if (t.textContent !== v) t.textContent = v;   // only when it changes: this runs from a MutationObserver
  }
}

// faces + names, drawn at build time into <template id="cmFaces"> (settings.astro)
const FACES = {}, NAMES = {};
let faceN = 0;
function readFaces() {
  document.getElementById('cmFaces')?.content.querySelectorAll('[data-k]').forEach((el) => { FACES[el.dataset.k] = el.innerHTML; NAMES[el.dataset.k] = el.dataset.n; });
}
// each copy of a face gets its own ids (a clipPath id shared with a hidden copy breaks it)
const face = (k, cls = 'cm-av') => {
  const svg = FACES[k]; const n = ++faceN;
  if (!svg) return `<span class="${cls} cm-ini">${esc(String(NAMES[k] || k).slice(0, 2))}</span>`;
  return `<span class="${cls}">${svg.replace(/id="([^"]+)"/g, `id="f${n}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#f${n}-$1)`).replace(/href="#([^"]+)"/g, `href="#f${n}-$1"`)}</span>`;
};
const nm = (k) => NAMES[k] || String(k || '').toUpperCase();
const say = (el, text, bad) => { if (!el) return; el.textContent = text; el.classList.toggle('bad', !!bad); clearTimeout(el._t); if (!bad) el._t = setTimeout(() => { el.textContent = ''; }, 4000); };

export async function startCommish() {
  root = document.getElementById('cm');
  if (!root || started) return;
  started = true;
  readFaces();
  root.innerHTML = '<p class="cm-no">Loading…</p>';
  const me = await currentMember().catch(() => null);
  if (!me?.is_commish) { root.innerHTML = '<p class="cm-no">This part is for the commissioner.</p>'; started = false; return; }
  root.innerHTML = `${tilesHtml()}<section class="cm-card cm-ib" id="cmInbox"><p class="cm-no">Loading the inbox…</p></section><section class="cm-card cm-an" id="cmAn">${fold('an', 'Analytics', '<span id="cmAnNote">Visits, pages, map</span>')}${body('an', `<div id="an" data-base="${esc(document.getElementById('st')?.dataset.base || '')}"></div>`)}</section>
    <section class="cm-card" id="cmDots"><p class="cm-no">Loading the Dot Pot…</p></section>
    <section class="cm-card" id="cmSquid"><p class="cm-no">Loading the Squid Game…</p></section>
    <section class="cm-card" id="cmScore"><p class="cm-no">Loading the scoring…</p></section>
    <section class="cm-card" id="cmText"><p class="cm-no">Loading the Constitution…</p></section>
    <section class="cm-card" id="cmAi"><p class="cm-no">Loading the Football Gods…</p></section>
    <section class="cm-card" id="cmDues"></section>
    <section class="cm-card" id="cmParty"><p class="cm-no">Loading the party song…</p></section>`;
  { const c = CUR; CUR = null; pick(c); }
  new MutationObserver(badges).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-n'] });
  if (!root.dataset.wired) {
    root.dataset.wired = '1';
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('input', onInput);
  }
  root.addEventListener('an-totals', (e) => { const n = document.getElementById('cmAnNote'), d = e.detail; if (n && d) n.textContent = `${d.now ? `${d.now} on now · ` : ''}${(d.totals?.visitors || 0).toLocaleString()} visitors, ${d.days ? `${d.days} days` : 'all time'}`; });
  drawInbox(document.getElementById('cmInbox'), fold, body).catch(() => {});
  loadDots();
  loadSq();
  loadScore();
  loadText();
  loadAi();
  drawDues(document.getElementById('cmDues'), fold, body);
  drawPartySong(document.getElementById('cmParty'), sb, fold, body);
}

/* ------------------------------------------------------------------ Dot Pot */
const D = { season: 0, weeks: [], orig: {}, fix: {}, cands: {}, week: 0, open: null, dbOk: true, sel: null };

function fromLedger(ledger) {
  const season = Math.max(...Object.keys(ledger).filter((k) => /^\d{4}$/.test(k)).map(Number));
  const orig = {};
  for (const [w, e] of Object.entries(ledger[season] || {})) {
    if (!/^\d+$/.test(w) || !e?.dots) continue;
    orig[+w] = Object.fromEntries(POS.map((p) => {
      const c = e.dots[p]; if (!c) return [p, null];
      const ms = (Array.isArray(c.managers) ? c.managers : [c.manager ?? c]).filter(Boolean).map((x) => String(x).toLowerCase());
      return [p, { managers: ms, player: c.detail || '', points: c.value !== undefined && c.value !== '' ? Number(c.value) : null }];
    }));
  }
  return { season, orig };
}

async function loadDots() {
  const fresh = await fetch(`${RAW}bank-ledger.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Object.assign(D, fromLedger(fresh || ledgerBuilt));
  D.weeks = Object.keys(D.orig).map(Number).sort((a, b) => a - b);
  const { data, error } = await sb.from('dot_overrides').select('week, pos, managers, player, points').eq('season', D.season);
  D.dbOk = !error;
  D.fix = {};
  for (const o of data || []) (D.fix[o.week] ||= {})[o.pos] = { managers: o.managers, player: o.player, points: o.points == null ? null : Number(o.points) };
  if (!D.week || !D.weeks.includes(D.week)) D.week = D.weeks.at(-1) || 0;
  drawDots();
  loadCands(D.week);
}

// that week's starters at each position, best first (440-data docs/weeks/w<N>.json)
async function loadCands(w) {
  if (!w || D.cands[w]) return;
  D.cands[w] = 'loading';
  const j = await fetch(`${DATA_URL}weeks/w${w}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  D.cands[w] = j?.top_players || [];
  if (D.week === w && D.open) drawDots();
}

const fmt = (n) => (n == null || Number.isNaN(n) ? '' : Number(n).toFixed(2));
const winLine = (c) => (c ? `${esc(c.player || '—')}${c.points != null ? ` <span class="cm-pts">${fmt(c.points)}</span>` : ''}` : 'Not settled');

function drawDots() {
  const box = document.getElementById('cmDots');
  const w = D.week, i = D.weeks.indexOf(w);
  const nFix = Object.values(D.fix).reduce((a, f) => a + Object.keys(f).length, 0);
  box.innerHTML = fold('dots', 'Dot Pot', nFix ? `<span class="cm-nfix">${nFix} fix${nFix > 1 ? 'es' : ''}</span>` : `Through Week ${D.weeks.at(-1) || '—'}`) + body('dots', `
    <div class="cm-hd">
      <button class="ib" type="button" aria-expanded="false" aria-controls="cmDotsHow" aria-label="How Dot Pot fixes work">${I_MARK}</button>
      <span class="cm-step">
        <button type="button" class="cm-go" data-dw="-1" aria-label="Earlier week"${i > 0 ? '' : ' disabled'}>${DROP}</button>
        <b class="cm-wk">Week ${w || '—'}</b>
        <button type="button" class="cm-go nx" data-dw="1" aria-label="Later week"${i < D.weeks.length - 1 ? '' : ' disabled'}>${DROP}</button>
      </span>
    </div>
    <div class="ib-box" id="cmDotsHow" hidden>
      <p>Tap Change on a dot to give it to someone else: pick one of that week's top scorers, or choose the team and type the player and points. Pick two teams for a tie (they split the $${DOT_POT.dotValue}).</p>
      <p>The Dot Pot page and everyone's bank catch up within about 30 minutes. Undo puts back what the bot had.</p>
      <p>Only settled weeks are here. A week settles itself once its games are final.</p>
    </div>
    ${D.dbOk ? '' : '<p class="cm-warn">The database update for this (024) hasn\'t been run yet, so a fix can\'t be saved. Run it from GitHub: Actions, Database update, apply.</p>'}
    <p class="cm-sub">Who got each dot. Tap Change to give one to someone else.</p>
    <div class="cmd-list">${POS.map((p) => dotRow(w, p)).join('')}</div>`);
}

function dotRow(w, p) {
  const o = D.orig[w]?.[p], f = D.fix[w]?.[p], c = f || o, open = D.open === p;
  const ms = c?.managers || [];
  return `<div class="cmd-row${open ? ' open' : ''}${f ? ' fixed' : ''}" data-pos="${p}">
    <span class="cm-posc">${p}</span>
    <span class="cmd-faces">${ms.length ? ms.map((k) => face(k)).join('') : '<span class="cm-av cm-blank"></span>'}</span>
    <span class="cmd-who"><b>${ms.map((k) => esc(nm(k))).join(' + ') || '—'}</b><small>${winLine(c)}</small></span>
    ${f ? '<span class="cm-tag">Fixed</span>' : ''}
    <button type="button" class="cm-btn cmd-open" data-open="${p}" aria-expanded="${open}">${open ? 'Close' : 'Change'} ${DROP}</button>
  </div>${open ? editPanel(w, p, o, f) : ''}`;
}

function editPanel(w, p, o, f) {
  const sel = D.sel;
  const list = Array.isArray(D.cands[w]) ? D.cands[w].filter((x) => x.position === p).sort((a, b) => b.points - a.points).slice(0, 5) : null;
  const cand = list == null ? '<p class="cm-sub">Loading that week\'s players…</p>'
    : !list.length ? '<p class="cm-sub">No player list saved for this week. Enter it below.</p>'
    : `<div class="cmd-cands">${list.map((x) => {
        const k = String(x.manager || '').toLowerCase();
        const on = sel.player === x.name && sel.managers.length === 1 && sel.managers[0] === k;
        return `<button type="button" class="cmd-cand${on ? ' on' : ''}" aria-pressed="${on}" data-cand='${esc(JSON.stringify({ k, n: x.name, p: x.points }))}'>
          ${face(k, 'cm-av sm')}<b>${esc(nm(k))}</b><span>${esc(x.name)}</span><span class="cm-pts">${fmt(x.points)}</span></button>`;
      }).join('')}</div>`;
  return `<form class="cmd-edit" data-pos="${p}">
    <p class="cm-lbl">Top ${p}s in Week ${w}</p>
    ${cand}
    <p class="cm-lbl">Who gets the dot <span>Pick two for a tie</span></p>
    <div class="cmd-mgrs" data-even="128">${Object.keys(NAMES).map((k) => {
      const on = sel.managers.includes(k);
      return `<button type="button" class="cmd-mgr${on ? ' on' : ''}" aria-pressed="${on}" data-mgr="${k}">${face(k, 'cm-av sm')}<span>${esc(nm(k))}</span></button>`;
    }).join('')}</div>
    <div class="cmd-fields">
      <label><span class="cm-lbl">Player</span><input name="player" value="${esc(sel.player)}" autocomplete="off" placeholder="Player's name"></label>
      <label class="pts"><span class="cm-lbl">Points</span><input name="points" type="number" step="0.01" inputmode="decimal" value="${sel.points == null || sel.points === '' ? '' : esc(typeof sel.points === 'number' ? fmt(sel.points) : sel.points)}" placeholder="0.00"></label>
    </div>
    <div class="cm-act">
      <button class="cm-btn dark" type="submit"${D.dbOk ? '' : ' disabled'}>Save fix</button>
      ${f ? `<button class="cm-btn" type="button" data-undo="${p}">Undo fix</button>` : ''}
      <span class="cm-msg" aria-live="polite"></span>
    </div>
    ${f && o ? `<p class="cm-was">The bot had ${o.managers.map((k) => esc(nm(k))).join(' + ')}, ${esc(o.player)}${o.points != null ? `, ${fmt(o.points)}` : ''}.</p>` : ''}
  </form>`;
}

function openDot(p) {
  if (D.open === p) { D.open = null; drawDots(); return; }
  const c = D.fix[D.week]?.[p] || D.orig[D.week]?.[p];
  D.open = p;
  D.sel = { managers: [...(c?.managers || [])], player: c?.player || '', points: c?.points ?? null };
  drawDots();
  loadCands(D.week);
}

async function saveDot(form) {
  const p = form.dataset.pos, msg = form.querySelector('.cm-msg');
  const player = form.player.value.trim(), pts = form.points.value === '' ? null : Number(form.points.value);
  if (!D.sel.managers.length) return say(msg, 'Pick who gets the dot.', true);
  if (!player) return say(msg, "Type the player's name.", true);
  if (pts != null && Number.isNaN(pts)) return say(msg, 'Points should be a number.', true);
  const row = { season: D.season, week: D.week, pos: p, managers: D.sel.managers, player, points: pts, updated_at: new Date().toISOString() };
  const { error } = await sb.from('dot_overrides').upsert(row, { onConflict: 'season,week,pos' });
  if (error) return say(msg, "Couldn't save: " + error.message, true);
  (D.fix[D.week] ||= {})[p] = { managers: row.managers, player, points: pts };
  D.open = null; drawDots();
  flash(p, 'Saved. The Dot Pot catches up within about 30 minutes.');
}
async function undoDot(p) {
  const { error } = await sb.from('dot_overrides').delete().eq('season', D.season).eq('week', D.week).eq('pos', p);
  const msg = document.querySelector('#cmDots .cmd-edit .cm-msg');
  if (error) return say(msg, "Couldn't undo: " + error.message, true);
  delete D.fix[D.week]?.[p];
  D.open = null; drawDots();
  flash(p, "Undone. Back to the bot's pick within about 30 minutes.");
}
function flash(p, text) {
  const row = document.querySelector(`#cmDots .cmd-row[data-pos="${p}"]`); if (!row) return;
  const n = document.createElement('p'); n.className = 'cm-flash'; n.textContent = text; row.after(n);
  setTimeout(() => n.remove(), 5000);
}

/* --------------------------------------------------------------- Squid Game */
let S = null, RULINGS = [], DUELS = [], sqDbOk = true;

async function loadSq() {
  try { S = await loadSquid(); } catch (e) { document.getElementById('cmSquid').innerHTML = `<p class="cm-no">Couldn't load the Squid Game (${esc(e.message)}).</p>`; return; }
  const [d, r] = await Promise.all([
    sb.from('squid_duels').select('*').eq('season', S.season).order('week'),
    sb.from('squid_rulings').select('*').eq('season', S.season).order('created_at'),
  ]);
  DUELS = d.data || []; RULINGS = r.data || []; sqDbOk = !d.error;
  drawSq();
}
const sqName = (id) => S.players.find((p) => p.id === id)?.name || nm(id);
const opt = (id, sel) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(sqName(id))}</option>`;
const weekOpts = (sel, to) => Array.from({ length: to }, (_, i) => i + 1).map((w) => `<option value="${w}"${w === sel ? ' selected' : ''}>Week ${w}</option>`).join('');

function drawSq() {
  const R = S.run, act = R.active, out = R.eliminated.map((e) => e.id);
  const all = S.players.map((p) => p.id);
  const lastWk = Math.max(R.finalWeek || 0, S.week || 0, 14);
  const todo = [];
  R.picks.forEach((p) => todo.push(`<li><p><b>${esc(sqName(p.challenger))}</b> owes a duel pick for Week ${p.forWeek}. He can pick on the Squid Game page, or set it below.</p></li>`));
  R.choices.forEach((c) => todo.push(`<li><p><b>${esc(sqName(c.challenged))}</b> was picked by ${c.challengers.map((x) => esc(sqName(x))).join(' and ')} for Week ${c.week} and has to choose one.</p>
    <div class="cm-btns">${c.challengers.map((x) => `<button type="button" class="cm-btn" data-take="${x}" data-week="${c.week}">Take ${esc(sqName(x))}</button>`).join('')}</div></li>`));
  R.ties.forEach((t) => todo.push(`<li><p><b>Tie</b>, ${esc(t.context)}: ${t.ids.map((x) => esc(sqName(x))).join(' and ')}. Who won Rock Paper Scissors?</p>
    <div class="cm-btns">${t.ids.map((x) => `<button type="button" class="cm-btn" data-tie="${t.key}" data-who="${x}">${esc(sqName(x))}</button>`).join('')}</div></li>`));
  const phase = R.champion ? `Champion: ${esc(sqName(R.champion))}` : `Week ${S.week} · ${act.length} left · final in Week ${R.finalWeek}`;
  const outRulings = RULINGS.filter((r) => r.key.startsWith('out-'));
  const tieRulings = RULINGS.filter((r) => !r.key.startsWith('out-'));
  const pickWeek = R.picks[0]?.forWeek || S.week;

  document.getElementById('cmSquid').innerHTML = fold('squid', `Squid Game ${S.season}`, todo.length ? `<span class="cm-nfix">${todo.length} need${todo.length > 1 ? '' : 's'} you</span>` : phase) + body('squid', `
    ${sqDbOk ? '' : '<p class="cm-warn">The Squid Game database update (023) hasn\'t been run yet, so nothing here can be saved. Run it from GitHub: Actions, Database update, apply.</p>'}

    <h3 class="cm-h3">Needs you</h3>
    ${todo.length ? `<ul class="cm-todo">${todo.join('')}</ul>` : '<p class="cm-sub">Nothing right now. Tokens and the low score settle themselves from the final scores.</p>'}

    <h3 class="cm-h3">Set a duel</h3>
    <p class="cm-sub">For a pick texted to you, or to fix one. Everyone gets the "selected" notice.</p>
    <form class="cm-form" id="cmDuel">
      <label><span class="cm-lbl">Week</span><select name="w">${weekOpts(pickWeek, lastWk)}</select></label>
      <label><span class="cm-lbl">Challenger</span><select name="c">${(out.length ? [...out, ...act] : all).map((x) => opt(x, R.picks[0]?.challenger)).join('')}</select></label>
      <label><span class="cm-lbl">Challenges</span><select name="d">${[...act, ...out].map((x) => opt(x)).join('')}</select></label>
      <button class="cm-btn dark"${sqDbOk ? '' : ' disabled'}>Save duel</button>
      <span class="cm-msg" aria-live="polite"></span>
    </form>
    ${DUELS.length ? `<ul class="cm-rows">${DUELS.map((d) => `<li><span class="cm-wkc">${d.week}</span><span class="cm-line"><b>${esc(sqName(d.challenger))}</b> challenges <b>${esc(sqName(d.challenged))}</b>${d.declined ? ' <i>(declined, picking again)</i>' : ''}</span>
      <button type="button" class="cm-btn sm" data-del-duel="${d.id}">Remove</button></li>`).join('')}</ul>` : ''}

    <h3 class="cm-h3">Send a team out</h3>
    <p class="cm-sub">Overrides that week's elimination: this team goes out instead of the low score.</p>
    <form class="cm-form" id="cmOut">
      <label><span class="cm-lbl">Week</span><select name="w">${weekOpts(S.week, lastWk)}</select></label>
      <label><span class="cm-lbl">Out</span><select name="who">${[...act, ...out].map((x) => opt(x)).join('')}</select></label>
      <label class="wide"><span class="cm-lbl">Note</span><input name="note" placeholder="Why (only you see it)"></label>
      <button class="cm-btn dark"${sqDbOk ? '' : ' disabled'}>Save</button>
      <span class="cm-msg" aria-live="polite"></span>
    </form>
    ${outRulings.length || tieRulings.length ? `<ul class="cm-rows">${outRulings.map((r) => `<li><span class="cm-wkc">${r.key.slice(4)}</span><span class="cm-line"><b>${esc(sqName(r.winner))}</b> goes out${r.note ? ` <i>${esc(r.note)}</i>` : ''}</span>
      <button type="button" class="cm-btn sm" data-del-rule="${esc(r.key)}">Remove</button></li>`).join('')}
      ${tieRulings.map((r) => `<li><span class="cm-wkc">${esc((r.key.match(/\d+/) || ['·'])[0])}</span><span class="cm-line"><b>${esc(sqName(r.winner))}</b> won the tie-break</span>
      <button type="button" class="cm-btn sm" data-del-rule="${esc(r.key)}">Remove</button></li>`).join('')}</ul>` : ''}`);
}

/* ------------------------------------------------------------------ Scoring */
const SC = { tables: null, saved: false, dirty: false, at: null };
const clone = (x) => JSON.parse(JSON.stringify(x));
async function loadScore() {
  const saved = await loadScoring(sb);
  SC.tables = clone(saved || SCORING); SC.saved = !!saved; SC.dirty = false;
  drawScore();
}
function drawScore() {
  const box = document.getElementById('cmScore'); if (!box) return;
  box.innerHTML = fold('score', 'Scoring', SC.saved ? '<span class="cm-nfix">Changed</span>' : 'As agreed in August') + body('score', `
    <p class="cm-sub">The tables in the Constitution (Article 3, Section 4). Values read like "6 points", "-2 points" or "25 yards per point". Changes show on the Constitution page right away; Yahoo's own scoring is still set on Yahoo.</p>
    <form class="cm-form cm-score" id="cmScoreF">
      ${SC.tables.map((t, ti) => `<fieldset class="cm-st">
        <legend class="cm-h3">${esc(t.title)}</legend>
        ${t.rows.map(([what, v], ri) => `<div class="cm-sr">
          <input name="w" data-t="${ti}" data-r="${ri}" data-c="0" value="${esc(what)}" aria-label="${esc(t.title)} row ${ri + 1}" maxlength="60">
          <input name="v" data-t="${ti}" data-r="${ri}" data-c="1" value="${esc(v)}" aria-label="Value" maxlength="30" class="cm-sv">
          <button type="button" class="cm-btn sm" data-sdel="${ti}:${ri}" aria-label="Take away this row">Remove</button></div>`).join('')}
        <button type="button" class="cm-btn sm" data-sadd="${ti}">Add a row</button>
      </fieldset>`).join('')}
      <div class="cm-btns">
        <button class="cm-btn dark"${SC.dirty ? '' : ' disabled'}>Save scoring</button>
        ${SC.saved ? '<button type="button" class="cm-btn" data-sreset>Go back to the agreed tables</button>' : ''}
        <span class="cm-msg" aria-live="polite"></span>
      </div>
    </form>
    `);
}
async function saveScore(msg) {
  const tables = SC.tables.map((t) => ({ ...t, rows: t.rows.map(([a, b]) => [a.trim(), b.trim()]).filter(([a, b]) => a && b) }));
  const { error } = await sb.rpc('set_league_setting', { k: 'scoring', val: tables });
  if (error) return say(msg, "Didn't save: " + error.message, true);
  SC.tables = tables; SC.saved = true; SC.dirty = false; drawScore();
  say(document.querySelector('#cmScoreF .cm-msg'), 'Saved. The Constitution shows the new values.');
}

/* ------------------------------------------------------------------ Constitution text */
// parts: the preamble + every section that has words, in page order; the original words come from
// src/data/constitution.js, the saved ones from league_settings
const PARTS = [
  { key: 'preamble', art: 'preamble', label: 'Preamble', h: '', text: htmlToText(CONSTITUTION.preamble) },
  ...CONSTITUTION.articles.flatMap((a) => a.sections.map((s, i) => ({ s, i })).filter(({ s }) => s.html).map(({ s, i }, j) => ({
    key: sectionKey(a, i), art: a.id, label: `Article ${a.n}: ${a.title}`, h: s.h || '', text: htmlToText(s.html), n: j + 1,
  }))),
];
const ARTS = [...new Map(PARTS.map((p) => [p.art, p.label])).entries()];
const TX = { edits: {}, art: 'preamble' };
async function loadText() { TX.edits = await loadEdits(sb); drawText(); }
const rowsFor = (t) => Math.min(30, Math.max(4, Math.ceil(t.length / 70) + t.split('\n').length));
function drawText() {
  const box = document.getElementById('cmText'); if (!box) return;
  const nEd = Object.keys(TX.edits).length;
  const parts = PARTS.filter((p) => p.art === TX.art);
  box.innerHTML = fold('text', 'Constitution text', nEd ? `<span class="cm-nfix">${nEd} changed</span>` : 'As agreed in August') + body('text', `
    <div class="cm-hd">
      <select id="cmTextArt" aria-label="Which article">${ARTS.map(([k, l]) => `<option value="${k}"${k === TX.art ? ' selected' : ''}>${esc(l)}${PARTS.some((p) => p.art === k && TX.edits[p.key]) ? ' (changed)' : ''}</option>`).join('')}</select>
      <button class="ib" type="button" aria-expanded="false" aria-controls="cmTextHow" aria-label="How to write the words">${I_MARK}</button>
    </div>
    <div class="ib-box" id="cmTextHow" hidden>
      <p>Change the words, then Save. The Constitution page shows them right away; the Football Gods read them after the next site update (about 30 minutes). The scoring tables and the Weekly Bonus list have their own boxes.</p>
      <dl class="cm-fmt">${FORMAT.map(([k, v]) => `<div><dt><code>${esc(k)}</code></dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </div>
    ${parts.map((p) => { const e = TX.edits[p.key]; const text = e?.text ?? p.text; const h = e?.h ?? p.h; return `
    <form class="cm-tx" data-tkey="${p.key}">
      ${p.h ? `<label class="cm-lbl">Heading<input name="h" value="${esc(h)}" maxlength="120"></label>` : `<span class="cm-lbl">${p.key === 'preamble' ? 'Preamble' : `Part ${p.n}`}</span>`}
      ${p.h ? '<span class="cm-lbl">Words</span>' : ''}
      <textarea name="text" rows="${rowsFor(text)}" spellcheck="true" aria-label="${esc(p.h || p.label)}">${esc(text)}</textarea>
      <div class="cm-btns">
        <button class="cm-btn dark" disabled>Save</button>
        ${e ? '<button type="button" class="cm-btn" data-treset>Go back to the agreed words</button>' : ''}
        <span class="cm-msg" aria-live="polite"></span>
      </div>
    </form>`; }).join('')}
  `);
}
async function saveText(form) {
  const k = form.dataset.tkey, p = PARTS.find((x) => x.key === k), msg = form.querySelector('.cm-msg');
  const text = form.text.value.replace(/\r/g, '').trim(), h = (form.h?.value || '').trim();
  if (!text) return say(msg, "The words can't be empty.", true);
  const same = text === p.text.trim() && (!p.h || h === p.h);
  const { error } = await sb.rpc('set_league_setting', { k: EDIT_PREFIX + k, val: same ? null : { text, ...(p.h ? { h: h || p.h } : {}) } });
  if (error) return say(msg, "Didn't save: " + error.message, true);
  if (same) delete TX.edits[k]; else TX.edits[k] = { text, h };
  drawText();
  say(document.querySelector(`.cm-tx[data-tkey="${k}"] .cm-msg`), 'Saved. The Constitution page shows it now.');
}

/* ------------------------------------------------------------------ Football Gods */
// the league's monthly question pool (migration 029): its size, what's been asked this month and by whom
const AI = { pool: null };
async function loadAi() {
  const { data, error } = await sb.rpc('ai_pool');
  AI.pool = error ? null : data; AI.err = error?.message || '';
  drawAi();
}
function drawAi() {
  const box = document.getElementById('cmAi'); if (!box) return;
  const P = AI.pool;
  if (!P) { box.innerHTML = fold('ai', 'Football Gods', 'Not set up') + body('ai', `<p class="cm-sub">Run migration 029 (Database update &gt; apply) to start the league's monthly question pool.</p>`); return; }
  const left = Math.max(0, P.pool - P.used);
  const by = Object.entries(P.by || {}).sort((a, b) => b[1] - a[1]);
  box.innerHTML = fold('ai', 'Football Gods', `${left.toLocaleString()} of ${P.pool.toLocaleString()} left`) + body('ai', `
    <p class="cm-sub">Questions from the home bar and the Constitution box come out of one league pool each month. It fills back up on the 1st. About 5¢ to 35¢ a question.</p>
    <form class="cm-form" id="cmAiF">
      <label><span class="cm-lbl">Questions a month</span><input name="pool" type="number" min="0" max="100000" step="10" inputmode="numeric" value="${P.pool}"></label>
      <button class="cm-btn dark">Save</button>
      <span class="cm-msg" aria-live="polite"></span>
    </form>
    ${by.length ? `<ul class="cm-rows">${by.map(([k, n]) => `<li>${esc(FACE_NAME(k))}<span class="cm-note" style="margin-left:auto">${n} asked</span></li>`).join('')}</ul>` : '<p class="cm-sub">Nobody has asked this month yet.</p>'}`);
}
const FACE_NAME = (k) => String(k).charAt(0).toUpperCase() + String(k).slice(1);
async function saveAi(form, msg) {
  const n = Math.round(Number(new FormData(form).get('pool')));
  if (!(n >= 0)) return say(msg, 'Type a number.', true);
  const { error } = await sb.rpc('set_league_setting', { k: 'ai-monthly-pool', val: n });
  if (error) return say(msg, "Didn't save: " + error.message, true);
  await loadAi();
  say(document.querySelector('#cmAiF .cm-msg'), 'Saved.');
}

/* ------------------------------------------------------------------ events */
async function onClick(e) {
  if (e.target.closest('#an')) return;   // Analytics handles its own taps
  if (e.target.closest('#cmInbox') && !e.target.closest('.cm-fold, .cm-tile')) return;   // the inbox handles its own taps
  const ib = e.target.closest('.ib');
  if (ib) { const box = document.getElementById(ib.getAttribute('aria-controls')); const o = box.hidden; box.hidden = !o; ib.setAttribute('aria-expanded', o); return; }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tile) return pick(b.dataset.tile, true);
  if (b.dataset.fold) return pick(b.dataset.fold);
  // Dot Pot
  if (b.dataset.dw) { const i = D.weeks.indexOf(D.week) + +b.dataset.dw; if (D.weeks[i]) { D.week = D.weeks[i]; D.open = null; drawDots(); loadCands(D.week); } return; }
  if (b.dataset.open) return openDot(b.dataset.open);
  if (b.dataset.cand) { const c = JSON.parse(b.dataset.cand); D.sel = { managers: [c.k], player: c.n, points: c.p }; drawDots(); return; }
  if (b.dataset.mgr) {
    const f = b.closest('form'); D.sel.player = f.player.value; D.sel.points = f.points.value === '' ? null : f.points.value;
    const k = b.dataset.mgr, m = D.sel.managers;
    D.sel.managers = m.includes(k) ? m.filter((x) => x !== k) : [...m, k].slice(-4);
    drawDots(); return;
  }
  if (b.dataset.undo) return undoDot(b.dataset.undo);
  // Scoring
  if (b.dataset.sadd) { SC.tables[+b.dataset.sadd].rows.push(['', '']); SC.dirty = true; drawScore(); [...document.querySelectorAll(`#cmScoreF input[data-t="${b.dataset.sadd}"][data-c="0"]`)].at(-1)?.focus(); return; }
  if (b.dataset.sdel) { const [t, r] = b.dataset.sdel.split(':').map(Number); SC.tables[t].rows.splice(r, 1); SC.dirty = true; drawScore(); return; }
  if (b.hasAttribute('data-sreset')) {
    const { error } = await sb.rpc('set_league_setting', { k: 'scoring', val: null });
    if (error) { b.textContent = "Didn't save"; return; }
    return loadScore();
  }
  // Constitution text
  if (b.hasAttribute('data-treset')) {
    const k = b.closest('.cm-tx').dataset.tkey;
    const { error } = await sb.rpc('set_league_setting', { k: EDIT_PREFIX + k, val: null });
    if (error) { b.textContent = "Didn't save"; return; }
    delete TX.edits[k]; drawText(); return;
  }
  // Squid Game
  let error = null;
  if (b.dataset.tie) ({ error } = await sb.from('squid_rulings').upsert({ season: S.season, key: b.dataset.tie, winner: b.dataset.who, note: 'Rock Paper Scissors, best of 7' }));
  else if (b.dataset.take) ({ error } = await sb.rpc('squid_choose', { p_season: S.season, p_week: +b.dataset.week, p_challenger: b.dataset.take }));
  else if (b.dataset.delDuel) ({ error } = await sb.from('squid_duels').delete().eq('id', +b.dataset.delDuel));
  else if (b.dataset.delRule) ({ error } = await sb.from('squid_rulings').delete().eq('season', S.season).eq('key', b.dataset.delRule));
  else return;
  if (error) { b.textContent = "Didn't save"; return; }
  loadSq();
}
function onInput(e) {
  const tx = e.target.closest('.cm-tx');
  if (tx) { tx.querySelector('.cm-btn.dark').disabled = false; return; }
  if (e.target.id === 'cmTextArt') { TX.art = e.target.value; drawText(); return; }
  const si = e.target.closest('#cmScoreF input');
  if (si) {
    SC.tables[+si.dataset.t].rows[+si.dataset.r][+si.dataset.c] = si.value;
    if (!SC.dirty) { SC.dirty = true; document.querySelector('#cmScoreF .cm-btn.dark').disabled = false; }
    return;
  }
  const f = e.target.closest('.cmd-edit'); if (!f || !D.sel) return;
  if (e.target.name === 'player') D.sel.player = e.target.value;
  if (e.target.name === 'points') D.sel.points = e.target.value;
  // typing over a candidate's details: it's no longer that candidate
  f.querySelectorAll('.cmd-cand.on').forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
}
async function onSubmit(e) {
  e.preventDefault();
  const form = e.target, msg = form.querySelector('.cm-msg');
  if (form.classList.contains('cmd-edit')) return saveDot(form);
  if (form.id === 'cmScoreF') return saveScore(msg);
  if (form.id === 'cmAiF') return saveAi(form, msg);
  if (form.classList.contains('cm-tx')) return saveText(form);
  const f = new FormData(form);
  let error = null;
  if (form.id === 'cmDuel') {
    if (f.get('c') === f.get('d')) return say(msg, 'Pick two different teams.', true);
    ({ error } = await sb.rpc('squid_pick', { p_season: S.season, p_week: +f.get('w'), p_challenged: f.get('d'), p_challenger: f.get('c') }));
  } else if (form.id === 'cmOut') {
    ({ error } = await sb.from('squid_rulings').upsert({ season: S.season, key: `out-${+f.get('w')}`, winner: f.get('who'), note: f.get('note') || null }));
  } else return;
  if (error) return say(msg, "Didn't save: " + error.message, true);
  await loadSq();
  say(document.querySelector(`#${form.id} .cm-msg`), 'Saved.');
}

addEventListener('hashchange', () => { const k = { '#inbox': 'inbox', '#analytics': 'an' }[location.hash]; if (k && started && root && CUR !== k) pick(k, true); });
addEventListener('s4-auth', () => { if (started && root && !root.hidden) { started = false; startCommish(); } });
