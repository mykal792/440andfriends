// Eyebrows for the press conference: listens to how an answer is said (loud, high, fast, or flat) and gives a brow look
// for every 1/100 s. Sound only, never the words, so it can tell "fired up" from "flat" well, but angry from excited only
// roughly: the question's mood (good / flat / bad) breaks that tie. Pure math, so node can run it too.
//   hear(x, rate)          -> one answer's phrases + punches (once per recording)
//   brows(v, all, mood)    -> { up, turn } per frame. up: 1 = raised high. turn: 1 = inner ends down (angry), -1 = inner ends up
//                             (worried). all = every answer he gave so far: he's measured against himself, not other people
import { STEP } from './lipsync.js';
const mid = (a) => { if (!a.length) return 0; const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const MAD = .5, SURE = .5; // owner: angry stays mild in case it misreads. The most the brows turn in, and how fired up he has to be first
const LOW = 70, HIGH = 420, PAUSE = 28, LONG = 260, SHORT = 45; // voice range in Hz; frames: a pause, the longest and shortest phrase

export function hear(x, rate) {
  const N = Math.max(1, Math.ceil(x.length / (rate * STEP))), hop = rate * STEP;
  const raw = new Float32Array(N), E = new Float32Array(N), P = new Float32Array(N); // loudness (dB), pitch (semitones, 0 = none)
  for (let f = 0; f < N; f++) { let s = 0; const a = Math.round(f * hop), b = Math.min(x.length, Math.round(a + hop)); for (let i = a; i < b; i++) s += x[i] * x[i]; raw[f] = 10 * Math.log10(s / Math.max(1, b - a) + 1e-10); }
  for (let f = 0; f < N; f++) { let s = 0, n = 0; for (let k = -3; k <= 3; k++) if (f + k >= 0 && f + k < N) { s += raw[f + k]; n++; } E[f] = s / n; }
  const loud = [...E].sort((a, b) => a - b), top = loud[Math.floor(.95 * (N - 1))], quiet = Math.max(top - 26, Math.min(loud[Math.floor(.08 * (N - 1))] + 7, top - 12));

  // pitch: how far the wave has to slide to match itself, on a thinned-out copy
  const skip = Math.max(1, Math.round(rate / 9000)), r = rate / skip, y = new Float32Array(Math.floor(x.length / skip));
  for (let i = 0; i < y.length; i++) { let s = 0; for (let k = 0; k < skip; k++) s += x[i * skip + k]; y[i] = s / skip; }
  const W = Math.round(r * .035), a0 = Math.floor(r / HIGH), a1 = Math.ceil(r / LOW), fit = new Float32Array(a1 + 2);
  for (let f = 0; f < N; f += 2) {
    const at = Math.round(f * STEP * r - (W + a1) / 2); if (E[f] < quiet + 4 || at < 0 || at + W + a1 + 1 >= y.length) continue;
    let e0 = 0, e1 = 0, best = 0; for (let i = 0; i < W; i++) { e0 += y[at + i] ** 2; e1 += y[at + a0 + i] ** 2; }
    for (let l = a0; l <= a1; l++) {
      let s = 0; for (let i = 0; i < W; i++) s += y[at + i] * y[at + l + i];
      fit[l] = s / Math.sqrt(e0 * e1 + 1e-12); if (fit[l] > best) best = fit[l];
      e1 += y[at + l + W] ** 2 - y[at + l] ** 2;
    }
    if (best < .6) continue;
    let l = a0; while (l < a1 && !(fit[l] > best * .88 && fit[l] >= fit[l + 1])) l++; // the first good match, so not an octave low
    P[f] = 12 * Math.log2(r / l / 55); if (f + 1 < N) P[f + 1] = P[f];
  }
  const pitch = (a, b) => { const v = []; for (let f = Math.max(0, a); f < Math.min(N, b); f++) if (P[f]) v.push(P[f]); return v.length > 5 ? mid(v) : 0; };

  // phrases: split at pauses, then a long run at its quietest spot
  const cuts = []; let from = -1, still = 0;
  for (let f = 0; f <= N; f++) {
    if (f < N && E[f] > quiet) { if (from < 0) from = f; still = 0; } else if (from >= 0 && (++still >= PAUSE || f === N)) { cuts.push([from, f - still + 1]); from = -1; still = 0; }
  }
  const split = ([a, b]) => { if (b - a <= LONG) return [[a, b]]; let q = a + 80; for (let f = a + 80; f < b - 80; f++) if (E[f] < E[q]) q = f; return [...split([a, q]), ...split([q, b])]; };
  const phrases = cuts.flatMap(split).filter(([a, b]) => b - a >= SHORT / 2).map(([a, b]) => {
    let s = 0, n = 0, beats = 0, low = 99, high = -99;
    for (let f = a; f < b; f++) {
      if (E[f] > quiet + 6) { s += E[f]; n++; }
      if (E[f] < low) { low = E[f]; high = low; } if (E[f] > high) high = E[f]; if (high - low > 4 && E[f] < high - 2) { beats++; low = E[f]; high = low; } // a syllable
    }
    const p = pitch(a, b), end = pitch(b - 25, b);
    return { a, b, loud: n ? s / n : quiet, pitch: p, fast: beats / ((b - a) * STEP), rise: p && end ? end - p : 0 };
  });
  // punches: the words he leans on (a jump in loudness, or in pitch, over the second around it)
  const hits = []; let run = 0;
  phrases.forEach((h) => { for (let f = h.a; f < h.b; f++) {
    const k = E[f] - h.loud + (P[f] && h.pitch ? Math.min(6, Math.max(0, P[f] - h.pitch)) : 0); run = k > 6 ? run + 1 : 0;
    if (run === 5 && (!hits.length || f - hits.at(-1) > 110)) hits.push(f - 5);
  } });
  return { N, phrases, hits };
}

export function brows(v, all = [v], mood = 'flat') {
  const every = all.flatMap((o) => o.phrases), usual = (k) => mid(every.map((h) => h[k]).filter(Boolean)), L = usual('loud'), T = usual('pitch'), F = usual('fast');
  const up = new Float32Array(v.N), turn = new Float32Array(v.N), lean = { good: 1, bad: -1 }[mood] || 0;
  let was = 0;
  v.phrases.forEach((h) => {
    const l = (h.loud - L) / 4, p = h.pitch && T ? (h.pitch - T) / 3 : 0, s = F ? (h.fast - F) / 2.5 : 0;
    const heat = .5 * l + .4 * p + .2 * s;                                // fired up (+) or flat (-), next to his usual
    const joy = lean * .45 + clamp(.45 * (p - l), -.8, .8);                // a voice that climbs = excited, loud without climbing = angry
    let u = 0, t = 0;
    if (heat > .3) { const k = clamp(.45 + heat * .55); if (joy >= -.15) u = k; else t = heat > SURE ? k * MAD : .2; }
    else if (heat < -.35) { const k = clamp(.25 - heat * .5); if (lean < 0) { t = -k; u = k * .3; } else u = -k * .3; } // down about it, or relaxed
    else { t = lean < 0 ? .15 : 0; u = lean > 0 ? .25 : 0; }
    if (h.rise > 3 && t <= .25) { u = Math.max(u, .6); t = Math.min(t, 0); }  // ends going up, like a question
    for (let f = was; f < v.N; f++) { up[f] = u; turn[f] = t; }           // held through the pause that follows
    was = Math.max(0, h.b - 4);
  });
  // a leaned-on word: angry brows dig in, any other pair hops
  v.hits.forEach((at) => { for (let k = 0; k < 34 && at + k < v.N; k++) { const w = Math.sin(Math.PI * k / 34) * .45, f = at + k; if (turn[f] > .2) turn[f] = Math.min(MAD * 1.2, turn[f] + w * .4); else up[f] = Math.min(1.25, up[f] + w); } });
  return { up, turn };
}
