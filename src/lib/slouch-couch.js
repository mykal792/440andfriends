// The slouch couch (owner, Dec 2026): for the guys who don't want to play but want to hang out, watch and talk. Their avatars sit on
// a couch in the corner of the poker room. Hopping on puts you on the voice call too; you're never dealt in, and poker_load only
// ever hands out your own cards, so the couch can't see anyone's hand before a showdown.
// Who's on it = Supabase Realtime presence (channel `card-couch`), nothing saved: close the page and you're off. Like voice, the page
// remembers you were on it (localStorage `pk-couch`, fresh 20 minutes), so a reload or a locked phone puts you back.
// Settings: POKER.couch in league.js (on:false = gone). Styles: slouch-couch.css. Pictures: /couch/<key>.svg.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WANT = 'pk-couch', FRESH = 20 * 60e3;

export function createCouch({ sb, me, onChange }) {
  let on = false, at = 0, up = false, beat = 0, who = [];
  const keep = () => { try { localStorage.setItem(WANT, JSON.stringify({ me, at: Date.now() })); } catch (e) {} };
  const wanted = () => { try { const w = JSON.parse(localStorage.getItem(WANT) || 'null'); return !!w && w.me === me && Date.now() - w.at < FRESH; } catch (e) { return false; } };
  const track = () => { if (on && up) ch.track({ at }).catch(() => {}); };
  const ch = sb.channel('card-couch', { config: { presence: { key: me } } });
  ch.on('presence', { event: 'sync' }, () => {
    // first on, first cushion
    who = Object.entries(ch.presenceState()).filter(([, m]) => m.length).map(([k, m]) => [k, Math.min(...m.map((x) => +x.at || 0))]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([k]) => k);
    onChange();
  }).subscribe((s) => { up = s === 'SUBSCRIBED'; track(); });
  function join() {
    if (on) return;
    on = true; at = Date.now(); keep(); clearInterval(beat); beat = setInterval(keep, 20000); track(); onChange();
  }
  function leave() {
    try { localStorage.removeItem(WANT); } catch (e) {}
    if (!on) return;
    on = false; clearInterval(beat); ch.untrack().catch(() => {}); onChange();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(track, 800); });
  // mine shows at once, before the presence comes round
  const list = () => (on ? (who.includes(me) ? who : [...who, me]) : who.filter((k) => k !== me));
  return { join, leave, wanted, list, get on() { return on; } };
}

// ---------------------------------------------------------------- the drawing: grows a cushion for every guy past three
const U = 58, ARM = 27, H = 112;
const LINE = 'stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
function art(n) {
  const W = ARM * 2 + U * n, x0 = ARM, x1 = W - ARM, I = [...Array(n).keys()];
  // back cushions, each slumped its own way
  const back = I.map((i) => { const a = x0 + i * U, b = a + U, s = [3, -2, 4, 0][i % 4];
    return `<path d="M${a} 86V${40 + s}q1-11 13-11q16 ${5 + (i % 2) * 3} 32 0q12 0 13 11V86z" fill="#f4862c" ${LINE}/><path d="M${a + 15} ${46 + s}q14 6 27 1" fill="none" stroke="#333" stroke-opacity=".28" stroke-width="2.4" stroke-linecap="round"/>`; }).join('');
  const seat = I.map((i) => { const a = x0 + i * U, b = a + U;
    return `<path d="M${a} 79q${U / 2} ${9 + (i % 2) * 3} ${U} 0V92q-${U / 2} ${6 + (i % 2) * 2}-${U} 0z" fill="#f79a4d" ${LINE}/>`; }).join('');
  const arm = (x, d) => `<path d="M${x} 104V64q0-13 ${d * 13}-13t${d * 13} 13V104z" fill="#f4862c" ${LINE}/><path d="M${x + d * 7} 66q${d * 1} -7 ${d * 7}-7" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round"/>`;
  return {
    W,
    back: `<svg class="sc-b" viewBox="0 0 ${W} ${H}" aria-hidden="true">${back}</svg>`,
    front: `<svg class="sc-f" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M12 104h9l-2 7h-6zM${W - 21} 104h9l-1 7h-6z" fill="#333" ${LINE}/>
      <path d="M${x0 - 4} 88H${x1 + 4}V105H${x0 - 4}z" fill="#d06f1f" ${LINE}/>${seat}${arm(1.5, 1)}${arm(W - 1.5, -1)}
      <path d="m${W - 21} 78 11-2 2 11-11 2z" fill="#8aebc1" stroke="#000" stroke-width="2" stroke-linejoin="round"/><path d="m${W - 19} 82 7-1.4M${W - 18.3} 86l7-1.4" stroke="#333" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  };
}
// people = keys in order; name(k); base = the site's address. `data-seat` + `.bj-face` = how table-talk.js finds a guy, so what he says
// pops up over his spot on the couch.
export function couchHtml(people, { name, base }) {
  const n = Math.max(3, people.length), d = art(n), pc = (v, of) => `${((v / of) * 100).toFixed(2)}%`;
  const guys = people.map((k, i) => {
    // one or two guys leave the middle for last (nobody sits right next to a guy on an empty couch)
    const s = people.length <= 2 && n === 3 ? [0, 2][i] : i;
    return `<span class="sc-g" data-seat="c${i}" data-k="${esc(k)}" title="${esc(name(k))}" style="left:${pc(ARM + U * s - 5, d.W)};width:${pc(U + 10, d.W)};top:${pc([8, 12, 6, 10][i % 4], H)}"><img class="bj-face" src="${base}/couch/${esc(k)}.svg" alt="${esc(name(k))}" draggable="false"></span>`;
  }).join('');
  return `<span class="sc-art" style="aspect-ratio:${d.W}/${H}">${d.back}${guys}${d.front}</span>`;
}
