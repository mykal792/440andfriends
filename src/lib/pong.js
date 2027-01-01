// Beer pong (/pong/), the page. Flight + rules: pong-core.js, the picture: pong-field.js, sounds: pong-sound.js. Built like washers.js and wears its look (washers.css).
// A match is a list of throws. The page shows them one at a time (`shown`), whoever threw them: his own as he flicks, the other man's flown again when they come in.
// ?demo = made-up matches, nothing saved (=match / red / last / three opens one).
import { sb, currentMember } from './supabase.js';
import { pFace, pName } from './profile-link.js';
import { keepPlace } from './keep-place.js';
import { PONG as SET, STOOP } from '../data/league.js';
import { TABLE_TALK } from '../data/league.js';
import { tableTalk } from './table-talk.js';
import { lineFor } from '../data/pong-lines.js';
import { HAND, middle, toss, at as lob, fly, missed, other, begin, step, canRerack, play, gone, next as after, isRerack, reracked, rerack, shape } from './pong-core.js';
import { field } from './pong-field.js';
import { grabs } from './flick-grab.js';
import * as sound from './pong-sound.js';
import { startBoom } from './yard-boom.js';
import { sum, wl, run as streak } from './washers-records.js';
import lion from '../components/pong-art/lion.json';

const root = document.getElementById('bp'), $ = (s) => root.querySelector(s), BASE = root.dataset.base, GUYS = JSON.parse(root.dataset.guys);
const Q = new URLSearchParams(location.search), DEMO = Q.has('demo'), CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('bp-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('bp-' + k) : localStorage.setItem('bp-' + k, JSON.stringify(v)); } catch {} } };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), any = (l) => l[Math.floor(Math.random() * l.length)], gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
const NAMES = Object.fromEntries(GUYS.map((g) => [g.key, g.name])), name = (k) => { const n = (NAMES[k] || k).toLowerCase(); return n[0].toUpperCase() + n.slice(1); };
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" onerror="this.style.visibility='hidden'">`;
const cups = (n) => `${n} cup${n === 1 ? '' : 's'}`;

let CALL = null;      // voice + video, online matches only (washers-call.js, the Stoop's call)
let ME = null, MATCHES = [], CPU = [], tab = 'here', size = store.get('men', 1), rack = store.get('cups', SET.cups), picks = [];      // size = 1 or 2 a side, rack = 6 or 10 cups
if (!SET.racks.includes(rack)) rack = SET.cups;
const and = (l) => l.map((k) => (k === ME?.key ? 'You' : esc(name(k)))).join(' and ');
const team = (m, k) => (k === 'a' ? [m.a, m.a2] : [m.b, m.b2]).filter(Boolean), sideOfMe = (m) => (!ME ? null : team(m, 'a').includes(ME.key) ? 'a' : team(m, 'b').includes(ME.key) ? 'b' : null);
const F = field($('#bpCv'), { house: root.dataset.house, props: root.dataset.props, wood: root.dataset.wood, can: root.dataset.can, lion });
const show = (v) => { root.dataset.view = v; root.classList.toggle('net', v === 'play' && O?.kind === 'match'); if (v === 'play') F.size(); CALL?.tick(); };
// a live face across the table: the video sits behind the picture, which leaves a round window where he stands, so the cups and the ball still go in front of him
const MEN = [...root.querySelectorAll('.bp-man')];
F.men((i, x, y, r) => { const m = MEN[i]; m.style.transform = `translate(${x - r}px,${y - r}px) scale(${r / 100})`; });
new MutationObserver(() => F.set({ live: MEN.map((m) => !!m.querySelector('.pk-cam.ok')) })).observe($('#bpMen'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
// what's typed under an online match pops up by his face in the score bar (table-talk.js); the words go in the beer pong side of the Stoop's chat. ?demo=talk
function startTalk(demo) {
  const row = document.getElementById('ttRow'); if (!row || !ME || !TABLE_TALK.on) return;
  const t = tableTalk({ stage: $('#bpPlay'), row, me: ME.key, name, face, say: DEMO ? async () => null : null, always: true, still: true, heavy: '.ws-bar strong,.ws-bar p,.bp-say.on p', light: '.ws-f',
    seat: (k) => { const el = $(`.ws-bar [data-f="${CSS.escape(k)}"]`); return el && { el }; } });
  if (demo) demo.forEach(([k, x], i) => setTimeout(() => t.pop(k, x), 900 + i * 600));
}
const err = (e) => String(e?.message || 'No signal. Try again.').replace(/^.*?: /, '');

/* ---------- saving ---------- */
const merge = (m) => { const i = MATCHES.findIndex((x) => x.id === m.id); if (i < 0) MATCHES.unshift(m); else if (m.moves.length >= MATCHES[i].moves.length) MATCHES[i] = m; return m; };
let sending = null;
const push = (id) => (sending ??= (async () => {        // throws not on the server yet go up one by one, in order
  for (let miss = 0; ;) {
    const mine = store.get('m:' + id, null), at = MATCHES.find((m) => m.id === id)?.moves.length ?? 0;
    if (!mine || mine.length <= at) { store.set('m:' + id, null); trouble(''); return; }
    const { data, error } = await sb.rpc('pong_throw', { mid: id, n: at, t: mine[at] });
    if (data?.id) { miss = 0; merge(data); continue; }
    if (error?.code === 'P0001') { store.set('m:' + id, null); trouble(err(error)); return; }
    trouble('No signal. Your throw is saved here and goes through when you’re back.'); await wait(Math.min(15000, 1500 * ++miss));
  }
})().finally(() => { sending = null; if (store.get('m:' + id, null)) push(id); }));
// a finished game against the computer, one man logged in as himself (pong_cpu in migration 103); no signal = kept here, sent next time
async function sendCpu(g) {
  if (!ME) return; if (!CPU.some((x) => x.id === g.id)) CPU.push({ ...g, member_key: ME.key, done_at: new Date().toISOString() });
  if (DEMO) return; store.set('unsentc', [...store.get('unsentc', []).filter((x) => x.id !== g.id), { ...g, who: ME.key }]);
  const { data, error } = await sb.rpc('pong_cpu_save', { i: g.id, lv: g.level, men: g.men, cups: g.cups, w: g.won, ov: g.ot, mk: g.made, sh: g.shot });
  if ((!error && data?.id) || error?.code === 'P0001') store.set('unsentc', store.get('unsentc', []).filter((x) => x.id !== g.id));
}
async function load() {
  if (DEMO) return demo(); if (!ME) return;
  const all = async (t, by) => { const l = []; for (let at = 0; ; at += 1000) { const { data, error } = await sb.from(t).select('*').order(by, { ascending: false }).range(at, at + 999); if (error) return null; l.push(...data); if (data.length < 1000) return l; } };
  const [m, c] = await Promise.all([all('pong_matches', 'last_at'), all('pong_cpu', 'done_at')]); if (c) CPU = c; for (const { who, ...g } of store.get('unsentc', [])) if (who === ME.key) sendCpu(g);
  if (!m) return; MATCHES = m; for (const x of MATCHES) if (store.get('m:' + x.id, null)) push(x.id);
}
function demo() {
  const mk = (id, A, B, n, want) => { const cupsUp = id === 3 ? 10 : 6; let w = play([], cupsUp), T = []; while (!w.s.winner && T.length < n && !want?.(w.s)) { const l = w.racks[other(w.s.up)], c = any(l), t = lob(0, c.x + gauss() * 0.12, c.z + gauss() * 0.12), r = fly(t, l, gone(w, other(w.s.up))); T.push([...t, r.made]); w = after(w, T.at(-1), r).w; }
    const s = w.s; MATCHES.push({ id, a: A[0], a2: A[1] ?? null, b: B[0], b2: B[1] ?? null, size: cupsUp, moves: T, na: s.n.a, nb: s.n.b, ot: s.ot, status: s.winner ? 'done' : 'live', winner: s.winner, due: s.winner ? null : (s.up === 'a' ? A : B)[A[1] ? s.man : 0], last_at: new Date(Date.now() - id * 36e5).toISOString() }); };
  const kind = Q.get('demo'); mk(1, ['schilling'], ['coyne'], 400, (s) => s.up === 'a' && !s.ball && (kind === 'red' ? s.red : kind === 'last' ? s.n.b === 1 : kind === 'three' ? s.n.b === 3 && s.rr.a : s.n.b <= 4 && s.n.b > 2 && s.n.a < 8));
  mk(2, ['schilling', 'greg'], ['scotty', 'cam'], 9); mk(3, ['garrett'], ['hayden'], 24); [['scarpitti', 'schilling'], ['schilling', 'gangus'], ['graham', 'schilling'], ['anthony', 'greg'], ['coyne', 'garrett']].forEach(([x, y], i) => mk(4 + i, [x], [y], 400)); mk(9, ['schilling', 'coyne'], ['graham', 'anthony'], 400);
  for (let i = 0; i < 16; i++) CPU.push({ id: uid(), member_key: ['schilling', 'schilling', 'coyne', 'greg'][i % 4], level: ['Good', 'Easy', 'Tough'][i % 3], men: 1, cups: 6, won: i % 5 > 1, ot: 0, made: 7 + i % 4, shot: 17, done_at: new Date(Date.now() - i * 5e6).toISOString() });
}

/* ---------- a game ----------
   O = the one on screen: { kind: 'match' (online) | 'here' (this phone), t: throws, id, a: [keys], b: [keys] }; 'here' also has cpu = the keys the computer plays, level.
   W = where it stands after the throws already seen (play() in pong-core.js), V = the side you're standing on */
let O = null, W = null, V = 'a', shown = 0, busy = false, run = 0, over = false, MOOD = null, MADE = [];
const manOf = (s) => (s.winner ? null : O[s.up][O.a[1] ? s.man : 0]), cpu = (k) => !!k && O.kind === 'here' && O.cpu.includes(k);
const human = (side) => O[side].some((k) => !cpu(k));
const stand = (s) => (O.kind === 'match' ? sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] }) ?? 'a' : human('a') && human('b') ? s.up : human('a') ? 'a' : 'b');
const mine = () => !!W && !W.s.winner && (O.kind === 'here' ? !cpu(manOf(W.s)) : O.live !== false && !!ME && manOf(W.s) === ME.key) && shown === O.t.length;
const canThrow = () => O && !busy && !over && $('#bpOver').hidden && mine();
// cups made on each side so far this game
const drank = (side) => MADE.filter((x) => x === side).length;
// a little drunk: the cups made on you tonight, an old one wears off every few minutes (kept on this device)
const buzz = () => { const b = store.get('buzz', null); return b ? Math.max(0, b.n - (Date.now() - b.at) / 6e4 / SET.drunk.wear) : 0; };
const beers = (side) => (drank(side) + (human(side) ? O.buzz ?? 0 : 0)) / (O.a[1] ? 1.5 : 1), tipsy = (side) => Math.min(1, beers(side) / SET.drunk.full);

