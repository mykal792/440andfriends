// Who watched a press conference (migration 090). heard() saves what a member has really listened to, in twentieths, so skipping
// ahead doesn't count; watched() draws the roll call. Members see who pressed play; how much they heard is only for the commish, who can
// also keep the whole list to himself (the link under it). Used by press-room.js.
import { sb } from './supabase.js';
import { pFace, pName } from './profile-link.js';

const N = 20, ALL = 19; // twentieths; this many = all of it
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// one per press conference on the page: call .at(t) while the sound is running, .play() when it starts
export function heard(id, dur) {
  const got = new Array(N).fill(0), part = dur / N; let bits = 0, last = null;
  const save = () => sb.rpc('press_watch', { conf: id, heard: bits }).then(() => {}, () => {});
  return {
    play() { last = null; save(); },
    at(t) {
      const d = last === null ? 0 : t - last, i = Math.min(N - 1, Math.floor(t / part)); last = t;
      if (d <= 0 || d > 2.5) return; // a jump, not listening
      got[i] += d; if (!(bits & (1 << i)) && got[i] >= part * .4) { bits |= 1 << i; save(); }
    },
  };
}

const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const much = (r) => (r.heard >= ALL ? 'All of it' : r.heard ? `${r.heard * 5}%` : 'Just started');
const KEY = 'press-rollcall'; // "private" = only the commish sees the list
let turn = 0;
export async function watched(el, p, names, boss) {
  const mine = ++turn, [{ data, error }, set] = await Promise.all([sb.rpc('press_watched', { conf: p.id }), boss ? sb.from('league_settings').select('value').eq('key', KEY).maybeSingle() : {}]);
  if (mine !== turn) return;
  el.hidden = !!error || !data?.length; if (el.hidden) return;
  const on = data.filter((r) => r.started_at).length, hid = set.data?.value === 'private';
  const one = (k, no, word) => `<li class="${no ? 'no' : ''}">${pFace(k, `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy">`)}<b class="pr-d">${pName(k, esc(names[k] || k))}</b><span>${word}</span></li>`;
  el.innerHTML = `<h2 class="pr-d">Roll call</h2><ul data-even="76">${one(p.member_key, false, 'Speaker')}${data.map((r) => one(r.member_key, !r.started_at, r.started_at ? (boss ? much(r) : day(r.started_at)) : r.opened_at ? 'Opened it' : 'Not yet')).join('')}</ul>
    <p class="pw-n">${on ? `${on} of ${data.length} pressed play.` : 'Nobody has pressed play yet.'}${boss ? ` ${hid ? 'Only you can see this list.' : 'The league sees who pressed play. Only you see how much they heard.'}</p><button class="pr-lnk pw-b">${hid ? 'Show it to the league' : 'Make it only for me'}</button>` : '</p>'}`;
  const b = el.querySelector('.pw-b'); if (b) b.onclick = async () => {
    b.disabled = true; const { error: bad } = await sb.rpc('set_league_setting', { k: KEY, val: hid ? 'league' : 'private' });
    if (bad) { b.disabled = false; b.textContent = 'That didn’t save. Try again.'; } else watched(el, p, names, boss);
  };
}
