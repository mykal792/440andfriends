// Texas Hold'em (/poker/): draws the league's live table and sends moves. Play chips only.
//
// The game itself runs in Supabase (migration 048). poker_load(tid) gives everything this member
// may see: seats, the hand (board so far, bets, whose turn, the clock), his own two cards, and
// everyone's cards at a showdown. Moves go through poker_act / poker_sit / poker_leave /
// poker_away / poker_rebuy. When a clock runs out or the next hand is due, every open page calls
// poker_tick(tid) and the first call does the work. Realtime on poker_tables (ver) reloads.
// /poker/?demo draws a made-up hand with no log in (screenshots, a look before the database is set up).
// /poker/?practice = the league's shared practice table (migration 095: prac_* = the same calls as poker_*, its own tables, play
// chips, NFL players run by the computer; anyone can sit in or take an NFL player's seat). SHARED is on.
// "Just me" there (?practice=solo), or logged out = the same table run in this browser (poker-practice.js). LOCAL is on.
import { madeCards } from './poker-hand.js';
import { I_MARK } from './info-mark.js';
import { sb, currentMember } from './supabase.js';
import * as snd from './poker-sound.js';
import { pokerIcs } from './poker-ics.js';
import { pokerRsvp, demoRsvps } from './poker-rsvp.js';
import { chipOf, chipFace, chipStackN } from './card-chips.js';
import { countUp, shown } from './count-up.js';
import { nightUp } from './poker-night.js';
import { tableTalk } from './table-talk.js';
import { DOOR, SOFA, leaveSheet, footGuard, footHtml } from './leave-table.js';
import { createCouch, couchBox, couchDoorHtml } from './slouch-couch.js';
import { peopleHtml, talkPeople } from './voice-people.js';
import { callHtml, callTap, facesBtn } from './call-bar.js';

const root = document.getElementById('pk');
const BASE = root.dataset.base;
const DATA = root.dataset.data || '';   // the 440-data site (NFL player library)
const TID = +root.dataset.table || 1;
const $ = (s) => root.querySelector(s);
const stage = $('#pkStage'), bar = $('#pkBar'), lbBox = $('#pkLb'), stBox = $('#pkStats');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
// chips are dollars, kept in cents: 2000 = $20, 10 = $0.10
const usd = (c) => { c = Math.round(Number(c || 0)); const d = Math.abs(c) / 100;
  return (c < 0 ? '−' : '') + '$' + d.toLocaleString('en-US', c % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); };
// seat tag = the move word only (the chip in front of the seat already shows the amount)
const lastLbl = (t) => ({ 'raise to': 'raise', 'small blind': 'SB', 'big blind': 'BB' })[String(t || '').replace(/ ?\d*$/, '')] ?? String(t || '').replace(/ ?\d*$/, '');
const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
const errMsg = (e) => (e?.message || 'Something went wrong. Try again.').replace(/^.*?ERROR:\s*/, '');
const DEMO = new URLSearchParams(location.search).has('demo');
const PRACTICE = !DEMO && new URLSearchParams(location.search).has('practice');
const DEMO_KEY = DEMO ? new URLSearchParams(location.search).get('demo') : null;
// the lobby (owner Dec 2026): /poker/ asks Practice or Live first; ?live = the live game (set-up screen when the table's empty, else the room)
let LIVE = !DEMO && !PRACTICE && (new URLSearchParams(location.search).has('live') || location.hash === '#bank');
let PR = null;           // the practice engine
let LOCAL = PRACTICE;    // practice in this browser only
let SHARED = false;      // the league's practice table can be reached (logged in, migration 095 in)
let PRACW = null;        // who's at the practice table now (prac_who), for the lobby
let VC = null, V = { on: false, muted: false, people: {} };   // voice chat (poker-voice.js) and what it last said
const RP = (fn) => (PRACTICE ? fn.replace(/^poker_/, 'prac_') : fn);      // which table a call goes to
let CAMS = null;         // video faces (table-cams.js; ?demo=video = video-test.js). Never let it stop a hand: calls go through cams()
const cams = (f, ...a) => { try { CAMS?.[f]?.(...a); } catch (e) { console.warn('video', e); } };
const camState = () => { try { const c = CAMS?.state?.(); return c && 'seat' in c ? c : null; } catch (e) { return null; } };      // the video test page has its own buttons
let VBUSY = false;         // joining the call
const isBot = (k) => /^bot/.test(k || '');

let S = null;            // the last poker_load()
let ME = null;           // member key
let NAMES = {};
let GONE = [];        // off the member list (members.active = false): kept in NAMES for old rows, left out of the pickers
let OFF = 0;             // server clock - this device's clock
let RAISE = null;        // the raise amount while the raise panel is open
let busy = false;
const nm = (k) => NAMES[k] || cap(k);
// a computer player's face: a little robot on the usual gray circle
const ROBOT = '<svg class="pk-bot" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#e4e4e4"/><path d="M50 16v10" stroke="#333" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="14" r="5" fill="#8aebc1"/><rect x="24" y="28" width="52" height="44" rx="12" fill="#333"/><circle cx="39" cy="47" r="7" fill="#8aebc1"/><circle cx="61" cy="47" r="7" fill="#8aebc1"/><rect x="38" y="60" width="24" height="5" rx="2.5" fill="#bababa"/><rect x="17" y="42" width="7" height="14" rx="3" fill="#333"/><rect x="76" y="42" width="7" height="14" rx="3" fill="#333"/><path d="M34 72h32v10a16 16 0 0 1-32 0z" fill="#333"/></svg>';
const vCls = (k) => { const v = V.people[k]; return v?.talk && !v.muted ? ' vt' : ''; };   // voice shows on a seat only as the talking ring
let BOTHEAD = {};        // practice: bot key -> his head alone (a blob url, headOf)
let BOTFACE = {};        // practice: bot key -> NFL player library file (440-data nfl-players/)
const face = (k) => isBot(k)
  ? (BOTHEAD[k] ? `<span class="pk-nfl hd"><img src="${BOTHEAD[k]}" alt="" draggable="false"></span>`
    : BOTFACE[k] ? `<span class="pk-nfl"><img src="${DATA}nfl-players/${esc(BOTFACE[k])}" alt="" draggable="false"></span>` : ROBOT)
  : `<img src="${BASE}/avatars/${esc(String(k).split('~')[0])}.svg" alt="" draggable="false" onerror="this.style.visibility='hidden'">`;
// pick the practice table's NFL players once per tab (kept in sessionStorage so a reload keeps the same faces)
async function pickBots(keys) {
  let pick = null;
  try { pick = JSON.parse(sessionStorage.getItem('pk-bots') || 'null'); } catch (e) {}
  if (!pick || keys.some((k) => !pick[k])) {
    try {
      const lib = await (await fetch(`${DATA}nfl-players/players.json`)).json();
      const all = Object.values(lib.players || {}).filter((x) => x.file && x.name);
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      pick = {}; keys.forEach((k, i) => { if (all[i]) pick[k] = { name: all[i].name, file: all[i].file }; });
      sessionStorage.setItem('pk-bots', JSON.stringify(pick));
    } catch (e) { return {}; }
  }
  return pick;
}
// put these players' names + faces on the bot keys. At the shared table everyone gets the same ones (prac_load's bots).
let BOTSET = '';
async function useBots(pick) {
  const id = JSON.stringify(pick || {}); if (id === BOTSET) return;
  BOTSET = id; BOTHEAD = {}; BOTFACE = {};
  const keys = Object.keys(pick || {}).filter(isBot);
  keys.forEach((k) => { const x = pick[k]; BOTFACE[k] = x.file; NAMES[k] = x.name.split(/\s+/).slice(1).join(' ') || x.name; });
  const got = await Promise.all(keys.map(async (k) => [k, await headOf(BOTFACE[k]).catch(() => null)]));
  if (id !== BOTSET) return;
  BOTHEAD = Object.fromEntries(got);
  stage.querySelectorAll('.pk-seat').forEach((e) => { if (isBot(e.dataset.k)) e.dataset.k = '-'; });      // the seat keeps its old <img> otherwise
  if (S) { draw(); lb(); }
}
// owner (Dec 2026): just the player's head on the usual gray circle, like the members' faces. The drawing comes with a gray box and
// his jersey (the box's clipped group); both come out, and so does anything that starts low in the box (a jersey logo). Every
// drawing is at the same scale (440-data nfl-players README), so one view frames every head the same size.
const HEAD_VIEW = '5 -22 90 90', HEAD_SIDE = 90;
let HB = null;
async function headOf(file) {
  const txt = await (await fetch(`${DATA}nfl-players/${file}`)).text();
  HB ??= Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:absolute;left:-9999px;top:0;width:260px;visibility:hidden' });
  HB.innerHTML = txt;
  const svg = HB.querySelector('svg'), g = svg?.querySelector(':scope>g'); if (!g) return null;
  g.firstElementChild?.remove();                                  // the gray box
  g.querySelector(':scope>g[style*="clip-path"]')?.remove();      // the jersey
  const vb = svg.viewBox.baseVal, r = svg.getBoundingClientRect(), k = vb.height / r.height;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  [...g.children].forEach((el) => {
    const b = el.getBoundingClientRect(); if (!b.width && !b.height) return;
    const t = vb.y + (b.top - r.top) * k; if (t > 66) { el.remove(); return; }
    if (b.width * k > 85) return;                                 // a shape as wide as the box (shoulders) isn't the head
    x0 = Math.min(x0, vb.x + (b.left - r.left) * k); x1 = Math.max(x1, vb.x + (b.right - r.left) * k); y0 = Math.min(y0, t); y1 = Math.max(y1, vb.y + (b.bottom - r.top) * k);
  });
  // same size for everyone (HEAD_SIDE), but each head centered in its circle (owner: some sat low)
  const view = isFinite(x0) ? `${((x0 + x1) / 2 - HEAD_SIDE / 2).toFixed(1)} ${((y0 + y1) / 2 - HEAD_SIDE / 2).toFixed(1)} ${HEAD_SIDE} ${HEAD_SIDE}` : HEAD_VIEW;
  svg.setAttribute('viewBox', view); svg.removeAttribute('width'); svg.removeAttribute('height');
  const out = new XMLSerializer().serializeToString(svg); HB.innerHTML = '';
  return URL.createObjectURL(new Blob([out], { type: 'image/svg+xml' }));
}

function toast(t) {
  const e = $('#pkToast'); e.textContent = t; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800);
}

// ---------------------------------------------------------------- cards
// four-color deck in the league palette: spades charcoal, hearts red, diamonds blue, clubs green
const SUIT = {
  s: '<path d="M12 2.5C9.5 6.4 4 9.4 4 13.6c0 2.6 2 4.4 4.2 4.4 1.2 0 2.3-.5 3-1.4-.3 2-1 3.6-2.2 4.9h6c-1.2-1.3-1.9-2.9-2.2-4.9.7.9 1.8 1.4 3 1.4 2.2 0 4.2-1.8 4.2-4.4 0-4.2-5.5-7.2-8-11.1z"/>',
  h: '<path d="M12 21.2C7 17 3 13.6 3 9.2 3 6.4 5.1 4.3 7.7 4.3c1.8 0 3.3 1 4.3 2.4 1-1.4 2.5-2.4 4.3-2.4 2.6 0 4.7 2.1 4.7 4.9 0 4.4-4 7.8-9 12z"/>',
  d: '<path d="M12 2.2 19.3 12 12 21.8 4.7 12z"/>',
  c: '<path d="M12 2.6a4.4 4.4 0 0 0-4.1 6 4.4 4.4 0 1 0 2.8 7.3c-.3 2-1 3.7-2.2 5h7c-1.2-1.3-1.9-3-2.2-5a4.4 4.4 0 1 0 2.8-7.3 4.4 4.4 0 0 0-4.1-6z"/>',
};
const RANK = { T: '10' };
const ART = document.getElementById('pkArt')?.content;
const FLAG = ART?.querySelector('.pk-flag')?.innerHTML || '';
const FELT_LOGO = ART?.querySelector('.pk-flogo')?.innerHTML || '';
// table colors (league.js POKER.felts; first = default) and card backs ('flag' built in + src/components/poker-backs/)
// the games (league.js POKER.games): hold'em, Pot-Limit Omaha, 5-card draw
const GAMES = (() => { try { return JSON.parse(root.dataset.games || '[]'); } catch (e) { return []; } })();
const gameOf = (k) => GAMES.find((g) => g.key === k) || GAMES[0] || { key: 'holdem', name: "Hold'em" };
let DISCARD = new Set();     // draw: the cards I've picked to throw away (positions 0-4)
const NUDGES = (() => { try { return JSON.parse(root.dataset.nudges || '[]'); } catch (e) { return []; } })();   // league.js POKER.nudges: +25¢, +50¢ ...
const nudgeLabel = (c) => '+' + (c < 100 ? `${c}¢` : usd(c).replace('.00', ''));
const FELTS = (() => { try { return JSON.parse(root.dataset.felts || '[]'); } catch (e) { return []; } })();
const BACKS = [{ key: 'flag', name: 'Skull flag', svg: null }].concat([...(ART?.querySelectorAll('.pk-back') || [])].map((e) => ({ key: e.dataset.key, name: e.dataset.name, svg: e.innerHTML })));
// an empty table: whoever's first in sets it up (the set-up card under the table); his picks preview on the felt
const setupMode = () => !!(S && !S.seats.length && (ME || DEMO));
let SETUP = null;            // { game, cents, felt, back } while the set-up card is open
let BARH = '', BARD = '';
const barNow = (bar) => bar.innerHTML.replace(/(id="pkLeft"[^>]*>)[^<]*/, '$1');   // all but the seconds left, which tick on their own

function setupPicks() {
  if (!SETUP) { const t = S.table; SETUP = { game: t.game || 'holdem', cents: t.buy_in, bb: null, felt: t.felt, back: t.back, turn: t.turn_s || 30, fun: true }; }   // owner: For fun unless he picks Real money
  return SETUP;
}
const lookOf = () => (setupMode() ? setupPicks() : S?.table) || {};
const backOf = () => BACKS.find((b) => b.key === lookOf().back) || BACKS.find((b) => b.key === root.dataset.back) || BACKS[0];
function backHtml(cls = '', b = backOf()) {
  return b.svg ? `<span class="pk-c back art ${cls}"><i>${b.svg}</i></span>` : `<span class="pk-c back ${cls}"><i>${FLAG}</i></span>`;
}
function paintFelt() {
  const f = FELTS.find((x) => x.key === lookOf().felt) || FELTS[0]; if (!f) return;
  stage.style.setProperty('--felt', f.felt); stage.style.setProperty('--felt2', f.felt2 || f.felt);
}
function card(c, cls = '') {
  if (!c) return backHtml(cls);
  const r = c[0], s = c[1];
  return `<span class="pk-c ${s} ${cls}" aria-label="${RANK[r] || r}${s}"><b>${RANK[r] || r}</b><svg viewBox="0 0 24 24" aria-hidden="true">${SUIT[s]}</svg></span>`;
}

// ---------------------------------------------------------------- the table
const hand = () => S?.hand || null;
const live = () => { const h = hand(); return h && h.street !== 'done' ? h : null; };
const mySeat = () => S?.seats.find((s) => s.key === ME) || null;
// ---- casino chips (owner Dec 2026): each member's striped chip color (card_chips, shared with blackjack) ----
const CHIPS = (() => { try { return JSON.parse(root.dataset.chips || '[]'); } catch (e) { return []; } })();
let CHIPC = {}, CPICK = false;
const chipKeyOf = (k) => CHIPC[k] || (() => { try { if (k === ME && localStorage.getItem('bj-chip')) return localStorage.getItem('bj-chip'); } catch (e) {} return CHIPS[[...String(k)].reduce((a, c) => a + c.charCodeAt(0), 0) % (CHIPS.length || 1)]?.key; })();
const chipFor = (k) => chipOf(CHIPS, chipKeyOf(k));
// stack height grows with the bet in big blinds: 1 bb = 2 chips, 4 = 3, 9 = 5, 25+ = 8
const chipsN = (amt) => { const bb = S?.table?.bb || 1; return amt > 0 ? Math.max(1, Math.min(8, Math.round(Math.sqrt(amt / bb) * 1.5))) : 0; };
async function loadChips() { if (DEMO || !ME || ME === 'you') return; try { const { data } = await sb.rpc('card_chips_all'); if (data) CHIPC = data; } catch (e) {} }
// stay alive while you sit or talk (src/lib/song-player.js): other site pages open over the table, voice keeps running,
// and a pill takes you back
window.S4Keep = {
  on: () => !DEMO && (!!V?.on || onCouch() || (!!mySeat() && VIEWNOW === 'room')),
  label: () => PRACTICE && mySeat() && !V?.on ? 'At the practice table' : mySeat()?.leaving ? 'Leaving after this hand' : onCouch() ? 'On the slouch couch' : V?.on ? 'Voice on · Poker' : mySeat() ? 'At the poker table' : 'Poker',
  back: 'Back to the table',
  // the pill can also give up the seat from another page (null = no seat to give up)
  leave: () => (!DEMO && mySeat() && !mySeat().leaving ? leaveNow : null),
};
// (someone who just took an NFL player's seat isn't in the hand that guy was dealt)
const player = (seat) => hand()?.players?.find((p) => p.seat === seat && (!PRACTICE || (S.seats.find((s) => s.seat === seat)?.key ?? p.key) === p.key)) || null;
const myPlayer = () => { const h = hand(); return h?.players?.find((p) => p.key === ME) || null; };
const myTurn = () => { const h = live(), p = myPlayer(); return !!(h && p && h.to_act === p.seat); };
const serverNow = () => Date.now() + OFF;

// seats ride the rail itself, the same distance apart all the way round (they used to sit on an ellipse inside the rail, which bunched
// them at the bottom of a phone's table and left the top empty). p = 0 is the bottom middle (you), then clockwise.
function railPath() {
  const r = stage.querySelector('.pk-rail'), W = stage.clientWidth || 1, H = stage.clientHeight || 1;
  const cx = r.offsetLeft + r.offsetWidth / 2, cy = r.offsetTop + r.offsetHeight / 2, hw = r.offsetWidth / 2 - 6, hh = r.offsetHeight / 2 - 6, rad = Math.min(hw, hh);
  return { W, H, cx, cy, hw, hh, rad, sx: hw - rad, sy: hh - rad };
}
// a seat's spot in px + the direction in toward the felt
function spot(seat, N, rot) {
  const g = railPath(), p = (seat - rot + N) % N, half = p <= N / 2, q = (Math.PI * g.rad) / 2;
  let d = ((half ? p : N - p) / N) * (4 * g.sx + 4 * g.sy + 4 * q), x, y, nx = 0, ny = 0;      // worked out down the left side, mirrored for the right
  if (d <= g.sx) { x = -d; y = g.hh; ny = -1; }
  else if ((d -= g.sx) <= q) { const a = d / g.rad; x = -g.sx - g.rad * Math.sin(a); y = g.sy + g.rad * Math.cos(a); nx = Math.sin(a); ny = -Math.cos(a); }
  else if ((d -= q) <= 2 * g.sy) { x = -g.hw; y = g.sy - d; nx = 1; }
  else if ((d -= 2 * g.sy) <= q) { const a = d / g.rad; x = -g.sx - g.rad * Math.cos(a); y = -g.sy - g.rad * Math.sin(a); nx = Math.cos(a); ny = Math.sin(a); }
  else { d -= q; x = -g.sx + d; y = -g.hh; ny = 1; }
  if (!half) { x = -x; nx = -nx; }
  if (ny > 0) y -= (stage.clientWidth < 600 ? 5 : 16) * ny;      // the far side sits a little further out: their nameplates hang over the felt, toward the pot
  if (!p && stage.clientWidth >= 600 && mySeat()?.seat === seat) y += 18;      // you sit further out (iPad, desktop), so your cards don't crowd the board
  return { x: g.cx + x, y: g.cy + y, nx, ny };
}
const pctAt = (at) => { const W = stage.clientWidth || 1, H = stage.clientHeight || 1; return { x: (at.x / W) * 100, y: (at.y / H) * 100 }; };

