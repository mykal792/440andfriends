// The league's published dues + payouts: ONE source for the Payouts pop-up and the Constitution.
// The commish publishes them from Settings > Commissioner > Dues calculator (src/lib/dues-calc.js);
// they are saved in Supabase league_settings under 'payouts' (set_league_setting, commish only):
//   { season, teams, dues, playoffs: [1st, 2nd, 3rd], bonus: { amt, weeks }, high: { amt, weeks },
//     dot: { amt, weeks }, squid, tg: [1st, 2nd], published_at }
// `season` = the first season they apply to. Until that season starts (season.json), the pop-up keeps
// showing this season's amounts from 440-data. No row = nothing published: callers keep their defaults.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';
import { DOT_POT } from '../data/league.js';

export const PAYOUT_KEY = 'payouts';

// the profile money colors, so a part of the money wears the same color everywhere
export const MONEY_COLORS = { playoffs: '#2eb57b', bonus: '#ed402e', high: '#0c9bd7', dot: '#f6c835', squid: '#fb287e', tg: '#f4862c' };

const ok = (p) => p && Array.isArray(p.playoffs) && p.playoffs.length === 3 && p.teams > 0 ? p : null;

// build time: straight from Supabase's REST API (public, read-only); any trouble = null
let built = null;
export function fetchPayouts() { return (built ??= fetchOnce()); }
async function fetchOnce() {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/league_settings?key=eq.${PAYOUT_KEY}&select=value`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` }, signal: ctl.signal,
    });
    clearTimeout(t);
    if (!r.ok) return null;
    return ok((await r.json())[0]?.value);
  } catch { return null; }
}

// browser: the same, through the site's Supabase client
export async function loadPayouts(sb) {
  try {
    const { data, error } = await sb.from('league_settings').select('value').eq('key', PAYOUT_KEY).maybeSingle();
    return error ? null : ok(data?.value);
  } catch { return null; }
}

// what each pot comes to over a season
export function potTotals(p, positions = DOT_POT.positions.length) {
  return {
    playoffs: p.playoffs.reduce((a, b) => a + b, 0),
    bonus: p.bonus.amt * p.bonus.weeks,
    high: p.high.amt * p.high.weeks,
    dot: p.dot.amt * positions * p.dot.weeks,
    squid: p.squid,
    tg: p.tg[0] + p.tg[1],
  };
}

// the dues bar's parts (the Constitution's DUES shape: { k, amt, c }), biggest pot first
const NAMES = { playoffs: 'Playoffs', bonus: 'Weekly Bonus', dot: 'Dot Pot', high: 'High Score', squid: 'Squid Game', tg: 'Thanksgiving DK' };
export function duesParts(p) {
  const t = potTotals(p);
  return Object.keys(NAMES).map((k) => ({ key: k, k: NAMES[k], amt: t[k], c: MONEY_COLORS[k] })).filter((x) => x.amt > 0);
}
