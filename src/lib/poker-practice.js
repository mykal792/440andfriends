// Hold'em practice table (/poker/?practice): you against computer players, play chips, all in this browser.
// Nothing here touches the database or the bank. It is the database engine (migrations 048-052:
// poker_start / poker_act / poker_draw / poker_advance / poker_finish / poker_score) written again in JS, and it
// hands poker.js the same shape poker_load() does, so the table draws exactly like the live one.
// Bots ("Robo 1".."Robo 5") act after a short think; their play is a simple read of hand strength vs pot odds,
// with a little bluffing, so a hand plays like a real one. Keys start with "bot" (poker.js draws a robot face).

const RANKS = '23456789TJQKA';
const rv = (c) => RANKS.indexOf(c[0]) + 2;
const B = 15;

// ---------------------------------------------------------------- scoring (same numbers as poker_score)
function straight(rs) {
  const u = [...new Set(rs.concat(rs.includes(14) ? [1] : []))].sort((a, b) => b - a);
  let run = 0, prev = 0, hi = 0;
  for (const r of u) { if (prev - r === 1) run++; else { run = 1; hi = r; } if (run === 5) return hi; prev = r; }
  return 0;
}
export function score(cards) {
  const rs = cards.map(rv).sort((a, b) => b - a);
  const bySuit = {}; for (const c of cards) (bySuit[c[1]] ||= []).push(rv(c));
  const fsuit = Object.keys(bySuit).find((s) => bySuit[s].length >= 5);
  const fr = fsuit ? bySuit[fsuit].sort((a, b) => b - a) : null;
  if (fr) { const sh = straight(fr); if (sh) return 8 * B ** 5 + sh * B ** 4; }
  const cnt = {}; for (const r of rs) cnt[r] = (cnt[r] || 0) + 1;
  const g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a), gc = g.map((r) => cnt[r]);
  const kick = (not, n) => rs.filter((x) => !not.includes(x)).slice(0, n);
  if (gc[0] === 4) { const k = kick([g[0]], 1); return 7 * B ** 5 + g[0] * B ** 4 + (k[0] || 0) * B ** 3; }
  if (gc[0] === 3 && gc[1] >= 2) return 6 * B ** 5 + g[0] * B ** 4 + g[1] * B ** 3;
  if (fr) return 5 * B ** 5 + fr[0] * B ** 4 + fr[1] * B ** 3 + fr[2] * B ** 2 + fr[3] * B + fr[4];
  const sh = straight(rs); if (sh) return 4 * B ** 5 + sh * B ** 4;
  if (gc[0] === 3) { const k = kick([g[0]], 2); return 3 * B ** 5 + g[0] * B ** 4 + (k[0] || 0) * B ** 3 + (k[1] || 0) * B ** 2; }
  if (gc[0] === 2 && gc[1] === 2) { const k = kick([g[0], g[1]], 1); return 2 * B ** 5 + g[0] * B ** 4 + g[1] * B ** 3 + (k[0] || 0) * B ** 2; }
  if (gc[0] === 2) { const k = kick([g[0]], 3); return B ** 5 + g[0] * B ** 4 + (k[0] || 0) * B ** 3 + (k[1] || 0) * B ** 2 + (k[2] || 0) * B; }
  return rs[0] * B ** 4 + (rs[1] || 0) * B ** 3 + (rs[2] || 0) * B ** 2 + (rs[3] || 0) * B + (rs[4] || 0);
}
function scoreOmaha(hole, board) {
  if (board.length < 3) return score(hole.slice(0, 2).concat(board));
  let best = 0;
  for (let a = 0; a < hole.length - 1; a++) for (let b = a + 1; b < hole.length; b++)
    for (let x = 0; x < board.length - 2; x++) for (let y = x + 1; y < board.length - 1; y++) for (let z = y + 1; z < board.length; z++) {
      const s = score([hole[a], hole[b], board[x], board[y], board[z]]); if (s > best) best = s;
    }
  return best;
}
export const best = (game, hole, board) => game === 'omaha' ? scoreOmaha(hole, board.slice(0, 5)) : game === 'draw' ? score(hole) : score(hole.concat(board.slice(0, 5)));
const ONE = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const MANY = ['', '', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'jacks', 'queens', 'kings', 'aces'];
export function handName(s) {
  const cat = Math.floor(s / B ** 5), a = Math.floor(s / B ** 4) % B, c = Math.floor(s / B ** 3) % B;
  return [`${ONE[a][0]?.toUpperCase()}${ONE[a].slice(1)} high`, `Pair of ${MANY[a]}`, `Two pair, ${MANY[a]} and ${MANY[c]}`, `Three ${MANY[a]}`,
    `Straight, ${ONE[a]} high`, `Flush, ${ONE[a]} high`, `Full house, ${MANY[a]} full of ${MANY[c]}`, `Four ${MANY[a]}`,
    a === 14 ? 'Royal flush' : `Straight flush, ${ONE[a]} high`][cat];
}