// ---- the slouch couch (slouch-couch.js; owner, Dec 2026): hang out on voice and watch, not dealt in ----
let CC = null, DCOUCH = null;          // the couch; DCOUCH = the demo's made-up one
const COUCH = root.dataset.couch === 'on' && !PRACTICE;
const onCouch = () => (DCOUCH ? DCOUCH.includes(ME) : !!CC?.on);
// members on it, minus anyone who has since taken a seat
const couchList = () => (DCOUCH || CC?.list() || []).filter((k) => (NAMES[k] || DEMO) && !GONE.includes(k) && !S?.seats.some((s) => s.key === k));
let SAT = [];                          // who was on it last time, so only a new guy plops down
function drawCouch() {
  const el = $('#pkCouch'); if (!el) return;
  const list = couchList(), me = onCouch(), can = !!ME && !me && !mySeat()?.leaving, seated = !!mySeat();
  const show = COUCH && !!(CC || DEMO) && (list.length > 0 || can || stage.clientWidth >= 600);
  el.hidden = !show; stage.classList.toggle('couch', show); stage.classList.toggle('big', show && list.length > 3);
  stage.classList.toggle('can', show && can);                          // the button hangs under the couch: it needs room over the seat there
  stage.classList.toggle('slim', show && seated && !list.length);      // phones: a seated player's empty couch is just its button
  if (!show) { el.innerHTML = ''; el.dataset.h = ''; SAT = list; return; }
  el.style.setProperty('--n', Math.max(3, list.length));
  const html = couchBox(list, { can, seated, name: nm, you: nmYou, base: BASE });
  if (el.dataset.h !== html) {
    el.innerHTML = html; el.dataset.h = html;
    el.querySelectorAll('.sc-g').forEach((g) => g.classList.toggle('new', !SAT.includes(g.dataset.k)));
  }
  SAT = list; couchTalk();
}
const couchTalk = () => stage.querySelectorAll('.sc-g').forEach((g) => g.classList.toggle('vt', !!vCls(g.dataset.k)));
// on: the couch first, then voice inside the same tap (iPhone needs that for the mic). No mic = still on the couch, just not on voice.
function couchOn(btn) {
  if (mySeat()) return;
  if (DEMO) { DCOUCH = [...(DCOUCH || []), ME]; V = { ...V, on: true, people: { ...V.people, [ME]: { talk: false, muted: false } } }; draw(); return; }
  if (!CC) return;
  CC.join();
  if (VC && !V.on) voiceJoin(btn);
  if (VIEWNOW === 'lobby') go('live');
  draw();
}
function couchOff() {
  if (DEMO) { DCOUCH = (DCOUCH || []).filter((k) => k !== ME); V = { ...V, on: false }; delete V.people[ME]; draw(); return; }
  const empty = !S?.seats.length;
  CC?.leave(); if (!empty) VC?.leave();        // an empty table: he's getting up to set up a game, so voice stays on
  draw(); toast(empty ? 'You\'re off the couch.' : 'You\'re off the couch and off voice.');
}
// From a seat to the couch and back (owner, Dec 2026: leave the table without leaving the room). It's a real Leave table: the stack goes to
// his bank and the seat opens up; sitting back down brings the same chips back (owner; migration 099, `sitCost`). Still in a hand = he moves when it ends (TOC waits for the seat to go).
let TOC = false, LASTSEAT = null, DSEAT = null;
function askCouch() {
  const m = mySeat(), p = myPlayer(); if (!m) return;
  if (!(live() && p && !p.folded)) { toCouch(); return; }        // nothing to lose: straight over
  const bank = S.table.fun ? '' : ' What you have left is yours when you sit back down.';
  leaveSheet({ title: 'Hop on the couch?', yes: 'Hop on', icon: SOFA, onYes: toCouch,
    line: p.all_in ? 'You\'re all in, so you\'ll move to the couch when this hand ends.' : `You're still in this hand, so your cards will be folded.${bank}` });
}
async function toCouch() {                         // voice + camera carry on as they are: on stays on, off stays off
  const m = mySeat(); if (!m) return;
  LASTSEAT = m.seat; RAISE = null;
  if (DEMO) { DSEAT = m; S.seats = S.seats.filter((s) => s !== m); DCOUCH = [...(DCOUCH || []), ME]; draw(); return; }
  if (!CC || busy) return;
  const back = m.stack;
  TOC = true;
  await rpc('poker_leave', {});
  const still = mySeat();
  if (still && !still.leaving) { TOC = false; return; }              // it didn't go through (rpc said why)
  toast(still ? 'You\'ll move to the couch when this hand ends.' : `You're on the couch.${back >= S.table.bb ? ` Your ${usd(back)} is here when you sit back down.` : ''}`);
}
const openSeat = () => { const free = [...Array(S.table.seats).keys()].filter((i) => !S.seats.some((s) => s.seat === i)); return free.includes(LASTSEAT) ? LASTSEAT : free[0]; };
function sitBack() {
  const i = openSeat();
  if (i == null) { toast('Every seat is taken.'); return; }
  if (DEMO) { if (DSEAT) S.seats.push(DSEAT); DCOUCH = (DCOUCH || []).filter((k) => k !== ME); draw(); return; }
  sitAt(i);                                        // seated = off the couch, voice and camera carry on
}
let built = 0;
function buildStage() {
  const N = S.table.seats;
  stage.innerHTML = `<div class="pk-rail"><div class="pk-felt"><span class="pk-logo">${FELT_LOGO}</span></div></div>
    <div class="pk-mid"><div class="pk-pot pk-d" id="pkPot"></div><div class="pk-board" id="pkBoard"></div><div class="pk-pop" id="pkRes" role="status" aria-live="polite"></div></div>
    <div class="pk-mine" id="pkMine" hidden></div><div class="pk-couch" id="pkCouch" hidden></div><div class="pk-sign" id="pkSign"></div>
    ${Array.from({ length: N }, (_, i) => `<div class="pk-seat" data-seat="${i}"></div><div class="pk-bet" data-bet="${i}"></div>`).join('')}`;
  built = N;
}

const RING = 2 * Math.PI * 47;
// side = where his card backs peek out: 'r' or 'l', the side with the room
function seatHtml(s, p, h, side = 'r') {
  const mine = s.key === ME;
  const win = h?.street === 'done' ? h.result?.winners?.find((w) => w.seat === s.seat) : null;
  const showCards = p && !p.folded;
  const n = { omaha: 4, draw: 5 }[h?.game] || 2;
  const cards = showCards ? `<span class="pk-hole n${n} ${side}">${Array.from({ length: n }, (_, i) => card(p.cards?.[i], 'sm')).join('')}</span>` : '';
  // what he did sits in the nameplate under his balance, just the word (the chips on the felt say how much). The next street clears it; Folded stays.
  const say = win ? ['win', `Won ${usd(win.amt)}`] : s.leaving ? ['', 'Leaving'] : p?.folded ? ['fold', 'Folded'] : p && s.away ? ['', 'Away']
    : p?.last && !(p.last === 'all in' && !s.stack) ? ['', /^drew/.test(p.last) ? p.last : lastLbl(p.last)] : null;
  const hn = h?.street === 'done' && h.result?.showdown && p && !p.folded && p.hand ? `<span class="pk-hn">${esc(p.hand)}</span>` : '';
  const take = isBot(s.key) && canTake();
  return `<div class="pk-who ${mine ? 'me' : ''}">
      <span class="pk-face">${face(s.key)}<svg class="pk-clock" viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="47"/><circle class="r" cx="50" cy="50" r="47"/></svg></span>${h && h.street !== 'done' && h.button === s.seat ? `<span class="pk-db pk-d ${side}" title="Dealer">D</span>` : ''}
      ${cards}
    </div>
    ${take ? `<button class="pk-take" data-sit="${s.seat}" aria-label="Take ${esc(nm(s.key))}'s seat"></button><div class="pk-plate tk"><b>${esc(nm(s.key))}</b><i class="pk-tk">Take seat</i></div>` : `<div class="pk-plate"><b>${esc(nm(s.key))}</b>${s.away && !p ? '<span>Away</span>' : s.stack > 0 ? `<span data-cu="${esc(s.key)}" data-cv="${s.stack}">${usd(shown(s.key, s.stack))}</span>` : `<span>${p?.all_in ? 'All in' : 'Out'}</span>`}${say ? `<i class="pk-act ${say[0]}">${esc(say[1])}</i>` : ''}</div>`}
    ${hn}`;
}
// practice, not sitting: an NFL player's seat is yours for the taking (owner, Dec 2026)
const canTake = () => PRACTICE && !LOCAL && !!ME && !mySeat() && !setupMode();

function draw() {
  if (!S) return;
  if (TOC && !mySeat()) { TOC = false; CC.join(); return; }          // his seat is gone: onto the couch before anything draws (joining redraws)
  if (CC?.on && mySeat()) { CC.leave(); return; }          // took a seat: off the couch, still on voice (leaving it redraws)
  if (applyView() !== 'room') { cams('tick', false, false); drawPlan(); drawVoice(); drawInvite(); return; }
  const N = S.table.seats;
  if (built !== N) buildStage();
  paintFelt();
  const h = hand(), mine = mySeat(), rot = mine ? mine.seat : 0;
  const bySeat = Object.fromEntries(S.seats.map((s) => [s.seat, s]));
  for (let i = 0; i < N; i++) {
    const el = stage.querySelector(`[data-seat="${i}"]`), betEl = stage.querySelector(`[data-bet="${i}"]`);
    const s = bySeat[i], p = player(i), sp = spot(i, N, rot), at = pctAt(sp);
    el.style.left = at.x + '%'; el.style.top = at.y + '%';
    if (!s) {
      const can = ME && !mine && !setupMode();
      const html = can ? `<button class="pk-sit pk-d" data-sit="${i}" aria-label="Sit in seat ${i + 1}"><span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Sit</span></button>` : '<span class="pk-open"></span>';
      if (el.dataset.k !== '' || el.dataset.h !== html) { el.innerHTML = html; el.dataset.k = ''; el.dataset.h = html; }
      el.className = 'pk-seat empty';
    } else {
      // card backs peek out toward the middle; the guys beside you on a phone show theirs on the outside, clear of your cards
      const near = stage.clientWidth < 600 && [1, N - 1].includes((i - rot + N) % N);
      const html = seatHtml(s, p, h, (sp.x > stage.clientWidth / 2 + 2) !== near ? 'l' : 'r');
      if (el.dataset.h !== html) {
        // keep the face <img> when it's the same guy (no flash)
        const old = el.querySelector('.pk-face img');
        el.innerHTML = html;
        if (old && el.dataset.k === s.key) el.querySelector('.pk-face img').replaceWith(old);
        el.dataset.h = html; el.dataset.k = s.key;
      }
      const win = h?.street === 'done' && h.result?.winners?.some((w) => w.seat === i);
      el.className = 'pk-seat' + (p?.folded ? ' folded' : p && h ? ' in' : '') + ((s.away && !p) || (!p && h && h.street !== 'done') ? ' out' : '')
        + (h && h.to_act === i && h.street !== 'done' ? ' turn' : '') + (win ? ' won' : '') + (h?.street === 'done' && h.result?.showdown && p && !p.folded ? ' sd' : '') + (s.key === ME ? ' mine' : '') + vCls(s.key);
    }
    // the bet in front of him
    const b = p && p.bet > 0 && h.street !== 'done' ? p.bet : 0;
    betEl.classList.toggle('l', sp.x > stage.clientWidth / 2 + 2);      // chips on his side of the amount
    const bh = b ? `${chipStackN(chipFor(p.key), chipsN(b))}<span>${usd(b)}</span>` : '';
    if (betEl.innerHTML !== bh) betEl.innerHTML = bh;
    betEl.hidden = !b;
  }
  cams('tick', true, !!mine || onCouch()); cams('paint', stage);
  // board + pot
  const board = h?.board || [];
  const bEl = $('#pkBoard'), want = board.join(',') + '|' + (h?.id || '') + '|' + (h?.game || S.table.game) + (h?.street === 'draw' ? 'd' : '');
  if (bEl.dataset.v !== want) {
    const had = bEl.dataset.v && bEl.dataset.v.split('|')[1] === String(h?.id) ? bEl.dataset.v.split('|')[0].split(',').filter(Boolean).length : 0;
    bEl.innerHTML = (h?.game || S.table.game) === 'draw'
      ? `<span class="pk-gl pk-d">${h?.street === 'draw' ? 'The draw' : esc(gameOf('draw').name)}</span>`
      : Array.from({ length: 5 }, (_, i) => board[i] ? card(board[i], i >= had ? 'deal' : '') : '<span class="pk-c slot"></span>').join('');
    bEl.dataset.v = want;
  }
  const pot = h ? (h.street === 'done' ? h.result?.pot : h.pot) : 0;
  const potHtml = pot ? `<small>Total pot</small><b>${usd(pot)}</b>` : (S.seats.length ? (S.seats.length < 2 ? '<small>Waiting for players</small>' : '') : '<small>Open table</small>');
  if ($('#pkPot').dataset.h !== potHtml) { $('#pkPot').innerHTML = potHtml; $('#pkPot').dataset.h = potHtml; }
  $('#pkPot').hidden = false;
  drawCouch(); cams('paint', stage);      // again: a guy on the couch has his face there
  drawBar();
  drawStakes();
  drawPlan(); drawInvite();
  drawVoice();
  unclash(N, rot); setTimeout(() => unclash(N, rot), 560);   // again once the deal / slide has landed
  clockLoop();
}

// each bet sits straight in from its player, just clear of him, and slides only as far as it must to touch no seat (face, cards, plate),
// no other bet and not the pot / board (owner Dec 2026: a BET tag sat on top of the chip).
function unclash(N, rot) {
  if (!stage.querySelector('.pk-rail')) return;
  // worked out from where things are GOING (seats and chips slide with a transition, so the screen may still be mid-move)
  const st = stage.getBoundingClientRect(), g = railPath();
  const hit = (a, b, pad = 4) => a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad;
  const box = (r, dx = 0, dy = 0) => ({ l: r.left - st.left + dx, r: r.right - st.left + dx, t: r.top - st.top + dy, b: r.bottom - st.top + dy });
  const blocks = [];
  stage.querySelectorAll('.pk-seat').forEach((seat) => {
    const at = spot(+seat.dataset.seat, N, rot), cur = seat.getBoundingClientRect();
    const dx = at.x - (cur.left - st.left + cur.width / 2), dy = at.y - (cur.top - st.top + cur.height / 2);
    seat.querySelectorAll('.pk-who, .pk-plate, .pk-hole .pk-c, .pk-hn, .pk-sit span, .pk-open').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width) blocks.push(box(r, dx, dy)); });
  });
  // your own cards on the felt (bigger than the others'), the pot and the board
  ['#pkMine .pk-mc', '#pkMine .pk-mh', '#pkPot', '#pkBoard'].forEach((q) => { const r = $(q)?.getBoundingClientRect(); if (r?.width && r.height) blocks.push(box(r)); });
  // on the felt, m px in from the rail's middle line
  const onFelt = (x, y, m) => Math.hypot(Math.max(0, Math.abs(x - g.cx) - g.sx), Math.max(0, Math.abs(y - g.cy) - g.sy)) <= g.rad - m;
  const placed = [], narrow = stage.clientWidth < 600;
  // yours first, so it keeps the spot nearest you
  [...stage.querySelectorAll('.pk-bet:not([hidden])')].sort((a, b) => (+b.dataset.bet === rot) - (+a.dataset.bet === rot)).forEach((el) => {
    const i = +el.dataset.bet, at = spot(i, N, rot), w = el.offsetWidth, h = el.offsetHeight, cands = [];
    const rect = (c) => ({ l: c.x - w / 2, r: c.x + w / 2, t: c.y - h / 2, b: c.y + h / 2 });
    const wide = i === rot ? g.hw : 150;                     // yours goes round your cards
    for (let d = 24; d < g.rad; d += 5) for (let o = 0; o <= wide; o += 5) for (const m of o ? [1, -1] : [1]) {
      const c = { x: at.x + at.nx * d - at.ny * o * m, y: at.y + at.ny * d + at.nx * o * m };
      if ([w / 2, -w / 2].every((e) => onFelt(c.x + e, c.y, narrow ? 10 : 22))) cands.push({ c, d: d + o * 1.4 });
    }
    cands.sort((a, b) => a.d - b.d);
    const over = (r) => [...blocks, ...placed].reduce((n, b) => n + Math.max(0, Math.min(r.r, b.r) - Math.max(r.l, b.l)) * Math.max(0, Math.min(r.b, b.b) - Math.max(r.t, b.t)), 0);
    // your own bet goes beside your cards, never into the space between them and the board
    const mc = i === rot && $('#pkMine .pk-mc')?.getBoundingClientRect(), keep = mc?.width ? { ...box(mc), t: 0 } : null;
    const ok = cands.find(({ c }) => { const r = rect(c); return !(keep && hit(r, keep)) && !blocks.some((b) => hit(r, b)) && !placed.some((b) => hit(r, b)); });
    const c = (ok || cands.map((x) => ({ ...x, n: over(rect(x.c)) })).sort((a, b) => a.n - b.n)[0])?.c || at, q = pctAt(c);   // no free spot: where it covers the least
    el.style.left = q.x + '%'; el.style.top = q.y + '%';
    placed.push(rect(c));
  });
}

