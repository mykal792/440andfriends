// Pulls the latest widget HTML files from the 440-data repo into src/widgets/
// before every build, so editing a widget in 440-data is all it takes.
// If 440-data can't be reached, the copies already in src/widgets/ are used.
import fs from 'node:fs';
import path from 'node:path';
import { NEW_MEMBERS } from '../src/data/members.js';

const SOURCE = 'https://raw.githubusercontent.com/mykal792/440-data/main/docs/';
const DEST = path.resolve('src/widgets');

// file in 440-data/docs  ->  file in src/widgets
const FILES = [
  'scoreboard.html',
  'top-players.html',
  'squid-duel-widget.html',
  'player-profiles.html',
  'site-player-profiles.html',
  'site-record-book.html',   // the new site's copies (player-profiles.html, record-book.html stay as the Wix site shows them)
  'site-squid-game.html',    // new-site copy of squid-game.html: fed by src/lib/squid.js, not the Wix collection
  'site-squid-duel-widget.html', // new-site copy of the home Squid box, same
  'standings-and-power-lines.html',
  'dk-block.html',
  'profile-stats.html',
];

// Data the site builds from (Weekly Winners cards etc.)
const RAW = 'https://raw.githubusercontent.com/mykal792/440-data/main/';
const DATA_DEST = path.resolve('src/data/live');
const DATA_FILES = { 'bank-ledger.json': 'bank-ledger.json', 'bonus-categories.json': 'bonus-categories.json', 'docs/season.json': 'season.json',
  'docs/history/seasons.json': 'seasons.json', 'docs/history/matchups.json': 'matchups.json',
  'docs/scoreboard.json': 'scoreboard.json', 'docs/dots.json': 'dots.json', 'docs/history/drafts.json': 'drafts.json', 'docs/bonus.json': 'bonus.json', 'docs/dk.json': 'dk.json',
  'docs/history/no1-stats.json': 'no1-stats.json', 'docs/history/medals.json': 'medals.json',
  'docs/history/race.json': 'race.json',   // the Dot Pot page's Big Dots race: top drafted players per position + stats (pull_race_stats.py)
  'docs/medals/rows/cards.json': 'medal-cards.json',
  'docs/illustrations/illustrations.json': 'illustrations.json' };   // the Illustrations page: styles + who has a drawing in each   // the owner's season panels (docs/medals/rows/<year>.svg): where each card sits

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

// ---- The Draft: each year's first-round flip cards (the owner's art), 440-data docs/Draft/<year>-first-round-picks.html.
// Every year the draft history has is tried; a year without a file gets its first round as a plain table.
// -> src/widgets/draft-<year>-first-round.html (years list: src/widgets/draft-years.json)
{
  let years = [];
  try { years = (await (await fetch(RAW + 'docs/history/drafts.json?t=' + Date.now(), { signal: AbortSignal.timeout(15000) })).json()).seasons.map((s) => s.season); } catch {}
  const have = [];
  for (const y of years) {
    const dest = path.join(DEST, `draft-${y}-first-round.html`);
    try {
      const r = await fetch(SOURCE + `Draft/${y}-first-round-picks.html?t=` + Date.now(), { signal: AbortSignal.timeout(20000) });
      if (r.status === 404) { if (fs.existsSync(dest)) fs.rmSync(dest); continue; }
      if (!r.ok) throw new Error(r.status);
      const html = await r.text();
      if (/<html|<body/i.test(html)) { fs.writeFileSync(dest, html); have.push(y); }
    } catch (e) { if (fs.existsSync(dest)) have.push(y); console.log(`  keep  draft-${y}-first-round.html (${e.message})`); }
  }
  if (years.length) fs.writeFileSync(path.join(DEST, 'draft-years.json'), JSON.stringify(have));
  // each year's 1st overall pick drawing (440-data docs/Draft/first-overall/<year>.svg) -> src/data/live/draft-no1/
  const no1 = path.join(DATA_DEST, 'draft-no1'); fs.mkdirSync(no1, { recursive: true });
  let n1 = 0;
  for (const y of years) {
    const dest = path.join(no1, `${y}.svg`);
    try {
      const r = await fetch(SOURCE + `Draft/first-overall/${y}.svg?t=` + Date.now(), { signal: AbortSignal.timeout(15000) });
      if (r.status === 404) { if (fs.existsSync(dest)) fs.rmSync(dest); continue; }
      if (!r.ok) throw new Error(r.status);
      const svg = await r.text();
      if (svg.includes('<svg')) { fs.writeFileSync(dest, svg); n1++; }
    } catch (e) { console.log(`  keep  draft-no1/${y}.svg (${e.message})`); }
  }
  console.log(`No. 1 pick drawings: ${n1}.`);
  console.log(`Draft first-round cards: ${have.join(', ') || 'none'}.`);
}

