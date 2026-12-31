// Beer pong matches going on right now, for the Stoop (same shape as washers-live.js). Members only, reads pong_matches (migration 103).
//   const stop = liveMatches((list) => ...)   each: { id, sides: [[keys], [keys]], score: [cups left in front of a, of b], ot, due, over: null | 0 | 1, url }
//   const { id, url } = await startMatch(key)   the signed-in member challenges him and shoots first; one already going between the two is what comes back
import { sb } from './supabase.js';
const FRESH = 10 * 60e3, LINGER = 20e3, BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, ''), url = (id) => `${BASE}/pong/#m-${id}`, COLS = 'id, a, a2, b, b2, na, nb, ot, due, status, winner, last_at, ended_at';
export function liveMatches(cb) {
  let rows = [], was = '', end = 0, stopped = false; const t = (d) => Date.parse(d) || 0;
  const tell = () => {
    clearTimeout(end); if (stopped) return; const now = Date.now(), dies = (m) => (m.status === 'live' ? t(m.last_at) + FRESH : t(m.ended_at) + LINGER);
    rows = rows.filter((m) => m.status !== 'forfeit' && dies(m) > now).sort((a, b) => t(b.last_at) - t(a.last_at));
    const list = rows.map((m) => ({ id: m.id, sides: [[m.a, m.a2].filter(Boolean), [m.b, m.b2].filter(Boolean)], score: [m.na, m.nb], ot: m.ot > 0, due: m.due, over: m.winner ? +(m.winner === 'b') : null, url: url(m.id) })), is = JSON.stringify(list);
    if (is !== was) { was = is; cb(list); } if (rows.length) end = setTimeout(tell, Math.max(500, Math.min(...rows.map(dies)) - now + 50));
  };
  const load = async () => { const { data } = await sb.from('pong_matches').select(COLS).gt('last_at', new Date(Date.now() - FRESH).toISOString()).limit(20); if (data) { rows = data; tell(); } };
  const ch = sb.channel('pong-live-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'pong_matches' }, ({ eventType, new: n, old }) => {
    if (eventType !== 'DELETE' && (!n?.last_at || !n.status || !n.a)) return load(); rows = rows.filter((m) => m.id !== (n?.id ?? old?.id)); if (eventType !== 'DELETE') rows.push(n); tell();
  }).subscribe((s) => { if (s === 'SUBSCRIBED') load(); });
  const back = () => { if (!document.hidden) load(); }; document.addEventListener('visibilitychange', back); cb([]); was = '[]'; load();
  return () => { stopped = true; clearTimeout(end); document.removeEventListener('visibilitychange', back); sb.removeChannel(ch); };
}
export async function startMatch(opp) {
  const { data, error } = await sb.rpc('pong_challenge', { opp }); if (error || !data?.id) throw new Error(error?.message || 'No signal. Try again.');
  return { id: data.id, url: url(data.id) };
}
