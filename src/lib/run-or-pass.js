// RPO, the run or pass game (/rpo/). A game file (public/run-or-pass/<id>.json) is a list of plays; this walks through it: a call waits for
// run or pass, everything else (kicks, flags, kneel-downs) just plays. Field: run-or-pass-field.js. Scoring: run-or-pass-score.js.
// Saved after every call, on the device and on his account (rop_save, migration 082), so he picks up where he left off anywhere.
// ?demo = made-up scores, nothing saved. Not logged in = Free Play only, kept on the device.
import { sb, currentMember } from './supabase.js';
import { effectSound } from './audio-mix.js';
import { music, SOUNDS, effect } from './run-or-pass-music.js';
import { pFace, pName } from './profile-link.js';
import { DATA_URL } from '../data/pages.js';
import { RUN_OR_PASS as SET } from '../data/league.js';
import LIST from '../data/run-or-pass-games.json';
import { PARTS, callsOf, score, weekNow, weekStart, seasonBoard, freeBoard, driveBoard } from './run-or-pass-score.js';
import { makeField } from './run-or-pass-field.js';

const root = document.getElementById('rp'), $ = (s) => root.querySelector(s), BASE = root.dataset.base;
const DEMO = new URLSearchParams(location.search).has('demo');
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const text = (q, t) => { $(q).textContent = t; };
const getJson = (f) => fetch(`${BASE}/run-or-pass/${f}.json`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const GAMES = Object.fromEntries(LIST.games.map((g) => [g.id, g]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rop-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rop-' + k, JSON.stringify(v)); } catch {} } };

let ME = null, NAMES = {}, KEY = {}, ROWS = [], F, DRIVES = [];      // ROWS: everyone's plays as saved
let view = 'load', tab = 'd', kind = 'sb', part = 'd', g = null, S = null, wake = null, boardWeek = 0;
const WEEK = Math.min(weekNow(), LIST.weekly.length - 1), OVER = weekNow() >= LIST.weekly.length;
const weekly = () => LIST.weekly[WEEK];
const isWeekly = (id) => !OVER && id === weekly();
// this week's game and the ones to come stay off the list of old games until their week is over
const freeGames = () => LIST.games.filter((x) => { const i = LIST.weekly.indexOf(x.id); return i < 0 || i < WEEK || OVER; });

// Perfect 10: the drive he's in the middle of, else the one he was last shown, else a random one he hasn't played (null = played them all)
const myDrives = () => ROWS.filter((r) => r.part === 'p' && r.member_key === (ME?.key ?? 'guest'));
function nextDrive() {
  const rows = myDrives(), going = rows.find((r) => !r.done_at && r.calls && KEY[r.game]); if (going) return going.game;
  const left = DRIVES.filter((id) => !rows.some((r) => r.game === id && r.done_at)), k = 'drive:' + (ME?.key ?? 'guest'), shown = store.get(k); if (left.includes(shown)) return shown;
  const id = left[Math.floor(Math.random() * left.length)] ?? null; if (id) store.set(k, id); return id;
}

/* ---------- saving ---------- */
const mineKey = () => 'plays:' + (ME ? ME.key : 'guest');
const mine = (id) => ROWS.find((r) => r.member_key === (ME?.key ?? 'guest') && r.game === id);
// a game that was a Game of the Week when he played it but isn't any more (the list changed) counts as an old game
const fixWeek = (r) => (r.week && LIST.weekly[Math.round((Date.parse(r.week) - Date.parse(weekStart(0))) / 6048e5)] !== r.game ? { ...r, week: null } : r);
const keep = (r0) => {                                   // the longer of two copies of the same play wins
  const r = fixWeek(r0), i = ROWS.findIndex((x) => x.member_key === r.member_key && x.game === r.game);
  if (i < 0) ROWS.push(r); else if (r.done_at || (r.calls + r.drives).length >= (ROWS[i].calls + ROWS[i].drives).length) ROWS[i] = { ...ROWS[i], ...r };
};
const saveHere = () => { if (!DEMO) store.set(mineKey(), ROWS.filter((r) => r.member_key === (ME?.key ?? 'guest'))); };
const send = async (r) => {
  if (!ME || DEMO) return;
  try { const { data } = await sb.rpc('rop_save', { g: r.game, p: r.part, w: r.week, c: r.calls, dr: r.drives, n: r.total }); if (data?.member_key) { keep(data); r.sent = (data.calls + data.drives).length; saveHere(); } } catch {}
};
async function loadRows() {
  if (!ME || DEMO) return;
  const got = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await sb.from('rop_plays').select('member_key,game,part,week,calls,drives,total,done_at').order('started_at').range(at, at + 999);
    if (error) return; got.push(...data); if (data.length < 1000) break;
  }
  const here = ROWS.filter((r) => r.member_key === ME.key); ROWS = got.map(fixWeek); here.forEach(keep);
  for (const r of here) { const s = got.find((x) => x.member_key === r.member_key && x.game === r.game); if (!s || (!s.done_at && (s.calls + s.drives).length < (r.calls + r.drives).length)) send(r); }   // played with no signal
}
const demoRows = () => {
  const who = ['schilling', 'coyne', 'greg', 'scarpitti', 'garrett', 'hayden', 'anthony', 'graham'], out = []; let z = 7;
  const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
  const add = (w, id, wk, p, some) => { const L = callsOf(KEY[id], p), sk = 0.5 + rnd() * 0.3; out.push({ member_key: w, game: id, part: p, week: wk, total: L.length, calls: L.slice(0, some ?? L.length).map((c) => (rnd() < sk ? c.c : c.c === 'P' ? 'R' : 'P')).join(''), drives: p === 'd' ? [...KEY[id].w].map((d) => (rnd() < 0.5 ? d : 'N')).join('') : p === 'p' ? 'ABCD'[(rnd() * 4) | 0] : '', done_at: some ? null : `2026-12-${String(12 + (out.length % 17)).padStart(2, '0')}T20:00Z` }); };
  who.slice(1, 6).forEach((w) => add(w, weekly(), weekStart(WEEK), 'd')); add('anthony', weekly(), weekStart(WEEK), 'd', 14);
  who.forEach((w, i) => LIST.games.slice(-25).slice(i, i + 2 + ((i * 3) % 5)).forEach((x, j) => add(w, x.id, null, j % 3 ? 'd' : 'f')));
  who.forEach((w, i) => DRIVES.slice(i * 9, i * 9 + 3 + ((i * 5) % 8)).forEach((id, j) => { add(w, id, null, 'p'); if (i % 3 === 1 && j === 2) out.at(-1).calls = KEY[id].c; }));
  return out;
};
const partName = (p) => PARTS.find((x) => x[0] === p)[1], tabOf = (p) => (p === 'd' || p === 'p' ? p : 'f');
const scored = (r) => { const k = KEY[r.game]; if (!k) return null; const L = callsOf(k, r.part), s = score(r.calls, L, k, r.part, r.drives); return L.length === r.total ? { who: r.member_key, r, s, total: s.total, week: r.week, scorer: r.part === 'p' && r.drives === k.t } : null; };
const finished = (f) => ROWS.filter((r) => r.done_at && r.member_key !== 'guest' && f(r)).map(scored).filter(Boolean);

/* ---------- words ---------- */
const ord = ['', '1st', '2nd', '3rd', '4th'], quarter = (q) => (q > 4 ? 'OT' : ord[q]);
const usual = (p) => p.p ?? 0.74;                        // a two-point try: teams throw about 74% of the time
const yards = (y) => (y > 0 ? `for ${y} yard${y === 1 ? '' : 's'}` : y < 0 ? `for a loss of ${-y}` : 'for no gain');
const tell = (p) => {
  const Q = p.qb || 'The quarterback', B = p.by, gain = yards(p.y);
  let s = { run: `${B || 'The runner'} runs ${gain}`, cmp: `${Q} to ${B || 'his receiver'} ${gain}`, inc: `${Q}, incomplete${B ? ' to ' + B : ''}`, sack: `${Q} is sacked ${gain}`, scr: `${Q} drops back, then runs ${gain}`,
    int: `${Q} is intercepted${B ? ' by ' + B : ''}`, two: `${p.c === 'P' ? `${Q} throws` : 'They run'} for two, ${p.ok ? 'good' : 'no good'}` }[p.w];
  if (p.fl) s += '. Fumble, lost'; if (p.td === 1) s += '. Touchdown'; if (p.td === -1) s += ', run back for a touchdown';
  return s + '.';
};
const down = (p) => (p.d ? `${ord[p.d]} & ${p.gl ? 'goal' : p.g}` : 'Go for two');
const where = (p) => { const own = p.o ? 110 - p.x : p.x - 10; return `${g.tm[p.o].n} ball on ${own === 50 ? 'the 50' : own < 50 ? `their own ${own}` : `the ${g.tm[1 - p.o].n} ${100 - own}`}`; };
const DSAY = { T: 'touchdown', F: 'field goal', N: 'no points' };
const DEND = { Touchdown: 'It ended in a touchdown', 'Field goal': 'It ended in a field goal', Punt: 'They punted', Turnover: 'They turned it over', 'Turnover on downs': 'They were stopped on 4th down', 'Missed field goal': 'They missed a field goal', 'Opp touchdown': 'The other team scored', 'End of half': 'The clock ran out', Safety: 'It ended in a safety' };
const dend = (j) => DEND[g.dw[j]] || 'No points';
const mark = (ok) => `<span class="rp-o${ok ? '' : ' x'}" title="${ok ? 'Correct' : 'Incorrect'}"><svg viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"><path d="${ok ? 'M4 13l5 5L20 6' : 'M6 6l12 12M18 6L6 18'}"/></svg></span>`;
// one play in the look-back rows, one pill: the word = what the play really was; full color + check = you called it, gray + X = you didn't
const played = (p, call) => `<span class="rp-pl ${call === p.c ? (p.c === 'P' ? 'p' : 'r') : 'no'}">${p.c === 'P' ? 'Pass' : 'Run'}${mark(call === p.c)}</span>`;
const pct = (q) => (q[0] ? Math.round((100 * q[1]) / q[0]) + '%' : '–');
const name = (k) => { const n = (NAMES[k] || k).toLowerCase(); return n[0].toUpperCase() + n.slice(1); };

/* ---------- sounds: 8-bit like the music (owner, Dec 2026), made in the browser, no files ---------- */
let ac = null, snd = store.get('snd', true), mus = store.get('mus', true);
const wakeSound = () => { if (!(snd || mus) || view !== 'play') return; try { effectSound(); ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} tune(); };
// the theme music: only while a game is being played, never over a team song, the radio or the podcast, or with the page put away
const song = music(() => ac, SET.music.vol);
const tune = () => { if (SET.music.on && mus && ac && view === 'play' && !document.hidden && !window.S4Song?.state?.()?.playing) song.on(SET.music.tunes[S?.part] ?? SET.music.tunes.f); else song.off(); };
const beeps = {}, beep = (id) => () => {
  if (!snd || !ac) return; if (!beeps[id]) { const r = effect(id); beeps[id] = ac.createBuffer(1, r.data.length, r.rate); beeps[id].copyToChannel(r.data, 0); }
  const q = ac.createBufferSource(); q.buffer = beeps[id]; q.connect(ac.destination); q.start();
};
const FX = Object.fromEntries(Object.keys(SOUNDS).map((id) => [id, beep(id)])); FX.td = () => { song.duck(1.6); beep('td')(); };
const soundIcon = () => { const b = $('#rpSnd'); b.innerHTML = `<svg viewBox="0 0 20 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5v5h3.2L10 15.5v-13L5.2 6.5z" fill="currentColor"/>${snd ? '<path d="M13.2 6.2q2 2.8 0 5.6M16 3.8q3.6 5.2 0 10.4"/>' : '<path d="M13.5 6.5l5 5M18.5 6.5l-5 5"/>'}</svg>`; b.setAttribute('aria-pressed', snd); b.setAttribute('aria-label', snd ? 'Sound on' : 'Sound off'); };

const musicIcon = () => { const b = $('#rpMus'); if (!b) return; b.innerHTML = `<svg viewBox="0 0 20 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 14V3.6l9-1.8v10.4"/><ellipse cx="4.7" cy="14.2" rx="2.4" ry="2" fill="currentColor"/><ellipse cx="13.7" cy="12.4" rx="2.4" ry="2" fill="currentColor"/>${mus ? '' : '<path d="M2.5 1.5l15 15" stroke="var(--line)" stroke-width="5"/><path d="M2.5 1.5l15 15"/>'}</svg>`; b.setAttribute('aria-pressed', mus); b.setAttribute('aria-label', mus ? 'Music on' : 'Music off'); };

/* ---------- the game on screen ---------- */
const wait = (ms) => new Promise((ok) => { const id = F.run; setTimeout(() => id === F.run && ok(), ms); });
const board = (p, s) => {
  ['a', 'h'].forEach((k, i) => { const e = $('.rp-tm.' + k), t = g.tm[i]; e.querySelector('b').textContent = innerWidth < 600 ? t.a : t.n; e.querySelector('span').textContent = s[i]; e.style.boxShadow = `inset 0 -5px ${t.c}`; e.classList.toggle('has', p.o === i && p.k === 'call'); });
  text('.rp-ck b', p.t || ''); text('.rp-ck small', p.q > 4 ? 'Overtime' : p.q ? ord[p.q] + ' quarter' : '');
};
const pop = (a, b = '', cls = '') => { const e = $('#rpPop'); if (!a) { e.classList.remove('up'); return; } e.innerHTML = `<b>${esc(a)}</b>${b ? `<p>${esc(b)}</p>` : ''}`; e.className = 'rp-pop up ' + cls; e.classList.toggle('low', e.offsetWidth > e.parentNode.clientWidth - 200); };
const sit = (big, small, team) => { text('#rpSit>b', big); text('#rpSit p span', small); const i = $('#rpSit i'); i.hidden = team == null; if (team != null) i.style.background = g.tm[team].c; };
// the real game's week + date, up the whole time he plays (owner, Dec 2026). A January or February game says which season it belongs to.
const realDay = (m) => {
  const d = m.day, bowl = m.name.startsWith('Super Bowl'), what = bowl ? m.name : m.sub.replace(/, \d{4} season$/, ''), year = m.sub.match(/(\d{4}) season/)?.[1];
  if (!d) return m.sub;
  return `${what}${!bowl && d.slice(0, 4) !== year ? `, ${year} season` : ''} · ${new Date(d + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })}`;
};
const corner = (h = '', hot = false) => { const e = $('#rpSit>span'); e.innerHTML = h; e.classList.toggle('hot', hot); };
const count = () => { if (S.part === 'p') return dcount(); const a = score(S.r.calls, S.K, S.key, S.part, S.r.drives), d = S.r.drives.at(-1); corner(`<em>${a.roll ? `${a.streak} in a row, +1` : `Call ${Math.min(Math.max(S.at, 1), S.K.length)} of ${S.K.length}`}</em>${S.part === 'd' && d ? `<small>Drive: ${{ T: 'TD', F: 'FG', N: 'no points' }[d]}</small>` : ''}`, a.roll); };
// Perfect 10's corner: which call, and whether it's still perfect
const dcount = () => { const n = S.r.calls.length, ok = [...S.r.calls].every((c, i) => c === S.K[i].c), at = `Call ${Math.min(Math.max(S.at, 1), S.K.length)} of ${S.K.length}`; corner(n && ok ? `<em>Perfect so far</em><small>${at}</small>` : `<em>${at}</em>`, !!n && ok); };
const buttons = (on) => { for (const k of ['R', 'P']) { const b = $('#rp' + k); b.disabled = !on; b.className = ''; } $('#rpRes').hidden = $('#rpDq').hidden = $('#rpWho').hidden = true; };
const answer = async (ok, head, big, small) => { $('#rpRes').classList.toggle('no', !ok); $('#rpRes>span').innerHTML = mark(ok).match(/<svg.*<\/svg>/)[0]; text('#rpRes h2', head); text('#rpRes strong', big); text('#rpRes p', small); $('#rpRes').hidden = false; await new Promise((f) => { wake = f; }); wake = null; buttons(false); pop(''); };
function tally() {
  const n = S.r.calls.length, a = score(S.r.calls, S.K, S.key, S.part, S.r.drives), him = S.rival;
  const b = him && score(him.c.slice(0, n), S.K, S.key, S.part, him.d), of = (q) => `${q[1]} of ${q[0]}`;
  $('#rpTally').innerHTML = (S.part === 'p' ? [['Right so far', of([n, a.right])], ['Passes right', of(a.P)], ['Runs right', of(a.R)]] : [[him ? 'You' : 'Your score', a.total], ...(him ? [[him.name, b.total]] : []), ['Passes right', of(a.P)], ['Runs right', of(a.R)]]).map((t) => `<div><b>${t[1]}</b><span>${esc(t[0])}</span></div>`).join('');
  const l = $('#rpLog'); l.innerHTML = S.K.slice(0, n).map((p, i) => played(p, S.r.calls[i])).join(''); l.scrollLeft = 1e6;
}
const save = () => { if (!S.real) return; S.r.done_at = S.r.calls.length === S.r.total ? new Date().toISOString() : null; keep(S.r); saveHere(); clearTimeout(save.t); if (S.r.done_at) send({ ...S.r }); else save.t = setTimeout(() => send({ ...S.r }), 600); };

const GROUND = '#ff9a45', AIR = '#7fd4f7', BAD = '#ff697b';
async function scored6(team, p) { F.flash = team ? 0 : 110; const id = F.flash; FX.td(); pop('Touchdown', g.tm[team].n, 'td'); board(p, p.e); F.confetti(team); await wait(1700); if (F.flash === id) F.flash = null; F.draw(); }
async function runPlay(p) {
  FX[p.c === 'P' ? 'pass' : 'run'](); const d = p.o ? -1 : 1, M = F.mid, side = M + p.lo * (p.w === 'run' ? 6 : 14), end = p.td === 1 ? (p.o ? 6 : 114) : Math.max(1, Math.min(119, p.x + d * p.y));
  if (p.w === 'run') await F.fly(end, (side + M) / 2, 0, GROUND, 1000);
  else if (p.w === 'scr') { await F.fly(p.x - d * 6, M + 4, 0, AIR, 420, { dash: 1 }); F.trail.push(F.live); await F.fly(end, side, 0, GROUND, 850); }
  else if (p.w === 'sack') await F.fly(end, M + 3, 0, BAD, 850, { end: 'x' });
  else if (p.w === 'cmp') await F.fly(end, side, Math.min(13, 4 + Math.abs(p.y) * 0.22), AIR, 850 + Math.min(700, Math.abs(p.y) * 16), { end: 'o' });
  else if (p.w === 'inc') await F.fly(p.x + d * (9 + Math.abs(p.lo) * 6), side, 5, AIR, 800, { end: 'x', dash: 1 });
  else if (p.w === 'int') await F.fly(Math.max(2, Math.min(118, p.x + d * p.air)), side, 6, BAD, 950, { end: 'x' });
  else await F.fly(p.ok ? (p.o ? 6 : 114) : p.x + d * 1.5, side, p.c === 'P' ? 3 : 0, p.c === 'P' ? AIR : GROUND, 700, { end: p.ok ? 'o' : 'x' });
  F.trail.push(F.live); F.live = null;
}
const NAME = { punt: 'Punt', ko: 'Kickoff', kneel: 'Kneel down', spike: 'Spike', flag: 'Flag', odd: 'Busted play', fg: 'Field goal try', xp: 'Extra point' };
// everything that isn't a call
async function other(p) {
  if (p.k === 'open') {                                  // a picked drive starts: how does it end?
    const q = p.to, [us, them] = [q.s[q.o], q.s[1 - q.o]], team = g.tm[q.o].n; F.trail = []; F.pin = false; F.los = F.fd = null; F.put(q.x); board(q, q.s); sit(`Drive ${p.j + 1} of ${g.dr.length}`, where(q), q.o); F.draw(); await F.pan(q.x, 500);
    const spot = `${team} ball, ${us === them ? `tied ${us} to ${them}` : us > them ? `up ${us} to ${them}` : `down ${them} to ${us}`}`;
    if (S.r.drives[p.j]) { pop(q.q > 4 ? `Overtime, ${q.t}` : `${ord[q.q]} quarter, ${q.t}`, spot); await wait(1500); pop(''); count(); return; }
    buttons(false); $('#rpDq').hidden = false; corner(''); pop('How does this drive end?', spot); const d = await new Promise((ok) => { S.pickDrive = ok; }); S.pickDrive = null; $('#rpDq').hidden = true; FX.pick(); S.r.drives += d; save(); count(); pop(''); return;
  }
  if (p.k === 'end') {                                   // and it's over (already seen if he picked up after it)
    if (S.r.drives.length > p.j + 1) return; const d = S.r.drives[p.j], ok = d === S.key.w[p.j]; tally(); FX[ok ? 'wow' : 'no'](); F.los = F.fd = null; F.pin = false; F.draw(); sit('Drive over', dend(p.j), null); corner('');
    await answer(ok, ok ? `Called it, +${SET.drive[d]}` : 'Incorrect', `You said ${DSAY[d]}. ${dend(p.j)}.`, `${score(S.r.calls, S.K, S.key, S.part, S.r.drives).drives} of ${p.j + 1} drives called right.`); return;
  }
  if (p.k === 'qtr') { pop(p.q === 3 ? 'Halftime' : `End of the ${quarter(p.q - 1)}`); F.trail = []; await wait(1100); pop(''); return; }
  const kick = p.k === 'ko' || p.k === 'xp', M = F.mid; F.los = kick ? null : p.x; F.fd = null; F.off = p.o; F.pin = !kick; if (p.x != null) F.put(p.x); sit(NAME[p.k], 'No call on this one', null); board(p, p.s); F.draw();
  if (p.k === 'ko' || p.k === 'punt') {
    F.trail = []; if (p.x != null) await F.pan(p.x, 300); FX.kick(); pop(NAME[p.k], p.td != null ? 'Run all the way back' : '');
    await F.fly(p.nx ?? (p.td != null ? (p.td ? 6 : 114) : 60), M, 11, '#fff', 1150); F.live = null; if (p.td != null) await scored6(p.td, p); else await wait(350);
  } else if (p.k === 'fg' || p.k === 'xp') {
    await F.pan(p.o ? 12 : 108, 350); FX.kick(); await F.fly(p.o ? -1 : 121, M + (p.ok ? 0 : 8), 9, p.ok ? '#8aebc1' : BAD, 950); F.ball.z = 0;
    pop(p.k === 'fg' ? (p.ok ? `${p.yd}-yard field goal` : 'Field goal no good') : `Extra point ${p.ok ? 'good' : 'no good'}`); board(p, p.e); await wait(800); F.live = null; F.trail = [];
  } else {
    pop(p.k === 'flag' ? `Flag on the ${g.tm[p.on].n}` : NAME[p.k], p.k === 'flag' ? p.pn + (p.pc ? `. A ${p.pc === 'P' ? 'pass' : 'run'}, but it doesn't count.` : '') : p.k === 'odd' ? "Bad snap or trick play, so nobody's call counts." : '');
    await wait(700); if (p.nx != null && p.k === 'flag') { F.pin = false; const a = F.ball.x; await F.anim(500, (t) => { F.ball.x = a + (p.nx - a) * t; }); } await wait(650);
  }
  board(p, p.e); pop('');
}
async function call(p) {
  F.off = p.o; F.los = p.x; F.fd = p.d && !p.gl ? p.x + (p.o ? -p.g : p.g) : null; F.put(p.x); F.pin = true; if (S.team !== p.o) { F.trail = []; S.team = p.o; }
  buttons(false); sit(down(p), where(p), p.o); S.at = S.r.calls.length + 1; F.draw(); count(); board(p, p.s); pop(''); await F.pan(p.x + (p.o ? -9 : 9), 380); buttons(true);
  const you = await new Promise((ok) => { S.pick = ok; }); S.pick = null; const i = S.r.calls.length, was = score(S.r.calls, S.K, S.key, S.part, S.r.drives).rollPts; FX.pick(); buttons(false); $('#rp' + you).className = 'pick';
  // Perfect 10's last play is the touchdown: who scores it? Asked after his run or pass, and saved together with it
  if (S.part === 'p' && i === S.K.length - 1) {
    const w = $('#rpWho'); w.innerHTML = g.who.map((n, j) => `<button type="button" data-w="${'ABCD'[j]}">${esc(n)}</button>`).join(''); w.hidden = false; pop('Who scores it?', 'This play is the touchdown. +1 bonus.');
    S.r.drives = await new Promise((ok) => { S.pickWho = ok; }); S.pickWho = null; w.hidden = true; pop(''); FX.pick();
  }
  S.r.calls += you; save();
  await runPlay(p); const ok = you === p.c, up = S.part !== 'p' && score(S.r.calls, S.K, S.key, S.part, S.r.drives).rollPts > was; tally(); count(); FX[ok ? (S.K[i].s ? 'wow' : 'yes') : 'no']();
  if (p.td) scored6(p.td === 1 ? p.o : 1 - p.o, p); else { pop(p.c === 'P' ? 'Pass' : 'Run', '', p.c); board(p, p.e); }
  if (S.part === 'p' && p === S.K10) { const him = g.who['ABCD'.indexOf(S.r.drives)], hit = S.r.drives === S.key.t; await answer(ok, ok ? 'Correct' : 'Incorrect', `You said ${you === 'P' ? 'pass' : 'run'}. ${tell(p)}`, hit ? `You named the scorer, +1.` : `You had ${him} scoring.`); return; }
  await answer(ok, ok ? (up ? 'Correct, +1' : 'Correct') : 'Incorrect', `You said ${you === 'P' ? 'pass' : 'run'}. ${tell(p)}`, `Teams pass here ${Math.round(100 * usual(p))}% of the time.`);
}
// what gets played: the picked drives, each opened with "how does it end" and closed with the answer, or everything from a point on
function playlist(key, pt) {
  const L = g.its; if (pt === 'p') return L; if (pt !== 'd') { let n = pt === 'h' ? key.h : pt === 'l' ? key.l : -1; if (n < 0) return L; const at = L.findIndex((p) => p.k === 'call' && n-- === 0); return L.slice(at); }
  const o = []; let j = -1;
  L.forEach((p, i) => { const k = g.dr.indexOf(p.v); if (k < 0 || p.k === 'ko' || p.k === 'qtr') return; if (k !== j) { if (j >= 0) o.push({ k: 'end', j }); o.push({ k: 'open', j: k, to: L.slice(i).find((q) => q.k === 'call') }); j = k; } o.push(p); });
  o.push({ k: 'end', j }); return o;
}
async function play() {
  const id = g.id, old = mine(id), real = !old || !old.done_at; if (old && real) part = old.part;
  const key = KEY[id], K = callsOf(key, part), week = isWeekly(id) ? weekStart(WEEK) : null;
  S = { part, key, K, L: null, real, team: -1, at: 0, r: old && real ? { ...old } : { member_key: ME?.key ?? 'guest', game: id, part, week, calls: '', drives: '', total: K.length, done_at: null } };
  const best = part !== 'p' && rivals(id, part)[0]; S.rival = best && { c: best.r.calls, d: best.r.drives, name: name(best.who) };
  show('play'); F.empty(); const run = F.run; buttons(false); tally(); wakeSound(); toGame();
  const L = playlist(key, part); S.L = L.filter((p) => p.k === 'call'); S.K10 = part === 'p' ? S.L.at(-1) : null; let i = 0; if (S.r.calls) for (let k = 0; k < S.r.calls.length; i++) if (L[i].k === 'call') k++;   // picking up where he left it
  for (; i < L.length; i++) { await (L[i].k === 'call' ? call(L[i]) : other(L[i])); if (run !== F.run) return; }
  if (part === 'p') { if (S.r.calls === key.c) { FX.td(); pop('Perfect 10!', '', 'td'); F.confetti(L[0].o); await wait(2400); if (run !== F.run) return; } finishDrive(S.r); return; }
  finish(S.r, S.real);
}
// the best finished score on the same part of the same game, not his own
const rivals = (id, pt) => finished((r) => r.game === id && r.part === pt && r.member_key !== ME?.key).sort((a, b) => b.total - a.total);

/* ---------- the end ---------- */
const who = (k) => `<span class="rp-who">${pFace(k, `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" onerror="this.style.visibility='hidden'">`)}${pName(k, `<b>${esc(name(k))}</b>`)}</span>`;
function finish(r, real) {
  show('end'); F.empty(); board({ q: 0, t: 'Final' }, g.f); sit('Final', GAMES[g.id].name, null); corner('');
  const key = KEY[g.id], K = callsOf(key, r.part), L = playlist(key, r.part).filter((p) => p.k === 'call'), a = score(r.calls, K, key, r.part, r.drives), top = rivals(g.id, r.part)[0];
  const v = top?.s, them = v ? name(top.who) : '', nP = K.filter((p) => p.c === 'P').length;
  const cols = [['You', a], ...(v ? [[them, v]] : [])];
  const line = (n, f) => `<tr><td>${n}</td>${cols.map((c) => `<td>${pct(f(c[1]))}</td>`).join('')}</tr>`;
  const bar = (n, p, t) => { const q = Math.round((100 * p) / t); return `<div><span>${esc(n)}</span><b>Run ${100 - q}%</b><span class="rp-bar"><i style="width:${100 - q}%"></i><i></i></span><b>Pass ${q}%</b></div>`; };
  const rate = (q) => (q[0] ? (100 * q[1]) / q[0] : 0), gap = rate(a.P) - rate(a.R), qs = [...new Set(L.map((p) => p.q))];
  const all = finished((o) => o.game === g.id && o.part === r.part).sort((m, n) => n.total - m.total);
  $('#rpEnd').innerHTML = `<h2>${!v ? `You scored ${a.total}` : `${a.total > v.total ? `You beat ${them}` : a.total === v.total ? `You tied ${them}` : `${them} got you`}, ${a.total} to ${v.total}`}</h2>
  <div class="rp-two"><div style="--c:var(--pass)"><b>${pct(a.P)}</b><span>Passes right<br>${a.P[1]} of ${a.P[0]}</span></div><div style="--c:var(--run)"><b>${pct(a.R)}</b><span>Runs right<br>${a.R[1]} of ${a.R[0]}</span></div></div>
  <p class="rp-big">${Math.abs(gap) < 5 ? 'You read passes and runs about the same.' : `You read ${gap > 0 ? 'passes better than runs' : 'runs better than passes'}.`} Best streak ${a.best}. Surprises you saw coming: ${a.saw}.${real ? '' : "${mine(g.id)?.part === r.part ? ' This one was just for fun. Your first score stands.' : ' This one was just for fun.'}"}</p>
  <table class="rp-sum"><tr><td>Passes and runs, averaged</td><td>${a.base}</td></tr>${r.part === 'd' ? `<tr><td>Drives you called (${a.drives} of ${g.dr.length})</td><td>+${a.drivePts}</td></tr>` : ''}<tr><td>On a roll</td><td>+${a.rollPts}</td></tr><tr class="all"><td>Your score</td><td>${a.total}</td></tr></table>
  ${all.length ? `<h2>${isWeekly(g.id) ? 'This week' : `${GAMES[g.id].name}, everyone's score`}</h2>${gameTable(all)}` : ''}
  ${r.part === 'd' ? `<h2>Calling the drive</h2><ul class="rp-dl">${g.dr.map((_, j) => { const d = r.drives[j], ok = d === key.w[j]; return `<li>${mark(ok)}<div>${dend(j)}<br><span>You said ${DSAY[d]}</span></div><b>${ok ? '+' + SET.drive[d] : '0'}</b></li>`; }).join('')}</ul>` : ''}
  <h2>Every call</h2><p>The word is what the play was. In color, you called it. In gray, you missed it.</p><div class="rp-q">${qs.map((q) => `<div><span>${quarter(q)}</span><div>${L.map((p, i) => (p.q === q ? played(p, r.calls[i]) : '')).join('')}</div></div>`).join('')}</div>
  <h2>What you called</h2><p>You said run ${a.n - a.p} times and pass ${a.p} times. The game had ${K.length - nP} runs and ${nP} passes.</p><div class="rp-mix">${bar('You', a.p, a.n)}${v ? bar(them, v.p, v.n) : ''}${bar('The game', nP, K.length)}</div>
  <h2>Right calls</h2><table class="rp-sum"><tr><th></th>${cols.map((c) => `<th>${esc(c[0])}</th>`).join('')}</tr>${line(`Passes (${a.P[0]})`, (s) => s.P)}${line(`Runs (${a.R[0]})`, (s) => s.R)}${['1st down', '2nd down', '3rd down', '4th down, 2-pt tries'].map((n, i) => (a.downs[i][0] ? line(`${n} (${a.downs[i][0]})`, (s) => s.downs[i]) : '')).join('')}</table>
  <button class="rp-go" type="button" data-back>${isWeekly(g.id) ? 'See the standings' : 'Pick another game'}</button>`;
  if (view === 'end') toGame();
}

// Perfect 10: how many he got, every call, who scored it, and straight on to the next one
const driveTable = (b) => { const same = (x) => [x.perfect, x.best, x.scorers, x.avg.toFixed(1)].join(); return table(['', '', 'Drives', 'Avg', 'Best', 'Scorers', '10s'], b.map((x, i) => row(x.who, [place(b, i, same), who(x.who), x.n, x.avg.toFixed(1), x.best, x.scorers, x.perfect])), 'free ten'); };
const allDrives = () => driveBoard(finished((r) => r.part === 'p'));
// the Hall of Fame: every perfect 10 ever called, newest first. The first one ever keeps its tag, and a star = he named the scorer too.
let allHof = false;
const HOF = 8;
const perfects = () => finished((r) => r.part === 'p').filter((x) => x.s.right === x.s.n).sort((a, b) => Date.parse(b.r.done_at) - Date.parse(a.r.done_at));
const calledOn = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
const happy = (k) => `<img src="${DATA_URL}avatars-won/${esc(k)}.svg" alt="" width="98" height="105" loading="lazy" onerror="this.onerror=null;this.src=this.src.replace('avatars-won','avatars-dance')">`;
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.6l6-.9z"/></svg>';
function hall() {
  const b = perfects(), show = allHof ? b : b.slice(0, HOF);
  return `<div class="rp-hof"><div class="rp-bh"><h2>Hall of Fame</h2><span>${b.length ? `${b.length} perfect 10${b.length === 1 ? '' : 's'}` : ''}</span></div>${b.length ? `<ul>${show.map((x) => { const d = GAMES[x.r.game]; return `<li class="${x.who === ME?.key ? 'me' : ''}">${pFace(x.who, happy(x.who))}${x === b.at(-1) ? '<em>First ever</em>' : ''}<h3>${pName(x.who, esc(name(x.who)))}</h3><p>${esc(d.name)}<br>${esc(d.sub.replace(/, (\d{4}) season$/, ', $1'))}</p><time>${calledOn(x.r.done_at)}</time>${x.scorer ? `<p class="s">${STAR}Named the scorer</p>` : ''}</li>`; }).join('')}</ul>${b.length > show.length ? `<button class="rp-lnk" type="button" data-hof>Show all ${b.length}</button>` : ''}` : `<div class="none"><i>?</i><p><b>Nobody's in yet.</b> Call all 10 right and your face goes up here for good, with the drive and the day you did it.</p></div>`}</div>`;
}
function finishDrive(r) {
  show('end'); F.empty(); const key = KEY[r.game], a = score(r.calls, callsOf(key, 'p'), key, 'p'), last = g.its.at(-1), b = allDrives(), hit = r.drives === key.t, nm = (l) => esc(g.who['ABCD'.indexOf(l)]);
  board({ q: last.q, t: last.t }, last.e); sit(GAMES[r.game].name, GAMES[r.game].sub, null); $('#rpDay').hidden = true; corner('');
  const me = driveBoard(myDrives().filter((x) => x.done_at).map(scored).filter(Boolean))[0], box = (n, one, many, c) => `<div style="--c:${c}"><b>${n}</b><span>${n === 1 ? one : many}</span></div>`;
  $('#rpEnd').innerHTML = `<h2>${a.right === a.n ? 'Perfect 10!' : `${a.right} of ${a.n}`}</h2>
  ${a.right === a.n && ME ? `<div class="rp-in">${happy(ME.key)}<p><b>You're in the Hall of Fame.</b>${perfects().length < 2 ? ' The first one ever.' : ''}</p></div>` : ''}
  <p class="rp-big">${a.right === a.n - 1 ? 'One call away. ' : ''}${hit ? `You named the scorer, ${nm(key.t)}. <b>+1</b>` : `${nm(key.t)} scored it. You said ${nm(r.drives)}.`}</p>
  <div class="rp-dp">${g.its.filter((p) => p.k === 'call').map((p, i) => played(p, r.calls[i])).join('')}</div>
  <p>The word is what the play was. In color, you called it. In gray, you missed it.</p>
  <button class="rp-go" type="button" data-next>Next drive</button>
  <div class="rp-two three">${box(me.perfect, 'Perfect 10', 'Perfect 10s', 'var(--mint)')}${box(me.scorers, 'Scorer named', 'Scorers named', 'var(--gold)')}${box(me.n, 'Drive played', 'Drives played', 'var(--ink)')}</div>
  ${ME && b.length ? `<h2>Leaderboard</h2>${driveTable(b)}` : ''}`;
  if (view === 'end') toGame();
}

/* ---------- leaderboards ---------- */
const table = (head, rows, cls = '') => `<table class="rp-t ${cls}"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`;
const row = (k, cells, wait) => // cells: [text, columns it takes]
  `<tr class="${k === ME?.key ? 'me' : ''}${wait ? ' wait' : ''}">${cells.map((c) => (Array.isArray(c) ? `<td colspan="${c[1]}">${c[0]}</td>` : `<td>${c}</td>`)).join('')}</tr>`;
const place = (list, i, f) => { const p = list.findIndex((x) => f(x) === f(list[i])); return p + 1; };      // ties share a place
const gameTable = (all, extra = []) => table(['', '', 'Passes', 'Runs', 'Score'], [...all.map((x, i) => row(x.who, [place(all, i, (y) => y.total), who(x.who), pct(x.s.P), pct(x.s.R), x.total])), ...extra]);
const arrow = (d, off) => `<button type="button" data-week="${d}" aria-label="${d < 0 ? 'Week before' : 'Week after'}"${off ? ' disabled' : ''}><svg viewBox="0 0 10 12" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M8 2v8L2 6z' : 'M2 2v8l6-4z'}"/></svg></button>`;
const day = (w) => new Date(w + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
// the old games' leaderboard, one for 5 Drives and one for full games (2nd half + last 5 minutes, from when you could pick those, count as full)
const oldBoard = () => {
  const b = freeBoard(finished((r) => !r.week && tabOf(r.part) === tab)), rank = b.filter((x) => x.in);
  return `<div><div class="rp-bh"><h2>${tab === 'd' ? 'Old games' : 'Leaderboard'}</h2><span>${SET.freeMin} games to be ranked</span></div>${b.length ? table(['', '', 'Games', 'Passes', 'Runs', 'Avg'], b.map((x, i) => row(x.who, [x.in ? place(rank, i, (y) => Math.round(y.avg)) : '', who(x.who), x.n, pct(x.P), pct(x.R), Math.round(x.avg)], !x.in)), 'free') : '<p class="rp-note">Nobody has finished one yet.</p>'}</div>`;
};
function boards() {
  const el = $('#rpBoards'), wk = weekStart(boardWeek); $('#rpOld').innerHTML = ME && view !== 'pre' && tab !== 'p' ? oldBoard() : '';
  if (view === 'pre') { const all = finished((r) => r.game === g.id && r.part === part).sort((a, b) => b.total - a.total); el.innerHTML = all.length ? `<div><div class="rp-bh"><h2>This game</h2><span>${partName(part)}</span></div>${gameTable(all)}</div>` : ''; return; }
  if (!ME || tab === 'f') { el.innerHTML = ''; return; }
  if (tab === 'p') { const b = allDrives(); el.innerHTML = hall() + `<div><div class="rp-bh"><h2>Leaderboard</h2><span>Most perfect 10s</span></div>${b.length ? driveTable(b) : '<p class="rp-note">Nobody has finished a drive yet.</p>'}</div>`; return; }
  const season = [...SET.seasons].reverse().find((s) => s.from <= wk) || SET.seasons[0], next = SET.seasons[SET.seasons.indexOf(season) + 1];
  const all = finished((r) => r.week === wk).sort((a, b) => b.total - a.total), going = ROWS.filter((r) => r.week === wk && !r.done_at && r.calls);
  const sum = seasonBoard(finished((r) => r.week && r.week >= season.from && (!next || r.week < next.from)).map((x) => ({ ...x, closed: x.week < weekStart(WEEK) || OVER })));
  el.innerHTML = `<div><div class="rp-bh"><h2>${boardWeek === WEEK ? 'This week' : `Week of ${day(wk)}`}</h2>${WEEK ? arrow(-1, !boardWeek) + arrow(1, boardWeek === WEEK) : ''}</div>${boardWeek === WEEK ? '' : `<p class="rp-note" style="border:0;margin:0;padding:0">${GAMES[LIST.weekly[boardWeek]].name}, ${GAMES[LIST.weekly[boardWeek]].sub}</p>`}
    ${all.length || going.length ? gameTable(all, going.map((r) => row(r.member_key, ['', who(r.member_key), [`Call ${r.calls.length + 1} of ${r.total}`, 3]], true))) : '<p class="rp-note">Nobody has played it yet. Go set the bar.</p>'}</div>
  <div><div class="rp-bh"><h2>Standings</h2><span>${season.name}</span></div>${sum.length ? table(['', '', 'Weeks', 'Won', 'Average', 'Total'], sum.map((x, i) => row(x.who, [place(sum, i, (y) => y.sum), who(x.who), x.n, x.wins, Math.round(x.avg), x.sum])), 'free') : '<p class="rp-note">Every weekly score adds up here.</p>'}</div>`;
}

/* ---------- getting around ---------- */
const slide = (el, i) => { el.style.setProperty('--i', i); [...el.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j)); };
const pinned = () => { let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0); const p = document.querySelector('.s4-pills-stick'); if (p?.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(p).top) || 0) + p.offsetHeight); return b; };
const toGame = () => scrollTo({ top: Math.max(0, $('#rpTv').getBoundingClientRect().top + scrollY - pinned() - 10), behavior: CALM ? 'auto' : 'smooth' });
function show(v) { view = v; root.dataset.view = v; if (ac) tune(); wake = null; pop(''); if (v !== 'load' && v !== 'free') F.size(); }
async function open(id) { const [d] = await Promise.all([g?.id === id ? g : getJson(GAMES[id].drive ? `drives/${id}` : id)]); g = d; F.teams(g.tm); text('#rpDay', realDay(GAMES[id])); $('#rpDay').hidden = false; }
// three ways to play, one tab each (the tab = the part saved): f Full Game, d 5 Drives (the Game of the Week on top, any old game under it), p Perfect 10
const HASH = { f: '#full', d: '', p: '#drive' };
async function home(t = tab) {
  if (t === 'p' && !DRIVES.length) t = 'd';
  tab = part = t; S = null; F.stop(); slide($('#rpTabs'), [...$('#rpTabs').children].findIndex((b) => b.dataset.tab === t)); if (location.hash !== HASH[t]) history.replaceState(null, '', location.pathname + location.search + HASH[t]);
  if (t === 'p') { const id = nextDrive(); if (id) await open(id); if (tab !== t) return; show('drive'); preDrive(id); return; }
  boardWeek = WEEK; if (t === 'd' && !OVER) { await open(weekly()); if (tab !== t) return; show('week'); games(); pregame(); return; }
  show('free'); games(); boards();
}
async function pick(id) { try { await open(id); } catch { return; } const r = mine(id); part = r && !r.done_at && tabOf(r.part) === tab ? r.part : tab; show('pre'); pregame(); scrollTo({ top: 0 }); }
// back from an old game in 5 Drives lands on the list, not up at the Game of the Week
async function back() { const old = tab === 'd' && g && !isWeekly(g.id); await home(); const top = old && view === 'week' ? $('#rpList').getBoundingClientRect().top + scrollY - pinned() - 16 : 0; scrollTo({ top }); }
function preDrive(id) {
  const go = $('#rpGo'), note = $('#rpNote'), r = id && mine(id); F.empty(); corner(''); go.disabled = !id; go.onclick = play; go.textContent = r?.calls ? `Pick up at call ${r.calls.length + 1}` : 'Start the drive';
  if (!id) { board({ q: 0, t: '' }, ['', '']); sit(SET.perfect.name, `All ${DRIVES.length} played`, null); note.textContent = "You've played every drive there is. More to come."; boards(); return; }
  const q = g.its.find((p) => p.k === 'call'), [us, them] = [q.s[q.o], q.s[1 - q.o]]; board(q, q.s); F.put(q.x); F.pan(q.x, 1); F.draw(); sit(GAMES[id].name, GAMES[id].sub, null);
  note.innerHTML = `${g.tm[q.o].n} ball, ${us === them ? `tied ${us} to ${them}` : us > them ? `up ${us} to ${them}` : `down ${them} to ${us}`}. <b>10 plays, and the last one's a touchdown.</b>`; boards();
}
function pregame() {
  const m = GAMES[g.id], r = mine(g.id), wk = view === 'week', half = r && !r.done_at; F.empty(); board({ q: 0, t: 'Pregame' }, [0, 0]); sit(m.name, m.sub, null); corner('');
  $('#rpHd').innerHTML = wk ? '<h2>Game of the Week</h2><span>New one Tuesday</span>' : `<h2>${partName(part)}</h2>`; const n = callsOf(KEY[g.id], part).length, go = $('#rpGo'), note = $('#rpNote'); go.disabled = false; go.onclick = play;
  const what = `${part === 'd' ? `${g.dr.length} drives, ` : ''}${n} calls`;
  if (half && tabOf(r.part) !== tab) { note.innerHTML = `You're ${r.calls.length} calls into this one in ${partName(tabOf(r.part))}. Finish it there first.`; go.textContent = `Go to ${partName(tabOf(r.part))}`; go.onclick = () => home(tabOf(r.part)).then(() => pick(m.id)); }
  else if (half) { note.innerHTML = `You're ${r.calls.length} calls in${wk ? '. Finish by Tuesday morning.' : `${r.part === tab ? '' : ` (${partName(r.part)})`}.`}`; go.textContent = `Pick up at call ${r.calls.length + 1}`; }
  else if (wk && !ME) { note.innerHTML = `${what}. Log in to play the Game of the Week.`; go.textContent = 'Log in'; go.onclick = () => { location.href = `${BASE}/login/`; }; }
  else if (r) { const s = scored(r); note.innerHTML = wk ? `You scored <b>${s?.total ?? 0}</b>. New game Tuesday.` : tabOf(r.part) === tab ? `You scored <b>${s?.total ?? 0}</b>${r.part === tab ? '' : ` (${partName(r.part)})`}. Play it again just for fun.` : `${what}. You already played this game in ${partName(tabOf(r.part))}, so this one's just for fun.`; go.textContent = wk ? 'See my calls' : tabOf(r.part) === tab ? 'Play it again' : 'Kick off'; if (wk) go.onclick = () => finish(r, true); }
  else { note.innerHTML = wk ? `${what}. One try, and you can stop and pick it back up.` : `${what}.${ME ? ' Your first time through the game counts.' : ''}`; go.textContent = 'Kick off'; }
  boards();
}
function games() {
  const ks = ['sb', 'po', 'reg']; slide($('#rpKind'), ks.indexOf(kind));
  $('#rpGames').innerHTML = freeGames().filter((x) => x.kind === kind).sort((a, b) => b.id.localeCompare(a.id)).map((x) => {
    const r = mine(x.id), s = r?.done_at && scored(r), here = r && tabOf(r.part) === tab;
    return `<button type="button" data-game="${x.id}"><u style="--a:${x.tm[0][1]};--h:${x.tm[1][1]}"></u><span><strong>${x.name}</strong><small>${x.sub}</small></span>${s ? (here ? `<em>${s.total}<small>Score</small></em>` : '<em class="was">Played</em>') : r && here ? `<em class="go">Call ${r.calls.length + 1}</em>` : ''}</button>`;
  }).join('');
}

