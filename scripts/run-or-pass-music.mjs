// A clip of each RPO tune (src/lib/run-or-pass-music.js), the same sound the game makes: node scripts/run-or-pass-music.mjs <folder>   (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { TUNES, render, notes } from '../src/lib/run-or-pass-music.js';
const dir = process.argv[2] || '.';
for (const [id, T] of Object.entries(TUNES)) {
  for (const p of new Set(T.form)) notes(T[p].n).forEach((b, i) => { const n = b.reduce((a, x) => a + x[1], 0); if (n !== 16) throw new Error(`${id} ${p} bar ${i + 1} has ${n} steps, not 16`); });
  const r = await render(T, () => {}), peak = r.data.reduce((a, x) => Math.max(a, Math.abs(x)), 0), len = r.data.length / r.rate;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', r.rate, '-ac', '1', '-i', '-', '-af', `loudnorm=I=-17:TP=-1.5,afade=t=out:st=${len - 1.5}:d=1.5`, '-ar', '44100', '-b:a', '160k', '-metadata', `title=${T.name}`, `${dir}/rpo-${T.name.toLowerCase().replace(/\W+/g, '-')}.mp3`], { input: Buffer.from(r.data.buffer) });
  console.log(T.name, len.toFixed(1) + ' s', 'peak', peak.toFixed(2), 'seam', Math.abs(r.data[0] - r.data.at(-1)).toFixed(3));
}
