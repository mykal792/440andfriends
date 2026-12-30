// /poker/?demo: a made-up hand so the table can be seen without logging in (and before migration 048
// runs). ?demo = your turn on the flop, ?demo=raise = the raise panel open, ?demo=done = a showdown (done4 = four hands shown),
// ?demo=watch = not sitting, ?demo=setup / ?demo=wait = an empty table / sitting alone, ?demo=bank = the banker's view of the bank, ?demo=omaha / ?demo=draw = the other games (draw = your turn to throw away). Nothing here talks to the database.
export const ME = 'schilling';
export const NAMES = {};
const T = { id: 1, name: 'The 440 Room', sb: 10, bb: 20, buy_in: 2000, seats: 10, turn_s: 30, ver: 1 };
const SEATS = [
  ['coyne', 0, 1460], ['greg', 1, 820], ['hayden', 2, 2210], ['scarpitti', 4, 640], ['schilling', 5, 930],
  ['gangus', 6, 1105], ['garrett', 8, 0], ['scotty', 9, 1290],
];
// the bank (051): bal = in the bank, table = at the table now
const BANK = [
  { key: 'hayden', bal: 6470, table: 2210, added: 4000, waiting: 0, paid: 0 },
  { key: 'scotty', bal: 4045, table: 1290, added: 2000, waiting: 0, paid: 2000 },
  { key: 'schilling', bal: 6450, table: 930, added: 6000, waiting: 0, paid: 0 },
  { key: 'coyne', bal: 540, table: 1460, added: 2000, waiting: 0, paid: 0 },
  { key: 'greg', bal: 0, table: 820, added: 4000, waiting: 2000, paid: 0 },
  { key: 'gangus', bal: 2432, table: 0, added: 2000, waiting: 0, paid: 0, ask: new Date(Date.now() - 36e5).toISOString() },
  { key: 'scarpitti', bal: 1360, table: 640, added: 2000, waiting: 0, paid: 0 },
  { key: 'garrett', bal: 0, table: 0, added: 2000, waiting: 0, paid: 0 },
];
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const MOVES = [
  { id: 9, key: 'greg', kind: 'add', amt: 2000, at: ago(0), ok: false, by: 'greg' },
  { id: 8, key: 'scotty', kind: 'payout', amt: 2000, at: ago(1), ok: true, by: 'schilling' },
  { id: 7, key: 'schilling', kind: 'add', amt: 4000, at: ago(6), ok: true, by: 'schilling' },
  { id: 6, key: 'schilling', kind: 'add', amt: 2000, at: ago(8), ok: true, by: 'schilling' },
];
export function state(kind) {
  const st = state0(kind); st.bank = BANK; st.moves = kind === 'bank' ? MOVES : MOVES.filter((m) => m.key === ME); return st;
}
function state0(kind) {
  const now = new Date();
  const dl = new Date(now.getTime() + 21000).toISOString();
  const seats = SEATS.map(([key, seat, stack]) => ({ seat, key, stack, away: key === 'garrett', leaving: false }));
  const pl = (key, seat, bet, total, o = {}) => ({ seat, key, bet, total, folded: false, all_in: false, last: null, won: 0, cards: null, hand: null, ...o });
  let hand = {
    id: 7, n: 7, street: 'flop', button: 2, sb: 4, bb: 5, cur_bet: 60, min_raise: 40, to_act: 5, deadline: dl, result: null,
    board: ['Kh', '9d', '4c'], pot: 230,
    players: [
      pl('coyne', 0, 0, 20, { folded: true, last: 'fold' }),
      pl('greg', 1, 60, 80, { last: 'bet 60' }),
      pl('hayden', 2, 60, 80, { last: 'call 60' }),
      pl('scarpitti', 4, 0, 20, { folded: true, last: 'fold' }),
      pl('schilling', 5, 0, 20, { cards: ['Ks', 'Qs'], hand: 'Pair of kings' }),
      pl('gangus', 6, 0, 10, { folded: true, last: 'fold' }),
      pl('scotty', 9, 0, 0, { }),
    ],
  };
  hand.players = hand.players.filter((p) => p.key !== 'scotty');
  // ?demo=full: all ten seats taken, most of them in the hand with a bet up
  if (kind === 'full') {
    seats.push({ seat: 3, key: 'anthony', stack: 1875, away: false, leaving: false }, { seat: 7, key: 'graham', stack: 2340, away: false, leaving: false });
    hand.players = [pl('coyne', 0, 60, 80, { last: 'call 60' }), pl('greg', 1, 60, 80, { last: 'bet 60' }), pl('hayden', 2, 60, 80, { last: 'call 60' }), pl('anthony', 3, 180, 200, { last: 'raise to 180' }),
      pl('scarpitti', 4, 0, 20, { folded: true, last: 'fold' }), pl('schilling', 5, 60, 80, { cards: ['Ks', 'Qs'], hand: 'Pair of kings', last: 'call 60' }), pl('gangus', 6, 180, 200, { last: 'call 180' }),
      pl('graham', 7, 0, 20, { folded: true, last: 'fold' }), pl('garrett', 8, 180, 200, { all_in: true, last: 'all in' }), pl('scotty', 9, 180, 200, { last: 'call 180' })];
    seats.find((s) => s.key === 'garrett').away = false; hand.pot = 1160; hand.cur_bet = 180; hand.board = ['Kh', '9d', '4c', '2s'];
  }
  if (kind === 'done') {
    hand = { ...hand, street: 'done', to_act: null, deadline: new Date(now.getTime() + 5000).toISOString(), board: ['Kh', '9d', '4c', 'Qd', '2s'],
      result: { pot: 640, showdown: true, winners: [{ seat: 5, key: 'schilling', amt: 640, hand: 'Two pair, kings and queens' }] },
      players: hand.players.map((p) => p.key === 'greg' ? { ...p, bet: 0, total: 310, last: 'call 230', cards: ['Ad', 'Kd'], hand: 'Pair of kings' }
        : p.key === 'hayden' ? { ...p, bet: 0, total: 80, folded: true, last: 'fold' }
        : p.key === 'schilling' ? { ...p, bet: 0, total: 310, last: 'raise to 230', won: 640, hand: 'Two pair, kings and queens' } : { ...p, bet: 0 }) };
    seats.find((s) => s.key === 'schilling').stack = 1260;
  }
  if (kind === 'done4') {   // a four-way showdown, to see the result box full
    hand = { ...hand, street: 'done', to_act: null, deadline: new Date(now.getTime() + 5000).toISOString(), board: ['Kh', '9d', '4c', 'Qd', '2s'],
      result: { pot: 1240, showdown: true, winners: [{ seat: 5, key: 'schilling', amt: 1240, hand: 'Two pair, kings and queens' }] },
      players: hand.players.map((p) => p.key === 'greg' ? { ...p, bet: 0, total: 310, last: 'call 230', cards: ['Ad', 'Kd'], hand: 'Pair of kings' }
        : p.key === 'hayden' ? { ...p, bet: 0, total: 310, last: 'call 230', cards: ['7c', '6c'], hand: 'King high' }
        : p.key === 'coyne' ? { ...p, bet: 0, total: 310, folded: false, last: 'call 230', cards: ['9h', '8c'], hand: 'Pair of 9s' }
        : p.key === 'schilling' ? { ...p, bet: 0, total: 310, last: 'raise to 230', won: 1240, hand: 'Two pair, kings and queens' } : { ...p, bet: 0 }) };
  }
  const night = new Date(now.getTime() - 8 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const money = MONEY.map(([key, i, o]) => ({ key, night, in: i, out: o })).concat(MONEY.map(([key, i, o]) => ({ key, night: '2026-12-05', in: i, out: Math.max(0, i * 2 - o) })));
  if (kind === 'omaha' || kind === 'omahabet') {
    hand = { ...hand, game: 'omaha', players: hand.players.map((p) => p.key === 'schilling' ? { ...p, cards: ['Ks', 'Qs', 'Jh', 'Td'], hand: 'Straight, king high' } : p) };
    hand.board = ['Kh', '9d', '4c'];
    hand.players = hand.players.map((p) => p.key === 'schilling' ? { ...p, hand: 'Pair of kings' } : p);
    // ?demo=omahabet: nobody has folded and you've raised (the fullest the table gets)
    if (kind === 'omahabet') { hand.to_act = 1; hand.players = hand.players.map((p) => ({ ...p, folded: false, ...(p.key === 'schilling' ? { bet: 180, last: 'raise to 180' } : { bet: 60, last: 'call 60' }) })); }
    return { now: now.toISOString(), night, money, me: ME, table: { ...T, game: 'omaha' }, seats, hand, stats: STATS };
  }
  if (kind === 'draw') {
    hand = { ...hand, game: 'draw', street: 'draw', cur_bet: 0, board: [], players: hand.players.map((p) => ({ ...p, bet: 0,
      last: p.folded ? 'fold' : p.key === 'greg' ? 'drew 2' : p.key === 'hayden' ? 'stands pat' : null,
      ...(p.key === 'schilling' ? { cards: ['Ks', 'Kd', '7c', '4h', '2s'], hand: 'Pair of kings' } : {}) })) };
    return { now: now.toISOString(), night, money, me: ME, table: { ...T, game: 'draw' }, seats, hand, stats: STATS };
  }
  // ?demo=setup: an empty table (the set-up card); ?demo=wait: sitting alone, waiting for one more (?demo=invite: + the invite sheet that pops after set-up). Both with a next game set.
  if (kind === 'setup' || kind === 'wait' || kind === 'invite') {
    const nx = new Date(now); nx.setDate(nx.getDate() + ((4 - nx.getDay() + 7) % 7 || 7)); nx.setHours(20, 30, 0, 0);
    const tb = { ...T, game: 'holdem', felt: 'green', back: 'flag', next_at: nx.toISOString() };
    const st = kind !== 'setup' ? [{ seat: 5, key: 'schilling', stack: 2000, away: false, leaving: false }] : [];
    return { now: now.toISOString(), night, money, me: ME, table: tb, seats: st, hand: null, stats: STATS };
  }
  // ?demo=mybet: you've bet and wait; ?demo=folded: you're out, your cards stay faded
  if (kind === 'mybet' || kind === 'folded') hand = { ...hand, to_act: 1, players: hand.players.map((p) => p.key !== 'schilling' ? p : kind === 'folded'
    ? { ...p, folded: true, last: 'fold' } : { ...p, bet: 180, total: 200, last: 'raise to 180', hand: 'Two pair, kings and queens' }) };
  if (kind === 'watch') return { now: now.toISOString(), night, money, me: null, table: T, seats: seats.filter((s) => s.key !== 'schilling'), hand: { ...hand, to_act: 1, players: hand.players.filter((p) => p.key !== 'schilling').map((p) => ({ ...p, cards: null, hand: null })) }, stats: STATS };
  return { now: now.toISOString(), night, money, me: ME, table: T, seats, hand, stats: STATS, raise: kind === 'raise' };
}
const MONEY = [
  ['coyne', 2000, 1460], ['greg', 4000, 820], ['hayden', 2000, 4700], ['scarpitti', 2000, 640], ['schilling', 2000, 930 + 2300],
  ['gangus', 2000, 1105], ['garrett', 2000, 0], ['scotty', 2000, 6045],
];
const STATS = [
  { key: 'hayden', hands: 212, won: 41, net: 3420, best: 2210 },
  { key: 'schilling', hands: 198, won: 37, net: 1180, best: 1640 },
  { key: 'coyne', hands: 187, won: 30, net: 460, best: 980 },
  { key: 'greg', hands: 160, won: 24, net: -380, best: 1210 },
  { key: 'scarpitti', hands: 201, won: 29, net: -1290, best: 870 },
  { key: 'gangus', hands: 143, won: 18, net: -2100, best: 760 },
];
