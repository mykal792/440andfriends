// The Stoop (/stoop/): the hangout in front of the college house. Everything here is live only, nothing saved in the database:
//   who sits where + what's on the TV = Supabase Realtime presence (channel `stoop`), each guy carries { seat, at, tv }.
//   voice = a call of its own (stoopVoice in card-voice.js), video = table-cams.js, the call's buttons = call-bar.js: the card tables' own parts.
//   the game = game-tracker.js (each browser asks for the score itself).
//   the radio = yard-radio.js: one radio for the yard (owner, Dec 2026: "everyone hears the same music"): one guy turns it on = it comes on for everybody sitting.
//   presence `fm` { k, at, by } = the station (the newest pick wins, like the TV), `hear` = it's playing on that guy's phone. Turning it off is only for yourself (QUIET, till you turn it on again).
// The TV: the newest pick among the guys sitting wins, and everyone sitting carries it on, so it stays when the one who picked it leaves.
// A reload or a locked phone puts you back in your seat for 20 minutes (localStorage `st-seat`). ?demo = made-up guys and a made-up game.
import { fireworks } from './fireworks.js';
import { sb, currentMember } from './supabase.js';
import { callHtml, callTap, facesBtn } from './call-bar.js';
import { peopleHtml, talkPeople } from './voice-people.js';
import { PIECES, SIZE, TV, tvArt, cansArt, WASH, washersArt, CUP, cupArt, BOOM, boomArt, METER, meterArt } from './stoop-art.js';
import { listGames, oneGame, when, finds } from './game-tracker.js';
import { patchHtml } from './patch.js';
import { takeTurns } from './take-turns.js';
import { yardRadio } from './yard-radio.js';
import { pokerWait } from './stoop-wait.js';
import { tableTalk } from './table-talk.js';
import { yardWashers } from './stoop-washers.js';
import './stoop-night.js';

