// A stack / chip count that counts up when winnings land (owner, Dec 2026: "like the cash or chips are being added
// a penny or chip at a time"). Poker + blackjack. The page draws its number through shown(key, real) and marks the
// element with data-cu="<key>" data-cv="<real value>"; while a count runs, a frame loop rewrites those elements, so a
// redraw in the middle of a count picks up where it was. Reduced motion = no count, the real number shows.
const T = new Map(); let raf = 0;
const ease = (p) => 1 - Math.pow(1 - p, 3);
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// add `delta` to key's number: it holds at (real - delta) for `delay` ms, then counts up over `ms`
export function countUp(key, delta, { delay = 0, ms = 1000, fmt = String, tick } = {}) {
  if (!(delta > 0) || reduced()) return;
  T.set(key, { delta, at: performance.now() + delay, ms, fmt, tick, last: null });
  if (!raf) raf = requestAnimationFrame(loop);
}
function prog(t, now) { return Math.max(0, Math.min(1, (now - t.at) / t.ms)); }
// what to draw for key right now
export function shown(key, real) {
  const t = T.get(key); if (!t) return real;
  const p = prog(t, performance.now());
  return p >= 1 ? real : real - t.delta * (1 - ease(p));
}
export const counting = (key) => T.has(key);
function loop(now) {
  raf = 0;
  for (const [key, t] of T) {
    const p = prog(t, now), done = p >= 1;
    document.querySelectorAll(`[data-cu="${CSS.escape(key)}"]`).forEach((el) => {
      const real = Number(el.dataset.cv), v = done ? real : real - t.delta * (1 - ease(p));
      const txt = t.fmt(v);
      if (el.textContent !== txt) el.textContent = txt;
      el.classList.toggle('cu-on', p > 0 && !done);
      if (done) { el.classList.remove('cu-on'); el.classList.add('cu-end'); setTimeout(() => el.classList.remove('cu-end'), 450); }
    });
    if (p > 0 && !done && t.tick) { const step = Math.floor(p * 14); if (step !== t.last) { t.last = step; t.tick(); } }
    if (done) T.delete(key);
  }
  if (T.size) raf = requestAnimationFrame(loop);
}
