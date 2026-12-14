// Blackjack (/blackjack/): the Card Room's second table. Everyone at the table plays the dealer; play chips only.
// The game runs in Supabase (migration 054): bj_load(tid) gives the table, the seats (with each member's chip color),
// the hand in play (the dealer's hole card hidden until it's over), your chips and the chip count board. Moves go through
// bj_sit / bj_leave / bj_bet / bj_act / bj_reload. When a turn clock or the betting clock runs out, every open page calls
// bj_tick(tid) and the first call does the work. Realtime on bj_tables (ver) reloads.
// Logged out, /blackjack/?demo (=bet/done), or before migration 054 is run: the same table in this browser (blackjack-local.js).
import { sb, currentMember } from './supabase.js';
import * as snd from './poker-sound.js';
import { chipOf, chipFace, chipStack, chipCount } from './card-chips.js';

const root = document.getElementById('bj');
const BASE = root.dataset.base, TID = +root.dataset.table || 1, START = +root.dataset.start || 1000;
const BETS = JSON.parse(root.dataset.bets || '[10,25,100,500]');
const CHIPS = JSON.parse(root.dataset.chips || '[]');
const $ = (s) => root.querySelector(s);
const stage = $('#bjStage'), bar = $('#bjBar'), lbBox = $('#bjLb'), feedEl = $('#bjFeed');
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

