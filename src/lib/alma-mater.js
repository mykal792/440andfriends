// Alma Mater (/alma-mater/), the page. Schools, choices and scoring: alma-mater-core.js. A round is saved after every answer, on the device and
// on his account (alma_save, migration 087), so he picks up at the same player anywhere. Logged out = Random 10 only, on the device.
// ?demo = made-up scores, nothing saved.
import { sb, currentMember } from './supabase.js';
import { pFace, pName } from './profile-link.js';
import { ALMA_MATER as SET } from '../data/league.js';
import { DATA_URL } from '../data/pages.js';
import { seasonBoard } from './run-or-pass-score.js';
import { TEAMS, PLAYER, schoolsOf, find, exact, guess, said, choices, weekStart, weekNow, weekTen, randomTen, points, score, MOST, randomBoard } from './alma-mater-core.js';

const root = document.getElementById('am'), $ = (s) => root.querySelector(s), BASE = root.dataset.base;
const DEMO = new URLSearchParams(location.search).has('demo'), TOUCH = matchMedia('(hover:none)').matches, CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('alma-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('alma-' + k, JSON.stringify(v)); } catch {} } };
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

const WEEK = weekNow();
let ME = null, NAMES = {}, ART = {}, ROWS = [], tab = 'week', R = null, boardWeek = WEEK, locked = false;
const meKey = () => ME?.key ?? 'guest';
const mine = () => ROWS.filter((r) => r.member_key === meKey());
const thisWeek = () => mine().find((r) => r.week === weekStart(WEEK));
const going = () => mine().find((r) => !r.week && !r.done_at);

/* ---------- saving ---------- */
const keep = (r) => { const i = ROWS.findIndex((x) => x.id === r.id); if (i < 0) ROWS.push(r); else if (r.done_at || r.answers.length >= ROWS[i].answers.length) ROWS[i] = { ...ROWS[i], ...r }; };
const saveHere = () => { if (!DEMO) store.set('rounds:' + meKey(), mine()); };
async function send(r) {
  if (!ME || DEMO) return null;
  try {
    const { data } = await sb.rpc('alma_save', { i: r.id, w: r.week, p: r.players, a: r.answers });
    if (!data?.id) return null;
    if (data.id !== r.id) ROWS = ROWS.filter((x) => x.id !== r.id);      // this week's ten was already started on another device: that one stands
    keep(data); saveHere(); return data;
  } catch { return null; }
}
async function loadRows() {
  ROWS = DEMO ? demoRows() : store.get('rounds:' + meKey(), []);
  if (!ME || DEMO) return;
  const got = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await sb.from('alma_rounds').select('id,member_key,week,players,answers,done_at').order('started_at').order('id').range(at, at + 999);
    if (error) return; got.push(...data); if (data.length < 1000) break;
  }
  const here = mine(); ROWS = got;
  for (const r of here) {                                                // played with no signal
    const s = got.find((x) => x.id === r.id);
    if (!s || (!s.done_at && s.answers.length < r.answers.length)) { if (r.week && got.some((x) => x.member_key === ME.key && x.week === r.week && x.id !== r.id)) continue; keep(r); await send(r); }
  }
  saveHere();
}
function demoRows() {
  let z = 11; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647, out = [];
  const add = (who, week, sk, n = 10) => { const p = week ? weekTen(WEEK) : randomTen([], WEEK, rnd); out.push({ id: uuid(), member_key: who, week, players: p, answers: p.slice(0, n).map((id) => { const s = schoolsOf(PLAYER[id])[0], x = rnd(); return x < sk ? 'T:' + s : x < sk + 0.25 ? 'C:' + s : 'C:Nowhere'; }), done_at: n === 10 ? '2026-12-29' : null }); };
  ['coyne', 'greg', 'scarpitti', 'garrett', 'hayden'].forEach((w, i) => add(w, weekStart(WEEK), 0.75 - i * 0.12)); add('anthony', weekStart(WEEK), 0.5, 6);
  ['schilling', 'coyne', 'greg', 'graham', 'garrett', 'gangus'].forEach((w, i) => { for (let k = 0; k < 2 + ((i * 3) % 4); k++) add(w, null, 0.7 - i * 0.08); });
  return out;
}

