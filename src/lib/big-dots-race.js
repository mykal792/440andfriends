// The Dot Pot page's Big Dots race (Live tab, owner Dec 2026): a tap on a leader's card flips it to the numbers behind
// his lead and opens "The race" (top 6) at his position; tap it again to flip it back. The QB / RB / WR / TE switch over
// the race picks a position too (the pill slides). A tap on the dot itself is the dot's (super-dots.js), not the card's.
const box = document.querySelector('.bdr');
if (box) {
  const seg = box.querySelector('.bdr-seg'), thumb = seg?.querySelector('.thumb');
  const slide = () => {
    const on = seg?.querySelector('button.on');
    if (on && on.offsetWidth) { thumb.style.left = on.offsetLeft + 'px'; thumb.style.width = on.offsetWidth + 'px'; }
  };
  const pick = (pos) => {
    box.dataset.pos = pos;
    seg?.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.pos === pos); b.setAttribute('aria-selected', String(b.dataset.pos === pos)); });
    box.querySelectorAll('.bdr-c').forEach((c) => c.classList.toggle('on', c.dataset.pos === pos));
    box.querySelectorAll('.bdr-list').forEach((l) => { l.hidden = l.dataset.pos !== pos; });
    slide();
  };
  box.addEventListener('click', (e) => {
    const c = e.target.closest('.bdr-c');
    if (c) {
      const flip = !c.classList.contains('flip');
      c.classList.toggle('flip', flip);
      c.setAttribute('aria-pressed', String(flip));
      c.querySelector('.bdr-b')?.setAttribute('aria-hidden', String(!flip));
      pick(c.dataset.pos);
      return;
    }
    const b = e.target.closest('.bdr-seg button');
    if (b) pick(b.dataset.pos);
  });
  if (thumb) { thumb.style.transition = 'none'; slide(); thumb.offsetWidth; thumb.style.transition = ''; }
  addEventListener('resize', slide); addEventListener('dp-tab', slide); document.fonts?.ready.then(slide);
}

// Big Dots card banners: the cards are sized in cqw, so a banner can land between screen pixels and its letters round a
// pixel up or down from card to card (owner, Dec 2026: WR / TE read high). Each banner (a whole-pixel height in the CSS)
// is moved onto a screen pixel, so every banner's letters sit the same.
{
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
  const box = document.querySelector('#dp') || document.body;
  // anything above that grows (live data, pictures loading) moves the cards: snap again
  if (window.ResizeObserver) { const ro = new ResizeObserver(later); ro.observe(document.body); document.querySelectorAll('.bdr-cards').forEach((c) => ro.observe(c)); }
  new MutationObserver(later).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab', 'hidden', 'aria-pressed'] });
}