function toast(t) { const e = $('#bjToast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }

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
// seat 0 is the dealer's left (your right), the way the cards go round
const POS = [{ x: 87, y: 47 }, { x: 69, y: 66 }, { x: 50, y: 72 }, { x: 31, y: 66 }, { x: 13, y: 47 }];
let built = 0;
function build() {
  const n = S.table.seats;
  stage.innerHTML = `<div class="bj-rail"><div class="bj-felt">
      <div class="bj-rules"><b>BLACKJACK PAYS 3 TO 2</b><span>DEALER STANDS ON SOFT 17</span></div>
    </div></div>
    <div class="bj-dealer" id="bjDealer"></div>
    ${Array.from({ length: n }, (_, i) => `<div class="bj-seat" data-seat="${i}" style="left:${POS[i % 5].x}%;top:${POS[i % 5].y}%"></div>`).join('')}
    <div class="bj-fx" id="bjFx"></div>`;
  built = n;
}

// what's been drawn already: cards that are new get the deal animation, chips that are new drop in
let seenCards = {}, seenStack = {}, revealAt = 0, flown = null, lastRid = null;
function handHtml(h, r, d) {
  const id = `${r.id}:${h.seat}:${h.idx}`, had = seenCards[id] ?? 0;
  seenCards[id] = h.cards.length;
  const cards = h.cards.map((c, i) => card(c, i >= had ? 'deal' : '', i >= had ? `animation-delay:${(i - had) * 120}ms` : '')).join('');
  const turn = r.phase === 'play' && r.to_seat === h.seat && r.to_idx === h.idx;
  const res = r.phase === 'done' && h.result ? `<span class="bj-res ${h.result}" style="animation-delay:${d}ms">${RES[h.result]}</span>` : '';
  const tot = `<span class="bj-tot ${h.total > 21 ? 'bust' : ''} ${h.total === 21 ? 'b21' : ''}">${h.total > 21 ? 'Bust' : totalTxt(h)}</span>`;
  return `<div class="bj-hand ${turn ? 'turn' : ''} ${h.doubled ? 'dbl' : ''}"><span class="bj-cards n${h.cards.length}">${cards}</span>${tot}${res}</div>`;
}
function seatHtml(i, s, r) {
  if (!s) {
    const can = (ME || LOCAL) && !mySeat();
    return can ? `<button class="bj-sit bj-d" data-sit="${i}" aria-label="Sit in seat ${i + 1}">Sit</button>` : '<span class="bj-open"></span>';
  }
  const hands = r ? r.hands.filter((h) => h.seat === i) : [];
  const d = revealDelay();
  const bet = hands.length ? hands.reduce((a, h) => a + h.bet, 0) : s.bet || (s.key === ME ? PEND : 0);
  const showStack = hands.length ? flown !== r.id : bet > 0;
  const c = chipFor(s.key), skey = `${s.key}:${r?.id || 'b'}`;
  const had = seenStack[skey] ?? 0, n = chipCount(bet);
  seenStack[skey] = n;
  const stack = showStack && bet ? chipStack(c, bet, Math.max(0, n - had)) : '';
  const money = s.key === ME ? (S.chips ?? 0) : null;
  return `<div class="bj-hands n${hands.length}">${hands.map((h) => handHtml(h, r, d)).join('')}</div>
    <div class="bj-spot ${s.key === ME && !s.bet && !hands.length && PEND ? 'pend' : ''}" data-spot="${i}">${stack}${showStack && bet ? `<span class="bj-amt">${fmt(bet)}</span>` : ''}</div>
    <div class="bj-who"><span class="bj-face">${face(s.key)}</span><span class="bj-plate"><b>${esc(nm(s.key))}</b>${money != null ? `<span>${fmt(money)}</span>` : ''}</span></div>`;
}
// once the hand is over, the dealer turns his cards one by one; results wait for him
const STEP = 700;
function revealDelay() { const r = round(); if (!r || r.phase !== 'done') return 0; return Math.max(0, revealAt - Date.now()); }
function dealerHtml(r) {
  if (!r) return `<span class="bj-dl bj-d">Dealer</span><span class="bj-cards dealer"><span class="bj-c slot"></span><span class="bj-c slot"></span></span>`;
  const id = `${r.id}:d`, had = seenCards[id] ?? 0, done = r.phase === 'done';
  const cards = r.dealer.map((c, i) => {
    let cls = '', st = '';
    if (done && i >= 1 && i >= Math.min(had, 1) && (i === 1 ? had < 99 && !seenCards[id + 'f'] : i >= had)) {
      cls = i === 1 ? 'flip' : 'deal'; st = `animation-delay:${i === 1 ? 0 : (i - 1) * STEP}ms`;
    } else if (!done && i >= had) { cls = 'deal'; st = `animation-delay:${i * 240}ms`; }
    return card(c, cls, st);
  }).join('');
  seenCards[id] = r.dealer.length;
  if (done) seenCards[id + 'f'] = 1;
  const d = revealDelay();
  const tot = r.dealer[1] || done ? r.dealer_total : r.dealer_total;
  return `<span class="bj-dl bj-d">Dealer</span><span class="bj-cards dealer n${r.dealer.length}">${cards}</span>
    <span class="bj-tot ${done && r.dealer_total > 21 ? 'bust' : ''}" style="${done ? `animation:bj-in .3s ${d}ms both` : ''}">${done ? (r.dealer_total > 21 ? 'Bust' : r.dealer_total) : tot}</span>`;
}

function draw() {
  if (!S) return;
  if (built !== S.table.seats) build();
  const r = round();
  if (r && r.id !== lastRid) { lastRid = r.id; flown = null; }
  const bySeat = Object.fromEntries(S.seats.map((s) => [s.seat, s]));
  const dl = $('#bjDealer'), dh = dealerHtml(r);
  if (dl.dataset.h !== dh) { dl.innerHTML = dh; dl.dataset.h = dh; }
  for (let i = 0; i < S.table.seats; i++) {
    const el = stage.querySelector(`[data-seat="${i}"]`), s = bySeat[i];
    const html = seatHtml(i, s, r);
    if (el.dataset.h !== html) {
      const old = el.querySelector('.bj-face img');
      el.innerHTML = html; el.dataset.h = html;
      if (old && el.dataset.k === s?.key) el.querySelector('.bj-face img')?.replaceWith(old);
      el.dataset.k = s?.key || '';
    }
    el.className = 'bj-seat' + (s ? '' : ' empty') + (s?.key === ME ? ' mine' : '') + (r?.phase === 'play' && r.to_seat === i ? ' turn' : '');
  }
  drawBar(); drawFeed();
}

// ---------------------------------------------------------------- the bar
const TIME_SVG = (left, all) => `<svg class="bj-clk" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="t"/><circle cx="18" cy="18" r="15" class="f" style="stroke-dasharray:${(94.25 * Math.max(0, left) / all).toFixed(1)} 94.25"/></svg>`;
function secsLeft(at) { return at ? Math.max(0, Math.ceil((new Date(at).getTime() - serverNow()) / 1000)) : 0; }
function drawBar() {
  const me = mySeat(), r = round(), chips = S.chips ?? 0, ch = chipOf(CHIPS, myChip());
  let html;
  if (!ME && !LOCAL) html = `<p class="bj-msg">Members only. <a href="${BASE}/login/">Log in</a> to play.</p>`;
  else if (!me) html = `<p class="bj-msg">${S.seats.length >= S.table.seats ? 'The table is full.' : 'Tap an open seat to sit down.'}</p><span class="bj-mine">Your chips <b>${fmt(chips)}</b></span>`;
  else if (myTurn()) {
    const h = curHand(), two = h.cards.length === 2;
    const canD = two && !(h.split && h.cards[0][0] === 'A') && chips >= h.bet;
    const canS = two && cv(h.cards[0]) === cv(h.cards[1]) && chips >= h.bet && r.hands.filter((x) => x.seat === h.seat).length < 4;
    const left = secsLeft(r.deadline), all = S.table.turn_s || 30;
    html = `<div class="bj-row"><span class="bj-st"><i class="dot"></i><b class="bj-d">Your turn</b><span>${h.split ? `Hand ${h.idx + 1} · ` : ''}${h.total > 21 ? 'Bust' : totalTxt(h)}</span></span>${r.deadline && all < 999 ? `<span class="bj-left">${TIME_SVG(left, all)}<i>${left}s</i></span>` : ''}</div>
      <div class="bj-acts four"><button class="bj-b bj-d" data-act="hit">Hit</button><button class="bj-b solid bj-d" data-act="stand">Stand</button>
        <button class="bj-b bj-d" data-act="double" ${canD ? '' : 'disabled'}>Double</button><button class="bj-b bj-d" data-act="split" ${canS ? '' : 'disabled'}>Split</button></div>`;
  } else if (playing()) {
    const h = curHand(), mine = r.hands.filter((x) => x.key === ME);
    const line = mine.length ? mine.map((x) => (x.total > 21 ? 'Bust' : x.total === 21 && x.cards.length === 2 && !x.split ? 'Blackjack!' : `You have ${x.total}`)).join(' · ') : "You're sitting this one out.";
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">${h ? `${esc(nm(h.key))}'s turn` : 'Dealer'}</b><span>${line}</span></span></div>`;
  } else if (me.bet > 0) {
    const wait = S.seats.filter((s) => !s.bet).map((s) => nm(s.key));
    const left = secsLeft(S.table.bet_until);
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Bet out · ${fmt(me.bet)}</b><span>${wait.length ? `Waiting on ${esc(wait.join(', '))}${left ? ` · cards in ${left}s` : ''}` : 'Here come the cards…'}</span></span></div>
      <div class="bj-acts one"><button class="bj-b bj-d" data-x="unbet">Take it back</button></div>`;
  } else if (chips + PEND < S.table.min_bet && !PEND) {
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Out of chips</b><span>Reload for another ${fmt(START)}. It counts on the board.</span></span></div>
      <div class="bj-acts one"><button class="bj-b mint bj-d" data-x="reload">Reload ${fmt(START)}</button></div>`;
  } else {
    const last = me.last_bet && me.last_bet <= chips ? me.last_bet : 0;
    html = `<div class="bj-row"><span class="bj-st"><b class="bj-d">Place your bet</b><span>${PEND ? `${fmt(PEND)} out of ${fmt(chips)}` : `You have ${fmt(chips)} · ${S.table.min_bet} to ${S.table.max_bet}`}</span></span>
        <button class="bj-cpick" data-x="pick" aria-label="Chip color" title="Chip color">${chipFace(ch)}</button></div>
      <div class="bj-chips">${BETS.map((b) => `<button class="bj-chip" data-add="${b}" ${PEND + b > Math.min(chips, S.table.max_bet) ? 'disabled' : ''} aria-label="Add ${b}">${chipFace(ch, b >= 1000 ? b / 1000 + 'K' : String(b))}</button>`).join('')}</div>
      <div class="bj-acts three"><button class="bj-b bj-d" data-x="clear" ${PEND ? '' : 'disabled'}>Clear</button>
        <button class="bj-b bj-d" data-x="same" ${last ? '' : 'disabled'}>${last ? `Same ${fmt(last)}` : 'Same bet'}</button>
        <button class="bj-b mint bj-d" data-x="bet" ${PEND >= S.table.min_bet ? '' : 'disabled'}>Deal${PEND ? ` ${fmt(PEND)}` : ''}</button></div>`;
  }
  const foot = me ? `<div class="bj-foot"><button class="bj-lk" data-x="leave">Stand up</button></div>` : '';
  html = `<div class="bj-ctl">${html}${foot}</div>${PICK ? pickHtml() : ''}`;
  if (bar.dataset.h !== html) { bar.innerHTML = html; bar.dataset.h = html; }
}
const cv = (c) => (c[0] === 'A' ? 1 : 'TJQK'.includes(c[0]) ? 10 : +c[0]);
function pickHtml() {
  const cur = myChip();
  return `<div class="bj-pick"><b class="bj-d">Pick your chips</b><p>Everyone at the table sees your color.</p>
    <div class="bj-pk">${CHIPS.map((c) => `<button class="bj-pc ${c.key === cur ? 'on' : ''}" data-chip="${c.key}" aria-label="${esc(c.name)} chips" title="${esc(c.name)}">${chipFace(c)}<i>${esc(c.name)}</i></button>`).join('')}</div></div>`;
}

// ---------------------------------------------------------------- what just happened
let FEED = [];
function feedAdd(k, html, cls = '') { FEED.unshift({ k, html, cls, at: Date.now() }); FEED.length = Math.min(FEED.length, 3); drawFeed(true); }
function drawFeed(fresh) {
  const html = FEED.map((f, i) => `<div class="bj-fl ${i === 0 && fresh ? 'new' : ''} ${i === 0 ? 'top' : ''} ${f.cls}">${f.k ? `<span class="bj-ff">${face(f.k)}</span>` : ''}<span>${f.html}</span></div>`).join('');
  if (feedEl.dataset.h !== html) { feedEl.innerHTML = html; feedEl.dataset.h = html; }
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
  const extra = Math.max(0, r.dealer.length - 2);
  revealAt = Date.now() + STEP * (extra + 1);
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
    }
  }
  flown = r.id;
  setTimeout(() => draw(), 30);
}

