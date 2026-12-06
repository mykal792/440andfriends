// Keeps the page still when a tap redraws part of it.
//
// Pages like the Touchdown Syndicate and Rock Paper Scissors rebuild their whole view
// (innerHTML) when you tap a button, which throws away the button you tapped. Phone Safari
// can lose its place while that happens and jump the page (often to the bottom). keepPlace()
// notes where the tapped button sat on screen, runs the redraw, finds the same button in the
// new view (same tag + data-* attributes, same position among its twins) and scrolls so it
// sits exactly where it was. It keeps it there for a moment while the layout settles, unless
// you start scrolling yourself.
//
//   import { keepPlace, noteTap } from './keep-place.js';
//   root.addEventListener('click', noteTap, true);      // remember what was tapped
//   function render() { keepPlace(() => { view.innerHTML = ...; }); }

let tapped = null, tapAt = 0, moved = false;
['touchmove', 'wheel', 'keydown'].forEach((e) => addEventListener(e, () => { moved = true; }, { passive: true }));

// call on click (capture) so the next redraw knows which button to hold in place
export function noteTap(e) {
  const t = e.target instanceof Element ? e.target.closest('button,a,[data-p],[data-f],[data-v],[data-w]') : null;
  if (t) { tapped = t; tapAt = performance.now(); }
}

function selectorFor(el) {
  const parts = Array.from(el.attributes).filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${CSS.escape(a.value)}"]`);
  if (parts.length) return el.tagName.toLowerCase() + parts.join('');
  return el.id ? '#' + CSS.escape(el.id) : null;
}

export function keepPlace(redraw) {
  const fromTap = tapped && tapped.isConnected && performance.now() - tapAt < 1500 ? tapped : null;
  const sy = scrollY;
  let sel = null, idx = 0, top = 0;
  if (fromTap) {
    sel = selectorFor(fromTap);
    if (sel) { idx = Array.from(document.querySelectorAll(sel)).indexOf(fromTap); top = fromTap.getBoundingClientRect().top; }
  }
  const out = redraw();
  const settle = () => {
    let want = sy;
    if (sel && idx >= 0) {
      const n = document.querySelectorAll(sel)[idx];
      if (n) want = scrollY + n.getBoundingClientRect().top - top;
    }
    if (Math.abs(scrollY - want) > 1) scrollTo(scrollX, want);
  };
  settle();
  // a tap: hold the place for a moment while fonts, images and late layout settle
  if (fromTap) {
    tapped = null; moved = false;
    const until = performance.now() + 700;
    const loop = () => { if (moved) return; settle(); if (performance.now() < until) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  return out;
}
