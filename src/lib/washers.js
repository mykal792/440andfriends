// Washers (/washers/), the page. Rules + flight: washers-core.js, the picture: washers-field.js, sounds: washers-sound.js.
// A match is a list of tosses. The page shows them one at a time (`shown`), whoever tossed them: his own as he flicks, the other man's flown again
// when they come in, so a match looks the same live or two days later. A toss is sent the moment it leaves the finger, so a refresh can't take it back.
// ?demo = made-up scores + matches, nothing saved (=match opens one).
import { yardDark } from './yard-night.js';
import { startBoom } from './yard-boom.js';
import { sb, currentMember } from './supabase.js';
import { pFace, pName } from './profile-link.js';
import { keepPlace } from './keep-place.js';
import { WASHERS as SET, STOOP } from '../data/league.js';
import { grabs } from './flick-grab.js';
import { TABLE_TALK } from '../data/league.js';
import { tableTalk } from './table-talk.js';
import { lineFor } from '../data/washers-lines.js';
import { PER, OT, toss, fly, missed, tally, other } from './washers-core.js';
import { field, WALK } from './washers-field.js';
import * as sound from './washers-sound.js';
import { games, sum, wl, run as streak } from './washers-records.js';

const root = document.getElementById('ws'), $ = (s) => root.querySelector(s), BASE = root.dataset.base, GUYS = JSON.parse(root.dataset.guys);
const Q = new URLSearchParams(location.search), DEMO = Q.has('demo'), CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ws-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem('ws-' + k) : localStorage.setItem('ws-' + k, JSON.stringify(v)); } catch {} } };
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), any = (l) => l[Math.floor(Math.random() * l.length)];
const NAMES = Object.fromEntries(GUYS.map((g) => [g.key, g.name]));
const name = (k) => { const n = (NAMES[k] || k).toLowerCase(); return n[0].toUpperCase() + n.slice(1); };
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" onerror="this.style.visibility='hidden'">`;
const who = (k) => `<span class="ws-who">${pFace(k, face(k))}${pName(k, `<b>${esc(name(k))}</b>`)}</span>`;
const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;

let CALL = null;      // voice + video, online matches only (washers-call.js)
let ME = null, ROUNDS = [], MATCHES = [], CPU = [], tab = 'solo', size = store.get('men', 2), picks = [];
const and = (l) => l.map((k) => (k === ME?.key ? 'You' : esc(name(k)))).join(' and ');
const team = (m, k) => (k === 'a' ? [m.a, m.a2] : [m.b, m.b2]).filter(Boolean), sideOfMe = (m) => (!ME ? null : team(m, 'a').includes(ME.key) ? 'a' : team(m, 'b').includes(ME.key) ? 'b' : null);
const F = field($('#wsCv'), root.dataset.house, root.dataset.wood, root.dataset.props);
const sky = () => { const n = +yardDark().toFixed(2); if (n !== sky.was) { sky.was = n; F.set({ night: n }); } }; setInterval(sky, 60000); setTimeout(sky);      // the Stoop's own sky when it was opened from there
const show = (v) => { root.dataset.view = v; root.classList.toggle('net', v === 'play' && O?.kind === 'match'); if (v === 'play') F.size(); CALL?.tick(); };
// what's typed under an online match pops up by his face in the score bar (table-talk.js); the words go in the washers side of the Stoop's chat. ?demo=talk
function startTalk(demo) {
  const row = document.getElementById('ttRow'); if (!row || !ME || !TABLE_TALK.on) return;
  const t = tableTalk({ stage: $('#wsPlay'), row, me: ME.key, name, face, say: DEMO ? async () => null : null, always: true, still: true, heavy: '.ws-bar strong,.ws-bar p,.ws-pal.talk p', light: '.ws-f',
    seat: (k) => { const el = $(`.ws-bar [data-f="${CSS.escape(k)}"]`); return el && { el }; } });
  if (demo) demo.forEach(([k, x], i) => setTimeout(() => t.pop(k, x), 900 + i * 600));
}
const err = (e) => String(e?.message || 'No signal. Try again.').replace(/^.*?: /, '');

