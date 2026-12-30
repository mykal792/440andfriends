// Washers (/washers/), the page. Rules + flight: washers-core.js, the picture: washers-field.js, sounds: washers-sound.js.
// A match is a list of tosses. The page shows them one at a time (`shown`), whoever tossed them: his own as he flicks, the other man's flown again
// when they come in, so a match looks the same live or two days later. A toss is sent the moment it leaves the finger, so a refresh can't take it back.
// ?demo = made-up scores + matches, nothing saved (=match opens one).
import { sb, currentMember } from './supabase.js';
import { pFace, pName } from './profile-link.js';
import { WASHERS as SET } from '../data/league.js';
import { PER, toss, fly, missed, side, tally } from './washers-core.js';
import { field, WALK } from './washers-field.js';
import * as sound from './washers-sound.js';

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

let ME = null, ROUNDS = [], MATCHES = [], tab = 'solo', target = SET.targets[0], pick = null, two = store.get('two', ['', '']);
const F = field($('#wsCv'), root.dataset.house);
const show = (v) => { root.dataset.view = v; if (v === 'play') F.size(); };
const err = (e) => String(e?.message || 'No signal. Try again.').replace(/^.*?: /, '');

/* ---------- saving ---------- */
const soloKey = () => 'solo:' + (ME?.key ?? 'guest');
async function sendSolo(r) {
  if (!ME || DEMO) return;
  const left = store.get('unsent', []).filter((x) => x.id !== r.id); store.set('unsent', [...left, { ...r, who: ME.key }]);
  const { data, error } = await sb.rpc('washer_solo', { i: r.id, t: r.t }); if (error || !data?.id) return;
  store.set('unsent', store.get('unsent', []).filter((x) => x.id !== r.id)); if (!ROUNDS.some((x) => x.id === r.id)) ROUNDS.push(data);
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
  const [r, m] = await Promise.all([all('washer_rounds', 'done_at'), all('washer_matches', 'last_at')]);
  if (r) ROUNDS = r; if (m) MATCHES = m;
  for (const x of store.get('unsent', [])) if (x.who === ME.key) sendSolo(x);
  for (const x of MATCHES) if (store.get('m:' + x.id, null)) push(x.id);
}
function demo() {
  const keys = GUYS.map((g) => g.key).filter((k) => k !== 'schilling'), one = (s) => { const t = toss(1 + (Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.6); return [...t, fly(t).points]; };
  keys.slice(0, 7).concat('schilling').forEach((k, i) => { for (let j = 0; j < 2 + (i % 3); j++) { const t = Array.from({ length: 10 }, () => one(0.3 + i * 0.08)); ROUNDS.push({ id: uuid(), member_key: k, tosses: t, total: t.reduce((s, x) => s + x[3], 0), cans: t.filter((x) => x[3] === 3).length }); } });
  const mk = (id, a, b, n, tgt = 21) => { const T = []; let s = tally([], tgt); while (!s.over && T.length < n) { T.push(one(0.45)); s = tally(T.map((x) => x[3]), tgt); } const k = { a, b }; MATCHES.push({ id, a, b, target: tgt, tosses: T, sa: s.a, sb: s.b, due: k[s.due] ?? null, status: s.over ? 'done' : 'live', winner: k[s.winner] ?? null, last_at: new Date(Date.now() - id * 36e5).toISOString() }); };
  mk(1, 'coyne', 'schilling', 15); mk(2, 'schilling', 'greg', 3, 11); mk(3, 'garrett', 'hayden', 9); mk(4, 'scarpitti', 'schilling', 99, 11); mk(5, 'schilling', 'graham', 99); mk(6, 'coyne', 'gangus', 99, 11); mk(7, 'anthony', 'garrett', 99, 11);
}

/* ---------- a game ----------
   O = the one on screen: { kind: 'solo' | 'match' | 'phone', a, b, t: tosses, target, id }. shown = how many of its tosses have been seen */
let O = null, shown = 0, busy = false, run = 0, pal = null, over = false;
const pt = (n = shown) => O.t.slice(0, n).map((x) => x[3]);
const now = () => tally(pt(), O.target);
const color = (i) => (O.kind === 'solo' ? 'mint' : side(i) === 'a' ? 'mint' : 'orange');
const from = (n) => (O.kind === 'solo' ? Math.floor(n / 5) * 5 : Math.floor(n / (PER * 2)) * PER * 2);       // where this box's washers start (solo: five at each box)
const boxAt = (n) => (Math.floor(n / (O.kind === 'solo' ? 5 : PER * 2)) % 2 ? 'white' : 'navy');              // you go back and forth between the two
let LIE = [];
function lay(n, keep) { const a = keep ? Math.max(0, from(n - 1)) : from(n); LIE = []; for (let i = a; i < n; i++) LIE.push({ ...fly(O.t[i], LIE).end, c: color(i) }); F.set({ lying: LIE, box: boxAt(keep && n ? n - 1 : n) }); }
const myTurn = () => (O.kind === 'solo' ? shown < SET.solo : O.kind === 'phone' ? !now().over : O.live !== false && O[now().due] === ME?.key && shown === O.t.length);
const canToss = () => O && !busy && !over && $('#wsOver').hidden && myTurn();

function bar() {
  if (O.kind === 'solo') {
    const p = pt(), n = p.length;
    $('#wsBar').className = 'ws-bar solo'; $('#wsBar').innerHTML = `<b>${Math.min(n + 1, SET.solo)} of ${SET.solo}</b><span>${Array.from({ length: SET.solo }, (_, i) => `<i class="${i < n ? 'p' + p[i] : i === n ? 'now' : ''}">${i < n && p[i] ? p[i] : ''}</i>`).join('')}</span><b>${pts(p.reduce((s, x) => s + x, 0))}</b>`; return;
  }
  const s = now(), at = from(shown), p = pt(), last = s.over || (shown && shown === at && LIE.length) ? shown - PER * 2 : at;     // a finished round stays up until the next one starts
  const man = (k) => { const mine = Array.from({ length: PER * 2 }, (_, j) => last + j).filter((i) => side(i) === k); return `<div class="${k}${s.due === k ? ' up' : ''}">${face(O[k])}<p><b>${esc(name(O[k]))}</b><span>${mine.map((i) => `<i class="${i < shown ? 'p' + p[i] : ''}">${i < shown && p[i] ? p[i] : ''}</i>`).join('')}</span></p><strong>${s[k]}</strong></div>`; };
  $('#wsBar').className = 'ws-bar two'; $('#wsBar').innerHTML = `${man('a')}<small>To<br>${O.target}</small>${man('b')}`;
}
const say = (h, btns = '') => { $('#wsMsg').innerHTML = `<p>${h}</p>${btns ? `<div>${btns}</div>` : ''}`; };
let bad = ''; const trouble = (t) => { if (t !== bad && O?.kind === 'match') { bad = t; if (t) say(esc(t)); else if (!busy) status(); } };
function pop(t, cls = '') { const p = $('#wsPop'); p.className = 'ws-pop'; void p.offsetWidth; p.innerHTML = t; p.className = `ws-pop go ${cls}`; }

// whoever isn't tossing stands by the box and has something to say
function stand(k, line = '') {
  const el = $('#wsPal'); pal = k; el.hidden = !k; if (!k) return; const src = `${BASE}/couch/${k}.svg`, im = el.querySelector('img'); if (!im.src.endsWith(src)) im.src = src;
  el.querySelector('p').textContent = line; el.classList.toggle('talk', !!line); follow();
}
const follow = () => { if (!pal) return; const [px, y, s] = F.pos(innerWidth > 760 ? 2.0 : 1.32, 0, 1.25), w = s * 1.25, W = $('#wsYard').clientWidth; const el = $('#wsPal'), x = Math.min(px, W - w * 0.42); el.style.width = w + 'px'; el.style.transform = `translate(${x - w / 2}px, ${y}px) translateY(-100%)`; el.style.setProperty('--out', Math.max(0, x + w / 2 - W + 8) + 'px'); }

const heckler = (i) => (O.kind === 'solo' ? O.pal : O[side(i) === 'a' ? 'b' : 'a']);

async function throwOne(i, quick) {
  const me = ++run, t = O.t[i], r = fly(t, LIE), cans = LIE.filter((w) => w.zone === 'can').length, p = t[3], k = heckler(i);
  busy = true; $('#wsHint').hidden = true; stand(k); F.set({ hand: null, lying: LIE, box: boxAt(i) });
  let tins = 0; const at = r.hits.findIndex(([h]) => h === 'tin');
  await F.fly(r, color(i), { quick, onFrame: follow, onHit: (h, s, v) => { if (h === 'grass' && r.path[Math.min(r.path.length - 1, Math.round(s * 60))][2] < WALK) h = 'walk'; sound.play(h, h === 'tin' ? Math.max(0.55, v) : v, h === 'tin' && p === 3 && ++tins > (r.hits[at]?.[2] > 0.9 ? 0 : 1) ? cans : 0); if (h === 'tin' && v > 0.5) navigator.vibrate?.(18); } });
  if (me !== run) return false;
  LIE = [...LIE, { ...r.end, c: color(i) }]; shown = i + 1; bar();
  const way = missed(r.end); pop(p === 3 ? '+3<small>In the can</small>' : p ? '+1<small>In the box</small>' : `${way}`, p === 3 ? 'can' : p ? 'box' : 'no');
  if (p === 3) sound.cheer('wow'); stand(k, any(SET.lines[p || way])); const el = $('#wsPal'); el.classList.remove('mad'); if (p === 3) { void el.offsetWidth; el.classList.add('mad'); }
  await wait(quick ? 650 : 1150); if (me !== run) return false;
  await F.rest(); follow(); busy = false; return me === run;
}
// shows every toss not seen yet, then says whose turn it is
async function pump() {
  if (busy || !O) return; const o = O;
  while (O === o && shown < O.t.length) { if (shown && shown === from(shown)) await fresh(); if (O !== o) return; status(); if (!(await throwOne(shown, O.t.length - shown > 6))) return; }
  if (O === o) await next();
}
async function fresh() { if (!LIE.length) return; await wait(250); LIE = []; F.set({ lying: LIE, box: boxAt(shown) }); bar(); }
async function next() {
  const o = O, s = O.kind === 'solo' ? null : now();
  if (O.kind === 'solo') { if (shown >= SET.solo) return endSolo(); if (shown === from(shown)) await fresh(); }
  else if (s.over || (O.live === false && O.winner)) return endMatch(s);
  else if (shown && shown % (PER * 2) === 0 && LIE.length) { pop(`Round ${s.round + 1}`, 'rd'); await wait(900); if (O !== o) return; await fresh(); }
  if (O !== o) return;
  if (O.kind === 'phone' && shown && shown % (PER * 2) === PER) { const k = O[now().due]; $('#wsOver').innerHTML = `${face(k)}<h2>Pass it to ${esc(name(k))}</h2><button class="ws-go" type="button" data-ready>Ready</button>`; $('#wsOver').hidden = false; }
  status();
}
function status() {
  if (!O || over) return; bar(); const mine = myTurn(); F.set({ hand: mine && !busy ? color(shown) : null });
  meter(); $('#wsHint').hidden = !(way === 'flick' && mine && !busy && !store.get('knows', 0) && $('#wsOver').hidden);
  if (!pal || !busy) stand(O.kind === 'match' && !mine && shown === O.t.length ? O[now().due] : heckler(shown));
  if (bad) return say(esc(bad));
  if (O.kind === 'solo') { const b = best(); return say(way === 'swing' ? 'Tap to stop it in the middle, then tap to stop the power on the line.' : b ? `Your best is ${b}.` : 'Ten washers. Flick each one at the can.'); }
  const s = now(), left = PER - (shown % PER);
  if (shown < O.t.length) return say(`${esc(name(O[s.due]))} tosses.`, O.t.length - shown > 1 ? '<button class="ws-sm" type="button" data-skip>Skip ahead</button>' : '');
  if (O.kind === 'phone' || mine) return say(`${O.kind === 'phone' ? `${esc(name(O[s.due]))} is up` : 'You’re up'}. ${left} washer${left === 1 ? '' : 's'} left${shown % 6 >= PER ? ' this round' : ''}.`);
  const you = ME && [O.a, O.b].includes(ME.key);
  say(shown ? `Waiting on ${esc(name(O[s.due]))}. ${you ? 'You’ll get a notice when it’s your turn, or stay and watch.' : ''}` : 'No washers tossed yet.', you ? `<button class="ws-sm" type="button" data-nudge>Nudge</button>${shown <= PER && O.a === ME.key ? '<button class="ws-sm" type="button" data-off>Call it off</button>' : ''}` : '');
}
function open(o, at = 0) {
  run++; F.stop(); M = null; met.hidden = true; O = o; shown = at; busy = false; over = false; bad = ''; pal = null; $('#wsOver').hidden = true; $('#wsPop').className = 'ws-pop'; $('#wsBack').textContent = '‹ Back';
  show('play'); lay(shown, shown > 0 && shown === from(shown)); if (O.kind === 'match') { const h = '#m-' + O.id; if (location.hash !== h) history.pushState(null, '', location.pathname + location.search + h); dispatchEvent(new HashChangeEvent('hashchange')); }
  status(); toTop(); pump();
}
const pinned = () => { let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0); const p = document.querySelector('.s4-pills-stick'); if (p?.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(p).top) || 0) + p.offsetHeight); return b; };
const toTop = () => scrollTo({ top: Math.max(0, $(innerWidth > 760 ? '.ws-top' : '#wsPlay').getBoundingClientRect().top + scrollY - pinned() - 10), behavior: CALM ? 'auto' : 'smooth' });

