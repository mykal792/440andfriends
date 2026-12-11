// Rock Paper Scissors: best of 3, 5 or 7 against anyone in the league, played out
// over days one throw at a time. Ported from the signed-off mockup.
//
// Data: Supabase (migration 018). rps_load() gives every match this member may see,
// with an unanswered throw masked as 'x'. Throws go in through rps_throw(); a new
// match through rps_challenge(); nudges through rps_nudge(). Realtime on rps_matches
// reloads the page when anything moves.
import { sb, currentMember } from './supabase.js';
import { keepPlace, noteTap } from './keep-place.js';
import rockSvg from '../components/rps/rock.svg?raw';
import paperSvg from '../components/rps/paper.svg?raw';
import scissorsSvg from '../components/rps/scissors.svg?raw';

const root = document.getElementById('rps');
// QUICK = loaded on another page by rps-quick.js (the bell's Throw): only the pop-up, no page
const QUICK = root.dataset.quick === '1';
let howOpen = false;                                   // the How it works box stays as you left it across redraws
root.addEventListener('toggle', (e) => { if (e.target.matches?.('details.how')) howOpen = e.target.open; }, true);
const BASE = root.dataset.base;
const $ = (s) => root.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOT_PLAYERS = ['dean'];                 // follows the league, doesn't play
const DAY = 864e5;
const T = { r: 'Rock', p: 'Paper', s: 'Scissors' };
const BEATS = { r: 's', s: 'p', p: 'r' };
const VERB = { r: 'Rock crushes scissors', s: 'Scissors cut paper', p: 'Paper covers rock' };
const win = (x, y) => BEATS[x] === y;

// the owner's hand drawings; the circle behind each hand comes from CSS, so it can
// be gray, mint or charcoal depending on where it sits
const clean = (s) => s.replace(/<\?xml[^>]*>/, '').replace(/<circle[^>]*\/>/, '').replace(/\sid="[^"]*"/g, '').replace('<svg ', '<svg class="hand" aria-hidden="true" ');
const HAND = { r: clean(rockSvg), p: clean(paperSvg), s: clean(scissorsSvg) };
const hand = (t) => HAND[t] || '';
const ic = (t, w) => t && t !== 'x' ? `<span class="ic ${w ? 'w' : ''}" title="${T[t]}">${hand(t)}</span>` : t === 'x' ? `<span class="ic in" title="Thrown, hidden until it's answered">${MARK.in}</span>` : '<span class="ic q">?</span>';

let ME = null, NAMES = {}, KEYS = [], ALL = [];
let VIEW = 'play', H2H = null;
try { if (location.hash === '#records') VIEW = 'records'; } catch (e) {}