/* ---------- saving ---------- */
const soloKey = () => 'solo:' + (ME?.key ?? 'guest');
async function sendSolo(r) {
  if (!ME || DEMO) return;
  const left = store.get('unsent', []).filter((x) => x.id !== r.id); store.set('unsent', [...left, { ...r, who: ME.key }]);
  const { data, error } = await sb.rpc('washer_solo', { i: r.id, t: r.t }); if (error || !data?.id) return;
  store.set('unsent', store.get('unsent', []).filter((x) => x.id !== r.id)); if (!ROUNDS.some((x) => x.id === r.id)) ROUNDS.push(data);
}
// a finished game against the computer (migration 101)
async function sendCpu(g) {
  if (!ME) return; if (!CPU.some((x) => x.id === g.id)) CPU.push({ ...g, member_key: ME.key, won: g.us > g.them, done_at: new Date().toISOString() });
  if (DEMO) return; store.set('unsentc', [...store.get('unsentc', []).filter((x) => x.id !== g.id), { ...g, who: ME.key }]);
  const { data, error } = await sb.rpc('washer_cpu_save', { i: g.id, lv: g.level, sz: g.size, us: g.us, them: g.them });
  if ((!error && data?.id) || error?.code === 'P0001') store.set('unsentc', store.get('unsentc', []).filter((x) => x.id !== g.id));
}
const merge = (m) => { const i = MATCHES.findIndex((x) => x.id === m.id); if (i < 0) MATCHES.unshift(m); else if (m.tosses.length >= MATCHES[i].tosses.length) MATCHES[i] = m; return m; };
// the tosses of a match not on the server yet go up one by one, in order
let sending = null;
const push = (id) => (sending ??= (async () => {
  for (let miss = 0; ;) {
    const mine = store.get('m:' + id, null), at = MATCHES.find((m) => m.id === id)?.tosses.length ?? 0;
    if (!mine || mine.length <= at) { store.set('m:' + id, null); trouble(''); return; }
    const { data, error } = await sb.rpc('washer_toss', { mid: id, n: at, t: mine[at] });
    if (data?.id) { miss = 0; merge(data); continue; }
    if (error?.code === 'P0001') { store.set('m:' + id, null); trouble(err(error)); return; }   // the database said no
    trouble('No signal. Your toss is saved here and goes through when you’re back.'); await wait(Math.min(15000, 1500 * ++miss));
  }
})().finally(() => { sending = null; if (store.get('m:' + id, null)) push(id); }));
async function load() {
  if (DEMO) { demo(); return; }
  if (!ME) return;
  const all = async (t, by) => { const got = []; for (let at = 0; ; at += 1000) { const { data, error } = await sb.from(t).select('*').order(by, { ascending: false }).range(at, at + 999); if (error) return null; got.push(...data); if (data.length < 1000) return got; } };
  const [r, m, c] = await Promise.all([all('washer_rounds', 'done_at'), all('washer_matches', 'last_at'), all('washer_cpu', 'done_at')]);
  if (r) ROUNDS = r; if (m) MATCHES = m; if (c) CPU = c;
  for (const x of store.get('unsentc', [])) if (x.who === ME.key) sendCpu(x);
  for (const x of store.get('unsent', [])) if (x.who === ME.key) sendSolo(x);
  for (const x of MATCHES) if (store.get('m:' + x.id, null)) push(x.id);
}
function demo() {
  const keys = GUYS.map((g) => g.key).filter((k) => k !== 'schilling'), one = (s) => { const t = toss(1 + (Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.6); return [...t, fly(t).points]; };
  keys.slice(0, 7).concat('schilling').forEach((k, i) => { for (let j = 0; j < 2 + (i % 3); j++) { const t = Array.from({ length: 10 }, () => one(0.3 + i * 0.08)); ROUNDS.push({ id: uuid(), member_key: k, tosses: t, total: t.reduce((s, x) => s + x[3], 0), cans: t.filter((x) => x[3] === 3).length }); } });
  const mk = (id, A, B, n) => { const T = []; let s = tally([]); while (!s.over && T.length < n) { T.push(one(0.45)); s = tally(T.map((x) => x[3])); } const m = { id, a: A[0], a2: A[1] ?? null, b: B[0], b2: B[1] ?? null, target: 21, tosses: T, sa: s.a, sb: s.b, oa: s.ot?.a ?? null, ob: s.ot?.b ?? null, status: s.over ? 'done' : 'live', winner: s.winner, last_at: new Date(Date.now() - id * 36e5).toISOString() }; m.due = s.due ? team(m, s.due)[A[1] ? s.man : 0] : null; MATCHES.push(m); };
  mk(1, ['coyne'], ['schilling'], 12); mk(2, ['schilling', 'greg'], ['scotty', 'cam'], 4); mk(3, ['garrett'], ['hayden'], 9); mk(4, ['scarpitti'], ['schilling'], 199); mk(5, ['schilling', 'coyne'], ['graham', 'anthony'], 199); mk(6, ['coyne'], ['gangus'], 199); mk(7, ['anthony', 'greg'], ['garrett', 'hayden'], 199);
  [['schilling', 'greg'], ['garrett', 'schilling'], ['schilling', 'scarpitti'], ['coyne', 'garrett'], ['graham', 'schilling'], ['cam', 'coyne'], ['scotty', 'anthony'], ['gangus', 'schilling'], ['schilling', 'coyne']].forEach(([x, y], i) => mk(8 + i, [x], [y], 199));
  for (let i = 0; i < 16; i++) CPU.push({ id: uuid(), member_key: ['schilling', 'schilling', 'coyne', 'greg'][i % 4], level: ['Good', 'Easy', 'Tough'][i % 3], size: 1, won: i % 5 > 1, us: 21, them: 14, done_at: new Date(Date.now() - i * 5e6).toISOString() });
}

/* ---------- a game ----------
   O = the one on screen: { kind: 'solo' | 'match' (online) | 'here' (this phone), t: tosses, id }. A match has its sides, one or two men each: O.a, O.b = [key, key].
   'here' also has cpu = the keys the computer plays, level.
   shown = how many of its tosses have been seen */
let O = null, shown = 0, busy = false, run = 0, pal = null, over = false;
const pt = (n = shown) => O.t.slice(0, n).map((x) => x[3]);
const now = (n = shown) => tally(pt(n), O.target);
const up = (s) => (s.due ? O[s.due][O.a[1] ? s.man : 0] : null);                                           // the man tossing
const solo = () => O.kind === 'solo', cpu = (k) => !!k && O.kind === 'here' && O.cpu.includes(k);
const color = (i) => (solo() || now(i).due === 'a' ? 'mint' : 'orange');
const from = (n) => (solo() ? Math.floor(n / 5) * 5 : now(n).start);                                       // where this box's washers start (solo: five at each box)
const boxAt = (n) => ((solo() ? Math.floor(n / 5) % 2 : now(n).man) ? 'white' : 'navy');                   // you go back and forth between the two
let LIE = [];
function lay(n, keep) { const a = keep ? Math.max(0, from(n - 1)) : from(n); LIE = []; for (let i = a; i < n; i++) LIE.push({ ...fly(O.t[i], LIE).end, c: color(i) }); F.set({ lying: LIE, box: boxAt(keep && n ? n - 1 : n) }); }
const myTurn = () => (solo() ? shown < SET.solo : O.kind === 'here' ? !now().over && !cpu(up(now())) : O.live !== false && !!ME && up(now()) === ME.key && shown === O.t.length);
const canToss = () => O && !busy && !over && $('#wsOver').hidden && myTurn();

function bar() {
  if (solo()) {
    const p = pt(), n = p.length;
    $('#wsBar').className = 'ws-bar solo'; $('#wsBar').innerHTML = `<b>${Math.min(n + 1, SET.solo)} of ${SET.solo}</b><span>${Array.from({ length: SET.solo }, (_, i) => `<i class="${i < n ? 'p' + p[i] : i === n ? 'now' : ''}">${i < n && p[i] ? p[i] : ''}</i>`).join('')}</span><b>${pts(p.reduce((s, x) => s + x, 0))}</b>`; return;
  }
  const s = now(), p = pt(), was = !s.over && shown && shown === s.start && LIE.length ? 1 : 0, at = s.starts.at(-1 - was), rd = s.round - was, now2 = up(s), sc = s.ot && !(was && s.otk === s.round) ? s.ot : s;     // a finished round stays up until the next one starts
  const man = (k) => { const l = O[k], mine = Array.from({ length: PER * 2 }, (_, j) => j).filter((j) => s.has(rd, j) === k).map((j) => at + j); return `<div class="${k}${s.due === k && !over ? ' up' : ''}${l[1] ? ' pair' : ''}"><em>${l.map((x) => `<div class="ws-f pk-seat" data-f="${esc(x)}"><div class="pk-face">${face(x)}</div></div>`).join('')}</em><p>${l.map((x) => `<b${l[1] && now2 && x !== now2 ? ' class="off"' : ''}>${esc(name(x))}</b>`).join('')}<span>${mine.map((i) => `<i class="${i < shown ? 'p' + p[i] : ''}">${i < shown && p[i] ? p[i] : ''}</i>`).join('')}</span></p><strong>${sc[k]}</strong></div>`; };
  $('#wsBar').className = 'ws-bar two'; $('#wsBar').innerHTML = `${man('a')}<small>${sc === s ? `To<br>${O.target}` : `<b>OT</b><br>to ${OT}`}</small>${man('b')}`; CALL?.faces();
}
const say = (h, btns = '') => { $('#wsMsg').innerHTML = `<p>${h}</p>${btns ? `<div>${btns}</div>` : ''}`; };
let bad = ''; const trouble = (t) => { if (t !== bad && O?.kind === 'match') { bad = t; if (t) say(esc(t)); else if (!busy) status(); } };
function pop(t, cls = '') { const p = $('#wsPop'); p.className = 'ws-pop'; void p.offsetWidth; p.innerHTML = t; p.className = `ws-pop go ${cls}`; }

// whoever isn't tossing stands by the box and has something to say: a smirk for a miss, a straight face for one in the box, a frown for the can
const MOODS = ['smile', 'flat', 'frown'], ready = new Map(); let hush = 0;
const moods = (k) => { if (!ready.has(k)) ready.set(k, MOODS.map((m) => { const im = new Image(); im.src = `${BASE}/faces/yard/${k}-${m}.svg`; return im; })); };
function stand(k, line = '', mood = '') {
  const el = $('#wsPal'); if (!line && k === pal && Date.now() < hush) return follow();      // he gets to finish what he's saying
  pal = k; el.hidden = !k; if (!k) return void CALL?.faces(); moods(k); el.dataset.mood = mood;
  const src = mood ? `${BASE}/faces/yard/${k}-${mood}.svg` : `${BASE}/couch/${k}.svg`, im = el.querySelector('img'); if (!im.src.endsWith(src)) im.src = src;
  if (line) el.querySelector('p').textContent = line; el.classList.toggle('talk', !!line); follow(); CALL?.faces();
  if (line) { const until = hush = Date.now() + read(line); setTimeout(() => { if (hush === until) { hush = 0; if (pal === k) stand(k); } }, read(line)); }
}
const read = (t) => 1300 + t.length * 35;
// what he says to toss i, worked out from every toss before it, so it's the same on every phone
const SEED = () => String(O.id ?? O.seed ?? (O.seed = Math.random()));
function words(i, way) {
  const l = (O.said ??= []); l[i] = way;
  return lineFor(Array.from({ length: i + 1 }, (_, j) => [heckler(j), solo() ? ME?.key : up(now(j)), O.t[j][3] || (l[j] ??= missed(fly(O.t[j], []).end))]), SEED());
}
// he's drawn once at his biggest and only scaled from there, in the same frame as the yard behind him, so he zooms with the box (owner, Dec 2026: he jumped from small to big)
const follow = () => {
  if (!pal) return; const [px, y, s] = F.pos(innerWidth > 760 ? 2.0 : 1.32, 0, 1.25), w = s * 1.25, W = $('#wsYard').clientWidth, el = $('#wsPal'), x = Math.min(px, W - w * 0.42), big = Math.ceil(F.near(1.25) * 1.25), css = (k, v) => el.style.getPropertyValue(k) !== v && el.style.setProperty(k, v);
  css('--big', big + 'px'); css('--s', (w / big).toFixed(4)); css('--h', (w * 104.56 / 97.89).toFixed(1) + 'px'); css('--half', (w / 2).toFixed(1) + 'px'); css('--out', Math.max(0, x + w / 2 - W + 8).toFixed(1) + 'px');
  el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
};

// who stands by the box: one on one the other man, two on two the one of theirs waiting to toss back
const heckler = (i) => { if (solo()) return O.pal; const s = now(i), l = O[other(s.due ?? s.winner)]; return l[1] ? l[1 - s.man] : l[0]; };

async function throwOne(i, quick) {
  const me = ++run, t = O.t[i], r = fly(t, LIE), cans = LIE.filter((w) => w.zone === 'can').length, p = t[3], k = heckler(i);
  busy = true; $('#wsHint').hidden = true; hush = 0; stand(k); F.set({ hand: null, lying: LIE, box: boxAt(i) });
  let tins = 0; const at = r.hits.findIndex(([h]) => h === 'tin');
  await F.fly(r, color(i), { quick, onFrame: follow, onHit: (h, s, v) => { if (h === 'grass' && r.path[Math.min(r.path.length - 1, Math.round(s * 60))][2] < WALK) h = 'walk'; sound.play(h, h === 'tin' ? Math.max(0.55, v) : v, h === 'tin' && p === 3 && ++tins > (r.hits[at]?.[2] > 0.9 ? 0 : 1) ? cans : 0); if (h === 'tin' && v > 0.5) navigator.vibrate?.(18); } });
  if (me !== run) return false;
  LIE = [...LIE, { ...r.end, c: color(i) }]; shown = i + 1; bar();
  const way = missed(r.end); pop(p === 3 ? '+3<small>Tinker!</small>' : p ? '+1<small>In the box</small>' : `${way}`, p === 3 ? 'can' : p ? 'box' : 'no');
  if (p === 3) sound.cheer('wow'); const line = words(i, way); stand(k, line, p === 3 ? 'frown' : p ? 'flat' : 'smile');
  await wait(quick ? 650 : solo() || heckler(shown) === k ? 1150 : read(line)); if (me !== run) return false;      // another man steps in: this one finishes first
  await F.rest(follow); busy = false; return me === run;
}
// shows every toss not seen yet, then says whose turn it is
async function pump() {
  if (busy || !O) return; const o = O;
  while (O === o && shown < O.t.length) {
    if (shown && shown === from(shown) && LIE.length) await round(); if (O !== o) return; status();
    const s = solo() ? null : now(), bot = s && cpu(up(s)); if (!(await throwOne(shown, O.t.length - shown > 6 || bot))) return;
  }
  if (O === o) await next();
}
async function fresh() { if (!LIE.length) return; await wait(250); LIE = []; F.set({ lying: LIE, box: boxAt(shown) }); bar(); }
// the round is over: pick them up, the next man (or his partner) tosses at the other box
async function round() {
  const o = O; if (!solo()) { const s = now(); if (s.round === s.otk) { pop(`Overtime<small>First to ${OT}</small>`, 'rd ot'); sound.cheer('wow'); await wait(1500); } else if (s.round === s.last) { pop(`Last chance<small>${esc(name(up(s)))} needs ${s.chase}</small>`, 'rd ot'); await wait(1500); } else { pop(`Round ${s.round + 1}`, 'rd'); await wait(900); } if (O !== o) return; }
  await fresh();
}
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
async function next() {
  const o = O, s = solo() ? null : now();
  if (solo()) { if (shown >= SET.solo) return endSolo(); } else if (s.over || (O.live === false && O.winner)) return endMatch(s);
  if (shown && shown === from(shown) && LIE.length) await round();
  if (O !== o) return; const k = s && up(s);
  if (cpu(k)) {
    status(); const me = run, [a, b] = SET.levels[O.level] ?? SET.levels.Good; await wait(400); if (O !== o || me !== run || busy) return;
    const t = toss(1 + gauss() * a, gauss() * b, gauss() * 0.12); O.t = [...O.t, [...t, fly(t, LIE).points]]; keep(); return pump();
  }
  if (O.kind === 'here' && shown) {                          // the phone goes to the next man
    let i = shown - 1; while (i >= 0 && cpu(up(now(i)))) i--; if (i >= 0 && up(now(i)) !== k) { $('#wsOver').innerHTML = `${face(k)}<h2>Pass it to ${esc(name(k))}</h2><button class="ws-go" type="button" data-ready>Ready</button>`; $('#wsOver').hidden = false; }
  }
  status();
}
const saved = () => { const o = store.get('here', null); return o?.alt ? null : o; };       // alt = one from when you and the computer took turns washer by washer: can't be picked up
const keep = () => { if (O.kind === 'here') store.set('here', now(O.t.length).over ? null : { id: O.id, a: O.a, b: O.b, cpu: O.cpu, level: O.level, t: O.t }); };
function status() {
  if (!O || over) return; bar(); const mine = myTurn(); F.set({ hand: mine && !busy ? color(shown) : null });
  $('#wsHint').hidden = !(mine && !busy && !store.get('knows', 0) && $('#wsOver').hidden);
  if (!pal || !busy) stand(O.kind === 'match' && !mine && shown === O.t.length && !now().over ? up(now()) : heckler(shown));
  if (bad) return say(esc(bad));
  if (solo()) { const b = best(); return say(b ? `Your best is ${b}.` : 'Ten washers. Flick each one at the can.'); }
  const s = now(), k = up(s); let left = 0; if (!k) return say('');
  for (let j = shown - s.start; j < PER * 2; j++) left += s.has(s.round, j) === s.due;
  const says = s.chase ? `Last chance: ${pts(s.chase)} for overtime, ${left} washer${left === 1 ? '' : 's'} left` : `${left} washer${left === 1 ? '' : 's'} left this round`;
  if (shown < O.t.length || cpu(k)) return say(`${esc(name(k))} tosses.`, O.t.length - shown > 1 ? '<button class="ws-sm" type="button" data-skip>Skip ahead</button>' : '');
  if (mine) return say(`${O.kind === 'here' && k !== ME?.key && (O.cpu.length < O.a.length * 2 - 1 || ME) ? `${esc(name(k))} is up` : 'You’re up'}. ${says}.`);
  const you = ME && [...O.a, ...O.b].includes(ME.key);
  say(you ? (shown ? `Waiting on ${esc(name(k))}. You’ll get a notice when it’s your turn, or stay and watch.` : `${esc(name(k))} tosses first.`) : `You’re watching. ${esc(name(k))} is up.`, you ? `<button class="ws-sm" type="button" data-nudge>Nudge</button>${shown <= PER && O.a[0] === ME.key ? '<button class="ws-sm" type="button" data-off>Call it off</button>' : ''}` : '');
}
function open(o, at = 0) {
  run++; F.stop(); O = o; shown = at; busy = false; over = false; bad = ''; pal = null; $('#wsOver').hidden = true; $('#wsPop').className = 'ws-pop'; $('#wsBack').textContent = '‹ Back';
  show('play'); lay(shown, shown > 0 && shown === from(shown)); bar(); if (O.kind === 'match') { const h = '#m-' + O.id; if (location.hash !== h) history.pushState(null, '', location.pathname + location.search + h); dispatchEvent(new HashChangeEvent('hashchange')); }
  status(); toTop(); pump();
}
const pinned = () => { let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0); const p = document.querySelector('.s4-pills-stick'); if (p?.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(p).top) || 0) + p.offsetHeight); return b; };
const toTop = () => scrollTo({ top: Math.max(0, $(innerWidth > 760 ? '.ws-top' : '#wsPlay').getBoundingClientRect().top + scrollY - pinned() - 10), behavior: CALM ? 'auto' : 'smooth' });

