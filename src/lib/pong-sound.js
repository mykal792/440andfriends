// Beer pong: the sounds, worked out in the browser, no files. The ball on the plexiglass = a light, dry tock; on a rim = a hollow plastic tick; into the beer = a plop with a little spray;
// cups knocking = a soft dull knock; the lawn = next to nothing. sample() needs no page.
import { effectSound } from './audio-mix.js';
const RATE = 44100, TAU = Math.PI * 2;
function ring(out, at, modes, vol, click = 0.3) {
  const a = Math.round(at * RATE), bend = 0.97 + Math.random() * 0.06;
  for (const [f, v, d] of modes) { const n = Math.min(out.length - a, Math.round(d * 6 * RATE)); for (let i = 0; i < n; i++) out[a + i] += Math.sin(TAU * f * bend * i / RATE) * v * vol * Math.exp(-i / RATE / d) * Math.min(1, i / 14); }
  let last = 0; for (let i = 0; i < 260 && a + i < out.length; i++) { const r = Math.random() * 2 - 1; out[a + i] += (r - last * 0.6) * click * vol * Math.exp(-i / 60); last = r; }
}
function hush(out, at, vol, cut, fade) { const a = Math.round(at * RATE), q = 1 - Math.exp(-TAU * cut / RATE); let u = 0, w = 0; for (let i = 0; i < fade * 6 * RATE && a + i < out.length; i++) { u += q * (Math.random() * 2 - 1 - u); w += q * (u - w); out[a + i] += w * vol * Math.exp(-i / RATE / fade) * Math.min(1, i / 120); } }
function drop(out, at, from, to, len, vol) { const a = Math.round(at * RATE); let ph = 0; for (let i = 0; i < len * RATE && a + i < out.length; i++) { const t = i / RATE / len; ph += TAU * (from + (to - from) * t * t) / RATE; out[a + i] += Math.sin(ph) * vol * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7; } }
export function sample(kind, v = 1) {
  const out = new Float32Array(Math.round(RATE * 0.6)), hard = 0.25 + 0.75 * Math.min(1, v);
  if (kind === 'table') ring(out, 0, [[1240, 1, 0.012], [2130, 0.6, 0.008], [410, 0.5, 0.02]], 0.36 * hard, 0.5);
  else if (kind === 'rim') ring(out, 0, [[620, 1, 0.022], [1480, 0.8, 0.014], [2650, 0.4, 0.007]], 0.36 * hard, 0.6);
  else if (kind === 'cup') { ring(out, 0, [[240, 1, 0.026], [560, 0.6, 0.015]], 0.26 * hard, 0.12); hush(out, 0, 0.7 * hard, 1200, 0.02); }
  else if (kind === 'splash') { drop(out, 0, 330, 1150, 0.075, 0.34); drop(out, 0.085, 520, 1500, 0.045, 0.16); hush(out, 0, 1.1, 2600, 0.05); hush(out, 0.09, 0.4, 3400, 0.05); }
  else hush(out, 0, 1.3 * hard, 500, 0.03);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.6) * 0.85;
  return out;
}
let ctx = null, stale = false, hidden = 0;
export let on = (() => { try { return localStorage.getItem('bp-sound') !== '0'; } catch { return true; } })();
export const setOn = (v) => { on = v; try { localStorage.setItem('bp-sound', v ? '1' : '0'); } catch {} if (v) wake(); };
// phones only let a page make noise after a tap, and lose it when you leave: every tap wakes it until it runs (same as washers-sound.js)
function wake() {
  if (!on) return; effectSound();
  try { if (stale) { stale = false; ctx?.close(); ctx = null; } if (!ctx || ctx.state !== 'running') { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => {}); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } } catch {}
}
export function listen() {
  ['pointerdown', 'touchend', 'click'].forEach((e) => addEventListener(e, wake, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidden = Date.now(); else if (ctx && Date.now() - hidden > 1500) stale = true; });
}
const put = (data, rate = RATE) => { const b = ctx.createBuffer(1, data.length, rate), s = ctx.createBufferSource(); b.copyToChannel(data, 0); s.buffer = b; s.connect(ctx.destination); s.start(); };
const ready = () => on && ctx?.state === 'running' && !stale;
export const play = (kind, v) => { if (ready()) { effectSound(); put(sample(kind, v)); } };
export const cheer = async (id) => { if (!ready()) return; const { effect } = await import('./run-or-pass-music.js'); const r = effect(id); put(r.data, r.rate); };