const av = (k, c = '') => `<img class="av ${c}" src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const nm = (k) => NAMES[k] || k;
const need = (best) => (best + 1) / 2;
const ago = (t) => { const h = (Date.now() - Date.parse(t)) / 36e5; return h < 1 ? 'now' : h < 24 ? Math.round(h) + 'h' : Math.floor(h / 24) + 'd'; };
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); };
const errMsg = (e) => (e?.message || 'Something went wrong. Try again.').replace(/^.*?ERROR:\s*/, '');

// ---- one of my matches, seen from my side ----
function mine(m) {
  const side = m.a === ME.key ? 'a' : 'b', o = side === 'a' ? 'b' : 'a';
  return { ...m, side, opp: m[o], iStarted: side === 'a',
    my: side === 'a' ? m.sa : m.sb, their: side === 'a' ? m.sb : m.sa,
    rounds: m.rounds.map((r) => ({ n: r.n, first: r.first === side ? 'me' : 'opp', me: r['t' + side], opp: r['t' + o] })) };
}
function stateOf(m) {
  if (m.status !== 'live') return 'over';
  const last = m.rounds[m.rounds.length - 1], open = last && (!last.me || !last.opp);
  if (m.due === ME.key) return open ? 'answer' : 'lead';
  return open ? 'waiting' : 'waiting-lead';
}
const roundNo = (m) => { const l = m.rounds[m.rounds.length - 1]; return l && (!l.me || !l.opp) ? l.n : (l ? l.n + 1 : 1); };
const daysLeft = (m) => 7 - (Date.now() - Date.parse(m.last)) / DAY;
// a challenge the other guy hasn't answered yet: it expires (no result) instead of forfeiting
const fresh = (m) => m.rounds.length === 1 && !(m.iStarted ? m.rounds[0].opp : m.rounds[0].me);
function clock(m) {
  const left = daysLeft(m), d = Math.max(0, Math.ceil(left));
  const what = fresh(m) ? (m.iStarted ? ' left for him to answer' : ' left to answer') : ' left to throw';
  if (left <= 2) return `<span class="clock hot">${d === 1 ? '1 day' : d + ' days'}${what}</span>`;
  return `<span class="clock">${d} days${what}</span>`;
}
const canNudge = (m) => !m.nudged || Date.now() - Date.parse(m.nudged) >= DAY;

// ---- Play view ----
function card(m) {
  const s = stateOf(m), n = roundNo(m), o = nm(m.opp), my = s === 'answer' || s === 'lead';
  const line = {
    answer: m.rounds.length === 1 && !m.iStarted ? `${o} challenged you` : `Round ${n} · ${o} threw first`,
    lead: `Round ${n} · you throw first`,
    waiting: m.rounds.length === 1 && m.iStarted ? `You challenged ${o}` : `Round ${n} · you threw first`,
    'waiting-lead': `Round ${n} · ${o} throws first`,
  }[s];
  const left = daysLeft(m), hot = left <= 2 ? `<span class="hot">${fresh(m) ? 'Expires' : my ? 'You forfeit' : o + ' forfeits'} in ${Math.max(0, Math.ceil(left))}d</span>` : '';
  const btn = my ? `<button class="btn d play" data-open="${m.id}">Throw</button>`
    : `<button class="btn d nudge" data-nudge="${m.id}" ${canNudge(m) ? '' : 'disabled'}>${canNudge(m) ? 'Nudge' : 'Nudged'}</button>`;
  return `<div class="gc ${my ? "go" : "their"}" data-open="${m.id}" role="button" tabindex="0">
    <div class="pl"><span class="p">${av(ME.key)}<span><span class="num ${m.my > m.their ? 'lead' : ''}">${m.my}</span><span class="nm2">You</span></span></span>
      <span class="p">${av(m.opp)}<span><span class="num ${m.their > m.my ? 'lead' : ''}">${m.their}</span><span class="nm2">${esc(o)}</span></span></span></div>
    <div class="what">${m.pub ? `<span class="tag">Public</span>${esc(m.label || 'Public match')} · ` : ''}${line} · <span class="nw">best of ${m.best}</span></div>
    <div class="foot"><span>${ago(m.last)}</span>${chatMark(m)}${hot}<hr>${btn}</div></div>`;
}
function pubStatus(p) {
  const r = p.rounds[p.rounds.length - 1];
  if (r && (!r.ta || !r.tb)) { const f = r.ta ? p.a : p.b, o = r.ta ? p.b : p.a; return `Round ${r.n} · ${nm(f)} has thrown · waiting on ${nm(o)}`; }
  return `Round ${(r ? r.n : 0) + 1} · waiting on ${nm(p.due)} to throw`;
}
function pubCard(p) {
  return `<button class="gc pubc" data-watch="${p.id}"><span class="lbl"><span class="tag">Public</span>${esc(p.label || 'Public match')}</span>
    <span class="pl"><span class="p">${av(p.a)}<span><span class="num ${p.sa > p.sb ? 'lead' : ''}">${p.sa}</span><span class="nm2">${esc(nm(p.a))}</span></span></span>
      <span class="p">${av(p.b)}<span><span class="num ${p.sb > p.sa ? 'lead' : ''}">${p.sb}</span><span class="nm2">${esc(nm(p.b))}</span></span></span></span>
    <span class="what">${pubStatus(p)} · <span class="nw">best of ${p.best}</span></span>
    <span class="foot"><span>${ago(p.last)}</span><hr><span class="btn d play">Watch</span></span></button>`;
}
const finished = () => ALL.filter((m) => m.status !== 'live').sort((x, y) => Date.parse(y.ended || y.last) - Date.parse(x.ended || x.last));
function feedRow(x) {
  const loser = x.winner === x.a ? x.b : x.a, ws = Math.max(x.sa, x.sb), ls = Math.min(x.sa, x.sb);
  const days = Math.floor((Date.now() - Date.parse(x.ended || x.last)) / DAY);
  const throws = x.rounds.filter((r) => r.ta && r.tb && r.ta !== 'x' && r.tb !== 'x').length;
  return `<button class="fr" data-done="${x.id}"><span class="faces">${av(x.winner, 's')}${av(loser, 's')}</span>
    <span><b>${esc(nm(x.winner))}</b> beat ${esc(nm(loser))}${x.pub ? `<small class="pubt"><span class="tag">Public</span>${esc(x.label || 'Public match')}</small>` : ''}<small>${x.status === 'forfeit' ? 'Forfeit: no throw in 7 days' : `Best of ${x.best} · ${throws} throws`} · ${days === 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'}</small></span>
    <span class="sc">${x.status === 'forfeit' ? 'FF' : ws + '–' + ls}</span></button>`;
}
function play() {
  const live = ALL.filter((m) => m.status === 'live' && (m.a === ME.key || m.b === ME.key)).map(mine);
  const my = live.filter((m) => ['answer', 'lead'].includes(stateOf(m)));
  const wait = live.filter((m) => ['waiting', 'waiting-lead'].includes(stateOf(m)));
  const pubs = ALL.filter((m) => m.status === 'live' && m.pub).map(pubCard);
  const feed = finished().slice(0, 8);
  return `<div class="grid"><div>
    ${pubs.length ? `<div class="sec"><h2 class="d"><span class="live"></span>Live for the league</h2>${pubs.join('')}</div>` : ''}
    ${playing() ? `<div class="sec"><h2 class="d">Your turn ${my.length ? `<span class="n">${my.length}</span>` : ''}</h2>
      ${my.map(card).join('') || '<div class="empty">Nothing waiting on you. Hit + Challenge to start one.</div>'}</div>
    <div class="sec"><h2 class="d">Their turn</h2>
      ${wait.map(card).join('') || '<div class="empty">No throws out right now.</div>'}</div>` : ''}
  </div><div>
    <div class="sec"><h2 class="d">Around the league</h2>${feed.length ? `<div class="feed">${feed.map(feedRow).join('')}</div>` : '<div class="empty">No finished matches yet. Be the first.</div>'}</div>
    <details class="note how"${howOpen ? ' open' : ''}><summary><b>How it works</b><i class="chev" aria-hidden="true"></i></summary><div>Pick who and how long: best of 3, 5 or 7. The challenger throws first. The other guy answers without seeing it, then both throws show.
      Whoever answered throws first next round, so it goes back and forth. Ties replay. First to 2, 3 or 4 round wins takes the match.
      The big numbers on a card are round wins.<br><br>
      <b>Alerts.</b> Site bell: challenged, your turn, match over, nudges (one nudge a day per match).
      One email if a throw has sat for 5 days. A challenge nobody answers in 7 days just goes away (no result). Once a match has started, 7 days with no throw and the guy who was waiting wins by forfeit.<br><br>
      <b>Public matches.</b> Flip a match to Public when it's settling something (a tie in the Dot Pot, a bet). The whole league gets a bell notice,
      it shows under Live for the league, and anyone can tap in and watch it round by round. A throw stays hidden until it's answered.
      Everything else stays between the two of you until it's over; then anyone can tap a result to see the throws.</div></details>
  </div></div>`;
}
const playing = () => ME && !NOT_PLAYERS.includes(ME.key);

// ---- Records view ----
function stats() {
  const S = {}; KEYS.forEach((k) => { S[k] = { k, w: 0, l: 0, rw: 0, rl: 0, rt: 0, t: { r: 0, p: 0, s: 0 }, seq: [], vs: {} }; });
  [...finished()].reverse().forEach((x) => {
    const L = x.winner === x.a ? x.b : x.a; if (!S[x.winner] || !S[L]) return;
    S[x.winner].w++; S[L].l++; S[x.winner].seq.push('W'); S[L].seq.push('L');
    const v = (p, q) => (S[p].vs[q] ??= { w: 0, l: 0 });
    v(x.winner, L).w++; v(L, x.winner).l++;
    x.rounds.forEach((r) => {
      if (!T[r.ta] || !T[r.tb]) return;
      S[x.a].t[r.ta]++; S[x.b].t[r.tb]++;
      if (win(r.ta, r.tb)) { S[x.a].rw++; S[x.b].rl++; } else if (win(r.tb, r.ta)) { S[x.b].rw++; S[x.a].rl++; } else { S[x.a].rt++; S[x.b].rt++; }
    });
  });
  Object.values(S).forEach((s) => { const last = s.seq[s.seq.length - 1]; let n = 0; for (let i = s.seq.length - 1; i >= 0 && s.seq[i] === last; i--) n++; s.streak = last ? last + n : '–'; s.pct = s.w + s.l ? s.w / (s.w + s.l) : 0; });
  return S;
}
function records() {
  const S = stats(), rows = Object.values(S).sort((a, b) => b.pct - a.pct || b.w - a.w || a.l - b.l);
  if (!H2H || !S[H2H]) H2H = S[ME.key] ? ME.key : KEYS[0];
  const pc = (s, t) => { const n = s.t.r + s.t.p + s.t.s; return n ? s.t[t] / n : 0; };
  const s = S[H2H], tot = s.t.r + s.t.p + s.t.s, fav = ['r', 'p', 's'].sort((a, b) => s.t[b] - s.t[a])[0];
  const pct = (t) => (tot ? Math.round(s.t[t] / tot * 100) : 0);
  const opps = KEYS.filter((k) => k !== H2H).map((k) => ({ k, ...(s.vs[k] || { w: 0, l: 0 }) })).sort((a, b) => (b.w + b.l) - (a.w + a.l) || b.w - a.w);
  return `<div class="grid"><div class="sec"><h2 class="d">League standings</h2><div class="card tblc">
    <table class="tbl"><thead><tr><th></th><th>Member</th><th>W–L</th><th>Pct</th><th class="hide">Rounds</th><th class="hide">Streak</th><th>Throws</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="${r.k === ME.key ? 'me' : ''}"><td class="rk">${i + 1}</td><td><span class="nm">${av(r.k, 'xs')}${esc(nm(r.k))}</span></td>
      <td class="n">${r.w}–${r.l}</td><td class="n">${r.w + r.l ? r.pct.toFixed(3).replace(/^0/, '') : '—'}</td>
      <td class="n hide">${r.rw}–${r.rl}–${r.rt}</td><td class="n hide">${r.streak}</td>
      <td><span class="tb">${['r', 'p', 's'].map((t) => `<i class="${t}" style="width:${pc(r, t) * 100}%"></i>`).join('')}</span></td></tr>`).join('')}
    </tbody></table>
    <div class="lg"><span><i class="r"></i>Rock</span><span><i class="p"></i>Paper</span><span><i class="s"></i>Scissors</span><span>Rounds = won–lost–tied</span></div>
  </div></div>
  <div class="sec"><h2 class="d">Head to head</h2><div class="card">
    <div class="chips" data-even="44">${KEYS.map((k) => `<button class="chip ${k === H2H ? 'on' : ''}" data-h2h="${k}" title="${esc(nm(k))}" aria-label="${esc(nm(k))}">${av(k)}</button>`).join('')}</div>
    <div class="facts"><div class="fact"><b>${s.w}–${s.l}</b><small>matches</small></div><div class="fact"><b>${s.rw}–${s.rl}</b><small>rounds</small></div><div class="fact"><b>${s.streak}</b><small>streak</small></div></div>
    <p class="blurb">${tot ? `<b>${esc(nm(H2H))}</b> throws ${T[fav].toLowerCase()} ${pct(fav)}% of the time (rock ${pct('r')}%, paper ${pct('p')}%, scissors ${pct('s')}%).` : `<b>${esc(nm(H2H))}</b> hasn't finished a match yet.`}</p>
    <div class="h2h">${opps.map((o) => `${av(o.k, 'xs')}<span>${esc(nm(o.k))}<span class="bar">${o.w + o.l ? `<i style="width:${o.w / (o.w + o.l) * 100}%"></i>` : ''}</span></span><span class="wl">${o.w + o.l ? o.w + '–' + o.l : '—'}</span>`).join('')}</div>
  </div></div></div>`;
}

// ---- sheets ----
const ov = $('#ov'), sh = $('#sh');
let CUR = null, PICK = null, BEST = 3, BUSY = false;
const close = () => { ov.classList.remove('open'); document.documentElement.classList.remove('rps-lock'); CUR = null; CHAT = null; render(); dispatchEvent(new CustomEvent('s4-rps-closed')); };
function openSheet(html) { sh.innerHTML = `<button class="x" data-x aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>` + html; ov.classList.add('open'); document.documentElement.classList.add('rps-lock'); }

// the owner's check and X (src/lib/updates/icons.js: mcheck, xc, dcheck), recolored per result; the tie's = drawn to match
const MARK = {
  w: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="8.4" fill="#8aebc1"/><path d="M6.29 9.64l1.57 1.57s.11.03.14-.02l2.98-4.97" fill="none" stroke="#333333" stroke-linecap="round" stroke-width="2"/></svg>',
  l: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="8.4" fill="#333333"/><path d="M10.76 6.04 6.04 10.76M10.76 10.76 6.04 6.04" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="2"/></svg>',
  t: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="8.4" fill="#fff"/><path d="M5.9 7.2h5M5.9 9.8h5" fill="none" stroke="#6f6f6c" stroke-linecap="round" stroke-width="2"/></svg>',
  in: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="8.4" fill="#333333"/><path d="M6.29 9.64l1.57 1.57s.11.03.14-.02l2.98-4.97" fill="none" stroke="#8aebc1" stroke-linecap="round" stroke-width="2"/></svg>',
};
const BADGE = { w: [MARK.w, 'You win'], l: [MARK.l, 'You lose'], t: [MARK.t, 'Tie'] };
const res = (r) => (win(r.me, r.opp) ? 'w' : win(r.opp, r.me) ? 'l' : 't');
function roundsList(m) {
  const done = m.rounds.filter((r) => T[r.me] && T[r.opp]);
  if (!done.length) return '';
  return `<div class="rounds">${done.map((r) => { const k = res(r);
    return `<div class="rd"><span class="r d"><span class="rw">Rd </span>${r.n}</span><span class="me">${ic(r.me, k === 'w')}</span>
      <span class="res ${k}"><i role="img" aria-label="${BADGE[k][1]}">${BADGE[k][0]}</i></span><span class="them">${ic(r.opp, k === 'l')}</span></div>`; }).join('')}</div>`;
}
const head = (m, a = m.my, b = m.their) => `<div class="vs"><div>${av(ME.key)}<div class="nm d">You</div></div><div class="big"><span id="sc">${a}–${b}</span><small>BEST OF ${m.best}</small></div><div>${av(m.opp)}<div class="nm d">${esc(nm(m.opp))}</div></div></div>`;
function picker(label, note, chat = '') {
  return `<div class="picks">${['r', 'p', 's'].map((t) => `<button class="pk ${PICK === t ? 'on' : ''}" data-pick="${t}" aria-label="${T[t]}">${hand(t)}<span class="lb d">${T[t]}</span></button>`).join('')}</div>
    ${note ? `<div class="ch-in" style="margin-top:40px"><input id="chTxt" maxlength="280" autocomplete="off" placeholder="Add a message with it (optional)"></div>` : ''}
    <div class="go-row"${note ? ' style="margin-top:20px"' : ''}><button class="btn d" data-throw ${PICK ? '' : 'disabled'}>${label}</button></div>
    ${chat ? `<div style="margin-top:28px">${chat}</div>` : ''}`;
}
function matchSheet(m) {
  CUR = m; PICK = null;
  const s = stateOf(m), n = roundNo(m), last = m.rounds[m.rounds.length - 1], o = esc(nm(m.opp));
  let body = '';
  const chat = chatBlock(m.id, m.opp, s === 'answer' || s === 'lead'), end = `<div style="margin-top:24px">${chat}</div>`;
  if (s === 'answer') body = `<p class="prompt d">Round ${n}</p><p class="hint">${o} has thrown. You can't see it until you answer.</p>${picker('Answer', false, chat)}`;
  else if (s === 'lead') body = `<p class="prompt d">Round ${n}: you throw first</p><p class="hint">${o} answers without seeing it.</p>${picker('Send', false, chat)}`;
  else if (s === 'waiting') body = `<p class="prompt d">Round ${n}</p><p class="hint">You threw ${T[last.me].toLowerCase()}. ${o} can't see it. Waiting on his answer.</p>
      <div class="stage"><div><div class="hb">${hand(last.me)}</div><div class="cap">You</div></div><div class="mid">VS</div><div><div class="hb q d">?</div><div class="cap">${o}</div></div></div>
      <p class="hint" style="margin-top:12px">${clock(m)}</p>${nudgeRow(m)}${end}`;
  else if (s === 'waiting-lead') body = `<p class="prompt d">Round ${n}</p><p class="hint">${o} throws first this round. You'll get a bell notice when he does.</p>
      <p class="hint" style="margin-top:8px">${clock(m)}</p>${nudgeRow(m)}${end}`;
  openSheet(head(m) + roundsList(m) + body);
  openChat(m.id);
}
const nudgeRow = (m) => `<div class="go-row" style="margin-top:18px"><button class="btn d ghost" data-nudge="${m.id}" ${canNudge(m) ? '' : 'disabled'}>${canNudge(m) ? 'Nudge ' + esc(nm(m.opp)) : 'Nudged today'}</button></div>`;