/* ---------- bits ---------- */
const POS = { QB: ['QB', 'Quarterback', '#ed402e'], RB: ['RB', 'Running back', '#0c9bd7'], WR: ['WR', 'Wide receiver', '#2eb57b'], TE: ['TE', 'Tight end', '#f4862c'],
  DL: ['DL', 'Defensive lineman', '#989898'], EDGE: ['EDGE', 'Edge rusher', '#989898'], LB: ['LB', 'Linebacker', '#989898'], CB: ['CB', 'Cornerback', '#989898'], DB: ['DB', 'Defensive back', '#989898'], S: ['S', 'Safety', '#989898'] };
const YES = '<path d="M4 13l5 5L20 6"/>', NO = '<path d="M6 6l12 12M18 6L6 18"/>';
const sign = (ok) => `<svg viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ok ? YES : NO}</svg>`;
const mark = (ok) => `<span class="am-o${ok ? '' : ' x'}" title="${ok ? 'Correct' : 'Incorrect'}">${sign(ok)}</span>`;
const name = (k) => { const n = (NAMES[k] || k).toLowerCase(); return n[0].toUpperCase() + n.slice(1); };
const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;
const and = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const team = (t) => TEAMS[t]?.[0] ?? t;
// his drawing from the NFL player library when there's one in this team's uniform, else the back of his jersey: team color, his last name over his number (owner, Dec 2026)
const plain = (n) => n.toLowerCase().replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, '').replace(/[^a-z]/g, '');
const jersey = (p) => {
  const [, c, trim] = TEAMS[p.t] ?? ['', '#333', '#6f6f6c'];
  return `<svg viewBox="0 0 124 116" aria-hidden="true"><path d="M44 7 19 15 3 45l20 11 5-8v65h68V48l5 8 20-11L105 15 80 7c-9 6-27 6-36 0z" fill="${c}" stroke="#333" stroke-width="3" stroke-linejoin="round"/><path d="M7.500 37.500 28 48.500M116.500 37.500 96 48.500" stroke="${trim}" stroke-width="5"/><path d="M44 7c9 6 27 6 36 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  <text class="nm" transform="translate(62 36)" text-anchor="middle">${esc(p.n.split(' ').slice(1).join(' ').toUpperCase())}</text><text x="62" y="81" text-anchor="middle">${p.no ?? ''}</text></svg>`;
};
const picture = (p) => { const f = ART[plain(p.n)]?.[p.t]; return f ? `<span class="am-pic art"><img src="${DATA_URL}nfl-players/${esc(f)}" alt=""></span>` : `<span class="am-pic">${jersey(p)}</span>`; };
const years = (p) => (p.y[1] >= 2026 ? (p.y[0] === 2026 ? 'Rookie in 2026' : `Since ${p.y[0]}`) : p.y[0] === p.y[1] ? p.y[0] : `${p.y[0]} to ${p.y[1]}`);

/* ---------- a round ---------- */
const pinned = () => { let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0); const p = document.querySelector('.s4-pills-stick'); if (p?.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(p).top) || 0) + p.offsetHeight); return b; };
const toTop = (el) => scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - pinned() - 12), behavior: CALM ? 'auto' : 'smooth' });
const toPlay = () => toTop(innerWidth > 600 && innerHeight > 700 ? $('.am-top') : $('#amPlay'));      // phones: straight to the player
const show = (v) => { root.dataset.view = v; };
const opened = () => 'four:' + meKey();                                   // which player he has asked for choices on (a reload doesn't bring the typing back)

