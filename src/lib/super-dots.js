// Super Dots come alive: the animated dots (440-data docs/super-dots/<name>.svg, made by animate_super_dots.cjs)
// loop one hop every few seconds on their own. Put them inline on a page and call liveDots(): each one then hops
// at random times instead (3-9 s apart, never two in step), and hops when tapped. Looking around, blinking, the
// smile and the drift keep running in between. A dot inside [data-still] rests (no hops, CSS stops its motion). Nothing hops for people who ask for reduced motion (a tap still does).
export function liveDots(root = document) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.querySelectorAll('svg[id^="sd-"]').forEach((svg) => {
    if (svg.dataset.live) return;
    svg.dataset.live = '1';
    svg.classList.add('live');
    const hop = () => { svg.classList.remove('hop'); svg.getBoundingClientRect(); svg.classList.add('hop'); };
    svg.addEventListener('animationend', (e) => { if (e.animationName.endsWith('-hop1')) svg.classList.remove('hop'); });
    svg.addEventListener('click', hop);
    if (still) return;
    const next = () => setTimeout(() => { if (!document.hidden && !svg.closest('[data-still]')) hop(); next(); }, 3000 + Math.random() * 6000);
    setTimeout(() => { hop(); next(); }, 400 + Math.random() * 5000);
  });
}
