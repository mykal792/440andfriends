import './pill-snap.js';
// The Draft page's two controls: the (i) buttons (open/close their note) and the position switch
// (one charcoal pill slides behind the labels; the panel for that position shows).
document.addEventListener('click', (e) => {
  const b = e.target.closest('.dr-ib');
  if (!b) return;
  const box = document.getElementById(b.getAttribute('aria-controls'));
  const open = b.getAttribute('aria-expanded') !== 'true';
  b.setAttribute('aria-expanded', String(open)); box.hidden = !open;
});

document.querySelectorAll('.dr-seg').forEach((seg) => {
  const card = seg.closest('.dr-card');
  const thumb = seg.querySelector('.dr-thumb');
  const btns = [...seg.querySelectorAll('button')];
  const place = (b, slide) => {
    if (!slide) thumb.style.transition = 'none';
    thumb.style.background = getComputedStyle(b).getPropertyValue('--pc') || '';
    thumb.style.width = b.offsetWidth + 'px'; thumb.style.transform = `translateX(${b.offsetLeft - 4}px)`;
    if (!slide) { void thumb.offsetWidth; thumb.style.transition = ''; }
    // on a phone the strip scrolls: keep the chosen pill in view
    if (seg.scrollWidth > seg.clientWidth) seg.scrollTo({ left: Math.max(0, b.offsetLeft - seg.clientWidth / 2 + b.offsetWidth / 2), behavior: slide ? 'smooth' : 'auto' });
  };
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); });
    card.querySelectorAll('.dr-panel').forEach((p) => { p.hidden = p.dataset.pos !== b.dataset.pos; });
    const sm = card.querySelector('.dr-ovs'); if (sm && b.dataset.small) sm.textContent = b.dataset.small;
    place(b, true);
  }));
  const now = () => place(btns.find((x) => x.classList.contains('on')) || btns[0], false);
  now(); addEventListener('resize', now); document.fonts?.ready.then(now);
});

// a player's name that doesn't fit drops to "C. McCaffrey" (the profile drawer does the same)
const fit = () => document.querySelectorAll('.dr-fit[data-full]').forEach((b) => {
  const nm = b.querySelector('.nm');
  nm.textContent = b.dataset.full; b.classList.remove('wrap');
  if (b.offsetParent && b.scrollWidth > b.clientWidth) nm.textContent = b.dataset.abbr;
  if (b.offsetParent && b.scrollWidth > b.clientWidth) b.classList.add('wrap');   // still too long (tiny screens): two lines, never cut
});
fit(); document.fonts?.ready.then(fit);
document.addEventListener('click', (e) => { if (e.target.closest('.dr-seg')) requestAnimationFrame(fit); });
let ft = 0; addEventListener('resize', () => { clearTimeout(ft); ft = setTimeout(fit, 120); });

// Draft selections on phones: 5 rows, "Top 10" opens the other 5 (CSS hides the button from 601px up).
// The open state is per side on the card, so it holds when the position switch changes.
document.querySelectorAll('.dr-more10').forEach((b) => b.addEventListener('click', () => {
  const card = b.closest('.dr-card'), side = b.dataset.side, cls = 'more-' + side;
  const open = !card.classList.contains(cls);
  card.classList.toggle(cls, open);
  card.querySelectorAll(`.dr-more10[data-side=${side}]`).forEach((x) => {
    x.setAttribute('aria-expanded', String(open)); x.querySelector('span').textContent = open ? 'Top 5' : 'Top 10';
  });
  fit();
}));

// No. 1 picks: Show all / Show fewer
document.querySelectorAll('.dr-more:not(.dr-more10)').forEach((b) => {
  const rows = [...b.closest('.dr-card').querySelectorAll('.dr-1')];
  const label = b.querySelector('span'), all = label.textContent;
  b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open)); label.textContent = open ? 'Show fewer' : all;
    rows.forEach((r, i) => { if (i >= 6) r.hidden = !open; });
    fit();
  });
});

// No. 1 picks: tap a card to flip it to his season stats, tap again to flip back
document.querySelectorAll('.dr-1card').forEach((c) => c.addEventListener('click', () => {
  const on = c.getAttribute('aria-pressed') !== 'true';
  c.setAttribute('aria-pressed', String(on));
  c.querySelector('.dr-1front').setAttribute('aria-hidden', String(on));
  c.querySelector('.dr-1back').setAttribute('aria-hidden', String(!on));
}));