async function start() {
  if (tab === 'week') {
    if (!ME) return;
    R = thisWeek() ?? { id: uuid(), member_key: ME.key, week: weekStart(WEEK), players: weekTen(WEEK), answers: [], done_at: null };
    if (!R.answers.length) { const there = await send(R); if (there) R = { ...there }; }   // started on another device already? carry on there
  } else R = going() ?? { id: uuid(), member_key: meKey(), week: null, players: randomTen(mine().flatMap((r) => r.players), WEEK), answers: [], done_at: null };
  R = { ...R, answers: [...R.answers] };
  if (R.done_at) return finish();
  keep({ ...R, answers: [...R.answers] }); saveHere();                    // from the first player on, so a refresh doesn't deal a new ten
  show('play'); ask(); toPlay();
}
function dots() {
  const s = score(R), n = R.answers.length;
  $('#amDots').innerHTML = `<b>${Math.min(n + 1, 10)} of 10</b><span>${R.players.map((_, i) => `<i class="${i < n ? (s.each[i] === SET.named ? 'two' : s.each[i] ? 'one' : 'no') : i === n ? 'now' : ''}"></i>`).join('')}</span><b>${pts(s.total)}</b>`;
}
function ask() {
  const at = R.answers.length, p = PLAYER[R.players[at]]; locked = false; dots();
  if (!p) { answer('C:-'); return; }                                      // a player no longer in the list
  const [a, word, c] = POS[p.p], w = p.n.split(' '), first = w.length > 1 ? w.shift() : '';
  $('#amCard').innerHTML = `${picture(p)}<div><span class="am-pos" style="background:${c}">${a}</span><h2>${first ? `<small>${esc(first)}</small>` : ''}${esc(w.join(' '))}</h2><p><b>${esc(team(p.t))}</b> ${word.toLowerCase()}</p><p>${years(p)}${p.a ? `. Also ${esc(and(p.a.map(team)))}` : ''}</p></div>`;
  fit(); $('#amRes').hidden = true; $('#amIn').value = ''; list([]); say('');
  if (store.get(opened(), '') === R.id + at) four(); else { $('#amFour').hidden = true; $('#amAsk').hidden = false; if (!TOUCH) $('#amIn').focus({ preventScroll: true }); }
}
// the name on the back of the jersey, straight from shoulder to shoulder (owner, Dec 2026: arched, the long ones came out tiny): every name the same
// height; one wider than NAME_W (the drawing's units) gets narrower letters, down to NAME_SQ, and only then smaller
const NAME_W = 86, NAME_PX = 13.5, NAME_SQ = 0.7;
const fitBack = () => { const t = $('#amCard .nm'); if (!t) return; t.style.fontSize = NAME_PX + 'px'; const w = t.getComputedTextLength(); if (!w) return; const r = Math.min(1, NAME_W / w), z = Math.min(1, r / NAME_SQ); t.style.fontSize = (NAME_PX * z).toFixed(2) + 'px'; t.setAttribute('transform', `translate(62 36) scale(${(r / z).toFixed(3)} 1)`); };
// a long last name gets smaller until it fits on its line
const fit = () => { fitBack(); const h = $('#amCard h2'); if (!h) return; h.style.fontSize = ''; let s = parseFloat(getComputedStyle(h).fontSize); while (s > 17 && h.scrollWidth > h.clientWidth) h.style.fontSize = --s + 'px'; };
function four() {
  store.set(opened(), R.id + R.answers.length);
  const p = PLAYER[R.players[R.answers.length]]; $('#amAsk').hidden = true;
  $('#amFour').innerHTML = choices(p, R.week ?? R.id).map((s) => `<button type="button" data-c="${esc(s)}">${esc(s)}</button>`).join(''); $('#amFour').hidden = false;
}
function answer(a) {
  if (locked) return; locked = true; $('#amIn').blur();
  const id = R.players[R.answers.length], p = PLAYER[id], got = points(id, a), his = said(a);
  R.answers.push(a); if (R.answers.length === 10) R.done_at = new Date().toISOString();
  keep({ ...R, answers: [...R.answers] }); saveHere(); send({ ...R, answers: [...R.answers] }); dots();
  if (!p) { R.done_at ? finish() : ask(); return; }
  const all = schoolsOf(p), more = all.filter((s) => s !== (got ? his : all[0])), box = $('#amRes');
  document.querySelectorAll('#amFour button').forEach((b) => { b.disabled = true; b.className = all.includes(b.dataset.c) ? 'yes' : b.dataset.c === his ? 'bad' : ''; });
  $('#amAsk').hidden = true; box.classList.toggle('no', !got); box.querySelector('span').innerHTML = sign(got);
  box.querySelector('h2').textContent = got ? `Correct, +${got}` : 'Incorrect';
  box.querySelector('p').innerHTML = `${got ? '' : `You said ${esc(his)}. `}<b>${esc(got ? his : all[0])}</b>${more.length ? `. He was also at ${esc(and(more))}.` : got ? ' it is.' : ' is the answer.'}`;
  $('#amNext').textContent = R.done_at ? 'Finish' : 'Next'; box.hidden = false; $('#amNext').focus({ preventScroll: true });
}

/* ---------- typing ---------- */
let L = [], at = -1;
const say = (t) => { $('#amSay').textContent = t; };
function list(found) {
  L = found; at = -1; $('#amIn').setAttribute('aria-expanded', !!L.length); $('#amAsk').classList.toggle('some', !!L.length);
  $('#amList').innerHTML = L.map((s, i) => `<button type="button" role="option" data-s="${i}">${esc(s.name)}</button>`).join('');
}
// suggestions from the first letter, so nobody types the whole name (owner, Dec 2026; there was a microphone too, but it never heard him well enough)
const type = () => { const v = $('#amIn').value, by = find(v); list(by.length || v.trim().length < 5 ? by : guess(v)); say(v.trim().length > 2 && !L.length ? 'No college by that name. Check the spelling.' : ''); };
const move = (d) => { if (!L.length) return; at = (at + d + L.length) % L.length; [...$('#amList').children].forEach((b, i) => b.classList.toggle('on', i === at)); };
const enter = () => { const s = at >= 0 ? L[at] : L.length === 1 && find($('#amIn').value).length ? L[0] : exact($('#amIn').value); if (s) answer('T:' + s.name); else if (L.length) say('Tap the one you mean.'); };

