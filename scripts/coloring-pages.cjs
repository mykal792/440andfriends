// The Playroom's coloring pages + stickers (owner, Jan 2027), made from the league's own drawings:  node scripts/coloring-pages.cjs ../440-data/docs/
// Step 1 (here): each drawing as a big see-through picture. Step 2 (coloring-pages.py; needs numpy pillow scipy scikit-image): the bold
// outlines stay, every color becomes white paper. Writes public/playroom/color/*.webp, public/playroom/stickers/*.webp and
// src/data/playroom-draw.json (names, groups, sizes). A new member or drawing = a line below (the guys come by themselves), run it again.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const D = path.resolve(process.argv[2] || '../440-data/docs') + '/', T = fs.mkdtempSync(path.join(os.tmpdir(), 'color-'));
const kit = (n) => `shelf-kit/items/${n}.svg`, guys = fs.readdirSync(D + 'avatars-profile').map((f) => f.slice(0, -4));
// r = how thick a black line can be and still be an outline, b = the line drawn round something that's black all over (both at 1560px)
const PAGES = [
  // the guys = just the face, big (owner, Jan 2027; the shirts' small lettering came out muddy). w = half the thin lines, s = how much bumps are smoothed,
  // plain = shading, shine and beard dots left out first, so only the real shapes get a line
  ...guys.map((k) => ({ id: 'face-' + k, g: 'guys', name: k[0].toUpperCase() + k.slice(1), f: `avatars-head/${k}.svg`, r: 46, b: 26, w: 8, s: 5, p: 5000, plain: 1 })),
  ...[['eagles', 'Eagles'], ['steelers', 'Steelers'], ['bears', 'Bears'], ['chiefs', 'Chiefs'], ['cowboys', 'Cowboys'], ['washington', 'Commanders']].map(([k, name]) => ({ id: 'helmet-' + k, g: 'helmets', name, f: kit('helmet-' + k), r: 54, b: 34 })),
  { id: 'football', g: 'fun', name: 'Football', f: kit('football'), r: 32, b: 14 },
  { id: 'foam-finger', g: 'fun', name: 'Foam finger', f: kit('foam-finger'), r: 32, b: 14 },
  { id: 'trophy-gold', g: 'fun', name: 'Gold cup', f: kit('trophy-gold'), r: 32, b: 14 },
  { id: 'champ-trophy', g: 'fun', name: 'Champion', f: kit('champ-trophy'), r: 22, b: 9 },
  { id: 'medal-qb', g: 'fun', name: 'Medal', f: kit('medal-qb'), r: 40, b: 14 },
  { id: 'lion', g: 'fun', name: 'Nittany Lion', f: kit('lion-penn-state'), r: 36, b: 16 },
  { id: 'hat-440', g: 'fun', name: '440 hat', f: kit('hat-440'), r: 42, b: 24 },
  { id: 'hat-cowboy', g: 'fun', name: 'Cowboy hat', f: kit('hat-cowboy'), r: 42, b: 24 },
  { id: 'basketball', g: 'fun', name: 'Basketball', f: kit('basketball'), r: 48, b: 14 },
  { id: 'cactus', g: 'fun', name: 'Cactus', f: kit('cactus'), r: 32, b: 14 },
  { id: 'rubiks-cube', g: 'fun', name: 'Cube', f: kit('rubiks-cube'), r: 60, b: 14 },
  { id: 'piggy-bank', g: 'fun', name: 'Piggy bank', f: kit('piggy-bank'), r: 32, b: 14, low: 1 },   // low: only the biggest piece (drops the note over the pig)
];
const STICKERS = [
  ...['football', 'helmet-eagles', 'helmet-steelers', 'helmet-bears', 'helmet-chiefs', 'helmet-cowboys', 'helmet-washington', 'trophy-gold', 'medal-qb', 'foam-finger', 'basketball', 'cactus', 'hat-cowboy', 'spider', 'rubiks-cube'].map((n) => ({ id: n, f: kit(n) })),
  { id: 'piggy-bank', f: kit('piggy-bank'), low: 1 },
  ...guys.map((k) => ({ id: 'guy-' + k, f: `avatars-head/${k}.svg` })),
  { id: 'star', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 9l12.600 25.500 28.100 4.100-20.300 19.800 4.800 28L50 73.200 24.800 86.400l4.800-28L9.300 38.600l28.100-4.100z" fill="#f6c835" stroke="#1a1a1a" stroke-width="6" stroke-linejoin="round"/></svg>' },
  { id: 'heart', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 86C22 66 10 51 10 34a21 21 0 0 1 40-9 21 21 0 0 1 40 9c0 17-12 32-40 52z" fill="#fb287e" stroke="#1a1a1a" stroke-width="6" stroke-linejoin="round"/></svg>' },
  { id: 'rainbow', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 74"><g fill="none"><path d="M15 66a45 45 0 0 1 90 0" stroke="#1a1a1a" stroke-width="28"/><path d="M15 64a45 45 0 0 1 90 0" stroke="#ed402e" stroke-width="20"/><path d="M18 64a42 42 0 0 1 84 0" stroke="#f6c835" stroke-width="14"/><path d="M21 64a39 39 0 0 1 78 0" stroke="#2eb57b" stroke-width="9"/><path d="M23.500 64a36.500 36.500 0 0 1 73 0" stroke="#0c9bd7" stroke-width="4.500"/></g><g fill="#fff" stroke="#1a1a1a" stroke-width="5" stroke-linejoin="round"><path d="M8 70a8 8 0 0 1 1-15 10 10 0 0 1 18-1 8 8 0 0 1 3 16zM90 70a8 8 0 0 1 1-15 10 10 0 0 1 18-1 8 8 0 0 1 3 16z"/></g></svg>' },
];
(async () => {
  const b = await chromium.launch();
  const shoot = async (list, size, dir) => {
    fs.mkdirSync(path.join(T, dir)); const p = await b.newPage({ viewport: { width: size + 40, height: size + 40 } });
    for (const it of list) {
      const s = (it.svg || fs.readFileSync(D + it.f, 'utf8')).replace(/<\?xml[^>]*>/, '');
      await p.setContent(`<style>*{animation:none!important}body{margin:0;background:transparent}</style><div id="x">${s}</div>`);
      await p.evaluate((n) => { const e = document.querySelector('#x>svg'), v = e.viewBox.baseVal, k = Math.min(n / v.width, n / v.height); e.style.cssText = 'display:block;overflow:hidden'; e.setAttribute('width', v.width * k); e.setAttribute('height', v.height * k); e.pauseAnimations?.(); }, size);
      if (it.plain) await p.evaluate(() => document.querySelectorAll('#x>svg path,#x>svg g,#x>svg ellipse,#x>svg circle').forEach((e) => {
        const o = +getComputedStyle(e).opacity, b = e.getBBox(); if (o < .46 || (b.width < .8 && b.height < .8)) e.remove(); else if (o < 1) e.style.opacity = 1;
      }));
      await p.locator('#x>svg').screenshot({ path: path.join(T, dir, it.id + '.png'), omitBackground: true });
    }
  };
  await Promise.all([shoot(PAGES, 1560, 'color'), shoot(STICKERS, 420, 'stickers')]); await b.close();
  fs.writeFileSync(path.join(T, 'list.json'), JSON.stringify({ pages: PAGES, stickers: STICKERS.map(({ id, low }) => ({ id, low })) }));
  const r = spawnSync('python3', [path.join(__dirname, 'coloring-pages.py'), T, path.join(__dirname, '..')], { stdio: 'inherit' });
  fs.rmSync(T, { recursive: true }); process.exit(r.status);
})();
