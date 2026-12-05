// Champions page data, worked out at build time from the league history
// (440-data docs/history/seasons.json + matchups.json, synced into src/data/live/).
//
//   champion / 2nd / 3rd  final_rank 1 / 2 / 3
//   In-Season             best regular-season record (ties = half a win), then points
//   Points                most regular-season points
//   All-Play              most regular-season all-play wins (every team's score vs
//                         every other team's that week); ties broken by record,
//                         then the head-to-head games, then points
//
// Only finished seasons count, so the season being played shows up once it's over.
import seasons from '../data/live/seasons.json';
import matchups from '../data/live/matchups.json';
import { FULL_NAMES } from '../data/members.js';

const finished = seasons.seasons.filter((s) => s.finished).sort((a, b) => b.season - a.season);
const games = matchups.games;

const pct = (t) => t.wins + t.ties / 2;

function allPlay(s) {
  const reg = games.filter((g) => g.season === s.season && g.type === 'regular');
  const weeks = {};
  for (const g of reg) for (const side of [g.a, g.b]) (weeks[g.week] ||= []).push(side);
  const ap = {};
  for (const list of Object.values(weeks)) {
    for (const me of list) {
      const r = (ap[me.manager] ||= { w: 0, l: 0, t: 0 });
      for (const o of list) {
        if (o === me) continue;
        if (me.points > o.points) r.w++; else if (me.points < o.points) r.l++; else r.t++;
      }
    }
  }
  // head-to-head wins between two managers this regular season
  const h2h = (a, b) => reg.filter((g) => g.winner_manager === a && [g.a.manager, g.b.manager].includes(b)).length;
  return { ap, h2h };
}

function best(list, ...keys) {
  return [...list].sort((x, y) => {
    for (const k of keys) { const d = k(y) - k(x); if (d) return d; }
    return 0;
  })[0];
}

export function fullName(key) {
  const n = FULL_NAMES[key];
  if (!n) return { first: '', last: String(key).toUpperCase() };
  const i = n.indexOf(' ');
  return { first: n.slice(0, i).toUpperCase(), last: n.slice(i + 1).toUpperCase() };
}

// one row per finished season, newest first
export const ROWS = finished.map((s) => {
  const T = s.teams;
  const byRank = (r) => T.find((t) => t.final_rank === r)?.manager ?? '';
  const inSeason = best(T, pct, (t) => t.points_for);
  const points = best(T, (t) => t.points_for);
  const { ap, h2h } = allPlay(s);
  const apWins = (t) => (ap[t.manager]?.w ?? 0) + (ap[t.manager]?.t ?? 0) / 2;
  const top = Math.max(...T.map(apWins));
  const tied = T.filter((t) => apWins(t) === top);
  const allPlayTop = tied.length === 1 ? tied[0]
    : best(tied, pct, (t) => tied.reduce((n, o) => n + (o === t ? 0 : h2h(t.manager, o.manager)), 0), (t) => t.points_for);
  const rec = (t) => `${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}`;
  const apRec = (t) => { const r = ap[t.manager] || { w: 0, l: 0, t: 0 }; return `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`; };
  return {
    year: s.season,
    first: byRank(1), second: byRank(2), third: byRank(3),
    inSeason: inSeason.manager, inSeasonNote: rec(inSeason),
    points: points.manager, pointsNote: points.points_for.toFixed(2),
    allPlay: allPlayTop.manager, allPlayNote: apRec(allPlayTop),
  };
});

// the latest champion, for the hero card
export const HERO = (() => {
  const s = finished[0];
  if (!s) return null;
  const t = s.teams.find((x) => x.final_rank === 1);
  const weeks = s.regular_weeks || (t.wins + t.losses + t.ties);
  return {
    year: s.season, key: t.manager, team: t.team_name,
    record: `${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}`,
    avg: (t.points_for / weeks).toFixed(1),
    ...fullName(t.manager),
  };
})();

// each finished season's title game -> its box score file in 440-data docs/boxscores/
export const TITLE_GAMES = finished.map((s) => {
  const champ = s.teams.find((t) => t.final_rank === 1)?.manager;
  const g = games.find((x) => x.season === s.season && x.week === s.end_week && x.type !== 'regular' && [x.a.manager, x.b.manager].includes(champ));
  if (!g) return null;
  const id = (k) => k.team_key.split('.t.').pop();
  return { year: s.season, id: `${s.season}-${g.week}-${id(g.a)}-${id(g.b)}`, winner: champ };
}).filter(Boolean);
