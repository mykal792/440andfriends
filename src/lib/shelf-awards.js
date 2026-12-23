// What each member may put on his trophy shelf, worked out at build time (shared by the Shelf lab and the profile's
// SHELF drawer). Returns { awards: { key: [[kind, year, kept?], ...] }, rivalList: [{ key, trophy, name }] }.
import pastBank from '../data/live/past-bank.json';
import medals from '../data/live/medals.json';
import matchups from '../data/live/matchups.json';
import seasons from '../data/live/seasons.json';
import scoreboard from '../data/live/scoreboard.json';
import { DATA_URL as D } from '../data/pages.js';
import { PLATE, SQUID } from '../data/league.js';
import { runSquid, scoresFromHistory } from './squid-engine.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

let memo = null;
export function shelfAwards() { return (memo = memo || build()); }
async function build() {
  // What each member may put on his shelf (owner): only what he won. Cups for 1st/2nd/3rd (past-bank playoff rows),
  // a DraftKings trophy per DraftKings Challenge win, a Big Dot medal per season medal (medals.json, the commish's
  // calls included). [kind, year]: kind = 1st | 2nd | 3rd | dk | plate | QB | RB | WR | TE. The builder turns each into a piece.
  const PLACE = { '1st Place': '1st', '2nd Place': '2nd', '3rd Place': '3rd' };
  const awards = {};
  const add = (k, a) => { (awards[k] = awards[k] || []).push(a); };
  for (const [k, yrs] of Object.entries(pastBank)) for (const [y, s] of Object.entries(yrs)) for (const e of s.list || []) {
    if (e.t === 'playoff' && PLACE[e.l]) add(k, [PLACE[e.l], +y]);
    if (e.t === 'dk') add(k, ['dk', +y]);
  }
  // The Plate (owner): last place in the regular season (fewest wins, ties half, then fewest points for), given out
  // once every team has played its last regular-season game (no waiting for the playoffs).
  // Only that member gets it, so nobody hangs someone else's plate.
  // From PLATE.from on (it started in 2020).
  if (PLATE.on) for (const x of seasons.seasons || []) if (x.teams?.length && x.season >= PLATE.from && regularDone(x)) {
    const t = x.teams.slice().sort((a, b) => (a.wins + a.ties / 2) - (b.wins + b.ties / 2) || a.points_for - b.points_for)[0];
    if (t?.manager) add(t.manager, ['plate', x.season]);
  }
  for (const [y, pos] of Object.entries(medals.seasons || {})) for (const [p, m] of Object.entries(pos)) if (m?.manager) add(m.manager, [p, +y]);
  // Traveling trophies (owner: they change hands): only the CURRENT holder has them. The Squid Game belt = the latest
  // season's Squid winner (past-bank 'squid' rows); a rivalry trophy = whoever won the last Rivalry Week game of that pair
  // (440-data rivalry/rivalries.json + history/matchups.json, same rule as the profile's RIVALRY drawer).
  // A third value = 1 when he already held it the year before (he kept it: "You held on to the belt"), 2 when he held it
  // some earlier year but not last year (he won it back), 0 = a first win.
  const sqs = Object.entries(pastBank).flatMap(([k, yrs]) => Object.entries(yrs).filter(([, s]) => (s.list || []).some((e) => e.t === 'squid')).map(([y]) => [k, +y])).sort((a, b) => b[1] - a[1]);
  // the season going on: once its Squid Game has a champion (worked out by the engine from the scores + the duels and
  // rulings in Supabase, same as the Squid page), he holds the belt before the profiles' bank lists the prize.
  const now = SQUID?.on === false ? null : await squidNow(sqs[0]?.[1]);
  const how = (who, last, older) => (last === who ? 1 : older.includes(who) ? 2 : 0);
  if (now) add(now.key, ['squid', now.year, how(now.key, sqs[0]?.[0], sqs.slice(1).map((x) => x[0]))]);
  else if (sqs[0]) add(sqs[0][0], ['squid', sqs[0][1], how(sqs[0][0], sqs[1]?.[0], sqs.slice(2).map((x) => x[0]))]);
  const getJ = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const rivals = (await getJ(D + 'rivalry/rivalries.json')) || (await getJ('https://raw.githubusercontent.com/mykal792/440-data/main/docs/rivalry/rivalries.json'));
  const rivalList = [];
  for (const r of rivals?.rivalries || []) {
    const [m1, m2] = r.members;
    const pair = (a, b) => [a, b].sort().join() === [m1, m2].sort().join();
    const gs = (matchups.games || []).filter((x) => x.season >= rivals.start && x.week === rivals.week && pair(x.a.manager, x.b.manager) && x.winner_manager)
      .sort((x, y) => x.season - y.season).map((x) => ({ season: x.season, winner_manager: x.winner_manager }));
    // given out right after Rivalry Week (owner): once the live board says this week's game is FINAL, before the history
    // pull has it (that waits for Yahoo to roll the week over)
    const live = scoreboard?.week === rivals.week && scoreboard.status === 'final' && (scoreboard.matchups || []).find((m) => pair(m.home?.face, m.away?.face));
    const yr = Math.max(...(matchups.games || []).map((x) => x.season));
    if (live && live.home.score !== live.away.score && !gs.some((x) => x.season === yr)) gs.push({ season: yr, winner_manager: live.home.score > live.away.score ? live.home.face : live.away.face });
    const g = gs[gs.length - 1], before = gs[gs.length - 2];
    rivalList.push({ key: r.key, trophy: r.trophy, name: r.name });
    if (g) add(g.winner_manager, ['rv:' + r.key, g.season, how(g.winner_manager, before?.winner_manager, gs.slice(0, -2).map((x) => x.winner_manager))]);
  }
  for (const k in awards) if (!(k in pastBank)) delete awards[k];   // left the league (no profile)
  return { awards, rivalList };
}

