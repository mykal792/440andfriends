// Everything two teams' history says about a matchup, worked out from the 440-data feeds (no drawing here).
//   matchupStats({ games, seasons, a, b, before, season }) -> numbers for both sides
//   storyLines(stats, opts)                                -> the best few facts, in plain sentences
//   seasonAverages(weeks) / lineupRows(...)                -> the box score's rows + each starter's average
// games = history/matchups.json games, seasons = history/seasons.json seasons, weeks = weeks/w<N>.json snapshots.
// "before" = { season, week }: only games before that one count, so the page always reads "coming into this game",
// whether it is still to be played, live, or a week you went back to.
import { LINEUP } from '../data/league.js';

const at = (g) => g.season * 100 + g.week;
const side = (g, k) => (g.a.manager === k ? g.a : g.b.manager === k ? g.b : null);
const other = (g, k) => (g.a.manager === k ? g.b : g.a);
const res = (g, k) => (g.winner_manager ? (g.winner_manager === k ? 'W' : 'L') : 'T');
const avg = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const tally = (list, k) => list.reduce((r, g) => { r[res(g, k)]++; return r; }, { W: 0, L: 0, T: 0 });
export const recText = (r) => `${r.W}-${r.L}${r.T ? '-' + r.T : ''}`;
const winPct = (r) => { const n = r.W + r.L + r.T; return n ? (r.W + r.T / 2) / n : null; };
// the run a list of games ends on: { r: 'W' | 'L' | 'T', n }
const streak = (list, k) => { const l = list.map((g) => res(g, k)); const r = l[l.length - 1]; let n = 0; while (n < l.length && l[l.length - 1 - n] === r) n++; return { r: r || '', n }; };
const longest = (list, k) => { let m = 0, n = 0; for (const g of list) { n = res(g, k) === 'W' ? n + 1 : 0; m = Math.max(m, n); } return m; };

export function matchupStats({ games, seasons, a, b, before, season }) {
  const cut = before ? before.season * 100 + before.week : Infinity;
  const past = games.filter((g) => at(g) < cut).sort((x, y) => at(x) - at(y));
  const byYear = Object.fromEntries(seasons.map((s) => [s.season, s]));
  const team = (y, k) => byYear[y]?.teams?.find((t) => t.manager === k);
  // the title game = the last playoff week's game between the two that finished 1st and 2nd
  const isTitle = (g) => { const s = byYear[g.season]; return g.type === 'playoff' && !!s?.finished && g.week === s.end_week
    && [g.a.manager, g.b.manager].every((k) => (team(g.season, k)?.final_rank || 99) <= 2); };

  const h2h = past.filter((g) => side(g, a) && side(g, b)).map((g) => ({ season: g.season, week: g.week, type: g.type, title: isTitle(g),
    a: side(g, a).points, b: side(g, b).points, win: g.winner_manager === a ? 'a' : g.winner_manager === b ? 'b' : '',
    winner_manager: g.winner_manager }));
  const raw = past.filter((g) => side(g, a) && side(g, b));

  const one = (k, s) => {
    const all = past.filter((g) => side(g, k));
    const now = all.filter((g) => g.season === season), reg = now.filter((g) => g.type === 'regular');
    const pts = now.map((g) => side(g, k).points);
    const vs = h2h.map((g) => g[s]), rest = all.filter((g) => !side(g, s === 'a' ? b : a)).map((g) => side(g, k).points);
    // everybody's score each week this season: all-play record + weeks with the high score
    const ap = { W: 0, L: 0, T: 0 }; let highs = 0;
    for (const g of now) {
      const me = side(g, k).points;
      const field = past.filter((x) => x.season === season && x.week === g.week).flatMap((x) => [x.a, x.b]).filter((t) => t.manager !== k).map((t) => t.points);
      for (const p of field) ap[me > p ? 'W' : me < p ? 'L' : 'T']++;
      if (field.length && me > Math.max(...field)) highs++;
    }
    const done = seasons.filter((x) => x.finished && (!before || x.season < before.season)).map((x) => ({ y: x.season, t: team(x.season, k) })).filter((x) => x.t);
    const po = all.filter((g) => g.type === 'playoff'), t = team(season, k);
    return {
      k, team: t?.team_name || done[done.length - 1]?.t.team_name || '', seed: t?.playoff_seed || null,
      vs: { rec: tally(raw, k), avg: avg(vs), high: vs.length ? Math.max(...vs) : null, low: vs.length ? Math.min(...vs) : null,
        total: vs.reduce((x, y) => x + y, 0), run: longest(raw, k), rest: avg(rest), playoffs: tally(raw.filter((g) => g.type === 'playoff'), k),
        big: Math.max(0, ...h2h.filter((g) => g.win === s).map((g) => Math.abs(g.a - g.b))) },
      now: { rec: tally(reg, k), games: now.length, avg: avg(pts), high: pts.length ? Math.max(...pts) : null, low: pts.length ? Math.min(...pts) : null,
        faced: avg(now.map((g) => other(g, k).points)), ap, highs, last5: now.slice(-5).map((g) => res(g, k)), avg3: avg(pts.slice(-3)), run: streak(now, k) },
      career: { rec: tally(all.filter((g) => g.type === 'regular'), k), po: tally(po, k), seasons: done.length, avg: avg(all.map((g) => side(g, k).points)),
        titles: done.filter((x) => x.t.final_rank === 1).map((x) => x.y), finals: done.filter((x) => x.t.final_rank <= 2).map((x) => x.y),
        made: done.filter((x) => x.t.playoff_seed && x.t.playoff_seed <= (byYear[x.y].num_playoff_teams || 4)).length },
    };
  };
  const A = one(a, 'a'), B = one(b, 'b');

  // the same week's scores against each other, every week this season, whoever they really played
  const every = { W: 0, L: 0, T: 0 };
  const mine = (k) => Object.fromEntries(past.filter((g) => g.season === season && side(g, k)).map((g) => [g.week, side(g, k).points]));
  const wa = mine(a), wb = mine(b);
  for (const w of Object.keys(wa)) if (w in wb) every[wa[w] > wb[w] ? 'W' : wa[w] < wb[w] ? 'L' : 'T']++;

  const margins = h2h.filter((g) => g.win).map((g) => ({ g, m: Math.abs(g.a - g.b) })).sort((x, y) => x.m - y.m);
  return { a: A, b: B, h2h, every, season, close: margins[0] || null, blow: margins[margins.length - 1] || null,
    margin: avg(margins.map((x) => x.m)), run: streak(raw, a) };
}

