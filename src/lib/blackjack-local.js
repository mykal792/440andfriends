// Blackjack run in this browser, for anyone not logged in and for /blackjack/?demo: the same rules as the database
// table (migration 054: 6 decks, dealer stands on soft 17, 3 to 2, double any two, split pairs up to 4 hands, split aces
// one card) and the same bj_load shape, so blackjack.js draws it the same way. A couple of league faces sit in and play
// basic strategy so the table isn't empty. Nothing is saved. Keep it in step when the SQL rules change.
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
  const T = { id: 1, name: 'Blackjack', seats: 5, min_bet: 10, max_bet: 500, turn_s: 9999, bet_s: 6, bet_until: null, ver: 0 };
  let shoe = [], pos = 0, round = null, n = 0, timers = [];
  const seats = [];                   // { seat, key, bet, last_bet, chip }
  const chips = {};                   // key -> stats
  const stat = (k) => (chips[k] ||= { key: k, chips: start, reloads: 0, hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, best_win: 0, best_chips: start, streak: 0, best_streak: 0 });
  const later = (ms, f) => { const t = setTimeout(() => { timers = timers.filter((x) => x !== t); f(); }, ms); timers.push(t); };
  const changed = () => { T.ver++; onChange(); };
  const shuffle = () => { shoe = []; for (let g = 0; g < 6; g++) for (const r of RANKS) for (const s of SUITS) shoe.push(r + s); for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; } pos = 0; };
  const draw = () => { if (pos >= shoe.length) shuffle(); return shoe[pos++]; };
  shuffle();
  stat(me);
  guests.forEach((g, i) => { seats.push({ seat: g.seat ?? [0, 4, 3][i], key: g.key, bet: 0, last_bet: 0, chip: g.chip }); stat(g.key).chips = g.chips ?? start; });

  const hands = () => round?.hands || [];
  const cur = () => (round && round.phase === 'play' ? hands().find((h) => h.seat === round.to_seat && h.idx === round.to_idx) : null);
  function finish() {
    const dbj = round.dealer.length === 2 && val(round.dealer) === 21;
    const live = hands().some((h) => val(h.cards) <= 21 && !(h.cards.length === 2 && val(h.cards) === 21 && !h.split));
    if (live && !dbj) while (val(round.dealer) < 17) round.dealer.push(draw());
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
      const c = stat(h.key), won = res === 'win' || res === 'bj';
      c.chips += pay; c.hands++; c.wins += won; c.losses += res === 'lose' || res === 'bust'; c.pushes += res === 'push'; c.blackjacks += res === 'bj';
      c.best_win = Math.max(c.best_win, pay - h.bet); c.streak = won ? c.streak + 1 : res === 'push' ? c.streak : 0;
      c.best_streak = Math.max(c.best_streak, c.streak); c.best_chips = Math.max(c.best_chips, c.chips);
    }
    const hold = 4000 + 700 * Math.max(0, round.dealer.length - 2);
    Object.assign(round, { phase: 'done', to_seat: null, to_idx: null, deadline: new Date(Date.now() + hold).toISOString() });
    T.bet_until = null;
    later(hold + 50, () => { guestBets(); tryDeal(); changed(); });
  }
  function next() {
    const h = hands().find((x) => !x.done);
    if (!h) { finish(); return; }
    Object.assign(round, { to_seat: h.seat, to_idx: h.idx, deadline: null });
    if (h.key !== me) later(900 + Math.random() * 700, () => guestMove(h));
  }
  function deal() {
    const ins = seats.filter((s) => s.bet > 0).sort((a, b) => a.seat - b.seat);
    if (!ins.length) return false;
    if (pos > shoe.length * 0.75) shuffle();
    round = { id: ++n, n, phase: 'play', dealer: [], to_seat: null, to_idx: null, deadline: null,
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
    if (!seats.some((s) => s.bet > 0)) return false;
    if (seats.some((s) => s.bet === 0) && (!T.bet_until || new Date(T.bet_until) > Date.now())) return false;
    return deal();
  }
  function guestBets() {
    if (!seats.some((s) => s.key === me)) return;          // the guests only play while you're sitting
    seats.filter((s) => s.key !== me && !s.bet).forEach((s, i) => later(600 + i * 500 + Math.random() * 600, () => {
      const c = stat(s.key); if (c.chips < 10) { c.chips += start; c.reloads++; }
      const b = Math.min(c.chips, [10, 25, 25, 50, 100][Math.floor(Math.random() * 5)]);
      if (round?.phase === 'play' || s.bet) return;
      c.chips -= b; s.bet = b; if (!T.bet_until) armBet(); if (tryDeal()) {} changed();
    }));
  }
  function armBet() { T.bet_until = new Date(Date.now() + T.bet_s * 1000).toISOString(); later(T.bet_s * 1000 + 50, () => { if (tryDeal()) changed(); }); }
  function act(h, move) {
    const c = stat(h.key);
    if (move === 'hit') { h.cards.push(draw()); if (val(h.cards) >= 21) h.done = true; }
    else if (move === 'stand') h.done = true;
    else if (move === 'double') {
      if (h.cards.length !== 2 || (h.split && h.cards[0][0] === 'A')) throw new Error('You can only double on your first two cards.');
      if (c.chips < h.bet) throw new Error('Not enough chips to double.');
      c.chips -= h.bet; h.bet *= 2; h.doubled = true; h.cards.push(draw()); h.done = true;
    } else if (move === 'split') {
      if (h.cards.length !== 2 || cv(h.cards[0]) !== cv(h.cards[1])) throw new Error('Only a pair can be split.');
      const mine = hands().filter((x) => x.seat === h.seat);
      if (mine.length >= 4) throw new Error('Four hands is the most.');
      if (c.chips < h.bet) throw new Error('Not enough chips to split.');
      c.chips -= h.bet;
      const aces = h.cards[0][0] === 'A', idx = Math.max(...mine.map((x) => x.idx)) + 1;
      const nh = { seat: h.seat, idx, key: h.key, cards: [h.cards[1], draw()], bet: h.bet, doubled: false, split: true, done: false, result: null, paid: null };
      h.cards = [h.cards[0], draw()]; h.split = true;
      round.hands.push(nh); round.hands.sort((a, b) => a.seat - b.seat || a.idx - b.idx);
      [h, nh].forEach((x) => { if (aces || val(x.cards) === 21) x.done = true; });
    } else throw new Error('Unknown move.');
    if (h.done) next();
  }
  function guestMove(h) {
    if (!round || round.phase !== 'play' || cur() !== h) return;
    const c = stat(h.key), two = h.cards.length === 2;
    const canSplit = two && cv(h.cards[0]) === cv(h.cards[1]) && hands().filter((x) => x.seat === h.seat).length < 4 && c.chips >= h.bet;
    let m = basic(h, round.dealer[0], two && !(h.split && h.cards[0][0] === 'A') && c.chips >= h.bet, canSplit);
    try { act(h, m); } catch (e) { act(h, 'stand'); }
    changed();
  }

  // ?demo looks: a hand in play on your turn (default), betting, or the end of a hand
  if (demo) {
    seats.push({ seat: 2, key: me, bet: 0, last_bet: 25, chip: 'blue' });
    const st = (k, c) => { const x = stat(k); x.chips = c; x.hands = 40; x.wins = 19; x.losses = 17; x.pushes = 4; x.blackjacks = 2; x.best_win = 150; x.best_streak = 5; };
    st(me, 1240); seats.filter((s) => s.key !== me).forEach((s, i) => st(s.key, [860, 1515, 990][i]));
    if (demo === 'bet') { seats.find((s) => s.key === me).bet = 0; seats.filter((s) => s.key !== me).forEach((s, i) => { s.bet = [25, 100][i] || 10; stat(s.key).chips -= s.bet; }); T.bet_until = new Date(Date.now() + 9000).toISOString(); }
    else {
      round = { id: 7, n: 7, phase: 'play', dealer: ['Kd', '6c'], to_seat: 2, to_idx: 0, deadline: null, hands: [
        { seat: 0, idx: 0, key: seats[0].key, cards: ['9h', '8s'], bet: 25, doubled: false, split: false, done: true, result: null, paid: null },
        { seat: 2, idx: 0, key: me, cards: ['8d', '8c'], bet: 50, doubled: false, split: false, done: false, result: null, paid: null },
        { seat: 4, idx: 0, key: seats[1]?.key || 'hayden', cards: ['As', '5h'], bet: 100, doubled: false, split: false, done: false, result: null, paid: null },
      ] };
      n = 7;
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
    bj_sit({ s }) { if (seats.some((x) => x.key === me)) throw new Error("You're already sitting."); if (seats.some((x) => x.seat === s)) throw new Error('Someone just took that seat.'); seats.push({ seat: s, key: me, bet: 0, last_bet: 0, chip: null }); guestBets(); },
    bj_leave() { const s = seats.find((x) => x.key === me); if (!s) return; stat(me).chips += s.bet; seats.splice(seats.indexOf(s), 1); if (round?.phase === 'play') { const c = cur(); hands().filter((h) => h.key === me).forEach((h) => { h.done = true; }); if (c?.key === me) next(); } tryDeal(); },
    bj_bet({ amt }) {
      const s = seats.find((x) => x.key === me); if (!s) throw new Error('Sit down first.');
      if (round?.phase === 'play') throw new Error('Wait for this hand to finish.');
      if (amt && (amt < T.min_bet || amt > T.max_bet)) throw new Error(`Bets are ${T.min_bet} to ${T.max_bet} chips.`);
      const c = stat(me), diff = amt - s.bet; if (c.chips < diff) throw new Error('Not enough chips.');
      c.chips -= diff; s.bet = amt; if (amt && !T.bet_until) armBet(); tryDeal();
    },
    bj_act({ act: m }) { const h = cur(); if (!h || h.key !== me) throw new Error("It's not your turn."); act(h, m); },
    bj_reload() { const c = stat(me); if (c.chips >= T.min_bet) throw new Error('You still have chips.'); c.chips += start; c.reloads++; },
    bj_tick() { tryDeal(); },
    card_chip({ c }) { const s = seats.find((x) => x.key === me); if (s) s.chip = c; try { localStorage.setItem('bj-chip', c); } catch (e) {} },
  };
  return {
    call(name, args = {}) { try { rpc[name](args); changed(); return Promise.resolve(); } catch (e) { return Promise.reject(e); } },
    state() {
      const r = round;
      const shown = r && r.phase === 'done';
      const board = Object.values(chips).filter((c) => c.hands > 0 || c.key === me).map((c) => {
        const s = seats.find((x) => x.key === c.key), lv = r?.phase === 'play' ? hands().filter((h) => h.key === c.key).reduce((a, h) => a + h.bet, 0) : 0;
        return { ...c, net: c.chips + (s?.bet || 0) + lv - start * (1 + c.reloads) };
      }).sort((a, b) => b.net - a.net);
      return JSON.parse(JSON.stringify({
        now: new Date().toISOString(), me, local: true,
        table: T, seats: [...seats].sort((a, b) => a.seat - b.seat),
        round: r && { id: r.id, n: r.n, phase: r.phase, to_seat: r.to_seat, to_idx: r.to_idx, deadline: r.deadline,
          dealer: shown ? r.dealer : [r.dealer[0], null], dealer_total: shown ? val(r.dealer) : val([r.dealer[0]]), dealer_soft: shown ? soft(r.dealer) : soft([r.dealer[0]]),
          hands: r.hands.map((h) => ({ ...h, total: val(h.cards), soft: soft(h.cards) })) },
        chips: stat(me).chips, board,
      }));
    },
    stop() { timers.forEach(clearTimeout); timers = []; },
  };
}
