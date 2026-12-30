// Blackjack (/blackjack/): the Card Room's second table. Everyone at the table plays the dealer; play chips only.
// The game runs in Supabase (migration 054): bj_load(tid) gives the table, the seats (with each member's chip color),
// the hand in play (the dealer's hole card hidden until it's over), your chips and the chip count board. Moves go through
// bj_sit / bj_leave / bj_bet / bj_act / bj_reload. When a turn clock or the betting clock runs out, every open page calls
// bj_tick(tid) and the first call does the work. Realtime on bj_tables (ver) reloads.
// Logged out, /blackjack/?demo (=bet/done), or before migration 054 is run: the same table in this browser (blackjack-local.js).
import { sb, currentMember } from './supabase.js';
import * as snd from './poker-sound.js';
import { chipOf, chipFace, chipStack, chipCount } from './card-chips.js';
import { countUp, shown } from './count-up.js';
import { tableTalk } from './table-talk.js';
import { DOOR, SOFA, leaveSheet, footGuard, footHtml } from './leave-table.js';
import { peopleHtml, talkPeople } from './voice-people.js';
import { callHtml, callTap, facesBtn } from './call-bar.js';
import { patchHtml } from './patch.js';
import { createCouch, couchBox, couchDoorHtml } from './slouch-couch.js';

const root = document.getElementById('bj');
const BASE = root.dataset.base, TID = +root.dataset.table || 1, START = +root.dataset.start || 1000;
const BETS = JSON.parse(root.dataset.bets || '[10,25,100,500]');
const CHIPS = JSON.parse(root.dataset.chips || '[]');
const FELTS = JSON.parse(root.dataset.felts || '[]');          // the poker room's table colors (league.js POKER.felts)
const $ = (s) => root.querySelector(s);
const stage = $('#bjStage'), bar = $('#bjBar'), lbBox = $('#bjLb'), feedEl = $('#bjFeed'), logEl = $('#bjLog');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
const errMsg = (e) => (e?.message || 'Something went wrong. Try again.').replace(/^.*?ERROR:\s*/, '');
const Q = new URLSearchParams(location.search);
const DEMO = Q.has('demo') ? Q.get('demo') || 'play' : '';
const FLAG = document.getElementById('bjArt')?.content.querySelector('.bj-flag')?.innerHTML || '';

let S = null, ME = null, NAMES = {}, LOCAL = null, OFF = 0, PEND = 0, PICK = false;
const nm = (k) => (k === ME ? 'You' : NAMES[k] || cap(k));
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" draggable="false" onerror="this.style.visibility='hidden'">`;
const serverNow = () => Date.now() + OFF;
const mySeat = () => S?.seats.find((s) => s.key === ME) || null;
const round = () => S?.round || null;
const playing = () => round()?.phase === 'play';
const curHand = () => { const r = round(); return r && r.phase === 'play' ? r.hands.find((h) => h.seat === r.to_seat && h.idx === r.to_idx) : null; };
const myTurn = () => curHand()?.key === ME;
const chipKey = (k) => S?.seats.find((s) => s.key === k)?.chip || (k === ME ? myChip() : null) || (k === ME ? null : DEFAULT_CHIP(k));
const DEFAULT_CHIP = (k) => CHIPS[[...String(k)].reduce((a, c) => a + c.charCodeAt(0), 0) % CHIPS.length]?.key;
function myChip() { const s = S?.seats.find((x) => x.key === ME); if (s?.chip) return s.chip; try { return localStorage.getItem('bj-chip') || null; } catch (e) { return null; } }
const chipFor = (k) => chipOf(CHIPS, chipKey(k));

// ---------------------------------------------------------------- tournaments (migration 062)
// TV = the tournament as drawn: held back while the dealer turns his cards, so a knock-out doesn't give the hand away.
let TV = null, TOUR_HOLD = 0, SETUP = null;
const usd = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : fmt(c / 100));
const tLive = () => (S?.tourney?.state === 'running' ? S.tourney : null);
const tvP = (k) => TV?.players?.find((p) => p.key === k) || null;
const MODES = [
  { k: 'tourney', name: 'Tournament', blurb: 'Everyone starts with the same chips. After a set number of hands, the biggest stack wins.' },
  { k: 'elim', name: 'Elimination', blurb: 'The lowest stack goes out every few hands. Last one standing wins.' },
];
const T_HANDS = [10, 20, 30, 50], T_EVERY = [3, 5, 10], T_START = [500, 1000, 2500, 5000];
const T_BETS = [[10, 100], [10, 250], [25, 500], [50, 1000]], T_FEES = [0, 500, 1000, 2000, 5000];
function setupDefaults() {
  let last = {}; try { last = JSON.parse(localStorage.getItem('bj-tset') || '{}'); } catch (e) {}
  return { mode: 'elim', hands: 30, every: 5, start: 1000, bets: 2, fee: LOCAL ? 0 : 1000, ...last, ...(LOCAL ? { fee: 0 } : {}) };
}
const ruleLine = (x) => (x.mode === 'elim' ? `Lowest stack out every ${x.every} hand${x.every === 1 ? '' : 's'}` : `${x.hands} hands, biggest stack wins`);
function feeLine(x) { return x.fun || !x.fee ? 'For fun' : `${usd(x.fee)} to get in · pot ${usd(x.pot || 0)}`; }
function standRows(x, done) {
  const ps = [...x.players].sort((a, b) => (done ? (a.place || 99) - (b.place || 99) : (a.out_at == null ? 0 : 1) - (b.out_at == null ? 0 : 1) || (a.out_at == null ? b.chips - a.chips : (b.out_at || 0) - (a.out_at || 0))));
  const up = ps.filter((p) => p.out_at == null), lo = up.length > 1 ? Math.min(...up.map((p) => p.chips)) : null;
  return ps.map((p, i) => {
    const out = p.out_at != null && !done, low = !done && x.mode === 'elim' && p.out_at == null && p.chips === lo;
    const tag = p.out_at != null ? `<i class="bj-tg out">${p.how === 'cut' ? 'Cut' : p.how === 'left' ? 'Left' : 'Busted'} · hand ${p.out_at}</i>` : low ? '<i class="bj-tg low">Lowest</i>' : done && p.prize ? `<i class="bj-tg won">+${usd(p.prize)}</i>` : '<i></i>';
    return `<div class="bj-tr ${out ? 'out' : ''} ${p.key === ME ? 'me' : ''} ${done && p.place === 1 ? 'first' : ''}"><span class="bj-tn">${done ? p.place : out ? '' : i + 1}</span>
      <span class="bj-ff">${face(p.key)}</span><b>${esc(nm(p.key))}</b>${tag}<span class="bj-tc">${fmt(p.chips)}</span></div>`;
  }).join('');
}
function drawTour() {
  const box = $('#bjTour'); if (!box) return;
  const x = TV; let html = '';
  const mine = x && x.players.find((p) => p.key === ME), seated = !!mySeat(), boss = x && (x.by === ME || S.commish);
  let shut = false; try { shut = x && localStorage.getItem('bj-tx') === String(x.id); } catch (e) {}
  if (!x || (x.state === 'done' && shut)) html = '';
  else if (x.state === 'open') {
    const n = x.players.length;
    html = `<div class="bj-tbox open"><div class="bj-th"><span class="bj-tk bj-d">${x.mode === 'elim' ? 'Elimination' : 'Tournament'}</span><span class="bj-tst bj-d">Sign-up</span></div>
      <p class="bj-tl">${ruleLine(x)} · ${fmt(x.start_chips)} chips each · bets ${fmt(x.min_bet)}–${fmt(x.max_bet)}</p>
      <p class="bj-tl fee">${feeLine(x)}</p>
      <div class="bj-tin">${x.players.map((p) => `<span class="bj-tp"><span class="bj-ff">${face(p.key)}</span><b>${esc(nm(p.key))}</b></span>`).join('')}</div>
      <div class="bj-acts ${mine && n >= 2 ? 'two' : 'one'}">${!seated ? '<p class="bj-msg">Sit down to join.</p>'
        : mine ? `<button class="bj-b bj-d" data-t="out">Leave sign-up</button>${n >= 2 ? `<button class="bj-b mint bj-d" data-t="start">Start it</button>` : ''}`
        : `<button class="bj-b mint bj-d" data-t="join">${x.fun || !x.fee ? 'Join' : `Join · ${usd(x.fee)}`}</button>`}</div>
      ${mine && n < 2 ? '<p class="bj-tl c">Waiting for someone to join.</p>' : ''}
      ${!x.fun && x.fee && !mine && seated && S.bank != null && S.bank < x.fee ? `<p class="bj-tl c">Your poker bank has ${usd(S.bank)}. <a href="${BASE}/poker/#bank">Add money</a></p>` : ''}
      ${boss ? '<div class="bj-tf"><button class="bj-lk" data-t="cancel">Call it off</button></div>' : ''}</div>`;
  } else if (x.state === 'running') {
    const left = x.mode === 'elim' ? `Next cut after hand ${x.next_cut}` : `${Math.max(0, x.hands - x.played)} hand${x.hands - x.played === 1 ? '' : 's'} left`;
    html = `<div class="bj-tbox"><div class="bj-th"><span class="bj-tk bj-d">${x.mode === 'elim' ? 'Elimination' : 'Tournament'}</span><span class="bj-tst bj-d">Hand ${Math.min(x.played + 1, x.mode === 'tourney' ? x.hands : 1e9)}${x.mode === 'tourney' ? ` of ${x.hands}` : ''}</span>
      <span class="bj-tpot">${x.fun || !x.fee ? 'For fun' : `Pot ${usd(x.pot)}`}</span></div>
      <p class="bj-tl">${left} · bets ${fmt(x.min_bet)}–${fmt(x.max_bet)}</p>
      <div class="bj-tt2">${standRows(x, false)}</div>
      ${boss ? '<div class="bj-tf"><button class="bj-lk" data-t="cancel">Call it off (fees go back)</button></div>' : ''}</div>`;
  } else if (x.state === 'done') {
    const w = x.players.filter((p) => p.place === 1), pr = w.reduce((a, p) => a + (p.prize || 0), 0);
    const head = w.length === 1 ? `${esc(nm(w[0].key))} ${w[0].key === ME ? 'win' : 'wins'}` : `${w.map((p) => esc(nm(p.key))).join(' & ')} split it`;
    html = `<div class="bj-tbox done"><button class="bj-tx" data-t="shut" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
      <div class="bj-tw">${w.map((p) => `<span class="bj-twf">${face(p.key)}</span>`).join('')}</div>
      <p class="bj-tk bj-d">${x.mode === 'elim' ? 'Elimination' : 'Tournament'} · over</p><h2 class="bj-d">${head}</h2>
      <p class="bj-tl c">${pr ? `${usd(pr)} to the poker bank` : 'For fun'} · ${x.played} hands</p>
      <div class="bj-tt2">${standRows(x, true)}</div></div>`;
  }
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  box.hidden = !html;
}
// the set-up rows, laid out like the poker set-up (owner: "I really liked the look of that"): one row per setting showing
// what's picked; a tap opens that row's choices (one open at a time)
let OPENROW = null;
const DD = '<svg class="bj-dd" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';
function optRow(key, label, value, body) {
  const o = OPENROW === key;
  return `<div class="bj-or ${o ? 'open' : ''}"><button class="bj-oh" data-open="${key}" aria-expanded="${o}"><span class="bj-ol bj-d">${label}</span><span class="bj-ov">${value}</span>${DD}</button>${o ? `<div class="bj-ob">${body}</div>` : ''}</div>`;
}
function matchRows(o) {
  const [lo, hi] = T_BETS[o.bets];
  const seg = (k, opts, lab, n) => `<div class="bj-sg n${n || opts.length}">${opts.map((v, i) => { const val = Array.isArray(v) ? i : v; return `<button class="bj-sgb bj-d ${o[k] === val ? 'on' : ''}" data-o="${k}" data-v="${val}" ${Array.isArray(v) && v[1] > o.start ? 'disabled' : ''}>${lab(v)}</button>`; }).join('')}</div>`;
  return [
    o.mode === 'elim'
      ? optRow('every', 'Knock out', `Lowest every ${o.every} hands`, seg('every', T_EVERY, (v) => `Every ${v}`))
      : optRow('hands', 'Hands', `${o.hands} hands`, seg('hands', T_HANDS, (v) => v)),
    optRow('start', 'Starting chips', fmt(o.start), seg('start', T_START, (v) => fmt(v))),
    optRow('bets', 'Bets', `${fmt(lo)} to ${fmt(hi)}`, seg('bets', T_BETS, (v) => `${fmt(v[0])}–${fmt(v[1])}`)
      + '<p class="bj-fine">The biggest bet can\'t be more than the starting chips.</p>'),
    optRow('fee', 'Entry fee', o.fee ? usd(o.fee) : 'For fun', LOCAL ? '<p class="bj-fine">For fun here. Entry fees come out of the poker bank at the league table.</p>'
      : seg('fee', T_FEES, (v) => (v ? usd(v) : 'For fun'), 5) + '<p class="bj-fine">Comes out of each player\'s poker bank when he joins. Winner takes the pot; a tie splits it.</p>'),
  ];
}
const modeList = (o) => `<div class="bj-gml" role="radiogroup" aria-label="Match">${MODES.map((m) => `<div class="bj-g ${o.mode === m.k ? 'on' : ''}"><button class="bj-gb" data-o="mode" data-v="${m.k}" role="radio" aria-checked="${o.mode === m.k}"><i class="bj-gr"></i><span><b class="bj-d">${m.name}</b><small>${m.blurb}</small></span></button></div>`).join('')}</div>`;
// table color + your chips: the same two rows on the set-up screen and in Table settings
const feltOf = (k) => FELTS.find((f) => f.key === k) || FELTS[0] || { key: 'green', name: 'Green', felt: '#2eb57b', felt2: '#5cc796' };
const feltRow = (cur) => { const f = feltOf(cur); return optRow('felt', 'Table color', `<i class="bj-ovs" style="background:${f.felt}"></i>${esc(f.name)}`,
  `<div class="bj-look">${FELTS.map((x) => `<button class="bj-sw ${x.key === f.key ? 'on' : ''}" data-felt="${x.key}" aria-label="${esc(x.name)} table" title="${esc(x.name)}"><i style="background:${x.felt}"></i></button>`).join('')}</div>`); };
