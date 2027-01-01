// The guys on the Stoop take turns moving (owner, Jan 2027: his phone got warm sitting out there). Every moving avatar is a whole drawing the phone redraws
// 60 times a second, all night; twelve of them was nearly all of the page's work. So everybody sits still (/couch/<key>-still.svg) and one at a time (two on a computer)
// play their 15 second loop, which starts and ends in the still drawing's spot, so nothing jumps. Only guys on the screen, never one whose camera is on (his video covers him).
//   const T = takeTurns({ set, base }); T.src(key) = the picture to draw him with right now
const LOOP = 15000, GAP = 900;
export function takeTurns({ set, base, most = matchMedia('(pointer:coarse)').matches ? 1 : 2 }) {
  const on = new Map(), text = new Map(), last = new Map(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;      // on: key -> his loop's own address (a fresh one each time, so it starts at the start)
  const still = (k) => `${base}/couch/${encodeURIComponent(k)}-still.svg`, src = (k) => on.get(k) || still(k);
  const show = (k) => set.querySelectorAll('.sc-g[data-k]').forEach((g) => { const i = g.dataset.k === k && g.querySelector('img'); if (i && i.getAttribute('src') !== src(k)) i.src = src(k); });
  const up = () => !document.hidden && !document.documentElement.classList.contains('s4-shell');
  const free = (g) => { const r = g.getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && !g.querySelector('.sc-cam.ok') && !on.has(g.dataset.k); };
  function done(k) { const u = on.get(k); on.delete(k); show(k); if (u) setTimeout(() => URL.revokeObjectURL(u), 2000); }
  async function go(k) {
    on.set(k, ''); last.set(k, Date.now());
    try {
      if (!text.has(k)) { const r = await fetch(`${base}/couch/${encodeURIComponent(k)}.svg`); if (!r.ok) throw 0; text.set(k, await r.text()); }
      on.set(k, URL.createObjectURL(new Blob([text.get(k)], { type: 'image/svg+xml' }))); show(k); setTimeout(() => done(k), LOOP);
    } catch (e) { on.delete(k); last.set(k, Date.now() + 60000); }
  }
  // whoever has sat still the longest goes next
  const next = () => { if (!up() || on.size >= most) return; const l = [...set.querySelectorAll('.sc-g[data-k]')].filter(free).map((g) => g.dataset.k).sort((a, b) => (last.get(a) || 0) - (last.get(b) || 0)); if (l[0]) go(l[0]); };
  if (!calm) setInterval(next, GAP);
  return { src };
}
