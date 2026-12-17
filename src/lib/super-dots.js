// Super Dots come alive: the animated dots (440-data docs/super-dots/<name>.svg, made by animate_super_dots.cjs).
// Call liveDots(root) once the dots are on the page.
// - A "calm" dot (class calm: the small ones on the Big Dots cards) stands still. It gives one hop when it first
//   shows up, then only moves when you play with it (owner, Dec 2026: ten dots jumping at once was too busy).
// - Any other dot (the big one in an opened card) keeps its own motion (looking around, blinking, drift) and
//   hops now and then at random (3-9 s apart, never two in step).
// Playing with a dot (any dot): tap = a hop; quick taps in a row = higher hops, the third one flips him;
// press and hold = he squashes down, let go = a big hop with a flip; a mouse passing over = a quick glance + blink.
// Faces go with it: a hop = surprised (brows up, eyes wide), a flip = a laugh, holding = eyes squeezed; one brow cocks
// at a passing mouse, and on a mouse every dot near the pointer turns its face toward it.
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
  if (flip) laugh(svg, 4); else surprise(svg, t);
}
// faces (owner, Dec 2026: more expressions): script animations sit over the dot's own CSS face for a moment
const anim = (svg, sel, frames, o) => svg.querySelectorAll(sel).forEach((el) => el.animate(frames, { easing: 'ease-in-out', ...o }));
// surprised: brows shoot up, eyes go wide, the mouth goes small
export function surprise(svg, t = 700) {
  anim(svg, '.bm, .gl', [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)', offset: 0.2 }, { transform: 'translateY(-7px)', offset: 0.7 }, { transform: 'translateY(0)' }], { duration: t });
  anim(svg, '.em', [{ transform: 'scale(1)' }, { transform: 'scale(1.4)', offset: 0.2 }, { transform: 'scale(1.3)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: t });
  anim(svg, '.mouth', [{ transform: 'scale(1)' }, { transform: 'scale(.6)', offset: 0.2 }, { transform: 'scale(.65)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: t });
}
// a laugh: eyes squeezed shut, the mouth opening and closing, brows up
export function laugh(svg, n = 5) {
  const t = 190 * n, m = [{ transform: 'scale(1,1)' }];
  for (let i = 0; i < n; i++) m.push({ transform: 'scale(1.2,1.6)', offset: (i + 0.5) / n }, { transform: 'scale(1.03,.92)', offset: (i + 1) / n - 0.001 });
  m.push({ transform: 'scale(1,1)' });
  anim(svg, '.mouth', m, { duration: t, easing: 'linear' });
  anim(svg, '.em', [{ transform: 'scale(1)' }, { transform: 'scale(1.15,.3)', offset: 0.1 }, { transform: 'scale(1.15,.3)', offset: 0.9 }, { transform: 'scale(1)' }], { duration: t });
  anim(svg, '.bm, .gl', [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)', offset: 0.1 }, { transform: 'translateY(-3px)', offset: 0.9 }, { transform: 'translateY(0)' }], { duration: t });
}
// one brow cocked (a mouse passing over)
const cock = (svg) => {
  const b = svg.querySelectorAll('.bm'), last = b[b.length - 1];
  last?.animate([{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-6px) rotate(-8deg)', offset: 0.3 }, { transform: 'translateY(-6px) rotate(-8deg)', offset: 0.75 }, { transform: 'translateY(0) rotate(0)' }], { duration: 1000, easing: 'ease-in-out' });
  anim(svg, '.gl', [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)', offset: 0.3 }, { transform: 'translateY(-3px)', offset: 0.75 }, { transform: 'translateY(0)' }], { duration: 1000 });
};
const blink = (svg, delay = 0) => svg.querySelectorAll('.eye').forEach((e) => e.animate(
  [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.1)', offset: 0.5 }, { transform: 'scaleY(1)' }], { duration: 180, delay }));
const glance = (svg, dir) => {
  const f = svg.querySelector('.face');
  f?.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${4 * dir}px,-1px)`, offset: 0.25 },
    { transform: `translate(${4 * dir}px,-1px)`, offset: 0.7 }, { transform: 'translate(0,0)' }], { duration: 900, easing: 'ease-in-out' });
  blink(svg, 250);
  cock(svg);
};

function play(svg) {
  let n = 0, last = 0, down = 0, squash = null;
  svg.addEventListener('pointerdown', (e) => {
    down = e.timeStamp;
    const b = svg.querySelector('.bounce');
    squash = b?.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.2,.76)' }], { duration: 450, easing: 'ease-out', fill: 'forwards' });
    // gritting his teeth while he winds up: eyes squeezed, brows down
    squash.parts = [...svg.querySelectorAll('.em')].map((el) => el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1,.35)' }], { duration: 300, fill: 'forwards' }))
      .concat([...svg.querySelectorAll('.bm, .gl')].map((el) => el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(2px)' }], { duration: 300, fill: 'forwards' })));
  });
  const letGo = (e) => {
    if (!squash) return;
    squash.cancel(); squash.parts?.forEach((a) => a.cancel()); squash = null;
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

// on a mouse, dots near the pointer turn to look at it (owner: "I like the way they interact with the mouse")
const LIVE = new Set();
let gazeOn = false, raf = 0, px = 0, py = 0;
function gazeAll() {
  raf = 0;
  LIVE.forEach((svg) => {
    if (!svg.isConnected) { LIVE.delete(svg); return; }
    const g = svg.querySelector('.gaze'); if (!g) return;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2), d = Math.hypot(dx, dy), reach = Math.max(260, r.width * 3);
    if (d > reach || d < 4) { g.style.transform = ''; return; }
    const k = Math.min(1, d / (r.width * 0.6)) * 5 / d;   // up to 5 units toward the pointer
    g.style.transform = `translate(${(dx * k).toFixed(2)}px,${(dy * k * 0.7).toFixed(2)}px)`;
  });
}
function gaze() {
  if (gazeOn || !matchMedia('(hover: hover) and (pointer: fine)').matches || RM()) return;
  gazeOn = true;
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; px = e.clientX; py = e.clientY; raf ||= requestAnimationFrame(gazeAll); }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => LIVE.forEach((s) => { const g = s.querySelector('.gaze'); if (g) g.style.transform = ''; }));
}

export function liveDots(root = document) {
  gaze();
  let k = 0;
  root.querySelectorAll('svg[id^="sd-"]').forEach((svg) => {
    if (svg.dataset.live) return;
    svg.dataset.live = '1';
    svg.classList.add('live');
    LIVE.add(svg);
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
