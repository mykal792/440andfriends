// The cards that made a hand (owner, Dec 2026: light up the cards that won in the result box).
// bestFive picks the best five the game allows; madeCards keeps only the ones that make the hand
// (the pairs / trips / quads; all five for a straight, flush, full house; the top card for high card).
import { score } from './poker-practice.js';

const B = 15;
function combos(a, k, from = 0, pick = [], out = []) {
  if (pick.length === k) { out.push(pick.slice()); return out; }
  for (let i = from; i <= a.length - (k - pick.length); i++) { pick.push(a[i]); combos(a, k, i + 1, pick, out); pick.pop(); }
  return out;
}
export function bestFive(game, hole = [], board = []) {
  const bd = board.slice(0, 5);
  let sets;
  if (game === 'draw') sets = hole.length >= 5 ? combos(hole, 5) : [];
  else if (game === 'omaha') { sets = []; if (bd.length >= 3) for (const h of combos(hole, 2)) for (const b of combos(bd, 3)) sets.push(h.concat(b)); }
  else { const all = hole.concat(bd); sets = all.length >= 5 ? combos(all, 5) : []; }
  let top = null, ts = -1;
  for (const s of sets) { const v = score(s); if (v > ts) { ts = v; top = s; } }
  return top ? { cards: top, cat: Math.floor(ts / B ** 5) } : null;
}
export function madeCards(game, hole, board) {
  const b = bestFive(game, hole, board); if (!b) return [];
  if (b.cat === 0) { const r = '23456789TJQKA'; return [b.cards.slice().sort((x, y) => r.indexOf(y[0]) - r.indexOf(x[0]))[0]]; }
  if ([1, 2, 3, 7].includes(b.cat)) { const n = {}; b.cards.forEach((c) => { n[c[0]] = (n[c[0]] || 0) + 1; }); return b.cards.filter((c) => n[c[0]] >= 2); }
  return b.cards;
}