// ---------------------------------------------------------------- the chip count
let LBV = 'net';
function lb() {
  const rows = S?.board || [];
  if (!rows.length) { lbBox.innerHTML = ''; return; }
  const body = rows.map((r, i) => {
    const pct = r.hands ? Math.round((100 * r.wins) / r.hands) : 0;
    return `<div class="bj-lr ${r.key === ME ? 'me' : ''}" role="row"><span class="bj-n">${i + 1}</span><span class="bj-lp"><span class="bj-ff">${face(r.key)}</span><b>${esc(nm(r.key))}</b></span>
      <span class="w">${fmt(r.chips)}</span><span class="net ${r.net > 0 ? 'up' : r.net < 0 ? 'down' : ''}">${signed(r.net)}</span>
      <span class="w">${fmt(r.hands)}</span><span class="w m">${r.hands ? pct + '%' : '—'}</span><span class="m">${fmt(r.blackjacks)}</span><span class="m">${fmt(r.best_streak)}</span><span class="m">${r.best_win ? '+' + fmt(r.best_win) : '—'}</span></div>`;
  }).join('');
  lbBox.innerHTML = `<div class="bj-lh"><h2 class="bj-d">The chip count</h2><span class="bj-lnote">${LOCAL?.isLocal ? 'This device only' : 'Net = chips − reloads'}</span></div>
    <div class="bj-lt" role="table"><div class="bj-lr h" role="row"><span></span><span>Player</span><span class="w">Chips</span><span>Net</span><span class="w">Hands</span><span class="w m">Won</span><span class="m">BJs</span><span class="m">Streak</span><span class="m">Best hand</span></div>${body}</div>`;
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
  draw(); lb(); schedule();
}
// the next moment something is due (a turn clock, the betting clock, the end of the result): ask the table then
function schedule() {
  clearTimeout(tickT);
  const r = round(), ats = [];
  if (r?.deadline && (r.phase === 'play' ? (S.table.turn_s || 30) < 999 : true)) ats.push(new Date(r.deadline).getTime());
  if (S.table.bet_until) ats.push(new Date(S.table.bet_until).getTime());
  const next = Math.min(...ats.filter((t) => t > 0));
  if (Number.isFinite(next)) tickT = setTimeout(() => { (LOCAL ? LOCAL.call('bj_tick') : sb.rpc('bj_tick', { tid: TID })).then(load, load); }, Math.max(250, next - serverNow() + 300));
}
setInterval(() => { if (S && (myTurn() || (mySeat()?.bet && S.table.bet_until))) { delete bar.dataset.h; drawBar(); } }, 500);

