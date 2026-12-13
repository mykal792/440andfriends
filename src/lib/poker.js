// Texas Hold'em (/poker/): draws the league's live table and sends moves. Play chips only.
//
// The game itself runs in Supabase (migration 048). poker_load(tid) gives everything this member
// may see: seats, the hand (board so far, bets, whose turn, the clock), his own two cards, and
// everyone's cards at a showdown. Moves go through poker_act / poker_sit / poker_leave /
// poker_away / poker_rebuy. When a clock runs out or the next hand is due, every open page calls
// poker_tick(tid) and the first call does the work. Realtime on poker_tables (ver) reloads.
// /poker/?demo draws a made-up hand with no log in (screenshots, a look before the database is set up).
import { sb, currentMember } from './supabase.js';

const root = document.getElementById('pk');
const BASE = root.dataset.base;
const TID = +root.dataset.table || 1;
const $ = (s) => root.querySelector(s);
const stage = $('#pkStage'), bar = $('#pkBar'), lbBox = $('#pkLb');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
const errMsg = (e) => (e?.message || 'Something went wrong. Try again.').replace(/^.*?ERROR:\s*/, '');
const DEMO = new URLSearchParams(location.search).has('demo');

let S = null;            // the last poker_load()
let ME = null;           // member key
let NAMES = {};
let OFF = 0;             // server clock - this device's clock
let RAISE = null;        // the raise amount while the raise panel is open
let busy = false;
const nm = (k) => NAMES[k] || cap(k);
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" draggable="false" onerror="this.style.visibility='hidden'">`;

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
function card(c, cls = '') {
  if (!c) return `<span class="pk-c back ${cls}"><i></i></span>`;
  const r = c[0], s = c[1];
  return `<span class="pk-c ${s} ${cls}" aria-label="${RANK[r] || r}${s}"><b>${RANK[r] || r}</b><svg viewBox="0 0 24 24" aria-hidden="true">${SUIT[s]}</svg></span>`;
}

// ---------------------------------------------------------------- the table
const hand = () => S?.hand || null;
const live = () => { const h = hand(); return h && h.street !== 'done' ? h : null; };
const mySeat = () => S?.seats.find((s) => s.key === ME) || null;
const player = (seat) => hand()?.players?.find((p) => p.seat === seat) || null;
const myPlayer = () => { const h = hand(); return h?.players?.find((p) => p.key === ME) || null; };
const myTurn = () => { const h = live(), p = myPlayer(); return !!(h && p && h.to_act === p.seat); };
const serverNow = () => Date.now() + OFF;

function geometry() {
  const narrow = stage.clientWidth < 600;
  return narrow ? { rx: 41, ry: 44, bx: 0.58, by: 0.6 } : { rx: 45.5, ry: 41, bx: 0.62, by: 0.56 };
}
function pos(seat, N, rot, k = 1) {
  const g = geometry(), p = (seat - rot + N) % N, a = Math.PI / 2 + (p * 2 * Math.PI) / N;
  return { x: 50 + g.rx * k * Math.cos(a), y: 50 + g.ry * k * Math.sin(a) };
}

let built = 0;
function buildStage() {
  const N = S.table.seats;
  stage.innerHTML = `<div class="pk-rail"><div class="pk-felt"><span class="pk-logo pk-d">440 &amp; Friends</span></div></div>
    <div class="pk-mid"><div class="pk-pot pk-d" id="pkPot"></div><div class="pk-board" id="pkBoard"></div><div class="pk-res" id="pkRes"></div></div>
    <span class="pk-dealer pk-d" id="pkDealer" hidden>D</span>
    ${Array.from({ length: N }, (_, i) => `<div class="pk-seat" data-seat="${i}"></div><div class="pk-bet" data-bet="${i}"></div>`).join('')}`;
  built = N;
}

