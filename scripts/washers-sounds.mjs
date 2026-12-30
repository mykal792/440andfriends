// The washers sounds as WAV clips to listen to: node scripts/washers-sounds.mjs <folder>
import { sample } from '../src/lib/washers-sound.js';
import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; if (!dir) throw new Error('Which folder?'); fs.mkdirSync(dir, { recursive: true });
const wav = (d) => { const b = Buffer.alloc(44 + d.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + d.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(d.length * 2, 40); d.forEach((v, i) => b.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32000, 44 + i * 2)); return b; };
const L = [['empty can', 'tin', 1, 0], ['one in there', 'tin', 1, 1], ['three in there', 'tin', 1, 3], ['the box', 'wood', 0.9, 0], ['the grass', 'grass', 0.9, 0], ['the sidewalk', 'walk', 0.9, 0], ['the bushes', 'bush', 0.7, 0]];
const gap = new Float32Array(44100 * 0.5), all = [];
for (const [n, k, v, m] of L) all.push(...sample(k, v, m), ...gap);
fs.writeFileSync(path.join(dir, 'washers-sounds.wav'), wav(all));
