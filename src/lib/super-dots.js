// Super Dots come alive: the animated dots (440-data docs/super-dots/<name>.svg, made by animate_super_dots.cjs).
// Call liveDots(root) once the dots are on the page.
// - A "calm" dot (class calm: the small ones on the Big Dots cards) stands still. It gives one hop when it first
//   shows up, then only moves when you play with it (owner, Dec 2026: ten dots jumping at once was too busy).
// - Any other dot (the big one in an opened card) keeps its own motion (looking around, blinking, drift) and
//   hops now and then at random (3-9 s apart, never two in step).
// Playing with a dot (any dot): tap = a hop; quick taps in a row = higher hops, the third one flips him;
// press and hold = he squashes down, let go = a big hop with a flip; a mouse passing over = a quick glance + blink.
// A tap on a dot never opens the card under it. Nothing hops on its own for people who ask for reduced motion.
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// the dot's middle in its own drawing units (the frame is centered on the body)
const mid = (svg) => { const v = svg.viewBox.baseVal; return [v.x + v.width / 2, v.y + v.height / 2]; };

// one hop driven from script (works on still dots too: script animations sit above the CSS ones)
export function poke(svg, power = 1, flip = false) {
  const b = svg.querySelector('.bounce'), w = svg.querySelector('.wander');
  if (!b || !w) return;
  const h = Math.round(14 * power), t = 560 + 140 * power, [cx, cy] = mid(svg);
  b.animate([
    { transform: 'translateY(0) scale(1,1)' },
    { transform: 'translateY(0) scale(1.14,.84)', offset: 0.14, easing: 'ease-out' },
    { transform: `translateY(${-h}px) scale(.93,1.08)`, offset: 0.48, easing: 'ease-in' },
    { transform: 'translateY(0) scale(1.1,.9)', offset: 0.8, easing: 'ease-out' },
    { transform: 'translateY(0) scale(1,1)' },
  ], { duration: t });
  if (flip) w.animate([
    { transform: 'rotate(0deg)', transformOrigin: `${cx}px ${cy}px` },
    { transform: 'rotate(0deg)', transformOrigin: `${cx}px ${cy}px`, offset: 0.18, easing: 'ease-in-out' },
    { transform: 'rotate(360deg)', transformOrigin: `${cx}px ${cy}px`, offset: 0.78 },
    { transform: 'rotate(360deg)', transformOrigin: `${cx}px ${cy}px` },
  ], { duration: t });
  // hair, brows and mustache trail the body
  svg.querySelectorAll('.lag').forEach((el) => el.animate([
    { transform: 'translateY(0) scaleY(1)' },
    { transform: `translateY(${Math.round(h * 0.25)}px) scaleY(.88)`, offset: 0.5 },
    { transform: `translateY(${-Math.round(h * 0.2)}px) scaleY(1.1)`, offset: 0.82 },
    { transform: 'translateY(0) scaleY(1)' },
  ], { duration: t, delay: 50, easing: 'ease-in-out' }));
  blink(svg, t * 0.45);
}
const blink = (svg, delay = 0) => svg.querySelectorAll('.eye').forEach((e) => e.animate(
  [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)', offset: 0.5 }, { transform: 'scaleY(1)' }], { duration: 180, delay }));
const glance = (svg, dir) => {
  const f = svg.querySelector('.face');
  f?.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${4 * dir}px,-1px)`, offset: 0.25 },
    { transform: `translate(${4 * dir}px,-1px)`, offset: 0.7 }, { transform: 'translate(0,0)' }], { duration: 900, easing: 'ease-in-out' });
  blink(svg, 250);
};

function play(svg) {
  let n = 0, last = 0, down = 0, squash = null;
  svg.addEventListener('pointerdown', (e) => {
    down = e.timeStamp;
    const b = svg.querySelector('.bounce');
    squash = b?.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.2,.76)' }], { duration: 450, easing: 'ease-out', fill: 'forwards' });
  });
  const letGo = (e) => {
    if (!squash) return;
    squash.cancel(); squash = null;
    if (e.type !== 'pointerup') return;
    if (e.timeStamp - down > 260) { n = 0; poke(svg, 2.3, true); return; }   // held: launch
    n = e.timeStamp - last < 480 ? n + 1 : 1;
    last = e.timeStamp;
    if (n >= 3) { n = 0; poke(svg, 1.9, true); } else poke(svg, 1 + 0.45 * (n - 1));
  };
  svg.addEventListener('pointerup', letGo);
  svg.addEventListener('pointercancel', letGo);
  svg.addEventListener('pointerleave', letGo);
  // a tap is for the dot, not the card or button around it
  svg.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  svg.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = svg.getBoundingClientRect();
    glance(svg, e.clientX < r.left + r.width / 2 ? -1 : 1);
  });
}

export function liveDots(root = document) {
  let k = 0;
  root.querySelectorAll('svg[id^="sd-"]').forEach((svg) => {
    if (svg.dataset.live) return;
    svg.dataset.live = '1';
    svg.classList.add('live');
    play(svg);
    if (RM()) return;
    if (svg.classList.contains('calm')) {   // one hello hop, in turn
      setTimeout(() => { if (svg.isConnected && svg.getClientRects().length) poke(svg, 0.8); }, 350 + 110 * k++);
      return;
    }
    const hop = () => { svg.classList.remove('hop'); svg.getBoundingClientRect(); svg.classList.add('hop'); };
    svg.addEventListener('animationend', (e) => { if (e.animationName.endsWith('-hop1')) svg.classList.remove('hop'); });
    const next = () => setTimeout(() => { if (!document.hidden && !svg.closest('[data-still]') && svg.getClientRects().length) hop(); next(); }, 3000 + Math.random() * 6000);
    setTimeout(() => { hop(); next(); }, 400 + Math.random() * 5000);
  });
}