function watchSheet(p) {
  const done = p.status !== 'live';
  const rows = p.rounds.filter((r) => T[r.ta] && T[r.tb]).map((r) => { const k = win(r.ta, r.tb) ? 'a' : win(r.tb, r.ta) ? 'b' : 't';
    return `<div class="rd"><span class="r d"><span class="rw">Rd </span>${r.n}</span><span class="me">${ic(r.ta, k === 'a')}</span>
      <span class="res ${k === 't' ? 't' : 'w'}"><i>${k === 't' ? MARK.t : MARK.w}</i>${k === 't' ? 'Tie' : esc(nm(k === 'a' ? p.a : p.b))}</span><span class="them">${ic(r.tb, k === 'b')}</span></div>`; }).join('');
  const cur = p.rounds[p.rounds.length - 1], open = cur && (!cur.ta || !cur.tb);
  const pending = open && !done ? `<div class="rd now"><span class="r d"><span class="rw">Rd </span>${cur.n}</span><span class="me">${ic(cur.ta)}</span>
      <span class="res">${cur.ta ? esc(nm(p.a)) + ' threw' : esc(nm(p.b)) + ' threw'}</span><span class="them">${ic(cur.tb)}</span></div>` : '';
  const end = done ? `<div class="vd big ${p.winner === ME.key ? 'w' : ''}"><span class="d">${p.status === 'forfeit' ? `${esc(nm(p.winner))} wins by forfeit` : `${esc(nm(p.winner))} wins ${Math.max(p.sa, p.sb)}–${Math.min(p.sa, p.sb)}`}</span></div>`
    : `<p class="hint" style="margin-top:12px">${pubStatus(p)}. A throw stays hidden until it's answered.</p>`;
  openSheet(`${p.pub ? `<p class="lbl c"><span class="tag">Public</span>${esc(p.label || 'Public match')}</p>` : ''}
    <div class="vs"><div>${av(p.a)}<div class="nm d">${esc(nm(p.a))}</div></div><div class="big">${p.sa}–${p.sb}<small>BEST OF ${p.best}</small></div><div>${av(p.b)}<div class="nm d">${esc(nm(p.b))}</div></div></div>
    ${rows || pending ? `<div class="rounds">${rows}${pending}</div>` : p.status === 'forfeit' ? '<p class="hint">Forfeit: no throw in 7 days.</p>' : ''}${end}
    ${ME && [p.a, p.b].includes(ME.key) ? `<div style="margin-top:18px">${chatBlock(p.id, p.a === ME.key ? p.b : p.a, false)}</div>` : ''}`);
  if (ME && [p.a, p.b].includes(ME.key)) openChat(p.id); else CHAT = null;
}

