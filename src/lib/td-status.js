import { TD } from '../data/league.js';
// Where a Touchdown Syndicate pick stands. ONE rule for the page's Live tab (td.js) and the home tracker (td-home.js).
//   s = his rushing + receiving TDs so far, g = his game ({ state: pre | in | post }), out = he didn't play (the pick never went in)
//   hit scored | miss his game is over, no touchdown | live playing now | up still to kick off | out
export const pickStatus = ({ s, g, out }) => (out && !(s > 0) ? 'out' : s > 0 ? 'hit' : g?.state === 'post' ? 'miss' : g?.state === 'in' ? 'live' : 'up');

// 440-data only knows a game's state when ESPN answers (it has been refusing that request), so without one the kickoff time decides:
// playing from kickoff, over GAME_H hours later (the same cutoff pull_td.py uses to say who didn't play). A touchdown shows either way.
const GAME_H = 4.5;
export const clockGames = (board) => {
  (board?.games || []).forEach((g) => {
    if (g.state && !g.byClock) return;
    const since = (Date.now() - Date.parse(g.kick)) / 36e5;
    g.byClock = true; g.state = since < 0 ? 'pre' : since < GAME_H ? 'in' : 'post';
  });
  return board;
};

// The parlay: d = its decimal odds, pay = what it pays if every leg hits. The real slip (TD.bets) when there is one and it still
// fits the picks (a voided pick changes the price), else worked out from each pick's odds. odds: one per pick that counts, null = none posted.
export const dec = (a) => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
export function parlayOf(season, week, odds) {
  const stake = odds.length * TD.stake, slip = TD.bets?.[season]?.[week];
  if (slip && slip.bet === stake) return { stake, d: slip.pays / slip.bet, pay: slip.pays, real: true };
  const d = odds.reduce((x, o) => x * (o ? dec(o) : 1), 1);
  return { stake, d, pay: stake * d, real: false };
}
