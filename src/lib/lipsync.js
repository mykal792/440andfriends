// Lip sync for the press conference: listens to a finished recording and picks one of the owner's six mouths for
// every 1/100 s. Pure math, no browser parts, so node can run it too.
//   1 closed (M, B, P, quiet)   2 slightly open, teeth (S, T, EE)   3 open   4 wide open (AH, loud)
//   5 small + round (OO, W)     6 top teeth on the lip (F, V)
// It works from the sound only, not the words: how loud he is, how much of it is hiss (S, F), and where the two
// main voice resonances sit (jaw open = the first one high; EE = the second high, OO = the second low). All of it is
// measured against the speaker's own recording, so a deep voice or a quiet mic gets the same treatment.
export const STEP = 0.01;                 // seconds per frame
const HOLD = 12;                          // a mouth stays up at least this many frames (owner: calmer, it moved too fast)
const LEAD = 0.04;                        // mouths lead the sound a touch, like a real one

// power spectrum of one windowed frame (radix-2 FFT, tables shared)
function fft(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), win = new Float32Array(n), rev = new Uint32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)); let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const re = new Float32Array(n), im = new Float32Array(n), out = new Float32Array(n / 2);
  return (x, at) => {
    for (let i = 0; i < n; i++) { re[rev[i]] = (x[at + i] || 0) * win[i]; im[i] = 0; }
    for (let s = 2; s <= n; s *= 2) for (let i = 0, h = s / 2, k = n / s; i < n; i += s) for (let j = 0; j < h; j++) {
      const a = i + j, b = a + h, c = cos[j * k], d = sin[j * k], r = re[b] * c - im[b] * d, m = re[b] * d + im[b] * c;
      re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m;
    }
    for (let i = 0; i < n / 2; i++) out[i] = re[i] * re[i] + im[i] * im[i];
    return out;
  };
}
const db = (v) => 10 * Math.log10(v + 1e-12);
const pct = (a, p) => { if (!a.length) return 0; const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// x = one channel of samples, rate = samples a second. Gives { shapes (1-6 per frame), level (0-1 per frame), dur }
export function lipSync(x, rate) {
  const n = 2 ** Math.round(Math.log2(rate * .024)), run = fft(n), hz = rate / n, hop = rate * STEP;
  const N = Math.max(1, Math.ceil(x.length / hop));
  const band = (p, lo, hi) => { let s = 0; for (let i = Math.max(1, Math.round(lo / hz)); i < Math.min(p.length, Math.round(hi / hz)); i++) s += p[i]; return s; };
  const E = new Float32Array(N), open = new Float32Array(N), front = new Float32Array(N), hiss = new Float32Array(N), sharp = new Float32Array(N);
  for (let f = 0; f < N; f++) {
    const p = run(x, Math.round(f * hop - n / 2));
    const lo = band(p, 120, 480), jaw = band(p, 560, 1150), mid = band(p, 700, 1500), hi2 = band(p, 1750, 3000), voice = lo + band(p, 480, 3000);
    const s = band(p, 3600, 7800);
    E[f] = db(voice + s);
    open[f] = db(jaw) - db(lo); front[f] = db(hi2) - db(mid); hiss[f] = db(s) - db(voice);
    sharp[f] = db(s) - db(band(p, 1500, 3200));
  }
  const top = pct(E, .95), floor = pct(E, .08);
  const quiet = Math.max(top - 30, Math.min(floor + 7, top - 14));
  const talk = []; for (let f = 0; f < N; f++) if (E[f] > quiet + 6 && hiss[f] < -6) talk.push(f);
  const mid = (a) => { const v = talk.map((f) => a[f]), m = pct(v, .5); return [m, Math.max(2.5, (pct(v, .84) - pct(v, .16)) / 2)]; };
  const [om, os] = mid(open), [fm, fs] = mid(front), [em, es] = mid(E);

  const raw = new Uint8Array(N);
  for (let f = 0; f < N; f++) {
    if (E[f] < quiet - (hiss[f] > -3 ? 5 : 0)) { raw[f] = 1; continue; }
    if (hiss[f] > -3) { raw[f] = hiss[f] > 3 || E[f] > quiet + 9 ? 2 : 6; continue; }        // S, SH, T, K are strong hiss; F is a weak one
    // o = jaw open, r = tongue forward (EE), e = loud, each in "how unusual for him" steps (0 = his middle)
    const o = (open[f] - om) / os, r = (front[f] - fm) / fs, e = (E[f] - em) / es;
    if (e < -.25 && o < .1 && r < .2) raw[f] = e < -1.85 && o < -.6 ? 6 : 1;                  // hum with the lips shut: M, B; V weaker still
    else if (o < -.45 && r < .9 && e > -.3) raw[f] = 5;                                       // OO, W
    else if (o + .3 * e > .95) raw[f] = 4;                                                    // AH, or anything loud and open
    else if (o > -.35 && r < 1.3) raw[f] = 3;
    else raw[f] = 2;                                                                          // EE, IH, N, D
  }
  // lips shut for M, B, P: a quick dip in the sound with louder sound right before and after
  const shut = new Uint8Array(N);
  for (let f = 4; f < N - 4; f++) {
    let a = -99, b = -99; for (let k = 3; k <= 9; k++) { a = Math.max(a, E[f - k] ?? -99); b = Math.max(b, E[f + k] ?? -99); }
    if (Math.min(a, b) - E[f] > 11 && hiss[f] < 0) shut[f] = 1;
  }
  // the most common mouth in a 70 ms window, then no mouth shorter than HOLD (a lip closure keeps its frames)
  const smooth = new Uint8Array(N), n6 = new Uint8Array(7);
  for (let f = 0; f < N; f++) {
    if (shut[f]) { smooth[f] = 1; continue; }
    n6.fill(0); let best = raw[f];
    for (let k = -3; k <= 3; k++) { const v = raw[f + k]; if (v) n6[v] += k ? 1 : 2; }
    for (let v = 1; v < 7; v++) if (n6[v] > n6[best]) best = v;
    smooth[f] = best;
  }
  // the next mouth = the one that fills most of the time it will be up; neighbours (2-3, 3-4) only swap when it's clear
  const shapes = new Uint8Array(N), near = (a, b) => a > 1 && b > 1 && a < 5 && b < 5 && Math.abs(a - b) === 1;
  let cur = 1, since = HOLD; const lead = Math.round(LEAD / STEP);
  for (let f = 0; f < N; f++) {
    const at = Math.min(N - 1, f + lead), lips = shut[at] && E[at] > quiet && cur !== 1;
    if (since >= (lips ? 8 : HOLD)) {
      n6.fill(0); for (let k = 0; k < HOLD; k++) n6[smooth[Math.min(N - 1, at + k)]]++;
      let want = cur; for (let v = 1; v < 7; v++) if (n6[v] > n6[want]) want = v;
      // mid-sentence the mouth stays open through tiny gaps (T, K): only a real pause or a hummed M / B shuts it
      if (want === 1 && n6[1] < HOLD * .7) { want = cur; for (let v = 2; v < 7; v++) if (n6[v] > (want === cur ? 2 : n6[want])) want = v; }
      if (lips) want = 1;
      if (want !== cur && !(near(want, cur) && n6[want] < HOLD * .75)) { cur = want; since = 0; }
    }
    shapes[f] = cur; since++;
  }
  const level = new Float32Array(N); let l = 0;
  for (let f = 0; f < N; f++) { const v = Math.min(1, Math.max(0, (E[f] - quiet) / Math.max(6, top - quiet))); l += (v - l) * (v > l ? .3 : .08); level[f] = l; }
  return { shapes, level, dur: x.length / rate };
}