const homeTop = () => { const t = $('.ws-top').getBoundingClientRect().top - pinned() - 10; if (t < 0) scrollTo({ top: scrollY + t }); };
const openMatch = (m, again) => {
  const t = [...(store.get('m:' + m.id, null) ?? m.tosses)], mine = sideOfMe(m), sides = { a: team(m, 'a'), b: team(m, 'b') }, all = tally(t.map((x) => x[3]), m.target);
  // start where he left off: right after his own last toss, or whatever this device has already shown him; somebody else's: the round going on
  let at = 0; if (!again) { if (mine) all.sides.forEach((k, i) => { if (sides[k][m.a2 ? all.men[i] : 0] === ME.key) at = i + 1; }); at = Math.min(t.length, Math.max(at, store.get('seen:' + m.id, 0))); if (m.status !== 'live') at = t.length; else if (!mine) at = Math.max(at, all.starts.filter((x) => x < t.length).at(-1) ?? 0); }
  open({ kind: 'match', id: m.id, ...sides, target: m.target, t, live: m.status === 'live', status: m.status, winner: m.winner }, at);
};
// this phone: him against the computer, or everybody passing it around. H = who sits where: 0 + 1 one side, 2 + 3 the other (one on one: 0 and 2)
let H = store.get('seats', null);
const seats = () => (size === 2 ? [0, 1, 2, 3] : [0, 2]);
const bot = (i) => (tab === 'cpu' ? i > 0 : H.bots[i]);       // against the computer it's him alone; on one phone any seat can be the computer
function sit() {
  const keys = GUYS.map((g) => g.key); if (!H?.who || H.who.length !== 4) H = { who: [], bots: [false, false, false, false], level: 'Good' }; H.bots ??= [false, false, false, false];
  if (tab === 'cpu' && ME && H.who[0] !== ME.key) { const j = H.who.indexOf(ME.key); if (j > 0) H.who[j] = H.who[0]; H.who[0] = ME.key; }
  if (!NAMES[H.who[0]]) H.who[0] = ME?.key ?? 'schilling'; for (const i of [0, 2, 1, 3]) if (!NAMES[H.who[i]] || H.who.some((k, j) => j !== i && k === H.who[i] && (i !== 0))) H.who[i] = any(keys.filter((k) => !H.who.includes(k)));
  if (!SET.levels[H.level]) H.level = 'Good';
}
function startHere(old) {
  if (old) return open({ kind: 'here', target: SET.target, id: uuid(), ...old }, old.t.length);
  store.set('seats', H); store.set('men', size); const l = seats();
  open({ kind: 'here', id: uuid(), target: SET.target, a: l.filter((i) => i < 2).map((i) => H.who[i]), b: l.filter((i) => i > 1).map((i) => H.who[i]), cpu: l.filter(bot).map((i) => H.who[i]), level: H.level, t: [] });
}
const startSolo = () => { const r = store.get(soloKey(), null) ?? { id: uuid(), t: [] }; open({ kind: 'solo', id: r.id, t: r.t, pal: any(GUYS.filter((g) => g.key !== ME?.key)).key, }, r.t.length); };

