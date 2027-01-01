// Washers: the sounds, worked out note by note, no files. The one that matters (owner, Dec 2026): a washer hitting the silver Folgers can,
// a loud metal-on-metal dink, and a rattle when it lands on others already in there. sample() needs no page (scripts/washers-sounds.mjs makes clips).
import { effectSound } from './audio-mix.js';
const RATE = 44100, TAU = Math.PI * 2;
// each hit rings at a few pitches that don't fit together, which is what makes it sound like metal: [Hz, how loud, seconds to fade]
const TIN = [[1130, 0.5, 0.2], [1870, 0.8, 0.26], [2940, 1, 0.3], [4310, 0.75, 0.2], [5870, 0.5, 0.13], [7900, 0.3, 0.07]];   // the can
const RING = [[3380, 0.8, 0.2], [5120, 1, 0.24], [7640, 0.6, 0.14], [10400, 0.3, 0.07]];                                    // washer on washer
// owner, Dec 2026: only the can is high. Wood = a flat, low knock with no ring; the lawn = a soft, quiet thud with no click in it.
const WOOD = [[215, 1, 0.032], [330, 0.75, 0.024], [505, 0.3, 0.014]], PLASTIC = [[165, 1, 0.045], [390, 0.7, 0.03], [610, 0.35, 0.018]], WALK = [[260, 0.8, 0.02], [540, 0.4, 0.012]];
// a soft landing: a low note that sinks as it fades, plus muffled noise (cut = nothing much above this many Hz)
function thud(out, at, [from, to, fade], vol, [noise, cut, last]) {
  const a = Math.round(at * RATE), n = Math.min(out.length - a, Math.round(Math.max(fade, last) * 6 * RATE)), q = 1 - Math.exp(-TAU * cut / RATE); let ph = 0, u = 0, w = 0;
  for (let i = 0; i < n; i++) { const t = i / RATE, up = Math.min(1, i / 160); ph += TAU * (to + (from - to) * Math.exp(-t / 0.03)) / RATE; u += q * (Math.random() * 2 - 1 - u); w += q * (u - w); out[a + i] += up * vol * (Math.sin(ph) * Math.exp(-t / fade) + w * noise * Math.exp(-t / last)); }
}
function strike(out, at, modes, vol, { click = 0.4, hiss = 0.003, bend = 1 } = {}) {
  const a = Math.round(at * RATE);
  for (const [f, v, d] of modes) { const ph = Math.random() * TAU, n = Math.min(out.length - a, Math.round(d * 5 * RATE)), w = TAU * f * bend / RATE; for (let i = 0; i < n; i++) out[a + i] += Math.sin(ph + w * i) * v * vol * Math.exp(-i / RATE / d * 1.25) * Math.min(1, i / 20); }
  const n = Math.round(hiss * 6 * RATE); let last = 0; for (let i = 0; i < n && a + i < out.length; i++) { const r = Math.random() * 2 - 1; out[a + i] += (r - last * 0.5) * click * vol * Math.exp(-i / RATE / hiss); last = r; }
}
// kind = 'tin' | 'wood' | 'grass' | 'walk' | 'bush', v = how hard (0-1), more = washers already in the can
export function sample(kind, v = 1, more = 0) {
  const out = new Float32Array(Math.round(RATE * (kind === 'tin' ? 1.5 : 0.5))), hard = 0.25 + 0.75 * v, bend = 0.97 + Math.random() * 0.06;
  if (kind === 'tin') {
    strike(out, 0, TIN, 0.2 * hard, { click: 1.1, hiss: 0.0022, bend });
    // they jump and settle: quick clinks, closer together and softer, some on the can, most on each other
    if (more) { let t = 0.045, gap = 0.085, vol = 0.15 * hard; for (let i = 0; i < 4 + Math.min(5, more * 2); i++) { strike(out, t, Math.random() < 0.35 ? TIN : RING, vol * (0.7 + Math.random() * 0.5), { click: 0.9, hiss: 0.0015, bend: 0.94 + Math.random() * 0.12 }); t += gap * (0.7 + Math.random() * 0.6); gap *= 0.84; vol *= 0.8; } }
  } else if (kind === 'wood') { strike(out, 0, WOOD, 0.4 * hard, { click: 0, bend }); thud(out, 0, [240, 170, 0.02], 0.12 * hard, [2.5, 900, 0.008]); }
  else if (kind === 'walk') { strike(out, 0, WALK, 0.16 * hard, { click: 0, bend }); thud(out, 0, [200, 150, 0.02], 0.08 * hard, [3, 1400, 0.007]); }      // the sidewalk
  else if (kind === 'boom') { strike(out, 0, PLASTIC, 0.3 * hard, { click: 0, bend }); thud(out, 0, [190, 120, 0.03], 0.16 * hard, [2.5, 1000, 0.01]); }      // the boombox
  else if (kind === 'bush') thud(out, 0, [170, 120, 0.04], 0.07 * hard, [7, 1300, 0.07]);              // the bushes along the house
  else thud(out, 0, [220, 130, 0.045], 0.19 * hard, [4, 620, 0.035]);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.5) * 0.85;
  return out;
}

let ctx = null, stale = false, hidden = 0;
export let on = (() => { try { return localStorage.getItem('ws-sound') !== '0'; } catch { return true; } })();
export const setOn = (v) => { on = v; try { localStorage.setItem('ws-sound', v ? '1' : '0'); } catch {} if (v) wake(); };
// phones only let a page make noise after a tap, and lose it when you leave: every tap wakes it until it runs (same as poker-sound.js)
function wake() {
  if (!on) return; effectSound();
  try {
    if (stale) { stale = false; ctx?.close(); ctx = null; }
    if (!ctx || ctx.state !== 'running') { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => {}); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); }
  } catch {}
}
export function listen() {
  ['pointerdown', 'touchend', 'click'].forEach((e) => addEventListener(e, wake, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidden = Date.now(); else if (ctx && Date.now() - hidden > 1500) stale = true; });
}
const put = (data) => { const b = ctx.createBuffer(1, data.length, RATE), s = ctx.createBufferSource(); b.copyToChannel(data, 0); s.buffer = b; s.connect(ctx.destination); s.start(); };
const ready = () => on && ctx?.state === 'running' && !stale;
export const play = (kind, v, more) => { if (ready()) { effectSound(); put(sample(kind, v, more)); } };
export const cheer = async (id) => { if (!ready()) return; const { effect } = await import('./run-or-pass-music.js'); const r = effect(id), b = ctx.createBuffer(1, r.data.length, r.rate), s = ctx.createBufferSource(); b.copyToChannel(r.data, 0); s.buffer = b; s.connect(ctx.destination); s.start(); };