root.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (b.matches('.rp-ib')) { const h = $('#rpHow'); h.hidden = !h.hidden; b.setAttribute('aria-expanded', !h.hidden); }
  else if (d.tab) home(d.tab); else if (d.kind) { kind = d.kind; games(); } else if (d.game) pick(d.game);
  else if ('hof' in d) { allHof = true; boards(); }
  else if (d.week) { boardWeek += +d.week; boards(); } else if ('next' in d) home('p').then(() => { if (view === 'drive' && !$('#rpGo').disabled) play(); }); else if (b.id === 'rpBack' || 'back' in d) back();
  else if (b.id === 'rpSnd') { snd = !snd; store.set('snd', snd); soundIcon(); wakeSound(); if (snd) FX.yes(); }
  else if (b.id === 'rpMus') { mus = !mus; store.set('mus', mus); musicIcon(); wakeSound(); tune(); }
  else if (d.d) S?.pickDrive?.(d.d); else if (d.w) S?.pickWho?.(d.w); else if (b.id === 'rpNext') wake?.(); else if (b.id === 'rpR' || b.id === 'rpP') S?.pick?.(b.id.slice(2));
});
addEventListener('pointerdown', wakeSound, true);
document.addEventListener('visibilitychange', () => { if (ac) tune(); });
addEventListener('keydown', (e) => {
  if (view !== 'play' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  if (e.key === 'ArrowLeft' || e.key === 'r') S?.pick?.('R'); else if (e.key === 'ArrowRight' || e.key === 'p') S?.pick?.('P'); else if ((e.key === 'Enter' || e.key === ' ') && wake) { e.preventDefault(); wake(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden || view === 'play') return; loadRows().then(() => { if (view === 'free' || view === 'week') games(); if (view !== 'play' && view !== 'end') boards(); }); });

async function start() {
  if (!SET.on) return; soundIcon(); musicIcon(); window.S4Song?.on?.(() => { if (ac) tune(); }); NAMES = window.S4_PROFILE_NAMES || {};
  // room = what's left for the field on a wide screen once the scoreboard, the situation and the buttons have their share
  F = makeField($('canvas'), $('#rpField'), () => innerHeight - pinned() - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tk-row')) || 0) * document.documentElement.classList.contains('s4-tk') - (view === 'play' || view === 'end' ? 64 + 95 + 146 + 24 : 64 + 80 + 252 + (view === 'pre' || view === 'week' ? 44 : 0)));
  ME = DEMO ? { key: 'schilling' } : await currentMember().catch(() => null);
  const [key, dr] = await Promise.all([getJson('key'), SET.perfect.on ? getJson('drives').catch(() => ({})) : {}, document.fonts?.load("20px 'Rotundo 440'").catch(() => {})]);
  KEY = { ...key, ...dr }; DRIVES = Object.keys(dr); DRIVES.forEach((id) => { GAMES[id] = { ...dr[id], drive: true }; });
  ROWS = DEMO ? demoRows() : store.get(mineKey(), []).map(fixWeek); const rows = loadRows(); await Promise.race([rows, new Promise((ok) => setTimeout(ok, 2500))]);
  await home(Object.keys(HASH).find((k) => HASH[k] === location.hash) ?? 'd'); rows.then(() => { if (view === 'drive') home(); else if (view === 'week' || view === 'pre') { games(); pregame(); } else if (view === 'free') { games(); boards(); } });
}
start().catch(() => { root.dataset.view = 'free'; $('#rpList').innerHTML = '<p class="rp-note">The games didn\'t load. Refresh to try again.</p>'; });
