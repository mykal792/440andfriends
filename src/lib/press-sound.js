// Sound helpers for the press conference: decode, even out the loudness, join questions and answers into one clip.
export const RATE = 44100;

export const decode = async (bytes) => {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return (await new Off(1, 1, RATE).decodeAudioData(bytes)).getChannelData(0);
};
export const peakOf = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };
// brings a voice to a steady loudness, so the reporters and the phone's mic match
export function level(x) {
  const peak = peakOf(x); let sum = 0, n = 0;
  for (const v of x) if (Math.abs(v) > peak * .1) { sum += v * v; n++; }
  const g = Math.min(8, .95 / (peak || 1), .2 / (Math.sqrt(sum / (n || 1)) || 1)); return x.map((v) => v * g);
}
// a plain WAV, since browser recordings often have no length and can't be scrubbed
export function wav(x) {
  const d = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([d], { type: 'audio/wav' });
}
// parts = [{ x: samples, ... }] in order, gap seconds of quiet between them. Gives { blob, dur, parts with at + end }
export function join(parts, gap = .55) {
  let n = 0; const out = parts.map((p, i) => { if (i) n += Math.round(gap * RATE); const at = n; n += p.x.length; return { ...p, at: at / RATE, end: n / RATE }; });
  const x = new Float32Array(n); out.forEach((p) => x.set(p.x, Math.round(p.at * RATE)));
  return { blob: wav(x), dur: n / RATE, parts: out };
}