const chipRow = () => { const c = chipOf(CHIPS, myChip() || DEFAULT_CHIP(ME || 'you')); return optRow('chip', 'Your chips', `<i class="bj-ovc">${chipFace(c)}</i>${esc(c?.name || '')}`,
  `<p class="bj-fine">Everyone at the table sees your color, at poker too.</p><div class="bj-pk">${CHIPS.map((x) => `<button class="bj-pc ${x.key === c?.key ? 'on' : ''}" data-chip="${x.key}" aria-label="${esc(x.name)} chips" title="${esc(x.name)}">${chipFace(x)}<i>${esc(x.name)}</i></button>`).join('')}</div>`); };
// the turn clock (bj_clock, migration 098): off unless someone turns it on; NOCLOCK = a day, the same number poker uses
const NOCLOCK = 86400, CLOCKS = [[NOCLOCK, 'Off'], [30, '30 sec'], [90, '90 sec']];
const clockName = (s) => (CLOCKS.find((c) => c[0] === s) || (s >= 999 ? CLOCKS[0] : [s, `${s} sec`]))[1];
const clockRow = (cur) => optRow('clock', 'Turn clock', clockName(cur), `<div class="bj-sg n3">${CLOCKS.map(([s, n]) => `<button class="bj-sgb bj-d ${n === clockName(cur) ? 'on' : ''}" data-clock="${s}">${n}</button>`).join('')}</div>
  <p class="bj-fine">On: run out of time and you stand.</p>`);
// who may change the table color + the clock: the commish any time, anyone while nobody else is sitting (bj_look, migration 063)
const canLook = () => !!LOCAL || !!S?.commish || !(S?.seats || []).some((x) => x.key !== ME);
// knock-outs and the winner, said in the feed once the reveal is done
function tourAnnounce(a, b) {
  if (!b) return;
  if (a?.id === b.id && a.state === 'open' && b.state === 'running') { feedAdd(null, `<b>${b.mode === 'elim' ? 'Elimination' : 'The tournament'} is on</b> · ${fmt(b.start_chips)} chips each`, 'deal'); snd.play.turn(); }
  if (a?.id !== b.id || a.state !== 'running') return;
  for (const p of b.players) {
    const o = a.players.find((q) => q.key === p.key);
    if (o && o.out_at == null && p.out_at != null) feedAdd(p.key, `<b>${esc(nm(p.key))} ${p.key === ME ? 'are' : 'is'} out</b> · ${p.how === 'cut' ? 'lowest stack' : p.how === 'left' ? 'stood up' : 'out of chips'}`, 'bust');
  }
  if (b.state === 'done') {
    const w = b.players.filter((p) => p.place === 1);
    feedAdd(w[0]?.key || null, `<b>${w.map((p) => esc(nm(p.key))).join(' & ')} ${w.length > 1 ? 'split' : w[0]?.key === ME ? 'win' : 'wins'} the ${b.mode === 'elim' ? 'elimination' : 'tournament'}</b>`, 'win');
    snd.play.win(w.some((p) => p.key === ME));
  }
}
let tvT = 0;
function syncTour() {
  const wait = TOUR_HOLD - Date.now();
  clearTimeout(tvT);
  if (wait > 0 && TV && S.tourney && TV.id === S.tourney.id) { tvT = setTimeout(syncTour, wait); return; }
  const prev = TV; TV = S.tourney ? JSON.parse(JSON.stringify(S.tourney)) : null;
  tourAnnounce(prev, TV);
  drawTour(); draw();
}

