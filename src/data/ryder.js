// The Ryder Cup (owner, Dec 2026): Draft Weekend's yard games, Team USA vs Team Europe, a scorecard per year.
// The scorecards themselves (teams, captains, events, results) live in Supabase (migration 070, ryder_years) and are
// changed on the page by the scorekeepers. This file is only the fallbacks and words.
//
// Event types: golf = match play, hole by hole (USA / halved / EUR each hole; "2 & 1", "1 up", all square = half a point)
//              race = first to N points (Lawn Die 11, Corn Hole 21), the score kept with + / -
//              win  = just who won (Bucket Ball)
// Every match is worth 1 point (a halved one 1/2 each). First past half the points takes the cup.

export const RYDER = {
  on: true,
  teams: {
    usa: { key: 'usa', name: 'Team USA', short: 'USA', color: '#ed402e' },
    eur: { key: 'eur', name: 'Team Europe', short: 'EUR', color: '#0c9bd7' },
  },
  // people who played but aren't league members (fill-ins): name + face (a 440-data path, optional)
  guests: {
    jeremy: { name: 'Jeremy', face: 'ryder-cup/guests/jeremy.svg' },
  },
  types: [
    { key: 'golf', name: 'Match play (holes)' },
    { key: 'race', name: 'First to a score' },
    { key: 'win', name: 'Winner only' },
  ],
  // How to play, by game name (the scorekeepers can rewrite these per year in Teams & games).
  rules: {
    'Bucket Golf': [
      "2-player teams. Each hole is played like traditional golf, with every hole a par 3. Hitting any part of the bucket completes the hole; hitting only the flag stick doesn't count. A ball that ends up inside the bucket takes one stroke off the team's score for that hole.",
      'Alternate Shot: teammates take turns hitting until the bucket is hit. Lower score wins the hole; most holes wins the match.',
      "Best Ball: both players play their own ball the whole hole and the team takes its lower score. Lower score wins the hole; most holes wins the match.",
      'Singles: one on one, same scoring.',
    ].join('\n\n'),
    'Lawn Die': [
      '2 vs 2, play to 11. Teammates stand on the same side, one team throwing and the other defending. Each turn is two throws, underhand and upward from behind the front of the board. The defending team may catch the die with one hand.',
      "Every scoring throw earns a sendback: throw again until you miss the board or the die is caught. If the team throwing first reaches 11, the other team gets a rebuttal turn. Tied at 11 or more = overtime; whoever's ahead after an overtime round wins.",
    ].join('\n\n'),
    'Corn Hole': [
      '2 vs 2, play to 21. A coin flip decides who throws first. Players take turns throwing four bags each: on the board = 1 point, through the hole = 3. Cancellation scoring: only the difference between the two teams counts each round.',
      'The team that scored last round throws first; if nobody scored, first throw stays put. A round is always finished before anyone wins. First to 21 or more after a full round wins, no rebuttal or overtime.',
    ].join('\n\n'),
    'Bucket Ball': [
      "2 vs 2, beer pong rules. For first possession one player from each team shoots eye to eye; the first make gets the opening turn. Each player shoots once a turn; if both teammates make theirs, the balls come back. One re-rack per team per game.",
      'When the last cup goes, the other team gets a redemption turn. To skip redemption and win, the last cup must be made twice. A successful redemption goes to overtime: a 3-cup rack each, normal rules, until someone wins.',
    ].join('\n\n'),
  },
  // a new year starts from the year before (teams, captains, events); this is only for a first-ever year
  template: [
    { id: 'bg1', game: 'Bucket Golf', format: 'Two Man Best Ball', type: 'golf', size: 2, n: 2, holes: 9 },
    { id: 'bg2', game: 'Bucket Golf', format: 'Two Man Alternate Shot', type: 'golf', size: 2, n: 2, holes: 9 },
    { id: 'ld', game: 'Lawn Die', format: 'Two vs Two', type: 'race', size: 2, n: 3, to: 11 },
    { id: 'bb', game: 'Bucket Ball', format: 'Two vs Two', type: 'win', size: 2, n: 3 },
    { id: 'ch', game: 'Corn Hole', format: 'Two vs Two', type: 'race', size: 2, n: 3, to: 21 },
    { id: 'bgs', game: 'Bucket Golf', format: 'Singles Match Play', type: 'golf', size: 1, n: 5, holes: 9 },
  ],
};