// ---------------------------------------------------------------- the table
const after = (seat, frm, n) => (((seat - frm - 1) % n) + n) % n;
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const deck = () => shuffle([...RANKS].flatMap((r) => ['s', 'h', 'd', 'c'].map((s) => r + s)));
const MIX = ['holdem', 'omaha', 'draw'];
export const BOT_NAMES = { bot1: 'Robo 1', bot2: 'Robo 2', bot3: 'Robo 3', bot4: 'Robo 4', bot5: 'Robo 5' };
const ME_SEAT = 5, BOT_SEATS = [0, 2, 8, 3, 7];     // spread round the table

export function createPractice(me) {
  const t = { id: 0, name: 'Practice', sb: 10, bb: 20, buy_in: 2000, seats: 10, turn_s: 30, game: 'holdem', felt: 'green', back: 'flag', ver: 0, button: null, mix_i: -1, mix_left: 0 };
  let seats = [];        // {seat, key, stack, away, leaving}
  let h = null;          // the hand (with hole cards for everyone)
  let n = 0;
  const stats = {};      // key -> {hands, won, net, best}
  const seatOf = (s) => seats.find((x) => x.seat === s);
  const P = (s) => h.players.find((p) => p.seat === s);
  const now = () => Date.now();
  const err = (m) => { throw new Error(m); };
  const isBot = (k) => /^bot/.test(k);
  const think = () => 1500 + Math.random() * 1500;   // owner: slow enough to see who did what

  function start() {
    const ins = seats.filter((s) => s.stack > 0 && !s.away && !s.leaving).map((s) => s.seat).sort((a, b) => a - b);
    if (ins.length < 2 || !seats.some((s) => s.key === me && s.stack > 0 && !s.away)) return false;
    let game = t.game;
    if (game === 'mixed') { if (t.mix_left <= 0) { t.mix_i = (t.mix_i + 1) % 3; t.mix_left = ins.length; } t.mix_left--; game = MIX[t.mix_i]; }
    const btn = ins.slice().sort((a, b) => after(a, t.button ?? -1, 10) - after(b, t.button ?? -1, 10))[0];
    const next = (frm) => ins.slice().sort((a, b) => after(a, frm, 10) - after(b, frm, 10))[0];
    const sbs = ins.length === 2 ? btn : next(btn), bbs = ins.length === 2 ? ins.find((x) => x !== btn) : next(sbs);
    const d = deck(), nh = game === 'omaha' ? 4 : game === 'draw' ? 5 : 2, cnt = ins.length;
    h = { id: ++n, n, game, button: btn, sb: sbs, bb: bbs, street: 'preflop', cur_bet: t.bb, min_raise: t.bb, to_act: bbs, deadline: null, result: null,
      board: game === 'draw' ? d.slice(nh * cnt) : d.slice(nh * cnt, nh * cnt + 5), shown: 0, drawn: 0,
      players: ins.map((s, i) => ({ seat: s, key: seatOf(s).key, hole: Array.from({ length: nh }, (_, g) => d[i + g * cnt]), start: seatOf(s).stack,
        bet: 0, total: 0, folded: false, all_in: false, acted: false, last: null, won: 0 })) };
    for (const s of [sbs, bbs]) {
      const st = seatOf(s), b = Math.min(st.stack, s === sbs ? t.sb : t.bb), p = P(s);
      st.stack -= b; p.bet = b; p.total = b; p.last = s === sbs ? 'small blind' : 'big blind'; p.all_in = st.stack === 0;
    }
    t.button = btn;
    advance();
    return true;
  }

  function advance() {
    for (let guard = 0; guard < 200; guard++) {
      const live = h.players.filter((p) => !p.folded), can = live.filter((p) => !p.all_in), owe = can.filter((p) => p.bet < h.cur_bet);
      if (live.length <= 1) return finish();
      const order = (ps) => ps.sort((a, b) => after(a.seat, h.to_act ?? h.button, 10) - after(b.seat, h.to_act ?? h.button, 10))[0];
      let nxt = null;
      if (h.street === 'draw') {
        nxt = order(live.filter((p) => !p.acted));
        if (nxt) {
          if (seatOf(nxt.seat)?.leaving || seatOf(nxt.seat)?.key !== nxt.key) { nxt.acted = true; nxt.last = 'stands pat'; h.to_act = nxt.seat; continue; }
          h.to_act = nxt.seat; h.deadline = now() + (isBot(nxt.key) ? think() : t.turn_s * 1000); return;
        }
        h.players.forEach((p) => { p.acted = false; });
        if (can.length <= 1) return finish();
        Object.assign(h, { street: 'river', cur_bet: 0, min_raise: t.bb, to_act: h.button });
        continue;
      } else if (!(can.length <= 1 && owe.length === 0)) {
        nxt = order(can.filter((p) => !p.acted || p.bet < h.cur_bet));
      }
      if (nxt) {
        if (seatOf(nxt.seat)?.leaving || seatOf(nxt.seat)?.key !== nxt.key) { nxt.folded = true; nxt.acted = true; nxt.last = 'fold'; h.to_act = nxt.seat; continue; }
        h.to_act = nxt.seat; h.deadline = now() + (isBot(nxt.key) ? think() : t.turn_s * 1000); return;
      }
      if (h.street === 'river') return finish();
      h.players.forEach((p) => { p.bet = 0; p.acted = false; if (!p.folded && !p.all_in) p.last = null; });
      if (h.game === 'draw') { Object.assign(h, { street: 'draw', cur_bet: 0, min_raise: t.bb, to_act: h.button }); continue; }
      if (can.length <= 1) { Object.assign(h, { street: 'river', shown: 5, cur_bet: 0, to_act: null }); return finish(); }
      const nx = { preflop: ['flop', 3], flop: ['turn', 4], turn: ['river', 5] }[h.street];
      Object.assign(h, { street: nx[0], shown: nx[1], cur_bet: 0, min_raise: t.bb, to_act: h.button });
    }
  }

  function finish() {
    const ps = h.players;
    const top = ps.slice().sort((a, b) => b.total - a.total)[0], second = Math.max(0, ...ps.filter((p) => p !== top).map((p) => p.total));
    if (top.total > second) { const x = top.total - second; top.total -= x; top.bet = Math.max(0, top.bet - x); seatOf(top.seat) && (seatOf(top.seat).stack += x); }
    const pot = ps.reduce((a, p) => a + p.total, 0), live = ps.filter((p) => !p.folded), showdown = live.length > 1;
    if (!showdown) live[0].won = pot;
    else {
      let prev = 0, paid = 0, lastw = null;
      const sc = new Map(live.map((p) => [p.seat, best(h.game, p.hole, h.board)]));
      for (const lv of [...new Set(live.map((p) => p.total).filter((x) => x > 0))].sort((a, b) => a - b)) {
        const amt = ps.reduce((a, p) => a + Math.min(p.total, lv) - Math.min(p.total, prev), 0);
        const el = live.filter((p) => p.total >= lv), top2 = Math.max(...el.map((p) => sc.get(p.seat)));
        lastw = el.filter((p) => sc.get(p.seat) === top2).sort((a, b) => after(a.seat, h.button, 10) - after(b.seat, h.button, 10));
        const share = Math.floor(amt / lastw.length), rem = amt % lastw.length;
        lastw.forEach((p, i) => { p.won += share + (i < rem ? 1 : 0); });
        paid += amt; prev = lv;
      }
      if (pot > paid && lastw) lastw[0].won += pot - paid;
    }
    for (const p of ps) {
      const st = seatOf(p.seat); if (st && st.key === p.key) st.stack += p.won;
      const s = (stats[p.key] ||= { key: p.key, hands: 0, won: 0, net: 0, best: 0 });
      s.hands++; s.won += p.won > 0 ? 1 : 0; s.net += p.won - p.total; if (p.won > p.total) s.best = Math.max(s.best, p.won);
    }
    Object.assign(h, { street: 'done', to_act: null, deadline: now() + (showdown ? 12000 : 5000), shown: showdown && h.game !== 'draw' ? 5 : h.shown,
      result: { pot, showdown, winners: ps.filter((p) => p.won > 0).sort((a, b) => b.won - a.won)
        .map((p) => ({ seat: p.seat, key: p.key, amt: p.won, hand: showdown ? handName(best(h.game, p.hole, h.board)) : null })) } });
    seats = seats.filter((s) => !s.leaving);
    for (const s of seats) if (isBot(s.key) && s.stack < t.bb) s.stack = t.buy_in;     // the robots always rebuy
  }

  // ---------------------------------------------------------------- moves (the same rules as poker_act / poker_draw)
  function act(seat, what, amt) {
    const p = P(seat), st = seatOf(seat);
    let x = 0, lbl;
    if (what === 'fold') { p.folded = true; p.acted = true; p.last = 'fold'; }
    else if (what === 'check') { if (p.bet < h.cur_bet) err(`You can't check. It's ${h.cur_bet - p.bet} to call.`); lbl = 'check'; }
    else if (what === 'call') { x = Math.min(h.cur_bet - p.bet, st.stack); lbl = x <= 0 ? 'check' : x === st.stack ? 'all in' : 'call ' + x; }
    else if (what === 'raise') {
      let maxto = p.bet + st.stack;
      if (h.game === 'omaha') maxto = Math.min(maxto, h.cur_bet + h.players.reduce((a, q) => a + q.total, 0) + (h.cur_bet - p.bet));
      amt = Math.min(amt, maxto);
      if (amt <= h.cur_bet) err(`A raise has to be more than ${h.cur_bet}.`);
      if (amt < h.cur_bet + h.min_raise && amt < p.bet + st.stack) err(`The smallest ${h.cur_bet === 0 ? 'bet' : 'raise'} is to ${h.cur_bet + h.min_raise}.`);
      const inc = amt - h.cur_bet; x = amt - p.bet;
      lbl = amt === p.bet + st.stack ? 'all in' : h.cur_bet === 0 ? 'bet ' + amt : 'raise to ' + amt;
      h.cur_bet = amt; h.min_raise = Math.max(h.min_raise, inc);
      h.players.forEach((q) => { if (q.seat !== seat && !q.folded && !q.all_in) q.acted = false; });
    }
    if (what !== 'fold') { st.stack -= x; p.bet += x; p.total += x; p.acted = true; p.last = lbl; p.all_in = st.stack === 0; }
    st.away = false;
    advance();
  }
  function drawCards(seat, idx) {
    const p = P(seat);
    idx = [...new Set(idx)].filter((i) => i >= 1 && i <= p.hole.length).sort((a, b) => a - b);
    if (idx.length > 3) err('You can throw away up to 3.');
    if (h.drawn + idx.length > h.board.length) {
      const held = new Set(h.players.filter((q) => !q.folded).flatMap((q) => q.hole).concat(h.board.slice(h.drawn)));
      h.board = h.board.concat(shuffle(deck().filter((c) => !held.has(c))));
    }
    idx.forEach((i, j) => { p.hole[i - 1] = h.board[h.drawn + j]; });
    h.drawn += idx.length; p.acted = true; p.last = idx.length ? 'drew ' + idx.length : 'stands pat';
    seatOf(seat).away = false;
    advance();
  }

  // ---------------------------------------------------------------- the robots
  function equity(p, sims) {
    const known = new Set(p.hole.concat(h.game === 'draw' ? [] : h.board.slice(0, h.shown)));
    const opp = h.players.filter((q) => !q.folded && q !== p).length || 1, nh = p.hole.length;
    const rest = deck().filter((c) => !known.has(c));
    let win = 0;
    for (let i = 0; i < sims; i++) {
      shuffle(rest); let k = 0;
      const board = h.game === 'draw' ? [] : h.board.slice(0, h.shown).concat(rest.slice(k, k += 5 - h.shown));
      const mine = best(h.game, p.hole, board);
      let beat = true, tie = 0;
      for (let o = 0; o < opp; o++) {
        const s = best(h.game, rest.slice(k, k += nh), board);
        if (s > mine) { beat = false; break; } if (s === mine) tie++;
      }
      if (beat) win += tie ? 1 / (tie + 1) : 1;
    }
    return win / sims;
  }
  function botMove(p) {
    if (h.street === 'draw') {      // keep pairs and better, four to a flush or a straight; else throw the 3 lowest
      const s = score(p.hole), cat = Math.floor(s / B ** 5);
      if (cat >= 4) return drawCards(p.seat, []);
      const suit = {}; p.hole.forEach((c) => { suit[c[1]] = (suit[c[1]] || 0) + 1; });
      const fs = Object.keys(suit).find((k) => suit[k] === 4);
      if (fs && cat < 2) return drawCards(p.seat, [p.hole.findIndex((c) => c[1] !== fs) + 1]);
      const cnt = {}; p.hole.forEach((c) => { cnt[c[0]] = (cnt[c[0]] || 0) + 1; });
      const loose = p.hole.map((c, i) => [c, i + 1]).filter(([c]) => cnt[c[0]] === 1).sort((a, b) => rv(a[0]) - rv(b[0]));
      return drawCards(p.seat, loose.slice(0, cat >= 1 ? 3 : 3).map((x) => x[1]));
    }
    const st = seatOf(p.seat), toCall = Math.min(h.cur_bet - p.bet, st.stack), pot = h.players.reduce((a, q) => a + q.total, 0);
    const e = equity(p, h.game === 'omaha' ? 70 : 160), opp = h.players.filter((q) => !q.folded && q !== p).length;
    const fair = 1 / (opp + 1);                  // what an average hand wins
    const edge = e / fair, r = Math.random();
    const raiseTo = (frac) => {
      const want = h.cur_bet + Math.max(h.min_raise, Math.round((pot + toCall) * frac / t.sb) * t.sb);
      return act(p.seat, 'raise', Math.min(want, p.bet + st.stack));
    };
    const canRaise = st.stack > toCall && h.players.some((q) => q !== p && !q.folded && !q.all_in);
    if (edge > 1.9 && canRaise && r < 0.8) return raiseTo(0.6 + Math.random() * 0.5);
    if (edge > 1.35 && canRaise && r < 0.35) return raiseTo(0.5);
    if (toCall === 0) return (canRaise && r < 0.07) ? raiseTo(0.5) : act(p.seat, 'check');      // a little bluff now and then
    const odds = toCall / (pot + toCall);
    if (e > odds * 1.1 || (toCall <= t.bb && edge > 0.7) || r < 0.04) return act(p.seat, 'call');
    return act(p.seat, 'fold');
  }

  // ---------------------------------------------------------------- what poker.js calls
  function tick() {
    for (let i = 0; i < 30; i++) {
      if (h && h.street !== 'done') {
        if (!h.deadline || h.deadline > now() || h.to_act == null) return;
        const p = P(h.to_act);
        if (isBot(p.key)) { botMove(p); continue; }
        if (h.street === 'draw') { p.acted = true; p.last = 'stands pat'; }
        else if (p.bet >= h.cur_bet) { p.acted = true; p.last = 'check'; }
        else { p.folded = true; p.acted = true; p.last = 'fold'; }
        seatOf(p.seat).away = true;
        advance();
      } else {
        if (h && h.deadline > now()) return;
        if (!start()) return;
      }
    }
  }
  function nextAt() {
    if (h && h.street !== 'done') return h.deadline;
    // the same test start() makes: you need chips too. (It used to say "now" while you were busted, so the page
    // redrew every few ms and Rebuy / Sit out / Stand up never got the tap: owner, Dec 2026.)
    if (seats.filter((s) => s.stack > 0 && !s.away && !s.leaving).length >= 2 && seats.some((s) => s.key === me && s.stack > 0 && !s.away)) return h ? h.deadline : now();
    return null;
  }
  function addBot() {
    const free = BOT_SEATS.filter((s) => !seatOf(s)), keys = Object.keys(BOT_NAMES).filter((k) => !seats.some((s) => s.key === k));
    if (!free.length || !keys.length) err('The table is full of robots.');
    seats.push({ seat: free[0], key: keys[0], stack: t.buy_in, away: false, leaving: false });
  }
  function dropBot() {
    const b = seats.filter((s) => isBot(s.key)).pop(); if (!b) return;
    if (h && h.street !== 'done' && h.players.some((p) => p.key === b.key && !p.folded)) b.leaving = true; else seats = seats.filter((s) => s !== b);
  }
  const mine = () => seats.find((s) => s.key === me);
  const look = (o) => { if (o.felt_key) t.felt = o.felt_key; if (o.back_key) t.back = o.back_key; };
  const bbFit = (c, b) => Math.min(Math.max(2, b), Math.floor(c / 10));
  function call(fn, a = {}) {
    const p = h && h.street !== 'done' ? h.players.find((x) => x.seat === h.to_act) : null;
    switch (fn) {
      case 'poker_open': {
        t.game = a.g; t.mix_i = -1; t.mix_left = 0; t.buy_in = a.cents;
        t.bb = bbFit(a.cents, a.bb_cents ?? Math.round(a.cents / 100)); t.sb = Math.max(1, Math.floor(t.bb / 2)); look(a);
        if (a.turn) t.turn_s = a.turn;
        seats = [{ seat: ME_SEAT, key: me, stack: a.cents, away: false, leaving: false }];
        for (let i = 0; i < (a.bots || 3); i++) addBot();
        h = null; break;
      }
      case 'poker_act': if (!p || p.key !== me) err("It's not your turn."); if (h.street === 'draw') err('Pick the cards to throw away first.'); act(p.seat, a.act, a.amt); break;
      case 'poker_draw': if (!p || p.key !== me || h.street !== 'draw') err("It's not your turn."); drawCards(p.seat, a.idx || []); break;
      case 'poker_sit': { if (mine()) err("You're already sitting."); if (seatOf(a.s)) err('That seat is taken.'); seats.push({ seat: a.s, key: me, stack: t.buy_in, away: false, leaving: false }); break; }
      case 'poker_leave': { const m = mine(); if (!m) break; if (h && h.street !== 'done' && h.players.some((x) => x.key === me && !x.folded)) m.leaving = true; else seats = seats.filter((s) => s !== m); break; }
      case 'poker_away': { const m = mine(); if (m) m.away = !!a.on_off; break; }
      case 'poker_rebuy': { const m = mine(); if (m && m.stack < t.bb) m.stack += t.buy_in; break; }
      case 'poker_game': t.game = a.g; t.mix_i = -1; t.mix_left = 0; break;
      case 'poker_look': look(a); break;
      case 'poker_stakes': { const d = t.buy_in / t.bb; t.buy_in = a.cents; t.bb = bbFit(a.cents, Math.round(a.cents / d)); t.sb = Math.max(1, Math.floor(t.bb / 2)); break; }
      case 'poker_clock': t.turn_s = a.secs; break;
      case 'poker_blinds': t.bb = bbFit(t.buy_in, a.bb_cents); t.sb = Math.max(1, Math.floor(t.bb / 2)); break;
      case 'bot_add': addBot(); break;
      case 'bot_drop': dropBot(); break;
      case 'practice_reset': seats = []; h = null; for (const k in stats) delete stats[k]; break;
      default: err('Not at the practice table.');
    }
    t.ver++;
  }
  function state() {
    const showdown = h?.street === 'done' && h.result?.showdown;
    const board = h ? (h.game === 'draw' ? [] : h.board.slice(0, h.shown)) : [];
    return {
      now: new Date().toISOString(), me, practice: true,
      table: { ...t },
      seats: seats.map((s) => ({ ...s })).sort((a, b) => a.seat - b.seat),
      hand: h && {
        id: h.id, n: h.n, game: h.game, street: h.street, button: h.button, sb: h.sb, bb: h.bb, cur_bet: h.cur_bet, min_raise: h.min_raise,
        to_act: h.to_act, deadline: h.deadline && new Date(h.deadline).toISOString(), result: h.result, board,
        pot: h.players.reduce((a, p) => a + p.total, 0),
        players: h.players.map((p) => {
          const open = showdown && !p.folded, own = p.key === me;
          return { seat: p.seat, key: p.key, bet: p.bet, total: p.total, folded: p.folded, all_in: p.all_in, last: p.last, won: p.won,
            cards: own || open ? p.hole.slice() : null,
            hand: open ? handName(best(h.game, p.hole, h.board)) : own && (h.game === 'draw' || h.shown >= 3) ? handName(best(h.game, p.hole, board)) : null };
        }),
      },
      night: '', money: [], stats: Object.values(stats).sort((a, b) => b.net - a.net), bank: [], moves: [],
    };
  }
  return { call, tick, state, nextAt, bots: () => seats.filter((s) => isBot(s.key)).length };
}