const root = document.getElementById('yd'), $ = (id) => document.getElementById(id);
const BASE = root.dataset.base, NAME = root.dataset.name.replace(/^The /, 'the '), LG = JSON.parse(root.dataset.leagues), LIVE = +root.dataset.live * 1000;
const WASHERS = root.dataset.washers, PONG = root.dataset.pong;
const CHAMP = root.dataset.champ || null, THRONE = 3;     // the reigning champion: the pink recliner is his alone, the trophy next to it (null = anybody's chair, no trophy)
const set = $('ydSet'), bar = $('ydBar'), gameEl = $('ydGame'), voiceEl = $('ydVoice');
const DEMO = ((q) => (q.has('demo') ? q.get('demo') || 'on' : null))(new URLSearchParams(location.search));
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (t) => { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); };
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
let ME = null, NAMES = {}, READY = false;
const nm = (k) => NAMES[k] || cap(k);
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="">`;
let tt = 0; const toast = (m) => { const t = $('ydToast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); };

// ---------------------------------------------------------------- the seats
// Where things stand, in the house picture's own pixels (2046 x 918): x = left, y = the ground under it. K = a drawing unit in those pixels.
const K = 1.75;
const FURN = [
  // more lawn chairs, once the rest are taken: out from the middle, first one side then the other. The page slides over to them.
  { kind: 'chair', id: 'x0', seats: [6], extra: true, at: [1671, 716] }, { kind: 'chair', id: 'x1', seats: [7], extra: true, at: [406, 716] },
  { kind: 'chair', id: 'x2', seats: [8], extra: true, at: [1812, 706] }, { kind: 'chair', id: 'x3', seats: [9], extra: true, at: [268, 736] },
  { kind: 'chair', id: 'x5', seats: [11], extra: true, at: [130, 712] },
  { kind: 'chair', id: 'c0', seats: [4], at: [542, 732] },
  { kind: 'couch', id: 'couch', seats: [0, 1, 2], at: [670, 716] },
  { kind: 'pink', id: 'pink', seats: [3], at: [1354, 716] },
  { kind: 'chair', id: 'c1', seats: [5], at: [1566, 732] },
  { kind: 'chair', id: 'x4', seats: [10], extra: true, at: [1796, 840] },      // out front on the grass by the sidewalk, not in the side street (owner, Dec 2026); last = drawn in front
];
const METERS = [[732, 868, 1], [1682, 868, 0]];      // on the sidewalk, in front of the chairs
const TVAT = [982, 872, .86], CANS = [776, 762], BOOMAT = [1462, 786, .76], CUPAT = [1267, 716, .84], WASHAT = [[850, 836, .88], [1344, 836, .88]];   // the same distance either side of the door (x 1156.5)
const SEATS = 12, FIRST = 6, FILL = [0, 2, 3, 1, 5, 4, 6, 7, 8, 9, 10, 11];
let who = [], sitting = false, seat = -1, at = 0, up = false, ch = null, beat = 0, seen = new Set();   // who = [[key, seat], ...]
const inSeat = (s) => who.find(([, x]) => x === s)?.[0];
const allowed = (s, k) => s !== THRONE || !CHAMP || k === CHAMP;
const fill = (k) => (k && k === CHAMP ? [THRONE, ...FILL.filter((s) => s !== THRONE)] : FILL.filter((s) => allowed(s, k)));      // the champ goes to his chair first
const free = () => fill(ME).find((s) => !inSeat(s));

// first come first served: two guys after one cushion = the later one gets the next free seat (everyone works it out the same way)
function place(all) {
  const taken = new Map();
  for (const [k, m] of all.sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1))) {
    let s = m.seat; if (!(s >= 0 && s < SEATS) || taken.has(s) || !allowed(s, k)) s = fill(k).find((x) => !taken.has(x));
    if (s != null) taken.set(s, k);
  }
  return [...taken].map(([s, k]) => [k, s]);
}
// In a game (owner, Jan 2027: "I just don't know what happened to the player"): he keeps his seat, with the game's icon over his head. His game's page says so (S4Yard below), presence `game`.
let MYGAME = null, PLAY = {};
const gameOf = (k) => (k === ME ? MYGAME : PLAY[k]);
// what a game opened over this page asks / tells it (washers-call.js): who's out here, and that I'm in a game or not
window.S4Yard = { radio: (el, state) => (RAD ? { off: RAD.mount(el, state), flip: RAD.flip } : null), who: () => who.map(([k]) => k), playing(g) { if (g === MYGAME) return; MYGAME = g; track(); draw(); } };
// Going to a game and back feels like walking across the yard, not changing pages (owner, Jan 2027): the picture moves in on the washers box (or the spot by the front walk
// where the beer pong table stands) while the game loads, the game fades in over it, and coming back it pulls out again. song-player.js asks with S4Keep.walk(path).
const scene = $('ydScene');
function walk(path) {
  const g = /\/(washers|pong)\/?$/.exec(path)?.[1]; if (!g) return false;
  const s = scene.getBoundingClientRect(), b = g === 'washers' && [...set.querySelectorAll('.yd-wash')].map((x) => x.getBoundingClientRect()).find((r) => r.left < s.right && r.right > s.left), at = (v) => `${Math.max(0, Math.min(100, v * 100)).toFixed(1)}%`;
  scene.style.setProperty('--wk', b ? `${at((b.left + b.width / 2 - s.left) / s.width)} ${at((b.top + b.height / 2 - s.top) / s.height)}` : '50% 62%'); scene.classList.add('walk'); return true;
}
let OVER = false;
new MutationObserver(() => { const o = !!document.documentElement.dataset.over; if (o === OVER) return; OVER = o; if (o) return; if (MYGAME) window.S4Yard.playing(null); void scene.offsetWidth; scene.classList.remove('walk'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-over'] });
const track = () => { if (sitting && up) ch.track({ seat, at, game: MYGAME, tv: SHOW, fm: FM, hear: RAD?.on() ? 1 : 0 }).catch(() => {}); };
function sync() {
  const newest = (m) => m.reduce((a, b) => ((+b.at || 0) >= (+a.at || 0) ? b : a));
  const all = Object.entries(ch.presenceState()).filter(([k, m]) => m.length && k !== ME).map(([k, m]) => [k, newest(m)]);
  PLAY = Object.fromEntries(all.map(([k, m]) => [k, m.game]));
  let best = null; for (const [, m] of all) if (m.tv?.at && (!best || m.tv.at > best.at)) best = m.tv;
  others = all.length; hears = all.filter(([, m]) => m.hear).length;
  let fm = null; for (const [, m] of all) if (m.fm?.at && (!fm || m.fm.at > fm.at)) fm = m.fm;
  if (sitting) all.push([ME, { seat, at }]);
  who = place(all);
  const mine = who.find(([k]) => k === ME)?.[1];
  if (sitting && mine != null && mine !== seat) { seat = mine; keep(); track(); }
  if (best && (best.at > (SHOW?.at || 0) || !sitting) && best.at !== SHOW?.at) { SHOW = best; tune(); track(); }
  if (fm && fm.at !== FM?.at && (fm.at > (FM?.at || 0) || !sitting)) { FM = fm; RAD?.tune(fm.k); track(); }
  if (!hears && RAD?.asking()) RAD.off(); together(); draw(); RAD?.draw();
}
// ---- the radio (yard-radio.js): FM = the yard's station, hears = how many of the others are listening
// ---- the waiting room for poker (stoop-wait.js)
let WAIT = null;
function startWait(demo) {
  const el = $('ydWait'); if (!el || !ME) return;
  WAIT = pokerWait({ el, sb, me: ME, tid: +el.dataset.table, base: BASE, name: nm, going: toTable, demo });
}
// ---- washers (stoop-washers.js): challenge somebody, the score of the match going on, watch it. Only once the game is on (WASHERS in league.js).
let WA = null, PG = null;       // PG = beer pong, the same strip; only a button, no table in the yard (owner, Dec 2026)
function startPong(demo) {
  const el = $('ydPong'); if (!el || !ME || !PONG) return;
  PG = yardWashers({ game: 'pong', el, me: ME, base: BASE, name: nm, face, here: () => who.map(([k]) => k), say: toast, redraw: () => {}, demo,
    send: (p) => { try { ch?.send({ type: 'broadcast', event: 'pong', payload: p }); } catch (e) {} } });
}
function startWashers(demo) {
  const el = $('ydWash'); if (!el || !ME || !WASHERS) return;
  WA = yardWashers({ el, me: ME, base: BASE, name: nm, face, here: () => who.map(([k]) => k), say: toast, redraw: () => draw(), demo,
    send: (p) => { try { ch?.send({ type: 'broadcast', event: 'washers', payload: p }); } catch (e) {} } });
}
// ---- what's typed in the box pops up by his face, the card tables' table talk (table-talk.js), in the yard's own chat. ?demo=talk = a few made-up lines
function startTalk(demo) {
  const row = $('ttRow'); if (!row || !ME) return;
  const t = tableTalk({ stage: $('ydOut'), row, me: ME, name: nm, face, say: DEMO ? async () => null : null, still: true, heavy: '.yd-n,.yd-tv,.yd-no', light: '.sc-g',
    seat: (k) => { const el = set.querySelector(`.sc-g[data-k="${CSS.escape(k)}"]`); return el && { el, plate: set.querySelector(`.yd-n[data-n="${CSS.escape(k)}"]`) }; } });
  pan.addEventListener('scroll', () => requestAnimationFrame(t.place), { passive: true });      // the yard slides, his words go along
  if (demo) demo.forEach(([k, x], i) => setTimeout(() => t.pop(k, x), 700 + i * 500));
}
// over to the poker table: up from the seat, and if you were on voice you're on voice there too
async function toTable(url) {
  if (DEMO) return toast('This is only a demo.');
  const talk = V.on, muted = V.muted;
  try { ch?.send({ type: 'broadcast', event: 'table', payload: { who: ME } }); } catch (e) {}
  if (sitting) getUp();
  if (talk) { try { await VC?.leave(); } catch (e) {} try { localStorage.setItem('cv-want', JSON.stringify({ me: ME, tid: 'card', at: Date.now(), muted })); } catch (e) {} }
  RAD?.off();
  // The Stoop was opened over the poker page (you kept your seat there): just take it off
  let up = null; try { if (window.parent !== window && window.parent.S4Shell?.home?.(new URL(url, location.href))) up = window.parent; } catch (e) {}
  if (!up) { location.href = url; return; }
  if (talk) { try { up.S4CardVoice?.vc.join().then(() => { if (muted) up.S4CardVoice.vc.mute(true); }, () => {}); } catch (e) {} }
  up.S4Shell.close();
}
let others = 0, hears = 0, FM = null, RAD = null;
function startRadio() {
  const el = $('ydRadio'), sts = JSON.parse($('ydStations')?.textContent || 'null'); if (!el || !sts?.length) return;
  RAD = yardRadio({ el, stations: sts, still: DEMO === 'radio' ? { alt: ['Jimmy Eat World', 'The Middle'] } : null, canPick, why: () => (ME ? 'Grab a seat to change the station.' : 'Log in and grab a seat to change the station.'),
    onPick: (k) => { FM = { k, at: Date.now(), by: ME }; track(); },
    again: () => VBUSY || Date.now() - callAt < 8000, onUser: (on) => { QUIET = !on; if (on && !hears) FM = { k: RAD.key(), at: Date.now(), by: ME }; if (sitting) keep(); }, onChange: () => { track(); draw(); } });
}
// somebody out here has it on = it's on for me too, unless I turned mine off
let QUIET = false;
function together() {
  if (!RAD || !sitting || !hears || QUIET || RAD.busy()) return;
  RAD.join(); if (FM?.by && FM.by !== ME && Date.now() - FM.at < 20000 && !RAD.asking()) toast(`${nm(FM.by)} turned on the radio.`);
}
const keep = () => ls.set('st-seat', { me: ME, seat, at: Date.now(), quiet: QUIET });
function sit(s) {
  if (!ME) { location.href = `${BASE}/login/?next=${encodeURIComponent(location.pathname)}`; return; }
  if (s === THRONE && !allowed(s, ME)) return nope();
  if (s == null || (inSeat(s) && inSeat(s) !== ME)) s = free();
  if (s == null) return toast('Every chair is taken.');
  seat = s; at = Date.now(); sitting = true; RAD?.ready();
  if (DEMO) { who = [...who.filter(([k]) => k !== ME), [ME, s]]; draw(); toSeat(); return; }
  keep(); clearInterval(beat); beat = setInterval(keep, 20000);
  track(); sync(); toSeat();
}
// the pink chair, tried by somebody who isn't the champ
let NO = 0, NOW = '', noT = 0;
const NOS = [(c) => `You're not the champ. That's ${c}'s chair.`, (c) => `Still ${c}'s chair. Win the league and it's yours.`, () => 'Nope. Champions only.'];
function nope() { NOW = NOS[NO++ % NOS.length](nm(CHAMP)); draw(); const el = set.querySelector('[data-p=pink]'); el?.animate?.([0, -5, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 380 }); clearTimeout(noT); noT = setTimeout(() => { NOW = ''; draw(); }, 4200); }
function getUp() {
  callTap('bye', { voice: voiceTap, cam: CAMS });
  sitting = false; seat = -1; clearInterval(beat); ls.set('st-seat', null); RAD?.off(); QUIET = false;
  if (DEMO) { who = who.filter(([k]) => k !== ME); draw(); return; }
  ch.untrack().catch(() => {}); sync();
}

