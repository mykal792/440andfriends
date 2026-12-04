// pill-check: is the Rotundo text dead center in every pill, tag, button and circle?
// (DESIGN.md > Text in pills and circles.)
//
//   npx astro preview --port 4321 &          (after npm run build)
//   node scripts/pill-check.cjs http://localhost:4321/440andfriends/ http://localhost:4321/440andfriends/rps/
//
// Phone-sized (iPhone 13). For each Rotundo element drawn as a pill/circle it takes two
// screenshots, as is and with the text transparent; the pixels that changed are the
// letters. It prints how far their middle is from the pill's middle (CSS px). OFF = more
// than 0.6px. Pills holding two labels (a Posts | Polls switch) show up OFF on purpose; ignore them.
// Can also be required as a function: require('./pill-check.cjs').audit(page, label).
const HIDE = '[data-pc-hide],[data-pc-hide] *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}';

async function audit(p, label = '') {
  await p.addStyleTag({ content: HIDE });
  const found = await p.evaluate(() => {
    const res = []; let i = 0; const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el); if (!/Rotundo/i.test(cs.fontFamily)) continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      let box = el, ok = false;
      for (let k = 0; k < 4 && box && box !== document.body; k++, box = box.parentElement) {
        const b = getComputedStyle(box), r = box.getBoundingClientRect();
        const filled = b.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(b.borderTopWidth) > 0;
        if (r.height > 0 && r.height <= 64 && parseFloat(b.borderTopLeftRadius) >= r.height / 2 - 1 && filled) { ok = true; break; }
      }
      if (!ok || seen.has(box)) continue; seen.add(box);
      const r = box.getBoundingClientRect(), b = getComputedStyle(box);
      if (!r.width || r.top < 0 || r.bottom > innerHeight || b.visibility === 'hidden' || +b.opacity === 0) continue;
      box.dataset.pc = ++i;
      const cls = (box.className?.baseVal ?? box.className ?? '').toString();
      res.push({ id: i, text: box.textContent.replace(/\s+/g, ' ').trim().slice(0, 28), sel: box.tagName.toLowerCase() + (box.id ? '#' + box.id : '') + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '') });
    }
    return res;
  });
  const rows = [], s = await p.evaluate(() => devicePixelRatio);
  for (const f of found.slice(0, 60)) {
    try {
      const sel = `[data-pc="${f.id}"]`;
      const r = await p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
      const clip = { x: Math.max(0, Math.floor(r.x) - 2), y: Math.max(0, Math.floor(r.y) - 2), width: Math.ceil(r.w) + 4, height: Math.ceil(r.h) + 4 };
      const A = await p.screenshot({ clip, animations: 'disabled', timeout: 4000 });
      await p.$eval(sel, (e) => { e.dataset.pcHide = 1; });
      const B = await p.screenshot({ clip, animations: 'disabled', timeout: 4000 });
      await p.$eval(sel, (e) => { delete e.dataset.pcHide; });
      const m = await p.evaluate(async ([a, b]) => {
        const L = async (d) => { const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
        const X = await L(a), Y = await L(b); let l = 1e9, r = -1, t = 1e9, bt = -1;
        for (let y = 0; y < X.height; y++) for (let x = 0; x < X.width; x++) { const k = (y * X.width + x) * 4; if (Math.abs(X.data[k] - Y.data[k]) + Math.abs(X.data[k + 1] - Y.data[k + 1]) + Math.abs(X.data[k + 2] - Y.data[k + 2]) > 90) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); bt = Math.max(bt, y); } }
        return r < 0 ? null : { l, r: r + 1, t, b: bt + 1 };
      }, [A.toString('base64'), B.toString('base64')]);
      if (!m) continue;
      const dx = clip.x + (m.l + m.r) / 2 / s - (r.x + r.w / 2), dy = clip.y + (m.t + m.b) / 2 / s - (r.y + r.h / 2);
      rows.push({ ...f, dx: +dx.toFixed(2), dy: +dy.toFixed(2), size: `${r.w.toFixed(0)}x${r.h.toFixed(0)}` });
    } catch (e) { /* moved or gone */ }
  }
  for (const r of rows) console.log(`${label.padEnd(9)} ${(Math.abs(r.dx) > 0.6 || Math.abs(r.dy) > 0.6) ? 'OFF' : 'ok '}  dx ${String(r.dx).padStart(5)}  dy ${String(r.dy).padStart(5)}  ${r.size.padEnd(7)} ${r.sel}  "${r.text}"`);
  return rows;
}
module.exports = { audit };

if (require.main === module) {
  const { chromium, devices } = require('playwright');
  (async () => {
    const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] }); const p = await ctx.newPage();
    for (const u of process.argv.slice(2)) { await p.goto(u); await p.waitForTimeout(2500); await audit(p, new URL(u).pathname.split('/').filter(Boolean).pop() || 'home'); }
    await b.close();
  })();
}
