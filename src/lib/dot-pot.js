// Dot Pot page data, shaped at build time from src/data/live/dots.json (440-data pull_dots.py,
// synced by scripts/sync-widgets.mjs). A dot = $dotValue to whoever started the week's top scorer
// at a position. Only weeks the commish has settled in the ledger are in dots.json.
import dots from '../data/live/dots.json';
import season from '../data/live/season.json';
import { allMembers } from '../data/members.js';
import { DOT_POT } from '../data/league.js';

export const POS = DOT_POT.positions;
const pot = dots.pot || {};
const dotValue = pot.dot_value ?? DOT_POT.dotValue;
const total = pot.total ?? dotValue * POS.length * DOT_POT.weeks;
const weeks = Math.round(total / (dotValue * POS.length)) || DOT_POT.weeks;

const members = allMembers(season);
export const NAMES = Object.fromEntries(members.map((m) => [m.key, m.name]));
export const PROFILE_KEYS = new Set(members.map((m) => m.key));

// the weeks, newest first; each position: { keys: [...], names, player, pts } or null
export const WEEKS = (dots.history || []).map((h) => ({
  week: h.week,
  cells: POS.map((p) => {
    const c = h.positions?.[p];
    if (!c) return { pos: p, keys: [] };
    const keys = (c.managers?.length ? c.managers : [c.manager]).map((n) => String(n).toLowerCase());
    return { pos: p, keys, player: c.detail || '', pts: c.value != null ? Number(c.value).toFixed(2) : '' };
  }),
})).sort((a, b) => b.week - a.week);

// every dot a member won (for his row's drop-down), oldest first
const wonBy = {};
for (const w of [...WEEKS].reverse()) for (const c of w.cells) for (const k of c.keys) (wonBy[k] ||= []).push({ week: w.week, pos: c.pos, player: c.player, pts: c.pts, tie: c.keys.length > 1 });

// the board: everyone in the totals (or this season's managers), most dots first; ties share a place
const totals = dots.totals || {};
const keys = Object.keys(totals).length ? Object.keys(totals) : season.managers.map((m) => m.key);
export const ROWS = keys.map((k) => {
  const by = Object.fromEntries(POS.map((p) => [p, totals[k]?.[p] || 0]));
  const n = POS.reduce((a, p) => a + by[p], 0);
  return { key: k, name: NAMES[k] || k.toUpperCase(), by, n, won: n * dotValue, list: wonBy[k] || [] };
}).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
ROWS.forEach((r, i) => { r.rank = i && r.n === ROWS[i - 1].n ? ROWS[i - 1].rank : i + 1; });

const settled = WEEKS.length ? Math.max(...WEEKS.map((w) => w.week)) : 0;
export const META = {
  year: dots.season || season.season || new Date().getFullYear(),
  dotValue, total, weeks, settled,
  // the pot runs `weeks` weeks (the regular season) and never into the playoffs: true once the last one is settled
  done: settled >= weeks,
  paid: pot.paid_out ?? 0,
  left: pot.remaining ?? total,
  // the most dots at each position (that column's leader gets the mint ring)
  best: Object.fromEntries(POS.map((p) => [p, Math.max(0, ...ROWS.map((r) => r.by[p]))])),
};
