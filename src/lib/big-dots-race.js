import './bd-snap.js';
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

