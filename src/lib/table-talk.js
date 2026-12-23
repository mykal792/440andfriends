// Table talk (owner, Dec 2026): say something at the poker or blackjack table and it pops up by your face for a few
// seconds, for everyone looking at the table. The words are ordinary messages in the Card Table chat, on that
// table's side of its Poker | Blackjack switch: chat.js sends them (window.S4CardSay) marked `at_table`, and tells that table's page about every new one ('s4-card-msg'). What's typed in the chat panel itself doesn't pop up. Someone who isn't in a
// seat (watching) shows with his face + name.
// Used by poker.js and blackjack.js; styles in table-talk.css; settings: TABLE_TALK in league.js (on:false = gone).
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// stage = the table; row = the page's .tt-row; me = your key; name(k), face(k) = the page's own; say(text) = demo only
export function tableTalk({ stage, row, me, name, face, say }) {
  const secs = +row.dataset.secs || 5, inp = row.querySelector('input'), btn = row.querySelector('button');
  const layer = Object.assign(document.createElement('div'), { className: 'tt-layer' });
  const UP = new Map();        // who -> { el, until }
  const SEEN = new Set();      // message ids already shown
  let mine = null;             // what I just sent, until the database answers
  const atTable = () => row.offsetParent && !document.hidden && !document.documentElement.classList.contains('s4-shell');

  // ---- where it goes: beside his face, wherever it covers the least (cards first of all)
  const HEAVY = '.pk-c,.bj-c,.pk-bet:not([hidden]),.bj-spot>*,.bj-tot,.bj-res,.pk-hn,.pk-pot,.pk-sit,.bj-sit';
  const LIGHT = '.pk-face,.bj-face,.pk-plate,.bj-plate,.pk-tag';
  function place(b, k) {
    const st = stage.getBoundingClientRect(), w = b.el.offsetWidth, h = b.el.offsetHeight, vw = document.documentElement.clientWidth;
    const rects = (q, wt) => [...stage.querySelectorAll(q)].map((e) => ({ r: e.getBoundingClientRect(), wt })).filter((x) => x.r.width);
    const blocks = [...rects(HEAVY, 10), ...rects(LIGHT, 3), ...rects('#pkSd.on', 20)];
    UP.forEach((o, key) => { if (key !== k && o.at) blocks.push({ r: { left: st.left + o.at.x, top: st.top + o.at.y, right: st.left + o.at.x + o.w, bottom: st.top + o.at.y + o.h }, wt: 12 }); });
    const head = document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0;
    const seat = stage.querySelector(`[data-seat][data-k="${CSS.escape(k)}"]`), fc = seat?.querySelector('.pk-face,.bj-face')?.getBoundingClientRect();
    b.el.classList.toggle('far', !fc);
    const cands = [];
    if (fc) {
      const cx = (fc.left + fc.right) / 2, cy = (fc.top + fc.bottom) / 2, pl = seat.querySelector('.pk-plate,.bj-plate')?.getBoundingClientRect();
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
    } else {
      for (const y of [st.bottom + 6, st.bottom - h - 6, st.top + 6, st.top - h + 20]) for (const x of [st.left + 6, st.right - w - 6, st.left + (st.width - w) / 2]) cands.push({ x, y, side: '', c: 0 });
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
    if (!layer.isConnected) stage.appendChild(layer);
    UP.get(k)?.el.remove(); UP.delete(k);
    const el = document.createElement('div');
    el.className = 'tt-b' + (k === me ? ' tt-me' : '');
    el.innerHTML = `<div class="tt-in"><span class="tt-who"><span class="tt-f">${face(k)}</span><b>${esc(k === me ? 'You' : name(k))}</b></span><p>${esc(text)}</p></div>`;
    layer.appendChild(el);
    // a longer line stays up longer
    const b = { el, until: Date.now() + secs * 1000 + Math.min(4000, text.length * 30), score };
    UP.set(k, b); place(b, k);
    timer ??= setInterval(tick, 400);
  }

  addEventListener('s4-card-msg', (e) => {
    const m = e.detail.m, id = String(m.id);
    if (SEEN.has(id)) return;
    SEEN.add(id);
    if (m.author === me && mine !== null && m.body === mine) return;     // the echo of the one already up
    if (!atTable()) return;
    pop(m.author, m.body || ''); e.detail.shown = true;
  });

  // ---- the box
  const paint = () => { btn.disabled = !inp.value.trim(); };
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
  paint(); row.hidden = false;
  return { pop };
}
