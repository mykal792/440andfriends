// Big Dots card banners: the cards are sized in cqw, so a banner can land between screen pixels and its letters round a
// pixel up or down from card to card (owner, Dec 2026: WR / TE read high). Each banner (a whole-pixel height in the CSS)
// is moved onto a screen pixel, so every banner's letters sit the same.
if (typeof window !== 'undefined' && !window.__bdSnap) {
  window.__bdSnap = true;
  let raf = 0;
  const snap = () => {
    raf = 0; const dpr = devicePixelRatio || 1;
    const els = [...document.querySelectorAll('.bdr-f .bdr-ban')].filter((e) => e.getClientRects().length && !e.closest('.bdr-c.flip'));
    els.forEach((e) => e.style.removeProperty('top'));
    // page position, not screen position: the page scrolls in whole screen pixels, so this holds as it scrolls
    const y0 = scrollY, tops = els.map((e) => e.getBoundingClientRect().top + y0);
    els.forEach((e, i) => { const d = Math.round(tops[i] * dpr) / dpr - tops[i]; if (Math.abs(d) > 0.01) { e.style.position = 'relative'; e.style.top = d.toFixed(3) + 'px'; } });
  };
  const later = () => { if (!raf) raf = requestAnimationFrame(() => requestAnimationFrame(snap)); };
  later(); document.fonts?.ready.then(later);
  addEventListener('resize', later); addEventListener('load', later); addEventListener('dp-tab', later);
  const box = document.body;
  // anything above that grows (live data, pictures loading) moves the cards: snap again
  if (window.ResizeObserver) { const ro = new ResizeObserver(later); ro.observe(document.body); document.querySelectorAll('.bdr-cards').forEach((c) => ro.observe(c)); }
  new MutationObserver(later).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab', 'hidden', 'aria-pressed', 'aria-expanded'] });
}