function challengeSheet(step = 1, who = null) {
  CUR = null;
  if (step === 1) {
    const busy = new Set(ALL.filter((m) => m.status === 'live' && (m.a === ME.key || m.b === ME.key)).map((m) => (m.a === ME.key ? m.b : m.a)));
    const S = stats()[ME.key];
    openSheet(`<p class="prompt d" style="margin-top:4px">Who are you challenging?</p><p class="hint">One live match at a time with each guy.</p>
      <div class="opp-list" data-even="96">${KEYS.filter((k) => k !== ME.key).map((k) => { const v = S?.vs[k];
        return `<button class="op" data-opp="${k}" ${busy.has(k) ? 'disabled' : ''}>${av(k)}<span class="nm d">${esc(nm(k))}</span><small>${busy.has(k) ? 'Match going' : v ? `You're ${v.w}–${v.l}` : 'Never played'}</small></button>`; }).join('')}
        <button class="op sur" data-surprise ${KEYS.some((k) => k !== ME.key && !busy.has(k)) ? '' : 'disabled'}><span class="q d" aria-hidden="true">?</span><span class="nm d">Surprise me</span><small>A random guy</small></button></div>`);
    return;
  }
  PICK = null; BEST = 3; challengeSheet.who = who;
  openSheet(`<div class="vs"><div>${av(ME.key)}<div class="nm d">You</div></div><div class="big">VS<small id="bo">BEST OF 3</small></div><div>${av(who)}<div class="nm d">${esc(nm(who))}</div></div></div>
    <div class="borow"><span class="d">Best of</span><div class="seg bo d"><span class="thumb"></span>${[3, 5, 7].map((b) => `<button data-best="${b}" class="${b === 3 ? 'on' : ''}" aria-label="Best of ${b}">${b}</button>`).join('')}</div><small id="bot">First to 2 round wins</small></div>
    <label class="pubsw"><input type="checkbox" id="pubOn"><span class="sw"></span><span><b>Public match</b><small>The whole league gets a bell notice and can watch it live. Use it to settle a tie or a bet.</small></span></label>
    <input class="pubtxt" id="pubTxt" placeholder="What's it settling? e.g. Dot Pot tiebreaker, Week 13" maxlength="60" hidden>
    <p class="prompt d">Your first throw</p><p class="hint">${esc(nm(who))} won't see it until he answers.</p>${picker('Send challenge', true)}`);
  thumb(sh.querySelector('.seg.bo'), true);
}

