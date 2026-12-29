// Plays a press-conference clip through the avatar: his answers move the mouth, during a question he wears his resting
// face. One <audio> for everything, because an iPhone only lets a sound start on its own in a player a tap has woken.
//   show(parts)  parts = [{ kind: 'q' | 'a', i, x, rest, shapes?, level?, brow?, from?, to? }] (from press-sound / lipsync)
//                rest = the mouth he wears while that part has him quiet
//   load(clip, url)  a posted one: press-tape.js unpack() + its MP3 (the first play() must come from a tap)
//   on = { part(p or null), tick(t, dur), state(playing), end(), heard(t) = the sound is running at t }
import { STEP } from './lipsync.js';
import { REST } from './press-mouths.js';
import { join, wav } from './press-sound.js';

export function player(man, on = {}) {
  const aud = new Audio(); let clip = null, url = '', raf = 0, rest = 1, now, done = false; // done = he has just finished an answer
  const face = () => man.say(done && rest === REST.smile ? REST.big : rest, 0);
  const part = (p) => { if (p !== now) { now = p; on.part?.(p || null); } };
  function draw() {
    const t = Math.max(0, Math.min(aud.currentTime - (clip.lag || 0), clip.dur)), p = clip.parts.find((q) => t >= q.at && t < q.end);
    if (p?.rest) rest = p.rest;
    const f = p?.kind === 'a' ? Math.floor((t - p.at) / STEP) : -1;
    if (p) done = p.kind === 'a' && f > p.to; // held through the quiet after it
    if (p?.kind === 'a' && f >= p.from && f <= p.to) man.say(p.shapes[f], p.level[f], p.brow && { up: p.brow.up[f], turn: p.brow.turn[f] }); else face();
    part(aud.paused ? null : p); on.tick?.(t, clip.dur);
  }
  const loop = () => { if (!clip || aud.paused) return; draw(); raf = requestAnimationFrame(loop); };
  const still = () => { cancelAnimationFrame(raf); if (clip) { draw(); face(); on.state?.(false); } };
  aud.onplay = () => { if (!clip) return; on.state?.(true); cancelAnimationFrame(raf); loop(); };
  aud.ontimeupdate = () => { if (clip && !aud.paused) on.heard?.(aud.currentTime - (clip.lag || 0)); }; // keeps going with the screen off
  aud.onpause = still;
  aud.onended = () => { if (!clip) return; still(); on.end?.(); };
  return {
    wake() { if (!clip || aud.paused) { clip = null; aud.src = WAKE; aud.play().catch(() => {}); } },
    show(parts, gap) { this.stop(); clip = join(parts, gap); if (url) URL.revokeObjectURL(url); aud.src = url = URL.createObjectURL(clip.blob); on.tick?.(0, clip.dur); },
    load(tape, src) { this.stop(); clip = tape; aud.preload = 'metadata'; aud.src = src; on.tick?.(0, clip.dur); },
    stop() { aud.pause(); cancelAnimationFrame(raf); clip = null; done = false; part(null); face(); },
    play: () => aud.play(), pause: () => aud.pause(),
    seek(k) { if (clip) { aud.currentTime = k * clip.dur + (clip.lag || 0); draw(); } },
    rest(n) { rest = n; done = false; if (aud.paused || !clip) face(); },
    get clip() { return clip; },
    get paused() { return aud.paused; },
  };
}
const WAKE = typeof window === 'undefined' ? '' : URL.createObjectURL(wav(new Float32Array(2205))); // a blink of silence