const RING = 2 * Math.PI * 47;
function seatHtml(s, p, h) {
  const mine = s.key === ME;
  const win = h?.street === 'done' ? h.result?.winners?.find((w) => w.seat === s.seat) : null;
  const showCards = p && !p.folded;
  const cards = showCards ? `<span class="pk-hole">${card(p.cards?.[0], 'sm')}${card(p.cards?.[1], 'sm')}</span>` : '';
  const tag = win ? `<span class="pk-tag win pk-d">+${fmt(win.amt)}</span>`
    : s.leaving ? '<span class="pk-tag pk-d">Leaving</span>'
    : s.away && !p ? '<span class="pk-tag pk-d">Away</span>'
    : p?.last ? `<span class="pk-tag pk-d ${p.last === 'fold' ? 'fold' : ''} ${p.last === 'all in' ? 'allin' : ''}">${esc(p.last)}</span>` : '';
  const hn = h?.street === 'done' && h.result?.showdown && p && !p.folded && p.hand ? `<span class="pk-hn">${esc(p.hand)}</span>` : '';
  return `<div class="pk-who ${mine ? 'me' : ''}">
      <span class="pk-face">${face(s.key)}<svg class="pk-clock" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/></svg></span>
      ${cards}
    </div>
    <div class="pk-plate"><b>${esc(nm(s.key))}</b><span>${s.stack > 0 ? fmt(s.stack) : (p?.all_in ? 'All in' : 'Out')}</span></div>
    ${tag}${hn}`;
}

function draw() {
  if (!S) return;
  const N = S.table.seats;
  if (built !== N) buildStage();
  const h = hand(), mine = mySeat(), rot = mine ? mine.seat : 0;
  const bySeat = Object.fromEntries(S.seats.map((s) => [s.seat, s]));
  for (let i = 0; i < N; i++) {
    const el = stage.querySelector(`[data-seat="${i}"]`), betEl = stage.querySelector(`[data-bet="${i}"]`);
    const s = bySeat[i], p = player(i), at = pos(i, N, rot);
    el.style.left = at.x + '%'; el.style.top = at.y + '%';
    if (!s) {
      const can = ME && !mine;
      const html = can ? `<button class="pk-sit pk-d" data-sit="${i}" aria-label="Sit in seat ${i + 1}">Sit</button>` : '<span class="pk-open"></span>';
      if (el.dataset.k !== '' || el.dataset.h !== html) { el.innerHTML = html; el.dataset.k = ''; el.dataset.h = html; }
      el.className = 'pk-seat empty';
    } else {
      const html = seatHtml(s, p, h);
      if (el.dataset.h !== html) {
        // keep the face <img> when it's the same guy (no flash)
        const old = el.querySelector('.pk-face img');
        el.innerHTML = html;
        if (old && el.dataset.k === s.key) el.querySelector('.pk-face img').replaceWith(old);
        el.dataset.h = html; el.dataset.k = s.key;
      }
      const win = h?.street === 'done' && h.result?.winners?.some((w) => w.seat === i);
      el.className = 'pk-seat' + (p?.folded ? ' folded' : '') + ((s.away && !p) || (!p && h && h.street !== 'done') ? ' out' : '')
        + (h && h.to_act === i && h.street !== 'done' ? ' turn' : '') + (win ? ' won' : '') + (s.key === ME ? ' mine' : '');
    }
    // the bet in front of him
    const b = p && p.bet > 0 && h.street !== 'done' ? p.bet : 0;
    const bp = pos(i, N, rot, geometry().bx);
    betEl.style.left = bp.x + '%'; betEl.style.top = bp.y + '%';
    const bh = b ? `<i></i><span>${fmt(b)}</span>` : '';
    if (betEl.innerHTML !== bh) betEl.innerHTML = bh;
    betEl.hidden = !b;
  }
  // dealer button: between the seat and its bet, a little to the side
  const d = $('#pkDealer');
  if (h) {
    const c = pos((h.button + 0.32) % N, N, rot, 0.78);
    d.style.left = c.x + '%'; d.style.top = c.y + '%'; d.hidden = false;
  } else d.hidden = true;
  // board + pot
  const board = h?.board || [];
  const bEl = $('#pkBoard'), want = board.join(',') + '|' + (h?.id || '');
  if (bEl.dataset.v !== want) {
    const had = bEl.dataset.v && bEl.dataset.v.split('|')[1] === String(h?.id) ? bEl.dataset.v.split('|')[0].split(',').filter(Boolean).length : 0;
    bEl.innerHTML = Array.from({ length: 5 }, (_, i) => board[i] ? card(board[i], i >= had ? 'deal' : '') : '<span class="pk-c slot"></span>').join('');
    bEl.dataset.v = want;
  }
  const pot = h ? (h.street === 'done' ? h.result?.pot : h.pot) : 0;
  $('#pkPot').innerHTML = pot ? `Pot <b>${fmt(pot)}</b>` : (S.seats.length < 2 ? 'Waiting for players' : '');
  $('#pkPot').hidden = false;
  const res = $('#pkRes');
  if (h?.street === 'done' && h.result?.winners?.length) {
    const ws = h.result.winners;
    res.innerHTML = ws.map((w) => `<span><b>${esc(nm(w.key))}</b> wins ${fmt(w.amt)}${w.hand ? ` · ${esc(w.hand)}` : ''}</span>`).join('');
  } else res.innerHTML = '';
  drawBar();
  clockLoop();
}