// a sliding switch: the dark thumb slides under the button that's on
function thumb(seg, snap) {
  if (!seg) return; const on = seg.querySelector('button.on'), th = seg.querySelector('.thumb'); if (!on || !th) return;
  if (snap) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (snap) { th.offsetWidth; th.style.transition = ''; }
}

// Answer a round: both hands pump "Rock… Paper… Scissors…", then show. The sheet is
// laid out at its final size from the start (the result area is reserved, just
// hidden), so nothing jumps when the throws show.
function reveal(m, r) {
  const k = r.res, rn = r.round, over = r.over, o = esc(nm(m.opp));
  const my = m.side === 'a' ? r.sa : r.sb, their = m.side === 'a' ? r.sb : r.sa;
  const vtxt = `<div class="vd ${k}"><i>${k === 't' ? MARK.t.replace('fill="#fff"', 'fill="#e4e4e4"') : BADGE[k][0]}</i><span class="d">${k === 'w' ? `You win round ${rn}!` : k === 'l' ? `You lose round ${rn}` : 'Tie. Go again.'}</span></div>
    <p class="why">${k === 'w' ? VERB[r.mine] : k === 'l' ? VERB[r.theirs] : 'Both threw ' + T[r.mine].toLowerCase()}</p>`;
  let next;
  if (over) {
    next = `<div class="vd big ${my > their ? 'w' : 'l'}"><span class="d">${my > their ? `You win the match ${my}–${their}!` : `${o} wins the match ${their}–${my}`}</span></div>
      <p class="hint">It goes in the record book. ${o} gets a bell notice.</p><div class="go-row" style="margin-top:16px"><button class="btn d" data-x>Done</button></div>`;
  } else {
    PICK = null;
    next = `<p class="prompt d" style="margin-top:22px">Round ${rn + 1}: you throw first</p><p class="hint">Send it now, or close and come back later.</p>${picker('Send', false, chatBlock(m.id, m.opp, true))}`;
  }
  CUR = { ...m, my, their, status: over ? 'done' : 'live', due: over ? null : ME.key, rounds: [...m.rounds.filter((x) => x.n !== rn), { n: rn, first: 'opp', me: r.mine, opp: r.theirs }] };
  openSheet(head(m) + roundsList(m) + `<div class="stage"><div class="left"><div class="hb" id="hbMe">${hand('r')}</div><div class="cap" id="cpMe">You</div></div><div class="mid">VS</div><div><div class="hb" id="hbOp">${hand('r')}</div><div class="cap" id="cpOp">${o}</div></div></div>
    <p class="verdict d" id="cnt">Rock…</p><div class="after" id="after">${vtxt}${next}</div>${over ? `<div style="margin-top:22px">${chatBlock(m.id, m.opp, false)}</div>` : ''}`);
  openChat(m.id);
  // Rock… Paper… Scissors… : both hands bounce and change to that hand on each beat; Shoot! : the real throws show
  const quick = matchMedia('(prefers-reduced-motion: reduce)').matches, BEAT = quick ? 0 : 600;   // said out loud: Rock, paper, scissors, shoot
  const bounce = (el, cls) => { el.classList.remove('bnc', 'pop'); void el.offsetWidth; el.classList.add(cls); };
  ['r', 'p', 's'].forEach((t, i) => setTimeout(() => {
    const c = sh.querySelector('#cnt'), a = sh.querySelector('#hbMe'), b = sh.querySelector('#hbOp'); if (!c || !a || !b) return;
    c.textContent = T[t] + '…'; a.innerHTML = b.innerHTML = hand(t); if (!quick) { bounce(a, 'bnc'); bounce(b, 'bnc'); }
  }, i * BEAT));
  // Shoot!: one more hop, and the real throws show as the hands land
  setTimeout(() => {
    const a = sh.querySelector('#hbMe'), b = sh.querySelector('#hbOp'), c = sh.querySelector('#cnt'); if (!a || !b) return;
    c.textContent = 'Shoot!'; if (!quick) { bounce(a, 'bnc'); bounce(b, 'bnc'); }
    setTimeout(() => {
      a.innerHTML = hand(r.mine); b.innerHTML = hand(r.theirs);
      sh.querySelector('#cpMe').textContent = 'You · ' + T[r.mine];
      sh.querySelector('#cpOp').textContent = nm(m.opp) + ' · ' + T[r.theirs];
    }, quick ? 0 : 220);
  }, 3 * BEAT);
  // an extra beat to take it in, then who won the round
  setTimeout(() => {
    const a = sh.querySelector('#hbMe'), b = sh.querySelector('#hbOp'), c = sh.querySelector('#cnt'); if (!a || !b) return;
    a.className = 'hb' + (k === 'w' ? ' w' : ''); b.className = 'hb' + (k === 'l' ? ' w' : '');
    sh.querySelector('#sc').textContent = `${my}–${their}`;
    c.classList.add('gone'); sh.querySelector('#after')?.classList.add('on');
  }, quick ? 50 : 5 * BEAT);
}

