// A clip of each RPO tune, and one of the sound effects over the kickoff music (src/lib/run-or-pass-music.js), the same sound the game makes: node scripts/run-or-pass-music.mjs <folder>   (needs ffmpeg)
import { execFileSync } from 'node:child_process';
import { TUNES, SOUNDS, render, notes, effect } from '../src/lib/run-or-pass-music.js';
const dir = process.argv[2] || '.';
for (const [id, T] of Object.entries(TUNES)) {
  for (const p of new Set(T.form)) notes(T[p].n).forEach((b, i) => { const n = b.reduce((a, x) => a + x[1], 0); if (n !== 16) throw new Error(`${id} ${p} bar ${i + 1} has ${n} steps, not 16`); });
  const r = await render(T, () => {}), peak = r.data.reduce((a, x) => Math.max(a, Math.abs(x)), 0), len = r.data.length / r.rate;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', r.rate, '-ac', '1', '-i', '-', '-af', `loudnorm=I=-17:TP=-1.5,afade=t=out:st=${len - 1.5}:d=1.5`, '-ar', '44100', '-b:a', '160k', '-metadata', `title=${T.name}`, `${dir}/rpo-${T.name.toLowerCase().replace(/\W+/g, '-')}.mp3`], { input: Buffer.from(r.data.buffer) });
  console.log(T.name, len.toFixed(1) + ' s', 'peak', peak.toFixed(2), 'seam', Math.abs(r.data[0] - r.data.at(-1)).toFixed(3));
}

// the sound effects at the game's own levels: a right call on a pass, a wrong one on a run, one that puts you on a roll, a kick, a touchdown
const CLIP = [['pick', 1], ['pass', 1.15], ['yes', 2.1], ['pick', 4], ['run', 4.15], ['no', 5], ['pick', 7], ['pass', 7.15], ['wow', 8.1], ['kick', 10], ['pick', 12], ['run', 12.15], ['td', 13]];
const m = await render(TUNES.kickoff, () => {}), mix = m.data.slice(0, 16.5 * m.rate).map((x) => x * 0.16), duck = [13, 14.6];
mix.forEach((x, i) => { const t = i / m.rate; if (t > duck[0] && t < duck[1]) mix[i] = x * 0.25; });
for (const [id, t] of CLIP) { if (!SOUNDS[id]) throw new Error(id); effect(id).data.forEach((x, i) => { mix[Math.round(t * m.rate) + i] += x; }); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', m.rate, '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-17:TP=-1.5:linear=true,afade=t=out:st=15.5:d=1', '-ar', '44100', '-b:a', '160k', '-metadata', 'title=RPO sound effects', `${dir}/rpo-sound-effects.mp3`], { input: Buffer.from(mix.buffer) });
const rms = (a) => Math.sqrt(a.reduce((q, x) => q + x * x, 0) / a.length);
console.log('music', rms(m.data.map((x) => x * 0.16)).toFixed(3), Object.keys(SOUNDS).map((id) => { const d = effect(id).data; return `${id} ${(d.length / m.rate).toFixed(2)}s rms ${rms(d).toFixed(3)} peak ${d.reduce((a, x) => Math.max(a, Math.abs(x)), 0).toFixed(2)}`; }).join(', '));
