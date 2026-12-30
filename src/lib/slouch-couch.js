// The slouch couch (owner, Dec 2026): for the guys who don't want to play but want to hang out, watch and talk. Their avatars sit on
// a couch in the corner of the room, one at the poker table and one at the blackjack table. Hopping on puts you on the voice call too; you're never dealt in, and poker_load only
// ever hands out your own cards, so the couch can't see anyone's hand before a showdown.
// Who's on it = Supabase Realtime presence (channel `card-couch`), nothing saved: close the page and you're off. Like voice, the page
// remembers you were on it (localStorage `pk-couch`, fresh 20 minutes), so a reload or a locked phone puts you back.
// One presence channel for both couches, each guy marked with the table he's at (`tbl`; none = poker, from pages opened before
// blackjack had one). He can only be on one: hop on the other table's and this one lets go of him, voice stays on (it's one call).
// Settings: POKER.couch + BLACKJACK.couch in league.js (on:false = gone). Styles: slouch-couch.css. Pictures: /couch/<key>.svg.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WANT = 'pk-couch', FRESH = 20 * 60e3;

export function createCouch({ sb, me, table = 'poker', onChange }) {
  const tbl = (m) => m.tbl || 'poker';
  let on = false, at = 0, up = false, beat = 0, who = [];
  const keep = () => { try { localStorage.setItem(WANT, JSON.stringify({ me, at: Date.now(), tbl: table })); } catch (e) {} };
  const wanted = () => { try { const w = JSON.parse(localStorage.getItem(WANT) || 'null'); return !!w && w.me === me && tbl(w) === table && Date.now() - w.at < FRESH; } catch (e) { return false; } };
  const track = () => { if (on && up) ch.track({ at, tbl: table }).catch(() => {}); };
  const ch = sb.channel('card-couch', { config: { presence: { key: me } } });
  ch.on('presence', { event: 'sync' }, () => {
    // he's on the couch he hopped on last; there, first on, first cushion
    const all = Object.entries(ch.presenceState()).filter(([, m]) => m.length).map(([k, m]) => [k, m, m.reduce((a, b) => ((+b.at || 0) > (+a.at || 0) ? b : a))]);
    const mine = all.find(([k]) => k === me)?.[2];
    if (on && mine && tbl(mine) !== table && +mine.at > at) { on = false; clearInterval(beat); ch.untrack().catch(() => {}); }      // hopped on the other table's
    who = all.filter(([, , last]) => tbl(last) === table).map(([k, m]) => [k, Math.min(...m.filter((x) => tbl(x) === table).map((x) => +x.at || 0))]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([k]) => k);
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
// The guys' old apartment couch (owner, Dec 2026): denim blue (light enough to stand out on the dark page) with little white dots, beat
// up, a tear with the stuffing coming out, a sticker on the arm. A cushion with a guy on it dips a little (a deep U looked
// like they were sinking in; owner) and laps over the bottom of his drawing, so there's never a gap under him.
const U = 58, ARM = 27, H = 112, G = 70;     // a spot, an arm, the height, how wide a guy is drawn
const LINE = 'stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const DENIM = '#5f8dc0', SEAT = '#74a1d2', BASE = '#4a74a5';
export const COUCH = { U, ARM, H, G };
// a rip: the stuffing, its ragged edge, two loose threads
export const tear = (x, y, r = 0, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-15 0l4-4 3.4 1.8 4-5 4.2 2.6 4-3.4 3.4 4 7 1-5 3.8-2.4 3.6-4.4-1.8-4.2 3.6-4-3.2-4.4 1.2z" fill="#f7ecd0" stroke="#000" stroke-width="2.2" stroke-linejoin="round"/><path d="M-6 .4q2.4-2.2 4.6 0t5-.6" fill="none" stroke="#c9ab6c" stroke-width="1.8" stroke-linecap="round"/></g>`;
export function art(n, id, on) {
  const W = ARM * 2 + U * n, x0 = ARM, x1 = W - ARM, I = [...Array(n).keys()];
  const dots = (k) => `<defs><pattern id="${id}${k}" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><circle cx="3" cy="3" r="1.3" fill="#fff"/><circle cx="9.5" cy="9.5" r="1.3" fill="#fff"/></pattern></defs>`;
  const svg = (k, body) => `<svg class="sc-${k}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${dots(k)}${body((d, fill) => `<path d="${d}" fill="${fill}"/><path d="${d}" fill="url(#${id}${k})" ${LINE}/>`)}</svg>`;
  return {
    W,
    back: svg('b', (part) => I.map((i) => { const a = x0 + i * U, b = a + U, s = [3, -2, 4, 0][i % 4];      // each one slumped its own way
      return part(`M${a} 90V${40 + s}q1-11 13-11q16 ${5 + (i % 2) * 3} 32 0q12 0 13 11V90z`, DENIM); }).join('')),
    front: svg('f', (part) => {
      const seat = I.map((i) => { const a = x0 + i * U, b = a + U;
        return on.includes(i)
          ? part(`M${a} 80q${U / 2} 10 ${U} 0V94q-${U / 2} 7-${U} 0z`, SEAT)
          : part(`M${a} 80q${U / 2} 3 ${U} 0V94q-${U / 2} 5-${U} 0z`, SEAT); }).join('');
      const arm = (x, d) => part(`M${x} 105V63q0-13 ${d * 13}-13t${d * 13} 13V105z`, DENIM);
      return `<path d="M12 104h9l-2 7h-6zM${W - 21} 104h9l-1 7h-6z" fill="#333" ${LINE}/>${part(`M${x0 - 4} 90H${x1 + 4}V105H${x0 - 4}z`, BASE)}${seat}${arm(1.5, 1)}${arm(W - 1.5, -1)}
      ${tear(14.6, 68, -56, .82)}${tear(x1 - U + 3, 95, 12, .85)}
      <path d="m${W - 21} 78 11-2 2 11-11 2z" fill="#8aebc1" stroke="#000" stroke-width="2" stroke-linejoin="round"/><path d="m${W - 19} 82 7-1.4M${W - 18.3} 86l7-1.4" stroke="#333" stroke-width="1.6" stroke-linecap="round"/>`; }),
  };
}
// people = keys in order; name(k); base = the site's address; id = one per spot on the page (the dots' pattern). `data-seat` + `.bj-face` =
// how table-talk.js finds a guy, so what he says pops up over his spot on the couch.
export function couchHtml(people, { name, base, id = 'scd' }) {
  const n = Math.max(3, people.length), pc = (v, of) => `${((v / of) * 100).toFixed(2)}%`;
  // one or two guys leave the middle for last (nobody sits right next to a guy on an empty couch)
  const spot = (i) => (people.length <= 2 && n === 3 ? [0, 2][i] : i), d = art(n, id, people.map((_, i) => spot(i)));
  const guys = people.map((k, i) => `<span class="sc-g" data-seat="c${i}" data-k="${esc(k)}" title="${esc(name(k))}" style="left:${pc(ARM + U * spot(i) + (U - G) / 2, d.W)};width:${pc(G, d.W)};top:${pc(15.5, H)}"><img class="bj-face" src="${base}/couch/${esc(k)}.svg" alt="${esc(name(k))}" draggable="false"></span>`).join('');
  return `<span class="sc-art" style="aspect-ratio:${d.W}/${H}">${d.back}${guys}${d.front}</span>`;
}

// what's in the couch's box at a table: the couch, who's on it, Hop on. you(k) = a name with "You" for yourself
export const couchBox = (list, { can, seated, name, you, base }) => `${couchHtml(list, { name, base })}<span class="sc-t"><b>Slouch couch</b>${list.length ? `<span>${list.map((k) => esc(you(k))).join(', ')}</span>` : can ? '' : '<span>Nobody on it yet</span>'}
    ${can ? `<button class="sc-btn" data-x="${seated ? 'toCouch' : 'couchOn'}">Hop on${seated ? '<i>&nbsp;the couch</i>' : ''}</button>` : ''}</span>`;
// its row in a lobby, while a game is on; btn = that page's button classes
export const couchDoorHtml = (list, { on, name, you, base, btn }) => `<button class="sc-door" data-x="couchOn" style="--n:${Math.max(3, list.length)}">${couchHtml(list, { name, base, id: 'scl' })}<span class="sc-dt"><b>The slouch couch</b><span>${list.length ? `${esc(list.map(you).join(', '))} on it. ` : ''}Not playing? Hang out on voice and watch the game.</span></span><span class="${btn} sc-go">${on ? 'Back to it' : 'Hop on'}</span></button>`;
