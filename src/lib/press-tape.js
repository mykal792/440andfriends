// A finished press conference as something the site can keep: one MP3 for the sound, and a small text version of what the
// avatar does (mouth + loudness for every 1/100 s, eyebrows for every 1/10 s). press-player.js plays it back.
const EVERY = 10;                          // eyebrow frames per kept one (they move slowly)
const LAG = .025;                         // seconds of quiet the MP3 format adds at the front (measured)
const abc = (v) => Math.round(Math.max(0, Math.min(1, v)) * 35).toString(36);
const thin = (a) => Array.from({ length: Math.ceil(a.length / EVERY) }, (_, i) => Math.round(a[i * EVERY] * 100));

// clip = join()'s; about(part) = { by: { name, from, mic }, text } for that question
export const pack = (clip, about) => ({
  v: 1, dur: +clip.dur.toFixed(2),
  parts: clip.parts.map((p) => ({
    kind: p.kind, i: p.i, at: +p.at.toFixed(3), end: +p.end.toFixed(3), rest: p.rest, ...about(p),
    ...(p.kind === 'a' && { from: p.from, to: p.to, m: Array.from(p.shapes).join(''), l: Array.from(p.level, abc).join(''), up: thin(p.brow.up), turn: thin(p.brow.turn) }),
  })),
});

export function unpack(c) {
  const wide = (a, n) => Float32Array.from({ length: n }, (_, i) => (a[Math.floor(i / EVERY)] || 0) / 100);
  return {
    dur: c.dur, lag: LAG,
    parts: c.parts.map(({ m, l, up, turn, ...p }) => (p.kind === 'a'
      ? { ...p, shapes: Uint8Array.from(m, Number), level: Float32Array.from(l, (k) => parseInt(k, 36) / 35), brow: { up: wide(up, m.length), turn: wide(turn, m.length) } } : p)),
  };
}

// the clip's sound as an MP3, because every phone and browser plays one (a phone's own recording format isn't that safe).
// Done a slice at a time so the page keeps moving; tick(0-1) = how far along.
export async function mp3(blob, rate, tick) {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const x = new Int16Array(await blob.slice(44).arrayBuffer()), enc = new Mp3Encoder(1, rate, 96), out = [], FRAME = 1152, SLICE = FRAME * 60;
  for (let i = 0; i < x.length; i += SLICE) {
    for (let j = i; j < Math.min(x.length, i + SLICE); j += FRAME) out.push(enc.encodeBuffer(x.subarray(j, Math.min(x.length, j + FRAME))));
    tick(Math.min(1, i / x.length)); await new Promise((r) => setTimeout(r));
  }
  out.push(enc.flush()); tick(1);
  return new Blob(out, { type: 'audio/mpeg' });
}