function toast(t) { const e = $('#bjToast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }

// ---------------------------------------------------------------- the slouch couch (slouch-couch.js; owner, Dec 2026): on voice, watching, not playing
let CC = null, DCOUCH = null;          // the couch; DCOUCH = the demo's made-up one
const onCouch = () => (DCOUCH ? DCOUCH.includes(ME) : !!CC?.on);
const couchList = () => (DCOUCH || CC?.list() || []).filter((k) => (NAMES[k] || DEMO) && !S?.seats.some((s) => s.key === k));      // minus anyone who has since sat down
let SAT = [];                          // who was on it last time, so only a new guy plops down
let CALLED = false;                    // the couch put me on voice (so Get up takes me off; someone already talking stays on)
function drawCouch() {
  const el = $('#bjCouch'); if (!el) return;
  const list = couchList(), can = !!ME && !onCouch(), seated = !!mySeat();
  const show = root.dataset.couch === 'on' && !!(CC || DCOUCH || DEMO) && (list.length > 0 || can || stage.clientWidth >= 600);
  el.hidden = !show; stage.classList.toggle('couch', show); stage.classList.toggle('big', show && list.length > 3);
  stage.classList.toggle('slim', show && seated && !list.length);      // phones: a seated player's empty couch is just its button
  const html = show ? couchBox(list, { can, seated, name: nm, you: nm, base: BASE }) : '';
  el.style.setProperty('--n', Math.max(3, list.length));
  if (el.dataset.h !== html) {
    el.innerHTML = html; el.dataset.h = html;
    el.querySelectorAll('.sc-g').forEach((g) => g.classList.toggle('new', !SAT.includes(g.dataset.k)));
  }
  SAT = list; couchTalk();
}
const couchTalk = () => stage.querySelectorAll('.sc-g').forEach((g) => { const p = V.people[g.dataset.k]; g.classList.toggle('vt', !!p?.talk && !p.muted); });
// on: the couch first, then voice inside the same tap (iPhone needs that for the mic). No mic = still on the couch, just not on voice.
function couchOn() {
  if (mySeat()) return;
  if (DCOUCH) { if (!onCouch()) DCOUCH = [...DCOUCH, ME]; V = { ...V, on: true, people: { ...V.people, [ME]: { talk: false, muted: false } } }; }
  else if (CC) { CC.join(); if (VC && !V.on) { CALLED = true; voiceTap('join'); } }
  if (VIEWNOW !== 'room') go('room');
  draw();
}
function couchOff() {
  if (DCOUCH) { DCOUCH = DCOUCH.filter((k) => k !== ME); V = { ...V, on: false }; delete V.people[ME]; draw(); return; }
  const off = CALLED && !!S?.seats.length && V.on;      // an empty table: he's getting up to set up a game, so voice stays on
  CALLED = false; CC?.leave(); if (off) VC?.leave();
  draw(); toast(off ? "You're off the couch and off voice." : "You're off the couch.");
}
// From a seat to the couch and back (owner, Dec 2026: leave the table without leaving the room). His chips are always saved, a bet that's
// out comes back, and a hand already dealt plays out as it stands.
let TOC = false, LASTSEAT = null;
function askCouch() {
  const me = mySeat(), r = round(); if (!me) return;
  const line = tLive()?.players.some((p) => p.key === ME && p.out_at == null) ? 'You\'ll be out of the match, and you can\'t get back in.'
    : S.tourney?.state === 'open' && S.tourney.players.some((p) => p.key === ME) ? 'This takes you out of the match sign-up too.'
    : playing() && r.hands.some((h) => h.key === ME) ? 'Your hand stands as it is, and it still counts.' : '';
  if (line) leaveSheet({ title: 'Hop on the couch?', yes: 'Hop on', icon: SOFA, line, onYes: toCouch }); else toCouch();
}
async function toCouch() {                         // voice + camera carry on as they are: on stays on, off stays off
  const me = mySeat(); if (!me || TOC) return;
  LASTSEAT = me.seat; PEND = 0;
  if (DCOUCH || DEMO) { DCOUCH = [...(DCOUCH || []).filter((k) => k !== ME), ME]; await call('bj_leave'); load(); return; }
  if (!CC) return;
  TOC = true;
  try { await call('bj_leave'); await load(); toast('You\'re on the couch.'); } catch (er) { TOC = false; toast(errMsg(er)); }
}
const openSeat = () => (S.seats.some((s) => s.seat === LASTSEAT) || LASTSEAT == null ? seatFree() : LASTSEAT);
async function sitBack() {
  const i = openSeat(); if (i == null) { toast('The table is full.'); return; }
  try { await call('bj_sit', { s: i }); if (DCOUCH) DCOUCH = DCOUCH.filter((k) => k !== ME); await load(); } catch (er) { toast(errMsg(er)); load(); }
}
// the lobby's way straight to it while a game is on, for whoever isn't playing
const couchDoor = () => (S?.seats.length && ME && !mySeat() && root.dataset.couch === 'on' && (CC || DCOUCH) ? couchDoorHtml(couchList(), { on: onCouch(), name: nm, you: nm, base: BASE, btn: 'bj-b bj-d' }) : '');
const couchBar = () => `<div class="bj-row"><span class="bj-st"><b class="bj-d">You're on the couch</b><span>${tLive() ? 'A match is on. The table opens again when it ends.' : openSeat() == null ? 'Hang out and watch. Every seat is taken right now.' : S.seats.length ? 'Hang out and watch. Your chips are saved.' : 'The table\'s empty. Your chips are saved.'}</span></span></div>`;
function couchBoot() {
  if (root.dataset.couch !== 'on') return;
  CC = createCouch({ sb, me: ME, table: 'blackjack', onChange: () => { if (S) draw(); } });
  if (CC.wanted() && !mySeat() && VIEWNOW === 'room') { CC.join(); CALLED = true; }      // a reload: voice brings itself back
  draw();
}

// ---------------------------------------------------------------- cards (the Card Room's four-color deck)
const SUIT = {
  s: '<path d="M12 2.5C9.5 6.4 4 9.4 4 13.6c0 2.6 2 4.4 4.2 4.4 1.2 0 2.3-.5 3-1.4-.3 2-1 3.6-2.2 4.9h6c-1.2-1.3-1.9-2.9-2.2-4.9.7.9 1.8 1.4 3 1.4 2.2 0 4.2-1.8 4.2-4.4 0-4.2-5.5-7.2-8-11.1z"/>',
  h: '<path d="M12 21.2C7 17 3 13.6 3 9.2 3 6.4 5.1 4.3 7.7 4.3c1.8 0 3.3 1 4.3 2.4 1-1.4 2.5-2.4 4.3-2.4 2.6 0 4.7 2.1 4.7 4.9 0 4.4-4 7.8-9 12z"/>',
  d: '<path d="M12 2.2 19.3 12 12 21.8 4.7 12z"/>',
  c: '<path d="M12 2.6a4.4 4.4 0 0 0-4.1 6 4.4 4.4 0 1 0 2.8 7.3c-.3 2-1 3.7-2.2 5h7c-1.2-1.3-1.9-3-2.2-5a4.4 4.4 0 1 0 2.8-7.3 4.4 4.4 0 0 0-4.1-6z"/>',
};
function card(c, cls = '', style = '') {
  if (!c) return `<span class="bj-c back ${cls}" style="${style}"><i>${FLAG}</i></span>`;
  const r = c[0] === 'T' ? '10' : c[0], s = c[1];
  return `<span class="bj-c ${s} ${cls}" style="${style}" aria-label="${r}${s}"><b>${r}</b><svg viewBox="0 0 24 24" aria-hidden="true">${SUIT[s]}</svg></span>`;
}
const totalTxt = (h) => (h.soft && h.total < 21 && h.cards.length ? `${h.total - 10}/${h.total}` : String(h.total));
const RES = { win: 'Win', bj: 'Blackjack', push: 'Push', lose: 'Lose', bust: 'Bust' };

// ---------------------------------------------------------------- the table
// The poker table itself (poker-table.css: rail, seats, nameplates, bets), so the two tables always look alike (owner, Dec 2026).
// Dealer at the top, the seats along the near side; seat 0 is the dealer's left (your right), the way the cards go round.
// video faces (table-cams.js, the same as poker's). Never let it stop a hand: calls go through cams()
let CAMS = null;
const cams = (f, ...a) => { try { CAMS?.[f]?.(...a); } catch (e) { console.warn('video', e); } };
const camState = () => { try { return CAMS?.state() || null; } catch (e) { return null; } };
let built = 0;
function build() {
  const n = S.table.seats;
  stage.innerHTML = `<div class="pk-rail"><div class="pk-felt"><div class="bj-rules"><b>Blackjack pays 3 to 2</b><span>Dealer stands on soft 17</span></div></div></div>
    <div class="bj-dealer" id="bjDealer"></div>
    ${Array.from({ length: n }, (_, i) => `<div class="bj-seat pk-seat" data-seat="${i}"></div><div class="bj-hands" data-hands="${i}"></div><div class="bj-spot pk-bet" data-spot="${i}" hidden></div>`).join('')}
    <div class="pk-couch" id="bjCouch" hidden></div><div class="pk-sign" id="bjSign"></div>
    <div class="bj-fx" id="bjFx"></div>`;
  built = n;
}
// where a seat sits on the half-moon's rail, in px: the same walk along the edge between any two seats, out from the middle one. The rail is half an
// oval under a straight side (its CSS border radius: all but the top 28px on big screens, 44% of the height on phones)
const REACH = { wide: 0.8, narrow: 0.67 };       // how far up the edge the end seats are (share of the way from the bottom to the top corner)
function spot(i) {
  const r = stage.querySelector('.pk-rail'), W = stage.clientWidth, narrow = W <= 600, cx = r.offsetLeft + r.offsetWidth / 2, inset = narrow ? 4 : 6;
  const a = r.offsetWidth / 2 - inset, h = r.offsetHeight, b = (narrow ? h * 0.44 : h - 28) - inset, top = r.offsetTop + h - inset - b;
  const mid = (S.table.seats - 1) / 2, k = mid - i, f = Math.abs(k) / mid, pts = [[0, b, 0]];
  for (let n = 1; n <= 90; n++) { const t = (n * Math.PI) / 180, x = a * Math.sin(t), y = b * Math.cos(t), l = pts[n - 1]; pts.push([x, y, l[2] + Math.hypot(x - l[0], y - l[1])]); }
  const d = f * (narrow ? REACH.narrow - (stage.classList.contains('full') ? 0 : 0.085) : REACH.wide) * (pts[90][2] + top - r.offsetTop), q = pts.find((v) => v[2] >= d);
  const x = q ? q[0] : a, y = q ? q[1] : pts[90][2] - d;
  return { x: cx + (k < 0 ? x : -x), y: top + y + (!k && W >= 600 ? 14 : 0), side: f > 0.75 ? (k < 0 ? -1 : 1) : 0, right: k < 0 };      // the middle seat a little further out, like yours in poker
}
// cards in front of his face, then his bet, both toward the middle of the table (the end seats' go sideways)
function place() {
  const has = (n) => S.seats.some((x) => x.seat === n), last = S.table.seats - 1;
  stage.classList.toggle('full', (has(0) && has(1)) || (has(last) && has(last - 1)));      // phones: a little taller
  const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
  const narrow = W < 600, at = (el, x, y) => { el.style.left = (x / W) * 100 + '%'; el.style.top = (y / H) * 100 + '%'; };
  for (let i = 0; i < S.table.seats; i++) {
    const seat = stage.querySelector(`[data-seat="${i}"]`), hands = stage.querySelector(`[data-hands="${i}"]`), bet = stage.querySelector(`[data-spot="${i}"]`);
    const p = spot(i); at(seat, p.x, p.y);
    const face = seat.querySelector('.pk-who'), r = (face?.offsetWidth || 40) / 2, fy = p.y - seat.offsetHeight / 2 + r;
    const gap = narrow ? 9 : 15, hw = hands.childElementCount ? hands.offsetWidth : 0, hh = hw ? hands.offsetHeight : 0, bw = bet.offsetWidth, bh = bet.offsetHeight;
    if (p.side) {
      let x = p.x + p.side * (r + gap);
      if (hw) { at(hands, x + p.side * hw / 2, fy); x += p.side * (hw + (narrow ? 5 : 12)); }
      if (W < 800 && hw) at(bet, p.x + p.side * ((seat.querySelector('.pk-plate')?.offsetWidth || 62) / 2 + 5 + bw / 2), fy + hh / 2 + 8 + bh / 2);     // phones + small iPads: under his cards, clear of his nameplate and the dealer
      else at(bet, x + p.side * bw / 2, fy);
    } else {
      let y = fy - r - gap;
      if (hw) { at(hands, p.x, y - hh / 2); y -= hh + (narrow ? 7 : 9); }
const m = p.right ? -1 : 1, mid = i === (S.table.seats - 1) / 2;
      if (narrow && !mid && hw) at(bet, p.x + m * (hw / 2 + 6 + bw / 2), y + 7 + hh / 2);        // phones: beside his cards, toward the middle
      else at(bet, p.x + (W < 800 && !mid ? m * 62 : 0), y - bh / 2);                            // small iPads: a little in, clear of the end seats' bets
    }
    bet.classList.toggle('l', p.right);
  }
}

// what's been drawn already: cards that are new get the deal animation, chips that are new drop in
let seenCards = {}, seenStack = {}, revealAt = 0, flown = null, lastRid = null;
function handHtml(h, r, d) {
  const id = `${r.id}:${h.seat}:${h.idx}`, had = seenCards[id] ?? 0;
  seenCards[id] = h.cards.length;
  const cards = h.cards.map((c, i) => card(c, i >= had ? 'deal' : '', i >= had ? `animation-delay:${(i - had) * 120}ms` : '')).join('');
  const turn = r.phase === 'play' && r.to_seat === h.seat && r.to_idx === h.idx;
  const res = r.phase === 'done' && h.result ? `<span class="bj-res ${h.result}" style="animation-delay:${d}ms">${RES[h.result]}</span>` : '';   // lands on the total
  const tot = `<span class="bj-tot ${h.total > 21 ? 'bust' : ''} ${h.total === 21 ? 'b21' : ''}">${h.total > 21 ? 'Bust' : totalTxt(h)}</span>`;
  return `<div class="bj-hand ${turn ? 'turn' : ''} ${h.doubled ? 'dbl' : ''}"><span class="bj-cards n${h.cards.length}">${cards}</span><span class="bj-tw2">${tot}${res}</span></div>`;
}
const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const handsOf = (r, i) => (r ? r.hands.filter((h) => h.seat === i) : []);
// what he did, the last line of his nameplate (poker's words): his move while the hand's on, then what he won or lost once the chips have moved
function said(hs, r) {
  if (!hs.length) return null;
  if (r.phase === 'done') {
    if (flown !== r.id) return SAID[r.id]?.[hs[0].seat] || null;
    const net = hs.reduce((a, h) => a + (h.paid || 0) - h.bet, 0);
    return net > 0 ? ['win', `Won ${fmt(net)}`] : net < 0 ? ['fold', `Lost ${fmt(-net)}`] : ['', 'Push'];
  }
  const h = hs.find((x) => r.to_seat === x.seat && r.to_idx === x.idx) || hs[hs.length - 1];
  const w = h.total > 21 ? ['fold', 'Bust'] : h.cards.length === 2 && h.total === 21 && !h.split ? ['win', 'Blackjack'] : h.doubled ? ['', 'Double'] : h.done ? ['', 'Stand'] : h.cards.length > 2 ? ['', 'Hit'] : h.split ? ['', 'Split'] : null;
  (SAID[r.id] ||= {})[h.seat] = w;
  return w;
}
const SAID = {};
function seatHtml(i, s, r) {
  if (!s) {
    const can = (ME || LOCAL) && !mySeat();
    return can ? `<button class="pk-sit pk-d" data-sit="${i}" aria-label="Sit in seat ${i + 1}"><span>${PLUS}Sit</span></button>` : '<span class="pk-open"></span>';
  }
  const hands = handsOf(r, i), tp = TV?.state === 'running' ? tvP(s.key) : null;
  // his chips: yours from the table, the others' from the chip count
  let money = tp ? (tp.out_at != null ? 'Out' : tp.chips) : s.key === ME ? (S.chips ?? 0) : S.board?.find((b) => b.key === s.key)?.chips ?? null;
  if (s.away && !hands.length) money = 'Away';   // off the page 2+ min (migration 065; stood up after 10)
  // the payout is already in the count once the round settles: hold it back until the chips fly home, then count it up (slide)
  if (typeof money === 'number' && r?.phase === 'done' && flown !== r.id) money -= hands.reduce((a, h) => a + (h.paid || 0), 0);
  const cu = typeof money === 'number' && hands.length && flown === r?.id ? `data-cu="${esc(s.key)}" data-cv="${money}"` : '';
  const say = said(hands, r);
  return `<div class="pk-who"><span class="bj-face pk-face">${face(s.key)}<svg class="pk-clock" viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="47"/><circle class="r" cx="50" cy="50" r="47"/></svg></span></div>
    <div class="bj-plate pk-plate"><b>${esc(s.key === ME ? NAMES[ME] || (ME === 'you' ? 'You' : cap(ME)) : nm(s.key))}</b>${money != null ? `<span ${cu}>${typeof money === 'number' ? fmt(cu ? shown(s.key, money) : money) : money}</span>` : ''}${say ? `<i class="pk-act ${say[0]}">${say[1]}</i>` : ''}</div>`;
}
// his bet: a stack of his chips + the amount
function betHtml(i, s, r) {
  if (!s) return '';
  const hands = handsOf(r, i), bet = hands.length ? hands.reduce((a, h) => a + h.bet, 0) : s.bet || (s.key === ME ? PEND : 0);
  const skey = `${s.key}:${r?.id || 'b'}`, had = seenStack[skey] ?? 0, n = chipCount(bet);
  seenStack[skey] = n;
  return bet && (hands.length ? flown !== r.id : true) ? `${chipStack(chipFor(s.key), bet, Math.max(0, n - had))}<span>${fmt(bet)}</span>` : '';
}
// Once the hand is over the dealer plays it out slowly (owner: "more dramatic, add them up as they're turned over"):
// a beat, the hole card lifts and turns, then each card he draws lands on its own beat, and his total counts up with
// every card until he busts (then it just says Bust). The players' results wait for him.
const FLIP_AT = 450, FLIP_MS = 900, STEP = 1150;
const revAt = (i) => (i <= 1 ? FLIP_AT : FLIP_AT + FLIP_MS + (i - 2) * STEP);      // when card i starts showing
const totAt = (i) => (i <= 1 ? FLIP_AT + FLIP_MS * 0.6 : revAt(i) + 380);          // when the total takes it in
const revEnd = (n) => totAt(n - 1) + 650;
let REV = { id: null, at: 0, anim: false }, revT = [];
function revealDelay() { const r = round(); if (!r || r.phase !== 'done') return 0; return Math.max(0, revealAt - Date.now()); }
function hval(cs) { let t = 0, a = 0; for (const c of cs) { if (!c) continue; t += cv(c); if (c[0] === 'A') a++; } return a && t + 10 <= 21 ? t + 10 : t; }
function dealerHtml(r) {
  if (!r) return `<span class="bj-dl bj-d">Dealer</span><span class="bj-tot"></span><span class="bj-cards dealer"><span class="bj-c slot"></span><span class="bj-c slot"></span></span>`;
  const id = `${r.id}:d`, had = seenCards[id] ?? 0, done = r.phase === 'done';
  if (done && REV.id !== r.id) REV = { id: r.id, at: Date.now(), anim: false };       // opened the page on a finished hand
  const since = Date.now() - REV.at;
  const cards = r.dealer.map((c, i) => {
    if (!done) return i >= had ? card(c, 'deal', `animation-delay:${i * 240}ms`) : card(c);
    if (i === 0 || !REV.anim) return card(c);
    const d = revAt(i) - since;
    if (i === 1) return d > -FLIP_MS ? `<span class="bj-fc" style="--d:${d}ms">${card(null, 'bk')}${card(c, 'fr')}</span>` : card(c);
    return d > -400 ? card(c, 'deal slow', `animation-delay:${d}ms`) : card(c);
  }).join('');
  seenCards[id] = r.dealer.length;
  return `<span class="bj-dl bj-d">Dealer</span><span class="bj-tot" id="bjDtot"></span><span class="bj-cards dealer n${r.dealer.length}">${cards}</span>`;
}
// the dealer's total: what's face up so far, counting up as the cards turn
function dealerTotal(r) {
  revT.forEach(clearTimeout); revT = [];
  const el = $('#bjDtot'); if (!el || !r) return;
  const set = (n, pop) => { el.textContent = n > 21 ? 'Bust' : String(n); el.classList.toggle('bust', n > 21); if (pop) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); if (n > 21) snd.play.fold?.(); } };
  if (r.phase !== 'done' || !REV.anim) { set(r.phase === 'done' ? r.dealer_total : hval([r.dealer[0]]), false); return; }
  const since = Date.now() - REV.at;
  let shown = 1;
  for (let i = 1; i < r.dealer.length; i++) if (totAt(i) <= since) shown = i + 1;
  set(hval(r.dealer.slice(0, shown)), false);
  for (let i = shown; i < r.dealer.length; i++) {
    const v = hval(r.dealer.slice(0, i + 1));
    revT.push(setTimeout(() => { set(v, true); }, totAt(i) - since));
    revT.push(setTimeout(() => snd.play.card(), Math.max(0, revAt(i) - since + (i === 1 ? 250 : 0))));
  }
}

