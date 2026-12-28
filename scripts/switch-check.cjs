// switch-check: is every sliding switch on the site chunky enough, with room beside the words and the words centered top to bottom?
// (DESIGN.md > Switches and toggles.)
//
//   npx astro preview --port 4321 &          (after npm run build)
//   node scripts/switch-check.cjs http://localhost:4321/440andfriends/ [page page ...]      (no pages = the whole site)
//
// The whole site takes a few minutes; run it as three at once with 1/3, 2/3 and 3/3 in place of the pages.
// Phone, iPad and desktop. It opens each page, taps through its switches to reach the ones behind them, and prints one line per switch:
// track height, pill height, the least room between a word and the edge of its pill, and how far the letters sit from the middle (up = minus).
// LOW = the pill is under 38px (34 for the small ones: SMALL below, the same list as src/styles/switches.css), TIGHT = under 9px of room, OFF = more than 1px off center.
const { chromium } = require('playwright');
const PAGES = ['', 'standings/', 'bonus/', 'dot-pot/', 'dot-pot/#board', 'dot-pot/#bigdots', 'draft/', 'draft/2025/', 'draft/2020/', 'draft/team/schilling/', 'champions/', 'records/', 'rivalry/', 'rpo/', 'rpo/?demo', 'rps/',
  'td-syndicate/', 'updates/', 'podcast/', 'podium/', 'press-room/', 'poker/?practice', 'poker/?demo', 'poker/?demo=lobby', 'blackjack/?demo', 'blackjack/?demo=setup', 'blackjack/?demo=match', 'ryder-cup/', 'constitution/', 'squid-game/',
  'trophy-room/', 'shelf-lab/', 'settings/', 'matchups/?teams=garrett,graham', 'illustrations/', 'boxscores/', 'profiles/schilling/', 'profiles/schilling/#draft', '?po=17#matchup-garrett-graham'];
const SIZES = [[390, 844, 'phone'], [820, 1180, 'ipad'], [1280, 850, 'desk']];
const LOW = 38, SMALL = /pl-seg|pk-seg|tsw|pe-seg|mu-seg|\.side|\.sm\b|\.mini/, ROOM = 9;