const openMatch = (m, again) => {
  const mine = ME && [m.a, m.b].includes(ME.key), t = [...(store.get('m:' + m.id, null) ?? m.tosses)], key = 'seen:' + m.id;
  // start where he left off: right after his own last toss, or whatever this device has already shown him
  let at = 0; if (!again) { if (mine) t.forEach((_, i) => { if (m[side(i)] === ME.key) at = i + 1; }); at = Math.min(t.length, Math.max(at, store.get(key, 0))); if (m.status !== 'live') at = t.length; else if (!mine) at = Math.max(at, from2(t.length)); }
  open({ kind: 'match', id: m.id, a: m.a, b: m.b, target: m.target, t, live: m.status === 'live', status: m.status, winner: m.winner }, at);
};
const from2 = (n) => Math.max(0, Math.floor((n - 1) / PER) * PER);      // someone else's match: from the start of the last turn
const startSolo = () => { const r = store.get(soloKey(), null) ?? { id: uuid(), t: [] }; open({ kind: 'solo', id: r.id, t: r.t, pal: any(GUYS.filter((g) => g.key !== ME?.key)).key, target: 99 }, r.t.length); };

/* ---------- two taps, like the swing in a golf game (owner's idea): stop the marker in the middle, then stop the power on the line ---------- */
let way = store.get('way', 'flick'), M = null, mraf = 0; const met = $('#wsMet');
const SWEET = 0.7, markAt = (t) => Math.sin(t * Math.PI / 1.05), powAt = (t) => { const u = (t / 0.95) % 2; return u < 1 ? u : 2 - u; };
function meter() {
  const on = way === 'swing' && canToss(); if (on === !met.hidden) return; met.hidden = !on; cancelAnimationFrame(mraf); M = null; if (!on) return;
  M = { step: 0, t0: performance.now() }; met.className = 'ws-met';
  const tick = (now) => { if (!M) return; const t = Math.max(0, now - M.t0) / 1000; if (!M.step) met.style.setProperty('--x', M.x = markAt(t)); else met.style.setProperty('--y', M.y = powAt(t)); if (!M.step) F.hold(M.x * 45, -34); mraf = requestAnimationFrame(tick); }; met.style.setProperty('--y', 0); mraf = requestAnimationFrame(tick);
}
function tapMeter() {
  if (!M) return; sound.play('wood', 0.4);
  if (!M.step) { M.step = 1; M.t0 = performance.now(); met.classList.add('two'); return; }
  const { x, y } = M; M = null; cancelAnimationFrame(mraf); go(toss(Math.max(0.12, 1 + (y - SWEET) * 1.9), x * 0.5)); met.hidden = true;
}

