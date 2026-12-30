// Washers, wins and losses (owner, Dec 2026). Worked out from what's saved: online matches (washer_matches, forfeits count) and games against the computer (washer_cpu),
// which never mix: 'all' / '1' / '2' = the guys, 'cpu' = the computer.
import { tally } from './washers-core.js';
const at = (g) => +new Date(g);
// his finished games, oldest first: { id, won, size, vs: [keys], mine: the points of his own tosses, level }
export function games(matches, cpu, k, kind) {
  if (kind === 'cpu') return cpu.filter((g) => g.member_key === k).map((g) => ({ id: g.id, won: g.won, size: g.size, level: g.level, vs: [], mine: [], at: at(g.done_at) })).sort((a, b) => a.at - b.at);
  return matches.filter((m) => m.winner && [m.a, m.a2, m.b, m.b2].includes(k) && (kind === 'all' || +kind === (m.a2 ? 2 : 1))).map((m) => {
    const side = k === m.a || k === m.a2 ? 'a' : 'b', man = k === m.a2 || k === m.b2 ? 1 : 0, p = m.tosses.map((x) => x[3]), t = tally(p, m.target);
    return { id: m.id, won: m.winner === side, size: m.a2 ? 2 : 1, vs: (side === 'a' ? [m.b, m.b2] : [m.a, m.a2]).filter(Boolean), at: at(m.ended_at ?? m.last_at),
      mine: p.filter((_, i) => t.sides[i] === side && (!m.a2 || t.rounds[i] % 2 === man)) };
  }).sort((a, b) => a.at - b.at);
}
// run = the streak he's on (minus = losses), best = his longest one of wins
export function sum(l) {
  let w = 0, run = 0, best = 0; for (const g of l) { if (g.won) { w++; run = run > 0 ? run + 1 : 1; best = Math.max(best, run); } else run = run < 0 ? run - 1 : -1; }
  return { n: l.length, w, l: l.length - w, run, best, pct: l.length ? Math.round((w / l.length) * 100) : 0 };
}
export const wl = (s) => `${s.w}-${s.l}`;
export const run = (n) => (Math.abs(n) === 1 ? `${n > 0 ? 'Won' : 'Lost'} the last one.` : `${n > 0 ? 'Won' : 'Lost'} ${Math.abs(n)} in a row.`);