// ---- match chat (migration 025): only the two players see it ----
// A message can go with a throw (tagged "with your Rd N throw"; the throw stays hidden)
// or on its own (the arrow / Enter). Unread = newer than the last one seen on this device.
let CHAT = null;
const SEEN = (() => { try { return JSON.parse(localStorage.getItem('rps-chat-seen') || '{}'); } catch (e) { return {}; } })();
const markSeen = (mid, id) => { if (id && (SEEN[mid] || 0) < id) { SEEN[mid] = id; try { localStorage.setItem('rps-chat-seen', JSON.stringify(SEEN)); } catch (e) {} } };
const unread = (m) => m.chat && m.chat.n > 0 && m.chat.by !== ME.key && m.chat.last > (SEEN[m.id] || 0);
const BUBBLE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h10A1.5 1.5 0 0 1 14.5 4v6A1.5 1.5 0 0 1 13 11.5H7.5L4.5 14v-2.5H3A1.5 1.5 0 0 1 1.5 10V4A1.5 1.5 0 0 1 3 2.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const SEND = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16V4.5M4.8 9.5 10 4.3l5.2 5.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const chatMark = (m) => (m.chat?.n ? `<span class="cm ${unread(m) ? 'new' : ''}" title="${unread(m) ? 'New message' : 'Match chat'}">${BUBBLE}${m.chat.n}</span>` : '');
function chatBlock(mid, opp, withThrow) {
  return `<div class="chat" id="chat" data-mid="${mid}"><div class="ch-h d"><span>Match chat</span></div><div class="ch-list" id="chList" aria-live="polite"></div>
    <div class="ch-in"><input id="chTxt" maxlength="280" autocomplete="off" enterkeyhint="send" aria-label="Message" placeholder="${withThrow ? 'Say something with your throw' : `Say something to ${esc(nm(opp))}`}"><button data-say aria-label="Send message" disabled>${SEND}</button></div>
    ${withThrow ? '<p class="ch-tip">Type it before you throw and it goes with the throw. Or tap the arrow to send it now.</p>' : ''}</div>`;
}
const msgRow = (x) => `<div class="ch-m ${x.author === ME.key ? 'me' : ''}"><p>${esc(x.body)}</p><small>${x.round ? `with ${x.author === ME.key ? 'your' : 'his'} Rd ${x.round} throw · ` : ''}${ago(x.created_at)}</small></div>`;
function drawChat() {
  const l = sh.querySelector('#chList'); if (!l || !CHAT) return;
  l.innerHTML = CHAT.msgs.map(msgRow).join('');
  l.scrollTop = l.scrollHeight;
  const last = CHAT.msgs[CHAT.msgs.length - 1]; if (last) markSeen(CHAT.mid, last.id);
}
async function openChat(mid) {
  const m0 = ALL.find((x) => x.id === mid), fresh = !!(m0 && ME && unread(m0));     // new message since you last looked
  sh.querySelector('.chat .ch-h')?.classList.toggle('new', fresh);
  CHAT = { mid, msgs: CHAT?.mid === mid ? CHAT.msgs : [] }; drawChat();
  const { data, error } = await sb.from('rps_messages').select('id, author, body, round, created_at').eq('match_id', mid).order('id');
  if (error) { console.warn('rps chat', error.message); return; }
  if (CHAT?.mid !== mid) return;
  CHAT.msgs = data || []; drawChat();
}
function chatText() { const i = sh.querySelector('#chTxt'); return i ? i.value.trim() : ''; }
function sayNow() {
  const i = sh.querySelector('#chTxt'), txt = chatText(); if (!txt || !CHAT) return;
  const mid = CHAT.mid; i.value = ''; sh.querySelector('[data-say]').disabled = true;
  rpc('rps_say', { mid, msg: txt, with_throw: false }).then((id) => {
    if (CHAT?.mid === mid && !CHAT.msgs.some((x) => x.id === id)) { CHAT.msgs.push({ id, author: ME.key, body: txt, round: null, created_at: new Date().toISOString() }); drawChat(); }
  }).catch((e) => { if (!i.value) i.value = txt; i.dispatchEvent(new Event('input', { bubbles: true })); toast(errMsg(e)); });
}
function onMessage(p) {
  const x = p.new; if (!x?.id) return;
  if (CHAT && x.match_id === CHAT.mid && !CHAT.msgs.some((y) => y.id === x.id)) { CHAT.msgs.push(x); drawChat(); }
  const m = ALL.find((y) => y.id === x.match_id);
  if (m && !(m.chat?.last >= x.id)) { m.chat = { n: (m.chat?.n || 0) + 1, last: x.id, by: x.author }; render(); }
}

