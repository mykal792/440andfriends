// The league book: every stat the site has, written out as plain text for "Ask the Football Gods" on the
// home page (Supabase Edge Function ask-league reads /league-book.txt, src/pages/league-book.txt.ts).
// Built from the same 440-data files the site shows: history/matchups.json, history/seasons.json,
// history/drafts.json, history/weekly/<year>.json, records.json and the profiles' bank (past-bank.json).
// Pure function: data in, text out. Nothing here knows how many teams, weeks or which managers there are.

const f2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const rec = (w, l, t) => `${w}-${l}${t ? `-${t}` : ''}`;
const KIND = { regular: 'REG', playoff: 'PLAYOFF', consolation: 'CONSOLATION' };

export function leagueBook({ matchups, seasons, drafts, records, weekly = {}, pastBank = {}, scoreboard, season }) {
  const games = matchups?.games || [];
  const SEASONS = seasons?.seasons || [];
  const NAME = { ...(records?.names || {}) };
  const nm = (k) => NAME[k] || String(k || '?').toUpperCase();
  const out = [];
  const H = (t) => out.push('', `==== ${t} ====`);

  // ---------- who's who ----------
  const cur = season?.league?.season || Math.max(...SEASONS.map((s) => s.season));
  out.push(`440 & FRIENDS FANTASY FOOTBALL LEAGUE: THE LEAGUE BOOK`,
    `Yahoo head-to-head league, since 2013. Current season: ${cur}. Stats through ${records?.through || 'the latest week'}.`,
    `Managers are named by their league nickname in CAPS (e.g. ${Object.values(NAME).slice(0, 3).join(', ')}).`,
    `Scoring went PPR in ${records?.rules?.ppr_from || 2018} (see the record book note); points before then are standard scoring.`);

  H('MANAGERS AND TEAM NAMES BY SEASON');
  const byMgr = {};
  for (const s of SEASONS) for (const t of s.teams || []) (byMgr[t.manager] ||= []).push(`${s.season} "${t.team_name}"`);
  for (const [k, list] of Object.entries(byMgr)) {
    const last = Math.max(...list.map((x) => +x.slice(0, 4)));
    out.push(`${nm(k)} (${last >= cur ? 'current member' : `former member, last season ${last}`}): ${list.join(', ')}`);
  }

  // ---------- seasons ----------
  H('SEASON BY SEASON (final standings; final place = Yahoo final rank, playoffs decide 1st-4th)');
  for (const s of SEASONS) {
    const teams = [...(s.teams || [])].sort((a, b) => (a.final_rank || 99) - (b.final_rank || 99) || b.wins - a.wins || b.points_for - a.points_for);
    out.push(`-- ${s.season}${s.finished ? '' : ' (IN PROGRESS, standings so far)'}: ${teams.length} teams, regular season weeks 1-${s.regular_weeks}, ${s.num_playoff_teams}-team playoffs from week ${s.playoff_start_week}, final week ${s.end_week}`);
    teams.forEach((t, i) => out.push(`${s.finished ? `${t.final_rank}.` : `${i + 1}.`} ${nm(t.manager)} "${t.team_name}" ${rec(t.wins, t.losses, t.ties)}, PF ${f2(t.points_for)}, PA ${f2(t.points_against)}${t.playoff_seed ? `, seed ${t.playoff_seed}` : ''}`));
    if (s.finished) {
      const c = teams.find((t) => t.final_rank === 1);
      if (c) out.push(`${s.season} CHAMPION: ${nm(c.manager)}`);
    }
  }

  // ---------- head to head ----------
  H('ALL-TIME HEAD-TO-HEAD (each manager vs every opponent: all games W-L incl. playoffs, then the playoff part; avg = his average score vs theirs; consolation games not counted)');
  const pair = {};
  for (const g of games) {
    if (g.type === 'consolation') continue;
    const A = g.a.manager, B = g.b.manager;
    for (const [me, op, mp, opp] of [[A, B, g.a.points, g.b.points], [B, A, g.b.points, g.a.points]]) {
      const r = ((pair[me] ||= {})[op] ||= { w: 0, l: 0, t: 0, pw: 0, pl: 0, pf: 0, pa: 0, n: 0 });
      const res = mp > opp ? 'w' : mp < opp ? 'l' : 't';
      r[res]++; r.n++; r.pf += mp; r.pa += opp;
      if (g.type === 'playoff' && res !== 't') r[res === 'w' ? 'pw' : 'pl']++;
    }
  }
  for (const me of Object.keys(pair).sort()) {
    out.push(`${nm(me)} vs: ` + Object.entries(pair[me]).sort((a, b) => b[1].w - a[1].w)
      .map(([op, r]) => `${nm(op)} ${rec(r.w, r.l, r.t)}${r.pw + r.pl ? ` (playoffs ${r.pw}-${r.pl})` : ''}, avg ${f1(r.pf / r.n)}-${f1(r.pa / r.n)}`).join('; '));
  }

  // ---------- the record book ----------
  if (records) {
    H('ALL-TIME STANDINGS, current members (Hall of Records: W-L = regular season only; playoff games separate; medals = 1st/2nd/3rd place finishes)');
    for (const r of records.standings || []) out.push(`${nm(r.m)}: ${rec(r.w, r.l, r.t)} (${(r.pct * 100).toFixed(1)}%), playoff trips ${r.po_app}, playoff games ${r.po_w}-${r.po_l}, medals 1st x${r.medals?.[0] || 0} / 2nd x${r.medals?.[1] || 0} / 3rd x${r.medals?.[2] || 0}`);
    H('HALL OF RECORDS (the site\'s record book, top rows of each record)');
    for (const c of records.categories || []) {
      for (const r of c.records || []) {
        out.push(`-- ${c.label} / ${r.title}${r.unit ? ` (${r.unit})` : ''}${r.note ? ` [${r.note}]` : ''}`);
        for (const row of r.rows || []) out.push(`${row.r}. ${nm(row.m)} ${row.v}${row.s ? ` | ${row.s}` : ''}${row.d ? ` | ${row.d}` : ''}${row.on ? ' (ACTIVE)' : ''}`);
      }
    }
  }

  // ---------- money ----------
  const bankRows = Object.entries(pastBank || {});
  if (bankRows.length) {
    H('MONEY WON BY SEASON (weekly bonus categories, high scores, Dot Pot, Squid Game, DraftKings, playoffs; dollars)');
    for (const [k, yrs] of bankRows) {
      for (const [y, b] of Object.entries(yrs)) {
        if (!b.bank && !(b.list || []).length) continue;
        const list = (b.list || []).map((x) => `${x.l}${x.w ? ` wk ${x.w}` : ''} $${x.a}`).join(', ');
        out.push(`${nm(k)} ${y}: won $${b.bank}${list ? ` (${list})` : ''}`);
      }
    }
  }

  // ---------- every game ----------
  H('EVERY GAME (season, week, REG/PLAYOFF/CONSOLATION: winner score beat loser score; the current week may still be in progress)');
  let last = '';
  for (const g of games) {
    const key = `${g.season}`;
    if (key !== last) { out.push(`-- ${g.season}`); last = key; }
    const [w, l] = g.a.points >= g.b.points ? [g.a, g.b] : [g.b, g.a];
    const tie = g.a.points === g.b.points;
    out.push(`${g.season} W${g.week} ${KIND[g.type] || g.type}: ${nm(w.manager)} ${f2(w.points)} ${tie ? 'TIE' : 'beat'} ${nm(l.manager)} ${f2(l.points)}`);
  }
  if (scoreboard?.matchups?.length) {
    H(`THIS WEEK (week ${scoreboard.week}, ${scoreboard.status || 'live'}; may still be in progress)`);
    for (const m of scoreboard.matchups) {
      const [a, b] = [m.home, m.away];
      if (a && b) out.push(`${a.name} ${f2(a.score)} (projected ${f2(a.live_projected ?? a.projected)}) vs ${b.name} ${f2(b.score)} (projected ${f2(b.live_projected ?? b.projected)})`);
    }
  }

  // ---------- drafts ----------
  H('EVERY DRAFT PICK (round.pick manager: player, position, NFL team, his league fantasy points that season over the fantasy weeks; * = that season\'s position medalist, the top scorer at QB/RB/WR/TE)');
  for (const s of drafts?.seasons || []) {
    out.push(`-- ${s.season} DRAFT`);
    for (const p of s.picks || []) out.push(`${p.round}.${String(p.pick).padStart(3, '0')} ${nm(p.manager)}: ${p.player} ${p.pos} ${p.nfl || ''}${p.pts != null ? ` ${f1(p.pts)} pts` : ''}${p.g != null ? ` in ${p.g} g` : ''}${p.star ? ' *' : ''}`);
  }

  // ---------- NFL players in league scoring ----------
  const years = Object.keys(weekly).sort();
  if (years.length) {
    H(`NFL PLAYERS IN OUR LEAGUE'S SCORING (${years[0]}-${years[years.length - 1]}, finished seasons only; fantasy weeks only, never week 18). These are the player's points under the league's scoring whether or not a team started him. Who drafted him is in the draft list.`);
    const career = {}, singleSeason = [], singleWeek = [];
    for (const y of years) {
      const w = weekly[y];
      for (const [id, p] of Object.entries(w.players || {})) {
        const tot = (p.pts || []).reduce((a, b) => a + (+b || 0), 0);
        const c = (career[id] ||= { name: p.name, pos: p.pos, pts: 0, yrs: 0 });
        c.pts += tot; c.yrs++;
        singleSeason.push({ y, name: p.name, pos: p.pos, pts: tot });
        (p.pts || []).forEach((v, i) => singleWeek.push({ y, wk: i + 1, name: p.name, pos: p.pos, pts: +v || 0 }));
      }
    }
    const top = (arr, n) => [...arr].sort((a, b) => b.pts - a.pts).slice(0, n);
    out.push('-- MOST POINTS, CAREER (all seasons added up)');
    top(Object.values(career), 60).forEach((c, i) => out.push(`${i + 1}. ${c.name} ${c.pos} ${f1(c.pts)} pts over ${c.yrs} seasons`));
    for (const pos of ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']) {
      const list = top(Object.values(career).filter((c) => c.pos === pos), 15);
      if (list.length) out.push(`-- MOST POINTS, CAREER, ${pos}: ` + list.map((c, i) => `${i + 1}. ${c.name} ${f1(c.pts)}`).join('; '));
    }
    out.push('-- MOST POINTS, ONE SEASON');
    top(singleSeason, 40).forEach((c, i) => out.push(`${i + 1}. ${c.name} ${c.pos} ${c.y}: ${f1(c.pts)} pts`));
    out.push('-- MOST POINTS, ONE WEEK');
    top(singleWeek, 40).forEach((c, i) => out.push(`${i + 1}. ${c.name} ${c.pos} ${c.y} week ${c.wk}: ${f1(c.pts)} pts`));
    out.push('-- EACH SEASON\'S TOP SCORERS BY POSITION');
    for (const y of years) {
      const ss = singleSeason.filter((c) => c.y === y);
      for (const [pos, n] of [['QB', 12], ['RB', 24], ['WR', 24], ['TE', 12], ['K', 5], ['DEF', 5]]) {
        const list = top(ss.filter((c) => c.pos === pos), n);
        if (list.length) out.push(`${y} ${pos}: ` + list.map((c, i) => `${i + 1}. ${c.name} ${f1(c.pts)}`).join('; '));
      }
    }
  }
  return out.join('\n');
}