/* ---------- the flick ---------- */
let P = null; const yard = $('#wsYard'), cv = $('#wsCv'), onIt = grabs(cv, canToss, () => F.home());
cv.addEventListener('pointerdown', (e) => { if (P || !canToss() || !onIt(e) || (e.pointerType === 'mouse' && e.button)) return; P = { id: e.pointerId, x: e.clientX, y: e.clientY, l: [[e.timeStamp, e.clientX, e.clientY]] }; try { cv.setPointerCapture(e.pointerId); } catch {} $('#wsHint').hidden = true; });
cv.addEventListener('pointermove', (e) => { if (P?.id !== e.pointerId) return; for (const q of e.getCoalescedEvents?.() ?? []) P.l.push([q.timeStamp, q.clientX, q.clientY]); P.l.push([e.timeStamp, e.clientX, e.clientY]); if (P.l.length > 60) P.l.splice(0, 20); P.at = F.hold(e.clientX - P.x, e.clientY - P.y); });
const letGo = (e) => {
  if (P?.id !== e.pointerId) return; const p = P; P = null; const end = p.l.at(-1), t1 = end[0];
  // how fast it was going over its last 80 ms; a finger that stopped first (or went down) isn't a toss
  const l = p.l.filter((q) => t1 - q[0] <= 80), a = l[0], dt = Math.max(8, t1 - a[0]) / 1000, vx = (end[1] - a[1]) / dt, vy = (a[2] - end[2]) / dt, v = Math.sqrt(vx * vx + vy * vy), size = Math.max(0.85, Math.min(1.35, cv.clientHeight / 520));
  if (e.type === 'pointercancel' || e.timeStamp - t1 > 90 || p.y - end[2] < 18 || vy < 220 * size || Math.abs(vx) > vy * 1.6) { F.drop(); if (p.l.length > 3) pop('Flick it', 'rd'); status(); return; }
  // straight at the can from where he let go = straight; off that line = that much off
  const at = p.at ?? [0, 0, 0], can = F.pos(0, 0.46, 0), w = F.pos(...(p.at ?? [0, 2.35, -6.3])), lean = (w[0] - can[0]) / Math.max(60, w[1] - can[1]);
  go(toss(v / (1250 * size), vx / vy + lean, at[0]));
};
cv.addEventListener('pointerup', letGo); cv.addEventListener('pointercancel', letGo);
function go(t) {
  if (!canToss()) return; store.set('knows', 1);
  const full = [...t, fly(t, LIE.length && shown === from(shown) ? (LIE = []) : LIE).points]; O.t = [...O.t, full];
  if (solo()) { store.set(soloKey(), O.t.length < SET.solo ? { id: O.id, t: O.t } : null); if (O.t.length === SET.solo) sendSolo({ id: O.id, t: O.t }); }
  else if (O.kind === 'match') { const m = MATCHES.find((x) => x.id === O.id); if (DEMO) { m.tosses = O.t; } else { store.set('m:' + O.id, O.t); push(O.id); } }
  keep(); pump();
}