// ---------------------------------------------------------------- my controls
function drawBar() {
  const h = live(), m = mySeat(), p = myPlayer();
  if (!ME) { bar.innerHTML = `<div class="pk-note">${DEMO ? '' : `<a href="${BASE}/login/">Log in</a> to take a seat.`}</div>`; return; }
  if (!m) { bar.innerHTML = `<div class="pk-note">Tap an empty seat to sit down with ${fmt(S.table.buy_in)} chips.</div>`; return; }
  const hole = p && !p.folded && p.cards ? `<div class="pk-mine"><div class="pk-mc">${card(p.cards[0], 'lg')}${card(p.cards[1], 'lg')}</div>${p.hand ? `<span class="pk-mh">${esc(p.hand)}</span>` : ''}</div>` : '';
  let main = '';
  if (myTurn()) {
    const toCall = Math.max(0, h.cur_bet - p.bet), stack = m.stack, maxTo = p.bet + stack;
    const minTo = Math.min(maxTo, h.cur_bet + h.min_raise), canRaise = stack > toCall;
    const word = h.cur_bet === 0 ? 'Bet' : 'Raise';
    if (RAISE != null && canRaise) {
      RAISE = Math.max(minTo, Math.min(maxTo, RAISE));
      const potAfter = h.pot + toCall;
      const pre = [['Min', minTo], ['½ Pot', h.cur_bet + Math.floor(potAfter / 2)], ['Pot', h.cur_bet + potAfter], ['All in', maxTo]]
        .map(([l, v]) => [l, Math.max(minTo, Math.min(maxTo, v))]);
      main = `<div class="pk-raise">
          <div class="pk-pre">${pre.map(([l, v]) => `<button class="pk-chip pk-d ${v === RAISE ? 'on' : ''}" data-pre="${v}">${l}</button>`).join('')}</div>
          <div class="pk-sl"><input type="range" id="pkRange" min="${minTo}" max="${maxTo}" step="${S.table.bb > 1 ? Math.min(S.table.sb, 5) : 1}" value="${RAISE}" aria-label="${word} amount">
            <span class="pk-amt pk-d" id="pkAmt">${fmt(RAISE)}</span></div>
          <div class="pk-acts"><button class="pk-b ghost pk-d" data-x="cancel">Back</button><button class="pk-b pk-d" data-x="raise">${RAISE === maxTo ? 'All in' : `${word} ${h.cur_bet ? 'to ' : ''}${fmt(RAISE)}`}</button></div>
        </div>`;
    } else {
      main = `<div class="pk-acts">
          <button class="pk-b ghost pk-d" data-x="fold">Fold</button>
          ${toCall === 0 ? '<button class="pk-b pk-d" data-x="check">Check</button>' : `<button class="pk-b pk-d" data-x="call">${toCall >= stack ? 'All in ' + fmt(stack) : 'Call ' + fmt(toCall)}</button>`}
          ${canRaise ? `<button class="pk-b mint pk-d" data-x="open">${word}</button>` : ''}
        </div>`;
    }
    main = `<div class="pk-your pk-d"><span class="pk-dot"></span>Your turn <span class="pk-left" id="pkLeft"></span></div>${main}`;
  } else {
    let line = '';
    if (m.leaving) line = 'You\'ll stand up when this hand ends.';
    else if (m.away) line = 'You\'re sitting out.';
    else if (m.stack < S.table.bb && (!p || p.folded || !h)) line = 'You\'re out of chips.';
    else if (h && h.to_act != null) { const w = S.seats.find((s) => s.seat === h.to_act); line = w ? `Waiting on ${esc(nm(w.key))}` : ''; }
    else if (!h && S.seats.filter((s) => !s.away && s.stack > 0).length < 2) line = 'Waiting for one more player.';
    else line = 'Next hand coming up.';
    const btns = [];
    if (m.stack < S.table.bb && (!p || p.folded || !h)) btns.push('<button class="pk-b mint pk-d" data-x="rebuy">Rebuy</button>');
    if (m.away) btns.push('<button class="pk-b pk-d" data-x="back">I\'m back</button>');
    else if (!m.leaving) btns.push('<button class="pk-b ghost pk-d" data-x="away">Sit out</button>');
    if (!m.leaving) btns.push('<button class="pk-b ghost pk-d" data-x="leave">Stand up</button>');
    main = `<div class="pk-wait">${line}</div><div class="pk-acts sm">${btns.join('')}</div>`;
  }
  bar.innerHTML = `<div class="pk-ctl ${hole ? '' : 'nohole'}">${hole}<div class="pk-move">${main}</div></div>`;
}