// ---------------------------------------------------------------- my controls
const GUARD = footGuard(root, '.lt-foot');
// "Leave the table?": from the bar, or from the Lobby button while you're sitting (then "Keep my seat" goes to the lobby too)
function askLeave(toLobby) {
  const m = mySeat(), p = myPlayer(); if (!m) return;
  const inHand = !!(live() && p && !p.folded), where = PRACTICE || S.table.fun ? '' : ' to your bank';
  const line = inHand
    ? (p.all_in ? 'You\'re all in, so your seat is yours until this hand ends. Then you\'re out.' : `You're still in this hand, so your cards will be folded.${where ? ' What you have left goes back to your bank.' : ''}`)
    : where && m.stack > 0 ? `Leave, and your ${usd(m.stack)} goes back${where}.` : toLobby ? 'You\'re still in your seat, and the table waits on you.' : 'You can sit back down any time.';
  leaveSheet({ title: toLobby ? 'Done playing?' : undefined, line, no: toLobby ? 'Keep my seat' : 'Keep playing', onYes: leaveNow, onNo: toLobby ? () => go('lobby', true) : null });
}
async function leaveNow() {
  const m = mySeat(); if (!m) return;
  const back = !PRACTICE && !S.table.fun ? m.stack : 0;
  await rpc('poker_leave', {});
  if (DEMO || LOCAL) return;
  const still = mySeat();
  if (still && !still.leaving) return;                                    // it didn't go through (rpc said why)
  toast(still ? 'You\'ll leave when this hand ends.' : `You left the table.${back ? ` ${usd(back)} is back in your bank.` : ''}`);
  if (!still && VIEWNOW !== 'lobby' && !document.documentElement.classList.contains('s4-shell')) go('lobby', true);   // (not from under another page)
}
// your cards lie on the felt in front of your seat, bigger than everyone else's (owner, Dec 2026: in the box under the table they felt
// cut off from the game). Folded: they stay, faded, for the rest of the hand, with what you would have had.
let MINEV = '';
function drawMine(p, drawing) {
  const el = $('#pkMine'); if (!el) return;
  const cards = p?.cards || null, h = hand();
  el.hidden = !cards; stage.classList.toggle('hasmine', !!cards);
  if (!cards) { MINEV = ''; el.innerHTML = ''; return; }
  const id = `${h?.id}|${cards.join(',')}`, fresh = MINEV !== id ? 'deal' : ''; MINEV = id;
  const name = p.folded ? `Folded${p.hand ? ` · ${esc(p.hand)}` : ''}` : esc(p.hand || '');
  const html = `<div class="pk-mc">${cards.map((c, i) => drawing
    ? `<button class="pk-pick ${DISCARD.has(i) ? 'on' : ''}" data-dc="${i}" aria-pressed="${DISCARD.has(i)}" aria-label="Throw away card ${i + 1}">${card(c, 'lg ' + fresh)}<span class="pk-x pk-d">Toss</span></button>`
    : card(c, 'lg ' + fresh)).join('')}</div>${name ? `<span class="pk-mh pk-d">${name}</span>` : ''}`;
  el.className = `pk-mine n${cards.length}${p.folded ? ' fold' : ''}${drawing ? ' pick' : ''}`;
  if (el.dataset.h !== html.replace(/ deal/g, '')) { el.innerHTML = html; el.dataset.h = html.replace(/ deal/g, ''); }
}
function drawBar() {
  if (view() !== 'room') { bar.innerHTML = ''; return; }
  const h = live(), m = mySeat(), p = myPlayer();
  if (!ME && !(DEMO && setupMode())) { bar.innerHTML = `<div class="pk-note">${DEMO ? '' : `<a href="${BASE}/login/">Log in</a> to take a seat.`}</div>`; return; }
  if (onCouch() && !m) {
    drawMine(null);
    const full = openSeat() == null, c = sitCost(), buy = canBuy(c), cost = backSame() ? `Your ${usd(c)} is waiting for you.` : S.table.fun ? `Sitting down gets you ${usd(c)} in play chips.` : buy ? `Sitting down is ${usd(c)} from your bank.` : `Your bank has ${usd(myBal())}. The buy-in is ${usd(S.table.buy_in)}.`;
    const sit = full ? '' : buy ? `<button class="mint" data-x="sitBack">${LASTSEAT == null ? 'Sit down' : 'Sit back down'}</button>` : '<button class="mint" data-x="bank">Add money</button>';
    const html = `<div class="pk-ctl nohole${voiceOk() ? ' hasv' : ''}"><div class="pk-crow"><div class="pk-move"><div class="pk-your pk-d"><span class="pk-dot"></span>You're on the couch</div><div class="pk-wait">${S.seats.length ? 'Hang out and watch.' : 'The table\'s empty. Get up to set up a new game.'} ${full ? 'Every seat is taken right now.' : cost}</div></div></div>
      ${footHtml(`${sit}<button data-x="couchOff">${DOOR}Get up</button>`, vCtl())}</div>`;
    if (html !== BARH || barNow(bar) !== BARD) { bar.innerHTML = html; BARH = html; BARD = barNow(bar); }
    GUARD.look(); return;
  }
  if (setupMode()) { bar.innerHTML = setupHtml(); return; }
  if (!m && PRACTICE && !LOCAL) {
    drawMine(null);
    const who = S.seats.filter((s) => !isBot(s.key)).map((s) => esc(nm(s.key)));
    bar.innerHTML = `<div class="pk-ctl nohole"><div class="pk-move"><div class="pk-your pk-d" style="justify-content:center;text-align:center">${who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who.at(-1)} are` : `${who[0] || 'Someone'} is`} practicing</div>
      <div class="pk-wait">Take an open seat, or tap an NFL player to kick him out and take his. Play chips, nothing counts.</div>
      <div class="pk-acts"><button class="pk-b mint pk-d" data-x="sitAny">Sit down</button><button class="pk-b ghost pk-d" data-x="solo">Play alone</button></div></div></div>`;
    return;
  }
  if (!m) {
    drawMine(null);
    const c = sitCost();
    bar.innerHTML = canBuy(c)
      ? `<div class="pk-note">${backSame() ? `Tap an empty seat to sit back down with the ${usd(c)} you left with.` : S.table.fun ? `For fun tonight. Tap an empty seat to sit down with ${usd(S.table.buy_in)} in play chips.` : `Tap an empty seat to sit down with ${usd(S.table.buy_in)} from your bank (you have ${usd(myBal())}).`}</div>`
      : `<div class="pk-ctl nohole"><div class="pk-move"><div class="pk-wait">Your bank has ${usd(myBal())}. The buy-in is ${usd(S.table.buy_in)}.</div><div class="pk-acts one"><button class="pk-b mint pk-d" data-x="bank">Add money</button></div></div></div>`;
    return;
  }
  const drawing = myTurn() && h.street === 'draw';
  if (!drawing) DISCARD = new Set();
  drawMine(p, drawing);
  let main = '';
  if (drawing) {
    const k = DISCARD.size;
    main = `<div class="pk-your pk-d"><span class="pk-dot"></span>The draw <span class="pk-left" id="pkLeft"></span></div>
      <div class="pk-wait">Tap up to 3 cards to throw away.</div>
      <div class="pk-acts"><button class="pk-b ${k ? 'mint' : ''} pk-d" data-x="draw">${k ? `Draw ${k}` : 'Stand pat'}</button></div>`;
  } else if (myTurn()) {
    const toCall = Math.max(0, h.cur_bet - p.bet), stack = m.stack, allIn = p.bet + stack;
    // Pot-Limit Omaha: a raise tops out at the pot (after your call), on top of the call
    const maxTo = h.game === 'omaha' ? Math.min(allIn, h.cur_bet + h.pot + toCall) : allIn;
    const minTo = Math.min(maxTo, h.cur_bet + h.min_raise), canRaise = stack > toCall;
    const word = h.cur_bet === 0 ? 'Bet' : 'Raise';
    if (RAISE != null && canRaise) {
      RAISE = Math.max(minTo, Math.min(maxTo, RAISE));
      const potAfter = h.pot + toCall;
      const pre = [['Min', minTo], ['½ Pot', h.cur_bet + Math.floor(potAfter / 2)], ['Pot', h.cur_bet + potAfter]].concat(maxTo === allIn ? [['All in', maxTo]] : [])
        .map(([l, v]) => [l, Math.max(minTo, Math.min(maxTo, v))]);
      main = `<div class="pk-raise">
          <div class="pk-pre">${pre.map(([l, v]) => `<button class="pk-chip pk-d ${v === RAISE ? 'on' : ''}" data-pre="${v}">${l}</button>`).join('')}</div>
          ${NUDGES.length ? `<div class="pk-pre pk-nudge">${NUDGES.map((c) => `<button class="pk-chip pk-d" data-nudge="${c}" ${RAISE + c > maxTo ? 'disabled' : ''}>${nudgeLabel(c)}</button>`).join('')}</div>` : ''}
          <div class="pk-sl"><input type="range" id="pkRange" min="${minTo}" max="${maxTo}" step="${S.table.sb}" value="${RAISE}" aria-label="${word} amount">
            <label class="pk-amt pk-d">$<input id="pkAmt" type="number" inputmode="decimal" min="${(minTo / 100).toFixed(2)}" max="${(maxTo / 100).toFixed(2)}" step="0.01" value="${(RAISE / 100).toFixed(2)}" aria-label="${word} amount, dollars"></label></div>
          <div class="pk-acts"><button class="pk-b ghost pk-d" data-x="cancel">Back</button><button class="pk-b pk-d" data-x="raise">${RAISE === allIn ? 'All in' : `${word} ${h.cur_bet ? 'to ' : ''}${usd(RAISE)}`}</button></div>
        </div>`;
    } else {
      main = `<div class="pk-acts">
          <button class="pk-b ghost pk-d" data-x="fold">Fold</button>
          ${toCall === 0 ? '<button class="pk-b pk-d" data-x="check">Check</button>' : `<button class="pk-b pk-d" data-x="call">${toCall >= stack ? 'All in ' + usd(stack) : 'Call ' + usd(toCall)}</button>`}
          ${canRaise ? `<button class="pk-b mint pk-d" data-x="open">${word}</button>` : ''}
        </div>`;
    }
    main = `<div class="pk-your pk-d"><span class="pk-dot"></span>Your turn <span class="pk-left" id="pkLeft"></span></div>${main}`;
  } else {
    let line = '';
    if (m.leaving) line = TOC ? 'You\'ll move to the couch when this hand ends.' : 'You\'ll leave the table when this hand ends.';
    else if (m.away) line = 'You\'re sitting out.';
    else if (m.stack < S.table.bb && (!p || p.folded || !h)) line = 'You\'re out of chips.';
    else if (h && h.to_act != null) { const w = S.seats.find((s) => s.seat === h.to_act); line = w ? `Waiting on ${esc(nm(w.key))}` : ''; }
    else if (!h && S.seats.filter((s) => !s.away && s.stack > 0).length < 2) line = 'Waiting for one more player.';
    else line = 'Next hand coming up.';
    const btns = [];
    if (!PRACTICE && !h && S.seats.length < 2) btns.push('<button class="pk-b mint pk-d" data-x="inv">Invite</button>');
    if (m.stack < S.table.bb && (!p || p.folded || !h)) btns.push(canBuy(S.table.buy_in) ? '<button class="pk-b mint pk-d" data-x="rebuy">Rebuy</button>' : '<button class="pk-b mint pk-d" data-x="bank">Add money</button>');
    // a no-clock table waits forever on a guy who walked away: the commish can run his clock out (poker_skip, migration 057)
    const stuck = IS_COMMISH && !PRACTICE && !DEMO && noClock() && h && h.to_act != null && h.to_act !== m.seat;
    main = `<div class="pk-wait">${line}${stuck ? ' <button class="pk-lk pk-skip" data-x="skip">Skip his turn</button>' : ''}</div>${btns.length ? `<div class="pk-acts sm">${btns.join('')}</div>` : ''}`;
  }
  // the way out, in the same spot the whole time you sit, your turn or not (owner: the guys missed "Stand up" and closed the page)
  const foot = footHtml(m.leaving ? '' : `${m.away ? '<button class="mint" data-x="back">I\'m back</button>' : '<button data-x="away">Sit out</button>'}<button data-x="leave">${DOOR}Leave table</button>`, vCtl());
  const html = `<div class="pk-ctl nohole${voiceOk() ? ' hasv' : ''}"><div class="pk-crow"><div class="pk-move">${main}</div></div>${foot}</div>`;
  // nothing changed = leave the buttons alone, or a tap that lands while the table refreshes is lost
  if (!RAISE && html === BARH && barNow(bar) === BARD) { GUARD.look(); return; }
  bar.innerHTML = html; BARH = html; BARD = barNow(bar);
  GUARD.look();
}

// ---------------------------------------------------------------- clock ring + timers
let raf = 0;
function clockLoop() {
  cancelAnimationFrame(raf);
  const h = live(); if (!h || h.to_act == null || !h.deadline) return;
  if (noClock()) { const t = $('#pkLeft'); if (t) t.textContent = ''; return; }
  const end = Date.parse(h.deadline) - OFF, total = (S.table.turn_s || 30) * 1000;
  const ring = stage.querySelector(`[data-seat="${h.to_act}"] .pk-clock .r`);
  const step = () => {
    const left = Math.max(0, end - Date.now()), f = left / total;
    if (ring) { ring.style.strokeDasharray = RING; ring.style.strokeDashoffset = RING * (1 - f); ring.parentNode.classList.toggle('hot', left < 8000); }
    const t = $('#pkLeft'); if (t) t.textContent = Math.ceil(left / 1000) + 's';
    if (left > 0) raf = requestAnimationFrame(step);
  };
  step();
}

let tickT = 0, tickFor = '';
function schedule() {
  const was = tickFor;
  tickFor = '';
  if (!was) clearTimeout(tickT);
  const off = () => { if (was) clearTimeout(tickT); };
  if (DEMO || !S || !ME) return off();
  if (LOCAL) { off(); const at = PR.nextAt(); if (at != null) tickT = setTimeout(() => { PR.tick(); load(); }, Math.max(0, at - Date.now()) + 30); return; }
  const h = hand();
  let at = null;
  if (h && h.deadline) at = Date.parse(h.deadline) - OFF;
  else if ((!h || h.street === 'done') && S.seats.filter((s) => !s.away && !s.leaving && s.stack > 0).length >= 2) at = Date.now();
  if (at == null) return off();
  // the same wait as last time = leave its timer alone (redraws coming in close together kept starting it over, and the table froze)
  const key = [TID, h?.id, h?.street, h?.to_act, h?.deadline].join('|');
  if (key === was) { tickFor = key; return; }
  off();
  tickFor = key;
  // a little spread so a full table doesn't all call at the same moment (the first one does the work)
  tickT = setTimeout(async () => { tickFor = ''; try { await sb.rpc(RP('poker_tick'), { tid: TID }); } catch (e) {} load(); }, Math.max(0, at - Date.now()) + 300 + Math.random() * 600);
}

// ---------------------------------------------------------------- data
let loading = null, again = false;
async function load() {
  if (DEMO) return;
  if (LOCAL) {
    if (!PR) return;
    const prevHand = S?.hand?.id, prevTurn = myTurn(), prev = S;
    S = PR.state(); OFF = 0;
    if (S.seats.length) SETUP = null;
    if (S.hand?.id !== prevHand || !myTurn()) RAISE = null;
    draw(); lb(); schedule(); drawPlan();
    sounds(prev, S); announce(prev, S); nudges();
    if (myTurn() && !prevTurn) ping();
    return;
  }
  if (loading) { again = true; return loading; }
  loading = (async () => {
    try {
      const { data, error } = await sb.rpc(RP('poker_load'), { tid: TID });
      if (error) throw error;
      if (LOCAL) return;                    // he picked Just me while this was on its way
      if (data) {
        if (PRACTICE) useBots(data.bots);
        else if (VIEWNOW === 'lobby' || !VIEWNOW) loadPrac();
        OFF = Date.parse(data.now) - Date.now();
        const prevHand = S?.hand?.id, prevTurn = myTurn();
        const prev = S;
        S = data;
        if (S.seats.length) SETUP = null;
        if (S.hand?.id !== prevHand || !myTurn()) RAISE = null;
        draw(); lb(); schedule(); loadBack();
        if (PLAN === 'bank' && !root.querySelector('#pkPlanP :focus')) drawPlanPanel();
        sounds(prev, S); announce(prev, S); nudges();
        if (myTurn() && !prevTurn) ping();
        loadHist(!prev);
        loadStats();
        loadRsvps();
      }
    } catch (e) { console.warn('poker load', e); }
  })();
  await loading; loading = null;
  if (again) { again = false; return load(); }
}

// ---------------------------------------------------------------- what just happened (owner Dec 2026: "I have no idea if I won or lost")
// A feed under the table says each move in words ("Henry raises to $2"), newest on top, and every hand ends with a pop on the
// felt: who won, how much, with what, and what this hand did to you. Worked out by comparing the last load with this one.
const FEED = [];
let popT = null, popUntil = 0, popHand = null;
const nmYou = (k) => (k === ME ? 'You' : nm(k));
function said(key, last, amt) {
  const you = key === ME, m = last.match(/^(call|bet|raise to) (\d+)$/);
  if (last === 'check') return you ? 'check' : 'checks';
  if (last === 'fold') return you ? 'fold' : 'folds';
  if (last === 'all in') return `${you ? 'are' : 'is'} all in${amt ? ` for ${usd(amt)}` : ''}`;
  if (last === 'stands pat') return you ? 'stand pat' : 'stands pat';
  if (/^drew \d/.test(last)) { const n = +last.slice(5); return `${you ? 'draw' : 'draws'} ${n} card${n === 1 ? '' : 's'}`; }
  if (m) { const v = { call: you ? 'call' : 'calls', bet: you ? 'bet' : 'bets', 'raise to': you ? 'raise to' : 'raises to' }[m[1]]; return `${v} ${usd(+m[2])}`; }
  return null;   // blinds: the SB / BB tags say it
}
function feedAdd(key, text, cls = '', hid = null) {
  FEED.unshift({ key, text, cls, hid, at: Date.now() });
  FEED.length = Math.min(FEED.length, 5);
  drawFeed();
}
// the newest move sits right under the table; the ones before it go under your buttons (owner, Dec 2026: not everyone needs the
// older moves front and center)
function drawFeed() {
  const el = $('#pkFeed'), log = $('#pkLog'); if (!el || !log) return;
  if (!el.dataset.tap) {   // tapping a "wins" line opens that hand's result box again
    el.dataset.tap = 1;
    [el, log].forEach((x) => x.addEventListener('click', (e) => { const l = e.target.closest('[data-hid]'); if (!l) return; const i = RES.findIndex((r) => String(r.id) === l.dataset.hid); if (i >= 0) showRes(i); }));
  }
  const row = (f, i) => `<div class="pk-fl ${i ? 'old' : 'new'} ${f.cls}"${f.hid != null ? ` data-hid="${esc(String(f.hid))}" role="button" tabindex="0"` : ''}>${f.key ? `<span class="pk-ff">${face(f.key)}</span>` : ''}<span>${f.text}</span></div>`;
  el.innerHTML = FEED.slice(0, 1).map(row).join('');
  log.innerHTML = FEED.slice(1).map((f) => row(f, 1)).join('');
  log.hidden = FEED.length < 2;
}
function announce(a, b) {
  const h = b?.hand, ah = a?.hand;
  if (!h) return;
  if (!ah && h.street === 'done' && DEMO) { finish(h, b); return; }   // ?demo=done: show the end of the hand
  if (!ah || ah.id !== h.id) {
    closeResult();   // the result box never sits over a new deal
    if (ah && ah.street !== 'done') finish(ah, a, false);   // missed the end (a fast table): still say who won (feed only)
    feedAdd(null, `<b>${h.n ? 'Hand ' + h.n : 'New hand'}</b> · ${esc(gameOf(h.game || b.table.game).name)}`, 'deal');
    return;
  }
  const moved = new Set();
  for (const p of h.players) {
    const q = ah.players.find((x) => x.seat === p.seat); if (!q) continue;
    if (p.last && p.last !== q.last) { const t = said(p.key, p.last, p.bet); if (t) { feedAdd(p.key, `<b>${esc(nmYou(p.key))}</b> ${t}`, p.last === 'fold' ? 'fold' : ''); moved.add(p.seat); } }
  }
  // the move that closes a round is wiped by the next street before we see it: the player who was up checked or called
  const was = ah.to_act;
  if (was != null && !moved.has(was) && (h.street !== ah.street)) {
    const p = h.players.find((x) => x.seat === was), q = ah.players.find((x) => x.seat === was);
    if (p && q && !p.folded && ah.street !== 'draw') { const d = p.total - q.total; feedAdd(p.key, `<b>${esc(nmYou(p.key))}</b> ${d > 0 ? `${p.key === ME ? 'call' : 'calls'} ${usd(d)}` : p.key === ME ? 'check' : 'checks'}`); }
  }
  if (h.street !== ah.street && h.street !== 'done') {
    const st = { flop: 'The flop', turn: 'The turn', river: 'The river', draw: 'The draw' }[h.street];
    if (st) feedAdd(null, `<b>${st}</b>`, 'deal');
  }
  if (h.street === 'done' && ah.street !== 'done') finish(h, b);
}
// the pot's chips slide to each winner's face (blackjack does the same with the dealer's chips)
function potSlide(ws) {
  const pot = $('#pkPot'); if (!pot || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = stage.getBoundingClientRect(), pb = pot.getBoundingClientRect(); if (!pb.width) return;
  const sx = pb.left + pb.width / 2 - box.left, sy = pb.top + pb.height / 2 - box.top;
  ws.forEach((w, wi) => {
    const f = stage.querySelector(`.pk-seat[data-seat="${w.seat}"] .pk-face`); if (!f) return;
    const fb = f.getBoundingClientRect(), tx = fb.left + fb.width / 2 - box.left, ty = fb.top + fb.height / 2 - box.top;
    const n = Math.max(2, Math.min(6, chipsN(w.amt))), el = document.createElement('div');
    el.className = 'pk-fly'; el.style.left = sx + 'px'; el.style.top = sy + 'px';
    el.innerHTML = chipStackN(chipFor(w.key), n);
    stage.appendChild(el);
    el.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .15 },
      { transform: `translate(calc(-50% + ${tx - sx}px), calc(-50% + ${ty - sy}px)) scale(.8)`, opacity: 1, offset: .85 },
      { transform: `translate(calc(-50% + ${tx - sx}px), calc(-50% + ${ty - sy}px)) scale(.5)`, opacity: 0 }],
      { duration: 1300, delay: 250 + wi * 180, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'both' }).finished.then(() => el.remove(), () => el.remove());
  });
}
function closeResult() { clearTimeout(popT); $('#pkSd')?.classList.remove('on'); $('#pkRes')?.classList.remove('on'); }
function finish(h, st, pop = true) {
  const ws = h.result?.winners || []; if (!ws.length || popHand === h.id) return;
  popHand = h.id;
  potSlide(ws);
  // each winner's stack counts up, a penny at a time, as the pot's chips land on his face (potSlide's timing)
  const seen = new Set();
  ws.forEach((w, wi) => { if (seen.has(w.key)) return; seen.add(w.key);
    const amt = ws.filter((x) => x.key === w.key).reduce((a, x) => a + x.amt, 0);
    countUp(w.key, amt, { delay: 1250 + wi * 180, ms: 1000, fmt: usd, tick: w.key === ME ? () => snd.play.chips?.(1) : null }); });
  const e = resEntry(h, h.game || st?.table?.game);
  // kept so it can be opened again (owner: easy to miss on a phone); tonight's hands also come from the database (loadHist)
  RES.splice(0, RES.length, ...[e, ...RES.filter((r) => r.id !== h.id)].sort((x, y) => y.id - x.id).slice(0, 60));
  ws.forEach((w) => feedAdd(w.key, `<b>${w.key === ME ? 'You win' : esc(nm(w.key)) + ' wins'} ${usd(w.amt)}</b>${w.hand ? `<small> · ${esc(w.hand)}</small>` : ''}`, 'win', h.id));
  drawLastBtn();
  if (pop) showRes(RES.indexOf(e), e.sd ? 9500 : 4500);
}
// one finished hand as a result box (also used for tonight's history from the database)
function resEntry(h, game) {
  const ws = h.result?.winners || [];
  const mine = h.players.find((p) => p.key === ME);
  const net = mine ? (mine.won || ws.filter((w) => w.key === ME).reduce((x, w) => x + w.amt, 0)) - mine.total : 0;
  const iWon = ws.some((w) => w.key === ME);
  // a showdown lays every hand that was shown face up, big, winners first (owner: "I want to see the cards themselves")
  const shown = h.result?.showdown ? h.players.filter((p) => !p.folded && p.cards?.length) : [];
  const won = (k) => ws.filter((w) => w.key === k).reduce((x, w) => x + w.amt, 0);
  // the cards that made each winner's hand light up (owner); the board lights the first winner's
  const made = (p) => { try { return new Set(madeCards(game, p.cards || [], h.board || [])); } catch (e) { return new Set(); } };
  const order = [...shown].sort((a, b) => won(b.key) - won(a.key));
  const hitOf = new Map(order.filter((p) => won(p.key)).map((p) => [p.key, made(p)]));
  const firstHit = order.length ? hitOf.get(order[0].key) : null;
  const sdCard = (c, set, cls) => card(c, cls + (set && set.size ? (set.has(c) ? ' hit' : ' dim') : ''));
  const lines = order.length
    ? order.map((p) => { const amt = won(p.key); return `<div class="pk-sdr ${amt ? 'w' : ''} ${p.key === ME ? 'me' : ''}">
        <span class="pk-ff">${face(p.key)}</span>
        <span class="pk-sdn"><b>${amt ? `${p.key === ME ? 'You win' : esc(nm(p.key)) + ' wins'} ${usd(amt)}` : esc(nmYou(p.key))}</b><i>${esc(p.hand || '')}</i></span>
        <span class="pk-sdc">${p.cards.map((c) => sdCard(c, hitOf.get(p.key), 'sd')).join('')}</span></div>`; }).join('')
    : ws.map((w) => `<div class="pk-pw ${w.key === ME ? 'me' : ''}"><span class="pk-ff">${face(w.key)}</span><span><b>${w.key === ME ? 'You win' : esc(nm(w.key)) + ' wins'} ${usd(w.amt)}</b>${w.hand ? `<i>${esc(w.hand)}</i>` : h.result.showdown ? '' : '<i>Everyone else folded</i>'}</span></div>`).join('');
  // only a loss needs its own line: a win is already in the winner's row
  const you = mine && mine.total > 0 && net < 0 && !iWon ? `<div class="pk-pn down">You lost ${usd(-net)} this hand</div>` : '';
  // the board as it ended, small, over the shown hands (draw has none)
  const bd = order.length && (h.board || []).length && game !== 'draw'
    ? `<div class="pk-sdb">${h.board.map((c) => sdCard(c, firstHit, 'sdb')).join('')}</div>` : '';
  const w0 = ws[0] || {};
  const win = { key: w0.key, me: iWon, line: (ws.length > 1 ? 'Split · ' : '') + (w0.key === ME ? 'You win ' : nm(w0.key) + ' wins ') + usd(w0.amt || 0), hand: w0.hand || (h.result?.showdown ? '' : 'Everyone else folded') };
  return { id: h.id, n: h.n, win, sd: !!order.length, cls: (iWon ? ' won' : '') + (order.length ? ' sd' : ''), html: bd + lines + you };
}
// tonight's hands at this table from the database (migration 061), so a late arrival or a reload still sees them
let HIST_AT = 0;
async function loadHist(force) {
  if (PRACTICE || DEMO || !ME || (!force && Date.now() - HIST_AT < 20000)) return;
  HIST_AT = Date.now();
  try {
    const { data, error } = await sb.rpc('poker_history', { tid: TID });
    if (error || !Array.isArray(data)) return;
    const have = new Set(RES.map((r) => r.id));
    const add = data.filter((h) => !have.has(h.id) && h.result?.winners?.length).map((h) => resEntry(h, h.game));
    if (!add.length) return;
    RES.splice(0, RES.length, ...RES.concat(add).sort((x, y) => y.id - x.id).slice(0, 60));
    drawLastBtn();
  } catch (e) { /* before 061 runs: this page's hands only */ }
}
// the result box: auto = closes after ms; opened again by hand = stays until tapped, ◀ ▶ step through the last hands
const RES = [];
let RESI = 0;
function resBox() {
  let d = $('#pkSd');
  if (!d) {
    d = document.createElement('div'); d.id = 'pkSd'; d.setAttribute('role', 'status');
    d.addEventListener('click', (e) => {
      const st = e.target.closest('[data-rs]');
      if (st) { e.stopPropagation(); if (!st.disabled) showRes(RESI + (+st.dataset.rs)); return; }
      d.classList.remove('on');
    });
  }
  if (d.parentNode !== stage) stage.appendChild(d);
  return d;
}
function showRes(i, ms) {
  const r = RES[i]; if (!r) return;
  RESI = i;
  const box = resBox();
  $('#pkRes')?.classList.remove('on');
  // older hands are further along the list, so ◀ (older) = +1
  const nav = ms ? '' : `<div class="pk-sdh"><button type="button" class="pk-sdx" data-rs="1" aria-label="Older hand" ${i >= RES.length - 1 ? 'disabled' : ''}>◀</button>
    <span>${r.n ? 'Hand ' + r.n : 'Last hand'}${i ? '' : ' · latest'}</span><button type="button" class="pk-sdx" data-rs="-1" aria-label="Newer hand" ${i ? '' : 'disabled'}>▶</button></div>`;
  box.className = 'pk-pop on' + r.cls + (ms ? '' : ' hold');
  box.innerHTML = nav + r.html + (ms ? '' : '<div class="pk-sdt">Tap to close</div>');
  clearTimeout(popT);
  if (ms) { popUntil = Date.now() + ms; popT = setTimeout(() => box.classList.remove('on'), ms); }
}
// Hand history (owner, Dec 2026): every hand that ended while this page was open, newest first, under the bar;
// tap one and its result box comes back on the felt. 5 show, Show all opens the rest.
let HIST_ALL = false;
function drawLastBtn() {
  const el = $('#pkHist'); if (!el) return;
  el.hidden = !RES.length;
  if (!RES.length) { el.innerHTML = ''; return; }
  if (!el.dataset.tap) {
    el.dataset.tap = 1;
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-hall]')) { HIST_ALL = !HIST_ALL; drawLastBtn(); return; }
      const r = e.target.closest('[data-hi]'); if (!r) return;
      showRes(+r.dataset.hi);
      // bring the box to the middle of what's visible under the pinned header
      const bx = $('#pkSd').getBoundingClientRect(), hdr = document.querySelector('header')?.getBoundingClientRect().bottom || 0;
      const pinned = Math.max(hdr, ...[...document.querySelectorAll('.s4-sub')].map((x) => x.getBoundingClientRect().bottom));
      window.scrollBy({ top: (bx.top + bx.height / 2) - (pinned + (innerHeight - pinned) / 2), behavior: 'smooth' });
    });
  }
  const rows = (HIST_ALL ? RES : RES.slice(0, 5)).map((r, i) => {
    const w = r.win || {};
    return `<button type="button" class="pk-hr ${w.me ? 'me' : ''}" data-hi="${i}"><span class="pk-hno">${r.n || '–'}</span>
      <span class="pk-ff">${w.key ? face(w.key) : ''}</span><span class="pk-hw"><b>${esc(w.line || '')}</b><i>${esc(w.hand || '')}</i></span>
      <span class="pk-hgo" aria-hidden="true">›</span></button>`;
  }).join('');
  el.innerHTML = `<div class="pk-lh"><h2>Hand history</h2><span class="pk-hk">Tap a hand to see it</span></div>
    <div class="pk-lt pk-hl">${rows}</div>${RES.length > 5 ? `<button type="button" class="pk-hall" data-hall>${HIST_ALL ? 'Show less' : `Show all ${RES.length}`}</button>` : ''}`;
}

// what changed since the last load, as table sounds
function sounds(a, b) {
  const h = b.hand; if (!a || !h) return;
  if (view() !== 'room' && !mySeat()) return;   // nothing from the lobby unless you're sitting in
  const ah = a.hand;
  if (ah?.id !== h.id) { snd.play.deal(h.players.length); if (myTurn()) setTimeout(() => myTurn() && snd.play.turn(), 700); return; }
  if (h.street === 'done' && ah.street !== 'done') { snd.play.win(h.result?.winners?.some((w) => w.key === ME)); return; }
  const nb = (h.board || []).length - (ah.board || []).length;
  if (nb > 0) { setTimeout(() => snd.play.board(nb), 150); }
  for (const p of h.players) {
    const q = ah.players.find((x) => x.seat === p.seat);
    if (!q || p.last === q.last || !p.last) continue;
    if (/^drew (\d)/.test(p.last)) snd.play.card(+p.last.slice(5), 0.09);
    else if (p.last === 'stands pat') snd.play.check();
    else if (p.last === 'fold') snd.play.fold();
    else if (p.last === 'check') snd.play.check();
    else snd.play.chips(/all in/.test(p.last) ? 7 : 3);
  }
  if (myTurn() && !(ah.to_act === h.to_act && ah.street === h.street && a.hand.cur_bet === h.cur_bet)) snd.play.turn();
}
let SOUND = snd.on;
// still your turn: a soft reminder every 15 s (4 at most), and one more with 10 s left on the clock
let nudgeT = null, nudgeKey = '';
function nudges() {
  const h = S?.hand, key = myTurn() ? `${h.id}|${h.street}|${h.to_act}|${h.cur_bet}` : '';
  if (key === nudgeKey) return;
  nudgeKey = key; clearInterval(nudgeT); nudgeT = null;
  if (!key) return;
  let n = 0, warned = false;
  nudgeT = setInterval(() => {
    if (!myTurn() || nudgeKey !== key) { clearInterval(nudgeT); return; }
    n++;
    const left = !noClock() && S.hand.deadline ? (Date.parse(S.hand.deadline) - (Date.now() + OFF)) / 1000 : Infinity;
    if (!warned && left <= 10 && left > 0) { warned = true; snd.play.nudge(); return; }
    if (n % 15 === 0 && n <= 60) snd.play.nudge();
  }, 1000);
}
function setSound(v) { SOUND = v; snd.setOn(v); const b = $('#pkSound'); if (b) { b.setAttribute('aria-pressed', String(v)); b.classList.toggle('off', !v); b.setAttribute('aria-label', v ? 'Sound on' : 'Sound off'); } }

// your turn: a soft buzz on phones that can, and the tab title
function ping() {
  try { navigator.vibrate?.(60); } catch (e) {}
  if (document.hidden) { const t = document.title; document.title = 'Your turn · ' + t.replace(/^Your turn · /, ''); addEventListener('focus', () => { document.title = t.replace(/^Your turn · /, ''); }, { once: true }); }
}

async function rpc(fn, args, noTable) {
  if (DEMO) { toast('This is the demo table. Log in and open /poker/ to play.'); return; }
  if (LOCAL) { try { PR.call(fn, args); } catch (e) { toast(e.message); } PR.tick(); await load(); return; }
  if (busy) return; busy = true;
  try { const { error } = await sb.rpc(RP(fn), noTable ? args : { tid: TID, ...args }); if (error) throw error; }
  catch (e) { toast(errMsg(e)); }
  finally { busy = false; }
  await load();
}

// ---------------------------------------------------------------- the money
// poker_buyins rows summed per member per night: in = bought in, out = cashed out + what's in
// front of him now. Net = out - in. The site keeps score only; the money moves on Venmo.
let MV = 'night';
function nightName(d) {
  if (!d) return 'Tonight';
  const today = new Date(Date.now() + OFF - 8 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (d === today) return 'Tonight';
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
// ---------------------------------------------------------------- the bank (migration 051)
// The commish is the banker. Guys Venmo him, then tap Add (counts right away; he ticks it off when it lands).
// Sitting down / rebuys come out of your bank, standing up puts your stack back. He pays out any time.
const BANKER = root.dataset.banker || '';
const bankRow = (k) => (S?.bank || []).find((r) => r.key === k) || { key: k, bal: 0, table: 0, added: 0, waiting: 0, paid: 0 };
const myBal = () => PRACTICE ? 1e9 : bankRow(ME).bal;
// what sitting down gives him: the chips he left this game with, else the buy-in (the database decides: poker_back, migration 099)
let BACK = null, BACKID = '';
const sitCost = () => (DEMO ? DSEAT?.stack : BACK) ?? S.table.buy_in;
const backSame = () => DEMO ? !!DSEAT : BACK != null && BACK !== S.table.buy_in;
async function loadBack() {
  if (DEMO || PRACTICE || !ME || !S) return;
  const t = S.table, id = mySeat() ? '' : `${myBal()}|${t.buy_in}|${t.bb}|${t.fun}|${S.seats.length > 0}`;
  if (id === BACKID) return;
  BACKID = id; if (!id) { BACK = null; return; }
  const { data } = await sb.rpc('poker_back', { tid: TID });          // no such function yet = the buy-in, like before
  if (id === BACKID) { BACK = data ?? null; draw(); }
}
const canBuy = (c) => DEMO || PRACTICE || !!S?.table?.fun || myBal() >= c;   // a for-fun table never asks the bank
const when = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
let ADD = 2000, ADDWHO = null, ADDAMT = '20', PAYAMT = null, PAYK = null, RESETK = null, CLOSING = false, WIPING = false;      // the add amount picked; the bank row the banker is paying out
function bankPanel() {
  const r = bankRow(ME), mine = (S.moves || []).filter((m) => m.key === ME);
  const opts = [2000, 5000, 10000], own = !opts.includes(ADD);
  return `<div class="pk-set pk-bnk">
    <div class="pk-bt"><span class="pk-sl2 pk-d">Your bank</span><b class="pk-d">${usd(r.bal)}</b>${r.table ? `<span>+ ${usd(r.table)} at the table</span>` : ''}</div>
    <div class="pk-sr"><span class="pk-sl2 pk-d">Add money</span><div class="pk-sto eq a">${opts.map((c) => `<button class="pk-chip pk-d ${c === ADD ? 'on' : ''}" data-add="${c}">${usd(c)}</button>`).join('')}
      <label class="pk-own ${own ? 'on' : ''}">$<input id="pkAddOwn" type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="Other" value="${own ? ADD / 100 : ''}" aria-label="Other amount, dollars"></label></div></div>
    <p class="pk-fine">Venmo ${esc(nm(BANKER))} ${usd(ADD)} first, then tap Add. It counts right away; ${esc(nm(BANKER))} checks it off when it lands. Your winnings stay here for the next game. Cash out sends ${esc(nm(BANKER))} a note to Venmo you what's in your bank.</p>
    <div class="pk-acts"><button class="pk-b mint pk-d" data-x="add">Add ${usd(ADD)}</button>${r.ask
      ? '<button class="pk-b ghost pk-d" data-x="askX">Never mind</button>'
      : `<button class="pk-b ghost pk-d" data-x="ask" ${r.bal > 0 ? '' : 'disabled'}>Cash out ${usd(r.bal)}</button>`}</div>
    ${r.ask ? `<p class="pk-ask"><span class="pk-dot"></span>You asked to cash out. ${esc(nm(BANKER))} will Venmo you ${usd(r.bal)}.</p>` : ''}
    ${mine.length ? `<div class="pk-mv">${mine.slice(0, 8).map((m) => `<div class="pk-mr"><span>${when(m.at)}</span><span>${m.kind === 'add' ? 'Added' : m.kind === 'ask' ? 'Asked to cash out' : 'Paid out'}</span>
        <b class="pk-d">${m.kind === 'add' ? '+' : m.kind === 'ask' ? '' : '−'}${usd(m.amt)}</b>${m.kind === 'add' && !m.ok ? `<span class="pk-wt">Not in yet</span><button class="pk-lk" data-undo="${m.id}">Undo</button>` : '<span></span><span></span>'}</div>`).join('')}</div>` : ''}
  </div>`;
}
// banker: cash someone out for all of his bank or part of it; the rest stays in his bank (owner, Dec 2026: Graham wanted $100 of $140)
const payLeft = (r, c) => c > 0 && c < r.bal ? `Leaves ${usd(r.bal - c)} in his bank` : c >= r.bal ? 'Empties his bank' : '';
function payPanel(r) {
  if (!IS_COMMISH || PAYK !== r.key) return '';
  const amt = PAYAMT ?? (r.bal / 100).toFixed(r.bal % 100 ? 2 : 0), c = Math.round(+amt * 100) || 0;
  return `<div class="pk-po" data-bal="${r.bal}"><span>Cash out ${esc(nm(r.key))} <em class="pk-pol">${payLeft(r, c)}</em></span>
    <label class="pk-own on">$<input id="pkPayAmt" type="number" min="0.01" step="0.01" max="${(r.bal / 100).toFixed(2)}" inputmode="decimal" value="${esc(amt)}" aria-label="Send him, dollars"></label>
    <div class="pk-acts"><button class="pk-b pk-d" data-x="paid" ${c > 0 && c <= r.bal ? '' : 'disabled'}>Sent ${usd(Math.min(c, r.bal))}</button><button class="pk-b ghost pk-d" data-x="payAll">All</button><button class="pk-b ghost pk-d" data-x="payX">Cancel</button></div></div>`;
}
function bankBoard() {
  const rows = (S.bank || []).slice().sort((a, b) => (b.bal + b.table) - (a.bal + a.table));
  const head = `<div class="pk-lr b hd" role="row"><span></span><span>Player</span><span>Bank</span><span class="w">At table</span><span class="w">Put in</span><span class="w">Paid out</span><span>Up / down</span></div>`;
  const body = rows.map((r, i) => {
    const net = r.bal + r.table + r.paid - r.added;
    const pay = r.ask && r.bal > 0 ? '' : payPanel(r);
    return `<div class="pk-lr b ${r.key === ME ? 'me' : ''}" role="row"><span class="pk-n">${i + 1}</span><span class="pk-lp">${face(r.key)}<b>${esc(nm(r.key))}</b></span>
      <span class="pk-bb">${usd(r.bal)}${IS_COMMISH && r.bal > 0 && PAYK !== r.key ? `<button class="pk-lk" data-pay="${r.key}">Cash out</button>` : ''}${IS_COMMISH && PAYK !== r.key && RESETK !== r.key ? `<button class="pk-lk" data-reset="${r.key}">Reset</button>` : ''}</span>
      <span class="w">${r.table ? usd(r.table) : '—'}</span><span class="w">${usd(r.added)}</span><span class="w">${r.paid ? usd(r.paid) : '—'}</span>${netCell(net)}</div>${pay}${resetConf(r.key)}`;
  }).join('');
  const held = rows.reduce((t, r) => t + r.added - r.waiting - r.paid, 0), waiting = rows.reduce((t, r) => t + r.waiting, 0);
  const pend = IS_COMMISH ? (S.moves || []).filter((m) => m.kind === 'add' && !m.ok) : [];
  const asks = IS_COMMISH ? rows.filter((r) => r.ask && r.bal > 0) : [];
  const keys = Object.keys(NAMES).filter((k) => !GONE.includes(k)).sort((a, b) => nm(a).localeCompare(nm(b)));
  return `<div class="pk-lt" role="table">${head}${body || '<div class="pk-none">Nobody has money in the bank yet.</div>'}</div>
    <div class="pk-pay"><h3 class="pk-d">The banker: ${esc(nm(BANKER))}</h3>
      <p class="pk-held">Holding <b>${usd(held)}</b>${waiting ? ` · <span>${usd(waiting)} not in yet</span>` : ''}</p>
      ${asks.length ? `<div class="pk-mv pk-asks">${asks.map((r) => `<div class="pk-mr k">${face(r.key)}<span><b>${esc(nm(r.key))}</b> wants to cash out</span><b class="pk-d">${usd(r.bal)}</b><span>${when(r.ask)}</span>
          <div class="pk-acts"><button class="pk-b mint pk-d" data-payall="${r.key}">Sent all ${usd(r.bal)}</button><button class="pk-b ghost pk-d" data-pay="${r.key}">Send part</button></div></div>${payPanel(r)}`).join('')}</div>` : ''}
      ${pend.length ? `<div class="pk-mv">${pend.map((m) => `<div class="pk-mr k">${face(m.key)}<span><b>${esc(nm(m.key))}</b> added</span><b class="pk-d">${usd(m.amt)}</b><span>${when(m.at)}</span>
          <div class="pk-acts"><button class="pk-b pk-d" data-ok="${m.id}">Got it</button><button class="pk-b ghost pk-d" data-undo="${m.id}">Remove</button></div></div>`).join('')}</div>` : ''}
      ${IS_COMMISH && keys.length ? `<div class="pk-af"><select class="pk-in" id="pkAddWho" aria-label="Who">${keys.map((k) => `<option value="${k}"${k === ADDWHO ? ' selected' : ''}>${esc(nm(k))}</option>`).join('')}</select>
        <label class="pk-own on">$<input id="pkAddFor" type="number" min="1" max="1000" step="1" inputmode="numeric" value="${esc(ADDAMT)}" aria-label="Amount, dollars"></label>
        <div class="pk-acts"><button class="pk-b ghost pk-d" data-x="addFor">Add for him</button></div></div>` : ''}
      ${IS_COMMISH ? (WIPING ? `<div class="pk-po"><span>Reset everyone to $0? Every bank, buy-in and stat goes away (The money board too). For test money; there's no undo.${S.seats.length ? ' Close the table first.' : ''}</span>
        <div class="pk-acts"><button class="pk-b pk-d" data-x="wipe" ${S.seats.length ? 'disabled' : ''}>Reset everyone</button><button class="pk-b ghost pk-d" data-x="wipeX">Cancel</button></div></div>`
        : '<div class="pk-cls q"><button class="pk-lk" data-x="wipeAsk">Reset everyone\'s bank and stats</button></div>') : ''}
      <p class="pk-fine">Guys Venmo the banker, then add it here. The banker pays out from a bank whenever someone asks (after a night or at the end of the season). Up / down = what he's won or lost overall. The site never moves money; it keeps the books.</p></div>`;
}
// commish: close the table for everyone (poker_close, migration 059): a hand still going is called off, everyone's stack is cashed out
function closeHtml() {
  if (!IS_COMMISH || PRACTICE || DEMO || !S?.seats?.length) return '';
  return CLOSING ? `<div class="pk-cls"><span>Close the table for everyone? A hand still going is called off and everyone gets back what he put in. Every stack goes back to its bank and all ${S.seats.length} seat${S.seats.length === 1 ? '' : 's'} clear.</span>
      <div class="pk-acts"><button class="pk-b pk-d" data-x="close">Close the table</button><button class="pk-b ghost pk-d" data-x="closeX">Cancel</button></div></div>`
    : '<div class="pk-cls q"><button class="pk-lk" data-x="closeAsk">Close the table for everyone</button></div>';
}
// the commish's per-player Reset (poker_reset, migration 060): Bank board and All time rows share this confirm
const resetConf = (k) => IS_COMMISH && RESETK === k ? `<div class="pk-po"><span>Reset ${esc(nm(k))} to $0? His bank, his buy-ins (The money board too) and his stats go away. Nobody else is touched. For test money.</span>
        <div class="pk-acts"><button class="pk-b pk-d" data-x="reset">Reset to $0</button><button class="pk-b ghost pk-d" data-x="resetX">Cancel</button></div></div>` : '';
