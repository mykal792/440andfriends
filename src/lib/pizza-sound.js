// Pennsylvania Pizza Party: the sounds, made in the browser, no files. play('plop'), fire(true) = the oven's rumble while it bakes.
import { effectSound } from './audio-mix.js';
let ctx = null, stale = false, hidden = 0, hiss = null, oven = null;
export let on = (() => { try { return localStorage.getItem('pz-sound') !== '0'; } catch { return true; } })();
export function setOn(v) { on = v; try { localStorage.setItem('pz-sound', v ? '1' : '0'); } catch {} if (v) wake(); else fire(false); }
// phones only let a page make noise after a tap, and lose it when you leave: every tap wakes it until it runs (same as washers-sound.js)
function wake() {
  if (!on) return; effectSound();
  try { if (stale) { stale = false; oven = null; ctx?.close(); ctx = null; } if (!ctx || ctx.state !== 'running') { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => {}); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } } catch {}
}
export function listen() {
  ['pointerdown', 'touchend', 'click'].forEach((e) => addEventListener(e, wake, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { hidden = Date.now(); fire(false); } else if (ctx && Date.now() - hidden > 1500) stale = true; });
}
const ready = () => on && ctx?.state === 'running' && !stale;
const noiseBuf = () => { if (hiss?.ctx !== ctx) { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss = { ctx, b }; } return hiss.b; };
function tone(at, len, f0, f1, vol, type = 'sine') { const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02); }
function noise(at, len, f, vol, type = 'lowpass', q = 0.8) { const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.5); s.stop(t + len); }
const tune = (notes, step, len, vol, type = 'triangle') => notes.forEach((f, i) => tone(i * step, len, f, f, vol, type));
const SOUND = {
  roll: () => { noise(0, 0.16, 260, 0.35); tone(0, 0.1, 95, 75, 0.12); },
  squish: () => { noise(0, 0.1, 700, 0.12); tone(0, 0.1, 210 + Math.random() * 60, 120, 0.08); },
  squirt: () => { noise(0, 0.1, 620 + Math.random() * 500, 0.16, 'bandpass', 1.6); tone(0, 0.09, 120 + Math.random() * 50, 78, 0.07, 'sawtooth'); },   // out of the bottle
  sprinkle: () => noise(0, 0.05, 5200 + Math.random() * 1800, 0.05, 'bandpass', 2),
  plop: () => { const f = 300 + Math.random() * 160; tone(0, 0.13, f, f * 0.42, 0.28); noise(0, 0.03, 1600, 0.1); },
  pop: () => tone(0, 0.08, 420, 880, 0.14),
  tap: () => tone(0, 0.05, 620, 560, 0.08, 'triangle'),
  done: () => tune([523, 659, 784], 0.09, 0.22, 0.16),
  ding: () => { tone(0, 1.1, 1568, 1568, 0.2); tone(0, 0.7, 3136, 3136, 0.06); tone(0.16, 1.1, 1568, 1568, 0.14); },
  whoosh: () => noise(0, 0.45, 900, 0.2, 'bandpass', 0.7),
  cut: () => { noise(0, 0.09, 3200, 0.14, 'bandpass', 1.4); tone(0, 0.07, 190, 110, 0.14); },
  chomp: () => { noise(0, 0.07, 1500, 0.3); tone(0, 0.09, 170, 85, 0.25); noise(0.09, 0.05, 2600, 0.1, 'bandpass'); },
  good: () => { tone(0, 0.16, 300, 420, 0.14, 'triangle'); tone(0.17, 0.26, 420, 330, 0.14, 'triangle'); },          // mm-hmm
  love: () => tune([659, 784, 988, 1319], 0.08, 0.3, 0.15),
  yuck: () => { tone(0, 0.34, 190, 82, 0.13, 'sawtooth'); tone(0.3, 0.3, 120, 62, 0.11, 'sawtooth'); },
  duck: () => { tone(0, 0.1, 900, 1700, 0.14, 'square'); tone(0.14, 0.14, 1700, 800, 0.1, 'square'); },
  uhoh: () => { tone(0, 0.18, 392, 380, 0.15, 'triangle'); tone(0.22, 0.34, 294, 262, 0.15, 'triangle'); },
  party: () => { tune([523, 659, 784, 1047], 0.12, 0.3, 0.16); tone(0.5, 0.7, 1047, 1047, 0.14, 'triangle'); tone(0.5, 0.7, 1319, 1319, 0.12, 'triangle'); noise(0.45, 0.9, 4200, 0.06, 'bandpass'); },
};
export const play = (k) => { if (ready()) { effectSound(); SOUND[k]?.(); } };
export function fire(go) {
  if (!go) { if (oven) { try { oven.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); oven.s.stop(ctx.currentTime + 0.8); } catch {} oven = null; } return; }
  if (oven || !ready()) return; const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); s.loop = true; b.type = 'lowpass'; b.frequency.value = 190; g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.6); s.connect(b).connect(g).connect(ctx.destination); s.start(); oven = { s, g };
}
