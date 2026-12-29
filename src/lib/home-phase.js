// The home page's phases (owner, Dec 2026): the landing page shows what matters right now, and it rolls on
// by itself every year from the live data (440-data scoreboard.json week + season.json league settings).
//   season    regular season: match-ups + bonus board + Dot Pot (the scoreboard + top-players widgets)
//   playoffs  playoff weeks before the last one: the bracket + consolation (src/components/Playoffs.astro)
//   final     the last playoff week: the championship, 3rd place, consolation
// Still to come (owner's plan): champion (an homage to the winner for about a month after the final),
// offseason / preseason (draft countdown, draft order set in March). Add them here so every part of the
// page asks one place.
//
// ?po=16 / ?po=17 / ?po=17f (final over) / ?po=off on the home page force a phase for testing
// (src/lib/playoffs.js makes up the scores).

export const playoffRounds = (teams) => Math.max(1, Math.ceil(Math.log2(Math.max(2, teams || 4))));

// week: the week the boards show (they flip to the new week Tuesday 6:30 AM ET, 440-data pull_live.py), so the
// playoffs start only once it is officially week regularWeeks + 1.
export function homePhase({ week, regularWeeks, endWeek, teams, on = true }) {
  const reg = Number(regularWeeks) || 0;
  if (!on || !reg || !(Number(week) > reg)) return 'season';
  const end = Number(endWeek) || reg + playoffRounds(teams);
  return Number(week) >= end ? 'final' : 'playoffs';
}

// a season.json week's regular-season records so far -> { key: { wl: '11-4', avg: '135.2' } } (the home page's champion card)
export const weekRecords = (w) => Object.fromEntries((w?.teams || []).map((t) => [t.key, { wl: `${t.wins}-${t.losses}${t.ties ? '-' + t.ties : ''}`, avg: Number(t.avg_per_week).toFixed(1) }]));