// ---------------------------------------------------------------- taps
root.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'bjSound') { snd.setOn(!snd.on); paintSound(); return; }
  if (t.id === 'bjInfo') { const h = $('#bjHow'); h.hidden = !h.hidden; t.setAttribute('aria-expanded', String(!h.hidden)); return; }
  if (t.dataset.sit != null) {
    if (!ME && !LOCAL) { location.href = `${BASE}/login/`; return; }
    call('bj_sit', { s: +t.dataset.sit }).then(() => { if (!myChip()) PICK = true; return load(); }).catch((er) => toast(errMsg(er)));
    return;
  }
  if (t.dataset.add) { PEND += +t.dataset.add; snd.play.chips(1); draw(); return; }
  if (t.dataset.chip) {
    const c = t.dataset.chip; try { localStorage.setItem('bj-chip', c); } catch (er) {}
    PICK = false; call('card_chip', { c }).then(load).catch(() => draw()); draw(); return;
  }
  if (t.dataset.act) { t.disabled = true; call('bj_act', { act: t.dataset.act }).then(load).catch((er) => { toast(errMsg(er)); load(); }); return; }
  const x = t.dataset.x; if (!x) return;
  if (x === 'clear') { PEND = 0; draw(); return; }
  if (x === 'same') { PEND = mySeat()?.last_bet || 0; snd.play.chips(3); draw(); return; }
  if (x === 'bet') { const amt = PEND; call('bj_bet', { amt }).then(() => { PEND = 0; snd.play.chips(3); return load(); }).catch((er) => toast(errMsg(er))); return; }
  if (x === 'unbet') { call('bj_bet', { amt: 0 }).then(load).catch((er) => toast(errMsg(er))); return; }
  if (x === 'reload') { call('bj_reload').then(load).catch((er) => toast(errMsg(er))); return; }
  if (x === 'leave') { PEND = 0; call('bj_leave').then(load).catch((er) => toast(errMsg(er))); return; }
  if (x === 'pick') { PICK = !PICK; draw(); return; }
});
function paintSound() { const b = $('#bjSound'); b.setAttribute('aria-pressed', String(snd.on)); b.setAttribute('aria-label', snd.on ? 'Sound on' : 'Sound off'); b.classList.toggle('off', !snd.on); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

// ---------------------------------------------------------------- start
async function startLocal(me, note) {
  const { createLocal } = await import('./blackjack-local.js');
  const guests = [{ key: 'coyne', chip: 'orange' }, { key: 'hayden', chip: 'green' }];
  LOCAL = createLocal({ me, guests, start: START, demo: DEMO, onChange: () => load() });
  LOCAL.isLocal = true;
  if (note) $('#bjSub').textContent = note;
  load();
}
async function boot() {
  paintSound();
  if (DEMO) { ME = 'schilling'; NAMES = { coyne: 'Coyne', hayden: 'Hayden' }; return startLocal(ME, 'A made-up table to show how it looks.'); }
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
    draw(); lb(); schedule();
    sb.channel('bj-' + TID).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bj_tables', filter: `id=eq.${TID}` }, () => load()).subscribe();
    setInterval(() => { if (!document.hidden) load(); }, 15000);      // in case Realtime drops
  } catch (e) {
    console.warn('blackjack boot', e);
    startLocal(ME, "The league table isn't open yet, so this one runs on your device: you against the dealer, play chips, nothing saved.");
  }
}
boot();
addEventListener('s4-auth', () => location.reload());
