// This season's Big Dots race (build time): the top-scoring drafted QB / RB / WR / TE so far, for BigDotsRace.astro
// (the Dot Pot page's Live tab + the home page in the playoffs). Season points from 440-data history/drafts.json.
import { META, POS } from './dot-pot.js';
import { MEDALS } from '../data/league.js';
import drafts from '../data/live/drafts.json';
import medals from '../data/live/medals.json';
import seasons from '../data/live/seasons.json';
import scoreboard from '../data/live/scoreboard.json';
const BD_ON = MEDALS.on && Object.keys(medals.seasons || {}).length > 0;
const rs = (drafts.seasons || []).find((x) => +x.season === +META.year);
// race.json (440-data pull_race_stats.py): each position's top drafted players with their season stats + drawing.
// The order and points come from drafts.json (fresher, every 30 min); the stats are matched by name.
export const RJ = Object.values(import.meta.glob('../data/live/race.json', { import: 'default', eager: true }))[0] || {};
const RSTAT = Object.fromEntries(Object.values((+RJ.season === +META.year && RJ.pos) || {}).flat().map((x) => [x.player, x]));
export const RACE_N = 5;   // the leader + the next 4 (owner: top 5 is plenty for a season race)
export const RACE = !BD_ON || !rs ? [] : POS.map((p) => {
  const t = rs.picks.filter((x) => x.pos === p && x.pts != null).sort((a, b) => b.pts - a.pts).slice(0, RACE_N)
    .map((x) => ({ ...(RSTAT[x.player] || {}), ...x }));
  return t[0] ? { pos: p, lead: t[0], next: t[1], list: t } : null;
}).filter(Boolean);
export const RACE_AS = drafts.updated ? new Date(drafts.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }) : '';
// The Dot Pot ends with the regular season (META.weeks); the Big Dots race runs on through the last fantasy week
const SEAS = (Array.isArray(seasons) ? seasons : seasons.seasons || []).find((s) => +s.season === +META.year) || {};
export const BD_END = +SEAS.end_week || 0;
export const BD_DONE = !!SEAS.finished || (BD_END > 0 && (+scoreboard.week > BD_END || (+scoreboard.week === BD_END && scoreboard.status === 'final')));