// is a season's regular season over? (every team has a result for every regular-season week)
const regularDone = (x) => x.finished || (x.regular_weeks > 0 && x.teams.every((t) => t.wins + t.losses + t.ties >= x.regular_weeks));

// The same awards as a flat list for the "new trophy shelf item" bell notices: /shelf-awards.json (src/pages), which the
// database reads every 10 minutes (migration 074) and bells the member about anything it hasn't seen. k = member,
// a = the award's own id (kind:year), t = the notice. A plate with no drawing in the kit yet is left out until it has one.
const NEWS = {
  '1st': (y) => `You won the ${y} championship. Your trophy is ready for your shelf.`,
  '2nd': (y) => `Second place in ${y}. Your silver trophy is ready for your shelf.`,
  '3rd': (y) => `Third place in ${y}. Your bronze trophy is ready for your shelf.`,
  dk: (y) => `You won the ${y} DraftKings Challenge. Your trophy is ready for your shelf.`,
  plate: (y) => `You finished last in ${y}. The Plate is ready to hang on your shelf.`,
  squid: (y) => `You won the ${y} Squid Game. The belt is ready for your shelf.`,
};
export const awardId = ([k, y]) => k + ':' + y;
export async function shelfNews() {
  const { awards, rivalList } = await shelfAwards();
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const kit = (await get(D + 'shelf-kit/kit.json')) || (await get('https://raw.githubusercontent.com/mykal792/440-data/main/docs/shelf-kit/kit.json'));
  const has = new Set((kit?.items || []).map((it) => it.id));
  const line = ([k, y]) => {
    if (NEWS[k]) return NEWS[k](y);
    if (k.startsWith('rv:')) { const r = rivalList.find((x) => 'rv:' + x.key === k); return `You won ${r?.name || 'your rivalry'} in ${y}. ${/^the /i.test(r?.trophy || 'the ') ? r?.trophy || 'The trophy' : 'The ' + r.trophy} is ready for your shelf.`; }
    return `Top ${k} of ${y}. Your Big Dot medal is ready for your shelf.`;
  };
  return Object.keys(awards).sort().flatMap((key) => awards[key]
    .filter((a) => a[0] !== 'plate' || has.has('plate-' + a[1]))
    .map((a) => ({ k: key, a: awardId(a), t: line(a) })));
}

// this season's Squid Game champion { year, key }, if it is decided and newer than the last belt in the bank (else null)
export async function squidNow(lastYear) {
  try {
    const games = matchups.games || [];
    const season = Math.max(...games.map((g) => g.season));
    if (!(season > (lastYear || 0))) return null;
    const scores = scoresFromHistory(games, season);
    if (!scores[1]) return null;
    const players = Object.keys(scores[1]).sort().map((id) => ({ id, name: id }));
    const H = { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY };
    const get = (t, q) => fetch(`${SUPABASE_URL}/rest/v1/${t}?season=eq.${season}&select=${q}`, { headers: H }).then((r) => (r.ok ? r.json() : null));
    const [duels, rulings] = await Promise.all([get('squid_duels', 'week,challenger,challenged,declined'), get('squid_rulings', 'key,winner')]);
    if (!duels || !rulings) return null;   // can't see the duels: keep the bank's holder
    const key = runSquid({ players, scores, duels, rulings, cfg: SQUID, season }).champion;
    return key ? { year: season, key } : null;
  } catch { return null; }
}
