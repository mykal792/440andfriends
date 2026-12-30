// Blackjack run in this browser, for anyone not logged in and for /blackjack/?demo: the same rules as the database
// table (migration 054: 6 decks, dealer stands on soft 17, 3 to 2, double any two, split pairs up to 4 hands, split aces
// one card) and the same bj_load shape, so blackjack.js draws it the same way. A couple of league faces sit in and play
// basic strategy so the table isn't empty. Nothing is saved. Keep it in step when the SQL rules change.
// Tournaments (migration 062) run here too, always for fun (no poker bank on this device): the guests join the sign-up.
const RANKS = '23456789TJQKA'.split(''), SUITS = ['s', 'h', 'd', 'c'];
export const cv = (c) => (c[0] === 'A' ? 1 : 'TJQK'.includes(c[0]) ? 10 : +c[0]);
export function val(cs) {
  let hard = 0, aces = 0;
  for (const c of cs) { if (!c) continue; hard += cv(c); if (c[0] === 'A') aces++; }
  return aces && hard + 10 <= 21 ? hard + 10 : hard;
}
export function soft(cs) {
  let hard = 0, aces = 0;
  for (const c of cs) { if (!c) continue; hard += cv(c); if (c[0] === 'A') aces++; }
  return !!aces && hard + 10 <= 21;
}
// the textbook move for a hand vs the dealer's up card (the computer players use it; the page can hint with it)
export function basic(h, up, canDouble, canSplit) {
  const d = cv(up) === 1 ? 11 : cv(up), t = val(h.cards), s = soft(h.cards);
  if (canSplit) {
    const r = cv(h.cards[0]) === 1 ? 11 : cv(h.cards[0]);
    if (r === 11 || r === 8) return 'split';
    if ((r === 9 && ![7, 10, 11].includes(d)) || (r === 7 && d <= 7) || (r === 6 && d <= 6) || ((r === 2 || r === 3) && d <= 7)) return 'split';
  }
  if (s) {
    if (t >= 19) return 'stand';
    if (t === 18) return d <= 6 && canDouble && d >= 3 ? 'double' : d <= 8 ? 'stand' : 'hit';
    return canDouble && d >= 4 && d <= 6 ? 'double' : 'hit';
  }
  if (t >= 17) return 'stand';
  if (t >= 13) return d <= 6 ? 'stand' : 'hit';
  if (t === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  if (t === 11) return canDouble ? 'double' : 'hit';
  if (t === 10) return canDouble && d <= 9 ? 'double' : 'hit';
  if (t === 9) return canDouble && d >= 3 && d <= 6 ? 'double' : 'hit';
  return 'hit';
}

export function createLocal({ me = 'you', guests = [], start = 1000, demo = '', onChange = () => {} } = {}) {
  const T = { id: 1, name: 'Blackjack', seats: 5, min_bet: 10, max_bet: 500, turn_s: 86400, bet_s: 6, bet_until: null, ver: 0, felt: 'green' };
  let shoe = [], pos = 0, round = null, n = 0, timers = [];
  const seats = [];                   // { seat, key, bet, last_bet, chip }
  const chips = {};                   // key -> stats
  const stat = (k) => (chips[k] ||= { key: k, chips: start, reloads: 0, hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, best_win: 0, best_chips: start, streak: 0, best_streak: 0, loss_streak: 0, worst_streak: 0 });
  const later = (ms, f) => { const t = setTimeout(() => { timers = timers.filter((x) => x !== t); f(); }, ms); timers.push(t); };
  const changed = () => { T.ver++; onChange(); };
  // a tournament (062): { id, mode, state, start_chips, hands, every, min_bet, max_bet, fee, fun, played, next_cut, by, ended_at, players: {key: {...}} }
  let X = null, xn = 0;
  const live = () => (X && X.state === 'running' ? X : null);
  const alive = (k) => { const p = live()?.players[k]; return !!p && p.out_at == null; };
  const stackOf = (k) => (live() ? live().players[k]?.chips ?? 0 : stat(k).chips);
  // take chips (negative gives back) from the tournament stack while one runs, else the free-play stack
  function take(k, amt) {
    const x = live();
    if (x) { const p = x.players[k]; if (!p || p.chips < amt) return false; p.chips -= amt; return true; }
    const c = stat(k); if (c.chips < amt) return false; c.chips -= amt; return true;
  }
  const lim = () => (live() ? [X.min_bet, X.max_bet] : [T.min_bet, T.max_bet]);
  const shuffle = () => { shoe = []; for (let g = 0; g < 6; g++) for (const r of RANKS) for (const s of SUITS) shoe.push(r + s); for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; } pos = 0; };
  const draw = () => { if (pos >= shoe.length) shuffle(); return shoe[pos++]; };
  shuffle();
  stat(me);
  guests.forEach((g, i) => { seats.push({ seat: g.seat ?? [0, 4, 3][i], key: g.key, bet: 0, last_bet: 0, chip: g.chip }); stat(g.key).chips = g.chips ?? start; });

  const hands = () => round?.hands || [];
  const cur = () => (round && round.phase === 'play' ? hands().find((h) => h.seat === round.to_seat && h.idx === round.to_idx) : null);
  function finish() {
    const dbj = round.dealer.length === 2 && val(round.dealer) === 21;
    const open = hands().some((h) => val(h.cards) <= 21 && !(h.cards.length === 2 && val(h.cards) === 21 && !h.split));
    if (open && !dbj) while (val(round.dealer) < 17) round.dealer.push(draw());
    const dv = val(round.dealer);
    for (const h of hands()) {
      const hv = val(h.cards), nat = h.cards.length === 2 && hv === 21 && !h.split;
      let res, pay;
      if (hv > 21) { res = 'bust'; pay = 0; }
      else if (nat && dbj) { res = 'push'; pay = h.bet; }
      else if (nat) { res = 'bj'; pay = h.bet + Math.floor(h.bet * 3 / 2); }
      else if (dbj) { res = 'lose'; pay = 0; }
      else if (dv > 21 || hv > dv) { res = 'win'; pay = h.bet * 2; }
      else if (hv === dv) { res = 'push'; pay = h.bet; }
      else { res = 'lose'; pay = 0; }
      Object.assign(h, { result: res, paid: pay, done: true });
      if (round.tourney && res !== 'push') { const up = res === 'win' || res === 'bj', x = X?.runs?.[h.key] || 0; if (X) (X.runs ||= {})[h.key] = up ? Math.max(x, 0) + 1 : Math.min(x, 0) - 1; }
      if (round.tourney) { const p = X?.id === round.tourney ? X.players[h.key] : null; if (p) p.chips += pay; continue; }
      const c = stat(h.key), won = res === 'win' || res === 'bj';
      c.chips += pay; c.hands++; c.wins += won; c.losses += res === 'lose' || res === 'bust'; c.pushes += res === 'push'; c.blackjacks += res === 'bj';
      c.best_win = Math.max(c.best_win, pay - h.bet); c.streak = won ? c.streak + 1 : res === 'push' ? c.streak : 0;
      if (res !== 'push') c.loss_streak = won ? 0 : c.loss_streak + 1;
      c.worst_streak = Math.max(c.worst_streak, c.loss_streak); c.best_streak = Math.max(c.best_streak, c.streak); c.best_chips = Math.max(c.best_chips, c.chips);
    }
    const hold = 5000 + 1100 * Math.max(0, round.dealer.length - 2);
    Object.assign(round, { phase: 'done', to_seat: null, to_idx: null, deadline: new Date(Date.now() + hold).toISOString() });
    T.bet_until = null;
    if (round.tourney && live()?.id === round.tourney) after(hold);
    later(hold + 50, () => { guestBets(); tryDeal(); changed(); });
  }
  function after(hold) {
    const x = X; x.played++;
    const ps = Object.entries(x.players), up = () => ps.filter(([, p]) => p.out_at == null);
    let busted = 0;
    for (const [, p] of up()) if (p.chips < x.min_bet) { p.out_at = x.played; p.how = 'bust'; busted++; }
    if (x.mode === 'elim' && x.played >= x.next_cut) {
      const a = up();
      if (busted || a.length <= 1) x.next_cut = x.played + x.every;
      else {
        const lo = Math.min(...a.map(([, p]) => p.chips)), low = a.filter(([, p]) => p.chips === lo);
        if (low.length === 1) { low[0][1].out_at = x.played; low[0][1].how = 'cut'; x.next_cut = x.played + x.every; }
        else x.next_cut = x.played + 1;
      }
    }
    if (!check()) { T.bet_until = new Date(Date.now() + hold + T.bet_s * 1000).toISOString(); later(hold + T.bet_s * 1000 + 60, () => { if (tryDeal()) changed(); }); }
  }
  function check() {
    const x = live(); if (!x) return false;
    const a = Object.values(x.players).filter((p) => p.out_at == null).length;
    if (a <= 1 || (x.mode === 'tourney' && x.played >= x.hands)) { end(); return true; }
    return false;
  }
  function end() {
    const x = X;
    seats.forEach((s) => { if (s.bet && x.players[s.key]) { x.players[s.key].chips += s.bet; } s.bet = 0; });
    const kk = (p) => [p.out_at == null ? 1 : 0, p.out_at ?? 0, p.chips];
    const rows = Object.entries(x.players).sort(([, a], [, b]) => { const ka = kk(a), kb = kk(b); return kb[0] - ka[0] || kb[1] - ka[1] || kb[2] - ka[2]; });
    rows.forEach(([, p], i) => { const prev = rows[i - 1]?.[1]; p.place = prev && (prev.out_at ?? -1) === (p.out_at ?? -1) && prev.chips === p.chips ? prev.place : i + 1; });
    Object.assign(x, { state: 'done', ended_at: new Date().toISOString() }); T.bet_until = null;
  }
  const clock = () => (T.turn_s < 999 ? new Date(Date.now() + T.turn_s * 1000).toISOString() : null);
  function next() {
    const h = hands().find((x) => !x.done);
    if (!h) { finish(); return; }
    Object.assign(round, { to_seat: h.seat, to_idx: h.idx, deadline: h.key === me ? clock() : null });
    if (h.key !== me) later(900 + Math.random() * 700, () => guestMove(h));
  }
  function deal() {
    const ins = seats.filter((s) => s.bet > 0).sort((a, b) => a.seat - b.seat);
    if (!ins.length) return false;
    if (pos > shoe.length * 0.75) shuffle();
    round = { id: ++n, n, tourney: live()?.id || null, phase: 'play', dealer: [], to_seat: null, to_idx: null, deadline: null,
      hands: ins.map((s) => ({ seat: s.seat, idx: 0, key: s.key, cards: [], bet: s.bet, doubled: false, split: false, done: false, result: null, paid: null })) };
    ins.forEach((s) => { s.last_bet = s.bet; s.bet = 0; });
    hands().forEach((h) => h.cards.push(draw())); round.dealer.push(draw());
    hands().forEach((h) => h.cards.push(draw())); round.dealer.push(draw());
    hands().forEach((h) => { if (val(h.cards) === 21) h.done = true; });
    T.bet_until = null;
    if (val(round.dealer) === 21) finish(); else next();
    return true;
  }
  function tryDeal() {
    if (round && (round.phase === 'play' || new Date(round.deadline) > Date.now())) return false;
    if (X?.state === 'open') return false;
    const x = live(), late = T.bet_until && new Date(T.bet_until) <= Date.now();
    if (x && late) seats.forEach((s) => { if (!s.bet && alive(s.key)) { const p = x.players[s.key], b = Math.min(p.chips, x.min_bet); p.chips -= b; s.bet = b; } });
    if (!seats.some((s) => s.bet > 0)) return false;
    if (seats.some((s) => s.bet === 0 && (!x || alive(s.key))) && !late) return false;
    return deal();
  }
  function guestBets() {
    if (!seats.some((s) => s.key === me)) return;          // the guests only play while you're sitting
    if (X?.state === 'open') return;
    seats.filter((s) => s.key !== me && !s.bet && (!live() || alive(s.key))).forEach((s, i) => later(600 + i * 500 + Math.random() * 600, () => {
      if (round?.phase === 'play' || s.bet || X?.state === 'open' || (live() && !alive(s.key))) return;
      const [lo, hi] = lim();
      if (!live()) { const c = stat(s.key); if (c.chips < lo) { c.chips += start; c.reloads++; } }
      const want = live() ? [1, 1, 2, 4, 6][Math.floor(Math.random() * 5)] * lo : [10, 25, 25, 50, 100][Math.floor(Math.random() * 5)];
      const b = Math.max(lo, Math.min(stackOf(s.key), hi, want));
      if (!take(s.key, b)) return;
      s.bet = b; if (!T.bet_until) armBet(); tryDeal(); changed();
    }));
  }
  function armBet() { T.bet_until = new Date(Date.now() + T.bet_s * 1000).toISOString(); later(T.bet_s * 1000 + 50, () => { if (tryDeal()) changed(); }); }
  function act(h, move) {
    if (move === 'hit') { h.cards.push(draw()); if (val(h.cards) >= 21) h.done = true; }
    else if (move === 'stand') h.done = true;
    else if (move === 'double') {
      if (h.cards.length !== 2 || (h.split && h.cards[0][0] === 'A')) throw new Error('You can only double on your first two cards.');
      if (!take(h.key, h.bet)) throw new Error('Not enough chips to double.');
      h.bet *= 2; h.doubled = true; h.cards.push(draw()); h.done = true;
    } else if (move === 'split') {
      if (h.cards.length !== 2 || cv(h.cards[0]) !== cv(h.cards[1])) throw new Error('Only a pair can be split.');
      const mine = hands().filter((x) => x.seat === h.seat);
      if (mine.length >= 4) throw new Error('Four hands is the most.');
      if (!take(h.key, h.bet)) throw new Error('Not enough chips to split.');
      const aces = h.cards[0][0] === 'A', idx = Math.max(...mine.map((x) => x.idx)) + 1;
      const nh = { seat: h.seat, idx, key: h.key, cards: [h.cards[1], draw()], bet: h.bet, doubled: false, split: true, done: false, result: null, paid: null };
      h.cards = [h.cards[0], draw()]; h.split = true;
      round.hands.push(nh); round.hands.sort((a, b) => a.seat - b.seat || a.idx - b.idx);
      [h, nh].forEach((x) => { if (aces || val(x.cards) === 21) x.done = true; });
    } else throw new Error('Unknown move.');
    if (h.done || h.key !== me) next();      // a guest who can still take a card goes again (the hand used to freeze there)
  }
  function guestMove(h) {
    if (!round || round.phase !== 'play' || cur() !== h) return;
    const c = { chips: stackOf(h.key) }, two = h.cards.length === 2;
    const canSplit = two && cv(h.cards[0]) === cv(h.cards[1]) && hands().filter((x) => x.seat === h.seat).length < 4 && c.chips >= h.bet;
    let m = basic(h, round.dealer[0], two && !(h.split && h.cards[0][0] === 'A') && c.chips >= h.bet, canSplit);
    try { act(h, m); } catch (e) { act(h, 'stand'); }
    changed();
  }

  // ?demo looks: a hand in play on your turn (default), betting, or the end of a hand
  if (demo && !['lobby', 'setup', 'match'].includes(demo)) {
    seats.push({ seat: 2, key: me, bet: 0, last_bet: 25, chip: 'blue' });
    const st = (k, c) => { const x = stat(k); x.chips = c; x.hands = 40; x.wins = 19; x.losses = 17; x.pushes = 4; x.blackjacks = 2; x.best_win = 150; x.best_streak = 5; x.worst_streak = 6; if (k === me) x.streak = demo === 'cold' ? 0 : 4; else x.loss_streak = 2; if (k === me && demo === 'cold') x.loss_streak = 3; };
    st(me, 1240); seats.filter((s) => s.key !== me).forEach((s, i) => st(s.key, [860, 1515, 990][i]));
    if (demo.startsWith('t') && demo !== 'talk') {
      // tournament looks: tsign = sign-up open, tour = Elimination mid-way (one out), twin = it's over
      const P = (c, o = {}) => ({ chips: c, fee: 1000, prize: 0, out_at: null, how: null, place: null, ...o });
      const keys = [me, ...seats.filter((s) => s.key !== me).map((s) => s.key)];
      if (!seats.some((s) => s.seat === 1)) { seats.push({ seat: 1, key: 'greg', bet: 0, last_bet: 0, chip: 'charcoal' }); keys.push('greg'); }
      X = { id: 1, mode: 'elim', state: 'open', start_chips: 1000, hands: 30, every: 5, min_bet: 10, max_bet: 500, fee: 1000, fun: false,
        played: 0, next_cut: 5, by: me, ended_at: null, players: {} };
      xn = 1;
      if (demo === 'tsign') { X.players[me] = P(1000); X.players[keys[1]] = P(1000); }
      else {
        X.state = 'running'; X.played = 7; X.next_cut = 10;
        const cs = [1340, 905, 560, 0];
        keys.forEach((k, i) => { X.players[k] = P(cs[i] ?? 700); });
        X.players[keys[3]] = P(220, { out_at: 5, how: 'cut' });
        seats.filter((s) => s.key !== me).forEach((s) => { s.bet = 0; });
        if (demo === 'twin') {
          X.state = 'done'; X.played = 23; X.ended_at = new Date().toISOString();
          Object.assign(X.players[keys[0]], { chips: 3105, place: 1, prize: 4000 });
          Object.assign(X.players[keys[1]], { chips: 410, out_at: 20, how: 'cut', place: 2 });
          Object.assign(X.players[keys[2]], { chips: 0, out_at: 14, how: 'bust', place: 3 });
          Object.assign(X.players[keys[3]], { place: 4 });
        } else { T.bet_until = new Date(Date.now() + 60000).toISOString(); seats.find((s) => s.key === keys[1]).bet = 100; X.players[keys[1]].chips -= 100; }
      }
    } else if (demo === 'bet') { seats.find((s) => s.key === me).bet = 0; seats.filter((s) => s.key !== me).forEach((s, i) => { s.bet = [25, 100][i] || 10; stat(s.key).chips -= s.bet; }); T.bet_until = new Date(Date.now() + 9000).toISOString(); }
    else {
      round = { id: 7, n: 7, phase: 'play', dealer: ['Kd', '6c'], to_seat: 2, to_idx: 0, deadline: null, hands: [
        { seat: 0, idx: 0, key: seats[0].key, cards: ['9h', '8s'], bet: 25, doubled: false, split: false, done: true, result: null, paid: null },
        { seat: 2, idx: 0, key: me, cards: ['8d', '8c'], bet: 50, doubled: false, split: false, done: false, result: null, paid: null },
        { seat: 4, idx: 0, key: seats[1]?.key || 'hayden', cards: ['As', '5h'], bet: 100, doubled: false, split: false, done: false, result: null, paid: null },
      ] };
      n = 7;
      if (demo === 'full') {
        // every seat taken, two hands split: the most the table ever has to hold
        const extra = [['greg', 1, 'mint'], ['scarpitti', 3, 'gray']];
        extra.forEach(([k, seat, chip]) => { seats.push({ seat, key: k, bet: 0, last_bet: 0, chip }); st(k, 720 + seat * 55); });
        const H = (seat, key, cards, bet, o = {}) => ({ seat, idx: 0, key, cards, bet, doubled: false, split: false, done: true, result: null, paid: null, ...o });
        round.hands = [H(0, seats[0].key, ['9h', '4s', '2d', '6c'], 25), H(1, 'greg', ['Jh', '6d', '9c'], 500), H(2, me, ['8d', 'Qs'], 50, { split: true }), H(2, me, ['8c', '3h', '2s'], 50, { split: true, idx: 1, done: false }),
          H(3, 'scarpitti', ['5h', '6s', 'Kh'], 200, { doubled: true, done: false }), H(4, seats[1].key, ['As', '3c'], 100, { split: true, done: false }), H(4, seats[1].key, ['Ad', '7h'], 100, { split: true, idx: 1, done: false })];
        round.to_idx = 1; round.deadline = new Date(Date.now() + 21000).toISOString();
      }
      if (demo === 'alone') {      // just you (no chat box); Hayden sits down after a few seconds and it comes in
        const [hay] = seats.filter((x) => x.key !== me).slice(-1);
        for (let i = seats.length - 1; i >= 0; i--) if (seats[i].key !== me) seats.splice(i, 1);
        round.hands = round.hands.filter((h) => h.key === me);
        later(9000, () => { seats.push(hay); changed(); });
      }
      if (demo === 'reveal') {
        // the dealer's slow reveal: everyone stands, he turns 4 + 2, then draws 3, 5, 9 = bust
        round.dealer = ['4c', '2d'];
        round.hands.forEach((h) => { h.done = h.key !== me; }); round.hands[1].cards = ['Td', '8c'];
        shoe.splice(pos, 0, '3h', '5s', '9c');
        later(1600, () => { act(round.hands[1], 'stand'); changed(); });
      }
      if (demo === 'done') {
        round.hands[1] = { ...round.hands[1], cards: ['8d', 'Qs'], idx: 0, split: true, done: true };
        round.hands.splice(2, 0, { seat: 2, idx: 1, key: me, cards: ['8c', '3h', 'Td'], bet: 50, doubled: false, split: true, done: true, result: null, paid: null });
        round.hands[3] = { ...round.hands[3], cards: ['As', '5h', '4d'], done: true };
        round.dealer = ['Kd', '6c', '9s'];
        const save = start; finish(); timers.forEach(clearTimeout); timers = [];
        round.deadline = new Date(Date.now() + 60000).toISOString(); void save;
      }
    }
  }

  const rpc = {
    bj_sit({ s }) { if (live()) throw new Error('A tournament is on. Watch from here; the table opens again when it ends.'); if (seats.some((x) => x.key === me)) throw new Error("You're already sitting."); if (seats.some((x) => x.seat === s)) throw new Error('Someone just took that seat.'); seats.push({ seat: s, key: me, bet: 0, last_bet: 0, chip: null }); guestBets(); },
    bj_leave() {
      const s = seats.find((x) => x.key === me); if (!s) return;
      const x = live(), inT = x && x.players[me];
      if (inT) inT.chips += s.bet; else stat(me).chips += s.bet;
      seats.splice(seats.indexOf(s), 1);
      if (X?.state === 'open') { delete X.players[me]; if (!Object.keys(X.players).length) X.state = 'off'; }
      if (inT && inT.out_at == null) Object.assign(inT, { out_at: x.played, how: 'left' });
      if (round?.phase === 'play') { const c = cur(); hands().filter((h) => h.key === me).forEach((h) => { h.done = true; }); if (c?.key === me) next(); }
      if (inT && round?.phase !== 'play') check();
      tryDeal();
    },
    bj_bet({ amt }) {
      const s = seats.find((x) => x.key === me); if (!s) throw new Error('Sit down first.');
      if (round?.phase === 'play') throw new Error('Wait for this hand to finish.');
      if (X?.state === 'open') throw new Error('Sign-up is open. Join the tournament or wait for it to start.');
      if (live() && !alive(me)) throw new Error("You're out of this tournament.");
      const [lo, hi] = lim();
      if (amt && (amt < lo || amt > hi)) throw new Error(`Bets are ${lo} to ${hi} chips.`);
      if (!take(me, amt - s.bet)) throw new Error('Not enough chips.');
      s.bet = amt; if (amt && !T.bet_until) armBet(); tryDeal();
    },
    bj_act({ act: m }) { const h = cur(); if (!h || h.key !== me) throw new Error("It's not your turn."); act(h, m); if (cur() === h) round.deadline = clock(); },
    bj_reload() { if (live()) throw new Error('No reloads during a tournament.'); const c = stat(me); if (c.chips >= T.min_bet) throw new Error('You still have chips.'); c.chips += start; c.reloads++; },
    bj_tick() { const h = cur(); if (h?.key === me && round.deadline && new Date(round.deadline) <= Date.now()) { act(h, 'stand'); return; } tryDeal(); },
    bj_tourney_open({ mode, start_chips, n: hn, min_bet, max_bet }) {
      if (!seats.some((x) => x.key === me)) throw new Error('Sit down first.');
      if (X && ['open', 'running'].includes(X.state)) throw new Error("There's already a tournament at this table.");
      if (round?.phase === 'play') throw new Error('Wait for this hand to finish.');
      if (max_bet < min_bet || max_bet > start_chips) throw new Error('The max bet has to be at least the min bet and no more than the starting chips.');
      seats.forEach((s) => { stat(s.key).chips += s.bet; s.bet = 0; }); T.bet_until = null;
      X = { id: ++xn, mode, state: 'open', start_chips, hands: mode === 'tourney' ? hn : 30, every: mode === 'elim' ? hn : 5, min_bet, max_bet,
        fee: 0, fun: true, played: 0, next_cut: 0, by: me, ended_at: null, players: {} };
      X.players[me] = { chips: start_chips, fee: 0, prize: 0, out_at: null, how: null, place: null };
      // the guests sitting with you sign up a moment later
      seats.filter((s) => s.key !== me).forEach((s, i) => later(900 + i * 700, () => { if (X?.state === 'open' && seats.includes(s)) { X.players[s.key] = { chips: X.start_chips, fee: 0, prize: 0, out_at: null, how: null, place: null }; changed(); } }));
    },
    bj_tourney_join({ on_off }) {
      if (X?.state !== 'open') throw new Error('Sign-up is closed.');
      if (on_off) { if (!seats.some((x) => x.key === me)) throw new Error('Sit down first.'); X.players[me] ||= { chips: X.start_chips, fee: 0, prize: 0, out_at: null, how: null, place: null }; }
      else { delete X.players[me]; if (!Object.keys(X.players).length) X.state = 'off'; }
    },
    bj_tourney_start() {
      if (X?.state !== 'open') throw new Error("There's no sign-up to start.");
      if (!X.players[me]) throw new Error('Join first.');
      if (Object.keys(X.players).length < 2) throw new Error('It takes two. Get someone to join.');
      for (let i = seats.length - 1; i >= 0; i--) if (!X.players[seats[i].key]) seats.splice(i, 1);
      Object.values(X.players).forEach((p) => { p.chips = X.start_chips; });
      Object.assign(X, { state: 'running', played: 0, next_cut: X.every });
      armBet(); guestBets();
    },
    bj_tourney_cancel() { if (!X || !['open', 'running'].includes(X.state)) return; if (X.state === 'running') seats.forEach((s) => { s.bet = 0; }); X.state = 'off'; T.bet_until = null; guestBets(); },
    bj_clock({ secs }) { T.turn_s = secs; },
    bj_look({ felt_key }) { T.felt = felt_key || T.felt; },
    card_chip({ c }) { const s = seats.find((x) => x.key === me); if (s) s.chip = c; try { localStorage.setItem('bj-chip', c); } catch (e) {} },
  };
  return {
    call(name, args = {}) { try { rpc[name](args); changed(); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
    state() {
      const r = round;
      const shown = r && r.phase === 'done';
      const board = Object.values(chips).filter((c) => c.hands > 0 || c.key === me).map((c) => {
        const s = live() ? null : seats.find((x) => x.key === c.key), lv = r?.phase === 'play' && !r.tourney ? hands().filter((h) => h.key === c.key).reduce((a, h) => a + h.bet, 0) : 0;
        return { ...c, net: c.chips + (s?.bet || 0) + lv - start * (1 + c.reloads) };
      }).sort((a, b) => b.net - a.net);
      return JSON.parse(JSON.stringify({
        now: new Date().toISOString(), me, local: true,
        table: { ...T, min_bet: lim()[0], max_bet: lim()[1] }, seats: [...seats].sort((a, b) => a.seat - b.seat),
        round: r && { id: r.id, n: r.n, phase: r.phase, to_seat: r.to_seat, to_idx: r.to_idx, deadline: r.deadline,
          dealer: shown ? r.dealer : [r.dealer[0], null], dealer_total: shown ? val(r.dealer) : val([r.dealer[0]]), dealer_soft: shown ? soft(r.dealer) : soft([r.dealer[0]]),
          hands: r.hands.map((h) => ({ ...h, total: val(h.cards), soft: soft(h.cards) })) },
        chips: live()?.players[me] ? live().players[me].chips : stat(me).chips, board,
        streak: live()?.players[me] ? live().runs?.[me] || 0 : stat(me).streak || -stat(me).loss_streak, bank: null, commish: false,
        tourney: X && X.state !== 'off' ? { ...X, pot: Object.values(X.players).reduce((a, p) => a + (p.fee || 0), 0), players: Object.entries(X.players).map(([key, p]) => {
          const s = seats.find((z) => z.key === key), lv = r?.phase === 'play' && r.tourney === X.id ? hands().filter((h) => h.key === key).reduce((a, h) => a + h.bet, 0) : 0;
          return { key, ...p, chips: p.chips + (X.state === 'running' ? (s?.bet || 0) + lv : 0) };
        }) } : null,
      }));
    },
    stop() { timers.forEach(clearTimeout); timers = []; },
  };
}
