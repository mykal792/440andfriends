// Home notices (owner, Dec 2026): the poker banner and What's new share one spot under Ask the Football Gods (#s4n in index.astro).
// Three or more at once fold into a pile: the top one stays usable, the rest peek out under it, and a "N more" pill (or a tap on
// the pile) fans them out; "Show less" folds them back. Open/closed is kept per tab (sessionStorage `s4n-open`).
const box = document.getElementById('s4n');
const PILE = 3;                                    // fold from this many notices up
if (box) {
  let open = sessionStorage.getItem('s4n-open') === '1', busy = false;
  const more = document.createElement('button');
  more.type = 'button'; more.className = 's4n-more'; more.hidden = true;
  box.append(more);
  const cards = () => [...box.querySelectorAll('.pkbn-in, .wn-item')].filter((c) => !c.classList.contains('bye') && getComputedStyle(c).display !== 'none');
  const rects = () => new Map(cards().map((c) => [c, c.getBoundingClientRect()]));

  function lay() {
    const cs = cards(), pile = cs.length >= PILE;
    box.classList.toggle('pile', pile);
    box.classList.toggle('stk', pile && !open);
    more.hidden = !pile;
    cs.forEach((c, i) => {
      const under = pile && !open && i > 0;
      c.classList.toggle('s4n-under', under);
      c.classList.toggle('s4n-top', pile && !open && i === 0);
      c.style.setProperty('--i', Math.min(i, 3));
      c.toggleAttribute('inert', under);
      if (under) c.setAttribute('aria-hidden', 'true'); else c.removeAttribute('aria-hidden');
    });
    if (pile && !open) box.style.setProperty('--s4n-h', cs[0].offsetHeight + 'px');
    more.innerHTML = open ? 'Show less' : `<b>${cs.length - 1}</b> more`;
    more.setAttribute('aria-expanded', open);
  }

  // slide every notice from where it was to where it lands
  function flip(before) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cards().forEach((c) => {
      const a = before.get(c), b = c.getBoundingClientRect();
      if (!a || !b.height) return;
      const dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width || 1;
      if (Math.abs(dy) < 1 && Math.abs(dx) < 1 && Math.abs(sx - 1) < .01) return;
      c.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx})`, transformOrigin: 'top center' }, { transform: 'none', transformOrigin: 'top center' }],
        { duration: 380, easing: 'cubic-bezier(.25,1,.35,1)' });
    });
  }

  function set(v) {
    if (v === open || busy) return;
    busy = true;
    const before = rects();
    open = v; sessionStorage.setItem('s4n-open', v ? '1' : '0');
    lay(); flip(before);
    setTimeout(() => { busy = false; }, 60);
  }

  more.addEventListener('click', () => set(!open));
  box.addEventListener('click', (e) => {
    if (box.classList.contains('stk') && e.target.closest('.s4n-under')) { e.preventDefault(); set(true); }
  }, true);
  // the poll drop-down needs room: opening it fans the pile out
  box.addEventListener('click', (e) => { if (e.target.closest('#wnPollBtn') && box.classList.contains('stk')) set(true); });

  let raf = 0;
  const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(lay); };
  const mo = new MutationObserver(again);
  ['pkbn', 'wn'].forEach((id) => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true }); });
  addEventListener('resize', again);
  lay();
}