/* ---------- the end ---------- */
const who = (k) => `<span class="am-who">${pFace(k, `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" onerror="this.style.visibility='hidden'">`)}${pName(k, `<b>${esc(name(k))}</b>`)}</span>`;
const word = (n) => (n >= 18 ? 'You should be a scout.' : n >= 14 ? 'You know your Saturdays.' : n >= 9 ? 'Not bad.' : n >= 5 ? 'You had a few.' : 'Tough ten.');
function finish() {
  const s = score(R); show('end');
  $('#amEnd').innerHTML = `<h2>${s.total} of ${MOST} points</h2><p>${word(s.total)} ${s.right} of 10 right, ${s.named} without the choices.</p>
  <ol class="am-ten">${R.players.map((id, i) => { const p = PLAYER[id]; if (!p) return ''; const all = schoolsOf(p); return `<li>${mark(s.each[i])}<div><b>${esc(p.n)}</b><span>${esc(all.join(', '))}</span>${s.each[i] ? '' : `<span>You said ${esc(said(R.answers[i]))}</span>`}</div><em>${s.each[i] ? '+' + s.each[i] : 0}</em></li>`; }).join('')}</ol>
  ${R.week ? '<button class="am-go" type="button" data-home>See the standings</button>' : '<button class="am-go" type="button" data-again>Play another 10</button>'}`;
  boards(); toTop($('#amEnd'));
}

