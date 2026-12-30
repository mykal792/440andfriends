// Plays a press-conference clip through the avatar: his answers move the mouth, during a question he wears his resting
// face. One <audio> for everything, because an iPhone only lets a sound start on its own in a player a tap has woken.
//   show(parts)  parts = [{ kind: 'q' | 'a', i, x, rest, shapes?, level?, brow?, from?, to? }] (from press-sound / lipsync)
//                rest = the mouth he wears while that part has him quiet
//   load(clip, url)  a posted one: press-tape.js unpack() + its MP3 (the first play() must come from a tap)
//        frame = { before: [piece], after: [piece] }, piece = { kind, src, dur, by? }: sounds played round it (theme, sign-off).
//        The bar runs over all of them; clip times (p.at, heard, jump) stay the recording's own
//   on = { part(p or null), tick(t, dur), state(playing), end(), heard(t) = the sound is running at t,
//          piece(kind, t) = where we are inside a frame piece ('main' = the recording itself) }
import { STEP } from './lipsync.js';
import { REST } from './press-mouths.js';
import { join, wav } from './press-sound.js';

export function player(man, on = {}) {
  const aud = new Audio(); let clip = null, url = '', raf = 0, rest = 1, now, done = false; // done = he has just finished an answer
  // the sounds in order, each with where it starts on the bar (at); k = the one in aud, goal = where to start once it has loaded
  let segs = [], k = 0, goal = null, held = new Map(), going = false;
  const lag = () => segs[k].lag || 0, total = () => segs.at(-1).at + segs.at(-1).dur;
  const inside = () => Math.max(0, Math.min((goal ?? aud.currentTime) - lag(), segs[k].dur));
  const face = () => man.say(done && rest === REST.smile ? REST.big : rest, 0);
  const part = (p) => { if (p !== now) { now = p; on.part?.(p || null); } };
  function draw() {
    const g = segs[k], t = inside(); on.tick?.(g.at + t, total()); on.piece?.(g.kind, t);
    if (g.kind !== 'main') { if (k) rest = clip.parts.at(-1).rest || rest; done = k > 0; face(); part(aud.paused ? null : g.by && g); return; }
    const p = clip.parts.find((q) => t >= q.at && t < q.end);
    if (p?.rest) rest = p.rest;
    const f = p?.kind === 'a' ? Math.floor((t - p.at) / STEP) : -1;
    if (p) done = p.kind === 'a' && f > p.to; // held through the quiet after it
    if (p?.kind === 'a' && f >= p.from && f <= p.to) man.say(p.shapes[f], p.level[f], p.brow && { up: p.brow.up[f], turn: p.brow.turn[f] }); else face();
    part(aud.paused ? null : p);
  }
  const loop = () => { if (!clip || aud.paused) return; draw(); raf = requestAnimationFrame(loop); };
  const still = () => { cancelAnimationFrame(raf); if (clip) { draw(); face(); on.state?.(false); } };
  // the next sounds are fetched while this one plays, so there's no wait between them (a failed fetch = streamed instead)
  const fetchNext = () => segs.slice(k + 1).forEach(({ src }) => { if (held.has(src)) return; held.set(src, ''); const mine = held; fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { if (mine === held) held.set(src, URL.createObjectURL(b)); }).catch(() => {}); });
  // another sound in the same player, starting t seconds in
  function put(n, t) {
    k = n; goal = t + lag(); aud.preload = going ? 'auto' : 'metadata'; aud.src = held.get(segs[n].src) || segs[n].src;
    if (going) aud.play().catch((e) => { if (e.name !== 'AbortError') { going = false; still(); } });
  }
  const line = (list) => { let at = 0; segs = list.map((g) => { const o = { ...g, at }; at += g.dur; return o; }); held.forEach((u) => u && URL.revokeObjectURL(u)); held = new Map(); k = 0; goal = null; };
  function to(t) { // t = seconds on the bar
    const n = Math.max(0, segs.findLastIndex((g) => t >= g.at)), at = t - segs[n].at;
    if (n !== k) put(n, at); else if (goal !== null || !aud.readyState) goal = at + lag(); else aud.currentTime = at + lag();
    draw();
  }
  aud.onloadedmetadata = () => { if (goal !== null) { const t = goal; goal = null; if (t > .001) aud.currentTime = t; } };
  aud.onplay = () => { if (!clip) return; if (!going) { going = true; on.state?.(true); } fetchNext(); cancelAnimationFrame(raf); loop(); };
  aud.ontimeupdate = () => { if (clip && !aud.paused && segs[k].kind === 'main') on.heard?.(aud.currentTime - lag()); }; // keeps going with the screen off
  aud.onpause = () => { if (clip && aud.ended && k < segs.length - 1) return; going = false; still(); };
  aud.onended = () => { if (!clip) return; if (k < segs.length - 1) { going = true; put(k + 1, 0); return; } going = false; still(); on.end?.(); };
  // a frame sound that won't load is skipped, never a dead end
  aud.onerror = () => { if (clip && going && segs[k].kind !== 'main' && k < segs.length - 1) put(k + 1, 0); };
  return {
    wake() { if (!clip || aud.paused) { clip = null; aud.src = WAKE; aud.play().catch(() => {}); } },
    show(parts, gap) { this.stop(); clip = join(parts, gap); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(clip.blob); line([{ kind: 'main', src: url, dur: clip.dur }]); aud.src = url; on.tick?.(0, clip.dur); },
    load(tape, src, { before = [], after = [] } = {}) { this.stop(); clip = tape; line([...before, { kind: 'main', src, dur: tape.dur, lag: tape.lag }, ...after]); aud.preload = 'metadata'; aud.src = segs[0].src; on.tick?.(0, total()); },
    stop() { going = false; aud.pause(); cancelAnimationFrame(raf); clip = null; done = false; part(null); face(); },
    play() { return aud.play(); }, pause: () => aud.pause(),
    seek(f) { if (clip) to(f * total()); },
    jump(t) { if (clip) to(segs.find((g) => g.kind === 'main').at + t); }, // seconds into the recording
    rest(n) { rest = n; done = false; if (aud.paused || !clip) face(); },
    get clip() { return clip; },
    get paused() { return aud.paused; },
  };
}
// the football + the dark part of the line under a seek bar, k = 0 to 1
export const rail = (input, k) => { const st = input.parentElement.style; st.setProperty('--at', `${100 * k}%`); st.setProperty('--k', k); };
const WAKE = typeof window === 'undefined' ? '' : URL.createObjectURL(wav(new Float32Array(2205))); // a blink of silence