function paint(hand) {
  const he = other(V), n = O[he], kind = MOOD;
  F.set({ far: W.racks[he], near: W.racks[V], gone: [gone(W, he), gone(W, V)], size: O.size, turn: V === 'b', hand: !!hand, tipsy: tipsy(V), men: n.map((k) => ({ img: `${BASE}/${kind ? `faces/yard/${k}-${kind}` : `couch/${k}`}.svg` })) });
}
const warm = new Set(); const moods = (k) => { if (!warm.has(k)) { warm.add(k); for (const m of ['smile', 'flat', 'frown']) new Image().src = `${BASE}/faces/yard/${k}-${m}.svg`; } };
function bar() {
  const s = W.s, who = manOf(s), total = s.ot ? 3 : O.size;
  const man = (k) => { const l = O[k], on = s.up === k && !over; return `<div class="${k}${on ? ' up' : ''}${l[1] ? ' pair' : ''}"><em>${l.map((x) => `<div class="ws-f pk-seat" data-f="${esc(x)}"><div class="pk-face">${face(x)}</div></div>`).join('')}</em><p>${l.map((x) => `<b${l[1] && who && x !== who ? ' class="off"' : ''}>${esc(name(x))}</b>`).join('')}<span class="bp-c">${Array.from({ length: total }, (_, i) => `<i class="${i < s.n[k] ? 'on' : ''}"></i>`).join('')}</span></p><strong>${s.n[k]}</strong></div>`; };
  const left = s.winner || s.red ? 0 : 2 - s.ball;
  $('#bpBar').innerHTML = `${man('a')}<small>${s.red ? '<b>Redemption</b>' : s.winner ? 'Final' : `<span class="bp-b" aria-label="${left} left">${[0, 1].map((i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span>${s.ot ? 'Overtime' : left === 1 ? '1 ball' : '2 balls'}`}</small>${man('b')}`; CALL?.faces();
}
const say = (h, btns = '') => { $('#bpMsg').innerHTML = `<p>${h}</p>${btns ? `<div>${btns}</div>` : ''}`; };
// the shape he'd get, as the cups look from above
const RACK = (n, line) => { const l = { 4: [[20, 6], [11, 16], [29, 16], [20, 26]], 3: [[11, 9], [29, 9], [20, 23]], 2: [[20, 7], [20, 25]], 1: [[20, 7]], line: [[20, 7], [20, 16], [20, 25]] }[line ? 'line' : n]; return `<svg viewBox="0 0 40 32" aria-hidden="true">${l.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6"/>`).join('')}</svg>`; };
let bad = ''; const trouble = (t) => { if (t !== bad && O?.kind === 'match') { bad = t; if (t) say(esc(t)); else if (!busy) status(); } };
function pop(t, cls = '') { const p = $('#bpPop'); p.className = 'ws-pop'; void p.offsetWidth; p.innerHTML = t; p.className = `ws-pop go ${cls}`; }
let hush = 0;
function speak(i, line) {      // the man across the table (i = which of the two), over his head
  const el = $('#bpSay'); if (!line) { el.classList.remove('on'); return; }
  const [x, y] = F.head(i, O[other(V)].length), w = $('#bpYard').clientWidth; el.firstChild.textContent = line; el.style.left = Math.max(100, Math.min(w - 100, x)) + 'px'; el.style.top = Math.max(58, y) + 'px'; el.style.setProperty('--tail', Math.max(-70, Math.min(70, x - Math.max(100, Math.min(w - 100, x)))) + 'px'); el.classList.add('on');
  const until = hush = Date.now() + read(line); setTimeout(() => { if (hush === until) el.classList.remove('on'); }, read(line));
}
const read = (t) => 1200 + t.length * 34;
// everything said so far, so the words are the same on every phone
const TALK = []; const talk = (i, way) => { TALK[i] = [O[other(V)][0], way]; return lineFor(TALK.filter(Boolean), String(O.id)); };

async function throwOne(i, quick) {
  const me = ++run, t = O.t[i], s = W.s, he = other(s.up), away = s.up === V; busy = true; $('#bpHint').hidden = $('#bpRack').hidden = true; speak(); MOOD = null;
  if (isRerack(t)) {
    const n = W.racks[he].length; paint(false); if (!away) await F.look('near'); if (me !== run) return false; pop(`Re-rack<small>${shape(n, t)}</small>`, 'rd'); await F.move(reracked(W.racks[he], t), away); if (me !== run) return false;
    W = after(W, t).w; shown = i + 1; bar(); await wait(500); if (me !== run) return false; await F.rest(); busy = false; return me === run;
  }
  const r = fly(t, W.racks[he], gone(W, he)), made = t[4] >= 0; moods(O[other(V)][0]); paint(false);
  await F.fly(r, away, { quick, onHit: (h, sec, v) => { if (h === 'in') return; sound.play(h, h === 'splash' ? 1 : v); if (h === 'splash') navigator.vibrate?.(16); } });
  if (me !== run) return false;
  const rim = r.hits.some(([h]) => h === 'rim'), hop = made && r.hits.some(([h]) => h === 'table'), way = made ? 'in' : rim || r.hits.some(([h]) => h === 'cup') ? 'rim' : 'miss';
  const was = W; if (made) { MADE.push(he); if (O.kind === 'here' || he === sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] })) { if (human(he) && !O.watch) store.set('buzz', { n: buzz() + 1, at: Date.now() }); } }
  W = after(was, t, r).w; shown = i + 1; bar();
  const z = W.s, x = s.up, last = made && !was.s.red && z.last && !z.again && z.up === x && z.ball === 1;
  if (made) sound.cheer('wow');
  pop(made ? `${hop ? 'Bounced in!' : rim ? 'Rattled in!' : any(['Cup!', 'Splash!', 'Good!'])}${last ? '<small>One more in it ends it</small>' : z.red && was.s.red ? '<small>Keep shooting</small>' : ''}` : missed(r, was.racks[he]), `${made ? 'can' : 'no'}${away ? ' low' : ''}`);
  if (away) { MOOD = made ? 'frown' : way === 'rim' ? 'flat' : 'smile'; F.set({ men: O[he].map((k) => ({ img: `${BASE}/faces/yard/${k}-${MOOD}.svg` })) }); if (made || shown % 2 || way === 'rim') speak(0, talk(i, way)); else talk(i, way); }
  await wait(quick ? 550 : made ? 1250 : 850); if (me !== run) return false;
  // what that throw changed
  const big = z.winner ? null : z.ot > was.s.ot ? ['Overtime', `3 cups each. ${esc(name(manOf(z)))} shoots first`] : z.red && !was.s.red ? ['Redemption', `${esc(name(manOf(z)))} shoots until a miss`] : !was.s.red && z.up === x && z.ball === 0 ? (z.again ? ['Balls back', 'Hit the last cup once more to end it'] : ['Balls back', 'Both went in']) : null;
  if (big) { if (z.ot > was.s.ot) sound.cheer('td'); pop(`${big[0]}<small>${big[1]}</small>`, 'rd ot'); await wait(1300); if (me !== run) return false; }
  if (!z.winner) { const v = stand(z), turn = v !== V; F.set(turn ? {} : { far: W.racks[other(V)], near: W.racks[V], gone: [gone(W, other(V)), gone(W, V)] }); await F.rest(); if (me !== run) return false; if (turn) { V = v; MOOD = null; paint(false); } }
  busy = false; return me === run;
}
async function pump() {
  if (busy || !O) return; const o = O;
  while (O === o && shown < O.t.length) { status(); if (!(await throwOne(shown, O.t.length - shown > 6))) return; }
  if (O === o) await next();
}
async function next() {
  const o = O, s = W.s; if (s.winner || (O.live === false && O.winner)) return end(); const k = manOf(s);
  if (cpu(k)) {
    status(); const me = run; await wait(650); if (O !== o || me !== run || busy) return; const l = W.racks[other(s.up)];
    if (canRerack(s) && l.length <= 3) { O.t = [...O.t, rerack(l.length === 3 && Math.random() < 0.5)]; keep(); return pump(); }
    const off = (SET.levels[O.level] ?? SET.levels.Good) * (1 + tipsy(s.up) * 0.5), c = l[Math.floor(Math.random() * l.length)], t = lob(gauss() * 0.12, c.x + gauss() * off, c.z + gauss() * off * 1.2); O.t = [...O.t, [...t, fly(t, l, gone(W, other(s.up))).made]]; keep(); return pump();
  }
  if (O.kind === 'here' && shown && !O.ready) { let j = 0, u = begin(O.size), prev = null; for (; j < shown; j++) { if (!isRerack(O.t[j]) && !cpu(manOf(u))) prev = manOf(u); u = step(u, O.t[j][4]); } if (prev && prev !== k) { $('#bpOver').innerHTML = `${face(k)}<h2>Pass it to ${esc(name(k))}</h2><button class="ws-go" type="button" data-ready>Ready</button>`; $('#bpOver').hidden = false; } }
  status();
}
const saved = () => store.get('here', null);
const keep = () => { if (O.kind === 'here') { let s = begin(O.size); for (const t of O.t) s = step(s, t[4]); store.set('here', s.winner ? null : { id: O.id, a: O.a, b: O.b, cpu: O.cpu, level: O.level, size: O.size, t: O.t }); } };
function status() {
  if (!O || over) return; bar(); const s = W.s, me = mine(), k = manOf(s); if (!busy) { if (me) MOOD = null; paint(me); }
  // the re-rack: a big button right on the table from 4 cups on, until he has used it (owner, Dec 2026: nobody saw the small one)
  { const b = $('#bpRack'), on = me && !busy && !bad && canRerack(s) && $('#bpOver').hidden, l = s.n[other(s.up)]; if (on && b.hidden) b.innerHTML = (l === 3 ? [0, 1] : [0]).map((line) => `<button type="button" data-rack="${line}">${RACK(l, line)}<span><b>Re-rack</b><small>${shape(l, rerack(line))}</small></span></button>`).join(''); b.hidden = !on; }
  $('#bpHint').hidden = !(me && !busy && !store.get('knows', 0) && $('#bpOver').hidden); if (bad) return say(esc(bad)); if (!k) return say('');
  const n = s.n[other(s.up)], left = s.red ? 'Make every one. A miss ends it' : s.last && !s.again ? 'Put this one in the same cup and it’s over' : s.again ? 'Hit the last cup once more and there’s no redemption' : `${2 - s.ball} ball${s.ball ? '' : 's'}, ${cups(n)} left`;
  if (shown < O.t.length || cpu(k)) return say(k === ME?.key && O.t.length - shown < 2 ? '' : `${esc(name(k))} shoots.`, O.t.length - shown > 1 ? '<button class="ws-sm" type="button" data-skip>Skip ahead</button>' : '');
  if (me) { const b = Math.floor(beers(V)); return say(`${O.kind === 'here' && k !== ME?.key && (ME || [...O.a, ...O.b].length - O.cpu.length > 1) ? `${esc(name(k))} is up` : 'You’re up'}. ${left}.${b > 2 ? ` <span class="bp-beer">${b} beers in.</span>` : ''}`); }
  const you = ME && [...O.a, ...O.b].includes(ME.key);
  say(you ? (shown ? `Waiting on ${esc(name(k))}. You’ll get a notice when it’s your turn, or stay and watch.` : `${esc(name(k))} shoots first.`) : `You’re watching. ${esc(name(k))} is up.`, you ? `<button class="ws-sm" type="button" data-nudge>Nudge</button>${O.a[0] === ME.key && !O.t.some((_, i) => sideAt(i) === 'b') ? '<button class="ws-sm" type="button" data-off>Call it off</button>' : ''}` : '');
}
const sideAt = (i) => { let s = begin(O.size); for (let j = 0; j < i; j++) s = step(s, O.t[j][4]); return s.up; };
function replay(n) { W = play(O.t.slice(0, n), O.size); shown = n; MADE = []; TALK.length = 0; let s = begin(O.size); for (let i = 0; i < n; i++) { const c = O.t[i][4]; if (c >= 0) MADE.push(other(s.up)); s = step(s, c); } }
function open(o, at = 0) {
  run++; F.stop(); O = { size: rack, buzz: buzz(), ...o }; busy = over = false; bad = ''; MOOD = null; replay(at); O.buzz = Math.max(0, O.buzz - (human('b') && !human('a') ? drank('b') : drank('a'))); V = stand(W.s); $('#bpOver').hidden = true; $('#bpPop').className = 'ws-pop'; speak();
  show('play'); bar(); if (O.kind === 'match') { const h = '#m-' + O.id; if (location.hash !== h) history.pushState(null, '', location.pathname + location.search + h); dispatchEvent(new HashChangeEvent('hashchange')); }
  status(); toTop(); pump();
}
const pinned = () => { let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0); const p = document.querySelector('.s4-pills-stick'); if (p?.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(p).top) || 0) + p.offsetHeight); return b; };
const toTop = () => scrollTo({ top: Math.max(0, $(innerWidth > 760 ? '.ws-top' : '#bpPlay').getBoundingClientRect().top + scrollY - pinned() - 10), behavior: CALM ? 'auto' : 'smooth' });
const openMatch = (m, again) => {
  const t = [...(store.get('m:' + m.id, null) ?? m.moves)], me = sideOfMe(m); let at = 0, s = begin(m.size), start = 0, own = 0;
  // start where he left off: right after his own last throw, or whatever this device has already shown him; somebody else's match: the turn going on
  t.forEach((x, i) => { const u = s; if (me && team(m, u.up)[m.a2 ? u.man : 0] === ME.key) own = i + 1; s = step(s, x[4]); if (s.turn !== u.turn && i + 1 < t.length) start = i + 1; });
  if (!again) at = m.status !== 'live' ? t.length : me ? Math.min(t.length, Math.max(own, store.get('seen:' + m.id, 0))) : start;
  open({ kind: 'match', id: m.id, a: team(m, 'a'), b: team(m, 'b'), size: m.size, t, live: m.status === 'live', status: m.status, winner: m.winner, watch: again || !me }, at);
};
/* this phone: him against the computer, or everybody passing it around. H = who sits where: 0 + 1 one side, 2 + 3 the other (one on one: 0 and 2) */
let H = store.get('seats', null); const seats = () => (size === 2 ? [0, 1, 2, 3] : [0, 2]);
function sit() {
  const keys = GUYS.map((g) => g.key); if (!H?.who || H.who.length !== 4) H = { who: [], cpu: [false, true, true, true], level: 'Good' };
  if (!NAMES[H.who[0]]) H.who[0] = ME?.key ?? 'schilling'; for (const i of [2, 1, 3]) if (!NAMES[H.who[i]] || H.who.some((k, j) => j !== i && k === H.who[i])) H.who[i] = any(keys.filter((k) => !H.who.includes(k))); if (!SET.levels[H.level]) H.level = 'Good';
}
const uid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
function startHere(old) {
  if (old) return open({ kind: 'here', ...old }, old.t.length); store.set('seats', H); store.set('men', size); const l = seats();
  open({ kind: 'here', id: uid(), a: l.filter((i) => i < 2).map((i) => H.who[i]), b: l.filter((i) => i > 1).map((i) => H.who[i]), cpu: l.filter((i) => H.cpu[i]).map((i) => H.who[i]), level: H.level, size: rack, t: [] });
}

/* ---------- the flick ---------- */
let P = null; const cv = $('#bpCv'), onBall = grabs(cv, canThrow, () => F.home(), (x, y) => F.onTable(x, y));
cv.addEventListener('pointerdown', (e) => { if (P || !canThrow() || !onBall(e) || (e.pointerType === 'mouse' && e.button)) return; P = { id: e.pointerId, x: e.clientX, y: e.clientY, l: [[e.timeStamp, e.clientX, e.clientY]] }; try { cv.setPointerCapture(e.pointerId); } catch {} $('#bpHint').hidden = true; });
cv.addEventListener('pointermove', (e) => { if (P?.id !== e.pointerId) return; for (const q of e.getCoalescedEvents?.() ?? []) P.l.push([q.timeStamp, q.clientX, q.clientY]); P.l.push([e.timeStamp, e.clientX, e.clientY]); if (P.l.length > 60) P.l.splice(0, 20); P.at = F.hold(e.clientX - P.x, e.clientY - P.y); });
const letGo = (e) => {
  if (P?.id !== e.pointerId) return; const p = P; P = null; const end = p.l.at(-1), t1 = end[0], l = p.l.filter((q) => t1 - q[0] <= 80), a = l[0], dt = Math.max(8, t1 - a[0]) / 1000, vx = (end[1] - a[1]) / dt, vy = (a[2] - end[2]) / dt, v = Math.sqrt(vx * vx + vy * vy), k = Math.max(0.85, Math.min(1.35, cv.clientHeight / 520));
  if (e.type === 'pointercancel' || e.timeStamp - t1 > 90 || p.y - end[2] < 18 || vy < 220 * k || Math.abs(vx) > vy * 1.6) { F.drop(); if (p.l.length > 3) pop('Flick it', 'rd'); status(); return; }
  const from = p.at ?? [0, HAND[0], HAND[1]], rack = W.racks[other(W.s.up)]; go(toss(v / (1250 * k), F.aim(from, vx / vy), from[0], rack));      // it goes at the spot on the table his finger pointed at
};
cv.addEventListener('pointerup', letGo); cv.addEventListener('pointercancel', letGo);
function go(t) {
  if (!canThrow()) return; if (t.length === 4) { store.set('knows', 1); t = [...t, fly(t, W.racks[other(W.s.up)], gone(W, other(W.s.up))).made]; } O.t = [...O.t, t];
  if (O.kind === 'match') { if (DEMO) MATCHES.find((x) => x.id === O.id).moves = O.t; else { store.set('m:' + O.id, O.t); push(O.id); } }
  keep(); pump();
}

/* ---------- the end ---------- */
const fromStoop = () => { try { return parent !== window && !!parent.S4Keep?.back?.toLowerCase().includes(STOOP.name.toLowerCase()); } catch (e) { return false; } };
const outs = () => { const a = (to, t) => `<a class="ws-out" href="${BASE}${to}">${t}</a>`; return `<div class="ws-outs">${fromStoop() ? `<button class="ws-out" type="button" data-stoop>Back to ${esc(STOOP.name)}</button>` : `${STOOP.on && ME ? a('/stoop/', esc(STOOP.name)) : ''}${a('/', 'Leave game')}`}</div>`; };
function end() {
  over = true; bar(); speak(); keep(); const s = W.s, w = O.winner ?? s.winner, l = other(w), me = O.kind === 'match' ? sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] }) : null, won = O[w], men = O.kind === 'here' ? [...O.a, ...O.b].filter((k) => !cpu(k)) : [], you = me === w || (men.length === 1 && won.includes(men[0])), lost = (me && me !== w) || (men.length === 1 && !you), n = s.n[w];
  F.set({ men: O[other(V)].map((k) => ({ img: `${BASE}/faces/yard/${k}-${V === w ? 'frown' : 'smile'}.svg` })), hand: false }); F.rest();
  let rec = ''; if (me && !O.a[1]) { const he = O[other(me)][0], r = sum(games(ME.key, '1').filter((g) => g.vs[0] === he && g.id !== O.id).concat({ won: you })); rec = `You’re ${wl(r)} against ${esc(name(he))}.`; }
  // the computer: only when one man, logged in, played it as himself
  if (O.kind === 'here' && ME && men.length === 1 && men[0] === ME.key) {
    let q = begin(O.size), made = 0, shot = 0; for (const t of O.t) { if (!isRerack(t) && O[q.up][O.a[1] ? q.man : 0] === ME.key) { shot++; if (t[4] >= 0) made++; } q = step(q, t[4]); }
    sendCpu({ id: O.id, level: O.level, men: O.a.length, cups: O.size, won: won.includes(ME.key), ot: s.ot, made, shot }); rec = `You’re ${wl(sum(games(ME.key, 'cpu').filter((g) => g.level === O.level)))} against the CPU on ${O.level}.`;
  }
  if (O.live !== false) sound.cheer(lost ? 'no' : 'td');
  const how = O.status === 'forfeit' ? 'No throw for 7 days. Forfeit.' : `${n ? `${cups(n)} still standing` : 'Nothing left on the table'}${s.ot ? `, in ${s.ot > 1 ? `overtime number ${s.ot}` : 'overtime'}` : ''}.`;
  $('#bpOver').innerHTML = `<div class="ws-won">${won.map(face).join('')}</div><h2>${you ? (won[1] ? `${esc(name(won.find((k) => k !== (me ? ME.key : men[0]))))} and you win` : 'You win') : `${won.map((k) => esc(name(k))).join(' and ')} win${won[1] ? '' : 's'}`}</h2><p>${how}${rec ? `<br><b>${rec}</b>` : ''}</p>${O.kind === 'here' ? '<button class="ws-go" type="button" data-here>Run it back</button>' : me ? '<button class="ws-go" type="button" data-again>Rematch</button>' : ''}${outs()}${O.kind === 'match' && O.t.length ? '<button class="ws-lnk" type="button" data-watch>Watch it back</button>' : ''}`;
  $('#bpOver').hidden = false; say('');
}

/* ---------- the front page ---------- */
const place = (l, i, f) => l.findIndex((x) => f(x) === f(l[i])) + 1;
const box = (h, note, body) => `<div class="ws-box"><div class="ws-bh"><h2>${h}</h2><span>${note}</span></div>${body}</div>`;
const login = `<a class="ws-go" href="${BASE}/login/?next=${encodeURIComponent(BASE + '/pong/')}">Log in</a>`;
const seg = (l, on, attr, cls = 'sm') => `<div class="ws-seg ${cls}" style="--n:${l.length};--i:${l.findIndex((x) => x[0] === on)}">${l.map(([v, t]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
// his finished matches, oldest first (forfeits count): made / shot = his own throws. 'cpu' = the computer, never mixed with the matches
const GM = new Map();
function games(k, kind = 'all') {
  if (kind === 'cpu') return CPU.filter((g) => g.member_key === k).map((g) => ({ ...g, size: g.men, vs: [], at: +new Date(g.done_at) })).sort((a, b) => a.at - b.at);
  return MATCHES.filter((m) => m.winner && [m.a, m.a2, m.b, m.b2].includes(k) && (kind === 'all' || +kind === (m.a2 ? 2 : 1))).map((m) => {
    if (!GM.has(m.id)) { const by = {}; let s = begin(m.size); for (const t of m.moves) { const x = team(m, s.up)[m.a2 ? s.man : 0]; if (!isRerack(t)) { const b = (by[x] ??= [0, 0]); b[1]++; if (t[4] >= 0) b[0]++; } s = step(s, t[4]); } GM.set(m.id, by); }
    const side = k === m.a || k === m.a2 ? 'a' : 'b', [made, shot] = GM.get(m.id)[k] ?? [0, 0]; return { id: m.id, won: m.winner === side, size: m.a2 ? 2 : 1, vs: team(m, other(side)), at: +new Date(m.ended_at ?? m.last_at), ot: m.ot, made, shot };
  }).sort((a, b) => a.at - b.at);
}
const KINDS = [['all', 'All'], ['1', '1 on 1'], ['2', '2 on 2'], ['cpu', 'CPU']]; let kind = 'all', opened = null;
const ARR = '<svg class="ws-arr" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z"/></svg>';
function numbers(k) {
  const g = games(k), c = games(k, 'cpu'), s = sum(g), extra = sum(g.filter((x) => x.ot)), lv = Object.keys(SET.levels).map((l) => [l, sum(c.filter((x) => x.level === l))]).filter(([, x]) => x.n), one = sum(g.filter((x) => x.size === 1)), two = sum(g.filter((x) => x.size === 2)), made = [...g, ...c].reduce((q, x) => q + x.made, 0), shot = [...g, ...c].reduce((q, x) => q + x.shot, 0), vs = {};
  for (const x of g) for (const o of x.vs) (vs[o] ??= []).push(x); const him = Object.entries(vs).map(([o, l]) => [o, sum(l)]).sort((a, b) => b[1].n - a[1].n || b[1].w - a[1].w);
  const tile = (h, v, n) => `<div><small>${h}</small><b>${v}</b><small>${n}</small></div>`, p = (x) => (x.n ? `${x.pct}% won` : 'None yet');
  return `<div class="ws-nums">${tile('1 on 1', wl(one), p(one))}${tile('2 on 2', wl(two), p(two))}${tile('Vs the CPU', wl(sum(c)), lv.map(([l, x]) => `${l} ${wl(x)}`).join('<br>') || 'None yet')}${tile('Best streak', s.best, s.best === 1 ? 'win' : 'wins in a row')}${tile('Shooting', shot ? Math.round(made / shot * 100) + '%' : '–', shot ? `${made} of ${shot}` : 'None yet')}${tile('Overtime', wl(extra), p(extra))}</div>${him.length ? `<h3>Head to head</h3><div class="ws-h2h">${him.map(([o, x]) => `<span><span class="ws-who">${pFace(o, face(o))}${pName(o, `<b>${esc(name(o))}</b>`)}</span><b>${wl(x)}</b></span>`).join('')}</div>` : ''}`;
}
function records() {
  if (!ME) return `<div class="ws-pre ws-box"><div><h2>Records</h2><p>Log in to see who’s winning.</p></div>${login}</div>`;
  const s = sum(games(ME.key)), l = GUYS.map((g) => ({ who: g.key, ...sum(games(g.key, kind)) })).filter((x) => x.n).sort((a, b) => b.w - a.w || a.l - b.l || name(a.who).localeCompare(name(b.who)));
  return `<div class="ws-box"><div class="ws-mine">${face(ME.key)}<div><h2>Your record</h2><p>${s.n ? streak(s.run) : 'No matches finished yet.'}</p></div><strong>${wl(s)}</strong></div>${numbers(ME.key)}</div>
    <div class="ws-box ws-stand"><div class="ws-bh"><h2>League records</h2><span>${kind === 'cpu' ? 'Vs the computer' : 'Matches won'}</span></div>${seg(KINDS, kind, 'data-kind')}
    ${l.length ? `<div class="ws-rh"><i></i><i>W-L</i><i>Win %</i><i>Streak</i></div>${l.map((x, i) => `<div class="ws-rr${x.who === ME.key ? ' me' : ''}"><button type="button" data-rec="${x.who}" aria-expanded="${opened === x.who}"><em>${place(l, i, wl)}</em><span class="ws-who">${face(x.who)}<b>${esc(name(x.who))}</b></span><b>${wl(x)}</b><i>${x.pct}</i><i>${x.run > 0 ? 'W' : 'L'}${Math.abs(x.run)}</i>${ARR}</button>${opened === x.who ? `<div class="ws-in">${numbers(x.who)}</div>` : ''}</div>`).join('')}` : `<p class="ws-note">${kind === 'cpu' ? 'Nobody has finished a game against the computer yet.' : 'No matches finished yet. Somebody has to go first.'}</p>`}</div>`;
}
const line = (m) => { const me = sideOfMe(m), x = me ?? m.winner ?? 'a', y = other(x), n = (k) => (k === 'a' ? m.na : m.nb), up = !!ME && m.due === ME.key, w = me && m.a2 ? team(m, me).find((k) => k !== ME.key) : null;
  return `<button type="button" class="ws-m${up ? ' up' : ''}" data-m="${m.id}"><u>${(me ? team(m, y) : [team(m, x)[0], team(m, y)[0]]).map(face).join('')}</u><span><b>${me ? `vs ${and(team(m, y))}` : `${and(team(m, x))} vs ${and(team(m, y))}`}</b><small>${w ? `With ${esc(name(w))}, ` : ''}${m.winner ? (me ? `${w ? 'you' : 'You'} ${m.winner === me ? 'won' : 'lost'}` : `${and([team(m, m.winner)[0]])} won`) + (m.status === 'forfeit' ? ' by forfeit' : n(m.winner) ? `, ${cups(n(m.winner))} left` : '') + (m.ot ? ', overtime' : '') : `${me ? (w ? 'you have ' : 'You have ') : ''}${n(x)} cup${n(x) === 1 ? '' : 's'}${me ? `, ${team(m, y)[1] ? 'they have' : 'he has'.replace('he has', esc(name(team(m, y)[0])) + ' has')} ${n(y)}` : ` to ${n(y)}`}`}</small></span><em>${up ? 'Shoot' : m.winner ? 'See it' : me ? 'Waiting' : 'Watch'}</em></button>`; };
const racks = () => `<div class="ws-set lvl"><span>Cups a side</span>${seg(SET.racks.map((n) => [String(n), String(n)]), String(rack), 'data-cups')}</div>`;
const sizes = () => seg([['1', '1 on 1'], ['2', '2 on 2']], String(size), 'data-size');
function here() {
  sit(); const opt = (v) => GUYS.map((g) => `<option value="${g.key}"${g.key === v ? ' selected' : ''}>${esc(name(g.key))}</option>`).join(''), old = saved(), l = seats(), bots = l.filter((i) => H.cpu[i]).length, men = l.length - bots;
  const seat = (i) => `<div class="ws-seat"><label>${face(H.who[i])}<select data-seat="${i}" aria-label="Player">${opt(H.who[i])}</select></label><div class="ws-seg sm" style="--n:2;--i:${H.cpu[i] ? 1 : 0}"><button type="button" data-cpu="${i}:0" aria-pressed="${!H.cpu[i]}">Guy</button><button type="button" data-cpu="${i}:1" aria-pressed="${H.cpu[i]}">CPU</button></div></div>`, side = (a) => `<div class="ws-side">${l.filter((i) => (a ? i < 2 : i > 1)).map(seat).join('')}</div>`;
  let s = null; if (old) { s = begin(old.size); for (const t of old.t) s = step(s, t[4]); } const n = (k) => old[k].map((x) => esc(name(x))).join(' and ');
  return `${old ? `<div class="ws-pre ws-box"><div><h2>Game going</h2><p>${n('a')} vs ${n('b')}, ${s.n.a} cups to ${s.n.b}${s.ot ? ' in overtime' : ''}.</p></div><button class="ws-go" type="button" data-old>Pick it back up</button></div>` : ''}
    <div class="ws-box ws-new"><div class="ws-bh"><h2>New game</h2>${sizes()}</div><div class="ws-two">${side(1)}<i>vs</i>${side(0)}</div>
    ${racks()}${bots ? `<div class="ws-set lvl"><span>The computer is</span>${seg(Object.keys(SET.levels).map((x) => [x, x]), H.level, 'data-lvl')}</div>` : ''}
    <div class="ws-set"><p>${!men ? 'One of you has to be a guy, not the computer.' : men === 1 ? 'Two balls a turn. Both in, you get them back.' : 'Shoot your two, then pass the phone.'}</p><button class="ws-go" type="button" data-here${men ? '' : ' disabled'}>Play</button></div></div>`;
}
function online() {
  if (!ME) return `<div class="ws-pre ws-box"><div><h2>Play somebody</h2><p>Log in to take on anyone in the league, everybody on his own phone.</p></div>${login}</div>`;
  const own = MATCHES.filter(sideOfMe), live = own.filter((m) => m.status === 'live').sort((a, b) => (b.due === ME.key) - (a.due === ME.key)), rest = MATCHES.filter((m) => m.status === 'live' && !own.includes(m)), done = MATCHES.filter((m) => m.status !== 'live');
  const need = size === 2 ? 3 : 1, tag = (k) => { const i = picks.indexOf(k); return i < 0 ? '' : `<small>${size === 2 && !i ? 'With you' : 'Against you'}</small>`; }, full = picks.filter(Boolean).length === need;
  const ask = full ? (size === 1 && live.some((m) => !m.a2 && team(m, other(sideOfMe(m)))[0] === picks[0]) ? 'Open your match' : size === 1 ? `Challenge ${esc(name(picks[0]))}` : 'Start the match') : size === 1 ? 'Pick someone' : !picks[0] ? 'Pick your partner' : 'Pick who you’re against';
  return `${live.length ? box('Your matches', '', `<div class="ws-ms">${live.map(line).join('')}</div>`) : ''}
    <div class="ws-box ws-new"><div class="ws-bh"><h2>New match</h2>${sizes()}</div><p class="ws-sub">${size === 2 ? 'Pick your partner, then the two you’re against.' : 'Everybody on his own phone, live or whenever he gets to it.'}</p><div class="ws-guys">${GUYS.filter((g) => g.key !== ME.key).map((g) => `<button type="button" data-g="${g.key}" class="${size === 2 && picks[0] === g.key ? '' : 'vs'}" aria-pressed="${picks.includes(g.key)}">${face(g.key)}<b>${esc(name(g.key))}</b>${tag(g.key)}</button>`).join('')}</div>
    ${racks()}<div class="ws-set"><p>You shoot first.</p><button class="ws-go" type="button" data-chal${full ? '' : ' disabled'}>${ask}</button></div></div>
    ${rest.length || done.length ? `<div class="ws-boards">${rest.length ? box('Going on now', 'Tap to watch', `<div class="ws-ms">${rest.map(line).join('')}</div>`) : ''}${done.length ? box('Finished', '', `<div class="ws-ms">${done.slice(0, 8).map(line).join('')}</div>`) : ''}</div>` : ''}`;
}
const TABS = ['here', 'online', 'records'];
function home(t = tab, still) {
  tab = t; run++; F.stop(); O = null; busy = false; if (!still) { const h = t === 'here' ? '' : '#' + t; if (location.hash !== h) history.replaceState(null, '', location.pathname + location.search + h); }
  const tabs = $('#bpTabs'); tabs.style.setProperty('--i', TABS.indexOf(t)); [...tabs.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === t));
  $('#bpHome').innerHTML = t === 'here' ? here() : t === 'records' ? records() : online(); show('home');
}
async function challenge(opp, opp2 = null, mate = null, cups = rack) {
  if (DEMO) return openMatch(merge({ id: 100 + MATCHES.length, a: ME.key, a2: mate, b: opp, b2: opp2, size: cups, moves: [], na: cups, nb: cups, ot: 0, due: ME.key, status: 'live', winner: null, last_at: new Date().toISOString() }));
  const { data, error } = await sb.rpc('pong_challenge', { opp, opp2, mate, cups }); if (error || !data?.id) return alertIn(err(error)); merge(data); openMatch(MATCHES.find((m) => m.id === data.id));
}
const alertIn = (t) => { if (O) say(esc(t)); else { let p = $('#bpHome .ws-err'); if (!p) { p = document.createElement('p'); p.className = 'ws-err'; p.setAttribute('role', 'alert'); $('#bpHome .ws-new').append(p); } p.textContent = t; } };

if ($('#bpTabs')) {
  const SND = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/>${on ? '<path d="M15.500 9q2 3 0 6M18.300 6.500q3.700 5.500 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
  const paintSnd = () => { $('#bpSnd').innerHTML = SND(sound.on); $('#bpSnd').setAttribute('aria-pressed', sound.on); }; paintSnd(); sound.listen(); startBoom(root, F);
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) home(d.tab); else if ('stoop' in d) parent.S4Shell.close(); else if (b.id === 'bpBack') home(O?.kind === 'match' ? 'online' : 'here'); else if (b.id === 'bpSnd') { sound.setOn(!sound.on); paintSnd(); }
    else if (d.m) openMatch(MATCHES.find((m) => m.id === +d.m));
    else if (d.g) { const n = size === 2 ? 3 : 1, i = picks.indexOf(d.g); if (i >= 0) picks[i] = null; else if (n === 1) picks = [d.g]; else { let j = 0; while (picks[j] && j < n - 1) j++; picks[j] = d.g; } home(); }
    else if (d.cups) { rack = +d.cups; store.set('cups', rack); home(); }
    else if (d.size) { size = +d.size; picks = picks.filter(Boolean).slice(0, size === 2 ? 3 : 1); store.set('men', size); home(); }
    else if (d.cpu) { const [i, v] = d.cpu.split(':'); H.cpu[i] = v === '1'; store.set('seats', H); home(); } else if (d.lvl) { H.level = d.lvl; store.set('seats', H); home(); }
    else if (d.kind) { kind = d.kind; keepPlace(() => home('records', true)); } else if (d.rec) { opened = opened === d.rec ? null : d.rec; keepPlace(() => home('records', true)); }
    else if ('old' in d) startHere(saved()); else if ('here' in d) { if (O?.kind === 'here') open({ kind: 'here', a: O.a, b: O.b, cpu: O.cpu, level: O.level, size: O.size, id: uid(), t: [] }); else startHere(); }
    else if ('chal' in d) { b.disabled = true; await (size === 2 ? challenge(picks[1], picks[2], picks[0]) : challenge(picks[0])); b.disabled = false; }
    else if ('ready' in d) { $('#bpOver').hidden = true; status(); }
    else if ('rack' in d) { if (canThrow() && canRerack(W.s)) go(rerack(d.rack === '1')); }
    else if ('again' in d) { b.disabled = true; const k = sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] }); await challenge(O[other(k)][0], O[other(k)][1] ?? null, O[k].find((x) => x !== ME.key) ?? null, O.size); b.disabled = false; }
    else if ('watch' in d) { const m = MATCHES.find((x) => x.id === O.id); if (m) openMatch(m, true); }
    else if ('skip' in d) { run++; F.stop(); busy = false; replay(O.t.length); V = stand(W.s); MOOD = null; paint(false); status(); next(); }
    else if ('nudge' in d) { b.disabled = true; const { error } = DEMO ? {} : await sb.rpc('pong_nudge', { mid: O.id }); b.textContent = error ? 'One a day' : 'Nudged'; }
    else if ('off' in d) say(`Call off this match? It goes away for both of you, no win or loss.`, '<button class="ws-sm" type="button" data-keep>Keep it</button><button class="ws-sm sure" type="button" data-offyes>Call it off</button>');      // asks in words (owner, Jan 2027: "Tap again" on the button looked like nothing had happened)
    else if ('keep' in d) status();
    else if ('offyes' in d) { const id = O.id; b.disabled = true; const { error } = DEMO ? {} : await sb.rpc('pong_cancel', { mid: id }); if (error) { if (O?.id === id) say(esc(err(error))); return; } store.set('m:' + id, null); MATCHES = MATCHES.filter((m) => m.id !== id); if (!O || O.id === id) { home('online'); $('#bpHome').insertAdjacentHTML('afterbegin', '<p class="ws-off" role="status">That match is called off.</p>'); } }
  });
  root.addEventListener('change', (e) => { const i = e.target.dataset?.seat; if (i == null) return; const o = H.who.indexOf(e.target.value); if (o >= 0) H.who[o] = H.who[i]; H.who[i] = e.target.value; store.set('seats', H); home('here'); });
  new ResizeObserver(() => { if (root.dataset.view === 'play') F.size(); }).observe($('#bpYard'));
  const byHash = () => { const m = /^#m-(\d+)$/.exec(location.hash); if (m) { if (O?.kind === 'match' && O.id === +m[1]) return true; const x = MATCHES.find((y) => y.id === +m[1]); if (x) { openMatch(x); return true; } } return false; };
  const route = () => { if (byHash()) return; const t = location.hash.slice(1); home(TABS.includes(t) ? t : /^m-/.test(t) ? 'online' : 'here'); };
  addEventListener('popstate', route); addEventListener('hashchange', (e) => { if (e.isTrusted && root.dataset.view !== 'load') byHash(); });
  const took = (m) => { merge(m); if (O?.kind === 'match' && O.id === m.id) { const x = MATCHES.find((y) => y.id === m.id); if (x.moves.length > O.t.length) O.t = [...x.moves]; O.status = x.status; if (x.status === 'forfeit') { O.live = false; O.winner = x.winner; } if (over) return; store.set('seen:' + m.id, O.t.length); pump(); } else if (!O && tab !== 'here' && root.dataset.view === 'home') keepPlace(() => home(tab, true)); };
  let last = Date.now();
  const again = async () => { if (!ME || DEMO || Date.now() - last < 4000) return; last = Date.now(); const { data } = await sb.from('pong_matches').select('*').order('last_at', { ascending: false }).limit(50); (data || []).forEach((m) => { const x = MATCHES.find((y) => y.id === m.id); if (!x || x.moves.length !== m.moves.length || x.status !== m.status) took(m); }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
  (async () => {
    ME = DEMO ? { key: 'schilling' } : await currentMember().catch(() => null); await load().catch(() => {});
    if (ME && !DEMO) sb.channel('pong').on('postgres_changes', { event: '*', schema: 'public', table: 'pong_matches' }, ({ eventType, new: n, old }) => { if (eventType === 'DELETE') { MATCHES = MATCHES.filter((m) => m.id !== old.id); if (O?.kind === 'match' && O.id === old.id) home('online'); } else if (n?.moves) took(n); else { last = 0; again(); } }).subscribe();
    // from The Stoop's buttons: ?vs=cpu = one on one with the computer, ?vs=2 = two on two online
    const vs = Q.get('vs'); if (vs) { size = vs === '2' ? 2 : 1; if (vs === 'cpu') { sit(); if (ME && H.who[0] !== ME.key) { const i = H.who.indexOf(ME.key); if (i > 0) H.who[i] = H.who[0]; H.who[0] = ME.key; } H.cpu[0] = false; H.cpu[2] = true; } history.replaceState(null, '', location.pathname + location.hash); }
    if (['match', 'red', 'last', 'three', 'call', 'talk'].includes(Q.get('demo'))) openMatch(MATCHES[0]); else if (Q.get('demo') === 'call2') openMatch(MATCHES[1]); else route();
    startTalk(Q.get('demo') === 'talk' && [['coyne', 'You’re leaving that last cup up all night'], ['schilling', 'Balls back. Watch']]);
    if (SET.call && ME && (!DEMO || /^(call|talk)/.test(Q.get('demo')))) import('./washers-call.js').then(async ({ startCall }) => {
      CALL = await startCall({ sb, me: ME.key, root, el: $('#bpCall'), name, demo: DEMO, men: MEN, title: SET.name, where: () => { const on = O?.kind === 'match', who = on ? [...O.a, ...O.b] : [], seat = who.includes(ME.key); return { on, who, seat, play: root.dataset.view === 'play' && (!on || seat), pal: on ? O[other(V)] : null }; } }); CALL.tick();
    }).catch((e) => console.warn('call', e));
  })();
}
$('.ws-ib').addEventListener('click', (e) => { const h = $('#bpHow'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', !h.hidden); });
