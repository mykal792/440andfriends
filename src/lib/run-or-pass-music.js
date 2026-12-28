// RPO's theme music (owner, Dec 2026: "90s Nintendo style"). Our own tunes, worked out in the browser the way the old consoles did it:
// two square waves (the tune, the chords), a triangle for the bass and noise for the drums. No sound files.
//   TUNES       the songs, written as notes. A tune is a list of parts; a part is 8 bars of 16 steps.
//   render()    turns one into sound samples that loop without a seam (scripts/run-or-pass-music.mjs makes clips with it too)
//   music(...)  the player the game uses
// Notes: "d5/3" = that note for 3 steps (no number = 2), "r" = rest, "|" is only there to read by. Drums, one letter a step: k kick, s snare, h hat, o open hat.
export const TUNES = {
  // bright and marching: a kickoff show
  kickoff: { name: 'Kickoff', bpm: 148, duty: 0.25, form: 'AaBa', arp: 'run', bass: '1.1.5.1.1.1.5.8.', drums: ['k.h.s.h.k.k.s.h.', 'k.h.s.h.k.k.s.ss'],
    A: { ch: 'G G F C G Em C D', n: 'g4 b4 d5/3 e5/1 d5/4 b4/4 | g5/3 f#5/3 e5 d5/6 r | c5 f5 a5/3 g5/1 f5/4 c5/4 | e5/3 d5/3 c5 e5/6 r | g4 b4 d5/3 e5/1 d5/4 b4/4 | g5/3 a5/3 b5 g5/6 r | a5/3 g5/3 e5 c5/4 d5 e5 | f#5/3 e5/3 f#5 a5/6 r' },
    a: { ch: 'G G F C G Em C D:G', n: 'g4 b4 d5/3 e5/1 d5/4 b4/4 | g5/3 f#5/3 e5 d5/6 r | c5 f5 a5/3 g5/1 f5/4 c5/4 | e5/3 d5/3 c5 e5/6 r | g4 b4 d5/3 e5/1 d5/4 b4/4 | g5/3 a5/3 b5 g5/6 r | e5/3 g5/3 c6 b5/4 a5/4 | a5/3 f#5/3 a5 g5/6 r' },
    B: { ch: 'Em C G D Em C D D', n: 'e5/6 b4 e5 f#5 g5/4 | g5/3 f#5/3 e5 c5/6 r | d5/6 b4 d5 e5 g5/4 | f#5/3 e5/3 d5 a4/6 r | e5/6 b4 e5 g5 b5/4 | c6/3 b5/3 a5 g5/4 e5/4 | f#5 f#5 r f#5 a5/4 f#5/4 | a5 a5 r a5 d6/6 r' } },
  // fast and a little tense: down four with no timeouts
  drill: { name: 'Two-Minute Drill', bpm: 164, duty: 0.5, form: 'AABA', arp: 'run', bass: '1.1.1.8.1.1.8.1.', drums: ['k.hks.h.k.hks.h.', 'k.hks.h.k.s.ssss'],
    A: { ch: 'Am Am F G Am Am F E', n: 'a4 r/1 a4/1 c5 e5 r d5 c5 d5 | e5/6 c5 a4/6 r | f5/3 e5/3 c5 a4 c5 f5/4 | g5/3 f5/3 d5 b4/6 r | a4 r/1 a4/1 c5 e5 r d5 c5 d5 | e5/4 a5/6 g5 e5/4 | f5/3 g5/3 a5 c6/4 a5/4 | g#5/3 b5/3 g#5 e5/6 r' },
    B: { ch: 'F G C Am Dm E Am Am', n: 'a5/6 g5 f5/4 c5/4 | b5/6 a5 g5/4 d5/4 | c6/3 b5/3 g5 e5/8 | a5/3 e5/3 c5 a4/8 | d5 f5 a5 f5 d5/4 f5/4 | e5 g#5 b5 g#5 e5/4 g#5/4 | a5/3 a5/3 a5 g5/3 a5/3 c6 | a5/10 r/6' } },
  // slower, a loose groove with room in it: drawing up plays
  chalk: { name: 'Chalk Talk', bpm: 106, duty: 0.25, swing: 0.6, form: 'AABA', arp: 'stab', bass: '1..1..8.5..5.81.', drums: ['k.h.s.hk.kh.s.h.', 'k.h.s.hk.kh.s.ss'],
    A: { ch: 'Dm Dm G G Dm Dm Bb A', n: 'r d5 f5/1 d5/1 a5/3 g5/1 f5 d5/4 | r c5 d5/1 f5/1 d5/6 r/4 | r g5 b5/1 g5/1 a5/3 g5/1 f5 d5/4 | r f5 e5/1 d5/1 b4/6 r/4 | r d5 f5/1 d5/1 c6/3 a5/1 g5 f5/4 | a5/3 g5/3 f5 d5/4 r/4 | f5/3 f5/3 d5 f5/4 g5/4 | a5/3 g5/3 e5 c#5/4 a4/4' },
    B: { ch: 'Gm C F Bb Gm A Dm Dm', n: 'a#5/6 a5 g5/4 d5/4 | c6/3 a#5/3 g5 e5/8 | a5/6 g5 f5/4 c5/4 | d5/3 f5/3 a5 a#5/8 | g5 a5 a#5/4 d6/4 a#5/4 | a5/3 c#6/3 e6 c#6/4 a5/4 | d6/3 a5/3 f5 d5/4 r/4 | r/16' } },
};
const RATE = 32000, NOTE = { c: 0, 'c#': 1, d: 2, 'd#': 3, e: 4, f: 5, 'f#': 6, g: 7, 'g#': 8, a: 9, 'a#': 10, b: 11, bb: 10 };
const midi = (s) => { const m = /^([a-g]#?)(\d)$/.exec(s); return 12 * (+m[2] + 1) + NOTE[m[1]]; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (s) => { const m = /^([A-G]b?)(m?)$/.exec(s), r = NOTE[m[1].toLowerCase()]; return { r, t: [0, m[2] ? 3 : 4, 7, 12].map((x) => x + r) }; };
export const notes = (s) => s.split('|').map((b) => b.trim().split(/\s+/).map((x) => { const [n, l] = x.split('/'); return [n === 'r' ? null : midi(n), +(l || 2)]; }));

export async function render(T, rest = () => new Promise((ok) => setTimeout(ok))) {
  const step = 15 / T.bpm, bars = T.form.length * 8, N = Math.round(bars * 16 * step * RATE), out = new Float32Array(N);
  const at = (s) => { const odd = s % 2; return Math.round((s - odd + (odd ? 2 * (T.swing || 0.5) : 0)) * step * RATE); };
  // a square wave with its corners rounded off just enough that high notes don't screech
  const edge = (p, d) => (p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0);
  const square = (s, len, m, vol, duty, { vib = 0, fade = 0.25, seq } = {}) => {
    const a = at(s), n = at(s + len) - a - Math.round(RATE * 0.012); let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, k = seq ? seq[((t * 40) | 0) % seq.length] : m, f = hz(k) * (vib && t > 0.16 ? 1 + 0.006 * Math.sin(t * 36) : 1), d = f / RATE; ph = (ph + d) % 1;
      const q = (ph - duty + 1) % 1, w = (ph < duty ? 1 : -1) + edge(ph, d) - edge(q, d) + 1 - 2 * duty;
      out[(a + i) % N] += w * vol * Math.min(1, i / 60, (n - i) / 200) * (fade + (1 - fade) * Math.exp(-t * 5));
    }
  };
  const tri = (s, len, m, vol) => { const a = at(s), n = at(s + len) - a - 200, d = hz(m) / RATE; let ph = 0.25; for (let i = 0; i < n; i++) { ph = (ph + d) % 1; out[(a + i) % N] += Math.round((4 * Math.abs(ph - 0.5) - 1) * 8) / 8 * vol * Math.min(1, i / 60, (n - i) / 300); } };
  let seed = 1; const rnd = () => { const b = (seed ^ (seed >> 1)) & 1; seed = (seed >> 1) | (b << 14); return b ? 1 : -1; };   // the console's own noise maker
  const noise = (s, dur, vol, hold) => { const a = at(s), n = Math.round(dur * RATE); let v = 0; for (let i = 0; i < n; i++) { if (i % hold === 0) v = rnd(); out[(a + i) % N] += v * vol * (1 - i / n) ** 2.4; } };
  const kick = (s) => { const a = at(s), n = Math.round(0.13 * RATE); let ph = 0; for (let i = 0; i < n; i++) { ph += (45 + 150 * Math.exp((-i / RATE) * 42)) / RATE; out[(a + i) % N] += Math.sin(6.2832 * ph) * 0.27 * (1 - i / n) ** 1.3; } };
  for (let p = 0; p < T.form.length; p++) {
    const P = T[T.form[p]], ch = P.ch.split(' '), tune = notes(P.n);
    for (let b = 0; b < 8; b++) {
      const s0 = (p * 8 + b) * 16, cs = ch[b].split(':').map(chord), c = (i) => cs[cs.length > 1 && i > 7 ? 1 : 0]; let s = s0;
      for (const [m, l] of tune[b]) { if (m != null) { square(s, l, m, 0.16, T.duty, { vib: l > 3, fade: 0.55 }); square(s + 3, l, m, 0.034, 0.5); } s += l; }   // the second one is the echo
      for (let i = 0; i < 16; i += 2) if (T.arp === 'run') square(s0 + i, 2, 60 + c(i).t[[0, 1, 2, 3, 2, 1, 2, 1][i / 2]] - (c(i).r > 7 ? 12 : 0), 0.045, 0.125, { fade: 0.1 });
      if (T.arp === 'stab') for (const [i, l] of [[4, 2], [7, 1], [12, 2]]) square(s0 + i, l, 0, 0.055, 0.125, { seq: c(i).t.slice(0, 3).map((x) => 60 + x - (c(i).r > 7 ? 12 : 0)), fade: 0.3 });
      [...T.bass].forEach((x, i) => { if (x === '.') return; let l = 1; while (T.bass[i + l] === '.') l++; tri(s0 + i, Math.min(l, 3), 36 + c(i).r + { 1: 0, 5: 7, 8: 12 }[x] - (c(i).r > 9 ? 12 : 0), 0.19); });
      [...T.drums[b === 7 ? 1 : 0]].forEach((x, i) => { const j = s0 + i; if (x === 'k') kick(j); else if (x === 's') noise(j, 0.14, 0.13, 3); else if (x === 'h') noise(j, 0.035, 0.045, 1); });
      await rest();
    }
  }
  return { data: out, rate: RATE };
}

// ctx() = the page's audio context. on() starts it (or keeps it going), off() fades it out, duck(s) steps back for a moment (a touchdown).
export function music(tune, ctx, vol) {
  let buf, src, amp, want = false, busy = false;
  const go = async () => {
    const ac = ctx(); if (!ac || src || busy) return;
    if (!buf) { busy = true; try { const r = await render(TUNES[tune]); buf = ac.createBuffer(1, r.data.length, r.rate); buf.copyToChannel(r.data, 0); } finally { busy = false; } if (!want) return; }
    amp = ac.createGain(); amp.gain.setValueAtTime(0.0001, ac.currentTime); amp.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.5);
    src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(amp).connect(ac.destination); src.start();
  };
  return {
    on() { want = true; go(); },
    off() { want = false; if (!src) return; const t = ctx().currentTime; amp.gain.cancelScheduledValues(t); amp.gain.setTargetAtTime(0, t, 0.08); src.stop(t + 0.5); src = null; },
    duck(s) { if (!src) return; const t = ctx().currentTime, a = amp.gain; a.cancelScheduledValues(t); a.setTargetAtTime(vol * 0.25, t, 0.06); a.setTargetAtTime(vol, t + s, 0.4); },
    playing: () => !!src,
  };
}