function draw() {
  if (TOC && S && !mySeat()) { TOC = false; CC.join(); return; }        // his seat is gone: onto the couch before anything draws (joining redraws)
  if (CC?.on && mySeat()) { CC.leave(); CALLED = false; return; }       // took a seat: off the couch, still on voice (leaving it redraws)
  applyView();
  if (!S) return;
  const f = feltOf(S.table.felt); root.style.setProperty('--felt', f.felt); root.style.setProperty('--felt2', f.felt2 || f.felt);
  if (built !== S.table.seats) build();
  const r = round();
  if (r && r.id !== lastRid) { lastRid = r.id; flown = null; }
  const bySeat = Object.fromEntries(S.seats.map((s) => [s.seat, s]));
  const dl = $('#bjDealer'), dh = dealerHtml(r);
  if (dl.dataset.h !== dh) { dl.innerHTML = dh; dl.dataset.h = dh; dealerTotal(r); }
  for (let i = 0; i < S.table.seats; i++) {
    const el = stage.querySelector(`[data-seat="${i}"]`), s = bySeat[i];
    const html = seatHtml(i, s, r);
    if (el.dataset.h !== html) {
      const old = el.querySelector('.bj-face img');
      el.innerHTML = html; el.dataset.h = html;
      if (old && el.dataset.k === s?.key) el.querySelector('.bj-face img')?.replaceWith(old);
      el.dataset.k = s?.key || '';
    }
    const hs = handsOf(r, i), d = revealDelay(), hEl = stage.querySelector(`[data-hands="${i}"]`), bEl = stage.querySelector(`[data-spot="${i}"]`);
    const key = hs.length ? JSON.stringify([r.id, r.phase, r.to_seat === i && r.to_idx, hs.map((h) => [h.cards, h.result, h.doubled])]) : '';
    if (hEl.dataset.h !== key) { hEl.dataset.h = key; hEl.className = `bj-hands n${hs.length}${s?.key === ME ? ' mine' : ''}`; hEl.innerHTML = hs.map((h) => handHtml(h, r, d)).join(''); }
    const bet = betHtml(i, s, r), bk = bet ? `${s.key}:${chipKey(s.key)}:${bet.replace(/^[^]*<span>/, '')}` : '';
    if (bEl.dataset.h !== bk) { bEl.dataset.h = bk; bEl.innerHTML = bet; bEl.hidden = !bet; }
    const out = s && ((TV?.state === 'running' && tvP(s.key)?.out_at != null) || (s.away && s.key !== ME)), on = r?.phase === 'play' && hs.length > 0;
    const bust = hs.length > 0 && hs.every((h) => h.total > 21), won = flown === r?.id && r?.phase === 'done' && hs.reduce((a, h) => a + (h.paid || 0) - h.bet, 0) > 0;
    el.className = 'bj-seat pk-seat' + (s ? '' : ' empty') + (out ? ' out' : '') + (s?.key === ME ? ' me' : '') + (on && !bust ? ' in' : '') + (bust ? ' folded' : '') + (won ? ' won' : '')
      + (s && V.people[s.key]?.talk && !V.people[s.key]?.muted ? ' vt' : '') + (r?.phase === 'play' && r.to_seat === i ? ' turn' : '');
  }
  cams('tick', VIEWNOW === 'room', !!mySeat() || onCouch()); cams('paint', stage);
  drawCouch(); cams('paint', stage); place(); clockRing();
  drawBar(); drawFeed();
}

// the gold ring round whoever's turn it is runs down with the clock, like poker's
let ringT = 0;
function clockRing() {
  cancelAnimationFrame(ringT);
  const r = round(), all = (S.table.turn_s || NOCLOCK) * 1000, el = r?.phase === 'play' && stage.querySelector(`[data-seat="${r.to_seat}"] .pk-clock .r`);
  if (!el) return;
  if (!r.deadline || all >= 999e3) { el.style.strokeDashoffset = 0; return; }
  const end = Date.parse(r.deadline), len = 2 * Math.PI * 47;
  el.style.strokeDasharray = len;
  const step = () => { const left = Math.max(0, end - serverNow()); el.style.strokeDashoffset = len * (1 - Math.min(1, left / all)); el.parentNode.classList.toggle('hot', left < 8000); if (left > 0 && el.isConnected) ringT = requestAnimationFrame(step); };
  step();
}
let rzT = 0;
addEventListener('resize', () => { cancelAnimationFrame(rzT); rzT = requestAnimationFrame(() => { if (S && VIEWNOW === 'room') place(); thumb(true); }); });

