// The game on the TV at The Stoop (stoop.js): scores for any NFL, college, NBA, NHL or MLB game.
// Where from: ESPN's public scoreboard (site.api.espn.com), the one their own site reads. No key, any page may read it. It isn't an official
// service, so it can change or go away: then the TV says "No signal" and nothing else on the page minds. Read by each guy's own browser,
// never by our data scripts (ESPN turns servers away).
// Leagues: STOOP.leagues in src/data/league.js.
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/';
const num = (v) => (v == null || v === '' ? null : +v);
const hex = (c) => (/^[0-9a-f]{6}$/i.test(c || '') ? '#' + c : '#6f6f6c');

async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('ESPN ' + r.status);
  return r.json();
}

// ESPN's event -> what we show
export function readGame(e, lg) {
  const c = e?.competitions?.[0]; if (!c) return null;
  const st = c.status || e.status || {}, t = st.type || {}, s = c.situation || {};
  const team = (side) => {
    const x = c.competitors?.find((k) => k.homeAway === side); if (!x) return null;
    const rank = x.curatedRank?.current;
    return { id: x.team?.id, abbr: x.team?.abbreviation || (x.team?.shortDisplayName || '?').slice(0, 4).toUpperCase(), name: x.team?.shortDisplayName || x.team?.displayName || '?',
      full: x.team?.displayName || '', color: hex(x.team?.color), score: num(x.score) ?? 0, rank: rank > 0 && rank < 26 ? rank : null,
      rec: x.records?.[0]?.summary || '', win: !!x.winner, lines: (x.linescores || []).map((l) => l.displayValue ?? l.value) };
  };
  const away = team('away'), home = team('home'); if (!away || !home) return null;
  const ball = s.possession && /fb|nfl/.test(lg) ? (s.possession === home.id ? 'home' : s.possession === away.id ? 'away' : '') : '';
  let sit = s.downDistanceText || s.shortDownDistanceText || '';
  if (lg === 'mlb' && s.outs != null) {
    const on = [s.onFirst && '1st', s.onSecond && '2nd', s.onThird && '3rd'].filter(Boolean);
    sit = `${s.outs} out${s.outs === 1 ? '' : 's'}, ${on.length === 3 ? 'bases loaded' : on.length ? `runner${on.length > 1 ? 's' : ''} on ${on.join(' and ')}` : 'nobody on'}`;
  }
  return { id: String(e.id), lg, at: Date.parse(e.date || c.date) || 0, state: t.state || 'pre', done: !!t.completed, detail: t.shortDetail || t.detail || '',
    clock: st.displayClock || '', period: st.period || 0, tbd: !!c.timeValid === false && t.state === 'pre',
    away, home, ball, sit, red: !!s.isRedZone, last: s.lastPlay?.text || '', tv: c.broadcasts?.flatMap((b) => b.names || []).slice(0, 2).join(', ') || c.broadcast || '',
    note: c.notes?.[0]?.headline || '', where: c.venue?.fullName || '' };
}

const order = { in: 0, pre: 1, post: 2 };
export async function listGames(lg) {
  const j = await get(`${SITE}${lg.path}/scoreboard${lg.all ? '?' + lg.all : ''}`);
  return (j.events || []).map((e) => readGame(e, lg.key)).filter(Boolean)
    .sort((a, b) => (order[a.state] ?? 1) - (order[b.state] ?? 1) || (a.state === 'post' ? b.at - a.at : a.at - b.at));
}
export async function oneGame(lg, id) {
  const j = await get(`${SITE}${lg.path}/scoreboard/${encodeURIComponent(id)}`);
  const g = readGame(j.events?.[0] || j, lg.key);
  if (!g) throw new Error('no game');
  return g;
}

const day = (t) => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const hour = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export function when(g) {
  if (g.state !== 'pre') return g.detail;
  if (/postponed|canceled|cancelled|delayed/i.test(g.detail)) return g.detail;
  const today = new Date(g.at).toDateString() === new Date().toDateString();
  return g.tbd ? `${day(g.at)}, time TBD` : `${today ? 'Today' : day(g.at)}, ${hour(g.at)}`;
}
export const finds = (g, q) => { const t = `${g.away.full} ${g.away.name} ${g.away.abbr} ${g.home.full} ${g.home.name} ${g.home.abbr}`.toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => t.includes(w)); };