// ---------------------------------------------------------------- the drawing
const pc = (v, of) => `${((v / of) * 100).toFixed(2)}%`;
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const OFFMIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3M4 4l16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const pos = ([x, y, s = 1], w, h) => `--x:${x};--y:${y};--w:${w * K * s};--h:${h * K * s}`;
const MOVE = takeTurns({ set, base: BASE });
function pieceHtml(f, more) {
  const P = PIECES[f.kind], guys = f.seats.map(inSeat), any = guys.some(Boolean);
  // `more` = one spare chair is out (the regular seats are full)
  if (f.extra && !any && f.seats[0] !== more) return `<div class="yd-p" data-p="${f.id}" hidden></div>`;
  const a = P.art(guys.map((g, i) => (g ? i : -1)).filter((i) => i >= 0), f.seats[0]);
  const people = guys.map((k, i) => { const x = `left:${pc(P.x(i), P.W)};width:${pc(SIZE.G, P.W)}`;
    return k ? `<span class="sc-g${seen.has(k) ? '' : ' new'}" data-k="${esc(k)}" style="${x};top:${pc(15.5, SIZE.H)}"><img src="${esc(MOVE.src(k))}" alt="${esc(nm(k))}" draggable="false">${GICON[gameOf(k)] ? `<span class="yd-gm" role="img" aria-label="Playing ${GNAME[gameOf(k)]}">${GICON[gameOf(k)]}</span>` : ''}</span>` : `<span class="yd-e"></span>`; }).join('');
  const tags = guys.map((k, i) => { const x = `left:${pc(P.x(i) + SIZE.G / 2, P.W)}`, m = k && V.people[k];
    return k ? `<span class="yd-n${k === ME ? ' me' : ''}${m ? ' on' : ''}" data-n="${esc(k)}" style="${x}"><b>${esc(nm(k))}</b>${m?.muted ? OFFMIC : ''}</span>`
      : `<button class="yd-sit" data-sit="${f.seats[i]}" style="${x}" aria-label="Sit here"><i>${PLUS}</i></button>`; }).join('');
  return `<div class="yd-p" data-p="${f.id}" style="${pos(f.at, P.W, SIZE.H)}">${a.back}${people}${a.front}${tags}${f.id === 'pink' && NOW ? `<span class="yd-no" role="status">${esc(NOW)}</span>` : ''}</div>`;
}
function draw() {
  if (!READY) return;
  const base = who.filter(([, s]) => s < FIRST).length + (CHAMP && !inSeat(THRONE) ? 1 : 0), more = base >= FIRST ? [6, 7, 8, 9, 10, 11].find((s) => !inSeat(s)) : null;
  patchHtml(set, FURN.map((f) => pieceHtml(f, more)).join('') + METERS.map(([x, y, r]) => `<div class="yd-p yd-mt" style="${pos([x, y, METER.K], METER.W, METER.H)}">${meterArt(r)}</div>`).join('')
    + `<button class="yd-p yd-tv" data-x="open" style="${pos(TVAT, TV.W, TV.H)}" aria-label="The TV: ${esc(nyOn() ? 'counting down to the New Year, tap to pick a game' : G ? label(G) : 'pick a game')}">${tvArt()}<span class="yd-scr" style="left:${pc(TV.S[0], TV.W)};top:${pc(TV.S[1], TV.H)};width:${pc(TV.S[2], TV.W)};height:${pc(TV.S[3], TV.H)}">${screenHtml()}</span></button>`
    + (CHAMP ? `<div class="yd-p yd-cup" style="${pos(CUPAT, CUP.W, CUP.H)}" role="img" aria-label="The championship trophy">${cupArt()}</div>` : '')
    + (RAD ? `<button class="yd-p yd-boom${RAD.on() || hears ? ' go' : ''}" data-x="radio" style="${pos(BOOMAT, BOOM.W, BOOM.H)}" aria-label="The radio">${boomArt()}</button>` : '')
    + `<div class="yd-p yd-cans" style="${pos(CANS, 74, 26)}">${cansArt()}</div>`
    + WASHAT.map((at, i) => { const m = !i && WA?.live(); return WASHERS && ME ? `<button class="yd-p yd-wash" data-x="wash" style="${pos(at, WASH.W, WASH.H)}" aria-label="Washers">${washersArt(i)}${m ? `<span class="yd-ws">${m.score.map((n) => +n || 0).join('–')}</span>` : ''}</button>`
      : WASHERS ? `<a class="yd-p yd-wash" href="${BASE}/washers/" style="${pos(at, WASH.W, WASH.H)}" aria-label="Play washers">${washersArt(i)}</a>` : `<div class="yd-p yd-wash" style="${pos(at, WASH.W, WASH.H)}">${washersArt(i)}</div>`; }).join(''));
  sides();
  who.forEach(([k]) => seen.add(k)); for (const k of [...seen]) if (!who.some(([x]) => x === k)) seen.delete(k);
  cams('tick', true, sitting); cams('paint', set);
  talk(); drawBar(); drawVoice(); WA?.draw();
}