const netCell = (n) => `<span class="pk-net ${n > 0 ? 'up' : n < 0 ? 'dn' : ''}">${n > 0 ? '+' : ''}${usd(n)}</span>`;
// a reload (every move, the 15 s check) redraws the boards: never while the banker is in a drop-down or typing an amount there
// (owner: the Add-for-someone name box kept snapping shut); it catches up once he leaves the box
let LB_LATER = false;
lbBox.addEventListener('focusout', () => { if (LB_LATER) setTimeout(() => { if (LB_LATER && !busyBox()) { LB_LATER = false; lb(); } }, 400); });
const busyBox = () => { const a = document.activeElement; return !!a && lbBox.contains(a) && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName); };
function lb() {
  if (busyBox()) { LB_LATER = true; return; }
  drawStats();
  if (PRACTICE) {
    const st = S?.stats || [];
    lbBox.innerHTML = st.length ? `<div class="pk-lh"><h2 class="pk-d">This session</h2></div>
      <div class="pk-lt" role="table"><div class="pk-lr a hd" role="row"><span></span><span>Player</span><span class="w"></span><span>Net</span><span class="w">Hands</span><span>Won</span><span class="w">Biggest pot</span></div>
      ${st.map((r, i) => `<div class="pk-lr a ${r.key === ME ? 'me' : ''}" role="row"><span class="pk-n">${i + 1}</span><span class="pk-lp">${face(r.key)}<b>${esc(nm(r.key))}</b></span><span class="w"></span>${netCell(r.net)}<span class="w">${fmt(r.hands)}</span><span>${fmt(r.won)}</span><span class="w">${r.best ? usd(r.best) : '—'}</span></div>`).join('')}</div>
      <p class="pk-fine">Play chips. Nothing here counts or touches your bank, and it starts over when ${LOCAL ? 'you leave the page' : 'the last guy leaves the table'}.</p>` : '';
    return;
  }
  const money = S?.money || [];
  if (!money.length && !(S?.stats || []).length && !(S?.bank || []).length) { lbBox.innerHTML = ''; return; }
  const night = S.night;
  const sum = (list) => { const m = {}; list.forEach((r) => { const x = (m[r.key] ||= { key: r.key, in: 0, out: 0 }); x.in += r.in; x.out += r.out; });
    return Object.values(m).map((r) => ({ ...r, net: r.out - r.in })).sort((a, b) => b.net - a.net); };
  const nightRows = sum(money.filter((r) => r.night === night));
  const stats = Object.fromEntries((S.stats || []).map((r) => [r.key, r]));
  const allRows = sum(money).map((r) => ({ ...r, ...(stats[r.key] ? { hands: stats[r.key].hands, won: stats[r.key].won, best: stats[r.key].best } : {}) }));
  const v = MV, rows = v === 'night' ? nightRows : allRows;
  const champ = v === 'night' ? nightWinner(night, nightRows, money, sum) : '';
  const face2 = (k) => `<span class="pk-lp">${face(k)}<b>${esc(nm(k))}</b></span>`;
  const head = v === 'night'
    ? '<div class="pk-lr n hd" role="row"><span></span><span>Player</span><span>Bought in</span><span class="w">Cashed out</span><span>Net</span></div>'
    : '<div class="pk-lr a hd" role="row"><span></span><span>Player</span><span class="w">Bought in</span><span>Net</span><span class="w">Hands</span><span>Won</span><span class="w">Biggest pot</span></div>';
  const body = rows.map((r, i) => v === 'night'
    ? `<div class="pk-lr n ${r.key === ME ? 'me' : ''}" role="row"><span class="pk-n">${i + 1}</span>${face2(r.key)}<span>${usd(r.in)}</span><span class="w">${usd(r.out)}</span>${netCell(r.net)}</div>`
    : `<div class="pk-lr a ${r.key === ME ? 'me' : ''}" role="row"><span class="pk-n">${i + 1}</span><span class="pk-lp">${face(r.key)}<b>${esc(nm(r.key))}</b>${IS_COMMISH && RESETK !== r.key ? `<button class="pk-lk pk-rs" data-reset="${r.key}">Reset</button>` : ''}</span><span class="w">${usd(r.in)}</span>${netCell(r.net)}<span class="w">${fmt(r.hands || 0)}</span><span>${fmt(r.won || 0)}</span><span class="w">${r.best ? usd(r.best) : '—'}</span></div>${resetConf(r.key)}`).join('');
  lbBox.innerHTML = `<div class="pk-lh"><h2 class="pk-d">The money</h2>
      <div class="pk-seg pk-d" id="pkMv"><span class="thumb"></span><button data-mv="night" class="${v === 'night' ? 'on' : ''}">${esc(nightName(night))}</button><button data-mv="all" class="${v === 'all' ? 'on' : ''}">All time</button><button data-mv="bank" class="${v === 'bank' ? 'on' : ''}">Bank</button></div></div>
    ${v === 'bank' ? (lobbyBank() ? bankPanel() : '') + bankBoard() : `${champ}<div class="pk-lt" role="table">${head}${body || '<div class="pk-none">No buy-ins yet.</div>'}</div>${v === 'night' ? pastNights(money, sum) : ''}`}`;
  segThumb($('#pkMv'), true);
}
// Stats (owner, Dec 2026: "what the pros track"; migration 093 poker_stat_board): a card per man. Plays / Raises count from
// when 093 went in (tracked), the rest of what's on the old board (hands, won, biggest pot) goes back further.
let STATB = null, STAT_AT = 0, STAT_I = false;
async function loadStats() {
  if (DEMO) { STATB = (S?.stats || []).map((r, i) => ({ ...r, tracked: r.hands, vpip: Math.round(r.hands * (.22 + i * .05)), pfr: Math.round(r.hands * (.09 + i * .02)),
    sd: Math.round(r.won * 1.4), sd_won: Math.round(r.won * .8), folded_win: 2 + i * 3,
    best_hand: ['Full house, kings full of 4s', 'Flush, ace high', 'Four 9s', 'Straight, ten high', 'Three jacks', 'Two pair, aces and 8s'][i % 6] })); drawStats(); return; }
  if (PRACTICE || !ME || Date.now() - STAT_AT < 30000) return;
  STAT_AT = Date.now();
  try { const { data, error } = await sb.rpc('poker_stat_board'); if (!error && Array.isArray(data)) { STATB = data; drawStats(); } } catch (e) {}
}
const pct = (a, b) => b > 0 ? Math.round(100 * a / b) + '%' : '—';
const STAT_HELP = [
  ['Hands', 'Hands he was dealt in on.'],
  ['Won', 'How often he took the pot (or a share of it).'],
  ['Plays', 'How often he put money in before the flop by choice: a call, bet or raise. Posting a blind doesn\'t count. Pros sit around 20-30%.'],
  ['Raises', 'How often he raised before the flop.'],
  ['Showdowns', 'Hands that got to the cards being turned over, and how many of those he won.'],
  ['Biggest pot', 'The most he won in one hand.'],
  ['Best hand', 'The best hand he turned over at a showdown.'],
  ['Folded the winner', 'Hands he folded that would have won. Only counted once the hand is over, so it never gives away a fold.'],
];
// Stats sit in their own box right under The money (owner, Dec 2026: the switch hid them), always open.
function drawStats() {
  if (!stBox) return;
  if (STATB == null && !PRACTICE) loadStats();
  const rows = PRACTICE ? [] : (STATB || []).filter((r) => r.hands > 0 || r.tracked > 0);
  stBox.innerHTML = rows.length ? `<div class="pk-lh"><h2 class="pk-d">Stats</h2></div>${statBoard()}` : '';
}
function statBoard() {
  if (STATB == null) { loadStats(); return '<div class="pk-none">Loading…</div>'; }
  const rows = STATB.filter((r) => r.hands > 0 || r.tracked > 0);
  if (!rows.length) return '<div class="pk-none">No hands played yet.</div>';
  const item = (l, v, sub) => `<div class="pk-sti"><span class="pk-stl">${l}</span><b class="pk-stv">${v}${sub ? `<small>${sub}</small>` : ''}</b></div>`;
  return `<div class="pk-sth"><span>Cash games only. Friendly and Practice don\u2019t count.</span><button class="pk-i" data-x="statInfo" aria-expanded="${STAT_I}" aria-label="What the stats mean">${I_MARK}</button></div>
    ${STAT_I ? `<dl class="pk-sthelp">${STAT_HELP.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}<dd class="pk-fine">Plays and Raises count from Dec 30, 2026 on.</dd></dl>` : ''}
    <div class="pk-stg">${rows.map((r) => `<div class="pk-stc ${r.key === ME ? 'me' : ''}"><div class="pk-stn">${face(r.key)}<b class="pk-d">${esc(nm(r.key))}</b></div>
      <div class="pk-sts">${item('Hands', fmt(r.hands))}${item('Won', pct(r.won, r.hands), fmt(r.won))}
        ${item('Plays', pct(r.vpip, r.tracked))}${item('Raises', pct(r.pfr, r.tracked))}
        ${item('Showdowns', r.sd ? `${fmt(r.sd_won)} of ${fmt(r.sd)}` : '—', r.sd ? pct(r.sd_won, r.sd) : '')}${item('Folded the winner', fmt(r.folded_win || 0))}
        ${item('Biggest pot', r.best ? usd(r.best) : '—')}${item('Best hand', r.best_hand ? esc(r.best_hand) : '—')}</div></div>`).join('')}</div>`;
}
// the night's winner (owner, Dec 2026): whoever is up the most for the poker night (8 AM-8 AM Eastern) wins it.
// Leaving early is fine: what he cashed out counts. Worked out from the money rows (cash games only; Friendly tables never count).
const CUP = '<svg class="pk-cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v5a5 5 0 0 1-10 0V3Z" fill="#f6c835"/><path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5a3.5 3.5 0 0 1-3.5 3.5" fill="none" stroke="#f6c835" stroke-width="1.8"/><path d="M10.5 13h3v4h-3z" fill="#f6c835"/><path d="M7.5 18h9a1 1 0 0 1 1 1v2h-11v-2a1 1 0 0 1 1-1Z" fill="#f6c835"/></svg>';
const nightNow = () => new Date(Date.now() + OFF - 8 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const topOf = (rows) => { const t = rows[0]; return t && t.net > 0 ? rows.filter((r) => r.net === t.net) : []; };
function nightWinner(night, rows, money, sum) {
  const top = topOf(rows); if (!top.length) return '';
  const live = night === nightNow(), who = top.map((r) => esc(nm(r.key))).join(' & ');
  return `<div class="pk-win ${live ? 'live' : ''}">${CUP}<span class="pk-winf">${top.map((r) => face(r.key)).join('')}</span>
    <span class="pk-wint"><span class="pk-winl pk-d">${live ? (top.length > 1 ? 'Tied for the lead' : 'Leading tonight') : top.length > 1 ? 'Shared the night' : 'Won the night'}</span><b class="pk-d">${who}</b></span>
    <b class="pk-winn pk-d">+${usd(top[0].net)}</b></div>`;
}
// every finished night's winner, newest first, with how many nights each man has won
let NIGHTS_ALL = false;
function pastNights(money, sum) {
  const today = nightNow(), nights = [...new Set(money.map((r) => r.night))].filter((d) => d && d < today).sort().reverse();
  const won = nights.map((d) => ({ d, top: topOf(sum(money.filter((r) => r.night === d))) })).filter((n) => n.top.length);
  if (!won.length) return '';
  const tally = {}; won.forEach((n) => n.top.forEach((r) => { tally[r.key] = (tally[r.key] || 0) + 1; }));
  const list = NIGHTS_ALL ? won : won.slice(0, 5);
  return `<div class="pk-nts"><h3 class="pk-d">Poker night winners</h3>
    <div class="pk-ntt">${Object.entries(tally).sort((a, b) => b[1] - a[1] || nm(a[0]).localeCompare(nm(b[0]))).map(([k, n]) => `<span class="pk-ntc">${face(k)}<span class="pk-d">${esc(nm(k))}</span><b class="pk-d">${n}</b></span>`).join('')}</div>
    <div class="pk-lt pk-ntl">${list.map((n) => `<div class="pk-ntr">${CUP}<span>${esc(nightName(n.d))}</span><span class="pk-lp">${n.top.map((r) => face(r.key)).join('')}<b>${n.top.map((r) => esc(nm(r.key))).join(' & ')}</b></span><span class="pk-net up">+${usd(n.top[0].net)}</span></div>`).join('')}</div>
    ${won.length > 5 ? `<button class="pk-lk" data-x="nightsAll">${NIGHTS_ALL ? 'Show less' : `All ${won.length} nights`}</button>` : ''}</div>`;
}
function segThumb(seg, now) {
  if (!seg) return;
  const on = seg.querySelector('button.on'), th = seg.querySelector('.thumb'); if (!on || !th) return;
  if (now) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (now) { void th.offsetWidth; th.style.transition = ''; }
}

// ---------------------------------------------------------------- stakes + set-up
let IS_COMMISH = false, STAKES_OPEN = false;
const BUYINS = [500, 1000, 2000, 5000, 10000];
// the game / buy-in / table / card back rows (v = the picks shown: the table's, or the set-up card's)
// blinds: big blind = buy-in / depth (Standard = 100 big blinds deep); small blind = half. Any big blind up to 1/10 of the buy-in.
// turn clock (poker_clock, migration 053): NOCLOCK = a day = no clock
const NOCLOCK = 86400, CLOCKS = [{ name: '30 sec', s: 30 }, { name: '90 sec', s: 90 }, { name: 'No clock', s: NOCLOCK }];
const noClock = () => (S?.table?.turn_s || 30) >= NOCLOCK;
const DEPTHS = [{ name: 'Smaller', n: 200 }, { name: 'Standard', n: 100 }, { name: 'Bigger', n: 50 }];
const bbFor = (c, n) => Math.max(2, Math.round(c / n));
const bbFit = (c, b) => Math.min(Math.max(2, b), Math.floor(c / 10));
const pair = (b) => `${usd(Math.max(1, Math.floor(b / 2)))}/${usd(b)}`;
// The set-up / Table settings card (owner, Dec 2026: the wall of bubbles felt crowded): the games as a short list (name, one line,
// Rules), then one row per setting showing what's picked; a tap opens that row's choices (one open at a time, all the same size).
let OPENROW = null;
const DD = '<svg class="pk-dd" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';
function optRow(key, label, value, body) {
  const o = OPENROW === key;
  return `<div class="pk-o ${o ? 'open' : ''}"><button class="pk-oh" data-open="${key}" aria-expanded="${o}"><span class="pk-ol pk-d">${label}</span><span class="pk-ov">${value}</span>${DD}</button>${o ? `<div class="pk-ob">${body}</div>` : ''}</div>`;
}
function gameList(v) {
  return `<div class="pk-gml" role="radiogroup" aria-label="Game">${GAMES.map((x) => `<div class="pk-g ${x.key === v.game ? 'on' : ''}">
      <button class="pk-gb" data-game="${x.key}" role="radio" aria-checked="${x.key === v.game}"><i class="pk-gr"></i><span><b class="pk-d">${esc(x.name)}</b><small>${esc(x.blurb || '').replace(' | ', ' <br class="pk-gbr">')}</small></span></button>
      <button class="pk-gi pk-d" data-rules="${x.key}" aria-label="How to play ${esc(x.name)}">Rules</button></div>`).join('')}</div>`;
}
function setRows(v, bots, who = '') {
  if (v.bb == null) v.bb = bbFor(v.cents, 100);
  const own = !BUYINS.includes(v.cents), dep = DEPTHS.find((d) => bbFor(v.cents, d.n) === v.bb), felt = FELTS.find((f) => f.key === v.felt) || FELTS[0] || {};
  const clock = CLOCKS.find((c) => c.s === (v.turn || 30)) || CLOCKS[0];
  const seg = (cls, items) => `<div class="pk-sg ${cls}">${items}</div>`;
  const rows = [
    // Money stays open, never folded (owner, Dec 2026: a real-money table was too easy to make by accident)
    bots == null && !PRACTICE ? `<div class="pk-o pk-om"><div class="pk-omh"><span class="pk-ol pk-d">Money</span>${seg('n2', [[1, 'Friendly'], [0, 'Cash game']].map(([k, n]) => `<button class="pk-sgb pk-d ${!!k === !!v.fun ? 'on' : ''}" data-fun="${k}" aria-pressed="${!!k === !!v.fun}">${n}</button>`).join(''))}</div>`
      + `<p class="pk-fine">${v.fun ? 'Play chips. Nobody\'s bank is touched.' : 'Buy-ins come out of each player\'s bank.'}</p></div>` : '',
    who,
    bots != null ? optRow('bots', 'NFL players', String(bots), seg('n5', [1, 2, 3, 4, 5].map((k) => `<button class="pk-sgb pk-d ${k === bots ? 'on' : ''}" data-bots="${k}">${k}</button>`).join(''))) : '',
    optRow('buyin', 'Buy-in', usd(v.cents), seg('n6', BUYINS.map((c) => `<button class="pk-sgb pk-d ${c === v.cents ? 'on' : ''}" data-stake="${c}">${usd(c)}</button>`).join('')
      + `<label class="pk-sgb pk-sgi ${own ? 'on' : ''}">$<input id="pkOwn" type="number" min="1" max="10000" step="1" inputmode="numeric" placeholder="Other" value="${own ? v.cents / 100 : ''}" aria-label="Other buy-in, dollars"></label>`)),
    optRow('blinds', 'Blinds', `${dep ? dep.name + ' · ' : ''}${pair(v.bb)}`, seg('n4', DEPTHS.map((d) => { const b = bbFor(v.cents, d.n); return `<button class="pk-sgb pk-d ${dep && b === v.bb ? 'on' : ''}" data-bb="${b}">${d.name}</button>`; }).join('')
      + `<label class="pk-sgb pk-sgi ${dep ? '' : 'on'}">$<input id="pkOwnBB" type="number" min="0.02" step="0.01" inputmode="decimal" placeholder="Own" value="${dep ? '' : (v.bb / 100).toFixed(2)}" aria-label="Your own big blind, dollars"></label>`)
      + `<p class="pk-fine">Small / big blind. Standard = 100 big blinds in a buy-in; Smaller plays longer, Bigger faster.</p>`),
    optRow('clock', 'Turn clock', clock.name, seg('n3', CLOCKS.map((c) => `<button class="pk-sgb pk-d ${c.s === clock.s ? 'on' : ''}" data-clock="${c.s}">${c.name}</button>`).join(''))),
    optRow('look', BACKS.length > 1 ? 'Table + cards' : 'Table color', `<i class="pk-ovs" style="background:${felt.felt}"></i>${esc(felt.name || '')}`,
      `<div class="pk-look">${FELTS.map((f) => `<button class="pk-sw ${f.key === felt.key ? 'on' : ''}" data-felt="${f.key}" aria-label="${esc(f.name)} table" title="${esc(f.name)}"><i style="background:${f.felt}"></i></button>`).join('')}
        ${BACKS.length > 1 ? `<span class="pk-lsep"></span>${BACKS.map((b) => `<button class="pk-bk ${b.key === v.back ? 'on' : ''}" data-cback="${b.key}" aria-label="${esc(b.name)}" title="${esc(b.name)}">${backHtml('', b)}</button>`).join('')}` : ''}</div>`),
  ];
  return `${gameList(v)}<div class="pk-os">${rows.join('')}</div>`;
}
// a little table at the top of the set-up screen: the felt and the card backs picked so far
function preview(v) {
  const f = FELTS.find((x) => x.key === v.felt) || FELTS[0] || {};
  return `<div class="pk-prev" aria-hidden="true" style="--felt:${f.felt};--felt2:${f.felt2 || f.felt}"><div class="pk-pfelt"><span class="pk-logo">${FELT_LOGO}</span><span class="pk-pc">${backHtml()}${backHtml()}</span></div></div>`;
}
// Now or later (owner, Dec 2026: "fill out all the details and then pick a date and a time and schedule the match").
// Scheduling saves the picks on the table (poker_game / _stakes / _blinds / _look / _clock / _fun, anyone while it's empty) and the
// time (poker_schedule = next_at): the home banner shows it, with Add to calendar and a reminder the day before.
let WHEN = 'now';
const CAL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function defaultAt() { const x = new Date(); x.setHours(21, 0, 0, 0); if (x < new Date()) x.setDate(x.getDate() + 1); return x; }
// A row with the other settings, Now | Later (owner, Dec 2026: at the bottom, "Play now" looked like the button that starts the game).
// What he picked for the day and time is kept in WHENAT: changing another setting redraws the card.
let WHENAT = {};
function whenHtml(nx) {
  const d = nx || defaultAt(), ymd = WHENAT.day || d.toLocaleDateString('en-CA'), hm = WHENAT.time || d.toTimeString().slice(0, 5);
  const later = WHEN === 'later';
  return `<div class="pk-o pk-om"><div class="pk-omh"><span class="pk-ol pk-d">When</span><div class="pk-sg n2">${[['now', 'Now'], ['later', 'Later']].map(([k, n]) => `<button class="pk-sgb pk-d ${WHEN === k ? 'on' : ''}" data-when="${k}" aria-pressed="${WHEN === k}">${n}</button>`).join('')}</div></div>
    ${later ? `<div class="pk-whenp"><label><span class="pk-ol pk-d">Day</span><input class="pk-in" id="pkDay" type="date" value="${ymd}" min="${new Date().toLocaleDateString('en-CA')}"></label>
      <label><span class="pk-ol pk-d">Time</span><input class="pk-in" id="pkTime" type="time" value="${hm}" step="900"></label></div>` : ''}
    <p class="pk-fine">${later ? 'Everyone sees it on the home page, and again the day before.' : 'The table opens when you sit down.'}</p></div>`;
}
// in the lobby (lob) it's just the night + RSVP; the set-up screen adds Invite and Call it off
function schedCard(nx, lob) {
  const rv = RV?.data(), ins = rv ? RV.list('in').map((r) => r.key) : [];
  return `<div class="pk-schd"><span class="pk-schi">${CAL_ICON}</span><span class="pk-scht"><b class="pk-d">Poker night is set</b><span>${esc(dayTime(nx))} · ${until(nx)}</span></span>
    ${rv ? `<button class="pk-schw" data-x="rsvp" aria-label="See who's coming">${ins.length ? FACE_ROW(ins) : ''}<span>${esc(RV.counts())}</span></button>` : ''}
    <div class="pk-acts">${rv ? `<button class="pk-b ${RV.mine() ? 'ghost' : 'mint'} pk-d" data-x="rsvp">${rsvpBtn()}</button>` : '<button class="pk-b ghost pk-d" data-x="ics">Add to calendar</button>'}${lob ? '' : `<button class="pk-b ghost pk-d ${PLAN === 'invite' ? 'on' : ''}" data-x="invite">Invite</button>`}</div>
    ${lob ? '' : '<button class="pk-lk q" data-x="schedClear">Call it off</button>'}</div>`;
}
async function scheduleGo(btn) {
  const day = $('#pkDay')?.value, tm = $('#pkTime')?.value;
  if (!day || !tm) { toast('Pick a day and a time.'); return; }
  const at = new Date(`${day}T${tm}:00`);
  if (isNaN(at) || at.getTime() < Date.now()) { toast('Pick a time that hasn\'t passed.'); return; }
  const v = setupPicks(), t = S.table, turn = v.turn || 30;
  if (DEMO) { Object.assign(t, { next_at: at.toISOString(), game: v.game, buy_in: v.cents }); SETUP = null; WHEN = 'now'; WHENAT = {}; startRsvp(); draw(); RV.open({ fresh: true }); return; }
  btn.disabled = true;
  const call = async (fn, args) => { const { error } = await sb.rpc(fn, { tid: TID, ...args }); if (error) throw error; };
  try {
    if (!!v.fun !== !!t.fun) await call('poker_fun', { on_off: !!v.fun });
    if (v.game !== t.game) await call('poker_game', { g: v.game });
    if (v.cents !== t.buy_in) await call('poker_stakes', { cents: v.cents });
    if (v.bb && v.bb !== t.bb) await call('poker_blinds', { bb_cents: v.bb });
    if (v.felt !== t.felt || v.back !== t.back) await call('poker_look', { felt_key: v.felt, back_key: v.back });
    if (turn !== (t.turn_s || 30)) await call('poker_clock', { secs: turn });
    await call('poker_schedule', { at: at.toISOString() });
    SETUP = null; WHEN = 'now'; WHENAT = {}; await load();
    scrollTo({ top: 0, behavior: 'smooth' });
    RVV = null; await loadRsvps();
    if (RV?.data()) RV.open({ fresh: true }); else toast(`Poker night is set for ${dayTime(at)}.`);
  } catch (e) { btn.disabled = false; toast((e?.message || 'Something went wrong.').replace(/^.*?ERROR:\s*/, '')); }
}
function setupHtml() {
  const v = setupPicks();
  if (PRACTICE) {
    v.bots ??= 3; v.solo ??= LOCAL;
    const who = SHARED ? `<div class="pk-o pk-om"><div class="pk-omh"><span class="pk-ol pk-d">Who can play</span><div class="pk-sg n2">${[[0, 'The league'], [1, 'Just me']].map(([k, n]) => `<button class="pk-sgb pk-d ${!!k === v.solo ? 'on' : ''}" data-solo="${k}" aria-pressed="${!!k === v.solo}">${n}</button>`).join('')}</div></div>
      <p class="pk-fine">${v.solo ? 'Nobody sees this table but you.' : 'You start with the NFL players right away. The league sees you here and can pull up a chair.'}</p></div>` : '';
    return `<div class="pk-setup">${preview(v)}
      <i class="pk-md pk-d">Practice</i>
      <h2 class="pk-d">Set up practice</h2>
      <p class="pk-sup">You against NFL players run by the computer, with play chips. Nothing counts and nobody's bank is touched.</p>
      <div class="pk-set">
        ${setRows({ ...v, felt: (FELTS.find((x) => x.key === v.felt) || FELTS[0])?.key, back: backOf().key }, v.bots, who)}</div>
      <div class="pk-acts one"><button class="pk-b mint pk-d" data-x="setup">Deal me in</button></div>
    </div>`;
  }
  const nx = nextAt(), later = WHEN === 'later';
  return `<div class="pk-setup">${nx ? schedCard(nx) : ''}${preview(v)}
      <i class="pk-md pk-d">Match</i>
      <h2 class="pk-d">${nx ? 'The game' : 'Set up a match'}</h2>
      <p class="pk-sup">${later ? 'Pick the game now and the night it happens. It goes on the home page for everyone.' : "A real game with the league. You're first in, and everyone who sits down after you plays this."}</p>
      <div class="pk-set">${setRows({ ...v, felt: (FELTS.find((x) => x.key === v.felt) || FELTS[0])?.key, back: backOf().key }, null, whenHtml(nx))}</div>
      <div class="pk-acts one">${later ? `<button class="pk-b mint pk-d" data-x="schedGo">${nx ? 'Save the new time' : 'Schedule poker night'}</button>`
        : DEMO || v.fun || myBal() >= v.cents ? `<button class="pk-b mint pk-d" data-x="setup">Take your seat · ${usd(v.cents)}</button>` : `<button class="pk-b mint pk-d" data-x="bank">Add money first</button>`}</div>
      ${later || v.fun ? '' : `<p class="pk-fine pk-c2">From your bank (you have ${usd(myBal())}).</p>`}
    </div>`;
}
function drawStakes() {
  const el = $('#pkStakes'); if (!el || !S) return;
  const t = S.table, setup = setupMode(), can = !setup && (DEMO || LOCAL || (PRACTICE ? !!mySeat() : ME && IS_COMMISH));
  const v = setup ? setupPicks() : { game: t.game || 'holdem', cents: t.buy_in, bb: t.bb, turn: t.turn_s || 30, fun: !!t.fun, felt: (FELTS.find((x) => x.key === t.felt) || FELTS[0])?.key, back: backOf().key };
  const g = gameOf(v.game), h = hand();
  const now = v.game === 'mixed' && h?.game && !setup ? `now ${esc(gameOf(h.game).name)}` : '';
  // under the title: the game being played, in plain words, then the next poker night (never the one that's on right now)
  const nx = !setup && !PRACTICE && !(S.seats.length && nextAt() - serverNow() < 3 * 36e5) && nextAt();
  put(el, setup ? '' : `<span class="pk-st"><i class="pk-md pk-d">${PRACTICE ? 'Practice' : 'Match'}</i><b>${esc(g.name)}</b>${[now, `${usd(t.buy_in)} buy-in`, `<i class="w">blinds </i>${usd(t.sb)}/${usd(t.bb)}`, noClock() ? 'no clock' : `${t.turn_s || 30}s<i class="w"> clock</i>`]
      .filter(Boolean).map((x) => `<span>${x}</span>`).join('')}</span>
    ${nx ? `<span class="pk-next"><b class="pk-d">Next game</b><span>${esc(dayTime(nx))}</span><i>${until(nx)}</i>${RV?.data() ? `<button class="pk-lk" data-x="rsvp">${RV.mine() ? `${RV.list('in').length} in` : 'RSVP'}</button>` : ''}</span>` : ''}`);
  put($('#pkSign'), `<b>${PRACTICE ? 'Practice' : 'Match'}</b><span>${PRACTICE ? 'Nothing counts' : t.fun ? 'Friendly' : 'Cash game'}</span>`);
  // the two round buttons at the end of the button row, and what they open
  put($('#pkTls'), setup ? '' : `${can ? `<button class="pk-tl" data-x="stakes" aria-expanded="${STAKES_OPEN}" aria-label="Table settings" title="Table settings">${GEAR}</button>` : ''}
    ${ME && CHIPS.length ? `<button class="pk-tl chip" data-x="chips" aria-expanded="${CPICK}" aria-label="Your chip color" title="Your chip color">${chipFace(chipFor(ME))}</button>` : ''}`);
  put($('#pkSetP'), setup ? '' : CPICK ? `<div class="pk-cpk"><b class="pk-d">Your chips</b><p>Everyone at the table sees your color${LOCAL || DEMO ? '' : ', at blackjack too'}.</p>
      <div class="pk-cgr">${CHIPS.map((c) => `<button class="pk-cc ${c.key === chipKeyOf(ME) ? 'on' : ''}" data-chip="${c.key}" aria-label="${esc(c.name)} chips" title="${esc(c.name)}">${chipFace(c)}<i>${esc(c.name)}</i></button>`).join('')}</div></div>`
    : STAKES_OPEN && can ? `<div class="pk-set"><b class="pk-seth pk-d">Table settings</b>${setRows(v)}
      <p class="pk-fine">Changes start with the next hand.</p>
      ${closeHtml()}
    </div>` : '');
}
const put = (el, html) => { if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="7" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="8" cy="17" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';

// ---------------------------------------------------------------- invite + next game
// Invite = a message to paste in the group text (or the phone's share sheet). The next game (poker_schedule)
// shows here and goes in the invite; Add to calendar downloads an .ics with a 30-minute reminder. No emails.
let PLAN = '';               // '' | 'invite' | 'sched': the open panel
const link = () => location.origin + BASE + (PRACTICE ? '/poker/?practice' : '/poker/?live');
function nextAt() {
  const v = S?.table?.next_at; if (!v) return null;
  return nightUp(v, S.seats.length, serverNow()) ? new Date(v) : null;
}
// RSVPs (poker-rsvp.js, migration 076): who's coming to the scheduled night
let RV = null, RVV = null, RVT = 0;
const nightInfo = () => { const d = nextAt(), t = S?.table; return d ? { at: t.next_at, game: gameOf(t.game).name, buyIn: usd(t.buy_in), place: t.name, link: link() } : null; };
function startRsvp() {
  RV = pokerRsvp({ sb, tid: TID, me: ME, base: BASE, night: nightInfo, onChange: () => draw(), reload: async () => { await load(); await RV.load(); }, invite: inviteText, demo: DEMO && S.table.next_at ? demoRsvps(S.table.next_at) : null });
}
// with poker_load: when the table changed (an answer bumps it), but during a game at most every 30 s (every bet bumps it too)
async function loadRsvps() {
  if (!RV || DEMO || !nextAt() || RVV === S.table.ver || (S.seats.length && Date.now() - RVT < 30000)) return;
  RVV = S.table.ver; RVT = Date.now(); await RV.load(); draw();
}
const rsvpBtn = () => ({ in: "You're in", out: "You're out" })[RV.mine()] || 'RSVP';
const dayTime = (d) => `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
function until(d) {
  const m = Math.round((d.getTime() - serverNow()) / 6e4);
  if (m <= 0) return 'now';
  if (m < 60) return `in ${m} min`;
  const hrs = Math.round(m / 60); if (hrs < 24) return `in ${hrs} hour${hrs > 1 ? 's' : ''}`;
  const days = Math.round(hrs / 24); return days === 1 ? 'tomorrow' : `in ${days} days`;
}
function inviteText() {
  const t = S.table, v = setupMode() ? setupPicks() : { game: t.game, cents: t.buy_in };
  const what = `${gameOf(v.game).name}, ${usd(v.cents)} buy-in`;
  if (PRACTICE) return `I'm at the practice poker table with a few NFL players (${what.replace(/,.*/, '')}, play chips). Pull up a chair: ${link()}`;
  const n = S.seats.length, nx = nextAt();
  if (n === 1 && mySeat()) return `Poker's on now: ${what}. I'm at the table. Who's in? ${link()}`;
  if (n) return `Poker's on in ${t.name || 'the Card Table'}: ${what}. ${n} ${n === 1 ? 'guy is' : 'guys are'} at the table. Who's in? ${link()}`;
  if (nx) return `Poker night ${dayTime(nx)}: ${what}. Are you in? RSVP here: ${link()}&rsvp`;
  return `Who's up for poker tonight? ${what}. ${link()}`;
}
function drawPlan() {
  const el = $('#pkPlan'); if (!el || !S || !(ME || DEMO)) return;
  if (PRACTICE) {
    const n = S.seats.filter((x) => isBot(x.key)).length;
    const html = S.seats.length && (LOCAL || mySeat()) ? `<div class="pk-acts pk-pb pr">${LOCAL ? '' : `<button class="pk-b ghost pk-d ${PLAN === 'invite' ? 'on' : ''}" data-x="invite" aria-expanded="${PLAN === 'invite'}">Invite</button>`}<button class="pk-b ghost pk-d" data-x="botDrop" aria-label="Remove an NFL player" ${n ? '' : 'disabled'}>Remove one</button><button class="pk-b ghost pk-d" data-x="botAdd" aria-label="Add an NFL player" ${n >= 5 ? 'disabled' : ''}>Add one</button>${LOCAL ? '<button class="pk-b ghost pk-d" data-x="restart">Start over</button>' : ''}</div>` : '';
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    return;
  }
  const nx = nextAt();
  const html = `<div class="pk-acts pk-pb"><button class="pk-b ghost pk-d ${PLAN === 'invite' ? 'on' : ''}" data-x="invite" aria-expanded="${PLAN === 'invite'}">Invite</button><button class="pk-b ghost pk-d ${PLAN === 'sched' ? 'on' : ''}" data-x="sched" aria-expanded="${PLAN === 'sched'}">${nx && !(S.seats.length && nx - serverNow() < 3 * 36e5) ? 'Change time' : 'Schedule'}</button><button class="pk-b ghost pk-d ${PLAN === 'bank' ? 'on' : ''}" data-x="bank" aria-expanded="${PLAN === 'bank'}">Bank<span class="pk-bv"> ${usd(myBal())}</span></button></div>`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
}
// voice chat strip (members at the live table): Join voice, then Mute / Leave. Who's on shows before you join.
// owner (Dec 2026): seated, voice lives in the charcoal bar so people see it (round mic on phones, "Voice chat" from 601px);
// once on, the same button mutes. The white strip above the table is only for people not sitting (and the mic-blocked steps).
const voiceOk = () => !LOCAL && S && (ME || DEMO) && (VC || DEMO) && VIEWNOW === 'room' && (!!mySeat() || onCouch());
// the call's buttons, voice + video together (call-bar.js, the same on both tables)
function vCtl() { return voiceOk() ? callHtml({ v: V, busy: VBUSY, cam: camState() }) : ''; }
// everyone on the call, who's muted, and who in the room can't hear it (voice-people.js; owner, Dec 2026)
function drawPeople() {
  const el = $('#pkVp'); if (!el) return;
  const html = LOCAL || !S || VIEWNOW !== 'room' || !(ME || DEMO) || !(VC || DEMO) ? ''
    : peopleHtml(V, { me: ME, room: [...S.seats.map((s) => s.key).filter((k) => !isBot(k)), ...couchList()], name: nm, face, extra: facesBtn(camState()) });
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  talkPeople(el, V);
}
function voiceJoin(t) {
  if (t && t.dataset.x === 'vJoin') { t.disabled = true; t.textContent = 'Connecting…'; }
  MICHELP = false; VBUSY = true; drawVoice();
  // the button was changed by hand above, so clear the caches or the redraw keeps "Connecting…" (it stuck there)
  return VC.join().catch((e) => { if (e.blocked) MICHELP = true; else toast(e.message); }).finally(() => {
    VBUSY = false; $('#pkVoice').dataset.h = ''; drawVoice();
    if (MICHELP) $('#pkVoice').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
// join / mute / leave, from the bar or the strip (a demo's made-up call has no VC)
function callVoice(k, t) {
  if (DEMO && !VC) {
    if (k === 'join') V = { ...V, on: true, muted: false, people: { ...V.people, [ME]: { talk: false, muted: false } } };
    if (k === 'mute') { V.muted = !V.muted; if (V.people[ME]) V.people[ME].muted = V.muted; }
    if (k === 'leave') V.on = false;
    onVoice(V); return;
  }
  if (k === 'join') return voiceJoin(t);
  if (k === 'mute') VC.mute(!V.muted); else VC.leave();
}
function drawVoice() {
  const el = $('#pkVoice'); if (!el) return;
  root.toggleAttribute('data-von', !!V.on);      // still on voice in the lobby / set-up: the strip shows there too
  drawPeople();
  const vb = bar.querySelector('.pk-vc');
  if (vb) { const t = document.createElement('div'); t.innerHTML = vCtl(); const nw = t.firstElementChild; if (nw && nw.outerHTML !== vb.outerHTML) vb.replaceWith(nw); }
  if (voiceOk()) { const html = MICHELP && !V.on ? micHelp() : ''; if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } return; }
  if (LOCAL || !S || !(ME || DEMO) || (!VC && !DEMO)) { el.innerHTML = ''; el.dataset.h = ''; return; }
  const others = Object.keys(V.people).filter((k) => k !== ME);
  const who = others.length ? others.map((k) => esc(nm(k)) + (V.people[k]?.muted ? ' (muted)' : '')).join(', ') : '';
  const html = V.on
    ? `<span class="pk-vt"><b class="pk-d">${MIC_ICON} Voice chat</b><span>${others.length ? `You + ${who}` : 'Just you so far'}</span></span>
      <div class="pk-acts pk-vb"><button class="pk-b ${V.muted ? 'mint' : ''} pk-d" data-x="vMute" aria-pressed="${V.muted}">${V.muted ? 'Unmute me' : 'Mute me'}</button><button class="pk-b ghost pk-d" data-x="vLeave">Leave voice</button></div>`
    : `<span class="pk-vt"><b class="pk-d">${MIC_ICON} Voice chat</b><span>${others.length ? `On now: ${who}` : 'Nobody on yet'}</span></span>
      <div class="pk-acts pk-vb one"><button class="pk-b ghost pk-d" data-x="vJoin">${MICHELP ? 'Try again' : V.lost ? 'Rejoin voice' : 'Join voice'}</button></div>${MICHELP && !V.on ? micHelp() : ''}`;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
}
// the browser said no to the mic: a page can't ask again, so say where to switch it back on (owner: Safari blocked it)
let MICHELP = !!(DEMO && DEMO_KEY === 'mic');
function micHelp() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|EdgiOS|Edg\//.test(ua), host = esc(location.host);
  const steps = ios
    ? (safari ? ['Tap <b>aA</b> at the left of the address bar.', 'Tap <b>Website Settings</b>, then set <b>Microphone</b> to <b>Allow</b>.', 'Still blocked? <b>Settings &gt; Apps &gt; Safari &gt; Microphone</b>: set it to <b>Ask</b> or <b>Allow</b>.']
      : ['Open <b>Settings</b> on the phone, find this browser app, and switch <b>Microphone</b> on.', 'Come back here and reload the page.'])
    : safari ? ['Safari menu &gt; <b>Settings</b> &gt; <b>Websites</b> &gt; <b>Microphone</b>.', `Set <b>${host}</b> to <b>Allow</b>.`, 'Still blocked? <b>System Settings &gt; Privacy &amp; Security &gt; Microphone</b>: switch Safari on.']
    : ['Click the icon at the left of the address bar.', 'Set <b>Microphone</b> to <b>Allow</b>, then reload.', 'Still blocked? Check the computer\'s privacy settings let this browser use the mic.'];
  return `<div class="pk-mich"><button class="pk-cx" data-x="micX" aria-label="Close">${XSVG}</button><b class="pk-d">Your mic is blocked</b>
    <p>The browser said no, and a page can't ask twice. Switch it back on:</p><ol>${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    <p class="pk-fine">Then reload and tap Try again.</p></div>`;
}
const XSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const MIC_ICON = '<svg class="pk-vi" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
// voice changes (talking, muting, people coming and going) touch only the seat classes and the strip, not the whole table
function onVoice(v) {
  V = v;
  if (S) stage.querySelectorAll('.pk-seat[data-k]').forEach((el) => {
    const k = el.dataset.k; if (!k) return;
    el.classList.toggle('vt', !!V.people[k]?.talk && !V.people[k]?.muted);
  });
  couchTalk();
  drawVoice();
}
// in the lobby / set-up (owner: wanted his bank without sitting down) the Bank tab carries your own panel too (Add money, Cash out)
const lobbyBank = () => !PRACTICE && !DEMO && !!ME && VIEWNOW !== 'room';
// one panel open at a time: settings / chips close Invite, Schedule or Bank (and those close them)
function onePanel() { if (PLAN) { PLAN = ''; drawPlanPanel(); drawPlan(); } drawStakes(); }
function drawPlanPanel() {
  if (lobbyBank() && MV === 'bank') { lb(); return; }
  const el = $('#pkPlanP'); if (!el) return;
  const nx = nextAt();
  if (PLAN === 'bank') { el.innerHTML = bankPanel(); return; }
  if (PLAN === 'invite') {
    const share = !!navigator.share && matchMedia('(pointer:coarse)').matches;
    el.innerHTML = `<div class="pk-set pk-inv"><span class="pk-sl2 pk-d">Paste this in the group text</span>
      <p class="pk-itx" id="pkItx">${esc(inviteText())}</p>
      <div class="pk-acts">${share ? '<button class="pk-b pk-d" data-x="share">Text it</button>' : ''}<button class="pk-b ${share ? 'ghost' : ''} pk-d" data-x="copy">Copy</button>${nx ? '<button class="pk-b ghost pk-d" data-x="ics">Calendar</button>' : ''}</div></div>`;
  } else if (PLAN === 'sched') {
    const d = nx || (() => { const x = new Date(); x.setHours(20, 30, 0, 0); if (x < new Date()) x.setDate(x.getDate() + 1); return x; })();
    const ymd = d.toLocaleDateString('en-CA'), hm = d.toTimeString().slice(0, 5);
    el.innerHTML = `<div class="pk-set pk-sch">
      <div class="pk-sr"><span class="pk-sl2 pk-d">Day</span><input class="pk-in" id="pkDay" type="date" value="${ymd}" min="${new Date().toLocaleDateString('en-CA')}"></div>
      <div class="pk-sr"><span class="pk-sl2 pk-d">Time</span><input class="pk-in" id="pkTime" type="time" value="${hm}" step="900"></div>
      <div class="pk-acts"><button class="pk-b pk-d" data-x="schedSave">Save</button>${nx ? '<button class="pk-b ghost pk-d" data-x="schedClear">Clear it</button>' : '<button class="pk-b ghost pk-d" data-x="schedX">Cancel</button>'}</div>
      <p class="pk-fine">It shows on this page and in the invite. Anyone in the league can change it. No emails go out.</p></div>`;
  } else el.innerHTML = '';
}
// right after you set up a live game (owner: "now how do I tell the guys?"): a sheet with the invite to drop in a group text.
// Text it = the phone's share sheet (Messages, pick Coyne, Hayden, ...); Copy message / Copy link everywhere. Also from Invite in the bar.
let INV = !!(DEMO && DEMO_KEY === 'invite');
function drawInvite() {
  let el = $('#pkInv');
  if (!INV || !S || view() !== 'room') { if (el?.dataset.h) { el.classList.remove('on'); el.dataset.h = ''; setTimeout(() => { if (!INV) el.innerHTML = ''; }, 250); } return; }
  if (!el) { el = document.createElement('div'); el.id = 'pkInv'; el.className = 'pk-invs'; root.appendChild(el); }
  const share = !!navigator.share && matchMedia('(pointer:coarse)').matches;
  const html = `<div class="pk-invb" data-x="invX"></div><div class="pk-invc" role="dialog" aria-modal="true" aria-labelledby="pkInvT">
    <button class="pk-cx" data-x="invX" aria-label="Close">${XSVG}</button>
    <span class="pk-invi">${CHIP_ICON}</span>
    <h3 id="pkInvT">You're at the table</h3>
    <p class="pk-invs1">Now get the guys in. Drop this in the group text:</p>
    <p class="pk-itx" id="pkItx">${esc(inviteText())}</p>
    <div class="pk-acts ${share ? 'tx' : ''}">${share ? '<button class="pk-b mint pk-d" data-x="share">Text it</button>' : ''}<button class="pk-b ${share ? 'ghost' : 'mint'} pk-d" data-x="copy">Copy message</button><button class="pk-b ghost pk-d" data-x="copyLink">Copy link</button></div>
    <button class="pk-invn pk-d" data-x="invX">Not now</button></div>`;
  if (el.dataset.h === html) return;
  el.innerHTML = html; el.dataset.h = html;
  requestAnimationFrame(() => el.classList.add('on'));
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && RULES) { RULES = null; drawRules(); return; } if (e.key === 'Escape' && INV) { INV = false; drawInvite(); } });
// Rules (owner: "I don't know the rules of Omaha"): each game's Rules button opens its how-to-play in a sheet,
// the same words as the (i) panel (the .pk-rule blocks in poker.astro).
let RULES = null;
function drawRules() {
  let el = $('#pkRul');
  if (!RULES) { if (el?.dataset.h) { el.classList.remove('on'); el.dataset.h = ''; setTimeout(() => { if (!RULES) el.innerHTML = ''; }, 250); } return; }
  if (!el) { el = document.createElement('div'); el.id = 'pkRul'; el.className = 'pk-invs pk-ruls'; root.appendChild(el); }
  const src = root.querySelector(`.pk-rule[data-rule="${RULES}"] ul`), g = gameOf(RULES);
  const html = `<div class="pk-invb" data-x="rulesX"></div><div class="pk-invc" role="dialog" aria-modal="true" aria-labelledby="pkRulT">
    <button class="pk-cx" data-x="rulesX" aria-label="Close">${XSVG}</button>
    <h3 id="pkRulT">${RULES === 'mixed' ? 'Mixed games' : 'How to play ' + esc(g.name)}</h3>
    <ul class="pk-rul">${src ? src.innerHTML : ''}</ul>
    <button class="pk-b mint pk-d" data-x="rulesX">Got it</button></div>`;
  if (el.dataset.h === html) return;
  el.innerHTML = html; el.dataset.h = html;
  requestAnimationFrame(() => el.classList.add('on'));
}
function ics(d) { const t = S.table; pokerIcs({ at: d, game: gameOf(t.game).name, buyIn: usd(t.buy_in), place: t.name, link: link() }); }

