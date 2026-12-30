// Washers matches going on right now, for any other page (the Stoop shows the score in the yard; owner, Dec 2026). Members only, reads washer_matches (migration 100).
//   const stop = liveMatches((list) => ...)   now and on every change. Each: { id, sides: [[keys], [keys]], score: [a, b], ot, to, due, over, url }
//       ot = in overtime (score is then the overtime score), due = whose toss (null = over), over = null | 0 | 1 (which side won)
//       Listed: just started, or a toss in the last 10 minutes (FRESH); a finished one for 20 seconds more (LINGER).
//   const { id, url } = await startMatch(key)   the signed-in member challenges him and tosses first; one already going between the two is what comes back. Throws with words to show.
//   url = where the two play it. Anybody else who opens it watches.
import { sb } from './supabase.js';
import { OT } from './washers-core.js';
const FRESH = 10 * 60e3, LINGER = 20e3, BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, ''), url = (id) => `${BASE}/washers/#m-${id}`;
export function liveMatches(cb) {
  let rows = [], was = '', end = 0, stopped = false; const t = (d) => Date.parse(d) || 0;
  const tell = () => {
    clearTimeout(end); if (stopped) return; const now = Date.now(), dies = (m) => (m.status === 'live' ? t(m.last_at) + FRESH : t(m.ended_at) + LINGER);
    rows = rows.filter((m) => m.status !== 'forfeit' && dies(m) > now).sort((a, b) => t(b.last_at) - t(a.last_at));
    const list = rows.map((m) => ({ id: m.id, sides: [[m.a, m.a2].filter(Boolean), [m.b, m.b2].filter(Boolean)], score: m.oa == null ? [m.sa, m.sb] : [m.oa, m.ob], ot: m.oa != null, to: m.oa == null ? m.target : OT, due: m.due, over: m.winner ? +(m.winner === 'b') : null, url: url(m.id) }));
    const is = JSON.stringify(list); if (is !== was) { was = is; cb(list); }
    if (rows.length) end = setTimeout(tell, Math.max(500, Math.min(...rows.map(dies)) - now + 50));
  };
  const load = async () => { const { data } = await sb.from('washer_matches').select('*').gt('last_at', new Date(Date.now() - FRESH).toISOString()).limit(20); if (data) { rows = data; tell(); } };
  const ch = sb.channel('washers-live-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'washer_matches' }, ({ eventType, new: n, old }) => {
    if (eventType !== 'DELETE' && (!n?.last_at || !n.status || !n.a)) return load();                       // a row too big for the notice: ask for it
    rows = rows.filter((m) => m.id !== (n?.id ?? old?.id)); if (eventType !== 'DELETE') rows.push(n); tell();
  }).subscribe((s) => { if (s === 'SUBSCRIBED') load(); });
  const back = () => { if (!document.hidden) load(); }; document.addEventListener('visibilitychange', back); cb([]); was = '[]'; load();
  return () => { stopped = true; clearTimeout(end); document.removeEventListener('visibilitychange', back); sb.removeChannel(ch); };
}
export async function startMatch(opp) {
  const { data, error } = await sb.rpc('washer_challenge', { opp }); if (error || !data?.id) throw new Error(error?.message || 'No signal. Try again.');
  return { id: data.id, url: url(data.id) };
}
