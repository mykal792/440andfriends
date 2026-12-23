// Past champions of the side games, worked out at build time in ONE place (the Squid Game page, the Bonus page, and
// whatever shows them next). Each list is newest first.
//   squidChamps()        -> [{ year, key }]
//   dkChamps()           -> [{ year, key, amount, score }]        the Week 18 DraftKings Challenge
//   thanksgivingChamps() -> [{ year, places: [{ place, key, amount }] }]
// Finished seasons: past-bank.json (from the profiles). The season going on: the awards in bank-ledger.json, and for
// Squid Game the engine's champion if the award isn't in the ledger yet.
import pastBank from '../data/live/past-bank.json';
import ledger from '../data/live/bank-ledger.json';
import { SQUID } from '../data/league.js';
import { DK_SCORES } from '../data/game-history.js';
import { squidNow } from './shelf-awards.js';

const wins = [];   // { year, key, kind, label, amount }
for (const [key, years] of Object.entries(pastBank)) for (const [y, s] of Object.entries(years)) for (const b of s.list || []) {
  if (b.t === 'squid' || b.t === 'dk') wins.push({ year: +y, key, kind: b.t, label: b.l || '', amount: b.a });
}
for (const [y, l] of Object.entries(ledger)) for (const a of l?.awards || []) {
  const w = { year: +y, key: String(a.manager).toLowerCase(), kind: a.kind, label: a.label || '', amount: a.amount };
  // a finished season can be in both places: the profiles' row stays
  if ((w.kind === 'squid' || w.kind === 'dk') && !wins.some((x) => x.year === w.year && x.kind === w.kind && x.key === w.key && isTg(x) === isTg(w))) wins.push(w);
}
function isTg(w) { return /turkey|thanksgiving/i.test(w.label); }
const newest = (a, b) => b.year - a.year;

export async function squidChamps() {
  const list = wins.filter((w) => w.kind === 'squid').map(({ year, key }) => ({ year, key })).sort(newest);
  const now = SQUID?.on === false ? null : await squidNow(list[0]?.year);
  return now ? [now, ...list] : list;
}

export const dkChamps = () => wins.filter((w) => w.kind === 'dk' && !isTg(w))
  .map(({ year, key, amount }) => ({ year, key, amount, score: DK_SCORES[year] ?? null })).sort(newest);

export function thanksgivingChamps() {
  const by = {};
  for (const w of wins) if (w.kind === 'dk' && isTg(w)) (by[w.year] ??= []).push({ place: +(w.label.match(/(\d)(?:st|nd|rd|th)/)?.[1] || 1), key: w.key, amount: w.amount });
  return Object.entries(by).map(([y, places]) => ({ year: +y, places: places.sort((a, b) => a.place - b.place) })).sort(newest);
}
