// Brings a press-conference scene (src/components/PressStage.astro) to life: swaps the mouths, eases the skin round
// them, blinks, nods with the voice. One stage(svg) per scene; feed it with say(shape, level) as the sound plays.
import { FIT, skin } from './press-mouths.js';
export function stage(svg) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s) => svg.querySelector(s), head = $('.pr-head'), body = $('.pr-body'), patch = $('.pr-skin');
  const eyes = [...svg.querySelectorAll('.pr-eye')], brows = [...svg.querySelectorAll('.pr-brow')], mouths = [...svg.querySelectorAll('.pr-m')];
  let shape = 0, fit = [...FIT[1], 0], level = 0, lift = 0, tilt = 0, aim = 0, turnAt = 0, blinkAt = 1500, last = 0, raf = 0, was = '', seen = true;
  const set = (n) => { if (n === shape) return; shape = n; mouths.forEach((m) => m.toggleAttribute('hidden', +m.dataset.m !== n)); };
  const put = (el, v) => el && el.setAttribute('transform', v);
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(50, t - last || 16); last = t;
    const g = 1 - Math.exp(-dt / 28), to = FIT[shape];
    fit = fit.map((v, i) => v + ((to[i] ?? 0) - v) * g);
    const d = skin(...fit); if (d !== was) patch.setAttribute('d', was = d);
    // blink every few seconds, sometimes twice
    if (t > blinkAt + 150) blinkAt = t + (Math.random() < .18 ? 180 : 2200 + Math.random() * 3200);
    const b = t > blinkAt ? Math.max(.1, Math.abs((t - blinkAt) / 75 - 1)) : 1;
    eyes.forEach((e) => { const y = +e.getAttribute('cy'); put(e, `translate(0 ${(y * (1 - b)).toFixed(2)}) scale(1 ${b.toFixed(3)})`); });
    if (calm.matches) return;
    lift += (level - lift) * (1 - Math.exp(-dt / 90));
    if (t > turnAt) { turnAt = t + 900 + Math.random() * 1900; aim = level > .15 ? (Math.random() * 2 - 1) * 2.4 : (Math.random() * 2 - 1) * .7; }
    tilt += (aim - tilt) * (1 - Math.exp(-dt / 260));
    const breath = Math.sin(t / 900) * 1.1;
    put(head, `translate(0 ${(breath * .8 - lift * 5).toFixed(2)}) rotate(${tilt.toFixed(2)} 249 350)`);
    put(body, `translate(0 ${breath.toFixed(2)})`);
    brows.forEach((e) => put(e, `translate(0 ${(-Math.max(0, lift - .55) * 14).toFixed(2)})`));
  }
  const go = (on) => { cancelAnimationFrame(raf); if (on) { last = 0; raf = requestAnimationFrame(frame); } };
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; go(seen); }).observe(svg);
  set(1);
  return { say(n, l = 0) { set(n); level = l; }, get shape() { return shape; } };
}