// ---------------------------------------------------------------- clock ring + timers
let raf = 0;
function clockLoop() {
  cancelAnimationFrame(raf);
  const h = live(); if (!h || h.to_act == null || !h.deadline) return;
  const end = Date.parse(h.deadline) - OFF, total = (S.table.turn_s || 30) * 1000;
  const ring = stage.querySelector(`[data-seat="${h.to_act}"] .pk-clock circle`);
  const step = () => {
    const left = Math.max(0, end - Date.now()), f = left / total;
    if (ring) { ring.style.strokeDasharray = RING; ring.style.strokeDashoffset = RING * (1 - f); ring.parentNode.classList.toggle('hot', left < 8000); }
    const t = $('#pkLeft'); if (t) t.textContent = Math.ceil(left / 1000) + 's';
    if (left > 0) raf = requestAnimationFrame(step);
  };
  step();
}

let tickT = 0;
function schedule() {
  clearTimeout(tickT);
  if (DEMO || !S || !ME) return;
  const h = hand();
  let at = null;
  if (h && h.deadline) at = Date.parse(h.deadline) - OFF;
  else if ((!h || h.street === 'done') && S.seats.filter((s) => !s.away && !s.leaving && s.stack > 0).length >= 2) at = Date.now();
  if (at == null) return;
  // a little spread so a full table doesn't all call at the same moment (the first one does the work)
  tickT = setTimeout(async () => { try { await sb.rpc('poker_tick', { tid: TID }); } catch (e) {} load(); }, Math.max(0, at - Date.now()) + 300 + Math.random() * 600);
}

// ---------------------------------------------------------------- data
let loading = null, again = false;
async function load() {
  if (DEMO) return;
  if (loading) { again = true; return loading; }
  loading = (async () => {
    try {
      const { data, error } = await sb.rpc('poker_load', { tid: TID });
      if (error) throw error;
      if (data) {
        OFF = Date.parse(data.now) - Date.now();
        const prevHand = S?.hand?.id, prevTurn = myTurn();
        S = data;
        if (S.hand?.id !== prevHand || !myTurn()) RAISE = null;
        draw(); lb(); schedule();
        if (myTurn() && !prevTurn) ping();
      }
    } catch (e) { console.warn('poker load', e); }
  })();
  await loading; loading = null;
  if (again) { again = false; return load(); }
}

// your turn: a soft buzz on phones that can, and the tab title
function ping() {
  try { navigator.vibrate?.(60); } catch (e) {}
  if (document.hidden) { const t = document.title; document.title = 'Your turn · ' + t.replace(/^Your turn · /, ''); addEventListener('focus', () => { document.title = t.replace(/^Your turn · /, ''); }, { once: true }); }
}

async function rpc(fn, args) {
  if (DEMO) { toast('This is the demo table. Log in and open /poker/ to play.'); return; }
  if (busy) return; busy = true;
  try { const { error } = await sb.rpc(fn, { tid: TID, ...args }); if (error) throw error; }
  catch (e) { toast(errMsg(e)); }
  finally { busy = false; }
  await load();
}