// ---------------------------------------------------------------- taps
root.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'pkSound') { setSound(!SOUND); return; }
  if (t.dataset.call) {
    if (t.closest('.lt-foot') && !GUARD.settled()) return;     // it just slid under his finger: never a camera by accident
    callTap(t.dataset.call, { voice: callVoice, cam: CAMS }); return;
  }
  if (t.id === 'pkInfo') {
    const o = $('#pkHow').hidden; $('#pkHow').hidden = !o; t.setAttribute('aria-expanded', String(o));
    // the game being played opens first
    if (o) root.querySelectorAll('.pk-rule[data-rule]').forEach((d) => { d.open = d.dataset.rule === (S?.table?.game || 'holdem'); });
    return;
  }
  if (t.dataset.open) { OPENROW = OPENROW === t.dataset.open ? null : t.dataset.open; if (setupMode()) draw(); else drawStakes(); return; }
  if (t.dataset.rules) { RULES = t.dataset.rules; drawRules(); return; }
  if (t.dataset.chip) {   // your chip color (card_chip, shared with blackjack; this device remembers it too)
    const c = t.dataset.chip; CHIPC[ME] = c; CPICK = false; try { localStorage.setItem('bj-chip', c); } catch (er) {}
    if (!DEMO && ME !== 'you') sb.rpc('card_chip', { c }).then(() => {}, () => {});
    $('#pkPot').dataset.h = ''; draw(); return;
  }
  if (t.dataset.bots || t.dataset.stake || t.dataset.clock || t.dataset.bb || t.dataset.fun) OPENROW = null;
  if (t.dataset.sit != null) { sitAt(+t.dataset.sit); return; }
  if (t.dataset.solo) { setupPicks().solo = t.dataset.solo === '1'; draw(); return; }
  if (t.dataset.bots) { setupPicks().bots = +t.dataset.bots; draw(); return; }
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.ms) { modeTo(t.dataset.ms, t); return; }
  if (t.dataset.when) { WHEN = t.dataset.when; applyView(); return; }
  if (t.dataset.mv) { MV = t.dataset.mv; PAYK = null; lb(); return; }
  if (t.dataset.add) { ADD = +t.dataset.add; drawPlanPanel(); return; }
  if (t.dataset.pay) { PAYK = t.dataset.pay; PAYAMT = null; lb(); return; }
  if (t.dataset.payall) { rpc('poker_payout', { who: t.dataset.payall, cents: bankRow(t.dataset.payall).bal }, true); return; }
  if (t.dataset.ok) { rpc('poker_add_ok', { mid: +t.dataset.ok, on_off: true }, true); return; }
  if (t.dataset.undo) { rpc('poker_undo', { mid: +t.dataset.undo }, true); return; }
  if (t.dataset.reset) { RESETK = t.dataset.reset; PAYK = null; lb(); return; }
  if (setupMode() && (t.dataset.stake || t.dataset.bb || t.dataset.felt || t.dataset.cback || t.dataset.game || t.dataset.clock || t.dataset.fun)) {
    const v = setupPicks();
    if (t.dataset.fun) v.fun = t.dataset.fun === '1';
    if (t.dataset.clock) v.turn = +t.dataset.clock;
    if (t.dataset.stake) { const d = v.cents / (v.bb || bbFor(v.cents, 100)); v.cents = +t.dataset.stake; v.bb = bbFit(v.cents, Math.round(v.cents / d)); }
    if (t.dataset.bb) v.bb = +t.dataset.bb;
    if (t.dataset.felt) v.felt = t.dataset.felt;
    if (t.dataset.cback) { v.back = t.dataset.cback; stage.querySelectorAll('[data-seat]').forEach((e) => { e.dataset.h = ''; }); }
    if (t.dataset.game) v.game = t.dataset.game;
    draw(); return;
  }
  if (t.dataset.stake) { if (DEMO) { const d = S.table.buy_in / S.table.bb; S.table.buy_in = +t.dataset.stake; setBB(bbFit(S.table.buy_in, Math.round(S.table.buy_in / d))); return; } rpc('poker_stakes', { cents: +t.dataset.stake }); return; }
  if (t.dataset.bb) { if (DEMO) { setBB(+t.dataset.bb); return; } rpc('poker_blinds', { bb_cents: +t.dataset.bb }); return; }
  if (t.dataset.clock) { if (DEMO) { S.table.turn_s = +t.dataset.clock; draw(); return; } rpc('poker_clock', { secs: +t.dataset.clock }); return; }
  if (t.dataset.fun) { if (DEMO) { S.table.fun = t.dataset.fun === '1'; draw(); return; } rpc('poker_fun', { on_off: t.dataset.fun === '1' }); return; }
  if (t.dataset.felt) { if (DEMO) { S.table.felt = t.dataset.felt; draw(); return; } rpc('poker_look', { felt_key: t.dataset.felt, back_key: null }); return; }
  if (t.dataset.cback) { if (DEMO) { S.table.back = t.dataset.cback; stage.querySelectorAll('[data-seat]').forEach((e) => { e.dataset.h = ''; }); draw(); return; } rpc('poker_look', { felt_key: null, back_key: t.dataset.cback }); return; }
  if (t.dataset.dc != null) { const i = +t.dataset.dc; if (DISCARD.has(i)) DISCARD.delete(i); else if (DISCARD.size < 3) DISCARD.add(i); else toast('Up to 3 cards.'); drawBar(); return; }
  if (t.dataset.game) { if (DEMO) { S.table.game = t.dataset.game; draw(); return; } rpc('poker_game', { g: t.dataset.game }); return; }
  if (t.dataset.pre) { RAISE = +t.dataset.pre; drawBar(); return; }
  if (t.dataset.nudge) { RAISE = (RAISE ?? 0) + +t.dataset.nudge; drawBar(); return; }   // drawBar keeps it inside min..max
  const x = t.dataset.x; if (!x) return;
  if (x === 'stakes') { STAKES_OPEN = !STAKES_OPEN; CPICK = false; onePanel(); return; }
  if (x === 'skip') { rpc('poker_skip', { tid: TID }); return; }
  if (x === 'chips') { CPICK = !CPICK; STAKES_OPEN = false; onePanel(); return; }
  if (x === 'schedGo') { scheduleGo(t); return; }
  if (x === 'setup') {
    const v = setupPicks();
    if (DEMO) { toast('This is the demo table. Log in and open /poker/ to play.'); return; }
    if (PRACTICE) { dealPractice(v, t); return; }
    const turn = v.turn || 30;
    (!!v.fun !== !!S.table.fun ? sb.rpc('poker_fun', { tid: TID, on_off: !!v.fun }) : Promise.resolve()).then(() => rpc('poker_open', { g: v.game, cents: v.cents, felt_key: v.felt, back_key: v.back, s: 0, bb_cents: v.bb })
      .then(() => (turn !== (S.table.turn_s || 30) ? sb.rpc('poker_clock', { tid: TID, secs: turn }) : null))
      .then(() => { SETUP = null; INV = true; sb.rpc('poker_tick', { tid: TID }).then(load).then(() => setTimeout(drawInvite, 700)); }));
    return;
  }
  if (x === 'bank' && PLAN !== 'bank') { PLAN = 'bank'; CPICK = STAKES_OPEN = false; drawStakes(); drawPlan(); drawPlanPanel(); $(view() === 'setup' ? '#pkPlanP' : '#pkPlan').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  if (x === 'add') { rpc('poker_add', { cents: ADD, who: null }, true).then(() => { drawPlan(); drawPlanPanel(); }); return; }
  if (x === 'addFor') { const c = Math.round(+($('#pkAddFor')?.value || 0) * 100); const w = $('#pkAddWho')?.value || ADDWHO; if (c > 0 && w) rpc('poker_add', { cents: c, who: w }, true).then(() => { ADDAMT = '20'; lb(); }); return; }
  if (x === 'paid') { const k = PAYK, r = bankRow(k), c = Math.min(Math.round(+($('#pkPayAmt')?.value || 0) * 100), r?.bal || 0); PAYK = null; PAYAMT = null; if (c > 0) rpc('poker_payout', { who: k, cents: c }, true); else lb(); return; }
  if (x === 'nightsAll') { NIGHTS_ALL = !NIGHTS_ALL; lb(); return; }
  if (x === 'statInfo') { STAT_I = !STAT_I; drawStats(); return; }
  if (x === 'payAll') { const r = bankRow(PAYK); if (r) { PAYAMT = (r.bal / 100).toFixed(r.bal % 100 ? 2 : 0); lb(); } return; }
  if (x === 'payX') { PAYK = null; PAYAMT = null; lb(); return; }
  if (x === 'reset') { const k = RESETK; RESETK = null; rpc('poker_reset', { who: k }, true).then(() => toast(`${nm(k)}'s bank is back to $0.`)); return; }
  if (x === 'resetX') { RESETK = null; lb(); return; }
  if (x === 'closeAsk' || x === 'closeX') { CLOSING = x === 'closeAsk'; drawStakes(); applyView(); return; }
  if (x === 'close') { CLOSING = false; STAKES_OPEN = false; rpc('poker_close').then(() => { toast('The table is closed. Everyone\'s stack went back to his bank.'); load(); }); return; }
  if (x === 'wipeAsk' || x === 'wipeX') { WIPING = x === 'wipeAsk'; lb(); return; }
  if (x === 'wipe') { WIPING = false; rpc('poker_wipe', {}, true).then(() => { toast('Every bank and stat is back to zero.'); load(); }); return; }
  if (x === 'ask' || x === 'askX') { rpc('poker_ask', { on_off: x === 'ask' }, true).then(() => { drawPlanPanel(); if (x === 'ask') toast(`Sent. ${nm(BANKER)} will Venmo you.`); }); return; }
  if (x === 'invite' || x === 'sched' || x === 'schedX' || x === 'bank') { PLAN = PLAN === x || x === 'schedX' ? '' : x; CPICK = STAKES_OPEN = false; drawStakes(); drawPlan(); drawPlanPanel(); return; }
  if (x === 'copy') {
    const txt = inviteText();
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Copied. Paste it in the group text.'), () => {
      const r = document.createRange(); r.selectNodeContents($('#pkItx')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      toast('Press and hold to copy it.');
    });
    return;
  }
  if (x === 'share') { navigator.share({ text: inviteText() }).catch(() => {}); return; }
  if (x === 'rsvp') { RV?.open(); return; }
  if (x === 'ics') { const d = nextAt(); if (d) ics(d); return; }
  if (x === 'schedClear' && t.closest('.pk-schd') && t.dataset.arm !== '1') { t.dataset.arm = '1'; t.textContent = 'Tap again to call it off'; setTimeout(() => { t.dataset.arm = ''; t.textContent = 'Call it off'; }, 4000); return; }
  if (x === 'schedSave' || x === 'schedClear') {
    let at = null;
    if (x === 'schedSave') {
      const day = $('#pkDay')?.value, tm = $('#pkTime')?.value;
      if (!day || !tm) { toast('Pick a day and a time.'); return; }
      at = new Date(`${day}T${tm}:00`);
      if (isNaN(at) || at.getTime() < Date.now() - 36e5) { toast('Pick a time that hasn\'t passed.'); return; }
    }
    PLAN = '';
    if (DEMO) { S.table.next_at = at && at.toISOString(); drawPlan(); drawPlanPanel(); return; }
    rpc('poker_schedule', { at: at && at.toISOString() }).then(() => { drawPlan(); drawPlanPanel(); toast(at ? 'Saved. Tap Invite to send it.' : 'Cleared.'); });
    return;
  }
  if (x === 'open') { const h = live(), p = myPlayer(); RAISE = Math.min(p.bet + mySeat().stack, h.cur_bet + h.min_raise); drawBar(); return; }
  if (x === 'cancel') { RAISE = null; drawBar(); return; }
  if (x === 'raise') { const i = $('#pkAmt'); let v = RAISE; if (i) v = Math.max(Math.round(+i.min * 100), Math.min(Math.round(+i.max * 100), v)); RAISE = null; rpc('poker_act', { act: 'raise', amt: v }); return; }
  if (x === 'draw') { const idx = [...DISCARD].map((i) => i + 1); DISCARD = new Set(); rpc('poker_draw', { idx }); return; }
  if (['fold', 'check', 'call'].includes(x)) { rpc('poker_act', { act: x, amt: null }); return; }
  if (t.closest('.lt-foot') && !GUARD.settled()) return;     // it just slid under his finger
  if (x === 'rebuy') rpc('poker_rebuy', {});
  if (x === 'away') rpc('poker_away', { on_off: true });
  if (x === 'back') rpc('poker_away', { on_off: false }).then(() => !DEMO && !LOCAL && sb.rpc(RP('poker_tick'), { tid: TID }).then(load));
  if (x === 'vJoin') { callVoice('join', t); return; }
  if (x === 'toCouch') { askCouch(); return; }
  if (x === 'sitBack') { sitBack(); return; }
  if (x === 'couchOn') { couchOn(t); return; }
  if (x === 'couchOff') { couchOff(); return; }
  if (x === 'inv') { INV = true; drawInvite(); return; }
  if (x === 'invX') { INV = false; drawInvite(); return; }
  if (x === 'rulesX') { RULES = null; drawRules(); return; }
  if (x === 'copyLink') { (navigator.clipboard?.writeText(link()) || Promise.reject()).then(() => toast('Link copied.'), () => toast(link())); return; }
  if (x === 'micX') { MICHELP = false; drawVoice(); return; }
  if (x === 'vMute') { callVoice('mute'); return; }
  if (x === 'vLeave') { callVoice('leave'); return; }
  if (x === 'botAdd') rpc(LOCAL ? 'bot_add' : 'prac_bot_add', {});
  if (x === 'botDrop') rpc(LOCAL ? 'bot_drop' : 'prac_bot_drop', {});
  if (x === 'sitAny') {      // the open seat nearest the front, else an NFL player's
    const at = (i) => S.seats.find((s) => s.seat === i), all = [...Array(S.table.seats).keys()], i = all.find((n) => !at(n)) ?? all.find((n) => isBot(at(n).key));
    if (i == null) toast('Every seat is taken.'); else sitAt(i);
    return;
  }
  if (x === 'solo') { goSolo(); return; }
  if (x === 'restart') rpc('practice_reset', {});
  if (x === 'leave') askLeave();
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'pkAmt') {   // a typed bet: snap into the allowed range in place (no redraw, so a tap on Raise still lands)
    const i = e.target, lo = Math.round(+i.min * 100), hi = Math.round(+i.max * 100), c = Math.round(+i.value * 100);
    RAISE = Math.max(lo, Math.min(hi, c > 0 ? c : lo)); i.value = (RAISE / 100).toFixed(2);
    const r = $('#pkRange'); if (r) r.value = RAISE;
    const h = live(), go = bar.querySelector('[data-x="raise"]');
    if (go) go.textContent = RAISE === hi && hi === myPlayer().bet + mySeat().stack ? 'All in' : `${h.cur_bet === 0 ? 'Bet' : 'Raise to'} ${usd(RAISE)}`;
    bar.querySelectorAll('[data-pre]').forEach((b) => b.classList.toggle('on', +b.dataset.pre === RAISE));
    return;
  }
  if (e.target.id === 'pkAddOwn' && +e.target.value > 0) { ADD = Math.max(100, Math.min(100000, Math.round(+e.target.value * 100))); drawPlanPanel(); return; }
  if (e.target.id === 'pkOwn' && +e.target.value > 0) {
    const c = Math.round(+e.target.value * 100);
    if (setupMode()) { const v = setupPicks(), d = v.cents / (v.bb || bbFor(v.cents, 100)); v.cents = Math.max(100, Math.min(1000000, c)); v.bb = bbFit(v.cents, Math.round(v.cents / d)); draw(); return; }
    rpc('poker_stakes', { cents: c });
  }
});
root.addEventListener('change', (e) => {
  if (e.target.id !== 'pkOwnBB' || !(+e.target.value > 0)) return;
  const want = Math.round(+e.target.value * 100), c = setupMode() ? setupPicks().cents : S.table.buy_in, b = bbFit(c, want);
  if (b !== want) toast(b < want ? `The big blind can be at most ${usd(Math.floor(c / 10))} (a tenth of the buy-in).` : 'The big blind is at least $0.02.');
  if (setupMode()) { setupPicks().bb = b; draw(); return; }
  if (DEMO) { setBB(b); return; }
  rpc('poker_blinds', { bb_cents: b });
});
function setBB(b) { S.table.bb = b; S.table.sb = Math.max(1, Math.floor(b / 2)); draw(); }
// keep the banker's add-for-someone picks: the money board redraws (focusout, reloads) and used to snap back to the first name
for (const ev of ['input', 'change']) root.addEventListener(ev, (e) => { const k = { pkDay: 'day', pkTime: 'time' }[e.target.id]; if (k && setupMode()) WHENAT[k] = e.target.value; });
root.addEventListener('change', (e) => { if (e.target.id === 'pkAddWho') ADDWHO = e.target.value; });
root.addEventListener('input', (e) => {
  if (e.target.id !== 'pkPayAmt') return;
  PAYAMT = e.target.value;
  const box = e.target.closest('.pk-po'), bal = +box.dataset.bal, c = Math.round(+PAYAMT * 100) || 0, b = box.querySelector('[data-x=paid]');
  box.querySelector('.pk-pol').textContent = payLeft({ bal }, c);
  b.textContent = `Sent ${usd(Math.min(c, bal))}`; b.disabled = !(c > 0 && c <= bal);
});
root.addEventListener('input', (e) => { if (e.target.id === 'pkAddFor') ADDAMT = e.target.value; else if (e.target.id === 'pkAddWho') ADDWHO = e.target.value; });
root.addEventListener('input', (e) => {
  if (e.target.id !== 'pkRange' && e.target.id !== 'pkAmt') return;
  const typed = e.target.id === 'pkAmt', h = live(), p = myPlayer(), maxTo = p.bet + mySeat().stack;      // all in
  if (typed) { const c = Math.round(+e.target.value * 100); if (!(c > 0)) return; RAISE = Math.min(c, maxTo); const r = $('#pkRange'); if (r) r.value = RAISE; }
  else { RAISE = +e.target.value; $('#pkAmt').value = (RAISE / 100).toFixed(2); }
  const go = bar.querySelector('[data-x="raise"]');
  if (go) go.textContent = RAISE === maxTo ? 'All in' : `${h.cur_bet === 0 ? 'Bet' : 'Raise to'} ${usd(RAISE)}`;
  bar.querySelectorAll('[data-pre]').forEach((b) => b.classList.toggle('on', +b.dataset.pre === RAISE));
});
let rw = 0;
addEventListener('resize', () => { cancelAnimationFrame(rw); rw = requestAnimationFrame(() => { draw(); segThumb($('#pkMv'), true); segThumb($('#pkMode .pk-mode'), true); }); });
// "still here" for the idle sweep (migration 065: off the page 2 min = dealt out until back, 10 min away = stood up)
const here = () => {
  if (PRACTICE) { if (!LOCAL && !document.hidden) sb.rpc('prac_here', { tid: TID }).then(() => {}, () => {}); return; }      // watchers too: it clears a table everyone walked away from
  if (DEMO || !ME || document.hidden || !S?.seats?.some((x) => x.key === ME)) return; sb.rpc('card_here', { game: 'poker', tid: TID }).then(() => {}, () => {});
};
document.addEventListener('visibilitychange', () => { if (!document.hidden && !(PRACTICE && LOCAL)) { here(); load(); } });