// ---- loading + wiring ----
async function load() {
  const { data, error } = await sb.rpc('rps_load');
  if (error) { console.warn('rps', error.message); ALL = []; return; }
  ALL = data || [];
}
function render() {
  if (QUICK || ov.classList.contains('open')) return;           // don't redraw under an open sheet
  root.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === VIEW));
  thumb($('#tabs'));
  if (!ME) { $('#view').innerHTML = `<div class="empty">Log in to play. <a href="${BASE}/login/">Log in</a> with your league email; Rock Paper Scissors is members only.</div>`; return; }
  keepPlace(() => { $('#view').innerHTML = VIEW === 'play' ? play() : records(); });   // hold the tapped button in place
}
let reloadT = null;
const reload = () => { clearTimeout(reloadT); reloadT = setTimeout(async () => { await load(); render(); }, 250); };

async function act(fn) {
  if (BUSY) return; BUSY = true;
  try { return await fn(); } catch (e) { toast(errMsg(e)); } finally { BUSY = false; }
}
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw error; return data; }

root.addEventListener('click', noteTap, true);
root.addEventListener('click', (e) => {
  const t = e.target.closest('button, .gc'); if (!t) { if (e.target === ov) close(); return; }
  const d = t.dataset;
  if (d.v) { VIEW = d.v; try { history.replaceState(null, '', VIEW === 'records' ? '#records' : location.pathname); } catch (er) {} render(); }
  else if ('challenge' in d) challengeSheet(1);
  else if (d.h2h) { H2H = d.h2h; render(); }
  else if (d.opp) challengeSheet(2, d.opp);
  else if ('surprise' in d) {
    const busy = new Set(ALL.filter((m) => m.status === 'live' && (m.a === ME.key || m.b === ME.key)).map((m) => (m.a === ME.key ? m.b : m.a)));
    const free = KEYS.filter((k) => k !== ME.key && !busy.has(k));
    if (free.length) challengeSheet(2, free[Math.floor(Math.random() * free.length)]);
  }
  else if (d.best) {
    BEST = +d.best; t.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t)); thumb(t.parentNode);
    sh.querySelector('#bo').textContent = 'BEST OF ' + BEST; sh.querySelector('#bot').textContent = `First to ${need(BEST)} round wins`;
  }
  else if (d.nudge) {
    e.stopPropagation();
    act(async () => { await rpc('rps_nudge', { mid: +d.nudge }); const m = ALL.find((x) => x.id === +d.nudge); if (m) m.nudged = new Date().toISOString();
      const o = m ? nm(m.a === ME.key ? m.b : m.a) : 'He'; t.disabled = true; t.textContent = 'Nudged'; toast(`Nudged ${o}. He gets a bell notice.`); if (!ov.classList.contains('open')) render(); });
  }
  else if (d.watch || d.done) { const p = ALL.find((x) => x.id === +(d.watch || d.done)); if (p) watchSheet(p); }
  else if (d.open) { const m = ALL.find((x) => x.id === +d.open); if (m) matchSheet(mine(m)); }
  else if ('x' in d) close();
  else if ('say' in d) sayNow();
  else if (d.pick) { PICK = d.pick; sh.querySelectorAll('.pk').forEach((b) => b.classList.toggle('on', b === t)); sh.querySelector('[data-throw]').disabled = false; }
  else if ('throw' in d && PICK) {
    const btn = t;
    act(async () => {
      btn.disabled = true;
      try {
        if (!CUR) { // a new challenge
          const who = challengeSheet.who, pub = sh.querySelector('#pubOn').checked, txt = chatText();
          const mid = await rpc('rps_challenge', { opp: who, best: BEST, pub, lbl: pub ? sh.querySelector('#pubTxt').value.trim() : null, t: PICK });
          if (txt) await rpc('rps_say', { mid, msg: txt, with_throw: true }).catch((er) => toast(errMsg(er)));
          await load(); close();
          toast(pub ? 'Public challenge sent. The whole league gets a bell notice.' : `Challenge sent. ${nm(who)} gets a bell notice.`);
          return;
        }
        const m = CUR, s = stateOf(m), txt = chatText(), r = await rpc('rps_throw', { mid: m.id, t: PICK });
        if (txt) { const i = sh.querySelector('#chTxt'); if (i) i.value = ''; await rpc('rps_say', { mid: m.id, msg: txt, with_throw: true }).catch((er) => toast(errMsg(er))); }
        if (s === 'answer') { reveal(m, r); load(); }
        else { await load(); close(); toast(`Sent. ${nm(m.opp)} gets a bell notice.`); }
      } finally { if (btn.isConnected) btn.disabled = !PICK; }
    });
  }
});
root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.gc[role=button]')) { e.preventDefault(); e.target.click(); } });
root.addEventListener('input', (e) => { if (e.target.id === 'chTxt') { const b = sh.querySelector('[data-say]'); if (b) b.disabled = !e.target.value.trim(); } });
root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'chTxt' && !e.isComposing) { e.preventDefault(); if (sh.querySelector('[data-say]')) sayNow(); } });
root.addEventListener('change', (e) => { if (e.target.id === 'pubOn') { const i = sh.querySelector('#pubTxt'); i.hidden = !e.target.checked; if (e.target.checked) i.focus(); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov.classList.contains('open')) close(); });
addEventListener('resize', () => thumb($('#tabs'), true));

