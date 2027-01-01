// The Stoop follows the sun (owner, Dec 2026: "night mode when it's after sunset ... day mode during the day"). The sun itself + the first look are worked out in
// the page before the picture loads (ydSun / ydSky in src/pages/stoop.astro), this only keeps it going while the page is open: once a minute, and when you come back to it.
// Off = STOOP.night in league.js. A new picture: scripts/stoop-night.py after scripts/stoop-house.cjs.
// A tap on a lit window turns that one's light off, another tap brings it back (owner, Dec 2026). Only on your own screen, and they're all on again next time.
const layers = [...document.querySelectorAll('.yd-nt [data-w]')], load = () => layers.forEach((i) => { if (!i.src) i.src = i.dataset.src; });
document.querySelector('.yd-wins')?.addEventListener('click', (e) => {
  const b = e.target.closest('.yd-win'); if (!b) return;
  load();
  const off = b.getAttribute('aria-pressed') === 'true';
  b.setAttribute('aria-pressed', String(!off));
  layers.forEach((i) => { if (i.dataset.w === b.dataset.win) i.classList.toggle('out', off); });
});
// The moon in its real shape tonight (owner, Dec 2026). moonAt() = how far round it is: 0 new, .25 half (right side lit), .5 full, .75 half (left side lit); the
// moon's place in the sky minus the sun's, good to about an hour. ?moon=.5 to look at one.
export function moonAt(t = Date.now()) {
  const d = t / 864e5 - 10957.5, R = Math.PI / 180, s = (a) => Math.sin(a * R), g = 357.529 + .98560028 * d, sun = 280.459 + .98564736 * d + 1.915 * s(g) + .02 * s(2 * g);
  const L = 218.316 + 13.17639648 * d, M = 134.963 + 13.06499295 * d, F = 93.272 + 13.2293502 * d, D = L - (280.459 + .98564736 * d);
  const moon = L + 6.289 * s(M) + 1.274 * s(2 * D - M) + .658 * s(2 * D) + .214 * s(2 * M) - .186 * s(g) - .114 * s(2 * F);
  return ((((moon - sun) / 360) % 1) + 1) % 1;
}
function drawMoon() {
  const el = document.querySelector('.yd-moon'); if (!el) return;
  const q = new URLSearchParams(location.search).get('moon'), p = (q === null ? moonAt() : (+q || 0) % 1), r = 30, c = Math.cos(2 * Math.PI * p), lit = (1 - c) / 2, up = p < .5;
  // the lit side's edge, then back along the shadow's
  const d = `M0 ${-r}A${r} ${r} 0 0 ${up ? 1 : 0} 0 ${r}A${(r * Math.abs(c)).toFixed(2)} ${r} 0 0 ${(c > 0) === up ? 0 : 1} 0 ${-r}Z`;
  const html = `<defs><radialGradient id="ydMg"><stop offset=".24" stop-color="#a8c0ff" stop-opacity=".42"/><stop offset=".55" stop-color="#8fa9f0" stop-opacity=".13"/><stop offset="1" stop-color="#8fa9f0" stop-opacity="0"/></radialGradient><clipPath id="ydMc"><path d="${d}"/></clipPath></defs>`
    + `<circle r="110" fill="url(#ydMg)" opacity="${(.15 + .85 * lit).toFixed(2)}"/><circle r="${r}" fill="#2b3a70"/><g clip-path="url(#ydMc)"><circle r="${r + 1}" fill="#fff2cc"/>${[[-9, -8, 8], [10, 6, 6], [-4, 13, 4.5], [12, -12, 4]].map(([x, y, a]) => `<circle cx="${x}" cy="${y}" r="${a}" fill="#e6d4a8"/>`).join('')}</g>`;
  if (el.dataset.d !== d) { el.dataset.d = d; el.innerHTML = html; }
}
drawMoon(); setInterval(drawMoon, 6e5);
if (window.ydSky) {
  if (document.getElementById('ydScene').classList.contains('dark')) setTimeout(load, 1500);      // ready before the first tap
  setInterval(() => { if (!document.hidden) window.ydSky(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) window.ydSky(); });
}