// ---------------------------------------------------------------- the practice table (owner, Dec 2026)
const sitAt = (s) => rpc('poker_sit', { s }).then(() => !DEMO && !LOCAL && sb.rpc(RP('poker_tick'), { tid: TID }).then(load));
// Just me: from here on the hands are dealt in this browser
async function startLocal() {
  const { createPractice, BOT_NAMES } = await import('./poker-practice.js');
  NAMES = { you: 'You', ...BOT_NAMES, ...NAMES };
  const pick = await pickBots(Object.keys(BOT_NAMES)); await useBots(pick);
  PR ||= createPractice(ME); LOCAL = true;
}
async function goSolo() {
  await startLocal(); SETUP = null; RAISE = null; PLAN = ''; drawPlanPanel();
  history.replaceState(null, '', `${BASE}/poker/?practice=solo`); await load();
}
async function dealPractice(v, btn) {
  const args = { g: v.game, cents: v.cents, felt_key: v.felt, back_key: v.back, bb_cents: v.bb, bots: v.bots, turn: v.turn || 30 };
  btn.disabled = true;
  if (v.solo || !SHARED) { if (!LOCAL) { const keep = SETUP; await goSolo(); SETUP = keep; } await rpc('poker_open', args); if (S.seats.length) SETUP = null; else btn.disabled = false; return; }
  const faces = await pickBots(['bot1', 'bot2', 'bot3', 'bot4', 'bot5']);
  if (LOCAL) { LOCAL = false; clearTimeout(tickT); history.replaceState(null, '', `${BASE}/poker/?practice`); }
  await rpc('poker_open', { ...args, faces });
  if (S.seats.length) SETUP = null; else btn.disabled = false;
  sb.rpc('prac_tick', { tid: TID }).then(load);
}
// the lobby's practice row: who's sitting there (null until 095 has run)
async function loadPrac() {
  try { const { data, error } = await sb.rpc('prac_who'); if (error) return; const was = JSON.stringify(PRACW); PRACW = data; if (JSON.stringify(data) !== was) applyView(); } catch (e) {}
}
const pracOn = () => PRACW?.keys?.filter((k) => !GONE.includes(k)) || [];
function pracDoor() {
  const l = pracOn(); if (!l.length) return '';
  const me = l.includes(ME), n = PRACW.bots, names = l.map(nmYou), who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `<button class="pk-pdoor" data-go="practice"><span class="pk-lfaces">${l.slice(0, 5).map((k) => `<span class="pk-lf">${face(k)}</span>`).join('')}</span><span class="pk-pdt"><b class="pk-d">The practice table</b><span>${esc(who)} ${l.length > 1 || me ? 'are' : 'is'} playing ${esc(gameOf(PRACW.game).name)}${n ? ` with ${n} NFL player${n > 1 ? 's' : ''}` : ''}. Play chips, nothing counts.</span></span><span class="pk-b prac pk-d">${me ? 'Back to my seat' : 'Pull up a chair'}</span></button>`;
}

