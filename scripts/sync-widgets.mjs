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
  'bonus-weekly-winners.html', // add this file to 440-data/docs to manage it there too
];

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