/* ---------- the flick ---------- */
let P = null; const yard = $('#wsYard'), cv = $('#wsCv');
cv.addEventListener('pointerdown', (e) => { if (P || !canToss() || (e.pointerType === 'mouse' && e.button)) return; if (way === 'swing') return tapMeter(); P = { id: e.pointerId, x: e.clientX, y: e.clientY, l: [[e.timeStamp, e.clientX, e.clientY]] }; try { cv.setPointerCapture(e.pointerId); } catch {} $('#wsHint').hidden = true; });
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
  if (O.kind === 'solo') { store.set(soloKey(), O.t.length < SET.solo ? { id: O.id, t: O.t } : null); if (O.t.length === SET.solo) sendSolo({ id: O.id, t: O.t }); }
  else if (O.kind === 'match') { const m = MATCHES.find((x) => x.id === O.id); if (DEMO) { m.tosses = O.t; } else { store.set('m:' + O.id, O.t); push(O.id); } }
  pump();
}

/* ---------- the end ---------- */
const best = () => Math.max(0, ...ROUNDS.filter((r) => r.member_key === (ME?.key ?? 'guest')).map((r) => r.total), ME ? 0 : store.get('best', 0));
const word = (n) => (n >= 24 ? 'Retire. It won’t get better than this.' : n >= 18 ? 'Front yard legend.' : n >= 12 ? 'Solid afternoon.' : n >= 6 ? 'You hit the box a few times.' : 'Blame the wind.');
function endSolo() {
  over = true; const p = pt(), n = p.reduce((s, x) => s + x, 0), was = O.was ??= Math.max(0, ...ROUNDS.filter((r) => r.member_key === ME?.key && r.id !== O.id).map((r) => r.total), ME ? 0 : store.get('best', 0)), top = n > was;
  if (!ME) store.set('best', Math.max(n, store.get('best', 0))); if (DEMO) ROUNDS.push({ id: O.id, member_key: 'schilling', total: n, cans: p.filter((x) => x === 3).length });
  if (top && n) sound.cheer('td'); F.set({ hand: null });
  $('#wsOver').innerHTML = `<h2>${pts(n)}</h2><p>${top && was ? `Your best yet. It was ${was}.` : word(n)}<br>${p.filter((x) => x === 3).length} in the can, ${p.filter((x) => x === 1).length} in the box.</p><button class="ws-go" type="button" data-solo>Toss ${SET.solo} more</button><button class="ws-lnk" type="button" data-home>Leaderboard</button>`; $('#wsOver').hidden = false;
  say(ME ? '' : 'Log in and your games go on the leaderboard.');
}
function endMatch(s) {
  over = true; bar(); F.set({ hand: null }); const w = O.winner ?? O[s.winner], me = ME?.key, mine = O.kind === 'match' && [O.a, O.b].includes(me), l = w === O.a ? O.b : O.a, hi = Math.max(s.a, s.b), lo = Math.min(s.a, s.b);
  if (O.live !== false) { if (!mine || w === me) sound.cheer('td'); else sound.cheer('no'); }
  $('#wsOver').innerHTML = `${face(w)}<h2>${mine && w === me ? 'You win' : `${esc(name(w))} wins`}</h2><p>${O.status === 'forfeit' ? `${esc(name(l))} never tossed. Forfeit.` : `${hi} to ${lo}${mine ? '' : ` over ${esc(name(l))}`}.`}</p>${O.kind === 'phone' ? '<button class="ws-go" type="button" data-two>Run it back</button>' : mine ? '<button class="ws-go" type="button" data-again>Rematch</button>' : ''}${O.kind === 'match' && O.t.length ? '<button class="ws-lnk" type="button" data-watch>Watch it back</button>' : ''}`;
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
function matchBoard() {
  const by = {}, add = (k, w) => { const b = (by[k] ??= { who: k, w: 0, l: 0 }); b[w ? 'w' : 'l']++; };
  for (const m of MATCHES) if (m.winner) { add(m.a, m.winner === m.a); add(m.b, m.winner === m.b); }
  const pc = (x) => Math.round((x.w / (x.w + x.l)) * 100), l = Object.values(by).sort((a, b) => b.w - a.w || a.l - b.l);
  return box('Records', 'Matches won', l.length ? table(['', '', 'Won', 'Lost', 'Win %'], l.map((x, i) => row(x.who, [place(l, i, (y) => y.w + '-' + y.l), who(x.who), x.w, x.l, pc(x)]))) : '<p class="ws-note">No matches finished yet.</p>');
}
const line = (m) => { const me = ME?.key, mine = [m.a, m.b].includes(me), [x, y] = mine ? [me, m.a === me ? m.b : m.a] : m.winner === m.b ? [m.b, m.a] : [m.a, m.b], sc = (k) => (k === m.a ? m.sa : m.sb), up = m.due === me;
  return `<button type="button" class="ws-m${up ? ' up' : ''}" data-m="${m.id}">${face(mine ? y : x)}${mine ? '' : face(y)}<span><b>${mine ? `vs ${esc(name(y))}` : `${esc(name(x))} vs ${esc(name(y))}`}</b><small>${sc(x)} to ${sc(y)}${m.winner ? `, ${mine ? (m.winner === me ? 'you won' : 'you lost') : `${esc(name(m.winner))} won`}${m.status === 'forfeit' ? ' by forfeit' : ''}` : `, first to ${m.target}`}</small></span><em>${up ? 'Toss' : m.winner ? 'See it' : mine ? 'Waiting' : 'Watch'}</em></button>`; };
function home(t = tab, keep) {
  tab = t; run++; F.stop(); O = null; busy = false; if (!keep) { const h = t === 'solo' ? '' : '#' + t; if (location.hash !== h) history.replaceState(null, '', location.pathname + location.search + h); }
  const tabs = $('#wsTabs'), i = ['solo', 'match', 'phone'].indexOf(t); tabs.style.setProperty('--i', i); [...tabs.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  let h = '';
  if (t === 'solo') {
    const n = store.get(soloKey(), null)?.t.length, b = best();
    h = `<div class="ws-pre ws-box"><div><h2>${SET.solo} washers</h2><p>${b ? `Your best is ${b} of ${SET.solo * 3}. ` : ''}${ME ? 'Play as many games as you want.' : 'Anyone can play. Log in and your games go on the leaderboard.'}</p></div><button class="ws-go" type="button" data-solo>${n ? `Pick up at washer ${n + 1}` : 'Start tossing'}</button></div><div class="ws-boards one">${soloBoard()}</div>`;
  } else if (t === 'match') {
    if (!ME) h = `<div class="ws-pre ws-box"><div><h2>Play somebody</h2><p>Log in to take on anyone in the league.</p></div>${login}</div>`;
    else {
      const mine = MATCHES.filter((m) => [m.a, m.b].includes(ME.key)), live = mine.filter((m) => m.status === 'live').sort((a, b) => (b.due === ME.key) - (a.due === ME.key)), rest = MATCHES.filter((m) => m.status === 'live' && !mine.includes(m)), done = MATCHES.filter((m) => m.status !== 'live'), busyWith = live.map((m) => (m.a === ME.key ? m.b : m.a));
      h = `${live.length ? box('Your matches', '', `<div class="ws-ms">${live.map(line).join('')}</div>`) : ''}
      <div class="ws-box ws-new"><div class="ws-bh"><h2>New match</h2></div><div class="ws-guys">${GUYS.filter((g) => g.key !== ME.key).map((g) => `<button type="button" data-g="${g.key}" aria-pressed="${pick === g.key}">${face(g.key)}<b>${esc(name(g.key))}</b>${busyWith.includes(g.key) ? '<small>Playing now</small>' : ''}</button>`).join('')}</div>
      <div class="ws-set"><span>First to</span>${seg('sm', SET.targets, target, 'data-to')}<button class="ws-go" type="button" data-chal${pick ? '' : ' disabled'}>${pick ? (busyWith.includes(pick) ? 'Open your match' : `Challenge ${esc(name(pick))}`) : 'Pick someone'}</button></div></div>
      <div class="ws-boards">${rest.length ? box('Going on now', 'Tap to watch', `<div class="ws-ms">${rest.map(line).join('')}</div>`) : ''}${matchBoard()}${done.length ? box('Finished', '', `<div class="ws-ms">${done.slice(0, 8).map(line).join('')}</div>`) : ''}</div>`;
    }
  } else {
    const opt = (v) => GUYS.map((g) => `<option value="${g.key}"${g.key === v ? ' selected' : ''}>${esc(name(g.key))}</option>`).join(''); if (!NAMES[two[0]]) two[0] = ME?.key ?? GUYS[0].key; if (!NAMES[two[1]] || two[1] === two[0]) two[1] = GUYS.find((g) => g.key !== two[0]).key;
    h = `<div class="ws-box ws-new"><div class="ws-bh"><h2>Pass it back and forth</h2></div><p class="ws-sub">Three washers each, then hand over the phone. Doesn’t count for the records.</p><div class="ws-two">${[0, 1].map((i) => `<label>${face(two[i])}<select data-two-at="${i}" aria-label="Player ${i + 1}">${opt(two[i])}</select></label>`).join('<i>vs</i>')}</div>
    <div class="ws-set"><span>First to</span>${seg('sm', SET.targets, target, 'data-to')}<button class="ws-go" type="button" data-two>Play</button></div></div>`;
  }
  $('#wsHome').innerHTML = h; show('home');
}
async function challenge(opp, tgt) {
  if (DEMO) { const m = MATCHES.find((x) => x.status === 'live' && [x.a, x.b].includes(opp) && [x.a, x.b].includes(ME.key)) ?? merge({ id: 100 + MATCHES.length, a: ME.key, b: opp, target: tgt, tosses: [], sa: 0, sb: 0, due: ME.key, status: 'live', winner: null, last_at: new Date().toISOString() }); return openMatch(m); }
  const { data, error } = await sb.rpc('washer_challenge', { opp, tgt }); if (error || !data?.id) return alertIn(err(error)); merge(data); openMatch(MATCHES.find((m) => m.id === data.id));
}
const alertIn = (t) => { if (O) say(esc(t)); else { let p = $('#wsHome .ws-err'); if (!p) { p = document.createElement('p'); p.className = 'ws-err'; p.setAttribute('role', 'alert'); $('#wsHome .ws-new').append(p); } p.textContent = t; } };

if ($('#wsTabs')) {
  const SND = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/>${on ? '<path d="M15.500 9q2 3 0 6M18.300 6.500q3.700 5.500 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
  const paintSnd = () => { $('#wsSnd').innerHTML = SND(sound.on); $('#wsSnd').setAttribute('aria-pressed', sound.on); }; paintSnd(); sound.listen();
  const paintWay = () => { const l = [...$('#wsWay').children]; l.forEach((b) => b.setAttribute('aria-pressed', b.dataset.way === way)); $('#wsWay').style.setProperty('--i', way === 'swing' ? 1 : 0); }; paintWay();
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) home(d.tab); else if (b.id === 'wsBack' || 'home' in d) home(O?.kind === 'match' ? 'match' : O?.kind === 'phone' ? 'phone' : 'solo');
    else if (b.id === 'wsSnd') { sound.setOn(!sound.on); paintSnd(); }
    else if ('solo' in d) startSolo(); else if (d.m) openMatch(MATCHES.find((m) => m.id === +d.m));
    else if (d.g) { pick = pick === d.g ? null : d.g; home(); } else if (d.to) { target = +d.to; const s = b.parentElement; s.style.setProperty('--i', SET.targets.indexOf(target)); [...s.children].forEach((x) => x.setAttribute('aria-pressed', x === b)); }
    else if ('chal' in d) { b.disabled = true; await challenge(pick, target); b.disabled = false; }
    else if ('two' in d) { store.set('two', two); open({ kind: 'phone', a: O?.kind === 'phone' ? O.b : two[0], b: O?.kind === 'phone' ? O.a : two[1], t: [], target: O?.target ?? target }); }
    else if ('ready' in d) { $('#wsOver').hidden = true; status(); }
    else if ('again' in d) { b.disabled = true; await challenge(O.a === ME.key ? O.b : O.a, O.target); b.disabled = false; }
    else if ('watch' in d) { const m = MATCHES.find((x) => x.id === O.id); if (m) openMatch(m, true); }
    else if (d.way) { way = d.way; store.set('way', way); paintWay(); F.drop(); if (O && !busy) status(); }
    else if ('skip' in d) { run++; F.stop(); busy = false; shown = O.t.length; lay(shown, shown === from(shown)); status(); next(); }
    else if ('nudge' in d) { b.disabled = true; const { error } = DEMO ? {} : await sb.rpc('washer_nudge', { mid: O.id }); b.textContent = error ? 'One a day' : 'Nudged'; }
    else if ('off' in d) { if (!d.sure) { d.sure = 1; b.textContent = 'Tap again'; return; } const { error } = DEMO ? {} : await sb.rpc('washer_cancel', { mid: O.id }); if (error) return say(esc(err(error))); MATCHES = MATCHES.filter((m) => m.id !== O.id); home('match'); }
  });
  root.addEventListener('change', (e) => { const i = e.target.dataset?.twoAt; if (i == null) return; const o = 1 - i; if (two[o] === e.target.value) two[o] = two[i]; two[i] = e.target.value; home('phone'); });
  new ResizeObserver(() => { if (root.dataset.view === 'play') { F.size(); follow(); } }).observe(yard);
  document.fonts?.load('20px "Rotundo 440"').then(() => F.draw()).catch(() => {});
  const byHash = () => { const m = /^#m-(\d+)$/.exec(location.hash); if (m) { if (O?.id === +m[1]) return true; const x = MATCHES.find((y) => y.id === +m[1]); if (x) { openMatch(x); return true; } } return false; };
  const route = () => { if (byHash()) return; const t = location.hash.slice(1); home(['match', 'phone'].includes(t) ? t : /^m-/.test(t) ? 'match' : 'solo'); };
  addEventListener('popstate', route); addEventListener('hashchange', (e) => { if (e.isTrusted && root.dataset.view !== 'load') byHash(); });
  // his tosses come in while you're here; coming back to the page catches up on whatever was missed
  const took = (m) => { merge(m); if (O?.kind === 'match' && O.id === m.id) { const x = MATCHES.find((y) => y.id === m.id); if (x.tosses.length > O.t.length) O.t = [...x.tosses]; O.status = x.status; if (x.status === 'forfeit') { O.live = false; O.winner = x.winner; } if (over) return; store.set('seen:' + m.id, O.t.length); pump(); } else if (!O && tab === 'match' && root.dataset.view === 'home') home('match', true); };
  let last = Date.now();
  const again = async () => { if (!ME || DEMO || Date.now() - last < 4000) return; last = Date.now(); const { data } = await sb.from('washer_matches').select('*').order('last_at', { ascending: false }).limit(50); (data || []).forEach((m) => { const x = MATCHES.find((y) => y.id === m.id); if (!x || x.tosses.length !== m.tosses.length || x.status !== m.status) took(m); }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
  (async () => {
    ME = DEMO ? { key: 'schilling' } : await currentMember().catch(() => null); await load().catch(() => {});
    if (ME && !DEMO) sb.channel('washers').on('postgres_changes', { event: '*', schema: 'public', table: 'washer_matches' }, ({ eventType, new: n, old }) => { if (eventType === 'DELETE') { MATCHES = MATCHES.filter((m) => m.id !== old.id); if (O?.id === old.id) home('match'); } else if (n?.tosses) took(n); else { last = 0; again(); } }).subscribe();
    if (Q.get('demo') === 'match') openMatch(MATCHES[0]); else route();
  })();
}
$('.ws-ib').addEventListener('click', (e) => { const h = $('#wsHow'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', !h.hidden); });