const find = () => {
  const name = (e) => (e.className?.baseVal ?? e.className ?? '').toString();
  const out = [];
  for (const el of document.querySelectorAll('[class]')) {
    if (!name(el).split(/\s+/).some((c) => /(seg2?|tsw|dsw|tabs|dp-pos)$/.test(c))) continue;
    const cs = getComputedStyle(el), kids = [...el.querySelectorAll('button,a,span')].filter((k) => k.textContent.trim() && !k.parentElement.closest('button,a') || (k.tagName === 'SPAN' && el.tagName === 'BUTTON'));
    const r = el.getBoundingClientRect(); if (kids.length < 2 || !r.width || cs.visibility === 'hidden' || r.height > 90) continue;
    const pad = parseFloat(cs.borderTopLeftRadius) >= 8 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)'; if (!pad) continue;
    el.dataset.sc ||= Math.random().toString(36).slice(2, 8);
    const z = r.width / el.offsetWidth || 1;
    let room = 99, h = 0, worst = '';
    for (const k of kids) {
      const b = k.getBoundingClientRect(); if (!b.width) continue; h = Math.max(h, b.height);
      const g = document.createRange(); g.selectNodeContents(k); const t = [...g.getClientRects()].filter((x) => x.width > 0.5); if (!t.length) continue;
      const ls = (parseFloat(getComputedStyle(k).letterSpacing) || 0) * z, l = Math.min(...t.map((x) => x.left)) - b.left, q = b.right - Math.max(...t.map((x) => x.right)) + ls, m = Math.min(l, q);
      if (m < room) { room = m; worst = k.textContent.trim().replace(/\s+/g, ' '); }
    }
    out.push({ id: el.dataset.sc, sel: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + name(el).trim().replace(/astro-\w+/g, '').trim().split(/\s+/).join('.'), text: kids.map((k) => k.textContent.trim().replace(/\s+/g, ' ')).join('|').slice(0, 60), track: +r.height.toFixed(1), pill: +h.toFixed(1), room: +room.toFixed(1), worst, over: el.scrollWidth > el.clientWidth + 1 });
  }
  return out;
};
// the letters' own middle against their pill's, from the pixels: drawn as is, then with the words see-through. A Q's tail doesn't count.
async function off(p, id) {
  const S = `[data-sc="${id}"]`, el = p.locator(S).first();
  try {
    await el.scrollIntoViewIfNeeded({ timeout: 800 });
    const r = await el.boundingBox(); if (!r) return null; const clip = { x: Math.max(0, r.x), y: Math.max(0, r.y), width: r.width, height: r.height };
    const A = await p.screenshot({ clip, animations: 'disabled', timeout: 4000 });
    await el.evaluate((e) => { e.dataset.scHide = 1; }); const B = await p.screenshot({ clip, animations: 'disabled', timeout: 4000 }); await el.evaluate((e) => { delete e.dataset.scHide; });
    return await p.evaluate(async ([a, b]) => {
      const L = async (d) => { const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
      const X = await L(a), Y = await L(b), row = [];
      for (let y = 0; y < X.height; y++) { let n = 0; for (let x = 0; x < X.width; x++) { const k = (y * X.width + x) * 4; if (Math.abs(X.data[k] - Y.data[k]) + Math.abs(X.data[k + 1] - Y.data[k + 1]) + Math.abs(X.data[k + 2] - Y.data[k + 2]) > 90) n++; } row.push(n); }
      const top = Math.max(...row), ok = row.map((n) => n > top * 0.12), t = ok.indexOf(true), l = ok.lastIndexOf(true);
      return t < 0 ? null : +(((t + l + 1) / 2 - X.height / 2) / 2).toFixed(2);
    }, [A.toString('base64'), B.toString('base64')]);
  } catch { return null; }
}
async function one(b, base, pg, [w, h, nm], out) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 1000, reducedMotion: 'reduce' }), p = await ctx.newPage();
  await p.addInitScript(() => { try { localStorage.setItem('s4-tour', 'done'); localStorage.setItem('s4-notrack', '1'); } catch {} });
  try {
    await p.goto(base + pg, { waitUntil: 'load', timeout: 25000 }); await p.waitForTimeout(1500);
    await p.addStyleTag({ content: '[data-sc-hide] *{color:transparent!important;-webkit-text-fill-color:transparent!important}' });
    const seen = new Set(), look = async () => { for (const s of await p.evaluate(find)) { const k = s.sel; if (seen.has(k)) continue; seen.add(k); s.dy = await off(p, s.id); out.push({ pg, nm, ...s }); } };
    await look();
    for (const s of await p.evaluate(find)) {                 // tap through, for the switches behind the switches
      if (/rcYears|dsw/.test(s.sel)) continue; const n = await p.locator(`[data-sc="${s.id}"] button`).count();
      for (let i = 0; i < Math.min(n, 5); i++) { try { await p.locator(`[data-sc="${s.id}"] button`).nth(i).evaluate((e) => e.click()); await p.waitForTimeout(250); await look(); } catch {} }
    }
  } catch (e) { console.log('!!', nm, pg, e.message.split('\n')[0]); }
  await ctx.close().catch(() => {});
}
(async () => {
  const [base, ...rest] = process.argv.slice(2), part = /^(\d)\/(\d)$/.exec(rest[0] || ''), pages = part ? PAGES.filter((_, i) => i % part[2] === part[1] - 1) : rest, b = await chromium.launch(), out = [], jobs = [];
  for (const pg of pages.length ? pages : PAGES) for (const s of SIZES) jobs.push([pg, s]);
  await Promise.all(Array.from({ length: 5 }, async () => { for (let j; (j = jobs.shift());) await one(b, base, ...j, out); }));
  const by = new Map(); for (const s of out) { const k = [s.nm, s.sel, s.track, s.room].join(); if (!by.has(k)) by.set(k, s); }
  for (const s of [...by.values()].sort((a, c) => a.sel.localeCompare(c.sel) || a.nm.localeCompare(c.nm)))
    console.log(`${[s.pill < (SMALL.test(s.sel) ? 34 : LOW) - 0.6 && 'LOW', s.room < ROOM - 0.3 && 'TIGHT', Math.abs(s.dy) > 1 && 'OFF', s.over && 'CUT'].filter(Boolean).join(' ').padEnd(14) || 'ok'.padEnd(14)} ${s.nm.padEnd(5)} track ${String(s.track).padStart(5)} pill ${String(s.pill).padStart(5)} room ${String(s.room).padStart(5)} dy ${String(s.dy).padStart(5)}  ${s.sel.slice(0, 44).padEnd(44)} ${s.pg}  ${s.text}`);
  await b.close();
})();
