// Avatars in a grid always fill their rows evenly (DESIGN.md > Avatar rows): any
// element with data-even="<min tile width>" becomes a grid whose column count
// divides the number of avatars, as many columns as fit. 12 → 6+6, 4×3 or 3×4,
// never 7+5. If only one column would fit, tiles may shrink to ~60% to keep a
// row together (7 → one row of 7, not a list of 7).
const fit = (el) => {
  const kids = [...el.children].filter((c) => !c.hidden && getComputedStyle(c).display !== 'none');
  const n = kids.length, cs = getComputedStyle(el);
  const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  if (!n || w <= 0) return;
  const gap = parseFloat(cs.columnGap) || 0, min = +el.dataset.even || 60;
  const most = (m) => Math.max(1, Math.floor((w + gap) / (m + gap)));
  const best = (cap) => { for (let c = Math.min(n, cap); c > 1; c--) if (n % c === 0) return c; return 1; };
  let c = best(most(min));
  if (c === 1 && n > 1) c = best(most(min * 0.62));
  const v = `repeat(${c}, minmax(0, 1fr))`;
  if (el.style.gridTemplateColumns !== v) el.style.gridTemplateColumns = v;
};
let queued = false;
const all = () => { queued = false; document.querySelectorAll('[data-even]').forEach(fit); };
const soon = () => { if (!queued) { queued = true; requestAnimationFrame(all); } };
new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open'] });
addEventListener('resize', soon);
soon();