async function boot() {
  try {
    ME = await currentMember();
    if ($('#chal')) $('#chal').hidden = !playing();
    if (ME) {
      const { data: mem } = await sb.from('members').select('key, display_name, active');
      const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
      NAMES = Object.fromEntries((mem || []).map((m) => [m.key, cap(m.display_name || m.key)]));
      KEYS = (mem || []).filter((m) => m.active && !NOT_PLAYERS.includes(m.key)).map((m) => m.key).sort((a, b) => nm(a).localeCompare(nm(b)));
      await load();
      sb.channel('rps-matches').on('postgres_changes', { event: '*', schema: 'public', table: 'rps_matches' }, reload).subscribe();
      sb.channel('rps-chat').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rps_messages' }, onMessage).subscribe();
    }
  } catch (e) { console.warn('rps boot', e); }
  render(); thumb($('#tabs'), true);
  const want = location.hash.match(/^#m-(\d+)$/);
  if (want && ME) { try { history.replaceState(null, '', location.pathname); } catch (e) {} openMatch(+want[1]); }
}
// a match in its pop-up: mine and live = throw / wait; anything else = the results
function openMatch(id) {
  const m = ALL.find((x) => x.id === id); if (!m || !ME) return false;
  if (m.status === 'live' && (m.a === ME.key || m.b === ME.key)) matchSheet(mine(m)); else watchSheet(m);
  return true;
}
const booted = boot();
// the bell opens a match here, on whatever page you're on (src/lib/rps-quick.js)
window.S4Rps = { open: async (id) => { await booted; await load(); return openMatch(+id); } };
addEventListener('s4-auth', () => location.reload());
