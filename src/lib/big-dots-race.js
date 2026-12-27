import './bd-snap.js';
import { flipCard } from './bd-card.js';
// The Big Dots race (components/BigDotsRace.astro: the Dot Pot page's Live tab + the home page in the playoffs; owner Dec 2026): a tap on a leader's card flips it to the numbers behind
// his lead and opens "The race" (top 5) at his position; tap it again to flip it back. The QB / RB / WR / TE switch over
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
      flipCard(c);
      pick(c.dataset.pos);
      return;
    }
    const i = e.target.closest('.ib');   // (i): what the race is
    if (i) {
      const how = box.querySelector('.bdr-how');
      how.hidden = !how.hidden; i.setAttribute('aria-expanded', String(!how.hidden));
      return;
    }
    const b = e.target.closest('.bdr-seg button');
    if (b) pick(b.dataset.pos);
  });
  const jump = () => { if (thumb) { thumb.style.transition = 'none'; slide(); thumb.offsetWidth; thumb.style.transition = ''; } };
  jump();
  // the home page can bring the box in later (when the playoffs start): place the pill then, without a slide
  if (seg && window.ResizeObserver) { let w = seg.offsetWidth; new ResizeObserver(() => { if (seg.offsetWidth !== w) { w = seg.offsetWidth; jump(); } }).observe(seg); }
  addEventListener('resize', slide); addEventListener('dp-tab', slide); document.fonts?.ready.then(slide);
}