// ---------------------------------------------------------------- start
// ---------------------------------------------------------------- lobby > set-up > the room
// Owner (Dec 2026): the poker tile opens a lobby (Practice or Live). Practice / an empty live table go to a set-up screen first (no
// table showing); the button there sits you down and you "enter the room": the table, scrolled to the top. #pk[data-view] hides the rest.
const view = () => {
  if (DEMO) return DEMO_KEY === 'lobby' ? 'lobby' : (S && setupMode() ? 'setup' : 'room');
  if (!PRACTICE && !LIVE) return 'lobby';
  return S && setupMode() && !onCouch() ? 'setup' : 'room';
};
let VIEWNOW = '';
function applyView() {
  const v = view(), was = VIEWNOW;
  if (v !== was) {
    VIEWNOW = v; root.dataset.view = v;
    if (v !== 'room') { const pp = $('#pkPlanP'); if (pp?.innerHTML && PLAN === 'bank') { PLAN = ''; pp.innerHTML = ''; } }   // one bank panel on screen (ids)
    if (was) lb();
    if (was && v !== 'room') scrollTo({ top: 0 });
    // entering the room: the table fills the screen right under the pinned header (owner: it left him at the bottom)
    if (v === 'room' && was) { stage.classList.remove('enter'); void stage.offsetWidth; stage.classList.add('enter'); requestAnimationFrame(() => { draw(); seatView(); }); }
    if (v === 'room' && was === 'setup' && !PRACTICE && !DEMO) VC && drawVoice();
    drawMode();
  }
  const sc = $('#pkScreen');
  const html = v === 'lobby' ? lobbyHtml() : v === 'setup' ? setupHtml() : '';
  if (sc.dataset.h !== html) { sc.innerHTML = html; sc.dataset.h = html; }
  return v;
}
function pinnedTop() {
  let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0);
  const pr = document.querySelector('.s4-pills-stick');
  if (pr && pr.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(pr).top) || 0) + pr.offsetHeight);
  return b;
}
function seatView() {
  const top = stage.getBoundingClientRect().top + scrollY - pinnedTop() - 58;   // room for the top seats: their faces ride above the stage
  scrollTo({ top: Math.max(0, top) });
}
function go(where, sure) {
  if (where === 'lobby' && !sure && !LOCAL && !DEMO && VIEWNOW === 'room' && mySeat() && !mySeat().leaving) { askLeave(true); return; }
  if (where === 'practice') { location.href = `${BASE}/poker/?practice`; return; }
  if (where === 'lobby') {
    if (PRACTICE || DEMO) { location.href = `${BASE}/poker/`; return; }
    LIVE = false; history.pushState(null, '', `${BASE}/poker/`);
  } else if (where === 'live') {
    if (!ME) { location.href = `${BASE}/login/`; return; }
    LIVE = true; history.pushState(null, '', `${BASE}/poker/?live`);
  }
  if (S) draw(); else applyView();
}
addEventListener('popstate', () => { if (PRACTICE || DEMO) return; LIVE = new URLSearchParams(location.search).has('live'); if (S) draw(); else applyView(); });
// the way back to the lobby, top left under the subtitle (set-up screen + room)
// Practice or a match (owner, Dec 2026: make the difference obvious): practice = blue, a match = mint, on the switch, the line under the title,
// the table's edge and a sign in its corner (you scroll past the title when you play). The colors: [data-mode] in poker-top.css.
function drawMode() {
  const el = $('#pkMode'); if (!el) return;
  root.dataset.mode = PRACTICE ? 'practice' : 'match';
  const html = VIEWNOW && VIEWNOW !== 'lobby' && !(DEMO && !DEMO_KEY) ? `<button class="pk-lob pk-d" data-go="lobby"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Lobby</button>
    <div class="pk-seg pk-d pk-mode" role="tablist" aria-label="Match or practice"><span class="thumb"></span><button data-ms="live" role="tab" aria-selected="${!PRACTICE}" class="${PRACTICE ? '' : 'on'}">Match</button><button data-ms="practice" role="tab" aria-selected="${PRACTICE}" class="${PRACTICE ? 'on' : ''}">Practice</button></div>` : '';
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; requestAnimationFrame(() => segThumb(el.querySelector('.pk-mode'), true)); }
}
// Match | Practice: the pill slides, then the other one opens (through S4Go, so a seat or a voice call stays up in the frame)
function modeTo(k, btn) {
  if ((k === 'practice') === PRACTICE) return;
  const seg = btn.closest('.pk-seg'); seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn)); segThumb(seg);
  const url = `${BASE}/poker/?${k}`;
  setTimeout(() => (window.S4Go ? window.S4Go(url) : (location.href = url)), 300);
}
const FACE_ROW = (keys) => `<span class="pk-lfaces">${keys.slice(0, 6).map((k) => `<span class="pk-lf">${face(k)}</span>`).join('')}${keys.length > 6 ? `<span class="pk-lf more">+${keys.length - 6}</span>` : ''}</span>`;
// owner (Dec 2026): the Card Table lobby is two tiles, Poker and Blackjack. Live (Match) or Practice is picked inside poker,
// with the switch at the top.
function lobbyHtml() {
  const n = S?.seats?.length || 0, nx = S ? nextAt() : null;
  let line, btn, faces = null;
  if (!ME && !DEMO) { line = 'Live games are for members. Practice against the computer anytime.'; btn = ''; }
  else if (!S) { line = 'Checking the table…'; btn = 'Play poker'; }
  else if (n) { line = `<b>${n} at the table</b> · ${esc(gameOf(S.table.game).name)} · ${usd(S.table.buy_in)} buy-in`; faces = S.seats.map((x) => x.key); btn = mySeat() ? 'Back to my seat' : 'Join the match'; }
  else if (nx) { line = `<b>Poker night ${esc(dayTime(nx))}</b> · ${esc(gameOf(S.table.game).name)} · ${usd(S.table.buy_in)} buy-in`; btn = 'Play a match'; }
  else { line = "Hold'em, Omaha, 5-Card Draw or a mix. Play a match with the league, or practice against the computer."; btn = 'Play a match'; }
  return `${nx && !n && (ME || DEMO) && RV?.data() ? schedCard(nx, true) : ''}<div class="pk-lobby">
    <div class="pk-door live two">
      <span class="pk-dic">${CHIP_ICON}</span>
      <span class="pk-dt pk-d">Poker</span>
      <span class="pk-dl">${line}</span>${faces ? FACE_ROW(faces) : ''}
      <span class="pk-dbs">${btn ? `<button class="pk-b mint pk-d" data-go="live">${btn}</button>` : ''}<button class="pk-b prac pk-d" data-go="practice">Practice</button></span>
    </div>${BJ_URL ? `
    <a class="pk-door" href="${BJ_URL}">
      <span class="pk-dic">${BJ_ICON}</span>
      <span class="pk-dt pk-d">Blackjack</span>
      <span class="pk-dl">You and whoever pulls up a chair, all against the dealer. Play for fun, or set up a match.</span>
      <span class="pk-b pk-d">Play blackjack</span>
    </a>` : ''}
  </div>${pracDoor()}${couchDoor(n)}${closeHtml()}`;
}
// while a game is on: straight to the couch, for whoever isn't playing
function couchDoor(n) {
  if (!n || !ME || mySeat() || !COUCH || !(CC || DEMO)) return '';
  const l = couchList(), me = onCouch();
  return couchDoorHtml(l, { on: me, name: nm, you: nmYou, base: BASE, btn: 'pk-b pk-d' });
}
const BJ_URL = root.dataset.bj || '';
// two cards fanned (an ace and a jack) on a gray circle
const BJ_ICON = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#e4e4e4"/><g transform="translate(0 2)"><g transform="rotate(-14 50 56)"><rect x="19" y="24" width="34" height="48" rx="5" fill="#fff" stroke="#333" stroke-width="3"/><text x="36" y="46" text-anchor="middle" font-size="21" fill="#333">A</text><g transform="translate(36 56.4)"><path d="M0-7C-2-3.6-7-1.6-7 2.2c0 2.6 2.6 3.8 4.9 2.4-.4 1.8-1.1 3-2.2 3.9h8.6c-1.1-.9-1.8-2.1-2.2-3.9 2.3 1.4 4.9.2 4.9-2.4C7-1.6 2-3.6 0-7z" fill="#333"/></g></g><g transform="rotate(14 50 56)"><rect x="47" y="24" width="34" height="48" rx="5" fill="#fff" stroke="#333" stroke-width="3"/><text x="64.25" y="47.15" text-anchor="middle" font-size="21" fill="#ed402e">J</text><g transform="translate(64 56.95)"><path d="M0 6.6C-3.2 4-7 1.2-7-2.2c0-2.3 1.7-3.9 3.7-3.9 1.5 0 2.6.8 3.3 2 .7-1.2 1.8-2 3.3-2 2 0 3.7 1.6 3.7 3.9 0 3.4-3.8 6.2-7 8.8z" fill="#ed402e"/></g></g></g></svg>';
const CHIP_ICON = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#333"/><circle cx="50" cy="50" r="38" fill="none" stroke="#8aebc1" stroke-width="10" stroke-dasharray="14 15.8"/><circle cx="50" cy="50" r="25" fill="#8aebc1"/><text x="50" y="61" text-anchor="middle" font-size="31" fill="#333">$</text></svg>';
// table talk (table-talk.js): what members say pops up by their faces. ?demo=talk = a few made-up lines.
function startTalk(demo) {
  const row = document.getElementById('ttRow'); if (!row || !ME) return;
  const t = tableTalk({ stage, row, me: ME, name: nm, face, say: DEMO ? async () => null : null });
  if (demo) demo.forEach(([k, x], i) => setTimeout(() => t.pop(k, x), 700 + i * 500));
}
// ?demo=video: the video faces trial. A made-up hand, real people in the seats, nothing of the live table touched.
async function bootVideo() {
  const m = await currentMember().catch(() => null);
  if (!m?.key) { stage.innerHTML = `<div class="pk-empty">Members only. <a href="${BASE}/login/?next=${encodeURIComponent(`${BASE}/poker/?demo=video`)}">Log in</a> to try the video test.</div>`; return; }
  const [d, { startVideoTest }, { data: mem }] = await Promise.all([import('./poker-demo.js'), import('./video-test.js'), sb.from('members').select('key, display_name')]);
  NAMES = Object.fromEntries((mem || []).map((r) => [r.key, cap(r.display_name || r.key)]));
  const t = startVideoTest({ sb, root, stage, base: BASE, state: () => d.state('raise'), name: nm, named: (k, n) => { NAMES[k] = n; }, show: (st) => { S = st; draw(); }, voice: onVoice }, m.key);
  ME = t.me; CAMS = t.video; VC = t.voice; OFF = 0; onVoice(VC.state());
  t.begin();
}
async function bootPractice() {
  const m = await currentMember().catch(() => null);
  ME = m?.key || 'you'; IS_COMMISH = !!m?.is_commish; NAMES = { you: 'You' };
  if (m?.key) {
    const [mem, who] = await Promise.all([sb.from('members').select('key, display_name, active').then((r) => r.data, () => null), sb.rpc('prac_who').then((r) => (r.error ? null : r.data), () => null)]);
    Object.assign(NAMES, Object.fromEntries((mem || []).map((r) => [r.key, cap(r.display_name || r.key)])));
    GONE = (mem || []).filter((r) => r.active === false).map((r) => r.key);
    SHARED = !!who;
    await loadChips();
  }
  if (!SHARED) { await startLocal(); load(); return; }
  if (new URLSearchParams(location.search).get('practice') === 'solo') { await startLocal(); await load(); }
  else {
    LOCAL = false;
    await sb.rpc('prac_here', { tid: TID }).then(() => {}, () => {});      // clears a table everyone left, before we look
    await load();
  }
  startTalk();
  try { const { cardVoice } = await import('./card-voice.js'); VC = cardVoice({ sb, me: ME, onChange: onVoice }); onVoice(VC.state()); } catch (e) { console.warn('voice', e); }
  sb.channel('prac-' + TID).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'prac_tables', filter: `id=eq.${TID}` }, () => { if (!LOCAL) load(); }).subscribe();
  setInterval(() => { if (!LOCAL && !document.hidden) { here(); load(); } }, 15000);
}
async function boot() {
  setSound(SOUND);
  if (location.hash === '#bank') { MV = 'bank'; PLAN = 'bank'; }
  applyView();
  if (PRACTICE) { await bootPractice(); return; }
  if (DEMO_KEY === 'video') { await bootVideo(); return; }
  if (DEMO) { const d = await import('./poker-demo.js'); ME = d.ME; NAMES = d.NAMES; const k = new URLSearchParams(location.search).get('demo'); S = d.state(k); if (k === 'watch') ME = null; if (k === 'oncouch') S = d.state('watch'); OFF = 0;
    if (S.raise) RAISE = 300;
    if (k !== 'voice' && k !== 'mic') V = { on: false, muted: false, people: { hayden: { talk: true, muted: false }, coyne: { talk: false, muted: false } } };
    if (k === 'voice') V = { on: true, muted: false, people: { schilling: { talk: false, muted: false }, hayden: { talk: true, muted: false }, coyne: { talk: false, muted: true }, greg: { talk: false, muted: false } } };
    if (k === 'bank') { IS_COMMISH = true; MV = 'bank'; NAMES = Object.fromEntries(S.bank.map((r) => [r.key, cap(r.key)])); }
    // the moves so far, so the lines under the table show here too
    if (S.hand && S.hand.street !== 'done') { feedAdd(null, `<b>Hand ${S.hand.n}</b> · ${esc(gameOf(S.hand.game || S.table.game).name)}`, 'deal'); [...S.hand.players].sort((x, y) => (y.last === 'fold') - (x.last === 'fold')).forEach((p) => { const t = p.last && said(p.key, p.last, p.bet); if (t) feedAdd(p.key, `<b>${esc(nmYou(p.key))}</b> ${t}`, p.last === 'fold' ? 'fold' : ''); }); }
    if (['couch', 'oncouch', 'couchfull', 'voice', 'lobby'].includes(k)) {      // the slouch couch: people on it / you on it / a full one
      DCOUCH = k === 'couchfull' ? ['graham', 'anthony', 'cam', 'chipper'] : k === 'oncouch' ? ['graham', 'schilling', 'anthony'] : ['graham', 'anthony'];
      if (k === 'oncouch' || k === 'lobby') S.seats = S.seats.filter((x) => x.key !== ME);
      const on = (o = {}) => ({ talk: false, muted: false, ...o });
      if (k !== 'lobby') V = { on: true, muted: false, deaf: k === 'voice', people: { schilling: on(k === 'voice' ? { deaf: true } : {}), hayden: on({ talk: true }), coyne: on({ deaf: true }), greg: on(), scotty: on(), gangus: on({ muted: true }), graham: on(), anthony: on({ talk: true }), ...(k === 'couchfull' ? { cam: on(), chipper: on({ ok: false }) } : {}) } };
    }
    startRsvp(); draw(); lb(); if (S.hand?.street === 'done') setTimeout(() => announce(null, S), 400);
    startTalk(k === 'talk' && [['hayden', 'You are never folding that, are you?'], ['gangus', 'He has nothing. I have been watching him play the same two cards all night and nobody ever makes him show them'], ['schilling', 'Come find out'], ['anthony', 'Save me a seat']]); return; }
  try {
    const m = await currentMember();
    ME = m?.key || null; IS_COMMISH = !!m?.is_commish;
    if (!ME) { stage.innerHTML = `<div class="pk-empty">Members only. <a href="${BASE}/login/">Log in</a> to pull up a chair, or <a href="${BASE}/poker/?practice">practice against the computer</a>.</div>`; return; }
    const { data: mem } = await sb.from('members').select('key, display_name, active');
    NAMES = Object.fromEntries((mem || []).map((r) => [r.key, cap(r.display_name || r.key)]));
    GONE = (mem || []).filter((r) => r.active === false).map((r) => r.key);
    await loadChips();
    startRsvp();
    await load();
    // the RSVP pop-up: always from the invite link (?rsvp), else once per night for whoever hasn't answered
    if (S && !S.seats.length) RV.load().then(() => { draw(); if (new URLSearchParams(location.search).has('rsvp')) RV.open(); else RV.pop(); });
    if (S && location.hash === '#bank') { drawPlanPanel(); (IS_COMMISH ? lbBox : $('#pkPlan')).scrollIntoView({ block: 'start' }); }
    if (!S) { stage.innerHTML = '<div class="pk-empty">The table isn\'t set up yet.</div>'; return; }
    startTalk();
    if (COUCH) { CC = createCouch({ sb, me: ME, onChange: () => { if (S) draw(); } }); if (CC.wanted() && !mySeat() && LIVE) CC.join(); draw(); }
    try { const { cardVoice } = await import('./card-voice.js'); VC = cardVoice({ sb, me: ME, onChange: onVoice }); onVoice(VC.state()); } catch (e) { console.warn('voice', e); }
    if (root.dataset.video === 'on') import('./table-cams.js').then(({ startCams }) => { CAMS = startCams({ sb, me: ME, root, stage, redraw: () => draw(), changed: () => { if (S) drawVoice(); } }); draw(); }).catch((e) => console.warn('video', e));
    sb.channel('poker-' + TID).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'poker_tables', filter: `id=eq.${TID}` }, () => load()).subscribe();
    setInterval(() => { if (!document.hidden) { here(); load(); } }, 15000);      // in case Realtime drops
    here();
  } catch (e) { console.warn('poker boot', e); }
}
boot();
addEventListener('s4-auth', () => location.reload());
