// Table talk (owner, Dec 2026): say something at the poker or blackjack table and it pops up by your face for a few
// seconds, for everyone looking at the table. The words are ordinary messages in the Card Table chat, on that
// table's side of its Poker | Blackjack switch: chat.js sends them (window.S4CardSay) and tells that table's page
// about every new one ('s4-card-msg'), so what's typed in the chat panel pops up too. Someone who isn't in a
// seat or on the couch has no face to put a bubble by: his words show in the box's last few messages.
// The last few messages also stay up beside the box (phones: over it), so nobody has to open the chat to follow it; a tap opens it.
// This box is the only chat spot at a table (owner, Dec 2026: two places to type was confusing): chat.js's corner button is hidden
// (table-talk.css) and the box's own chat icon, with the unread count, opens the full chat.
// Alone at the table = no box (owner, Dec 2026: nobody to talk to, and it sat between the cards and Hit / Stand): it comes in when someone else is
// in a seat, on the couch or has the table open, or wrote something in the last few minutes (`alone()`).
// The Stoop, washers + beer pong use it too (owner, Dec 2026), each its own room. There the page says where a guy's face is (`seat`), and in a match
// that's his face in the score bar. An online match always has the box (`always`): the other man reads it when he gets there.
// Used by poker.js, blackjack.js, stoop.js, washers.js and pong.js; styles in table-talk.css; settings: TABLE_TALK in league.js (on:false = gone).
import { grow } from './grow-box.js';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// stage = the table; row = the page's .tt-row; me = your key; name(k), face(k) = the page's own; say(text) = demo only
// seat(k) = { el: his face, plate } or null, heavy / light = more things not to cover, always = up even with nobody else there,
// still = what counts is over the box (the yard, the match), so the page doesn't scroll along when the box grows, unless you're typing in it
export function tableTalk({ stage, row, me, name, face, say, seat, heavy = '', light = '', always = false, still = false }) {
  const hold = () => !still || document.activeElement === inp;
  const secs = +row.dataset.secs || 5, inp = row.querySelector('textarea'), btn = row.querySelector('.tt-go'), logEl = row.querySelector('.tt-log'), cnt = row.querySelector('.tt-chat b');
  const layer = Object.assign(document.createElement('div'), { className: 'tt-layer' });
  const UP = new Map();        // who -> { el, until }
  const SEEN = new Set();      // message ids already shown
  let mine = null;             // what I just sent, until the database answers
  const atTable = () => row.offsetParent && !document.hidden && !document.documentElement.classList.contains('s4-shell');

  // ---- where it goes: beside his face, wherever it covers the least (cards first of all)
  const seatOf = seat || ((k) => {
    const s = stage.querySelector(`[data-seat][data-k="${CSS.escape(k)}"]`);
    return s && { el: s.querySelector('.pk-face,.bj-face'), plate: s.querySelector('.pk-plate,.bj-plate') };
  });
  const HEAVY = '.pk-c,.bj-c,.pk-bet:not([hidden]),.bj-spot>*,.bj-tot,.bj-res,.pk-hn,.pk-pot,.pk-sit,.bj-sit,.pk-couch' + (heavy && ',' + heavy);
  const LIGHT = '.pk-face,.bj-face,.pk-plate,.bj-plate,.pk-tag' + (light && ',' + light);
  function place(b, k) {
    const st = stage.getBoundingClientRect(), w = b.el.offsetWidth, h = b.el.offsetHeight, vw = document.documentElement.clientWidth;
    const rects = (q, wt) => [...stage.querySelectorAll(q)].map((e) => ({ r: e.getBoundingClientRect(), wt })).filter((x) => x.r.width);
    const blocks = [...rects(HEAVY, 10), ...rects(LIGHT, 3), ...rects('#pkSd.on', 20)];
    const lg = document.querySelector('.tt-log')?.getBoundingClientRect(); if (lg?.height) blocks.push({ r: lg, wt: 6 });      // the last few messages stay readable
    UP.forEach((o, key) => { if (key !== k && o.at) blocks.push({ r: { left: st.left + o.at.x, top: st.top + o.at.y, right: st.left + o.at.x + o.w, bottom: st.top + o.at.y + o.h }, wt: 12 }); });
    const head = document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0;
    const sp = seatOf(k); let fc = sp?.el?.getBoundingClientRect();
    // slid out of sight (the Stoop's yard): his words sit at that edge, with his name
    const off = !fc ? 0 : fc.left + fc.width / 2 < st.left + 8 ? -1 : fc.left + fc.width / 2 > st.right - 8 ? 1 : 0;
    if (off) fc = null;
    const spot = off || (fc ? `${Math.round(fc.left - st.left)},${Math.round(fc.top - st.top)}` : ''); if (b.spot !== spot) { b.spot = spot; b.at = null; }     // he moved: so does it
    b.el.classList.toggle('far', !fc);
    const cands = [];
    if (fc) {
      const cx = (fc.left + fc.right) / 2, cy = (fc.top + fc.bottom) / 2, pl = sp.plate?.getBoundingClientRect();
      for (const gap of [11, 28]) {
        for (const s of [0.5, 0.25, 0.75, 0.1, 0.9]) {
          const x = cx - w * s, c = gap / 4 + Math.abs(s - 0.5) * 6;
          cands.push({ x, y: fc.top - gap - h, side: 'up', c }, { x, y: (pl?.bottom || fc.bottom) + gap, side: 'dn', c: c + 4 });
        }
        for (const s of [0.5, 0.2, 0.8]) {
          const y = cy - h * s, c = gap / 4 + 2 + Math.abs(s - 0.5) * 6;
          cands.push({ x: fc.right + gap, y, side: 'rt', c }, { x: fc.left - gap - w, y, side: 'lt', c });
        }
      }
    } else if (off) {
      for (const f of [0.12, 0.3, 0.5]) cands.push({ x: off < 0 ? st.left + 10 : st.right - w - 10, y: st.top + st.height * f, side: '', c: f });
    } else {
      for (const y of [st.bottom - h - 6, st.top + 6, st.top - h + 20]) for (const x of [st.left + 6, st.right - w - 6, st.left + (st.width - w) / 2]) cands.push({ x, y, side: '', c: 0 });
    }
    let best = null;
    cands.forEach((c, i) => {
      const x = Math.max(8, Math.min(vw - w - 8, c.x)), y = c.y;
      if ((c.side === 'rt' || c.side === 'lt') && Math.abs(x - c.x) > 1) return;      // pushed back over his own face
      let s = c.c + i * 0.01 + (y < head + 4 ? 400 : 0);
      for (const { r, wt } of blocks) {
        const ox = Math.min(x + w, r.right) - Math.max(x, r.left), oy = Math.min(y + h, r.bottom) - Math.max(y, r.top);
        if (ox > 0 && oy > 0) s += wt * (4 + (ox * oy) / 40);
      }
      if (!best || s < best.s) best = { x, y, s, side: c.side };
    });
    // stay put unless something better by a good margin turns up (a card was dealt under it)
    const now = b.at && cands.length && b.score(blocks, st, head);
    if (now != null && b.at && now <= best.s + 40 && b.sw === Math.round(st.width)) return;
    b.w = w; b.h = h; b.sw = Math.round(st.width); b.at = { x: best.x - st.left, y: best.y - st.top };
    b.el.dataset.side = best.side;
    if (fc) {
      b.el.style.setProperty('--tx', Math.max(16, Math.min(w - 16, (fc.left + fc.right) / 2 - best.x)) + 'px');
      b.el.style.setProperty('--ty', Math.max(14, Math.min(h - 14, (fc.top + fc.bottom) / 2 - best.y)) + 'px');
    }
    b.el.style.transform = `translate(${Math.round(b.at.x)}px,${Math.round(b.at.y)}px)`;
  }
  // how much a bubble covers where it already is
  function score(blocks, st, head) {
    const x = st.left + this.at.x, y = st.top + this.at.y; let s = y < head + 4 ? 400 : 0;
    for (const { r, wt } of blocks) {
      const ox = Math.min(x + this.w, r.right) - Math.max(x, r.left), oy = Math.min(y + this.h, r.bottom) - Math.max(y, r.top);
      if (ox > 0 && oy > 0) s += wt * (4 + (ox * oy) / 40);
    }
    return s;
  }
  function drop(k) { const b = UP.get(k); if (!b) return; UP.delete(k); b.el.classList.add('bye'); setTimeout(() => b.el.remove(), 260); }
  let timer = null;
  function tick() {
    UP.forEach((b, k) => { if (Date.now() > b.until || !row.offsetParent) drop(k); else place(b, k); });
    if (!UP.size) { clearInterval(timer); timer = null; }
  }
  function pop(k, text) {
    if (!row.offsetParent) return;
    if (say) { EXTRA.push({ id: EXTRA.length + 1, author: k, body: text, created_at: Date.now() }); drawLog(); }
    if (!seatOf(k)) return;
    if (k === me && text.length > 60 && innerWidth <= 600) return;      // phones: your own long one would sit on your cards, and it's right there in the box
    if (!layer.isConnected) stage.appendChild(layer);
    UP.get(k)?.el.remove(); UP.delete(k);
    const el = document.createElement('div');
    el.className = 'tt-b' + (k === me ? ' tt-me' : '') + (text.length > 110 ? ' long' : '');
    el.innerHTML = `<div class="tt-in"><span class="tt-who"><span class="tt-f">${face(k)}</span><b>${esc(k === me ? 'You' : name(k))}</b></span><p>${esc(text)}</p></div>`;
    layer.appendChild(el);
    // a longer line stays up longer
    const b = { el, until: Date.now() + secs * 1000 + Math.min(9000, text.length * 30), score };
    UP.set(k, b); place(b, k);
    timer ??= setInterval(tick, 400);
  }

  // ---- the last few messages, oldest first, every one in full (owner, Dec 2026: a long one was cut off with "..."): the box grows with
  // them up to a point, then scrolls inside, starting at the newest
  const HOURS = +row.dataset.hours || 6, EXTRA = [];     // EXTRA = the demo's made-up ones
  let logHtml = '';
  function drawLog() {
    const n = window.S4CardLog?.unread() || 0; cnt.hidden = !n; cnt.textContent = n > 99 ? '99+' : n;
    const all = say ? EXTRA : window.S4CardLog?.list() || [], from = Date.now() - HOURS * 36e5;
    const l = all.filter((m) => m.body && +new Date(m.created_at) > from).slice(matchMedia('(max-width:600px)').matches ? -2 : -3);
    const html = `<span class="tt-ls">${l.map((m) => `<span class="tt-l" data-id="${esc(m.id)}"><i>${face(m.author)}</i><b>${esc(m.author === me ? 'You' : name(m.author))}</b> ${esc(m.body)}</span>`).join('')}</span>`;
    if (html === logHtml) return;
    const top = btn.getBoundingClientRect().top, was = logHtml;
    logHtml = html; logEl.innerHTML = html; logEl.hidden = !l.length; row.classList.toggle('has', !!l.length);
    logEl.scrollTop = logEl.scrollHeight;
    const last = l.at(-1);
    if (was && last && !was.includes(`data-id="${esc(last.id)}"`)) logEl.querySelector('.tt-l:last-child').classList.add('new');
    if (was && last && last.author !== me && !was.includes(`data-id="${esc(last.id)}"`)) { logEl.classList.remove('ping'); logEl.offsetWidth; logEl.classList.add('ping'); }
    // a taller or shorter box: keep the buttons under the thumb where they were
    if (row.offsetParent && top < innerHeight && hold()) { const d = btn.getBoundingClientRect().top - top; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' }); }
  }
  // ---- company: the box is only there with someone to talk to
  const RECENT = 10 * 60e3, LINGER = 20e3;       // a message keeps it up this long; he has to be gone this long before it goes
  let left = 0, heard = 0;
  const alone = () => {
    if (always) return false;
    if ([...stage.querySelectorAll('[data-k]')].some((e) => e.dataset.k && e.dataset.k !== me && !/^(-|bot)/.test(e.dataset.k))) return false;
    if (Date.now() - heard < RECENT) return false;
    if (say) return true;
    if (window.S4CardLog?.room?.().length) return false;
    return !(window.S4CardLog?.list() || []).some((m) => m.author !== me && Date.now() - new Date(m.created_at) < RECENT);
  };
  function company(first) {
    const a = alone(), is = row.classList.contains('alone');
    if (!a) left = 0;
    if (a === is && !first) return;
    if (a && !first) {                            // not mid-sentence, and not for someone who only reloaded
      left ||= Date.now();
      if (Date.now() - left < LINGER || inp.value.trim() || document.activeElement === inp) return;
    }
    // his buttons are right under it: scroll by what it adds or takes, so they stay under the thumb
    const next = row.nextElementSibling, top = next?.offsetParent ? next.getBoundingClientRect().top : null;
    row.classList.toggle('alone', a);
    if (!first && top !== null && top < innerHeight && hold()) { const d = next.getBoundingClientRect().top - top; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' }); }
  }
  addEventListener('s4-card-log', () => { company(); drawLog(); });
  setInterval(() => company(), 2000);
  setInterval(drawLog, 60000);
  logEl.addEventListener('click', () => window.S4CardLog?.open());
  row.querySelector('.tt-chat').addEventListener('click', () => window.S4CardLog?.full());

  addEventListener('s4-card-msg', (e) => {
    const m = e.detail.m, id = String(m.id);
    if (SEEN.has(id)) return;
    SEEN.add(id);
    if (m.author === me && mine !== null && m.body === mine) return;     // the echo of the one already up
    if (m.author !== me) { heard = Date.now(); company(); }
    if (!atTable()) return;
    pop(m.author, m.body || ''); e.detail.shown = true;
  });

  // ---- the box
  const paint = () => { btn.disabled = !inp.value.trim(); grow(inp); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); row.requestSubmit(); } });   // Shift + Enter = new line
  inp.addEventListener('input', paint);
  ['pointerdown', 'mousedown'].forEach((ev) => btn.addEventListener(ev, (e) => { if (document.activeElement === inp) e.preventDefault(); }));   // keep the phone keyboard up
  row.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = inp.value.trim(); if (!v || mine !== null) return;
    mine = v; inp.value = ''; paint(); row.classList.remove('bad'); pop(me, v);
    try {
      const m = await (say || window.S4CardSay)(v);
      if (m) SEEN.add(String(m.id));
    } catch (er) {
      drop(me); if (!inp.value) inp.value = v; paint(); row.classList.add('bad');
    }
    mine = null;
  });
  paint(); company(true); row.hidden = false; drawLog();
  return { pop, place: () => UP.forEach(place) };
}
