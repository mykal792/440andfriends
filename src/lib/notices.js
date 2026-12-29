// One notice, three places (owner, Dec 2026): the bell, the bar on the home page and the count on a menu tile. All three go by whether the
// notice in `notifications` has been read, so opening the thing from any of them clears it in the others. Header.astro does the marking.
import { sb } from './supabase.js';

// my unread notices, all kinds, even ones the bell's settings hide; null = couldn't ask
export async function unread(key) {
  if (!key) return [];
  const { data, error } = await sb.from('notifications').select('id, kind, post_id, poll_id, rps_match, link, body').eq('member_key', key).is('read_at', null).order('id', { ascending: false }).limit(300);
  return error ? null : data;
}
// opened({ rps: match id } | { poll: id } | { press: id } | { poker: true } | { inbox: true }): opened somewhere that has no address of its own
export const opened = (what) => window.dispatchEvent(new CustomEvent('s4-opened', { detail: what }));
// notices were read or cleared, here or on another device: the tiles recount and the home bar redraws
let t = 0;
export const tell = () => { clearTimeout(t); t = setTimeout(() => window.dispatchEvent(new CustomEvent('s4-notices')), 120); };
