// The Penn State lion on the beer pong table, from the owner's own pennant in the trophy shelf kit: its four shapes as plain points (x -1..1, y down), straightened.
// node scripts/pong-lion.cjs ../440-data/docs/  -> src/components/pong-art/lion.json   (0 + 2 = where the light comes through, 1 + 3 = the wood left standing)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const svg = fs.readFileSync(path.join(process.argv[2] || '../440-data/docs/', 'shelf-kit/items/pennant-penn-state.svg'), 'utf8');
const ds = ['M182.19,108.03', 'M181.42,108.03', 'M170.96,108.28', 'M170.16,108.12'].map((s) => svg.match(new RegExp(`d="(${s.replace(/\./g, '\\.')}[^"]*)"`))[1]);
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const out = await p.evaluate((ds) => {
    const a = 5.9 * Math.PI / 180, raw = ds.map((d) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d + 'z'); const L = e.getTotalLength(), n = Math.max(24, Math.round(L / 0.55)); return Array.from({ length: n }, (_, i) => { const q = e.getPointAtLength(L * i / n); return [q.x * Math.cos(a) - q.y * Math.sin(a), q.x * Math.sin(a) + q.y * Math.cos(a)]; }); });
    const xs = raw[0].map((q) => q[0]), ys = raw[0].map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), cx = (x0 + x1) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, k = 2 / (x1 - x0);
    return raw.map((l) => l.map(([x, y]) => [+((x - cx) * k).toFixed(3), +((y - cy) * k).toFixed(3)]));
  }, ds);
  await b.close(); fs.writeFileSync(path.join(__dirname, '../src/components/pong-art/lion.json'), JSON.stringify(out)); console.log(out.map((l) => l.length), JSON.stringify(out).length);
})();