// ---------------------------------------------------------------- sliding along the lawn
// The scene is a window on the picture: swipe it, or the arrows at its sides (an arrow says how many guys are over there out of sight).
const pan = $('ydPan'), W = 2046, DOOR = 1113;
const at0 = (x, smooth) => pan.scrollTo({ left: (x / W) * pan.scrollWidth - pan.clientWidth / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant' });
const mid = (s) => { const f = FURN.find((x) => x.seats.includes(s)), P = PIECES[f.kind]; return f.at[0] + (P.x(f.seats.indexOf(s)) + SIZE.G / 2) * K; };
function sides() {
  const w = pan.scrollWidth, l = (pan.scrollLeft / w) * W, r = ((pan.scrollLeft + pan.clientWidth) / w) * W, xs = who.map(([, s]) => mid(s));
  for (const [id, there, n] of [['ydL', l > 12, xs.filter((x) => x < l + 20).length], ['ydR', r < W - 12, xs.filter((x) => x > r - 20).length]]) {
    const b = $(id), t = n ? String(n) : ''; b.hidden = !there; if (b.lastElementChild.textContent !== t) b.lastElementChild.textContent = t;
  }
}
pan.addEventListener('scroll', () => requestAnimationFrame(sides), { passive: true });
let lastW = 0;
new ResizeObserver(() => { if (pan.clientWidth === lastW) return; const first = !lastW, c = first ? DOOR : ((pan.scrollLeft + lastW / 2) / (pan.scrollWidth * lastW / pan.clientWidth)) * W; lastW = pan.clientWidth; at0(first ? DOOR : c); if (first && sitting) toSeat(); sides(); }).observe(pan);
const slide = (d) => at0(((pan.scrollLeft + pan.clientWidth / 2) / pan.scrollWidth) * W + d * (pan.clientWidth / pan.scrollWidth) * W * .7, true);
// my seat, only when it's out of sight
function toSeat() { const x = mid(seat), w = pan.scrollWidth, l = (pan.scrollLeft / w) * W, r = ((pan.scrollLeft + pan.clientWidth) / w) * W; if (x < l + 90 || x > r - 90) at0(x, true); }

// ---------------------------------------------------------------- the bar: sit / get up + the call (the card tables' buttons)
let VC = null, V = { on: false, muted: false, people: {} }, VBUSY = false, CAMS = null;
const cams = (f, ...a) => { try { CAMS?.[f]?.(...a); } catch (e) { console.warn('video', e); } };
const camState = () => { try { return CAMS?.state() || null; } catch (e) { return null; } };
// a washer; a cup with the ball dropping in. Weight + mint = the call's icons (call-bar.js)
const GI = (d) => `<svg class="pk-vi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const GICON = { wash: GI('<path fill-rule="evenodd" d="M12 2.8a9.2 9.2 0 1 1 0 18.4 9.2 9.2 0 0 1 0-18.4zm0 5.400a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600z" fill="currentColor"/>'),
  pong: GI('<circle cx="12" cy="3.600" r="2.800" fill="currentColor"/><path d="M4.200 8.200h15.600l-2.100 13a1.700 1.700 0 0 1-1.700 1.400H8a1.700 1.700 0 0 1-1.700-1.400z" fill="currentColor"/><path d="M5.200 12.300h13.600" stroke="#2b2b2b" stroke-width="1.500"/>') };
const GNAME = { wash: 'washers', pong: 'beer pong' };
function drawBar() {
  const list = [...who].sort((a, b) => (b[0] === ME) - (a[0] === ME)).map(([k]) => (k === ME ? 'You' : nm(k)));
  const line = !who.length ? 'Nobody out here yet.' : who.length === 1 && sitting ? 'Just you so far.' : `${list.join(', ').replace(/, ([^,]*)$/, ' and $1')} ${who.length === 1 ? 'is' : 'are'} out here.`;
  const b = (x, t, c = '') => `<button class="yd-b ${c}" data-x="${x}">${t}</button>`;
  const g = (x, n) => `<button class="yd-b yd-g" data-x="${x}" aria-label="Play ${n.toLowerCase()}">${GICON[x]}<span><i>Play </i>${n}</span></button>`, games = (WA ? g('wash', 'Washers') : '') + (PG ? g('pong', 'Beer pong') : '');
  // sitting = who's here + Invite / Get up on top, then one row of equal buttons: the games, then the call (owner, Dec 2026)
  const call = VC && (sitting || V.on) ? callHtml({ v: V, busy: VBUSY, cam: sitting ? camState() : null }) : '', k = (games + call).split('<button').length - 1;
  patchHtml(bar, sitting && ME ? `<div class="yd-hd"><p class="yd-who">${esc(line)}</p><span class="yd-l">${b('invite', 'Invite')}${b('up', 'Get up')}</span></div>${k ? `<div class="yd-tools${k > 4 ? ' full' : ''}" style="--k:${k}">${games}${call}</div>` : ''}`
    : `<p class="yd-who">${esc(line)}</p><div class="yd-row">${!ME ? b('sit', 'Log in to sit down', 'mint') : b('sit', 'Grab a seat', 'mint') + (call || (who.length ? '' : b('invite', 'Text the guys'))) + games}</div>`);
  bar.classList.toggle('in', sitting);
}
function drawVoice() {
  const n = Object.keys(V.people).length || camState()?.others;
  voiceEl.hidden = !n;
  if (n) patchHtml(voiceEl, peopleHtml(V, { me: ME, room: who.map(([k]) => k), name: nm, face, extra: facesBtn(camState()) }));
  talkPeople(voiceEl, V);
}
function talk() {
  set.querySelectorAll('[data-k],[data-n]').forEach((el) => { const p = V.people[el.dataset.k || el.dataset.n]; el.classList.toggle('vt', !!p?.talk && !p.muted); });
}
let vkey = '', callAt = 0, wasOn = false;     // callAt = when the call last started or ended (an iPhone can pause the radio right then)
function onVoice(v) {
  V = v || V; if (wasOn !== !!V.on) { wasOn = !!V.on; callAt = Date.now(); } RAD?.duck(!!V.on && Object.values(V.people).some((p) => p.talk && !p.muted));
  // talking comes ten times a second: only the rings move then
  const k = JSON.stringify([V.on, V.muted, V.deaf, V.lost, VBUSY, Object.entries(V.people).map(([n, p]) => [n, p.muted, p.deaf, p.ok])]);
  if (k !== vkey) { vkey = k; draw(); } else { talk(); talkPeople(voiceEl, V); }
}
function voiceTap(k) {
  if (!VC) return;
  if (k === 'join') { VBUSY = true; onVoice(V); return VC.join().catch((e) => toast(e.message)).finally(() => { VBUSY = false; onVoice(VC.state()); }); }
  if (k === 'mute') VC.mute(!V.muted);
  if (k === 'leave') VC.leave();
}
async function invite() {
  const url = location.origin + location.pathname, text = `${sitting ? 'I\'m sitting out on' : 'Come hang out on'} ${NAME}${G && G.state === 'in' ? `, ${G.away.name} and ${G.home.name} on the TV` : ''}. Pull up a chair:`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) return void navigator.share({ text, url }).catch(() => {});
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Copied. Paste it in the group chat.'); } catch (e) { toast(url); }
}

// ---------------------------------------------------------------- the TV
// SHOW = what's on: { l: league, id, at } ({ off, at } = switched off); G = the game as last read
let SHOW = null, G = null, BAD = false, OPEN = false, PICK = false, L = LG[0].key, LISTS = {}, Q = '', loadT = 0;
const lg = (k) => LG.find((x) => x.key === k);
const label = (g) => `${g.away.name} ${g.state === 'pre' ? 'at' : g.away.score + ','} ${g.home.name}${g.state === 'pre' ? '' : ' ' + g.home.score}, ${when(g)}`;
const short = (g) => (g.state === 'pre' ? when(g).replace(/^Today, /, '').replace(/^\w+, /, '') : g.detail.replace(/ - /, ' ').replace('Final/', 'F/'));
// The words are measured so they always fit the glass (owner, Dec 2026: they ran into each other). Sizes in the picture's own pixels, like the TV:
// the teams' names when there's room for them, else ESPN's short ones; both teams the same size, smaller if it has to be.
const SCR = TV.S[2] * K * TVAT[2] - 18, pen = document.createElement('canvas').getContext('2d');
const wide = (t, f) => { pen.font = f; return pen.measureText(String(t)).width / 100; };
const fits = (t, f, w, max) => Math.min(max, w / Math.max(.1, wide(t, f)));
const ROT = `400 100px ${getComputedStyle(root).getPropertyValue('--R')}`, MAD = `700 100px ${getComputedStyle(root).getPropertyValue('--M')}`;
document.fonts?.ready.then(() => draw());
// New Year's Eve (owner, Dec 2026): with no game on, or once the game is over, the TV counts down to midnight Eastern, then says Happy New Year (STOOP.newYear).
// Look: ?demo=empty&ny=<seconds to go> (ny=-5 = just after midnight)
const NYH = +root.dataset.newyear || 0, NYQ = DEMO ? new URLSearchParams(location.search).get('ny') : null, NYT = NYQ != null ? Date.now() + 1000 * NYQ : 0;
function newYear() {
  if (!NYH) return null;
  const now = Date.now(), y = NYT ? new Date(NYT).getUTCFullYear() + 1 : new Date(now - NYH * 36e5 - 5 * 36e5).getUTCFullYear() + 1;     // midnight Eastern = 5:00 UTC
  const left = (NYT || Date.UTC(y, 0, 1, 5)) - now;
  return left <= 864e5 && left > -NYH * 36e5 ? { y: NYT ? 2027 : y, s: Math.ceil(left / 1000) } : null;
}
const nyOn = () => (!SHOW?.id || G?.state === 'post') && newYear();
const DIG = Math.max(...[...'0123456789'].map((d) => wide(d, ROT)));     // every digit gets the same room, so the clock doesn't wiggle
function nyHtml({ y, s }) {
  if (s <= 0) return `<span class="yd-ny new" style="--z:${fits(y, ROT, SCR, 62).toFixed(1)};--l:${fits('HAPPY NEW YEAR', ROT, SCR * .92, 30).toFixed(1)}"><small>Happy New Year</small><b>${y}</b></span>`;
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (n) => String(n).padStart(2, '0');
  const t = s < 60 ? String(s) : h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`, n = t.replace(/:/g, '').length;
  const z = Math.min(s < 60 ? 68 : 50, SCR / (n * DIG + (t.length - n) * .3));
  return `<span class="yd-ny" style="--z:${z.toFixed(1)};--d:${DIG.toFixed(3)}em"><small>${y} in</small><b>${[...t].map((c) => `<i${c === ':' ? ' class="c"' : ''}>${c}</i>`).join('')}</b></span>`;
}
let nyWas = false;
// midnight: fireworks over the yard for everybody here, whatever is on the TV (fireworks.js); after that a button in the picture plays them again, on your own screen, for `button` hours
const FWS = NYH && root.dataset.fireworks ? JSON.parse(root.dataset.fireworks) : null, FW = FWS && fireworks({ pan: $('ydPan'), before: set, ...FWS }), fwBtn = $('ydFw');
const sinceNY = () => { const now = Date.now(), y = new Date(now - 5 * 36e5).getUTCFullYear(); return NYT ? { s: Math.floor((now - NYT) / 1000), y: 2027 } : { s: Math.floor((now - Date.UTC(y, 0, 1, 5)) / 1000), y }; };
function fwTick() { if (!FW) return; const { s, y } = sinceNY(); FW.tick(s, y); fwBtn.hidden = !(s >= 0 && s < FWS.button * 3600) || FW.busy(s); }
// watched in the daytime: it goes dark for the show, then the day comes back
function dusk(to) { const from = window.ydDark || 0, t0 = performance.now(); (function go() { const p = Math.min(1, (performance.now() - t0) / 1200); window.ydDark = from + (to - from) * p; window.ydSky?.(); if (p < 1) requestAnimationFrame(go); })(); }
function fwAgain() { const { y } = sinceNY(), day = window.ydSun && window.ydSun() < 1; if (day) dusk(1); fwBtn.hidden = true; setTimeout(() => FW.replay(y, () => { if (day) dusk(0); fwTick(); }), day ? 1100 : 0); }
(function nyTick() {      // only the glass changes each second
  fwTick();
  const n = !document.hidden && READY && nyOn(), el = (n || nyWas) && set.querySelector('.yd-scr'); nyWas = !!n;
  if (el) patchHtml(el, screenHtml());
  setTimeout(nyTick, 1000 - ((Date.now() - NYT % 1000) % 1000) + 5);
})();
function screenHtml() {
  const ny = nyOn(); if (ny) return nyHtml(ny);
  if (!SHOW?.id) return '<span class="yd-pick">Pick<br>a&nbsp;game</span>';
  if (!G) return `<span class="yd-pick sm">${BAD ? 'No signal' : 'Warming up…'}</span>`;
  const two = [G.away, G.home], pre = G.state === 'pre', num = pre ? 0 : Math.max(...two.map((s) => wide(s.score, ROT)));
  // name + score side by side: the color bar + the gaps take 24
  const size = (n) => Math.min(...two.map((s) => Math.min(34, (SCR - 24) / (wide(n(s).toUpperCase(), ROT) * 1.03 + num))));
  const long = (s) => s.name, abbr = (s) => s.abbr, n = size(long) >= 25 ? long : abbr, z = size(n), t = short(G);
  const row = (s, o) => `<span class="yd-sr${G.state === 'post' && s.score < o.score ? ' l' : ''}"><i style="background:${s.color}"></i><b>${esc(n(s))}</b><u>${pre ? '' : s.score}</u></span>`;
  return `<span class="yd-sg" style="--z:${z.toFixed(1)}">${row(G.away, G.home)}${row(G.home, G.away)}</span><span class="yd-ss${G.state === 'in' ? ' live' : ''}" style="--z:${fits(t, MAD, SCR, 25).toFixed(1)}">${esc(t)}</span>`;
}
const canPick = () => sitting || (!others && !DEMO);
function pick(l, id) {
  G = (LISTS[l]?.list || []).find((g) => g.id === id) || null;
  SHOW = id ? { l, id, at: Date.now(), t: G ? `${G.away.name} and ${G.home.name}` : '' } : { off: 1, at: Date.now() };      // t = for the home page's bar
  BAD = false; PICK = false;
  ls.set('st-tv', SHOW); track(); tune(); draw();
}
let tuneT = 0, tuneN = 0;
async function tune() {
  clearTimeout(tuneT); const n = ++tuneN, s = SHOW;
  if (!s?.id || !lg(s.l)) { G = null; drawGame(); return; }
  if (G && (G.id !== s.id || G.lg !== s.l)) G = null;
  if (!document.hidden && !DEMO) {
    try { const g = await oneGame(lg(s.l), s.id); if (n !== tuneN) return; G = g; BAD = false; } catch (e) { if (n !== tuneN) return; BAD = true; console.warn('game', e); }
    draw();
  }
  drawGame();
  const wait = document.hidden ? 0 : BAD ? 60000 : G?.state === 'in' ? LIVE : G?.state === 'pre' ? Math.min(300000, Math.max(30000, G.at - Date.now())) : 0;
  if (wait && !DEMO) tuneT = setTimeout(tune, wait);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tune(); setTimeout(track, 800); } });

