// Standings page: everything worked out at build time from the league data (season.json for
// ranks, records and bonuses; matchups.json for every game's score). The deploy rebuilds every
// 30 minutes, so the page follows the season on its own.
import season from '../data/live/season.json';
import matchups from '../data/live/matchups.json';
import cats from '../data/live/bonus-categories.json';

const YEAR = season.league.season;
const PLAYOFF = season.league.playoff_teams || 4;
const last = season.weeks[season.weeks.length - 1];
const names = Object.fromEntries(season.managers.map((m) => [m.key, m.name]));
const catByWeek = Object.fromEntries((cats.categories || []).map((c) => [c.week, c]));

export const META = { year: YEAR, week: last.week, playoff: PLAYOFF, weeks: season.league.regular_weeks };

function results(key) {
  return matchups.games
    .filter((g) => g.season === YEAR && g.type === 'regular' && g.week <= last.week && (g.a.manager === key || g.b.manager === key))
    .sort((x, y) => x.week - y.week)
    .map((g) => {
      const me = g.a.manager === key ? g.a : g.b, op = me === g.a ? g.b : g.a;
      return { week: g.week, opp: op.manager, pf: me.points, pa: op.points, r: me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T' };
    });
}

function bank(key) {
  const list = (season.bonuses[key] || []);
  const sum = (f) => list.filter(f).reduce((a, b) => a + (b.amount || 0), 0);
  const dots = { QB: 0, RB: 0, WR: 0, TE: 0 };
  list.filter((b) => b.type === 'dot').forEach((b) => { dots[b.pos] = (dots[b.pos] || 0) + 1; });
  return {
    total: sum(() => true),
    parts: [
      { k: 'cat', label: 'Categories', amt: sum((b) => b.type === 'category') },
      { k: 'high', label: 'High score', amt: sum((b) => b.type === 'high') },
      { k: 'dots', label: 'Dot Pot', amt: sum((b) => b.type === 'dot') },
      { k: 'squid', label: 'Squid Game', amt: sum((b) => b.type === 'award' && /squid/i.test(b.label || '')) },
      { k: 'dk', label: 'DraftKings', amt: sum((b) => b.type === 'award' && /dk|draftkings/i.test(b.label || '')) },
      { k: 'award', label: 'Awards', amt: sum((b) => b.type === 'award' && !/squid|dk|draftkings/i.test(b.label || '')) },
    ],
    dots,
    highs: list.filter((b) => b.type === 'high').map((b) => b.week),
    badges: list.filter((b) => b.type === 'category').map((b) => ({ week: b.week, label: catByWeek[b.week]?.label || b.label, amount: b.amount })),
    awards: list.filter((b) => b.type === 'award').map((b) => ({ label: b.label, amount: b.amount })),
  };
}

// each manager's Yahoo team name this season (shown under the name, like the Archive)
const teamNames = Object.fromEntries((seasonsAll.seasons.find((x) => x.season === YEAR)?.teams || []).map((x) => [x.manager, x.team_name]));
export const ROWS = last.teams.map((t) => {
  const res = results(t.key);
  const pf = res.reduce((a, g) => a + g.pf, 0), pa = res.reduce((a, g) => a + g.pa, 0);
  let streak = '';
  if (res.length) { const r = res[res.length - 1].r; let n = 0; for (let i = res.length - 1; i >= 0 && res[i].r === r; i--) n++; streak = r + n; }
  const scores = res.map((g) => g.pf);
  return {
    key: t.key, name: names[t.key] || t.key.toUpperCase(), team: teamNames[t.key] || '', rank: t.rank, w: t.wins, l: t.losses, t: t.ties,
    pf, pa, diff: pf - pa, avg: res.length ? pf / res.length : 0, streak, res,
    hi: scores.length ? Math.max(...scores) : 0, lo: scores.length ? Math.min(...scores) : 0,
    last3: res.slice(-3).map((g) => g.r).join(''),
    bank: bank(t.key),
  };
}).sort((a, b) => a.rank - b.rank);

const lead = ROWS[0];
ROWS.forEach((r) => { r.gb = ((lead.w - r.w) + (r.l - lead.l)) / 2; });
export const NAMES = names;
// league ranks for the opened row's boxes (1 = most)
const rankBy = (f) => { const v = ROWS.map(f); return (x) => 1 + v.filter((y) => y > x).length; };
const rPF = rankBy((r) => r.pf), rPA = rankBy((r) => r.pa), rHi = rankBy((r) => r.hi), rLo = rankBy((r) => r.lo);
ROWS.forEach((r) => { r.ranks = { pf: rPF(r.pf), pa: rPA(r.pa), hi: rHi(r.hi), lo: rLo(r.lo) }; });

// ---------- Stats tab: things that only make sense with everyone lined up ----------
const games = matchups.games.filter((g) => g.season === YEAR && g.type === 'regular' && g.week <= last.week);
const weeksPlayed = [...new Set(games.map((g) => g.week))].sort((a, b) => a - b);
const weekScores = Object.fromEntries(weeksPlayed.map((w) => [w, Object.fromEntries(games.filter((g) => g.week === w).flatMap((g) => [[g.a.manager, g.a.points], [g.b.manager, g.b.points]]))]));

export const STATS = ROWS.map((r) => {
  let apW = 0, apL = 0, top = 0, bottom = 0;
  for (const w of weeksPlayed) {
    const s = weekScores[w], mine = s[r.key]; if (mine == null) continue;
    const others = Object.entries(s).filter(([k]) => k !== r.key).map(([, v]) => v);
    apW += others.filter((v) => mine > v).length; apL += others.filter((v) => mine < v).length;
    const all = Object.values(s);
    // top 3 / bottom 3 = that week's score was among the 3 highest / 3 lowest in the league
    if (all.filter((v) => v > mine).length < 3) top++;
    if (all.filter((v) => v < mine).length < 3) bottom++;
  }
  const n = r.res.length, apPct = apW / Math.max(1, apW + apL), expW = apPct * n;
  const mean = r.avg, sd = Math.sqrt(r.res.reduce((a, g) => a + (g.pf - mean) ** 2, 0) / Math.max(1, n));
  return { key: r.key, name: r.name, w: r.w, l: r.l, apW, apL, apPct, expW, luck: r.w - expW, avg: r.avg, paAvg: r.pa / Math.max(1, n), sd, top, bottom };
});

// head to head this season: H2H[a][b] = [wins, losses] for a against b
export const H2H = Object.fromEntries(ROWS.map((r) => [r.key, Object.fromEntries(ROWS.map((o) => [o.key, [0, 0]]))]));
for (const g of games) {
  const a = g.a.manager, b = g.b.manager; if (!H2H[a] || !H2H[b]) continue;
  if (g.a.points > g.b.points) { H2H[a][b][0]++; H2H[b][a][1]++; } else if (g.b.points > g.a.points) { H2H[b][a][0]++; H2H[a][b][1]++; }
}

// ---------- Playoff Race: simulate the weeks left ----------
// Week now being played: the live scoreboard's games, from the live score and what's left
// (its live projection). Later weeks: each team scores like it has all season. The schedule for
// later weeks isn't in our data yet, so until it is those opponents are drawn at random.
import board from '../data/live/scoreboard.json';
// Regular season over = nothing left to play out: the field is set (seeds from Yahoo, else wins then
// points for), everyone is plainly in or out. `tie` = level on wins across the line, so points for decided it.
export const RACE = (() => {
  const total = season.league.regular_weeks, sims = 20000;
  if (last.week >= total) {
    const wins = (r) => r.w + (r.t || 0) / 2;
    const seeds = Object.fromEntries((seasonsAll.seasons.find((x) => x.season === YEAR)?.teams || []).map((t) => [t.manager, t.playoff_seed]));
    const seeded = ROWS.every((r) => seeds[r.key]);
    const rows = [...ROWS].sort((a, b) => (seeded ? seeds[a.key] - seeds[b.key] : 0) || wins(b) - wins(a) || b.pf - a.pf);
    const inW = rows[PLAYOFF - 1] && wins(rows[PLAYOFF - 1]), outW = rows[PLAYOFF] && wins(rows[PLAYOFF]);
    return { done: true, live: false, week: total, left: 0, sims, known: true,
      rows: rows.map((r, i) => ({ key: r.key, name: r.name, w: r.w, l: r.l, pf: r.pf, status: i < PLAYOFF ? 'in' : 'out', tie: inW === outW && wins(r) === inW })) };
  }
  const liveWeek = board && board.week === last.week + 1 ? board : null;
  const left = total - last.week, keys = ROWS.map((r) => r.key);
  let seed = 440; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const stat = Object.fromEntries(STATS.map((s) => [s.key, s]));
  const made = Object.fromEntries(keys.map((k) => [k, 0])), seedOne = Object.fromEntries(keys.map((k) => [k, 0]));
  const livePairs = liveWeek ? liveWeek.matchups.map((m) => [m.home, m.away]) : [];
  const sched = season.schedule || {};
  const known = Array.from({ length: left }, (_, i) => last.week + 1 + i).every((w) => sched[w] || (w === last.week + 1 && livePairs.length));
  for (let i = 0; i < sims; i++) {
    const W = Object.fromEntries(ROWS.map((r) => [r.key, r.w])), PF = Object.fromEntries(ROWS.map((r) => [r.key, r.pf]));
    for (let wk = 0; wk < left; wk++) {
      let pairs;
      const fixed = sched[last.week + 1 + wk];
      if (wk === 0 && livePairs.length) pairs = livePairs.map(([h, a]) => [h.face, a.face, h, a]);
      else if (fixed) pairs = fixed.map(([a, b]) => [a, b]);
      else { const sh = [...keys].sort(() => rnd() - .5); pairs = []; for (let j = 0; j < sh.length; j += 2) pairs.push([sh[j], sh[j + 1]]); }
      for (const [a, b, ha, hb] of pairs) {
        const sc = (k, live) => live ? live.live_projected + gauss() * 7 * Math.sqrt(live.left || 0) : stat[k].avg + gauss() * Math.max(12, stat[k].sd);
        const pa = sc(a, ha), pb = sc(b, hb);
        PF[a] += pa; PF[b] += pb; if (pa > pb) W[a]++; else W[b]++;
      }
    }
    const order = [...keys].sort((x, y) => W[y] - W[x] || PF[y] - PF[x]);
    order.slice(0, PLAYOFF).forEach((k) => made[k]++); seedOne[order[0]]++;
  }
  // locked in or out, and how many wins clinch it: with the real schedule, every way the games
  // left can go (2^games, 32k for three weeks of five games). Ties in wins count against you
  // (points for could go either way), so "in" and "out" are certain.
  const clinch = {};
  if (known && left > 0 && left * keys.length / 2 <= 18) {
    const gamesLeft = [];
    for (let i = 0; i < left; i++) {
      const w = last.week + 1 + i;
      const pr = sched[w] || livePairs.map(([h, a]) => [h.face, a.face]);
      pr.forEach(([a, b]) => gamesLeft.push([a, b]));
    }
    const idx = Object.fromEntries(keys.map((k, i) => [k, i]));
    const base0 = keys.map((k) => ROWS.find((r) => r.key === k).w);
    // per team, per number of its own wins: [all outcomes in?, any outcome in?]
    const sure = keys.map(() => Array.from({ length: left + 1 }, () => ({ all: true, any: false, seen: false })));
    const n = gamesLeft.length;
    for (let mask = 0; mask < 1 << n; mask++) {
      const W = base0.slice(), mine = keys.map(() => 0);
      for (let g = 0; g < n; g++) { const win = gamesLeft[g][(mask >> g) & 1]; W[idx[win]]++; mine[idx[win]]++; }
      for (let t = 0; t < keys.length; t++) {
        let ge = 0, gt = 0;
        for (let o = 0; o < keys.length; o++) if (o !== t) { if (W[o] >= W[t]) ge++; if (W[o] > W[t]) gt++; }
        const c = sure[t][mine[t]]; c.seen = true;
        if (ge >= PLAYOFF) c.all = false;
        if (gt < PLAYOFF) c.any = true;
      }
    }
    keys.forEach((k, t) => {
      const by = sure[t];
      const inAt = by.findIndex((_, w) => by.slice(w).every((c) => !c.seen || c.all));
      const alive = by.some((c) => c.any);
      clinch[k] = { inAt: inAt < 0 ? null : inAt, alive };
    });
  }
  return {
    live: !!liveWeek, week: liveWeek ? liveWeek.week : last.week + 1, left, sims, known,
    rows: ROWS.map((r) => {
      const c = clinch[r.key];
      // without the schedule: only the plain win-count cases
      const maxW = (k) => ROWS.find((o) => o.key === k).w + left;
      const plain = ROWS.filter((o) => o.key !== r.key && o.w > maxW(r.key)).length >= PLAYOFF ? 'out'
        : ROWS.filter((o) => o.key !== r.key && maxW(o.key) >= r.w).length < PLAYOFF ? 'in' : '';
      const status = c ? (c.inAt === 0 ? 'in' : !c.alive ? 'out' : '') : plain;
      const need = c && c.inAt > 0 ? c.inAt : null;
      const lm = liveWeek && liveWeek.matchups.find((m) => m.home.face === r.key || m.away.face === r.key);
      const me = lm ? (lm.home.face === r.key ? lm.home : lm.away) : null, op = lm ? (me === lm.home ? lm.away : lm.home) : null;
      return { key: r.key, name: r.name, w: r.w, l: r.l, pf: r.pf, odds: made[r.key] / sims, top: seedOne[r.key] / sims, status, need,
        now: me ? { score: me.score, opp: op.face, oppScore: op.score, winning: me.live_projected >= op.live_projected } : null };
    }).sort((a, b) => b.odds - a.odds || b.w - a.w || b.pf - a.pf),
  };
})();

// ---------- Power Lines: standings place and power rank, week by week ----------
// Power rank after a week = 50% all-play win % for the season + 25% all-play win % over the
// last 3 weeks (who's hot) + 25% real win % (results still count); ties by points for.
// Team colors: the home page's (src/data/league.js TEAM_COLORS), so each member wears one color
// site-wide; each line also ends in the team's face, so color is never the only way to tell them apart.
import { TEAM_COLORS, TEAM_COLORS_LIGHT, SPARE_COLORS } from '../data/league.js';
export const POWER_FORMULA = { season: 0.5, recent: 0.25, recentWeeks: 3, record: 0.25 };
export const LINES = (() => {
  const keys = season.managers.map((m) => m.key);
  let spare = 0;
  const color = Object.fromEntries(keys.map((k) => [k, TEAM_COLORS_LIGHT[k] || TEAM_COLORS[k] || SPARE_COLORS[spare++ % SPARE_COLORS.length]]));
  const weeks = season.weeks.filter((w) => w.week >= 1 && w.week <= last.week);
  const std = Object.fromEntries(keys.map((k) => [k, []]));
  const pow = Object.fromEntries(keys.map((k) => [k, []]));
  const score = Object.fromEntries(keys.map((k) => [k, []]));
  const F = POWER_FORMULA;
  for (const wk of weeks) {
    wk.teams.forEach((t) => std[t.key] && std[t.key].push(t.rank));
    const played = weeksPlayed.filter((w) => w <= wk.week);
    const recent = played.slice(-F.recentWeeks);
    const ap = (k, list) => {
      let w = 0, n = 0;
      for (const x of list) { const s = weekScores[x], mine = s[k]; if (mine == null) continue; for (const [o, v] of Object.entries(s)) if (o !== k) { n++; if (mine > v) w++; else if (mine === v) w += 0.5; } }
      return n ? w / n : 0;
    };
    const rec = (k) => {
      let w = 0, n = 0;
      for (const g of games) { if (g.week > wk.week) continue; const me = g.a.manager === k ? g.a : g.b.manager === k ? g.b : null; if (!me) continue; const op = me === g.a ? g.b : g.a; n++; if (me.points > op.points) w++; else if (me.points === op.points) w += 0.5; }
      return n ? w / n : 0;
    };
    const pf = (k) => played.reduce((a, x) => a + (weekScores[x][k] || 0), 0);
    const sc = keys.map((k) => ({ k, s: F.season * ap(k, played) + F.recent * ap(k, recent) + F.record * rec(k), pf: pf(k) }));
    sc.sort((a, b) => b.s - a.s || b.pf - a.pf).forEach((x, i) => { pow[x.k].push(i + 1); score[x.k].push(Math.round(x.s * 1000) / 10); });
  }
  return {
    weeks: weeks.map((w) => ({ week: w.week, short: w.short })),
    playoff: PLAYOFF,
    teams: keys.map((k) => ({ key: k, name: names[k] || k.toUpperCase(), color: color[k], dark: TEAM_COLORS[k] || color[k], std: std[k], pow: pow[k], score: score[k] })),
  };
})();

// ---------- Schedule Swap: each team's record had it played another team's schedule ----------
// Team A with B's schedule: each week A's score against B's opponent that week; when that
// opponent is A itself, A plays B instead. SWAP[a][b] = { w, l, t }; SWAP[a][a] = A's real record.
export const SWAP = (() => {
  const opp = Object.fromEntries(ROWS.map((r) => [r.key, {}]));
  for (const g of games) { if (opp[g.a.manager]) opp[g.a.manager][g.week] = g.b.manager; if (opp[g.b.manager]) opp[g.b.manager][g.week] = g.a.manager; }
  const out = {};
  for (const a of ROWS) {
    out[a.key] = {};
    for (const b of ROWS) {
      let w = 0, l = 0, t = 0, pa = 0, n = 0;
      for (const wk of weeksPlayed) {
        let o = opp[b.key][wk]; if (!o) continue;
        if (o === a.key) o = b.key;
        const me = weekScores[wk][a.key], them = weekScores[wk][o];
        if (me == null || them == null) continue;
        if (me > them) w++; else if (me < them) l++; else t++;
        pa += them; n++;
      }
      out[a.key][b.key] = { w, l, t, pa: n ? pa / n : 0 };
    }
  }
  return out;
})();
// what the Schedule Swap rows open into, drawn in the browser: each team's opponent per week + every score
export const SWAP_WEEKS = (() => {
  const opp = Object.fromEntries(ROWS.map((r) => [r.key, {}]));
  for (const g of games) { if (opp[g.a.manager]) opp[g.a.manager][g.week] = g.b.manager; if (opp[g.b.manager]) opp[g.b.manager][g.week] = g.a.manager; }
  return { weeks: weeksPlayed, opp, sc: weekScores };
})();

// ---------- Past Standings (every finished season before this one, newest first) ----------
// Final order = Yahoo's final_rank (playoffs included); regular season place = wins (ties half), then points for.
import seasonsAll from '../data/live/seasons.json';
import pastBank from '../data/live/past-bank.json';   // each season's winnings, from the profiles
export const PAST = seasonsAll.seasons
  .filter((s) => s.finished && s.season < YEAR)
  .sort((a, b) => b.season - a.season)
  .map((s) => {
    const teams = s.teams.map((t) => ({
      key: t.manager, name: names[t.manager] || String(t.manager).toUpperCase(), team: t.team_name,
      w: t.wins, l: t.losses, t: t.ties, pf: t.points_for, pa: t.points_against, fin: t.final_rank,
      bank: pastBank[t.manager]?.[s.season]?.bank ?? null,   // null = no profile (former members)
      bx: pastBank[t.manager]?.[s.season] || null,          // the pieces + every bonus won
    }));
    [...teams].sort((a, b) => (b.w + b.t / 2) - (a.w + a.t / 2) || b.pf - a.pf).forEach((t, i) => { t.reg = i + 1; });
    return { year: s.season, po: s.num_playoff_teams || 4, teams: teams.sort((a, b) => a.fin - b.fin) };
  });

// retired weekly categories' badge art, read from the profile widget (Show Off uses Over Achiever's)
import profileWidget from '../widgets/profile-stats.html?raw';
const retiredM = profileWidget.match(/var RETIRED_ICONS = (\{.*\});/);
const RETIRED = retiredM ? JSON.parse(retiredM[1]) : {};
export const retiredArt = (key) => { const r = RETIRED[key === 'show-off' ? 'over-achiever' : key]; return r ? `<svg viewBox="${r.vb}">${r.svg}</svg>` : ''; };