/* ---------- leaderboards ---------- */
const table = (head, rows) => `<table class="am-t"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`;
const row = (k, cells, wait) => `<tr class="${k === ME?.key ? 'me' : ''}${wait ? ' wait' : ''}">${cells.map((c) => (Array.isArray(c) ? `<td colspan="${c[1]}">${c[0]}</td>` : `<td>${c}</td>`)).join('')}</tr>`;
const place = (l, i, f) => l.findIndex((x) => f(x) === f(l[i])) + 1;      // ties share a place
const arrow = (d, off) => `<button type="button" data-week="${d}" aria-label="${d < 0 ? 'Week before' : 'Week after'}"${off ? ' disabled' : ''}><svg viewBox="0 0 10 12" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M8 2v8L2 6z' : 'M2 2v8l6-4z'}"/></svg></button>`;
const day = (w) => new Date(w + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const done = (f) => ROWS.filter((r) => r.done_at && r.member_key !== 'guest' && f(r)).map((r) => ({ who: r.member_key, week: r.week, closed: r.week < weekStart(WEEK), ...score(r) }));
const one = (n) => (Math.round(n * 10) / 10).toFixed(1);
function boards() {
  const el = $('#amBoards'); if (!ME) { el.innerHTML = ''; return; }
  if (tab === 'random') {
    const b = randomBoard(done((r) => !r.week)), rank = b.filter((x) => x.in);
    el.innerHTML = `<div class="am-box"><div class="am-bh"><h2>Leaderboard</h2><span>${SET.freeMin} rounds to be ranked</span></div>${b.length ? table(['', '', 'Rounds', 'Best', 'Average'], b.map((x, i) => row(x.who, [x.in ? place(rank, i, (y) => one(y.avg)) : '', who(x.who), x.n, x.best, one(x.avg)], !x.in))) : '<p class="am-note">Nobody has finished a round yet.</p>'}</div>`; return;
  }
  const wk = weekStart(boardWeek), season = [...SET.seasons].reverse().find((s) => s.from <= wk) || SET.seasons[0], next = SET.seasons[SET.seasons.indexOf(season) + 1];
  const all = done((r) => r.week === wk).sort((a, b) => b.total - a.total || b.named - a.named), part = ROWS.filter((r) => r.week === wk && !r.done_at && r.answers.length);
  const sum = seasonBoard(done((r) => r.week && r.week >= season.from && (!next || r.week < next.from)));
  el.innerHTML = `<div class="am-box"><div class="am-bh"><h2>${boardWeek === WEEK ? 'This week' : `Week of ${day(wk)}`}</h2>${WEEK ? arrow(-1, !boardWeek) + arrow(1, boardWeek === WEEK) : ''}</div>
    ${all.length || part.length ? table(['', '', 'Right', 'Named', 'Points'], [...all.map((x, i) => row(x.who, [place(all, i, (y) => y.total), who(x.who), x.right, x.named, x.total])), ...part.map((r) => row(r.member_key, ['', who(r.member_key), [`Player ${r.answers.length + 1} of 10`, 3]], true))]) : '<p class="am-note">Nobody has played it yet. Go set the bar.</p>'}</div>
  <div class="am-box"><div class="am-bh"><h2>Standings</h2><span>${season.name}</span></div>${sum.length ? table(['', '', 'Weeks', 'Won', 'Total'], sum.map((x, i) => row(x.who, [place(sum, i, (y) => y.sum), who(x.who), x.n, x.wins, x.sum]))) : '<p class="am-note">Every weekly score adds up here.</p>'}</div>`;
}

/* ---------- getting around ---------- */
function home(t = tab) {
  tab = t; R = null; boardWeek = WEEK; const wk = t === 'week', old = wk ? thisWeek() : going();
  $('#amTabs').style.setProperty('--i', wk ? 0 : 1); [...$('#amTabs').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === t));
  const hash = wk ? '' : '#random'; if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
  const left = old && !old.done_at && old.answers.length, s = old?.done_at && score(old);
  $('#amPre').innerHTML = `<div><h2>${wk ? (s ? `You got ${s.total} of ${MOST}` : "This week's 10") : 'Random 10'}</h2><p>${wk ? (s ? `${s.right} of 10 right. The next ten comes out Tuesday morning.` : ME ? 'Everybody gets the same ten players. You get one try.' : "Log in to play this week's ten. Random 10 is open to anyone.") : 'Ten players you haven’t had yet. Play as many rounds as you want.'}</p></div>
  ${wk && !ME ? `<a class="am-go" href="${BASE}/login/?next=${encodeURIComponent(BASE + '/alma-mater/')}">Log in</a>` : `<button class="am-go" type="button" data-start>${s ? 'See the answers' : left ? `Pick up at player ${old.answers.length + 1}` : 'Start'}</button>`}`;
  show('home'); boards();
}
if ($('#amTabs')) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) home(b.dataset.tab); else if (b.id === 'amBack' || 'home' in b.dataset) { home(); if ('home' in b.dataset) toTop($('#amBoards')); }
    else if ('start' in b.dataset || 'again' in b.dataset) { b.disabled = true; start().finally(() => { b.disabled = false; }); }
    else if (b.dataset.s) answer('T:' + L[b.dataset.s].name); else if (b.dataset.c) answer('C:' + b.dataset.c);
    else if (b.id === 'amHelp') four(); else if (b.id === 'amGo') { if ($('#amIn').value.trim()) enter(); else $('#amIn').focus(); } else if (b.id === 'amNext') { if (R.done_at) finish(); else { ask(); toPlay(); } }
    else if (b.dataset.week) { boardWeek += +b.dataset.week; boards(); }
  });
  $('#amIn').addEventListener('input', type);
  $('#amIn').addEventListener('focus', () => { if (TOUCH && innerWidth <= 600) setTimeout(() => toTop($('#amCard')), 250); });      // the card + the list stay above the keyboard
  $('#amIn').addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter') { e.preventDefault(); enter(); } });
  addEventListener('resize', fit); document.fonts?.ready.then(fit);
  addEventListener('hashchange', () => { if (root.dataset.view === 'home') home(location.hash === '#random' ? 'random' : 'week'); });
  (async () => {
    ME = DEMO ? { key: 'schilling' } : await currentMember().catch(() => null);
    const [, m, lib] = await Promise.all([loadRows().catch(() => {}), sb.from('members').select('key,name').then((r) => r.data).catch(() => null), fetch(DATA_URL + 'nfl-players/players.json').then((r) => r.json()).catch(() => null)]);
    for (const x of m || []) NAMES[x.key] = x.name;
    for (const x of Object.values(lib?.players || {})) ART[plain(x.name)] = Object.fromEntries((x.uniforms || []).map((u) => [u.team === 'LAR' ? 'LA' : u.team, u.file || x.file]));
    home(location.hash === '#random' || (!ME && !location.hash) ? 'random' : 'week');
  })();
}
$('.am-ib').addEventListener('click', (e) => { const h = $('#amHow'); h.hidden = !h.hidden; e.currentTarget.setAttribute('aria-expanded', !h.hidden); });
