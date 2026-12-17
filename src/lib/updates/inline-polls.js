// Picks built into a weekly update (.html): a slot like
// <div data-poll="N" data-poll-q="Question?" data-poll-opts="A|B" [data-poll-members="a|b"]
//   [data-poll-closes="2026-12-06T13:00:00-05:00"] [data-poll-results="voters|everyone"]>
// becomes a poll (polls.in_update, migration 008) when the update is published, from the Updates
// composer or from the commish's inbox. `keys` = member keys allowed as answer faces.
export function slotsOf(html, keys = []) {
  if (!/data-poll-q/.test(html || '')) return [];
  const d = new DOMParser().parseFromString(html, 'text/html');
  return [...d.querySelectorAll('[data-poll][data-poll-q]')].map((el) => {
    const opts = (el.dataset.pollOpts || '').split('|').map((x) => x.trim()).filter(Boolean);
    const mem = (el.dataset.pollMembers || '').split('|').map((x) => x.trim().toLowerCase());
    const closes = el.dataset.pollCloses && !isNaN(Date.parse(el.dataset.pollCloses)) ? new Date(el.dataset.pollCloses).toISOString() : null;
    return { n: +el.dataset.poll, question: el.dataset.pollQ.trim(), closes, results: el.dataset.pollResults === 'everyone' ? 'everyone' : 'voters',
      opts: opts.map((label, i) => ({ label, member_key: keys.includes(mem[i]) ? mem[i] : null })) };
  }).filter((x) => Number.isInteger(x.n) && x.question && x.opts.length >= 2);
}

// makes the polls a published update's slots ask for (skips any position already made); returns how many
export async function savePolls(sb, postId, html, keys = []) {
  const slots = slotsOf(html, keys); if (!slots.length) return 0;
  const { data: have } = await sb.from('polls').select('position').eq('post_id', postId).eq('in_update', true);
  const taken = new Set((have || []).map((x) => x.position));
  let made = 0;
  for (const s of slots) {
    if (taken.has(s.n)) continue;
    const { data, error } = await sb.from('polls').insert({ post_id: postId, position: s.n, question: s.question, results: s.results, show_who: true, closes_at: s.closes, notify: false, in_update: true }).select('id').single();
    if (error) throw error;
    const r = await sb.from('poll_options').insert(s.opts.map((o, i) => ({ poll_id: data.id, position: i, label: o.label, member_key: o.member_key })));
    if (r.error) throw r.error;
    made++;
  }
  return made;
}
