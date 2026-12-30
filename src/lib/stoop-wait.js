// The Stoop as the waiting room for the poker table (owner, Dec 2026: "wait on the stoop until it's time for everyone to get into the poker room").
// A strip under the picture: poker tonight (when, who's in) > it's time > the table's open (who's there), with one button that takes you over.
// It reads the same table the home bar does (poker_load, poker_rsvps), nothing of its own is saved. When one guy goes, the others hear it right away
// (a message on The Stoop's own channel). On voice out here = on voice at the table: the Card Table call picks you up by itself (`cv-want`, poker-voice.js).
// The poker page's way out here: "Wait on the Stoop" (poker.js, schedCard + the bar while you're alone at the table).
import { nightUp } from './poker-night.js';
import { patchHtml } from './patch.js';

const MIN = 6e4, esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/></svg>';
const list = (l) => (l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.join(', ').replace(/, ([^,]*)$/, ' and $1'));
const until = (ms) => { const m = Math.ceil(ms / MIN); if (m < 60) return `in ${m} min`; const h = Math.floor(m / 60), r = m % 60; return h < 3 && r ? `in ${h} hr ${r} min` : `in ${Math.round(m / 60)} hour${m >= 90 ? 's' : ''}`; };

export function pokerWait({ el, sb, me, tid, base, name, going, demo }) {
  let S = demo?.S || null, IN = demo?.in || [], t = 0;
  function view() {
    const T = S?.table; if (!T) return null;
    const seats = (S.seats || []).map((s) => s.key), mine = seats.includes(me), them = seats.filter((k) => k !== me), at = Date.parse(T.next_at), left = at - Date.now();
    if (mine) return { live: them.length, t: them.length ? 'Your table is ready' : 'Your seat is saved', s: them.length ? `${list(them.map(name))} ${them.length > 1 ? 'are' : 'is'} at the table` : 'Nobody else at the poker table yet', b: 'Back to the table', go: 1 };
    if (them.length) return { live: 1, t: 'Poker\'s on', s: `${list(them.map(name))} ${them.length > 1 ? 'are' : 'is'} at the table`, b: 'Head to the table', go: 1 };
    if (!nightUp(T.next_at, 0) || left > 12 * 60 * MIN) return null;
    const who = [...IN].sort((a, b) => (b === me) - (a === me)), ins = who.length ? `${list(who.map((k) => (k === me ? 'You' : name(k))))} ${who.length > 1 || who[0] === me ? 'are' : 'is'} in` : '';
    if (left <= 0) return { live: 1, t: 'It\'s poker time', s: ins || 'Be the first one at the table', b: 'Open the table', go: 1 };
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return { t: `Poker at ${time}`, s: `Starts ${until(left)}${ins ? ` · ${ins}` : ''}`, ...(left < 10 * MIN ? { b: 'Open the table', go: 1 } : { b: who.includes(me) ? 'Who\'s coming' : 'RSVP', rsvp: 1 }) };
  }
  function draw() {
    const v = view(); el.hidden = !v; if (!v) return;
    el.classList.toggle('live', !!v.live);
    patchHtml(el, `<span class="yw-ic">${CHIP}</span><p><b>${esc(v.t)}</b><span>${esc(v.s)}</span></p>${v.rsvp ? `<a class="yd-b" href="${base}/poker/?live&rsvp">${esc(v.b)}</a>` : `<button class="yd-b${v.live ? ' mint' : ''}" data-w="go">${esc(v.b)}</button>`}`);
  }
  async function load() {
    clearTimeout(t);
    if (!demo && !document.hidden) {
      try { const { data, error } = await sb.rpc('poker_load', { tid }); if (error) throw error; S = data; } catch (e) { /* keep the last one */ }
      if (S?.table?.next_at && !S.seats?.length) { try { const { data } = await sb.rpc('poker_rsvps', { tid }); IN = (data?.rows || []).filter((r) => r.answer === 'in').map((r) => r.key); } catch (e) {} }
    }
    draw();
    const soon = S?.seats?.length || Math.abs(Date.parse(S?.table?.next_at) - Date.now()) < 20 * MIN;
    t = setTimeout(load, soon ? 15000 : 60000);
  }
  el.addEventListener('click', (e) => { if (e.target.closest('[data-w=go]')) going(`${base}/poker/?live`); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
  return { load, draw };
}
