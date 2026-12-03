// Renders email-safe PNGs (Gmail can't show SVG) into 440-data docs/email/.
const { chromium } = require('playwright'); const fs = require('fs');
// usage: node scripts/email-pngs.cjs <path to 440-data/docs/>
const D = (process.argv[2] || '../440-data/docs/').replace(/\/?$/, '/'), OUT = D + 'email/';
const MEMBERS = ['anthony','cam','chipper','coyne','dean','gangus','garrett','graham','greg','hayden','scarpitti','schilling','scotty'];
const font = 'data:font/otf;base64,' + fs.readFileSync(__dirname + '/../public/fonts/rotundo.otf').toString('base64');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
  const shot = async (html, w, h, file) => { await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>@font-face{font-family:R;src:url(${font})}html,body{margin:0;background:transparent}</style>${html}`); await p.waitForTimeout(150);
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } }); };
  for (const k of MEMBERS) {
    const f = D + 'avatars/' + k + '.svg';
    const inner = fs.existsSync(f) ? `<img src="data:image/svg+xml;base64,${fs.readFileSync(f).toString('base64')}" style="width:132px;height:132px;display:block">`
      : `<div style="width:132px;height:132px;border-radius:50%;background:#cfcfcc;display:grid;place-items:center;font:400 60px/1 R;color:#2d2d2d;padding-top:6px;box-sizing:border-box">${k[0].toUpperCase()}</div>`;
    await shot(inner, 132, 132, OUT + 'avatars/' + k + '.png');
  }
  // the league "440" circle for notices with no member behind them
  await shot(`<div style="width:132px;height:132px;border-radius:50%;background:#2d2d2d;display:grid;place-items:center;font:400 40px/1 R;color:#8aebc1;padding-top:4px;box-sizing:border-box">440</div>`, 132, 132, OUT + 'avatars/_league.png');
  const logo = fs.readFileSync(D + 'graphics/brand/440-logo-white.svg').toString('base64');
  await shot(`<img src="data:image/svg+xml;base64,${logo}" style="width:584px;display:block">`, 584, Math.ceil(584 * 26.19 / 146.04), OUT + '440-logo-white.png');
  await b.close();
})();
