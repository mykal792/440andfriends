// Draws the link preview pictures (1200x630 PNGs) that show when a page is shared in a text:
//   public/share/<page icon>.png        the page's menu icon + the league logo
//   public/share/profiles/<key>.png     the member's avatar + the league logo
//   public/share/press/<key>.png        the member at the podium (public/press/<key>.webp), for the Press Room's Share button
//   public/share/league.png             the home page, and any page without a picture of its own
// Phones can't show SVG in a preview, so they are drawn ahead of time and kept in the repo.
// Run it again after adding a page, a member, or changing an icon or avatar:
//   node scripts/share-cards.cjs [path to 440-data/docs/] [only these names, e.g. schilling updates]
// src/lib/share.js picks the picture and title for each page.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const D = path.resolve(process.argv[2] || path.join(ROOT, '../440-data/docs'));
const only = process.argv.slice(3);
const OUT = path.join(ROOT, 'public/share');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const uri = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const font = 'data:font/otf;base64,' + fs.readFileSync(path.join(ROOT, 'public/fonts/rotundo.otf')).toString('base64');
const logo = uri(read('src/components/logo.svg'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const CSS = `@font-face{font-family:R;src:url(${font});ascent-override:85%;descent-override:15%;line-gap-override:0%}
*{box-sizing:border-box}html,body{margin:0}
.c{width:1200px;height:630px;background:#fff;color:#333;display:grid;grid-template-columns:1fr 440px;gap:56px;align-items:center;padding:0 76px;overflow:hidden}
.c.home{display:grid;grid-template-columns:1fr;justify-items:center}
.l{display:flex;flex-direction:column;align-items:center;gap:44px;min-width:0}
.logo{width:470px;display:block}.home .logo{width:860px}
.t{font:400 84px/1.02 R;letter-spacing:.03em;text-transform:uppercase;text-align:center;margin:0;white-space:nowrap}
.t.two{white-space:normal}
.tile{width:440px;height:440px;display:grid;place-items:center}
.tile svg{width:380px;height:380px;display:block;overflow:visible}
.c.press{grid-template-columns:1fr 600px;gap:0;padding:0}.press .l{padding:0 44px;gap:34px}.press .logo{width:400px}
.press .who{font:400 46px/1 R;letter-spacing:.03em;text-transform:uppercase;background:#8aebc1;border-radius:99px;padding:20px 38px 20px 40px;margin:0}
.pic{position:relative;width:600px;height:630px;border-left:6px solid #e4e4e4;overflow:hidden}.pic img{width:100%;height:100%;object-fit:cover;display:block}
.pic svg{position:absolute;right:30px;bottom:30px;width:104px;height:104px}
.av{width:440px;height:480px;object-fit:contain;display:block}`;

(async () => {
  const { PAGES } = await import('../src/data/pages.js');
  const { allMembers } = await import('../src/data/members.js');
  const members = allMembers(JSON.parse(read('src/data/live/season.json')));
  for (const d of ['profiles', 'press']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  const draw = async (name, cls, title, art, under = '') => {
    if (only.length && !only.includes(path.basename(name))) return;
    await p.setContent(`<style>${CSS}</style><div class="c ${cls}"><div class="l"><img class="logo" src="${logo}">${title ? `<h1 class="t">${esc(title)}</h1>` : ''}${under}</div>${art}</div>`);
    await p.evaluate(async () => {
      await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
      // the icon: cut to its drawing, so every one sits dead center and is the same size
      const g = document.querySelector('.tile svg');
      if (g) { const b = g.getBBox(), k = Math.max(b.width, b.height); g.setAttribute('viewBox', [b.x + (b.width - k) / 2, b.y + (b.height - k) / 2, k, k].join(' ')); }
      // a long name gets a size that fits its column
      const t = document.querySelector('.t'); if (!t) return;
      const room = t.parentElement.clientWidth; let s = 84;
      if (/ /.test(t.textContent) && t.scrollWidth > room) t.classList.add('two');
      while (s > 40 && t.scrollWidth > room) t.style.fontSize = --s + 'px';
    });
    await p.screenshot({ path: path.join(OUT, name + '.png') });
    console.log(name);
  };
  await draw('league', 'home', '', '');
  for (const g of PAGES)
    await draw(g.icon, '', g.shareName ?? g.name, `<div class="tile">${read(`src/components/icons/${g.icon}.svg`)}</div>`);
  for (const m of members) {
    const f = ['avatars-profile', 'avatars'].map((s) => path.join(D, s, m.key + '.svg')).find((x) => fs.existsSync(x));
    if (!f) { console.warn('no avatar for ' + m.key + ': its link shows the league picture'); continue; }
    await draw('profiles/' + m.key, '', m.name, `<img class="av" src="${uri(fs.readFileSync(f, 'utf8'))}">`);
  }
  for (const m of members) {
    const f = path.join(ROOT, 'public/press', m.key + '.webp'); if (!fs.existsSync(f)) continue;
    await draw('press/' + m.key, 'press', 'Press Room', `<div class="pic"><img src="data:image/webp;base64,${fs.readFileSync(f).toString('base64')}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#333"/><path d="M9.7 7.7v8.6l6.9-4.3z" fill="#fff" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></div>`, `<p class="who">${esc(m.name)}</p>`);
  }
  await b.close();
})();
