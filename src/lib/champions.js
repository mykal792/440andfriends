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

// the big name is always his league display name (the key, like everywhere else on the site; owner: Greg is GREG,
// not CAMERON); his real first name goes above it only when the display name isn't his first name (MIKE / SCHILLING)
export function fullName(key) {
  const last = String(key).toUpperCase(), n = FULL_NAMES[key];
  const first = n ? n.split(' ')[0].toUpperCase() : '';
  return { first: first && !last.startsWith(first) ? first : '', last };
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

// ---- each champion's season, for the season card (tap a banner or a champion) ----
// Everything from the league history: the regular season week by week, where he ranked
// in the league, the playoff run, his draft (drafts.json) and what he was paid (past-bank.json).
import drafts from '../data/live/drafts.json';
import pastBank from '../data/live/past-bank.json';
import { seasonGrades, posRanks, gradeTone } from './draft-value.js';

const FIN = new Set(finished.map((s) => s.season));
const GRADES = seasonGrades(drafts, (y) => FIN.has(y));

const r2 = (n) => Math.round(n * 100) / 100;
const recOf = (w, l, t) => `${w}-${l}${t ? '-' + t : ''}`;
const place = (list, val, desc = true) => 1 + list.filter((v) => (desc ? v > val : v < val)).length;

// every finished season's title game, for the "biggest ever" comparisons in the story
const finals = finished.map((s) => {
  const champ = s.teams.find((t) => t.final_rank === 1)?.manager;
  const g = games.find((x) => x.season === s.season && x.week === s.end_week && x.type === 'playoff' && [x.a.manager, x.b.manager].includes(champ));
  if (!g) return null;
  const me = g.a.manager === champ ? g.a : g.b, op = g.a.manager === champ ? g.b : g.a;
  return { year: s.season, pts: me.points, margin: r2(me.points - op.points) };
}).filter(Boolean);

function seasonOf(s) {
  const T = s.teams;
  const t = T.find((x) => x.final_rank === 1);
  const key = t.manager;
  const reg = games.filter((g) => g.season === s.season && g.type === 'regular');
  const weeksN = s.regular_weeks || (t.wins + t.losses + t.ties);
  const pf = T.map((x) => x.points_for), pa = T.map((x) => x.points_against);
  const regRank = [...T].sort((a, b) => pct(b) - pct(a) || b.points_for - a.points_for).findIndex((x) => x === t) + 1;
  const { ap } = allPlay(s);
  const apW = (k) => (ap[k]?.w ?? 0) + (ap[k]?.t ?? 0) / 2;
  const apMe = ap[key] || { w: 0, l: 0, t: 0 };

  // week by week
  const byWeek = {};
  for (const g of reg) (byWeek[g.week] ||= []).push(g);
  const weeks = Object.keys(byWeek).map(Number).sort((a, b) => a - b).map((w) => {
    const list = byWeek[w];
    const scores = list.flatMap((g) => [g.a.points, g.b.points]);
    const g = list.find((x) => x.a.manager === key || x.b.manager === key);
    if (!g) return null;
    const me = g.a.manager === key ? g.a : g.b, op = g.a.manager === key ? g.b : g.a;
    return {
      w, pts: me.points, opp: op.manager, oppPts: op.points,
      res: me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T',
      rank: place(scores, me.points), avg: r2(scores.reduce((a, b) => a + b, 0) / scores.length),
    };
  }).filter(Boolean);

  // the playoff run, last game = the final
  const po = games.filter((g) => g.season === s.season && g.type === 'playoff' && [g.a.manager, g.b.manager].includes(key)).sort((a, b) => a.week - b.week);
  const ROUND = ['Championship', 'Semifinal', 'Quarterfinal'];
  const run = po.map((g, i) => {
    const me = g.a.manager === key ? g.a : g.b, op = g.a.manager === key ? g.b : g.a;
    const id = (x) => x.team_key.split('.t.').pop();
    return {
      w: g.week, round: ROUND[po.length - 1 - i] || 'Playoffs', opp: op.manager,
      oppSeed: T.find((x) => x.manager === op.manager)?.playoff_seed ?? null,
      pts: me.points, oppPts: op.points, margin: r2(me.points - op.points),
      box: `${s.season}-${g.week}-${id(g.a)}-${id(g.b)}`,
    };
  });

  // streaks + starts
  let best = 0, cur = 0, bestEnd = 0;
  const seq = [...weeks.map((x) => x.res), ...run.map(() => 'W')];
  seq.forEach((r, i) => { cur = r === 'W' ? cur + 1 : 0; if (cur > best) { best = cur; bestEnd = i; } });
  const finishStreak = cur;   // wins in a row to end the season (he won the title, so at least the playoff games)
  const start = weeks.slice(0, 4);
  const startW = start.filter((x) => x.res === 'W').length;
  const rest = weeks.slice(4);
  const restW = rest.filter((x) => x.res === 'W').length;
  const highs = weeks.filter((x) => x.rank === 1);
  const top = [...weeks].sort((a, b) => b.pts - a.pts)[0];
  const low = [...weeks].sort((a, b) => a.pts - b.pts)[0];
  const lgAvg = r2(pf.reduce((a, b) => a + b, 0) / (T.length * weeksN));
  const avg = r2(t.points_for / weeksN);

  // titles so far (this one counted)
  const titles = seasons.seasons.filter((x) => x.finished && x.season <= s.season && x.teams.some((y) => y.manager === key && y.final_rank === 1)).map((x) => x.season);
  const prevChamp = seasons.seasons.find((x) => x.season === s.season - 1)?.teams.find((y) => y.final_rank === 1)?.manager;

  // draft: his first pick, his best pick by Draft Value Score, medalists he drafted
  const dSeason = drafts.seasons.find((x) => x.season === s.season);
  const ranks = dSeason ? posRanks(dSeason) : new Map();
  const picks = (dSeason?.picks || []).filter((p) => p.manager === key);
  const yearTotals = GRADES.totals.filter((x) => x.year === s.season);
  const myTotal = yearTotals.find((x) => x.who === key);
  const score = GRADES.grade(s.season, key);
  const first = [...picks].sort((a, b) => a.pick - b.pick)[0] || null;
  const bestPick = picks.filter((p) => p.adj != null).sort((a, b) => b.adj - a.adj)[0] || null;
  const topPts = picks.filter((p) => p.pts != null).sort((a, b) => b.pts - a.pts).slice(0, 3);
  const pk = (p) => p && { player: p.player, pos: p.pos, nfl: p.nfl, pick: p.pick, round: p.round, pts: p.pts, dr: ranks.get(p)?.dr, fr: ranks.get(p)?.fr };

  // money that season (from the member's profile; none for the early years without a profile)
  const bank = pastBank[key]?.[String(s.season)] || null;

  // the story: the few facts that make this title stand out, best first
  const story = [];
  const fin = run[run.length - 1];
  const name = (k) => String(k).toUpperCase();
  const perfect = t.losses === 0 && t.ties === 0;
  const num = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (perfect) story.push(`A perfect season: ${recOf(t.wins, 0, 0)}, then both playoff games. ${seq.length} wins, no losses.`);
  if (t.playoff_seed >= 3) story.push(`Won it all from the No. ${t.playoff_seed} seed.`);
  if (prevChamp === key) story.push(titles.length > 1 && titles.slice(-3).join() === [s.season - 2, s.season - 1, s.season].join() ? 'Three titles in a row.' : 'Back-to-back champion.');
  if (fin && finals.length > 1) {
    const big = place(finals.map((f) => f.margin), fin.margin);
    const hi = place(finals.map((f) => f.pts), fin.pts);
    if (big === 1) story.push(`Won the final by ${fin.margin.toFixed(2)}, the biggest title-game win in league history.`);
    else if (hi === 1) story.push(`${fin.pts.toFixed(2)} in the final, the most points ever scored in a title game.`);
    else if (fin.margin < 5) story.push(`Took the final by just ${fin.margin.toFixed(2)} over ${name(fin.opp)}.`);
  }
  const close = run.slice(0, -1).find((g) => g.margin < 3);
  if (close) story.push(`Survived the ${close.round.toLowerCase()} by ${close.margin.toFixed(2)} against ${name(close.opp)}.`);
  if (startW <= 1 && rest.length && restW / rest.length >= 0.6) story.push(`Started ${recOf(startW, start.length - startW, 0)}, then went ${recOf(restW, rest.length - restW, 0)} the rest of the way.`);
  if (best >= 5 && !perfect) story.push(`Won ${best} straight${bestEnd === seq.length - 1 ? ' to finish the year' : ''}.`);
  if (place(pf, t.points_for) === 1) story.push(`Led the league in points with ${num(t.points_for)}.`);
  else if (place(pf, t.points_for) >= 5) story.push(`Only ${ordinal(place(pf, t.points_for))} in points. Won it anyway.`);
  if (highs.length >= 3) story.push(`Had the week's top score ${highs.length} times.`);
  if (place(pa, t.points_against) === 1) story.push(`Faced the most points in the league (${num(t.points_against)}).`);
  if (regRank === 1 && !perfect) story.push(`Best regular-season record in the league.`);
  if (avg - lgAvg >= 10) story.push(`Scored ${avg.toFixed(1)} a game, ${(avg - lgAvg).toFixed(1)} over the league average.`);
  if (titles.length > 1) story.push(`Title No. ${titles.length} (${titles.join(', ')}).`);

  return {
    year: s.season, key, team: t.team_name, seed: t.playoff_seed, teams: T.length,
    ...fullName(key),
    record: recOf(t.wins, t.losses, t.ties), regRank,
    pf: t.points_for, pfRank: place(pf, t.points_for), pa: t.points_against, paRank: place(pa, t.points_against),
    avg, lgAvg,
    allPlay: recOf(apMe.w, apMe.l, apMe.t), apRank: place(T.map((x) => apW(x.manager)), apW(key)),
    highs: highs.length, top, low, streak: best, finishStreak,
    weeks, run, titles,
    draft: { score, tone: score == null ? '' : gradeTone(score), rank: myTotal ? place(yearTotals.map((x) => x.v), myTotal.v) : null, of: yearTotals.length, first: pk(first), best: pk(bestPick), top: topPts.map((p) => ({ ...pk(p), star: !!p.star })), medalists: picks.filter((p) => p.star).map(pk) },
    bank: bank && { total: bank.bank, playoff: bank.playoff, category: bank.category, high: bank.high, dot: bank.dot, squid: bank.squid, dk: bank.dk, list: bank.list },
    story: (story.length < 3 && fin ? [...story, `Beat ${name(fin.opp)} by ${fin.margin.toFixed(2)} in the final.`] : story).slice(0, 5),
  };
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// newest first, like ROWS
export const SEASONS = finished.map(seasonOf);
