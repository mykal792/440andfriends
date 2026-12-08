// The Draft page (/draft/ and /draft/<year>/), worked out at build time from 440-data
// history/drafts.json (every pick of every season, with its Draft Value Score) and
// history/seasons.json (which seasons are finished). Both are cached in src/data/live.
//
//   draftHome()   Draft Home: top 5 overall drafts, best/worst picks per position, and who has
//                 the most top-5 / bottom-5 picks (counted over the six position lists)
//   draftYear(y)  one year's board: every round, pick by pick
//
// Grades are the profile DRAFT drawer's 0-100 grade (src/lib/draft-value.js), so a pick shows the
// same number on both. A season counts once it is finished.
import drafts from '../data/live/drafts.json';
import seasonsJson from '../data/live/seasons.json';
import no1Stats from '../data/live/no1-stats.json';   // 440-data pull_no1_stats.py: each No. 1 pick's season, fantasy weeks only
import { posKey, pickGrade, scale, posRanks } from './draft-value.js';

export const POS_ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
export const POS_NAME = { ALL: 'All', QB: 'Quarterback', RB: 'Running Back', WR: 'Wide Receiver', TE: 'Tight End', K: 'Kicker', DEF: 'Defense' };
export const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
export const posLabel = (p) => (posKey(p) === 'DEF' ? 'DST' : posKey(p));

const FINISHED = new Set((seasonsJson.seasons || []).filter((s) => s.finished).map((s) => s.season));
const isFinished = (y) => FINISHED.has(y);
const SEASONS = (drafts.seasons || []).slice().sort((a, b) => b.season - a.season);

export const YEARS = SEASONS.map((s) => s.season);
const teamsIn = (s) => new Set(s.picks.filter((p) => p.round === 1).map((p) => p.manager)).size || 10;
// "10.9" = round 10, 9th pick of the round
const slot = (p, teams) => p.round + '.' + (((p.pick - 1) % teams) + 1);

export function draftHome(topN = 5) {
  const grade = pickGrade(drafts, isFinished);
  const done = SEASONS.filter((s) => isFinished(s.season));

  // best = highest DVS; worst = lowest injury-adjusted DVS, 4+ games (as on the profile)
  const all = [];
  for (const s of done) {
    const teams = teamsIn(s), rk = posRanks(s);
    for (const p of s.picks) {
      if (p.dvs == null || !p.manager) continue;
      all.push({ who: p.manager, player: p.player, pos: posKey(p.pos), nfl: p.nfl || '', year: s.season, slot: slot(p, teams), ...rk.get(p),
        best: p.dvs, worst: p.adj ?? p.dvs, ok: (p.g ?? 0) >= 4 });
    }
  }
  const lists = {};
  for (const pos of ['ALL', ...POS_ORDER]) {
    const mine = pos === 'ALL' ? all : all.filter((x) => x.pos === pos);
    lists[pos] = {
      best: mine.slice().sort((a, b) => b.best - a.best).slice(0, topN).map((x) => ({ ...x, grade: grade(x.best) })),
      worst: mine.filter((x) => x.ok).sort((a, b) => a.worst - b.worst).slice(0, topN).map((x) => ({ ...x, grade: grade(x.worst) })),
    };
  }

  // a season's draft = the sum of its picks' injury-adjusted DVS (the profile's Draft Rank)
  const totals = [];
  for (const s of done) {
    const t = {};
    for (const p of s.picks) { const v = p.adj ?? p.dvs; if (v != null && p.manager) t[p.manager] = (t[p.manager] || 0) + v; }
    for (const [who, v] of Object.entries(t)) totals.push({ who, year: s.season, v });
  }
  const g2 = scale(Math.max(1, ...totals.map((x) => x.v)), Math.min(-1, ...totals.map((x) => x.v)));
  const overall = {
    best: totals.slice().sort((a, b) => b.v - a.v).slice(0, topN).map((x) => ({ ...x, grade: g2(x.v) })),
    worst: totals.slice().sort((a, b) => a.v - b.v).slice(0, topN).map((x) => ({ ...x, grade: g2(x.v) })),
  };

  // most appearances across the six position lists (not ALL, which would count twice)
  const tally = (side) => {
    const n = {};
    for (const pos of POS_ORDER) for (const x of lists[pos][side]) n[x.who] = (n[x.who] || 0) + 1;
    return Object.entries(n).map(([who, c]) => ({ who, n: c })).sort((a, b) => b.n - a.n || a.who.localeCompare(b.who)).slice(0, topN);
  };

  return { lists, overall, tally: { best: tally('best'), worst: tally('worst') }, seasons: done.length };
}

export function draftYear(year) {
  const s = SEASONS.find((x) => x.season === year);
  if (!s) return null;
  const teams = teamsIn(s);
  const rounds = [];
  for (const p of s.picks.slice().sort((a, b) => a.pick - b.pick)) {
    (rounds[p.round - 1] = rounds[p.round - 1] || []).push({ n: ((p.pick - 1) % teams) + 1, who: p.manager || '', player: p.player,
      pos: posKey(p.pos), nfl: p.nfl || '', star: !!p.star });
  }
  return { year, teams, finished: isFinished(year), rounds: rounds.filter(Boolean) };
}

// every year's 1st overall pick, newest first, with its grade once the season is finished
export function firstPicks() {
  const grade = pickGrade(drafts, isFinished);
  return SEASONS.map((s) => {
    const p = s.picks.find((x) => x.pick === 1);
    if (!p) return null;
    const done = isFinished(s.season) && p.dvs != null;
    const st = (no1Stats.seasons || {})[s.season] || null;
    // finish = his place at his position over the fantasy weeks (never week 18); no stats file yet = among that year's picks
    const fr = st?.finish ?? posRanks(s).get(p)?.fr;
    return { year: s.season, who: p.manager || '', player: p.player, pos: posKey(p.pos), nfl: p.nfl || '', star: !!p.star,
      grade: done ? grade(p.dvs) : null, done: isFinished(s.season), fr, st };
  }).filter(Boolean);
}