const rank = (s) => (s.rank ? `<small>${s.rank}</small>` : '');
const TRI = '<svg class="yd-tri" viewBox="0 0 12 10" aria-hidden="true"><path d="M2 2h8L6 8z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const BALL = '<svg class="yd-ball" viewBox="0 0 24 16" aria-label="has the ball"><path d="M1 8q11-15 22 0-11 15-22 0z" fill="#b5673a"/><path d="M8 8h8M10 6v4M12 6v4M14 6v4" stroke="#fff" stroke-width="1.4"/></svg>';
function scoreHtml(g) {
  const side = (s, k, o) => `<div class="yd-t${g.state === 'post' && s.score < o.score ? ' l' : ''}"><i style="background:${s.color}"></i><span class="yd-tn"><b>${rank(s)}${esc(s.name)}</b><em>${esc(s.rec)}</em></span>${g.ball === k ? BALL : ''}<u>${g.state === 'pre' ? '' : s.score}</u></div>`;
  const n = Math.max(g.away.lines.length, g.home.lines.length), line = (s) => `<tr><th>${esc(s.abbr)}</th>${[...Array(n).keys()].map((i) => `<td>${esc(s.lines[i] ?? '')}</td>`).join('')}<td class="t">${s.score}</td></tr>`;
  return `<div class="yd-sb">${side(g.away, 'away', g.home)}${side(g.home, 'home', g.away)}</div>
    <p class="yd-st"><b class="${g.state}">${esc(when(g))}</b>${g.sit && g.state === 'in' ? `<span>${esc(g.sit)}${g.red ? ' · Red zone' : ''}</span>` : ''}</p>
    ${g.last && g.state === 'in' ? `<p class="yd-last"><b>Last play</b> ${esc(g.last)}</p>` : ''}
    ${n > 1 ? `<div class="yd-lnw"><table class="yd-ln"><tr><th></th>${[...Array(n).keys()].map((i) => `<td>${i + 1}</td>`).join('')}<td class="t">T</td></tr>${line(g.away)}${line(g.home)}</table></div>` : ''}
    ${[g.note, g.tv && `On ${g.tv}`, g.where].filter(Boolean).length ? `<p class="yd-meta">${[g.note, g.tv && `On ${g.tv}`, g.where].filter(Boolean).map(esc).join(' · ')}</p>` : ''}`;
}
function rowHtml(g) {
  const s = (x, o) => `<span class="${g.state === 'post' && x.score < o.score ? 'l' : ''}"><i style="background:${x.color}"></i>${rank(x)}<b>${esc(x.name)}</b><u>${g.state === 'pre' ? '' : x.score}</u></span>`;
  return `<li><button data-g="${esc(g.id)}" data-l="${g.lg}" class="${SHOW?.id === g.id ? 'on' : ''}"><span class="yd-gt">${s(g.away, g.home)}${s(g.home, g.away)}</span><span class="yd-gw ${g.state}">${esc(when(g))}${Q ? `<em>${esc(lg(g.lg).name)}</em>` : ''}</span></button></li>`;
}
let MORE = false;
function listHtml() {
  const keys = Q ? LG.map((x) => x.key) : [L], got = keys.map((k) => LISTS[k]);
  const wait = got.some((x) => !x || x.busy && !x.list), all = got.flatMap((x) => x?.list || []), list = Q ? all.filter((g) => finds(g, Q)) : all;
  if (!list.length) return `<p class="yd-none">${wait ? 'Looking for games…' : got.every((x) => x?.bad) ? 'Can\'t get the scores right now. Try again in a minute.' : Q ? `No game coming up for “${esc(Q)}”.` : `No ${esc(lg(L).name)} games right now.`}</p>`;
  const max = MORE ? list.length : 10;
  return `<ul class="yd-gl">${list.slice(0, max).map(rowHtml).join('')}</ul>${list.length > max ? `<button class="yd-b wide" data-x="more">Show all ${list.length}</button>` : ''}`;
}
async function load(k) {
  const x = (LISTS[k] ||= {}); if (x.busy || (x.at && Date.now() - x.at < 30000)) return;
  x.busy = true;
  try { x.list = await listGames(lg(k)); x.bad = false; x.at = Date.now(); } catch (e) { x.bad = true; console.warn('scores', k, e); }
  x.busy = false; drawGame();
}
const fillAll = () => { clearTimeout(loadT); (Q ? LG.map((x) => x.key) : [L]).forEach(load); if (OPEN && (PICK || !SHOW?.id)) loadT = setTimeout(() => { if (!document.hidden) fillAll(); }, 45000); };
function drawGame() {
  const on = !!SHOW?.id, picking = OPEN && (PICK || !on);
  // the strip under the scene: what's on, or the way to pick something. A tap opens the rest.
  const strip = on && G ? `<span class="yd-gs"><i style="background:${G.away.color}"></i><b>${esc(G.away.abbr)}</b><u>${G.state === 'pre' ? '' : G.away.score}</u><i style="background:${G.home.color}"></i><b>${esc(G.home.abbr)}</b><u>${G.state === 'pre' ? '' : G.home.score}</u></span><span class="yd-gd${G.state === 'in' ? ' live' : ''}">${esc(short(G))}</span>`
    : `<span class="yd-gs"><b>${on ? (BAD ? 'No signal on the TV' : 'Warming up the TV…') : 'Put a game on'}</b></span>`;
  const say = canPick() ? '' : ME ? 'Grab a seat to change the game.' : 'Log in and grab a seat to change the game.';
  const html = `<button class="yd-strip" data-x="open" aria-expanded="${OPEN}">${strip}${TRI}</button>
    ${OPEN ? `<div class="yd-panel">${on && G && !picking ? scoreHtml(G) : ''}${picking
      ? say ? `<p class="yd-none">${say}</p>` : `<div class="yd-find"><span class="yd-sel"><select id="ydLg" aria-label="League">${LG.map((x) => `<option value="${x.key}"${x.key === L ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${TRI}</span><input id="ydQ" type="search" placeholder="Find a team" aria-label="Find a team" autocomplete="off" value="${esc(Q)}"></div>${listHtml()}${on ? `<div class="yd-acts"><button class="yd-b" data-x="keep">Keep this game</button><button class="yd-b" data-x="off">Turn it off</button></div>` : ''}`
      : say ? `<p class="yd-meta">${say}</p>` : '<div class="yd-acts one"><button class="yd-b" data-x="change">Change the game</button></div>'}</div>` : ''}`;
  patchHtml(gameEl, html);
}

// ---------------------------------------------------------------- taps
root.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.call) return callTap(d.call, { voice: voiceTap, cam: CAMS });
  if (b.id === 'ydL' || b.id === 'ydR') return slide(b.id === 'ydL' ? -1 : 1);
  if (b === fwBtn) return fwAgain();
  if (d.sit) return sit(+d.sit);
  if (d.g) return pick(d.l, d.g);
  if (b.id === 'ydInfo') { const h = $('ydHow'); h.hidden = !h.hidden; b.setAttribute('aria-expanded', String(!h.hidden)); return; }
  if (d.x === 'sit') sit(); else if (d.x === 'up') getUp(); else if (d.x === 'invite') invite(); else if (d.x === 'radio') RAD?.open(); else if (d.x === 'wash') { PG?.close(); WA?.tap(); } else if (d.x === 'pong') { WA?.close(); PG?.tap(); }
  else if (d.x === 'open') { const tv = b.classList.contains('yd-tv'); OPEN = tv ? true : !OPEN; PICK = false; MORE = false; if (OPEN && !SHOW?.id) fillAll(); drawGame(); if (tv) gameEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  else if (d.x === 'change') { PICK = true; MORE = false; fillAll(); drawGame(); } else if (d.x === 'keep') { PICK = false; drawGame(); }
  else if (d.x === 'off') pick(); else if (d.x === 'more') { MORE = true; drawGame(); }
});
let qt = 0;
root.addEventListener('input', (e) => { if (e.target.id !== 'ydQ') return; clearTimeout(qt); qt = setTimeout(() => { Q = e.target.value.trim(); MORE = false; fillAll(); drawGame(); }, 200); });
root.addEventListener('change', (e) => { if (e.target.id !== 'ydLg') return; L = e.target.value; Q = ''; $('ydQ').value = ''; MORE = false; fillAll(); drawGame(); });
// other pages open over this one while you sit here, so the call keeps going (song-player.js)
window.S4Keep = { nest: true, walk, on: () => !DEMO && (sitting || !!V.on || !!RAD?.on()), label: () => (V.on ? `Voice on · ${NAME}` : sitting || !RAD?.on() ? `On ${NAME}` : `Radio on · ${NAME}`), back: `Back to ${NAME}`,
  sound: () => (RAD && sitting && (RAD.on() || hears) ? { on: RAD.on(), name: 'the radio', tap: () => RAD.flip() } : null) };       // the radio's own on / off on that page (washers)

// ---------------------------------------------------------------- start
function demo() {
  ME = 'schilling'; sitting = DEMO !== 'out' && DEMO !== 'empty'; seat = sitting ? 1 : -1;
  who = DEMO === 'empty' ? [] : [...(sitting ? [[ME, 1]] : []), ['graham', 0], ['garrett', 5], ['coyne', 4]];
  if (DEMO === 'full') who.push(['anthony', 2], [CHAMP || 'greg', 3], ...['scarpitti', 'gangus', 'hayden', 'cam', 'chipper', 'scotty', 'greg'].filter((k) => k !== CHAMP).slice(0, 6).map((k, i) => [k, 6 + i]));
  if (DEMO === 'playing') { PLAY = { garrett: 'pong', coyne: 'pong', anthony: 'wash', graham: 'wash' }; who.push(['anthony', 2], [CHAMP || 'greg', 3]); }
  others = who.length - +sitting;
  V = { on: sitting, muted: false, people: DEMO === 'empty' ? {} : { graham: { talk: true, ok: true }, garrett: { muted: true, ok: true }, ...(sitting ? { schilling: { ok: true } } : {}) } };
  VC = { join: async () => { V.on = true; V.people[ME] = { ok: true }; }, leave: () => { V.on = false; delete V.people[ME]; onVoice(V); }, mute: (m) => { V.muted = V.people[ME].muted = m; onVoice(V); }, state: () => V };
  const g = (id, a, b, state, detail, more = {}) => ({ id, lg: 'cfb', at: Date.now() + 36e5, state, detail, period: 3, sit: '', last: '', tv: 'ABC', note: '', where: '', ball: '', away: a, home: b, ...more });
  const t = (abbr, name, color, score, lines = [], rank = null, rec = '') => ({ abbr, name, full: name, color, score, lines, rank, rec });
  const PSU = g('1', t('PSU', 'Penn State', '#061440', 21, [7, 7, 7], 8, '10-2'), t('OSU', 'Ohio State', '#ba0c2f', 17, [3, 14, 0], 4, '11-1'), 'in', '4:12 - 3rd', { ball: 'away', sit: '3rd & 4 at OSU 31', last: 'Pass complete over the middle for 9 yards to the OSU 31.', where: 'Beaver Stadium' });
  LISTS.cfb = { at: Date.now() + 1e9, list: [PSU, g('2', t('MICH', 'Michigan', '#00274c', 10), t('IOWA', 'Iowa', '#ffcd00', 13), 'in', '8:40 - 2nd'), g('3', t('TEM', 'Temple', '#9d2235', 0), t('PITT', 'Pitt', '#003594', 0), 'pre', ''), g('4', t('UGA', 'Georgia', '#ba0c2f', 34), t('BAMA', 'Alabama', '#9e1b32', 27), 'post', 'Final/OT')] };
  if (DEMO !== 'empty') { SHOW = { l: 'cfb', id: '1', at: 1 }; G = PSU; }
  OPEN = DEMO === 'game'; READY = true; who.forEach(([k]) => seen.add(k)); draw(); drawGame(); RAD?.draw();
  const wm = (over, a, b) => ({ id: 'm1', sides: [['garrett'], ['coyne']], score: [a, b], to: 21, over });
  startWashers({ live: DEMO === 'washers' ? [wm(null, 12, 9)] : DEMO === 'washed' ? [wm(0, 22, 17)] : [], open: DEMO === 'challenge', ask: DEMO === 'asked' ? { id: 'x', from: 'graham' } : null });
  startPong({ live: DEMO === 'pong' ? [wm(null, 6, 3)] : [], open: false, ask: DEMO === 'pongasked' ? { id: 'y', from: 'coyne' } : null }); draw();
  startTalk(DEMO === 'talk' && [['garrett', 'Who took the good chair'], ['graham', 'This defense is a joke'], ['schilling', 'Washers after this drive?'], ['coyne', 'I have next']]);
  if (DEMO === 'wait' || DEMO === 'table') startWait({ S: { table: { next_at: new Date(Date.now() + 12 * 6e4).toISOString() }, seats: DEMO === 'table' ? [{ key: 'hayden' }, { key: 'greg' }] : [] }, in: ['graham', 'schilling', 'coyne', 'hayden', 'greg'] });
}
async function boot() {
  startRadio();
  if (DEMO) return demo();
  const old = ls.get('st-tv'); if (old?.at > Date.now() - 6 * 3600e3) SHOW = old;
  READY = true; draw(); drawGame(); tune();
  let m = null; try { m = await currentMember(); } catch (e) {}
  ME = m?.key || null; draw(); drawGame();
  try { const { data } = await sb.from('members').select('key, display_name'); NAMES = Object.fromEntries((data || []).map((r) => [r.key, cap(r.display_name || r.key)])); } catch (e) {}
  if (!ME) return;       // who's out here is for members
  startWait(); startWashers(); startPong(); startTalk(); drawBar();
  ch = sb.channel('stoop', { config: { presence: { key: ME } } });
  let back = ls.get('st-seat'); if (!(back?.me === ME && Date.now() - back.at < 20 * 60e3)) back = null;
  ch.on('broadcast', { event: 'table' }, ({ payload }) => { if (payload?.who && payload.who !== ME) toast(`${nm(payload.who)} is heading to the poker table.`); setTimeout(() => WAIT?.load(), 5000); });
  ch.on('broadcast', { event: 'washers' }, ({ payload }) => WA?.heard(payload));
  ch.on('broadcast', { event: 'pong' }, ({ payload }) => PG?.heard(payload));
  ch.on('presence', { event: 'sync' }, () => { if (back) { const s = allowed(back.seat, ME) ? back.seat : null; QUIET = !!back.quiet; back = null; sync(); sit(s); } else sync(); }).subscribe((s) => { up = s === 'SUBSCRIBED'; track(); });
  try { const { stoopVoice } = await import('./card-voice.js'); VC = stoopVoice({ sb, me: ME, onChange: onVoice }); onVoice(VC.state()); draw(); } catch (e) { console.warn('voice', e); }
  if (root.dataset.video === 'on') import('./table-cams.js').then(({ startCams }) => { CAMS = startCams({ sb, me: ME, root, stage: set, room: 'stoop', redraw: () => draw(), changed: () => { drawBar(); drawVoice(); } }); draw(); }).catch((e) => console.warn('video', e));
}
boot();
addEventListener('s4-auth', () => location.reload());