/* ---------- the end ---------- */
const best = () => Math.max(0, ...ROUNDS.filter((r) => r.member_key === (ME?.key ?? 'guest')).map((r) => r.total), ME ? 0 : store.get('best', 0));
const word = (n) => (n >= 24 ? 'Retire. It won’t get better than this.' : n >= 18 ? 'Front yard legend.' : n >= 12 ? 'Solid afternoon.' : n >= 6 ? 'You hit the box a few times.' : 'Blame the wind.');
// the ways out on the end card (owner: make leaving obvious): opened from the Stoop = straight back to his seat there, else the Stoop or off washers
const fromStoop = () => { try { return parent !== window && !!parent.S4Keep?.back?.toLowerCase().includes(STOOP.name.toLowerCase()); } catch (e) { return false; } };
const outs = () => { const st = STOOP.on && (ME || fromStoop()), a = (to, t) => `<a class="ws-out" href="${BASE}${to}">${t}</a>`; return `<div class="ws-outs">${fromStoop() ? `<button class="ws-out" type="button" data-stoop>Back to ${esc(STOOP.name)}</button>` : `${st ? a('/stoop/', esc(STOOP.name)) : ''}${a('/', 'Leave game')}`}</div>`; };
function endSolo() {
  over = true; const p = pt(), n = p.reduce((s, x) => s + x, 0), was = O.was ??= Math.max(0, ...ROUNDS.filter((r) => r.member_key === ME?.key && r.id !== O.id).map((r) => r.total), ME ? 0 : store.get('best', 0)), top = n > was;
  if (!ME) store.set('best', Math.max(n, store.get('best', 0))); if (DEMO) ROUNDS.push({ id: O.id, member_key: 'schilling', total: n, cans: p.filter((x) => x === 3).length });
  if (top && n) sound.cheer('td'); F.set({ hand: null });
  $('#wsOver').innerHTML = `<h2>${pts(n)}</h2><p>${top && was ? `Your best yet. It was ${was}.` : word(n)}<br>${p.filter((x) => x === 3).length} in the can, ${p.filter((x) => x === 1).length} in the box.</p><button class="ws-go" type="button" data-solo>Toss ${SET.solo} more</button>${outs()}<button class="ws-lnk" type="button" data-home>Leaderboard</button>`; $('#wsOver').hidden = false;
  say(ME ? '' : 'Log in and your games go on the leaderboard.');
}
function endMatch(s) {
  over = true; bar(); F.set({ hand: null }); keep(); const w = O.winner ?? s.winner, l = O[other(w)], mine = O.kind === 'match' ? sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] }) : null, x = s.ot ?? s, won = O[w];
  const men = O.kind === 'here' ? [...O.a, ...O.b].filter((k) => !cpu(k)) : [], you = mine === w || (men.length === 1 && won.includes(men[0])), lost = (mine && mine !== w) || (men.length === 1 && !you);
  // where that leaves him: against that one man, or the computer
  let rec = ''; if (O.kind === 'here' && ME && men.length === 1 && men[0] === ME.key) {
    const me = you ? w : other(w); sendCpu({ id: O.id, level: O.level, size: O.a.length, us: x[me], them: x[other(me)] });
    rec = `You’re ${wl(sum(games(MATCHES, CPU, ME.key, 'cpu').filter((g) => g.level === O.level)))} against the CPU on ${O.level}.`;
  } else if (mine && !O.a[1]) { const he = O[other(mine)][0], l = games(MATCHES, CPU, ME.key, '1').filter((g) => g.id !== O.id && g.vs[0] === he); rec = `You’re ${wl(sum([...l, { won: you }]))} against ${esc(name(he))}.`; }
  if (O.live !== false) sound.cheer(lost ? 'no' : 'td');
  $('#wsOver').innerHTML = `<div class="ws-won">${won.map(face).join('')}</div><h2>${you ? (won[1] ? `${esc(name(won.find((k) => k !== (mine ? ME.key : men[0]))))} and you win` : 'You win') : `${won.map((k) => esc(name(k))).join(' and ')} win${won[1] ? '' : 's'}`}</h2><p>${O.status === 'forfeit' ? 'No toss for 7 days. Forfeit.' : `${x[w]} to ${x[other(w)]}${s.ot ? ` in overtime.<br>It was ${s[w]} to ${s[other(w)]}` : you || lost ? '' : ` over ${and(l).replace('You', 'you')}`}.`}${rec ? `<br><b>${rec}</b>` : ''}</p>${O.kind === 'here' ? '<button class="ws-go" type="button" data-here>Run it back</button>' : mine ? '<button class="ws-go" type="button" data-again>Rematch</button>' : ''}${outs()}${O.kind === 'match' && O.t.length ? '<button class="ws-lnk" type="button" data-watch>Watch it back</button>' : ''}`;
  $('#wsOver').hidden = false; say('');
}