// ---- Super Dots: the animated dots (440-data docs/super-dots/, made by animate_super_dots.cjs) -> src/data/live/super-dots/
{
  const sd = path.join(DATA_DEST, 'super-dots'); fs.mkdirSync(sd, { recursive: true });
  try {
    const r = await fetch(SOURCE + 'super-dots/dots.json?t=' + Date.now(), { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(r.status);
    const list = await r.json();
    let n = 0;
    for (const d of list) {
      try {
        const x = await fetch(SOURCE + `super-dots/${d.name}.svg?t=` + Date.now(), { signal: AbortSignal.timeout(15000) });
        if (!x.ok) throw new Error(x.status);
        const svg = await x.text();
        if (svg.includes('<svg')) { fs.writeFileSync(path.join(sd, `${d.name}.svg`), svg); n++; }
      } catch (e) { console.log(`  keep  super-dots/${d.name}.svg (${e.message})`); }
    }
    fs.writeFileSync(path.join(sd, 'dots.json'), JSON.stringify(list));
    console.log(`Super Dots: ${n}.`);
  } catch (e) { console.log(`  keep  super-dots (${e.message})`); }
}

// ---- data files + avatar faces ----
fs.mkdirSync(path.join(DATA_DEST, 'avatars'), { recursive: true });
// three tries: one dropped download once published the site with the repo's old bonus.json (Week 13 instead of 16)
const get = async (url) => {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url + '?t=' + Date.now(), { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status); return await r.text(); }
    catch (e) { if (i === 3) throw e; await new Promise((done) => setTimeout(done, i * 1500)); }
  }
};
for (const [src, dest] of Object.entries(DATA_FILES)) {
  try { const txt = await get(RAW + src); JSON.parse(txt); fs.writeFileSync(path.join(DATA_DEST, dest), txt); console.log(`  data  ${dest}`); }
  catch (e) { console.log(`  keep  ${dest} (${e.message})`); }
}
// ---- avatar library: 440-data/docs/<style>/<key>.svg (see 440-data/docs/AVATARS.md) ----
// Every style is tried for every known manager: everyone in season.json and the
// ledger, plus the new members in src/data/members.js (before their first season).
const STYLES = ['avatars', 'avatars-head', 'avatars-profile', 'avatars-box', 'avatars-dance', 'avatars-motion', 'avatars-won', 'avatars-lost'];
const EXTRA_KEYS = NEW_MEMBERS.map((m) => m.key);   // src/data/members.js
const keys = new Set(EXTRA_KEYS);
try {
  const ledger = JSON.parse(fs.readFileSync(path.join(DATA_DEST, 'bank-ledger.json'), 'utf8'));
  JSON.stringify(ledger).replace(/"managers":\s*\[([^\]]*)\]/g, (m, list) => { for (const n of list.match(/"([^"]+)"/g) || []) keys.add(n.slice(1, -1).toLowerCase()); });
  const season = JSON.parse(fs.readFileSync(path.join(DATA_DEST, 'season.json'), 'utf8'));
  for (const m of season.managers || []) keys.add(String(m.key).toLowerCase());
} catch {}
let faces = 0;
await Promise.all(STYLES.map(async (style) => {
  fs.mkdirSync(path.join(DATA_DEST, style), { recursive: true });
  for (const k of keys) {
    if (!/^[a-z0-9-]+$/.test(k)) continue;
    try {
      const r = await fetch(RAW + `docs/${style}/${k}.svg?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      if (r.status === 404) continue;                       // this person has no art in this style yet
      if (!r.ok) throw new Error(r.status);
      const svg = await r.text();
      if (svg.includes('<svg')) { fs.writeFileSync(path.join(DATA_DEST, style, `${k}.svg`), svg); faces++; }
    } catch (e) { console.log(`  keep  ${style}/${k}.svg (${e.message})`); }
  }
}));
console.log(`Avatar library synced: ${faces} files for ${keys.size} people.`);

// ---- past banks: each season's winnings by source, from 440-data docs/profiles/<key>.json ----
// (the profiles' own numbers, so the Standings page's Past Standings match the profiles)
// -> src/data/live/past-bank.json  { key: { year: { bank, category, high, dot, squid, dk, playoff, list } } }
{
  const file = path.join(DATA_DEST, 'past-bank.json');
  let out = {};
  try { out = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  let n = 0;
  for (const k of keys) {
    if (!/^[a-z0-9-]+$/.test(k)) continue;
    try {
      const r = await fetch(RAW + `docs/profiles/${k}.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
      if (r.status === 404) continue;
      if (!r.ok) throw new Error(r.status);
      const p = await r.json(), by = {};
      for (const s of p.seasons || []) {
        if (s.in_progress) continue;
        const sum = (...t) => (s.bonuses || []).filter((b) => t.includes(b.type)).reduce((a, b) => a + (b.amount || 0), 0);
        by[s.season] = { bank: s.bank || 0, category: sum('category'), high: sum('high'), dot: sum('dot'), squid: sum('squid'),
          dk: sum('dk', 'thanksgiving', 'turkey'), playoff: sum('playoff'),
          // every bonus won (badges in the Past Standings drop-down); a high score carries that week's points
          list: (s.bonuses || []).map((b) => ({ w: b.week ?? null, t: b.type, l: b.label, k: b.key ?? null, i: b.icon ?? null, a: b.amount || 0,
            ...(b.type === 'high' ? { p: (s.games || []).find((g) => g.week === b.week)?.points ?? null } : {}) })) };
      }
      out[k] = by; n++;
    } catch (e) { console.log(`  keep  profiles/${k}.json (${e.message})`); }
  }
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`Past banks synced for ${n} people.`);
}

// ---- the last bonus week's snapshot (440-data docs/weeks/w<N>.json) -> src/data/live/bonus-last.json ----
// The Bonus page shows it once the season's bonuses are done (the playoff weeks have none).
try {
  const cats = JSON.parse(fs.readFileSync(path.join(DATA_DEST, 'bonus-categories.json'), 'utf8'));
  const last = Math.max(0, ...(cats.categories || []).map((c) => c.week));
  const w = JSON.parse(await get(RAW + `docs/weeks/w${last}.json`));
  if (w?.week === last && w.bonus?.category) fs.writeFileSync(path.join(DATA_DEST, 'bonus-last.json'), JSON.stringify(w));
} catch (e) { console.log(`  keep  bonus-last.json (${e.message})`); }