const f2 = (n) => Number(n).toFixed(2), f1 = (n) => Number(n).toFixed(1);
const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const when = (g, season) => (g.title ? `the ${g.season} championship` : g.season === season ? `Week ${g.week}` : `Week ${g.week}, ${g.season}`);

// round: 'final' | 'third' | 'semi' | '' (what this game is); nm: key -> name as written in a sentence
// done: { win: 'a' | 'b' | '', hi, lo } once it's over (the lines then look back instead of ahead)
export function storyLines(s, { nm, round = '', max = 6, done = null }) {
  const { a, b, h2h } = s, A = nm(a.k), B = nm(b.k), out = [];
  const say = (w, t) => out.push({ w, t, i: out.length });
  const n = h2h.length, W = a.vs.rec.W, L = a.vs.rec.L, last = h2h[n - 1];
  const list = (y) => (y.length > 1 ? `${y.slice(0, -1).join(', ')} and ${y[y.length - 1]}` : String(y[0]));

  if (round === 'final') {
    const t = (x, N) => { const y = x.career.titles; return y.length ? `${N} won it all in ${list(y)} and is playing for title No. ${y.length + 1}` : `${N} is playing for a first title`; };
    if (done?.win) { const x = done.win === 'a' ? a : b, y = x.career.titles; say(100, `${x === a ? A : B} is the ${s.season} champion, ${f2(done.hi)} to ${f2(done.lo)}. ${y.length ? `It's title No. ${y.length + 1} (${list(y)} before this).` : `It's a first title.`}`); }
    else say(100, `${t(a, A)}. ${t(b, B)}.`);
  }
  if (!n) say(95, `${A} and ${B} ${done ? 'had' : 'have'} never played each other. This ${done ? 'was' : 'is'} the first one.`);
  else {
    // the series + who has the hot hand in it
    if (W === L) say(90, done ? `The series was dead even at ${W}-${L} going in.${done.win ? ` ${done.win === 'a' ? A : B} broke the tie.` : ''}` : `The series is dead even at ${W}-${L} after ${n} games. This one breaks the tie.`);
    else { const up = W > L ? a : b, N = up === a ? A : B, r = up.vs.rec; say(90, `${N} ${done ? 'led' : 'leads'} the series ${recText(r)}${done ? ' going in' : ''}.`); }
    if (s.run.n >= 3 && s.run.r !== 'T') {
      const hot = s.run.r === 'W' ? A : B, cold = s.run.r === 'W' ? B : A, prev = h2h[n - 1 - s.run.n];
      say(88 + Math.min(s.run.n, 6), `${hot} ${done ? 'had' : 'has'} won the last ${s.run.n} meetings${done ? ' going in' : ''}. ${prev?.win ? `${cold}'s last win was ${when(prev, s.season)}, ${f2(Math.max(prev.a, prev.b))} to ${f2(Math.min(prev.a, prev.b))}.` : `${cold} ${done ? 'had' : 'has'} never beaten ${hot}.`}`);
    }
    // playoffs
    const po = h2h.filter((g) => g.type === 'playoff'), titles = h2h.filter((g) => g.title);
    if (titles.length) { const g = titles[titles.length - 1]; say(96, `They ${done ? 'had' : 'have'} met for the title before: ${g.win === 'a' ? A : B} won the ${g.season} championship ${f2(Math.max(g.a, g.b))} to ${f2(Math.min(g.a, g.b))}.`); }
    if (round && !po.length) say(80, `This ${done ? 'was' : 'is'} their first playoff game against each other.`);
    else if (po.length && (round || po.length > 1)) {
      const p = a.vs.playoffs;
      say(round ? 84 : 58, `They ${done ? 'had' : 'have'} met ${times(po.length)} in the playoffs${po.length < 3 ? ` (${list([...new Set(po.map((g) => g.season))])})` : ''}. ${p.W === p.L ? `It's ${p.W}-${p.L}.` : `${p.W > p.L ? A : B} won ${Math.min(p.W, p.L) ? `${Math.max(p.W, p.L)} of them` : po.length === 1 ? 'it' : po.length === 2 ? 'both' : 'every one'}.`}`);
    }
    // this season's games between them
    const now = h2h.filter((g) => g.season === s.season);
    if (now.length === 1) { const g = now[0]; say(78, `${g.win === 'a' ? A : B} won this season's ${done ? 'earlier ' : ''}meeting in Week ${g.week}, ${f2(Math.max(g.a, g.b))} to ${f2(Math.min(g.a, g.b))}.`); }
    else if (now.length > 1) {
      const x = now.filter((g) => g.win === 'a').length, y = now.filter((g) => g.win === 'b').length;
      const sc = now.map((g) => `Week ${g.week}: ${g.win === 'a' ? A : B} ${f2(Math.max(g.a, g.b))} to ${f2(Math.min(g.a, g.b))}`).join('. ');
      say(78, `${x === y ? `They split ${done ? 'the earlier games ' : ''}this season.` : `${x > y ? A : B} won ${Math.min(x, y) ? `${Math.max(x, y)} of ${now.length}` : now.length === 2 ? 'both' : `all ${now.length}`} this season.`} ${sc}.`);
    }
    // who plays up (or down) to the other
    if (n >= 5) {
      const d = [a, b].map((x) => ({ x, d: x.vs.avg - x.vs.rest })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
      if (Math.abs(d.d) >= 4) { const N = d.x === a ? A : B, O = d.x === a ? B : A; say(60 + Math.min(Math.abs(d.d), 14), `${N} ${done ? 'averaged' : 'averages'} ${f1(d.x.vs.avg)} against ${O} and ${f1(d.x.vs.rest)} against everyone else.`); }
    }
    if (s.close && s.close.m < 5) say(62 + (5 - s.close.m) * 2, `The closest one${done ? ' before this' : ''} came down to ${f2(s.close.m)}: ${s.close.g.win === 'a' ? A : B} in ${when(s.close.g, s.season)}.`);
    if (s.blow && s.blow.m >= 50) say(52 + Math.min((s.blow.m - 50) / 5, 12), `The biggest beating: ${s.blow.g.win === 'a' ? A : B} by ${f2(s.blow.m)} in ${when(s.blow.g, s.season)}.`);
  }
  // this season
  const e = s.every, wk = e.W + e.L + e.T;
  if (wk >= 4) say(70, e.W === e.L ? `Put them head to head every week this season and it's ${e.W}-${e.L}.`
    : `If they had played every week this season, ${e.W > e.L ? A : B} would be ${Math.max(e.W, e.L)}-${Math.min(e.W, e.L)}${e.T ? '-' + e.T : ''}.`);
  for (const [x, N] of [[a, A], [b, B]]) if (x.now.run.n >= 3 && x.now.run.r !== 'T')
    say(64 + Math.min(x.now.run.n * 2, 14), `${N} ${done ? 'came' : 'comes'} in on ${x.now.run.n === 8 || x.now.run.n === 11 ? 'an' : 'a'} ${x.now.run.n}-game ${x.now.run.r === 'W' ? 'winning' : 'losing'} streak.`);
  if (round) for (const [x, N] of [[a, A], [b, B]]) if (x.career.seasons && !x.career.po.W) say(76, `${N} ${done ? 'had' : 'has'} never won a playoff game${x.career.po.L ? ` (0-${x.career.po.L})` : ''}.`);
  return out.sort((x, y) => y.w - x.w || x.i - y.i).slice(0, max).map((x) => x.t);
}

// ---- the lineups ----
const base = (p) => String(p || '').split(',')[0].replace('DST', 'DEF').replace('D/ST', 'DEF');
const pid = (p) => `${p.name}|${base(p.position)}`;
// what each player has averaged in this league's starting lineups (weeks before `week`): { 'Name|POS': { n, avg } }
export function seasonAverages(weeks, week) {
  const by = {};
  for (const w of weeks) if (w && w.week < week && w.status === 'final') for (const p of w.top_players || []) (by[pid(p)] ||= []).push(+p.points || 0);
  return Object.fromEntries(Object.entries(by).map(([k, l]) => [k, { n: l.length, avg: avg(l) }]));
}
// points a week from each position, per team: { key: { QB: 18.2, ... } }
export function positionAverages(weeks, week) {
  const sum = {}, n = {};
  for (const w of weeks) if (w && w.week < week && w.status === 'final') {
    const seen = new Set();
    for (const p of w.top_players || []) { const s = (sum[p.manager] ||= {}), q = base(p.position); s[q] = (s[q] || 0) + (+p.points || 0); seen.add(p.manager); }
    for (const k of seen) n[k] = (n[k] || 0) + 1;
  }
  for (const k of Object.keys(sum)) for (const q of Object.keys(sum[k])) sum[k][q] /= n[k];
  return sum;
}
// a team's best players this season: points scored while in ITS starting lineup, most first
export function topScorers(weeks, week, key, n = 3) {
  const by = {};
  for (const w of weeks) if (w && w.week < week && w.status === 'final') for (const p of w.top_players || []) if (p.manager === key) {
    const x = (by[pid(p)] ||= { name: p.name, pos: base(p.position), pts: 0, starts: 0 }); x.pts += +p.points || 0; x.starts++;
  }
  return Object.values(by).sort((x, y) => y.pts - x.pts).slice(0, n);
}
// one team's starters laid into the league's spots (LINEUP). The feed gives positions, not spots, so with an extra
// RB / WR / TE the one with the lowest season average sits in the flex.
function spots(players, avgs) {
  const left = players.slice().sort((x, y) => (avgs[pid(y)]?.avg ?? -1) - (avgs[pid(x)]?.avg ?? -1) || x.name.localeCompare(y.name));
  const take = (ok) => { const i = left.findIndex((p) => ok.includes(base(p.position))); return i < 0 ? null : left.splice(i, 1)[0]; };
  const rows = LINEUP.flatMap(([slot, n, ok]) => Array.from({ length: n }, () => ({ slot, ok })));
  for (const r of rows) if (r.ok.length === 1) r.p = take(r.ok);
  for (const r of rows) if (r.ok.length > 1) r.p = take(r.ok);
  return rows;
}
export function lineupRows(players, a, b, avgs) {
  const of = (k) => spots(players.filter((p) => p.manager === k), avgs);
  const x = of(a), y = of(b), put = (p) => p && { ...p, pos: base(p.position), avg: avgs[pid(p)] || null };
  return x.map((r, i) => ({ slot: r.slot, a: put(r.p), b: put(y[i].p) }));
}
// the best lineup each team could have started: starters + bench, most points in every spot, the flex last. Same rows as
// lineupRows, bench players marked `up`. null when the week has no bench saved. { rows, a, b } (a, b = the totals)
export function optimalRows(players, bench, a, b, avgs) {
  if (![a, b].every((k) => bench?.some((p) => p.manager === k))) return null;
  const can = (p, ok) => String(p.position || '').split(',').some((q) => ok.includes(base(q.trim())));
  const of = (k) => {
    const left = [...players.filter((p) => p.manager === k), ...bench.filter((p) => p.manager === k).map((p) => ({ ...p, up: true }))]
      .sort((x, y) => (+y.points || 0) - (+x.points || 0) || !!x.up - !!y.up);
    const rows = LINEUP.flatMap(([slot, n, ok]) => Array.from({ length: n }, () => ({ slot, ok })));
    for (const flex of [false, true]) for (const r of rows) if (r.ok.length > 1 === flex) { const i = left.findIndex((p) => can(p, r.ok)); r.p = i < 0 ? null : left.splice(i, 1)[0]; }
    return rows;
  };
  const x = of(a), y = of(b), put = (p) => p && { ...p, pos: base(p.position), avg: avgs[pid(p)] || null }, sum = (l) => l.reduce((t, r) => t + (+r.p?.points || 0), 0);
  return { rows: x.map((r, i) => ({ slot: r.slot, a: put(r.p), b: put(y[i].p) })), a: sum(x), b: sum(y) };
}