/* ---------- the front page ---------- */
const table = (head, rows) => `<table class="ws-t"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`;
const row = (k, cells) => `<tr class="${k === ME?.key ? 'me' : ''}">${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
const place = (l, i, f) => l.findIndex((x) => f(x) === f(l[i])) + 1;
const box = (h, note, body) => `<div class="ws-box"><div class="ws-bh"><h2>${h}</h2><span>${note}</span></div>${body}</div>`;
const login = `<a class="ws-go" href="${BASE}/login/?next=${encodeURIComponent(BASE + '/washers/')}">Log in</a>`;
const seg = (cls, l, on, attr) => `<div class="ws-seg ${cls}" style="--n:${l.length};--i:${l.indexOf(on)}">${l.map((x) => `<button type="button" ${attr}="${x}" aria-pressed="${x === on}">${x}</button>`).join('')}</div>`;
function soloBoard() {
  const by = {}; for (const r of ROUNDS) { const b = (by[r.member_key] ??= { who: r.member_key, n: 0, sum: 0, best: 0, cans: 0 }); b.n++; b.sum += r.total; b.cans += r.cans; b.best = Math.max(b.best, r.total); }
  const l = Object.values(by).sort((a, b) => b.best - a.best || b.sum / b.n - a.sum / a.n);
  return box('Leaderboard', 'Best game', l.length ? table(['', '', 'Games', 'Cans', 'Avg', 'Best'], l.map((x, i) => row(x.who, [place(l, i, (y) => y.best), who(x.who), x.n, x.cans, (x.sum / x.n).toFixed(1), x.best]))) : `<p class="ws-note">${ME ? 'Nobody has tossed yet. Go set the bar.' : 'Log in to see it.'}</p>`);
}
/* records, under the Versus buttons. His own on top, then everybody (a row opens into that man's numbers) */
const KINDS = [['all', 'All'], ['1', '1 on 1'], ['2', '2 on 2'], ['cpu', 'CPU']]; let kind = 'all', opened = null, all = false;
const ARR = '<svg class="ws-arr" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z"/></svg>';
const tile = (h, v, n = '') => `<div><small>${h}</small><b>${v}</b><small>${n}</small></div>`, p = (x) => (x.n ? `${x.pct}% won` : 'None yet');
function numbers(k, mine) {
  if (kind === 'cpu' && !mine) { const c = games(MATCHES, CPU, k, 'cpu'); return `<div class="ws-nums cpu">${Object.keys(SET.levels).map((l) => { const x = sum(c.filter((g) => g.level === l)); return tile(l, wl(x), p(x)); }).join('')}</div>`; }
  const g = games(MATCHES, CPU, k, 'all'), s = sum(g), one = sum(g.filter((x) => x.size === 1)), two = sum(g.filter((x) => x.size === 2)), t = g.flatMap((x) => x.mine), pcs = sum(games(MATCHES, CPU, k, 'cpu'));
  const pc = (f) => (t.length ? Math.round((t.filter(f).length / t.length) * 100) + '%' : '–');
  const vs = {}; for (const x of g) for (const o of x.vs) (vs[o] ??= []).push(x);
  const him = Object.entries(vs).map(([o, l]) => [o, sum(l)]).sort((a, b) => b[1].n - a[1].n || b[1].w - a[1].w || name(a[0]).localeCompare(name(b[0])));
  return `<div class="ws-nums">${tile('1 on 1', wl(one), p(one))}${tile('2 on 2', wl(two), p(two))}${tile('Vs CPU', wl(pcs), p(pcs))}${tile('Best streak', s.best, s.best === 1 ? 'win' : 'wins in a row')}${tile('In the can', pc((x) => x === 3), 'of his tosses'.replace('his', k === ME?.key ? 'your' : 'all'))}${tile('Points a round', t.length ? ((t.reduce((q, x) => q + x, 0) / t.length) * PER).toFixed(1) : '–', 'four washers')}</div>
    ${him.length ? `<h3>Head to head</h3><div class="ws-h2h">${him.map(([o, x]) => `<span>${who(o)}<b>${wl(x)}</b></span>`).join('')}</div>` : ''}`;
}
function records() {
  if (!ME) return '';
  const pc = kind === 'cpu', s = sum(games(MATCHES, CPU, ME.key, 'all')), l = GUYS.map((g) => ({ who: g.key, ...sum(games(MATCHES, CPU, g.key, kind)) })).filter((x) => x.n).sort((a, b) => b.w - a.w || a.l - b.l || name(a.who).localeCompare(name(b.who)));
  return `<div class="ws-box"><div class="ws-mine">${face(ME.key)}<div><h2>Your record</h2><p>${s.n ? streak(s.run) : 'No matches finished yet.'}</p></div><strong>${wl(s)}</strong></div>${numbers(ME.key, true)}</div>
    <div class="ws-box ws-stand"><div class="ws-bh"><h2>League records</h2><span>${pc ? 'Against the computer' : 'Matches won'}</span></div>
    <div class="ws-seg sm" style="--n:4;--i:${KINDS.findIndex((x) => x[0] === kind)}">${KINDS.map(([v, t]) => `<button type="button" data-kind="${v}" aria-pressed="${v === kind}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="ws-rh"><i></i><i>W-L</i><i>Win %</i><i>Streak</i></div>${l.map((x, i) => `<div class="ws-rr${x.who === ME.key ? ' me' : ''}"><button type="button" data-rec="${x.who}" aria-expanded="${opened === x.who}"><em>${place(l, i, wl)}</em><span class="ws-who">${face(x.who)}<b>${esc(name(x.who))}</b></span><b>${wl(x)}</b><i>${x.pct}</i><i>${x.run > 0 ? 'W' : 'L'}${Math.abs(x.run)}</i>${ARR}</button>${opened === x.who ? `<div class="ws-in">${numbers(x.who)}</div>` : ''}</div>`).join('')}` : `<p class="ws-note">${pc ? 'Nobody has finished a game against the computer yet.' : 'No matches finished yet. Somebody has to go first.'}</p>`}</div>`;
}
const line = (m) => { const me = sideOfMe(m), x = me ?? m.winner ?? 'a', y = other(x), sc = (k) => (m.oa == null ? (k === 'a' ? m.sa : m.sb) : k === 'a' ? m.oa : m.ob), up = !!ME && m.due === ME.key, w = me && m.a2 ? team(m, me).find((k) => k !== ME.key) : null;
  return `<button type="button" class="ws-m${up ? ' up' : ''}" data-m="${m.id}"><u>${(me ? team(m, y) : [team(m, x)[0], team(m, y)[0]]).map(face).join('')}</u><span><b>${me ? `vs ${and(team(m, y))}` : `${and(team(m, x))} vs ${and(team(m, y))}`}</b><small>${w ? `With ${esc(name(w))}, ` : ''}${sc(x)} to ${sc(y)}${m.oa == null ? '' : ' in overtime'}${m.winner ? `${me ? (m.winner === me ? ', you won' : ', you lost') : ''}${m.status === 'forfeit' ? ' by forfeit' : ''}` : ''}</small></span><em>${up ? 'Toss' : m.winner ? 'See it' : me ? 'Waiting' : 'Watch'}</em></button>`; };
const sizes = () => `<div class="ws-seg sm" style="--n:2;--i:${size - 1}">${[1, 2].map((n) => `<button type="button" data-size="${n}" aria-pressed="${n === size}">${n} on ${n}</button>`).join('')}</div>`;
// Versus = two buttons (owner, Dec 2026): the computer, or somebody in the league; passing one phone around is a small link under them. Then his matches and the records
const PC = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="8" width="36" height="25" rx="4" fill="#fff"/><path d="M20 33v6M28 33v6M14 40h20"/><path d="M17 17v3M31 17v3M17 25q7 4 14 0"/></svg>';
const back = '<button class="ws-lnk ws-up" type="button" data-tab="versus">‹ Versus</button>';
function versus() {
  const mine = ME ? MATCHES.filter(sideOfMe) : [], live = mine.filter((m) => m.status === 'live').sort((a, b) => (b.due === ME.key) - (a.due === ME.key)), rest = MATCHES.filter((m) => m.status === 'live' && !mine.includes(m)), done = MATCHES.filter((m) => m.status !== 'live');
  const old = saved(), s = old && tally(old.t.map((x) => x[3]), SET.target), n = (k) => old[k].map((x) => esc(name(x))).join(' and '), guys = GUYS.filter((g) => g.key !== ME?.key).slice(3, 5);
  const way = (t, pic, h, p) => `<button class="ws-way" type="button" data-tab="${t}"><u>${pic}</u><span><b>${h}</b><small>${p}</small></span>${ARR}</button>`;
  return `<div class="ws-ways">${way('cpu', PC, 'Play the computer', 'Right now, on your own.')}${way('online', guys.map((g) => face(g.key)).join(''), 'Challenge a league mate', 'He tosses now or whenever he gets to it.')}<button class="ws-one" type="button" data-tab="phone">Everybody here? <b>Pass one phone around</b></button></div>
    ${old ? `<div class="ws-pre ws-box"><div><h2>Game going</h2><p>${n('a')} vs ${n('b')}, ${(s.ot ?? s).a} to ${(s.ot ?? s).b}${s.ot ? ' in overtime' : ''}.</p></div><button class="ws-go" type="button" data-old>Pick it back up</button></div>` : ''}
    ${live.length ? box('Your matches', '', `<div class="ws-ms">${live.map(line).join('')}</div>`) : ''}
    ${rest.length ? box('Going on now', 'Tap to watch', `<div class="ws-ms">${rest.map(line).join('')}</div>`) : ''}${records()}
    ${done.length ? box('Finished', '', `<div class="ws-ms two">${done.slice(0, all ? 40 : 4).map(line).join('')}</div>${done.length > 4 ? `<button class="ws-sm ws-all" type="button" data-all>${all ? 'Show less' : 'Show more'}</button>` : ''}`) : ''}`;
}
function here() {
  const pc = tab === 'cpu'; sit(); const opt = (v) => GUYS.map((g) => `<option value="${g.key}"${g.key === v ? ' selected' : ''}>${esc(name(g.key))}</option>`).join(''), l = seats(), bots = l.filter(bot).length, men = l.length - bots;
  const seat = (i) => `<div class="ws-seat">${pc && !i && ME ? `<label>${face(ME.key)}<b>${esc(name(ME.key))}</b></label>` : `<label>${face(H.who[i])}<select data-seat="${i}" aria-label="Player">${opt(H.who[i])}</select></label>`}${pc ? '' : `<div class="ws-seg sm" style="--n:2;--i:${bot(i) ? 1 : 0}"><button type="button" data-cpu="${i}:0" aria-pressed="${!bot(i)}">Guy</button><button type="button" data-cpu="${i}:1" aria-pressed="${bot(i)}">CPU</button></div>`}</div>`;
  const side = (a) => `<div class="ws-side">${l.filter((i) => (a ? i < 2 : i > 1)).map(seat).join('')}</div>`;
  return `${back}<div class="ws-box ws-new"><div class="ws-bh"><h2>${pc ? 'Vs computer' : 'One phone'}</h2>${sizes()}</div>
    <div class="ws-two">${side(1)}<i>vs</i>${side(0)}</div>
    ${bots ? `<div class="ws-set lvl"><span>The computer is</span>${seg('sm', Object.keys(SET.levels), H.level, 'data-lvl')}</div>` : ''}
    <div class="ws-set"><p>${!men ? 'One of you has to be a guy, not the computer.' : men === 1 ? 'Toss your four, then the other side throws its four.' : 'Toss your four, then pass the phone.'} First to ${SET.target}.</p><button class="ws-go" type="button" data-here${men ? '' : ' disabled'}>Play</button></div></div>`;
}
function online() {
  if (!ME) return `${back}<div class="ws-pre ws-box"><div><h2>Challenge a league mate</h2><p>Log in to take on anyone in the league, each on his own phone.</p></div>${login}</div>`;
  const live = MATCHES.filter((m) => sideOfMe(m) && m.status === 'live');
  const need = size === 2 ? 3 : 1, tag = (k) => { const i = picks.indexOf(k); return i < 0 ? '' : `<small>${size === 2 && !i ? 'With you' : 'Against you'}</small>`; }, full = picks.filter(Boolean).length === need;
  const ask = full ? (size === 1 && live.some((m) => !m.a2 && team(m, other(sideOfMe(m)))[0] === picks[0]) ? 'Open your match' : size === 1 ? `Challenge ${esc(name(picks[0]))}` : 'Start the match') : size === 1 ? 'Pick someone' : !picks[0] ? 'Pick your partner' : 'Pick who you’re against';
  return `${back}<div class="ws-box ws-new"><div class="ws-bh"><h2>Challenge</h2>${sizes()}</div><p class="ws-sub">${size === 2 ? 'Pick your partner, then the two you’re against.' : 'Everybody on his own phone, live or whenever he gets to it.'}</p><div class="ws-guys">${GUYS.filter((g) => g.key !== ME.key).map((g) => `<button type="button" data-g="${g.key}" class="${size === 2 && picks[0] === g.key ? '' : 'vs'}" aria-pressed="${picks.includes(g.key)}">${face(g.key)}<b>${esc(name(g.key))}</b>${tag(g.key)}</button>`).join('')}</div>
    <div class="ws-set"><p>Four washers each a round. First to ${SET.target}.</p><button class="ws-go" type="button" data-chal${full ? '' : ' disabled'}>${ask}</button></div></div>`;
}
// two tabs, Toss 10 | Versus; the last three are the screens behind Versus (owner, Dec 2026: Solo / Play here / Online / Records was confusing). OLD = addresses from before
const TABS = ['solo', 'versus', 'cpu', 'phone', 'online'], OLD = { here: 'cpu', records: 'versus' };
function home(t = tab, keep) {
  tab = t; run++; F.stop(); O = null; busy = false; if (!keep) { const h = t === 'solo' ? '' : '#' + t; if (location.hash !== h) history[TABS.indexOf(t) > 1 ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + h); }
  const tabs = $('#wsTabs'); const on = t === 'solo' ? 'solo' : 'versus'; tabs.style.setProperty('--i', on === 'solo' ? 0 : 1); [...tabs.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === on));
  let h = '';
  if (t === 'solo') {
    const n = store.get(soloKey(), null)?.t.length, b = best();
    h = `<div class="ws-pre ws-box"><div><h2>Toss ${SET.solo}</h2><p>${b ? `Your best is ${b} of ${SET.solo * 3}. ` : ''}${ME ? 'Play as many games as you want.' : 'Anyone can play. Log in and your games go on the leaderboard.'}</p></div><button class="ws-go" type="button" data-solo>${n ? `Pick up at washer ${n + 1}` : 'Start tossing'}</button></div><div class="ws-boards one">${soloBoard()}</div>`;
  } else h = t === 'versus' ? versus() : t === 'online' ? online() : here();
  $('#wsHome').innerHTML = h; show('home');
}
async function challenge(opp, opp2 = null, mate = null) {
  if (DEMO) return openMatch(merge({ id: 100 + MATCHES.length, a: ME.key, a2: mate, b: opp, b2: opp2, target: 21, tosses: [], sa: 0, sb: 0, oa: null, ob: null, due: ME.key, status: 'live', winner: null, last_at: new Date().toISOString() }));
  const { data, error } = await sb.rpc('washer_challenge', { opp, opp2, mate }); if (error || !data?.id) return alertIn(err(error)); merge(data); openMatch(MATCHES.find((m) => m.id === data.id));
}
const alertIn = (t) => { if (O) say(esc(t)); else { let p = $('#wsHome .ws-err'); if (!p) { p = document.createElement('p'); p.className = 'ws-err'; p.setAttribute('role', 'alert'); $('#wsHome .ws-new').append(p); } p.textContent = t; } };

if ($('#wsTabs')) {
  const SND = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/>${on ? '<path d="M15.500 9q2 3 0 6M18.300 6.500q3.700 5.500 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
  const paintSnd = () => { $('#wsSnd').innerHTML = SND(sound.on); $('#wsSnd').setAttribute('aria-pressed', sound.on); }; paintSnd(); sound.listen(); startBoom(root, F);
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { opened = null; home(d.tab); if (TABS.indexOf(d.tab) > 1) homeTop(); } else if ('all' in d) { all = !all; keepPlace(() => home(tab, true)); } else if ('stoop' in d) parent.S4Shell.close(); else if (b.id === 'wsBack' || 'home' in d) home(!O || O.kind === 'solo' ? 'solo' : 'versus');
    else if (b.id === 'wsSnd') { sound.setOn(!sound.on); paintSnd(); }
    else if ('solo' in d) startSolo(); else if (d.m) openMatch(MATCHES.find((m) => m.id === +d.m));
    else if (d.g) { const n = size === 2 ? 3 : 1, i = picks.indexOf(d.g); if (i >= 0) picks[i] = null; else if (n === 1) picks = [d.g]; else { let j = 0; while (picks[j] && j < n - 1) j++; picks[j] = d.g; } home(); }
    else if (d.size) { size = +d.size; picks = picks.filter(Boolean).slice(0, size === 2 ? 3 : 1); store.set('men', size); home(); }
    else if (d.cpu) { const [i, v] = d.cpu.split(':'); H.bots[i] = v === '1'; store.set('seats', H); home(); } else if (d.lvl) { H.level = d.lvl; store.set('seats', H); home(); }
    else if (d.kind) { kind = d.kind; keepPlace(() => home(tab, true)); } else if (d.rec) { opened = opened === d.rec ? null : d.rec; keepPlace(() => home(tab, true)); }
    else if ('old' in d) startHere(saved()); else if ('here' in d) { if (O?.kind === 'here') open({ ...O, id: uuid(), t: [] }); else startHere(); }
    else if ('chal' in d) { b.disabled = true; await (size === 2 ? challenge(picks[1], picks[2], picks[0]) : challenge(picks[0])); b.disabled = false; }
    else if ('ready' in d) { $('#wsOver').hidden = true; status(); }
    else if ('again' in d) { b.disabled = true; const k = sideOfMe({ a: O.a[0], a2: O.a[1], b: O.b[0], b2: O.b[1] }); await challenge(O[other(k)][0], O[other(k)][1] ?? null, O[k].find((x) => x !== ME.key) ?? null); b.disabled = false; }
    else if ('watch' in d) { const m = MATCHES.find((x) => x.id === O.id); if (m) openMatch(m, true); }
    else if ('skip' in d) { run++; F.stop(); follow(); busy = false; shown = O.t.length; lay(shown, shown === from(shown)); status(); next(); }
    else if ('nudge' in d) { b.disabled = true; const { error } = DEMO ? {} : await sb.rpc('washer_nudge', { mid: O.id }); b.textContent = error ? 'One a day' : 'Nudged'; }
    else if ('off' in d) say(`Call off this match? It goes away for both of you, no win or loss.`, '<button class="ws-sm" type="button" data-keep>Keep it</button><button class="ws-sm sure" type="button" data-offyes>Call it off</button>');      // asks in words (owner, Jan 2027: "Tap again" on the button looked like nothing had happened)
    else if ('keep' in d) status();
    else if ('offyes' in d) { const id = O.id; b.disabled = true; const { error } = DEMO ? {} : await sb.rpc('washer_cancel', { mid: id }); if (error) { if (O?.id === id) say(esc(err(error))); return; } store.set('m:' + id, null); MATCHES = MATCHES.filter((m) => m.id !== id); if (!O || O.id === id) { home('versus'); $('#wsHome').insertAdjacentHTML('afterbegin', '<p class="ws-off" role="status">That match is called off.</p>'); } }
  });
  root.addEventListener('change', (e) => { const i = e.target.dataset?.seat; if (i == null) return; const o = H.who.indexOf(e.target.value); if (o >= 0) H.who[o] = H.who[i]; H.who[i] = e.target.value; store.set('seats', H); home(); });
  new ResizeObserver(() => { if (root.dataset.view === 'play') { F.size(); follow(); } }).observe(yard);
  document.fonts?.load('20px "Rotundo 440"').then(() => F.draw()).catch(() => {});
  const byHash = () => { const m = /^#m-(\d+)$/.exec(location.hash); if (m) { if (O?.id === +m[1]) return true; const x = MATCHES.find((y) => y.id === +m[1]); if (x) { openMatch(x); return true; } } return false; };
  const route = () => { if (byHash()) return; const t = location.hash.slice(1); home(TABS.includes(t) ? t : OLD[t] ?? (/^m-/.test(t) ? 'versus' : 'solo')); };
  addEventListener('popstate', route); addEventListener('hashchange', (e) => { if (e.isTrusted && root.dataset.view !== 'load') byHash(); });
  // his tosses come in while you're here; coming back to the page catches up on whatever was missed
  const took = (m) => { merge(m); if (O?.kind === 'match' && O.id === m.id) { const x = MATCHES.find((y) => y.id === m.id); if (x.tosses.length > O.t.length) O.t = [...x.tosses]; O.status = x.status; if (x.status === 'forfeit') { O.live = false; O.winner = x.winner; } if (over) return; store.set('seen:' + m.id, O.t.length); pump(); } else if (!O && tab === 'versus' && root.dataset.view === 'home') home(tab, true); };
  let last = Date.now();
  const again = async () => { if (!ME || DEMO || Date.now() - last < 4000) return; last = Date.now(); const { data } = await sb.from('washer_matches').select('*').order('last_at', { ascending: false }).limit(50); (data || []).forEach((m) => { const x = MATCHES.find((y) => y.id === m.id); if (!x || x.tosses.length !== m.tosses.length || x.status !== m.status) took(m); }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
  (async () => {
    ME = DEMO ? { key: 'schilling' } : await currentMember().catch(() => null); await load().catch(() => {});
    if (ME && !DEMO) sb.channel('washers').on('postgres_changes', { event: '*', schema: 'public', table: 'washer_matches' }, ({ eventType, new: n, old }) => { if (eventType === 'DELETE') { MATCHES = MATCHES.filter((m) => m.id !== old.id); if (O?.id === old.id) home('versus'); } else if (n?.tosses) took(n); else { last = 0; again(); } }).subscribe();
    if (/^(match|call|talk)$/.test(Q.get('demo'))) openMatch(MATCHES[0]); else route();
    startTalk(Q.get('demo') === 'talk' && [['coyne', 'That one was all wind'], ['schilling', 'Sure it was. Your toss']]);
    if (SET.call && ME && (!DEMO || /^(call|talk)$/.test(Q.get('demo')))) import('./washers-call.js').then(async ({ startCall }) => {
      CALL = await startCall({ sb, me: ME.key, root, el: $('#wsCall'), name, demo: DEMO, where: () => { const on = O?.kind === 'match', who = on ? [...O.a, ...O.b] : [], seat = who.includes(ME.key); return { on, who, seat, play: root.dataset.view === 'play' && (!on || seat), pal }; } }); CALL.tick();
    }).catch((e) => console.warn('call', e));
  })();
}
$('.ws-ib').addEventListener('click', (e) => { const h = $('#wsHow'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', !h.hidden); });