// ---------------------------------------------------------------- the bar
const TIME_SVG = (left, all) => `<svg class="bj-clk" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="t"/><circle cx="18" cy="18" r="15" class="f" style="stroke-dasharray:${(94.25 * Math.max(0, left) / all).toFixed(1)} 94.25"/></svg>`;
function secsLeft(at) { return at ? Math.max(0, Math.ceil((new Date(at).getTime() - serverNow()) / 1000)) : 0; }
// your run right now (migration 081): S.streak = 5 (won 5 in a row) or -3 (lost 3), a small W5 / L3 pill beside the bar's title
// the whole time you sit. Held back while the dealer turns his cards, so it doesn't give the hand away.
let RUN = 0, runShown = null;
function runHtml() {
  if (revealDelay() <= 0) RUN = S.streak || 0;
  const n = Math.abs(RUN), t = `${n} ${RUN > 0 ? 'win' : 'loss'}${n === 1 ? '' : RUN > 0 ? 's' : 'es'} in a row`;
  return RUN ? `<i class="bj-rt bj-run ${RUN > 0 ? 'up' : 'down'}" role="img" aria-label="${t}" title="${t}">${RUN > 0 ? 'W' : 'L'}${n}</i>` : '';
}
function drawBar() {
  const me = mySeat(), r = round(), chips = S.chips ?? 0, ch = chipOf(CHIPS, myChip());
  const run = me ? runHtml() : '';
  let html;
  const tx = S.tourney, tl = tLive(), tme = tl?.players.find((p) => p.key === ME);
  if (!ME && !LOCAL) html = `<p class="bj-msg">Members only. <a href="${BASE}/login/">Log in</a> to play.</p>`;
  else if (!me && onCouch()) html = couchBar();
  else if (!me && tl) html = `<p class="bj-msg">A tournament is on. Watch from here; the table opens again when it ends.</p>`;
  else if (me && tx?.state === 'open' && !playing()) html = `<p class="bj-msg">Sign-up is open. Join below, or leave the table to watch.</p>`;
  else if (me && tl && (!tme || tme.out_at != null) && !(playing() && r.hands.some((h) => h.key === ME))) html = `<p class="bj-msg">You're out of this one. Stick around for the finish.</p>`;
  else if (!me) html = `<p class="bj-msg">${S.seats.length >= S.table.seats ? 'The table is full.' : 'Tap an open seat to sit down.'}</p><span class="bj-mine">Your chips <b>${fmt(chips)}</b></span>`;
  else if (myTurn()) {
    const h = curHand(), two = h.cards.length === 2;
    const canD = two && !(h.split && h.cards[0][0] === 'A') && chips >= h.bet;
    const canS = two && cv(h.cards[0]) === cv(h.cards[1]) && chips >= h.bet && r.hands.filter((x) => x.seat === h.seat).length < 4;
    const left = secsLeft(r.deadline), all = S.table.turn_s || NOCLOCK;
    html = `<div class="bj-row"><span class="bj-st"><i class="dot"></i><b class="bj-d">Your turn</b>${run}<span>${h.split ? `Hand ${h.idx + 1} · ` : ''}${h.total > 21 ? 'Bust' : totalTxt(h)}</span></span>${r.deadline && all < 999 ? `<span class="bj-left">${TIME_SVG(left, all)}<i>${left}s</i></span>` : ''}</div>
      <div class="bj-acts four"><button class="bj-b bj-d" data-act="hit">Hit</button><button class="bj-b solid bj-d" data-act="stand">Stand</button>
        <button class="bj-b bj-d" data-act="double" ${canD ? '' : 'disabled'}>Double</button><button class="bj-b bj-d" data-act="split" ${canS ? '' : 'disabled'}>Split</button></div>`;
  } else if (playing()) {
    const h = curHand(), mine = r.hands.filter((x) => x.key === ME);
    const line = mine.length ? mine.map((x) => (x.total > 21 ? 'Bust' : x.total === 21 && x.cards.length === 2 && !x.split ? 'Blackjack!' : `You have ${x.total}`)).join(' · ') : "You're sitting this one out.";
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">${h ? `${esc(nm(h.key))}'s turn` : 'Dealer'}</b>${run}<span>${line}</span></span></div>`;
  } else if (me.bet > 0) {
    const wait = S.seats.filter((s) => !s.bet).map((s) => nm(s.key));
    const left = secsLeft(S.table.bet_until);
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Bet out · ${fmt(me.bet)}</b>${run}<span>${wait.length ? `Waiting on ${esc(wait.join(', '))}${left ? ` · cards in ${left}s` : ''}` : 'Here come the cards…'}</span></span></div>
      <div class="bj-acts one"><button class="bj-b bj-d" data-x="unbet">Take it back</button></div>`;
  } else if (chips + PEND < S.table.min_bet && !PEND && !tl) {
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Out of chips</b>${run}<span>Reload for another ${fmt(START)}. It counts on the board.</span></span></div>
      <div class="bj-acts one"><button class="bj-b mint bj-d" data-x="reload">Reload ${fmt(START)}</button></div>`;
  } else {
    const last = me.last_bet && me.last_bet <= chips ? me.last_bet : 0;
    const tleft = tl && S.table.bet_until ? secsLeft(S.table.bet_until) : 0;
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Place your bet</b>${run}<span>You have ${fmt(chips)} · ${fmt(S.table.min_bet)} to ${fmt(S.table.max_bet)}</span></span><span class="bj-betv ${PEND ? 'on' : ''}"><small>Your bet</small><b class="bj-d">${fmt(PEND)}</b></span>${tleft ? `<span class="bj-left" title="No bet by then = the minimum">${TIME_SVG(tleft, S.table.bet_s + 6)}<i>${tleft}s</i></span>` : ''}
</div>
      <div class="bj-chips">${BETS.map((b) => `<button class="bj-chip" data-add="${b}" ${PEND + b > Math.min(chips, S.table.max_bet) ? 'disabled' : ''} aria-label="Add ${b}">${chipFace(ch, b >= 1000 ? b / 1000 + 'K' : String(b))}</button>`).join('')}</div>
      <div class="bj-acts three"><button class="bj-b bj-d" data-x="clear" ${PEND ? '' : 'disabled'}>Clear</button>
        <button class="bj-b bj-d" data-x="same" ${last ? '' : 'disabled'}>${last ? `Same ${fmt(last)}` : 'Same bet'}</button>
        <button class="bj-b mint bj-d" data-x="bet" ${PEND >= S.table.min_bet ? '' : 'disabled'}>Deal${PEND ? ` ${fmt(PEND)}` : ''}</button></div>`;
  }
  // the way out, in the same spot the whole time you sit (owner: the guys missed "Stand up" and closed the page)
  // Start a match only between hands (owner: the match set-up kept opening on its own: a quick second tap on Hit or Stand landed
  // on it, because the bar gets shorter once your turn is over and it slides up under the finger; GUARD drops those taps too)
  const foot = footHtml(me ? `${(!tx || tx.state === 'done') && !playing() && !me.bet ? '<button data-t="setup">Start a match</button>' : ''}<button data-x="leave">${DOOR}Leave table</button>` : onCouch() ? `${tLive() || openSeat() == null ? '' : `<button class="mint" data-x="sitBack">${LASTSEAT == null ? 'Sit down' : 'Sit back down'}</button>`}<button data-x="couchOff">${DOOR}Get up</button>` : '', vCtl());
  html = `<div class="bj-ctl pk-ctl nohole${voiceOk() ? ' hasv' : ''}"><div class="pk-crow"><div class="pk-move">${html}</div></div>${foot}</div>`;
  // only what changed: the clock redraws this twice a second, and a tap on a button that was just replaced is lost
  if (bar.dataset.h !== html) { patchHtml(bar, html); bar.dataset.h = html; }
  GUARD.look();
  if (me && RUN !== runShown) { if (runShown != null) bar.querySelector('.bj-run')?.classList.add('pop'); runShown = RUN; }
}
const GUARD = footGuard(root, '.lt-foot');
// "Leave the table?": from the bar, or from the Lobby button while you're sitting (then "Keep my seat" goes to the lobby too)
function askLeave(toLobby) {
  const me = mySeat(), r = round(); if (!me) return;
  const inT = tLive()?.players.some((p) => p.key === ME && p.out_at == null), signed = S.tourney?.state === 'open' && S.tourney.players.some((p) => p.key === ME);
  const line = inT ? 'You\'ll be out of the match, and you can\'t get back in.'
    : signed ? 'This takes you out of the match sign-up too.'
    : playing() && r.hands.some((h) => h.key === ME) ? 'Your hand stands as it is, and it still counts.'
    : me.bet > 0 ? `Your ${fmt(me.bet)} bet comes back to you.`
    : toLobby ? 'You\'re still in your seat, and the table waits on you.' : 'Your chips are saved for next time.';
  leaveSheet({ title: toLobby ? 'Done playing?' : undefined, line, no: toLobby ? 'Keep my seat' : 'Keep playing', onYes: leaveNow, onNo: toLobby ? () => go('lobby') : null });
}
async function leaveNow() {
  PEND = 0;
  try { await call('bj_leave'); await load(); } catch (er) { toast(errMsg(er)); return; }
  toast('You left the table.');
  if (VIEWNOW !== 'lobby' && !document.documentElement.classList.contains('s4-shell')) go('lobby');   // (not from under another page)
}
const cv = (c) => (c[0] === 'A' ? 1 : 'TJQK'.includes(c[0]) ? 10 : +c[0]);
function pickHtml() {
  const cur = myChip();
  return `<div class="bj-pick"><b class="bj-d">Your chips</b><p>Everyone at the table sees your color, at poker too.</p>
    <div class="bj-pk">${CHIPS.map((c) => `<button class="bj-pc ${c.key === cur ? 'on' : ''}" data-chip="${c.key}" aria-label="${esc(c.name)} chips" title="${esc(c.name)}">${chipFace(c)}<i>${esc(c.name)}</i></button>`).join('')}</div></div>`;
}

// ---------------------------------------------------------------- what just happened
let FEED = [];
function feedAdd(k, html, cls = '') { FEED.unshift({ k, html, cls, at: Date.now() }); FEED.length = Math.min(FEED.length, 5); drawFeed(true); }
// like poker: the newest move is one line under the table, the ones before it sit under the box
function drawFeed(fresh) {
  const row = (f, i) => `<div class="pk-fl ${i ? 'old' : 'new'} ${f.cls}"${i || fresh ? '' : ' style="animation:none"'}>${f.k ? `<span class="pk-ff">${face(f.k)}</span>` : ''}<span>${f.html}</span></div>`;
  const html = FEED.slice(0, 1).map(row).join(''), old = FEED.slice(1).map((f) => row(f, 1)).join('');
  if (feedEl.dataset.h !== html) { feedEl.innerHTML = html; feedEl.dataset.h = html; }
  if (logEl.dataset.h !== old) { logEl.innerHTML = old; logEl.dataset.h = old; }
  logEl.hidden = FEED.length < 2;
}
function announce(a, b) {
  const r = b?.round, ar = a?.round; if (!r) return;
  if (!ar || ar.id !== r.id) {
    if (r.phase === 'play' || !ar) { feedAdd(null, `<b>Hand ${r.n}</b> · the cards are out`, 'deal'); snd.play.deal(r.hands.length + 1); }
    if (r.phase === 'done') finish(r);
    return;
  }
  for (const h of r.hands) {
    const o = ar.hands.find((x) => x.seat === h.seat && x.idx === h.idx);
    if (!o) continue;
    const who = `<b>${esc(nm(h.key))}</b>`, you = h.key === ME;
    if (h.cards.length > o.cards.length && h.cards.length > 2) {
      if (h.doubled && !o.doubled) feedAdd(h.key, `${who} ${you ? 'double' : 'doubles'} · ${h.total > 21 ? 'bust' : h.total}`);
      else feedAdd(h.key, `${who} ${you ? 'hit' : 'hits'} · ${h.total > 21 ? 'bust' : totalTxt(h)}`, h.total > 21 ? 'bust' : '');
      snd.play.card();
    } else if (h.done && !o.done && h.cards.length === o.cards.length && ar.phase === 'play') {
      feedAdd(h.key, `${who} ${you ? 'stand' : 'stands'} on ${h.total}`); snd.play.check();
    }
  }
  if (r.hands.length > ar.hands.length) { const h = r.hands.find((x) => !ar.hands.some((o) => o.seat === x.seat && o.idx === x.idx)); if (h) { feedAdd(h.key, `<b>${esc(nm(h.key))}</b> ${h.key === ME ? 'split' : 'splits'}`); snd.play.card(2); } }
  if (myTurn() && !(ar.phase === 'play' && ar.to_seat === r.to_seat && ar.to_idx === r.to_idx && curHandOf(ar)?.key === ME)) snd.play.turn();
  if (r.phase === 'done' && ar.phase !== 'done') finish(r);
}
const curHandOf = (r) => r?.hands.find((h) => h.seat === r.to_seat && h.idx === r.to_idx);
// the dealer's turn, then who won: results, sounds, and the chips slide (owner: "whoever wins, the chips slide to that person")
function finish(r) {
  REV = { id: r.id, at: Date.now(), anim: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  revealAt = REV.at + (REV.anim ? revEnd(r.dealer.length) : 0);
  TOUR_HOLD = revealAt + 900;
  draw();
  setTimeout(() => {
    const dv = r.dealer_total;
    feedAdd(null, dv > 21 ? '<b>Dealer busts</b>' : `<b>Dealer has ${dv}</b>`, 'deal');
    const mine = r.hands.filter((h) => h.key === ME), net = mine.reduce((a, h) => a + (h.paid || 0) - h.bet, 0);
    const winners = [...new Set(r.hands.filter((h) => h.result === 'win' || h.result === 'bj').map((h) => h.key))];
    winners.filter((k) => k !== ME).forEach((k) => { const w = r.hands.filter((h) => h.key === k).reduce((a, h) => a + (h.paid || 0) - h.bet, 0); if (w > 0) feedAdd(k, `<b>${esc(nm(k))} ${w ? 'wins' : ''} ${fmt(w)}</b>`, 'win'); });
    if (mine.length) feedAdd(ME, net > 0 ? `<b>You win ${fmt(net)}</b>` : net < 0 ? `<b>You lose ${fmt(-net)}</b>` : '<b>Push</b> · your bet comes back', net > 0 ? 'win' : net < 0 ? 'lose' : '');
    snd.play.win(net > 0);
    slide(r);
  }, revealDelay() + 250);
}
// chips fly: lost bets to the dealer, won bets get the dealer's chips then go home with the winnings, pushes go home
function slide(r) {
  const fx = $('#bjFx'), dl = $('#bjDealer'); if (!fx || !dl || matchMedia('(prefers-reduced-motion: reduce)').matches) { flown = r.id; draw(); return; }
  const box = stage.getBoundingClientRect(), at = (el) => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2 - box.left, y: b.top + b.height / 2 - box.top }; };
  const dPos = at(dl);
  const seats = [...new Set(r.hands.map((h) => h.seat))];
  for (const seat of seats) {
    const spot = stage.querySelector(`[data-spot="${seat}"]`), who = stage.querySelector(`[data-seat="${seat}"] .bj-face`);
    if (!spot) continue;
    const hs = r.hands.filter((h) => h.seat === seat), k = hs[0].key, c = chipFor(k);
    const bet = hs.reduce((a, h) => a + h.bet, 0), paid = hs.reduce((a, h) => a + (h.paid || 0), 0);
    const sp = at(spot), home = who ? at(who) : sp;
    const piece = (amt, x, y) => { const e = document.createElement('div'); e.className = 'bj-fly'; e.style.left = x + 'px'; e.style.top = y + 'px'; e.innerHTML = chipStack(c, amt, 0); fx.appendChild(e); return e; };
    const go = (e, from, to, delay, fade) => e.animate([{ transform: `translate(-50%,-50%) translate(0,0)`, opacity: 1 }, { transform: `translate(-50%,-50%) translate(${to.x - from.x}px,${to.y - from.y}px)`, opacity: fade ? 0 : 1 }],
      { duration: 650, delay, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).finished.then(() => e.remove());
    if (paid === 0) go(piece(bet, sp.x, sp.y), sp, dPos, 0, true);
    else {
      const win = paid - bet;
      if (win > 0) { const e = piece(win, dPos.x, dPos.y); go(e, dPos, { x: sp.x + 16, y: sp.y }, 0, false); }
      const all = piece(paid, sp.x, sp.y);
      all.style.visibility = 'hidden';
      setTimeout(() => { all.style.visibility = ''; go(all, sp, home, 0, true); snd.play.chips(4); }, win > 0 ? 800 : 200);
      // his chip count counts up, a chip at a time, as the stack reaches his face
      countUp(k, paid, { delay: (win > 0 ? 800 : 200) + 560, ms: 1000, fmt: (v) => fmt(Math.round(v)), tick: k === ME ? () => snd.play.chips(1) : null });
    }
  }
  flown = r.id;
  setTimeout(() => draw(), 30);
}

// ---------------------------------------------------------------- the chip count
let LBV = 'net', lbT = 0;
const runTag = (r) => (r.streak > 0 ? `<i class="bj-rt up">W${r.streak}</i>` : r.loss_streak > 0 ? `<i class="bj-rt down">L${r.loss_streak}</i>` : '—');
function lb() {
  clearTimeout(lbT);
  const hold = revealDelay();      // the board waits for the dealer too
  if (hold > 0 && lbBox.innerHTML) { lbT = setTimeout(lb, hold + 300); return; }
  const rows = S?.board || [];
  if (!rows.length) { lbBox.innerHTML = ''; return; }
  const body = rows.map((r, i) => {
    const pct = r.hands ? Math.round((100 * r.wins) / r.hands) : 0;
    return `<div class="bj-lr ${r.key === ME ? 'me' : ''}" role="row"><span class="bj-n">${i + 1}</span><span class="bj-lp"><span class="bj-ff">${face(r.key)}</span><b>${esc(nm(r.key))}</b></span>
      <span class="w">${fmt(r.chips)}</span><span class="net ${r.net > 0 ? 'up' : r.net < 0 ? 'down' : ''}">${signed(r.net)}</span>
      <span class="w">${fmt(r.hands)}</span><span class="w m">${r.hands ? pct + '%' : '—'}</span><span class="m">${fmt(r.blackjacks)}</span><span class="m">${runTag(r)}</span><span class="m">${fmt(r.best_streak)}</span><span class="m">${r.worst_streak == null ? '—' : fmt(r.worst_streak)}</span><span class="m">${r.best_win ? '+' + fmt(r.best_win) : '—'}</span>
      <span class="bj-lsk">Streak ${runTag(r)}<span>Best <b>${fmt(r.best_streak)}</b></span><span>Worst <b>${r.worst_streak == null ? '—' : fmt(r.worst_streak)}</b></span></span></div>`;
  }).join('');
  lbBox.innerHTML = `<div class="bj-lh"><h2 class="bj-d">The chip count</h2><span class="bj-lnote">${LOCAL?.isLocal ? 'This device only' : 'Net = chips − reloads'}</span></div>
    <div class="bj-lt" role="table"><div class="bj-lr h" role="row"><span></span><span>Player</span><span class="w">Chips</span><span>Net</span><span class="w">Hands</span><span class="w m">Won</span><span class="m">BJs</span><span class="m">Streak now</span><span class="m">Best streak</span><span class="m">Worst streak</span><span class="m">Best hand</span></div>${body}</div>`;
}

// ---------------------------------------------------------------- data
let loading = null, again = false, tickT = 0, clockT = 0;
function call(name, args) {
  if (LOCAL) return LOCAL.call(name, args);
  return sb.rpc(name, { tid: TID, ...args }).then(({ error }) => { if (error) throw error; });
}
async function load() {
  const prev = S;
  if (LOCAL) S = LOCAL.state();
  else {
    if (loading) { again = true; return loading; }
    loading = (async () => {
      const { data, error } = await sb.rpc('bj_load', { tid: TID });
      if (error) throw error;
      if (data) { OFF = new Date(data.now).getTime() - Date.now(); S = data; }
    })().finally(() => { loading = null; if (again) { again = false; load(); } });
    try { await loading; } catch (e) { console.warn('bj_load', e); return; }
  }
  if (!S) return;
  if (mySeat()?.bet) PEND = 0;
  announce(prev, S);
  draw(); lb(); schedule(); syncTour();
}
// the next moment something is due (a turn clock, the betting clock, the end of the result): ask the table then
function schedule() {
  clearTimeout(tickT);
  const r = round(), ats = [];
  if (r?.deadline && (r.phase === 'play' ? (S.table.turn_s || NOCLOCK) < 999 : true)) ats.push(new Date(r.deadline).getTime());
  if (S.table.bet_until) ats.push(new Date(S.table.bet_until).getTime());
  const next = Math.min(...ats.filter((t) => t > 0));
  if (Number.isFinite(next)) tickT = setTimeout(() => { (LOCAL ? LOCAL.call('bj_tick') : sb.rpc('bj_tick', { tid: TID })).then(load, load); }, Math.max(250, next - serverNow() + 300));
}
setInterval(() => { if (S && (myTurn() || ((mySeat()?.bet || tLive()) && S.table.bet_until))) { delete bar.dataset.h; drawBar(); } }, 500);

// ---------------------------------------------------------------- taps
root.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'bjSound') { snd.setOn(!snd.on); paintSound(); return; }
  if (t.id === 'bjInfo') { const h = $('#bjHow'); h.hidden = !h.hidden; t.setAttribute('aria-expanded', String(!h.hidden)); return; }
  if (t.dataset.sit != null) {
    if (!ME && !LOCAL) { location.href = `${BASE}/login/`; return; }
    call('bj_sit', { s: +t.dataset.sit }).then(load).catch((er) => toast(errMsg(er)));
    return;
  }
  if (t.closest('.lt-foot') && !GUARD.settled()) return;     // it just slid under his finger
  if (t.dataset.call) { callTap(t.dataset.call, { voice: (k) => voiceTap(k), cam: CAMS }); return; }
  if (t.dataset.v && !t.dataset.o) { voiceTap(t.dataset.v, t); return; }
  if (t.dataset.go) { if (t.dataset.go === 'lobby') { PICK = false; if (VIEWNOW === 'room' && mySeat()) askLeave(true); else go('lobby'); } else door(t.dataset.go, t); return; }
  if (t.dataset.felt) {
    const k = t.dataset.felt; OPENROW = null;
    if (VIEWNOW === 'setup') { SETUP.felt = k; draw(); return; }
    call('bj_look', { felt_key: k }).then(load).catch((er) => { toast(errMsg(er)); load(); }); return;
  }
  if (t.dataset.clock) {
    const s = +t.dataset.clock; OPENROW = null;
    if (VIEWNOW === 'setup') { SETUP.clock = s; draw(); return; }
    call('bj_clock', { secs: s }).then(load).catch((er) => { toast(errMsg(er)); load(); }); return;
  }
  if (t.dataset.ms) { modeTo(t.dataset.ms, t); return; }
  const tt = t.dataset.t;
  if (tt) { tourTap(t, tt); return; }
  if (t.dataset.open) { OPENROW = OPENROW === t.dataset.open ? null : t.dataset.open; draw(); return; }
  if (t.dataset.o) {
    const k = t.dataset.o, v = t.dataset.v;
    if (k !== 'mode') OPENROW = null;
    SETUP[k] = k === 'mode' ? v : +v;
    if (k === 'start' && T_BETS[SETUP.bets][1] > SETUP.start) SETUP.bets = Math.max(0, T_BETS.findLastIndex((b) => b[1] <= SETUP.start));
    draw(); return;
  }
  if (t.dataset.add) { PEND += +t.dataset.add; snd.play.chips(1); draw(); const v = root.querySelector('.bj-betv b'); if (v) { v.classList.remove('bump'); void v.offsetWidth; v.classList.add('bump'); } return; }
  if (t.dataset.chip) {
    const c = t.dataset.chip; try { localStorage.setItem('bj-chip', c); } catch (er) {}
    const mine = mySeat(); if (mine) mine.chip = c;          // shows at once
    PICK = false; OPENROW = null; draw();
    // his color is his, not the table's: card_chip takes no table id (call() adds one, so the database never found it and nothing saved)
    (LOCAL ? LOCAL.call('card_chip', { c }) : sb.rpc('card_chip', { c }).then(({ error }) => { if (error) throw error; })).then(load).catch((er) => { toast(errMsg(er)); load(); }); return;
  }
  if (t.dataset.act) { t.disabled = true; call('bj_act', { act: t.dataset.act }).then(load).catch((er) => { toast(errMsg(er)); load(); }); return; }
  const x = t.dataset.x; if (!x) return;
  if (x === 'clear') { PEND = 0; draw(); return; }
  if (x === 'same') { PEND = mySeat()?.last_bet || 0; snd.play.chips(3); draw(); return; }
  if (x === 'bet') { const amt = PEND; call('bj_bet', { amt }).then(() => { PEND = 0; snd.play.chips(3); return load(); }).catch((er) => toast(errMsg(er))); return; }
  if (x === 'unbet') { call('bj_bet', { amt: 0 }).then(load).catch((er) => toast(errMsg(er))); return; }
  if (x === 'reload') { call('bj_reload').then(load).catch((er) => toast(errMsg(er))); return; }
  if (x === 'leave') { askLeave(); return; }
  if (x === 'toCouch') { askCouch(); return; }
  if (x === 'sitBack') { sitBack(); return; }
  if (x === 'couchOn') { couchOn(); return; }
  if (x === 'couchOff') { couchOff(); return; }
  if (x === 'pick') { PICK = !PICK; STK = false; draw(); return; }
  if (x === 'stakes') { STK = !STK; PICK = false; OPENROW = null; draw(); return; }
  if (x === 'go') { setupGo(t); return; }
});
function tourTap(t, k) {
  const fail = (er) => { toast(errMsg(er)); load(); };
  if (k === 'setup') { PICK = false; go('setup', 'match'); return; }
  if (k === 'join' || k === 'out') { t.disabled = true; call('bj_tourney_join', { on_off: k === 'join' }).then(load).catch(fail); return; }
  if (k === 'start') { t.disabled = true; call('bj_tourney_start').then(load).catch(fail); return; }
  if (k === 'cancel') {
    if (t.dataset.arm !== '1') { t.dataset.arm = '1'; t.textContent = 'Tap again to call it off'; setTimeout(() => { delete $('#bjTour').dataset.h; drawTour(); }, 4000); return; }
    call('bj_tourney_cancel').then(load).catch(fail); return;
  }
  if (k === 'shut') { try { localStorage.setItem('bj-tx', String(TV?.id)); } catch (e) {} drawTour(); }
}
// ---------------------------------------------------------------- voice: one Card Table call for both tables (card-voice.js)
let VC = null, V = { on: false, muted: false, people: {} }, VBUSY = false;
const MIC = '<svg class="bj-vi" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MIC_OFF = '<svg class="bj-vi" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 4l16 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const HANG = '<svg class="bj-vi" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 14.2c4.7-4.3 12.3-4.3 17 0l-1.9 2.6-3.4-1.4-.3-2.3a10 10 0 0 0-5.8 0l-.3 2.3-3.4 1.4z" fill="currentColor"/></svg>';
// seated: voice is in the bar, the same buttons in the same place as poker; the strip is for people not sitting
const voiceOk = () => !!VC && !!S && VIEWNOW === 'room' && (!!mySeat() || onCouch());
// the call's buttons, voice + video together (call-bar.js, the same on both tables)
function vCtl() { return voiceOk() ? callHtml({ v: V, busy: VBUSY, cam: camState() }) : ''; }
function drawVoice() {
  const el = $('#bjVoice'); if (!el) return;
  if (!VC || (VIEWNOW !== 'room' && !V.on)) { el.hidden = true; return; }
  const n = Object.keys(V.people).filter((k) => k !== ME).length;
  // everyone on the call + who's muted (voice-people.js, the same list as poker's)
  const list = peopleHtml(V, { me: ME, room: [...(S?.seats || []).map((x) => x.key), ...couchList()], name: nm, face, extra: facesBtn(camState()) });
  const html = (voiceOk() ? '' : V.on
    ? `<div class="bj-vbox on"><span class="bj-vt"><b class="bj-d">${MIC}Card Table voice</b><span>${n ? 'Poker and blackjack share this call.' : 'Just you so far. Poker and blackjack share it.'}</span></span>
        <span class="bj-vbs"><button class="bj-b ${V.muted ? 'mint' : ''} bj-d" data-v="mute" aria-pressed="${V.muted}">${V.muted ? MIC_OFF + 'Unmute me' : MIC + 'Mute me'}</button><button class="bj-b bj-vx" data-v="leave" aria-label="Leave voice" title="Leave voice">${HANG}</button></span></div>`
    : `<div class="bj-vbox"><span class="bj-vt"><b class="bj-d">${MIC}Card Table voice</b><span>${V.lost ? 'Voice dropped while you were away. Tap to get back on.' : n ? `${n} on now. One call for poker and blackjack.` : 'Nobody on yet. One call for poker and blackjack.'}</span></span>
        <span class="bj-vbs"><button class="bj-b bj-d" data-v="join" ${VBUSY ? 'disabled' : ''}>${VBUSY ? 'Joining…' : V.lost ? 'Rejoin voice' : 'Join voice'}</button></span></div>`) + list;
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  talkPeople(el, V);
  el.hidden = false;
}
function onVoice(v) {
  V = v || V; drawVoice(); couchTalk(); if (S && VIEWNOW === 'room') drawBar();
  stage.querySelectorAll('.bj-seat').forEach((el) => { const k = el.dataset.k; el.classList.toggle('vt', !!k && !!V.people[k]?.talk && !V.people[k]?.muted); });
}
function voiceTap(k, t) {
  if (!VC) return;
  if (k === 'join') { VBUSY = true; onVoice(V); return VC.join().catch((e) => toast(e.message)).finally(() => { VBUSY = false; onVoice(VC.state()); }); }
  if (k === 'mute') { VC.mute(!V.muted); return; }
  if (k === 'leave') VC.leave();
}
// stay alive while you sit or talk: the poker page (or any other) opens over this one and the call keeps going
window.S4Keep = {
  on: () => !LOCAL && (!!V.on || onCouch() || !!mySeat()),
  label: () => (onCouch() ? 'On the slouch couch' : V.on ? 'Voice on · Blackjack' : 'At the blackjack table'),
  back: 'Back to the table',
  leave: () => (!LOCAL && mySeat() ? leaveNow : null),       // the pill can also give up the seat from another page
};
function paintSound() { const b = $('#bjSound'); b.setAttribute('aria-pressed', String(snd.on)); b.setAttribute('aria-label', snd.on ? 'Sound on' : 'Sound off'); b.classList.toggle('off', !snd.on); }
// "still here" for the idle sweep (migration 065: off the page 2 min = Away, 10 min = stood up)
const here = () => { if (LOCAL || !ME || document.hidden || !S?.seats?.some((x) => x.key === ME)) return; sb.rpc('card_here', { game: 'bj', tid: TID }).then(() => {}, () => {}); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { here(); load(); } });

// ---------------------------------------------------------------- lobby > set-up > the room (like the poker room)
// Owner (Dec 2026): "I want the user experience to be very similar to the poker experience ... reach in the same places for
// the same types of buttons." /blackjack/ = a lobby with two doors: Play for fun (the everyday table) and Play a match
// (Tournament or Elimination). An empty table or a new match goes through a set-up screen first (table color, your chips,
// the match rules); then you're in the room. In the room, the stakes line under the title has Table settings + your chip
// button, the same spots as poker. Addresses: /blackjack/ lobby, ?play the room, ?setup=fun|match the set-up screen.
let WANT = 'lobby', SETKIND = 'fun', STK = false;
function fromUrl() {
  if (DEMO) { WANT = DEMO === 'lobby' ? 'lobby' : ['setup', 'match'].includes(DEMO) ? 'setup' : 'room'; SETKIND = DEMO === 'match' ? 'match' : 'fun'; return; }
  const q = new URLSearchParams(location.search);
  WANT = q.has('play') ? 'room' : q.has('setup') ? 'setup' : 'lobby';
  SETKIND = q.get('setup') === 'match' ? 'match' : 'fun';
}
fromUrl();
const seatFree = () => { const taken = new Set((S?.seats || []).map((x) => x.seat)); return [2, 1, 3, 0, 4, 5, 6].find((i) => i < (S?.table.seats || 5) && !taken.has(i)); };
function view() {
  if (WANT !== 'setup' || !S) return WANT;
  const x = S.tourney?.state;
  if (SETKIND === 'match' && (x === 'open' || x === 'running')) return 'room';           // someone opened one meanwhile: go see it
  if (SETKIND === 'fun' && (mySeat() || onCouch() || S.seats.length || x === 'running')) return 'room';
  return 'setup';
}
let VIEWNOW = '';
function applyView() {
  const v = view(), was = VIEWNOW;
  if (v === 'setup' && !SETUP) SETUP = { ...setupDefaults(), felt: S?.table?.felt || FELTS[0]?.key, clock: S?.table?.turn_s || NOCLOCK };
  if (v !== was) {
    VIEWNOW = v; root.dataset.view = v; STK = false;
    if (was && v !== 'room') scrollTo({ top: 0 });
    if (v === 'room' && was) { stage.classList.remove('enter'); void stage.offsetWidth; stage.classList.add('enter'); requestAnimationFrame(seatView); }
  }
  const sc = $('#bjScreen');
  const html = v === 'lobby' ? lobbyHtml() : v === 'setup' ? setupScreen() : '';
  if (sc.dataset.h !== html) { sc.innerHTML = html; sc.dataset.h = html; }
  drawMode(); drawStakes(); drawVoice();
  return v;
}
function pinnedTop() {
  let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0);
  const pr = document.querySelector('.s4-pills-stick');
  if (pr && pr.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(pr).top) || 0) + pr.offsetHeight);
  return b;
}
function seatView() { scrollTo({ top: Math.max(0, stage.getBoundingClientRect().top + scrollY - pinnedTop() - 12) }); }
function go(v, kind) {
  if (v === 'setup') { SETKIND = kind || 'fun'; SETUP = { ...setupDefaults(), felt: S?.table?.felt || FELTS[0]?.key, clock: S?.table?.turn_s || NOCLOCK }; OPENROW = null; }
  WANT = v;
  if (!DEMO) history.pushState(null, '', `${BASE}/blackjack/${v === 'room' ? '?play' : v === 'setup' ? `?setup=${SETKIND}` : ''}`);
  if (S) draw(); else applyView();
}
addEventListener('popstate', () => { if (DEMO) return; fromUrl(); if (S) draw(); else applyView(); });
const BACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// the button row, poker's: Lobby + For fun | Match on the left (from the lobby: back to the Card Table)
function drawMode() {
  const el = $('#bjMode'); if (!el) return;
  const m = isMatch();
  root.dataset.mode = m ? 'match' : 'fun';      // blue = for fun, mint = a match, like poker's practice / match (poker-top.css)
  const html = VIEWNOW === 'lobby' || !VIEWNOW ? `<a class="pk-lob pk-d" href="${BASE}/poker/">${BACK_SVG}Card Table</a>`
    : `<button class="pk-lob pk-d" data-go="lobby">${BACK_SVG}Lobby</button>
      <div class="pk-seg pk-d pk-mode" role="tablist" aria-label="For fun or match"><span class="thumb"></span><button data-ms="fun" role="tab" aria-selected="${!m}" class="${m ? '' : 'on'}">For fun</button><button data-ms="match" role="tab" aria-selected="${m}" class="${m ? 'on' : ''}">Match</button></div>`;
  if (el.dataset.h !== html) { const slid = el.querySelector('.thumb')?.style.width, from = el.querySelector('.thumb')?.getAttribute('style'); el.innerHTML = html; el.dataset.h = html; if (slid) { el.querySelector('.thumb')?.setAttribute('style', from); void el.offsetWidth; thumb(); } else requestAnimationFrame(() => thumb(true)); }
}
const isMatch = () => { const x = S?.tourney?.state; return VIEWNOW === 'setup' ? SETKIND === 'match' : x === 'open' || x === 'running'; };
function thumb(now) {
  const seg = $('#bjMode .pk-seg'), on = seg?.querySelector('button.on'), th = seg?.querySelector('.thumb'); if (!on) return;
  if (now) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (now) { void th.offsetWidth; th.style.transition = ''; }
}
function modeTo(k, btn) {
  if ((k === 'match') === isMatch()) return;
  if (k === 'fun' && VIEWNOW === 'room') { toast('A match has the table. It opens again when it ends.'); return; }
  door(k, btn);
}
const FACES = (keys) => `<span class="bj-lfaces">${keys.slice(0, 6).map((k) => `<span class="bj-lf">${face(k)}</span>`).join('')}${keys.length > 6 ? `<span class="bj-lf more">+${keys.length - 6}</span>` : ''}</span>`;
// two cards fanned (an ace and a jack) on a gray circle = the poker lobby's blackjack door; a gold cup = a match
const ICON_FUN = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#e4e4e4"/><g transform="translate(0 2)"><g transform="rotate(-14 50 56)"><rect x="19" y="24" width="34" height="48" rx="5" fill="#fff" stroke="#333" stroke-width="3"/><text x="36" y="46" text-anchor="middle" font-size="21" fill="#333">A</text><g transform="translate(36 56.4)"><path d="M0-7C-2-3.6-7-1.6-7 2.2c0 2.6 2.6 3.8 4.9 2.4-.4 1.8-1.1 3-2.2 3.9h8.6c-1.1-.9-1.8-2.1-2.2-3.9 2.3 1.4 4.9.2 4.9-2.4C7-1.6 2-3.6 0-7z" fill="#333"/></g></g><g transform="rotate(14 50 56)"><rect x="47" y="24" width="34" height="48" rx="5" fill="#fff" stroke="#333" stroke-width="3"/><text x="64.25" y="47.15" text-anchor="middle" font-size="21" fill="#ed402e">J</text><g transform="translate(64 56.95)"><path d="M0 6.6C-3.2 4-7 1.2-7-2.2c0-2.3 1.7-3.9 3.7-3.9 1.5 0 2.6.8 3.3 2 .7-1.2 1.8-2 3.3-2 2 0 3.7 1.6 3.7 3.9 0 3.4-3.8 6.2-7 8.8z" fill="#ed402e"/></g></g></g></svg>';
const ICON_MATCH = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#333"/><path d="M33 24h34v14c0 11-7.6 19-17 19s-17-8-17-19z" fill="#f6c835"/><path d="M33 29H23v5c0 7 5 12 12 12M67 29h10v5c0 7-5 12-12 12" fill="none" stroke="#f6c835" stroke-width="5" stroke-linecap="round"/><rect x="45" y="56" width="10" height="11" fill="#f6c835"/><rect x="34" y="67" width="32" height="9" rx="3" fill="#8aebc1"/></svg>';
const MODE_NAME = (x) => (x.mode === 'elim' ? 'Elimination' : 'Tournament');
function lobbyHtml() {
  const n = S?.seats.length || 0, me = mySeat(), x = S?.tourney, st = x?.state;
  const keys = (S?.seats || []).map((z) => z.key), mine = x?.players.some((p) => p.key === ME);
  let fun, match;
  if (!ME && !LOCAL) fun = { line: 'Members only. Log in to sit with the league.', btn: 'Log in' };
  else if (!S) fun = { line: 'Checking the table…', btn: 'Play for fun' };
  else if (st === 'running') fun = { line: `A match is on, so the table opens again when it ends.`, faces: keys, btn: me ? 'Back to my seat' : 'Watch' };
  else if (n) fun = { line: `<b>${n} at the table</b> · bets ${fmt(S.table.min_bet)} to ${fmt(S.table.max_bet)} · play chips`, faces: keys, btn: me ? 'Back to my seat' : 'Pull up a chair' };
  else fun = { line: "Nobody's at the table yet. You against the dealer with play chips; anyone who sits down joins in.", btn: 'Set up the table' };
  if (st === 'open') match = { line: `<b>${MODE_NAME(x)} sign-up is open</b> · ${x.players.length} in · ${feeLine(x)}`, faces: x.players.map((p) => p.key), btn: mine ? 'Back to the sign-up' : x.fun || !x.fee ? 'Join the match' : `Join · ${usd(x.fee)}` };
  else if (st === 'running') { const up = x.players.filter((p) => p.out_at == null); match = { line: `<b>${MODE_NAME(x)} is on</b> · hand ${x.played + 1} · ${up.length} left`, faces: up.map((p) => p.key), btn: mine && me ? 'Back to my seat' : 'Watch the match' }; }
  else match = { line: 'Tournament or Elimination. Everyone starts with the same chips and plays every hand; the winner takes the pot.', btn: 'Set up a match' };
  const door = (k, cls, icon, title, d) => `<button class="bj-door ${cls}" data-go="${k}"><span class="bj-dic">${icon}</span><span class="bj-dt bj-d">${title}</span>
      <span class="bj-dtx">${d.line}</span>${d.faces?.length ? FACES(d.faces) : ''}<span class="bj-b ${cls ? 'mint' : ''} bj-d">${d.btn}</span></button>`;
  return `<div class="bj-lobby">${door('fun', 'live', ICON_FUN, 'Play for fun', fun)}${door('match', '', ICON_MATCH, 'Play a match', match)}</div>${couchDoor()}`;
}
// a little blackjack table at the top of the set-up screen, in the color picked
function preview(fk) {
  const f = feltOf(fk);
  return `<div class="bj-prev" aria-hidden="true" style="--felt:${f.felt};--felt2:${f.felt2 || f.felt}"><div class="bj-pfelt"><span class="bj-pcs">${card(null)}${card('As')}</span></div></div>`;
}
function setupScreen() {
  const o = SETUP, match = SETKIND === 'match';
  const short = match && !LOCAL && o.fee && S?.bank != null && S.bank < o.fee;
  const rows = [...(match ? matchRows(o) : []), canLook() ? clockRow(o.clock) + feltRow(o.felt) : '', chipRow()].join('');
  return `<div class="bj-setup">${preview(canLook() ? o.felt : S?.table?.felt)}
    <i class="pk-md pk-d">${match ? 'Match' : 'For fun'}</i>
    <h2 class="bj-d">${match ? 'Set up a match' : 'Set up the table'}</h2>
    <p class="bj-sup">${match ? 'Everyone who joins starts even. Open the sign-up, then start it once someone joins.' : "You against the dealer, with play chips. Anyone who sits down after you joins in."}</p>
    ${match ? modeList(o) : ''}<div class="bj-os">${rows}</div>
    <div class="bj-acts one">${short ? `<a class="bj-b mint bj-d" href="${BASE}/poker/#bank">Add money first</a>` : `<button class="bj-b mint bj-d" data-x="go">${match ? `Open sign-up${!LOCAL && o.fee ? ` · ${usd(o.fee)}` : ''}` : 'Take a seat'}</button>`}</div>
    ${match && !LOCAL && o.fee ? `<p class="bj-fine c">From your poker bank (you have ${usd(S?.bank || 0)}).</p>` : ''}
  </div>`;
}
async function setupGo(btn) {
  const o = SETUP, match = SETKIND === 'match';
  btn.disabled = true;
  try {
    if (canLook() && o.felt && o.felt !== S.table.felt) await call('bj_look', { felt_key: o.felt });
    if (canLook() && o.clock && o.clock !== S.table.turn_s) await call('bj_clock', { secs: o.clock });
    if (!mySeat()) { const i = seatFree(); if (i == null) throw new Error('The table is full.'); await call('bj_sit', { s: i }); }
    if (match) {
      const [lo, hi] = T_BETS[o.bets];
      try { localStorage.setItem('bj-tset', JSON.stringify({ mode: o.mode, hands: o.hands, every: o.every, start: o.start, bets: o.bets, fee: o.fee })); } catch (e) {}
      await call('bj_tourney_open', { mode: o.mode, start_chips: o.start, n: o.mode === 'elim' ? o.every : o.hands, min_bet: lo, max_bet: hi, fee: LOCAL ? 0 : o.fee, fun: LOCAL || !o.fee });
    }
    PEND = 0; go('room'); SETUP = null; load();
  } catch (er) { btn.disabled = false; toast(errMsg(er)); if (mySeat()) go('room'); load(); }
}
// the doors: Play for fun = the table (set-up first when it's empty); Play a match = the match set-up, or join the open sign-up
async function door(k, btn) {
  if (!ME && !LOCAL) { location.href = `${BASE}/login/`; return; }
  const x = S?.tourney, st = x?.state, me = mySeat();
  if (k === 'fun') { go(!S || S.seats.length || me || st === 'running' ? 'room' : 'setup', 'fun'); return; }
  if (st === 'running' || (st === 'open' && x.players.some((p) => p.key === ME))) { go('room'); return; }
  if (st !== 'open') { go('setup', 'match'); return; }
  btn.disabled = true;
  try {
    if (!me) { const i = seatFree(); if (i == null) throw new Error('The table is full.'); await call('bj_sit', { s: i }); }
    await call('bj_tourney_join', { on_off: true });
    go('room'); load();
  } catch (er) { btn.disabled = false; toast(errMsg(er)); if (mySeat()) go('room'); load(); }
}
// one line about the game under the title, two round buttons at the end of the button row (settings, your chips), and what they open
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="7" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="8" cy="17" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const put = (el, html) => { if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } };
function drawStakes() {
  const room = S && VIEWNOW === 'room', who = ME || LOCAL;
  if (!room) { ['#bjStakes', '#bjTls', '#bjSetP'].forEach((q) => put($(q), '')); return; }
  const t = S.table, x = S.tourney, st = x?.state, f = feltOf(t.felt), match = st === 'open' || st === 'running';
  const bits = match
    ? [st === 'open' ? 'sign-up' : `hand ${x.played + 1}${x.mode === 'tourney' ? ` of ${x.hands}` : ''}`, `bets ${fmt(x.min_bet)} to ${fmt(x.max_bet)}`, x.fun || !x.fee ? 'for fun' : `pot ${usd(x.pot)}`]
    : [`bets ${fmt(t.min_bet)} to ${fmt(t.max_bet)}`, t.turn_s < 999 ? `${t.turn_s}s clock` : '', LOCAL?.isLocal && !DEMO ? 'this device only' : ''];
  put($('#bjStakes'), `<span class="pk-st"><i class="pk-md pk-d">${match ? 'Match' : 'For fun'}</i><b>${match ? MODE_NAME(x) : 'Play chips'}</b>${bits.filter(Boolean).map((b) => `<span>${b}</span>`).join('')}</span>`);
  put($('#bjSign'), `<b>${match ? 'Match' : 'For fun'}</b><span>${match ? (st === 'open' ? 'Sign-up' : `Hand ${x.played + 1}`) : 'Play chips'}</span>`);
  put($('#bjTls'), who ? `<button class="pk-tl" data-x="stakes" aria-expanded="${STK}" aria-label="Table settings" title="Table settings">${GEAR}</button>
    ${CHIPS.length ? `<button class="pk-tl chip" data-x="pick" aria-expanded="${PICK}" aria-label="Your chip color" title="Your chip color">${chipFace(chipFor(ME))}</button>` : ''}` : '');
  put($('#bjSetP'), PICK ? pickHtml() : STK ? `<div class="pk-set bj-setb"><b class="pk-seth pk-d">Table settings</b><div class="bj-os">${canLook() ? clockRow(t.turn_s) + feltRow(t.felt) : `<div class="bj-or"><div class="bj-oh st"><span class="bj-ol bj-d">Turn clock</span><span class="bj-ov">${clockName(t.turn_s)}</span></div></div><div class="bj-or"><div class="bj-oh st"><span class="bj-ol bj-d">Table color</span><span class="bj-ov"><i class="bj-ovs" style="background:${f.felt}"></i>${esc(f.name)}</span></div></div>`}${chipRow()}</div>
      <p class="bj-fine">${canLook() ? 'The clock and the color are for everyone at the table.' : 'Only the commish can change the clock or the color while others are sitting.'}</p></div>` : '');
}

// ---------------------------------------------------------------- start
async function startLocal(me, note) {
  const { createLocal } = await import('./blackjack-local.js');
  const guests = [{ key: 'coyne', chip: 'orange' }, { key: 'hayden', chip: 'green' }];
  LOCAL = createLocal({ me, guests, start: START, demo: DEMO, onChange: () => load() });
  LOCAL.isLocal = true;
  if (note) $('#bjSub').textContent = note;
  load();
}
// table talk (table-talk.js): what members say pops up by their faces. ?demo=talk = a few made-up lines.
function startTalk(demo) {
  const row = document.getElementById('ttRow'); if (!row || !ME) return;
  const t = tableTalk({ stage, row, me: ME, name: nm, face, say: DEMO ? async () => null : null });
  if (demo) demo.forEach(([k, x], i) => setTimeout(() => t.pop(k, x), 700 + i * 500));
}
async function boot() {
  paintSound();
  if (DEMO) {
    ME = 'schilling'; NAMES = { coyne: 'Coyne', hayden: 'Hayden' };
    if (DEMO === 'voice') {        // the voice strip, with a made-up call
      V = { on: true, muted: false, people: { schilling: { talk: false }, hayden: { talk: true }, coyne: { talk: false, muted: true } } };
      VC = { join: async () => { V.on = true; }, leave: () => { V = { ...V, on: false }; onVoice(V); }, mute: (m) => { V = { ...V, muted: m }; onVoice(V); }, state: () => V };
    }
    if (['couch', 'oncouch', 'couchfull'].includes(DEMO) || DEMO === 'lobby') {       // the slouch couch: people on it / you on it / a full one
      DCOUCH = DEMO === 'couchfull' ? ['graham', 'anthony', 'cam', 'chipper'] : DEMO === 'oncouch' ? ['graham', 'schilling', 'anthony'] : ['graham', 'anthony'];
      if (DEMO !== 'lobby') V = { on: DEMO !== 'couch', muted: false, people: { hayden: { talk: false }, graham: { talk: false }, anthony: { talk: true }, ...(DEMO === 'oncouch' ? { schilling: { talk: false } } : {}) } };
      if (DEMO !== 'lobby') VC = { join: async () => { V.on = true; }, leave: () => { V = { ...V, on: false }; onVoice(V); }, mute: (m) => { V = { ...V, muted: m }; onVoice(V); }, state: () => V };
    }
    await startLocal(ME, 'A made-up table to show how it looks.'); onVoice(V);
    if (DEMO === 'oncouch') { await LOCAL.call('bj_leave'); load(); }
    startTalk(DEMO === 'talk' && [['hayden', 'Hit it. Trust me.'], ['coyne', 'Dealer has 20, I can feel it'], ['schilling', 'Splitting these all day'], ['anthony', 'Save me a seat']]); return;
  }
  let m = null;
  try { m = await currentMember(); } catch (e) {}
  ME = m?.key || null;
  if (!ME) { ME = 'you'; return startLocal('you', 'Not logged in: you against the dealer on this device, with play chips. Log in to sit with the league.'); }
  try {
    const { data: mem } = await sb.from('members').select('key, display_name');
    NAMES = Object.fromEntries((mem || []).map((r) => [r.key, cap(r.display_name || r.key)]));
    const { data, error } = await sb.rpc('bj_load', { tid: TID });
    if (error || !data) throw error || new Error('no table');
    S = data; OFF = new Date(data.now).getTime() - Date.now();
    draw(); lb(); schedule(); syncTour();
    startTalk(); couchBoot();
    try { const { cardVoice } = await import('./card-voice.js'); VC = cardVoice({ sb, me: ME, onChange: onVoice }); onVoice(VC.state()); } catch (e) { console.warn('voice', e); }
    if (root.dataset.video === 'on') import('./table-cams.js').then(({ startCams }) => { CAMS = startCams({ sb, me: ME, root, stage, room: 'blackjack', redraw: () => draw(), changed: () => { if (S && VIEWNOW === 'room') { drawBar(); drawVoice(); } } }); draw(); }).catch((e) => console.warn('video', e));
    sb.channel('bj-' + TID).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bj_tables', filter: `id=eq.${TID}` }, () => load()).subscribe();
    setInterval(() => { if (!document.hidden) { here(); load(); } }, 15000);      // in case Realtime drops
    here();
  } catch (e) {
    console.warn('blackjack boot', e);
    startLocal(ME, "The league table isn't open yet, so this one runs on your device: you against the dealer, play chips, nothing saved.");
  }
}
boot();
addEventListener('s4-auth', () => location.reload());
