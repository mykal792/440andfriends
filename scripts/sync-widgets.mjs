// Pulls the latest widget HTML files from the 440-data repo into src/widgets/
// before every build, so editing a widget in 440-data is all it takes.
// If 440-data can't be reached, the copies already in src/widgets/ are used.
import fs from 'node:fs';
import path from 'node:path';

const SOURCE = 'https://raw.githubusercontent.com/mykal792/440-data/main/docs/';
const DEST = path.resolve('src/widgets');

// file in 440-data/docs  ->  file in src/widgets
const FILES = [
  'scoreboard.html',
  'top-players.html',
  'squid-duel-widget.html',
  'player-profiles.html',
  'standings-and-power-lines.html',
  'dk-block.html',
];

// Data the site builds from (Weekly Winners cards etc.)
const RAW = 'https://raw.githubusercontent.com/mykal792/440-data/main/';
const DATA_DEST = path.resolve('src/data/live');
const DATA_FILES = { 'bank-ledger.json': 'bank-ledger.json', 'bonus-categories.json': 'bonus-categories.json', 'docs/season.json': 'season.json' };

let updated = 0;
for (const file of FILES) {
  try {
    const res = await fetch(SOURCE + file + '?t=' + Date.now(), { signal: AbortSignal.timeout(15000) });
    if (!res.ok) { console.log(`  keep  ${file} (not in 440-data: ${res.status})`); continue; }
    const html = await res.text();
    if (!/<html|<body|<style|<div/i.test(html)) { console.log(`  keep  ${file} (unexpected content)`); continue; }
    const dest = path.join(DEST, file);
    const old = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
    if (old !== html) { fs.writeFileSync(dest, html); updated++; console.log(`  NEW   ${file}`); }
    else console.log(`  same  ${file}`);
  } catch (e) {
    console.log(`  keep  ${file} (could not reach 440-data: ${e.message})`);
  }
}
console.log(`Widgets synced from 440-data: ${updated} updated.`);

// ---- data files + avatar faces ----
fs.mkdirSync(path.join(DATA_DEST, 'avatars'), { recursive: true });
const get = async (url) => { const r = await fetch(url + '?t=' + Date.now(), { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status); return r.text(); };
for (const [src, dest] of Object.entries(DATA_FILES)) {
  try { const txt = await get(RAW + src); JSON.parse(txt); fs.writeFileSync(path.join(DATA_DEST, dest), txt); console.log(`  data  ${dest}`); }
  catch (e) { console.log(`  keep  ${dest} (${e.message})`); }
}
// every manager who appears in the ledger or the season file gets a face
const names = new Set();
try {
  const ledger = JSON.parse(fs.readFileSync(path.join(DATA_DEST, 'bank-ledger.json'), 'utf8'));
  JSON.stringify(ledger).replace(/"managers":\s*\[([^\]]*)\]/g, (m, list) => { for (const n of list.match(/"([^"]+)"/g) || []) names.add(n.slice(1, -1).toLowerCase()); });
  const season = JSON.parse(fs.readFileSync(path.join(DATA_DEST, 'season.json'), 'utf8'));
  for (const m of season.managers || []) names.add(String(m.key).toLowerCase());
} catch {}
for (const n of names) {
  if (!/^[a-z0-9-]+$/.test(n)) continue;
  try { const svg = await get(RAW + 'docs/avatars/' + n + '.svg'); if (svg.includes('<svg')) fs.writeFileSync(path.join(DATA_DEST, 'avatars', n + '.svg'), svg); }
  catch (e) { console.log(`  keep  avatars/${n}.svg (${e.message})`); }
}
console.log(`Faces synced: ${names.size}`);
