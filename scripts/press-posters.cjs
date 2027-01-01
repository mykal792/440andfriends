// The Press Room's tile pictures: each member at the podium, smiling (public/press/<key>.webp, 960 x 640). Run it after adding or changing a
// drawing in src/components/press-art/, with the site running: node scripts/press-posters.cjs [base address] [keys]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const base = process.argv[2] || 'http://localhost:4321/440andfriends', art = path.join(__dirname, '../src/components/press-art');
const keys = process.argv[3] ? process.argv.slice(3) : fs.readdirSync(art).filter((f) => /\.svg$/.test(f) && !/^mouth-/.test(f)).map((f) => f.slice(0, -4));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 960, height: 640 } });
  await p.goto(`${base}/press-room/`);
  await p.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  for (const k of keys) {
    const url = await p.evaluate(async ([u]) => {
      document.body.innerHTML = `<div class="pr" style="max-width:none;padding:0;position:fixed;inset:0;background:#fafaf9;z-index:9">${await (await fetch(u)).text()}</div>`;
      const s = document.querySelector('.pr-svg'); s.setAttribute('viewBox', '135 34 690 460'); s.setAttribute('style', 'display:block;width:960px;height:640px');
      s.querySelectorAll('.pr-m').forEach((m) => m.toggleAttribute('hidden', m.dataset.m !== '7'));
      const skin = s.querySelector('path.pr-skin'); await document.fonts.ready; return !!skin;
    }, [`${base}/press-stage/${k}/`]);
    if (url) await p.evaluate(async (n) => { const { FIT, skin } = await import(n); document.querySelector('path.pr-skin').setAttribute('d', skin(...FIT[7])); }, `${base}/src/lib/press-mouths.js`);
    await p.waitForTimeout(200);
    const png = (await p.screenshot()).toString('base64');
    const webp = await p.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = 960; c.height = 640; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .86).split(',')[1]; }, png);
    fs.writeFileSync(path.join(__dirname, `../public/press/${k}.webp`), Buffer.from(webp, 'base64')); console.log(k, Math.round(webp.length * .75 / 1024), 'KB');
  }
  await b.close();
})();
