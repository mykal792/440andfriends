// Squid Game rules engine (Constitution > Squid Game, incl. the 2026 Redemption Duel rules).
//
// The whole season follows from three inputs, so nothing else has to be typed in:
//   scores   { week: { id: points } } for weeks that are FINAL
//   duels    [{ week, challenger, challenged }] the week the duel is played (picked by the
//            token holder or entered by the commissioner)
//   rulings  [{ key, winner }] tie results: winner = who won the Rock Paper Scissors
//            tie-break (best of 7); keys token-<w>, low-<w>, duel-<w>-<challenger>, final-<w>.
//            Commissioner override: { key: 'out-<week>', winner: <id that goes out> }
//
// It returns the season in the shape the Squid board draws (players, tokens, eliminated,
// duel) plus what is waiting on someone: a token holder who must pick an opponent, and ties.
// Plain JS, no imports, so the board, the home box, the commissioner page and node tests
// all run the same code.

export function finalWeekFor(n, cfg) { return cfg.elimStartWeek + n - 2; }

export function runSquid({ players, scores, duels = [], rulings = [], cfg, season }) {
  const ids = players.map((p) => p.id);
  const n = ids.length;
  const finalWeek = finalWeekFor(n, cfg);
  const rule = Object.fromEntries(rulings.map((r) => [r.key, r.winner]));
  const weeks = Object.keys(scores).map(Number).filter((w) => w >= 1 && w <= finalWeek).sort((a, b) => a - b);

  const tokens = [];          // { week, holder, status: held | active | spent | expired, from? }
  const had = new Set();      // anyone who has EVER held a token (rule iv.4)
  const eliminated = [];      // { id, week, how: low | duel | final, score?, scores? }
  const log = [];             // plain-English history, one line per event
  const ties = [];            // { key, week, ids, context } waiting on a tie-break
  const choices = [];         // { week, challenged, challengers } rule (iii): that team picks one
  let active = new Set(ids);
  let champion = null, runnerUp = null, blockedAt = null;

  const nm = (id) => (players.find((p) => p.id === id) || { name: id }).name;
  const tokOf = (id) => tokens.find((t) => t.holder === id && (t.status === 'held' || t.status === 'active'));
  const pts = (w, id) => (scores[w] && typeof scores[w][id] === 'number' ? scores[w][id] : null);
  // highest (dir -1) or lowest (dir 1) of a list; an exact tie needs a ruling
  function pick(w, list, dir, key, context) {
    const sorted = list.filter((id) => pts(w, id) != null).sort((a, b) => dir * (pts(w, a) - pts(w, b)));
    if (!sorted.length) return null;
    const top = sorted.filter((id) => pts(w, id) === pts(w, sorted[0]));
    if (top.length === 1) return sorted[0];
    // a ruling names the Rock Paper Scissors WINNER. For a high score / duel / final that's the
    // one picked; for a low score the winner stays in and the other one goes home.
    const rw = rule[key];
    if (rw && top.includes(rw) && (dir === -1 || top.length === 2)) {
      const chosen = dir === -1 ? rw : top.find((id) => id !== rw);
      log.push({ week: w, text: `${context}: ${top.map(nm).join(' and ')} tied at ${pts(w, top[0]).toFixed(2)}. ${nm(rw)} won the tie-break` });
      return chosen;
    }
    ties.push({ key, week: w, ids: top, context });
    return undefined; // undefined = waiting on a ruling
  }
  const expire = (w) => tokens.forEach((t) => { if (t.status === 'held') { t.status = 'expired'; log.push({ week: w, text: `${nm(t.holder)}'s token expires (final three)` }); } });

  for (const w of weeks) {
    if (blockedAt) break;
    if (w <= cfg.earnWeeks) {
      // rule (i): weekly high score among teams that have never held a token
      const key = `token-${w}`;
      const who = pick(w, ids.filter((id) => !had.has(id)), -1, key, `Week ${w} token`);
      if (who === undefined) { blockedAt = w; break; }
      if (who) { tokens.push({ week: w, holder: who, status: 'held' }); had.add(who); log.push({ week: w, text: `${nm(who)} wins the Week ${w} Duel Token (${pts(w, who).toFixed(2)})` }); }
      continue;
    }
    if (w < cfg.elimStartWeek) continue;

    if (active.size === 2 || w >= finalWeek) {
      // the championship: no duels (rule vi)
      const [a, b] = [...active];
      const win = pick(w, [a, b], -1, `final-${w}`, 'Championship');
      if (win === undefined) { blockedAt = w; break; }
      if (!win) break;
      const lose = win === a ? b : a;
      champion = win; runnerUp = lose; active = new Set([win]);
      eliminated.push({ id: lose, week: w, how: 'final', scores: { [win]: pts(w, win), [lose]: pts(w, lose) } });
      log.push({ week: w, text: `${nm(win)} beats ${nm(lose)} ${pts(w, win).toFixed(2)}-${pts(w, lose).toFixed(2)} and wins Squid Game` });
      break;
    }

    // rule (iii): two challengers on one team wait for that team to choose
    const wk = duels.filter((x) => x.week === w && !x.declined);
    const clash = wk.find((d) => wk.filter((e) => e.challenged === d.challenged).length > 1);
    if (clash) { choices.push({ week: w, challenged: clash.challenged, challengers: wk.filter((e) => e.challenged === clash.challenged).map((e) => e.challenger) }); blockedAt = w; break; }
    // rule (iv): settle this week's duels first
    for (const d of wk) {
      const t = tokOf(d.challenger);
      if (!t) { log.push({ week: w, text: `Duel ${nm(d.challenger)} vs ${nm(d.challenged)} ignored: no live token` }); continue; }
      if (!active.has(d.challenged) || active.has(d.challenger)) { log.push({ week: w, text: `Duel ${nm(d.challenger)} vs ${nm(d.challenged)} ignored: not a valid pairing` }); continue; }
      const win = pick(w, [d.challenger, d.challenged], -1, `duel-${w}-${d.challenger}`, `Duel ${nm(d.challenger)} vs ${nm(d.challenged)}`);
      if (win === undefined) { blockedAt = w; break; }
      t.status = 'spent';
      const c = d.challenger, x = d.challenged, sc = pts(w, c), sx = pts(w, x);
      if (win === c) {
        active.delete(x); active.add(c);
        const back = eliminated.findIndex((e) => e.id === c); if (back >= 0) eliminated.splice(back, 1);
        eliminated.push({ id: x, week: w, how: 'duel', score: sx, by: c });
        log.push({ week: w, text: `Duel: ${nm(c)} ${sc.toFixed(2)} beats ${nm(x)} ${sx.toFixed(2)}. ${nm(c)} is back in, ${nm(x)} is out` });
      } else {
        const e = eliminated.find((e) => e.id === c); if (e) Object.assign(e, { final: true, how: 'duel', week: w, score: sc, by: x });
        let tx = 'the token is removed from play';
        if (!had.has(x)) { tokens.push({ week: t.week, holder: x, status: 'held', from: c }); had.add(x); tx = `the token passes to ${nm(x)}`; }
        log.push({ week: w, text: `Duel: ${nm(x)} ${sx.toFixed(2)} beats ${nm(c)} ${sc.toFixed(2)}. ${nm(c)} is done; ${tx}` });
      }
    }
    if (blockedAt) break;

    // rule (v): then the lowest active score goes home (a commissioner override wins)
    const forced = rule[`out-${w}`];
    const lo = forced && active.has(forced) ? forced : pick(w, [...active], 1, `low-${w}`, `Week ${w} low score`);
    if (lo === undefined) { blockedAt = w; break; }
    if (!lo) continue;
    active.delete(lo);
    eliminated.push({ id: lo, week: w, how: forced ? 'commish' : 'low', score: pts(w, lo) });
    log.push({ week: w, text: `${nm(lo)} is out${forced ? ' (commissioner ruling)' : ` with the low score, ${pts(w, lo).toFixed(2)}`}` });
    if (active.size <= 3) expire(w);
  }

  // who owes a pick: eliminated while holding a live token, tokens still alive, no duel entered yet
  const lastWeek = weeks.length ? weeks[weeks.length - 1] : 0;
  const picks = [];
  if (!champion && !blockedAt && active.size > 3) {
    for (const t of tokens.filter((t) => t.status === 'held')) {
      const out = eliminated.find((e) => e.id === t.holder && !e.final);
      if (!out) continue;
      const forWeek = out.week + 1;
      const d = duels.find((x) => x.week === forWeek && x.challenger === t.holder && !x.declined);
      if (d) { t.status = 'active'; continue; }
      // picked a team that took someone else's challenge (rule iii): pick again, someone else
      const turnedDown = new Set(duels.filter((x) => x.week === forWeek && x.challenger === t.holder && x.declined).map((x) => x.challenged));
      picks.push({ challenger: t.holder, forWeek, turnedDown: [...turnedDown], options: [...active].filter((id) => !turnedDown.has(id)) });
    }
  }
  const upcoming = duels.filter((d) => d.week > lastWeek && !d.declined);
  upcoming.forEach((d) => { const t = tokOf(d.challenger); if (t) t.status = 'active'; });
  // the coming week: two challengers on one team, not settled yet
  for (const d of upcoming) {
    const same = upcoming.filter((e) => e.week === d.week && e.challenged === d.challenged);
    if (same.length > 1 && !choices.some((c) => c.week === d.week && c.challenged === d.challenged)) choices.push({ week: d.week, challenged: d.challenged, challengers: same.map((e) => e.challenger) });
  }

  return {
    season, finalWeek, players, tokens, eliminated, active: [...active], champion, runnerUp,
    lastWeek, picks, ties, choices, blockedAt, log, duels: upcoming,
  };
}