// ---------------------------------------------------------------- chip leaders
function lb() {
  const rows = (S?.stats || []).filter((r) => r.hands > 0);
  if (!rows.length) { lbBox.innerHTML = ''; return; }
  lbBox.innerHTML = `<h2 class="pk-d">Chip leaders</h2>
    <div class="pk-lt" role="table">
      <div class="pk-lr hd" role="row"><span></span><span>Player</span><span>Net</span><span class="w">Hands</span><span class="w">Won</span><span class="w">Biggest pot</span></div>
      ${rows.map((r, i) => `<div class="pk-lr ${r.key === ME ? 'me' : ''}" role="row">
        <span class="pk-n">${i + 1}</span>
        <span class="pk-lp">${face(r.key)}<b>${esc(nm(r.key))}</b></span>
        <span class="pk-net ${r.net > 0 ? 'up' : r.net < 0 ? 'dn' : ''}">${r.net > 0 ? '+' : r.net < 0 ? '−' : ''}${fmt(Math.abs(r.net))}</span>
        <span class="w">${fmt(r.hands)}</span><span class="w">${fmt(r.won)}</span><span class="w">${r.best ? fmt(r.best) : '—'}</span></div>`).join('')}
    </div>`;
}

// ---------------------------------------------------------------- taps
root.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'pkInfo') { const o = $('#pkHow').hidden; $('#pkHow').hidden = !o; t.setAttribute('aria-expanded', String(o)); return; }
  if (t.dataset.sit != null) { rpc('poker_sit', { s: +t.dataset.sit }).then(() => !DEMO && sb.rpc('poker_tick', { tid: TID }).then(load)); return; }
  if (t.dataset.pre) { RAISE = +t.dataset.pre; drawBar(); return; }
  const x = t.dataset.x; if (!x) return;
  if (x === 'open') { const h = live(), p = myPlayer(); RAISE = Math.min(p.bet + mySeat().stack, h.cur_bet + h.min_raise); drawBar(); return; }
  if (x === 'cancel') { RAISE = null; drawBar(); return; }
  if (x === 'raise') { const v = RAISE; RAISE = null; rpc('poker_act', { act: 'raise', amt: v }); return; }
  if (['fold', 'check', 'call'].includes(x)) { rpc('poker_act', { act: x, amt: null }); return; }
  if (x === 'rebuy') rpc('poker_rebuy', {});
  if (x === 'away') rpc('poker_away', { on_off: true });
  if (x === 'back') rpc('poker_away', { on_off: false }).then(() => !DEMO && sb.rpc('poker_tick', { tid: TID }).then(load));
  if (x === 'leave') rpc('poker_leave', {});
});
root.addEventListener('input', (e) => {
  if (e.target.id !== 'pkRange') return;
  RAISE = +e.target.value;
  const h = live(), p = myPlayer(), maxTo = p.bet + mySeat().stack;
  $('#pkAmt').textContent = fmt(RAISE);
  const go = bar.querySelector('[data-x="raise"]');
  if (go) go.textContent = RAISE === maxTo ? 'All in' : `${h.cur_bet === 0 ? 'Bet' : 'Raise to'} ${fmt(RAISE)}`;
  bar.querySelectorAll('[data-pre]').forEach((b) => b.classList.toggle('on', +b.dataset.pre === RAISE));
});
let rw = 0;
addEventListener('resize', () => { cancelAnimationFrame(rw); rw = requestAnimationFrame(() => draw()); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

// ---------------------------------------------------------------- start
async function boot() {
  if (DEMO) { const d = await import('./poker-demo.js'); ME = d.ME; NAMES = d.NAMES; const k = new URLSearchParams(location.search).get('demo'); S = d.state(k); if (k === 'watch') ME = null; OFF = 0;
    if (S.raise) RAISE = 300;
    draw(); lb(); return; }
  try {
    const m = await currentMember();
    ME = m?.key || null;
    if (!ME) { stage.innerHTML = `<div class="pk-empty">Members only. <a href="${BASE}/login/">Log in</a> to pull up a chair.</div>`; return; }
    const { data: mem } = await sb.from('members').select('key, display_name');
    NAMES = Object.fromEntries((mem || []).map((r) => [r.key, cap(r.display_name || r.key)]));
    await load();
    if (!S) { stage.innerHTML = '<div class="pk-empty">The table isn\'t set up yet.</div>'; return; }
    sb.channel('poker-' + TID).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'poker_tables', filter: `id=eq.${TID}` }, () => load()).subscribe();
    setInterval(() => { if (!document.hidden) load(); }, 15000);      // in case Realtime drops
  } catch (e) { console.warn('poker boot', e); }
}
boot();
addEventListener('s4-auth', () => location.reload());