// The state the Squid board (the Wix board's code) draws: settled history + this week's duel.
export function boardState(run, { week, prize, cfg }) {
  const d = run.duels.find((x) => x.week === week) || null;
  return {
    season: run.season, week, finalWeek: run.finalWeek, prize, players: run.players,
    tokens: Object.values(Object.fromEntries(run.tokens.map((t) => [t.week, { week: t.week, holder: t.holder, status: t.status }]))),
    eliminated: run.eliminated.map((e) => ({ id: e.id, week: e.week, how: e.how === 'commish' ? 'low' : e.how, ...(e.scores ? { scores: e.scores } : {}) })),
    duel: d ? { week: d.week, challenger: d.challenger, challenged: d.challenged } : null,
    duels: run.duels.filter((x) => x.week === week),
    earnWeeks: cfg.earnWeeks, elimStartWeek: cfg.elimStartWeek,
    pointsPerPlayer: 11, sdPerPlayer: 7,
  };
}

// weekly scores for one season from history/matchups.json, regular season only
export function scoresFromHistory(games, season) {
  const out = {};
  for (const g of games) {
    if (g.season !== season || (g.type && g.type !== 'regular')) continue;
    for (const k of ['a', 'b']) (out[g.week] ||= {})[g[k].manager] = g[k].points;
  }
  return out;
}
