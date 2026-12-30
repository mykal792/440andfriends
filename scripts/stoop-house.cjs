// The house behind The Stoop (/stoop/): the owner's drawing (src/components/stoop-art/house-original.png, 2046 x 768) with the lawn made deeper so
// there's room for the furniture (the walk, sidewalk and road moved down) and 440 on the red door. Writes src/components/stoop-art/house.webp
// (2046 x 1088). A new drawing: put it in, check CUT (where the empty lawn starts) and the walk's edges, run it: node scripts/stoop-house.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), A = path.join(R, 'src/components/stoop-art/');
const pic = 'data:image/png;base64,' + fs.readFileSync(A + 'house-original.png').toString('base64');
const font = 'data:font/otf;base64,' + fs.readFileSync(path.join(R, 'public/fonts/rotundo.otf')).toString('base64');
const W = 2046, CUT = 688, ADD = 320, WALK = 690 + ADD, H = 768 + ADD, LAWN = '#a7cb3e', PATH = '#f8e8d3';
const tuft = (x, y) => `<g transform="translate(${x} ${y})" fill="#0b0d02"><ellipse cx="0" cy="-3" rx="4.6" ry="9"/><ellipse cx="-12" cy="0" rx="4" ry="8" transform="rotate(-32 -12 0)"/><ellipse cx="12" cy="0" rx="4" ry="8" transform="rotate(32 12 0)"/></g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>@font-face{font-family:R;src:url(${font})}</style>
<defs><clipPath id="t"><path d="M0 0h${W}v${CUT}H0z"/></clipPath><clipPath id="b"><path d="M0 ${WALK}h${W}v${H - WALK}H0z"/></clipPath></defs>
<path d="M0 0h${W}v${H}H0z" fill="${LAWN}"/>
<g fill="#9bc139"><ellipse cx="420" cy="800" rx="330" ry="20"/><ellipse cx="700" cy="950" rx="240" ry="17"/><ellipse cx="1620" cy="800" rx="300" ry="19"/><ellipse cx="1480" cy="950" rx="200" ry="16"/><ellipse cx="1930" cy="690" rx="190" ry="16"/><ellipse cx="190" cy="965" rx="190" ry="15"/></g>
${[[120, 760], [540, 770], [905, 760], [1400, 750], [1730, 768], [1960, 880], [60, 930], [420, 985], [1560, 985], [960, 985], [1880, 985]].map((p) => tuft(...p)).join('')}
<image href="${pic}" width="${W}" height="768" clip-path="url(#t)"/>
<image href="${pic}" y="${ADD}" width="${W}" height="768" clip-path="url(#b)"/>
<path d="M1000 ${WALK + 12}h330v28h-330z" fill="${PATH}"/><path d="M1000 ${WALK + 2}h330v10.5h-330z" fill="#000"/>
<path d="M1088 ${CUT - 5}Q1046 790 1030 ${WALK + 14}H1284Q1268 790 1226 ${CUT - 5}z" fill="${PATH}"/>
<path d="M1088.500 ${CUT - 9}Q1046 790 1030 ${WALK + 7}M1225.500 ${CUT - 9}Q1268 790 1284 ${WALK + 7}" fill="none" stroke="#000" stroke-width="11"/><path d="M1000 ${WALK + 39.5}h330v10h-330z" fill="#000"/>
<path d="M1056 772H1258M1040 868H1274" stroke="#bba48b" stroke-width="6"/><path d="M1034 ${WALK + 6}H1280" stroke="#bba48b" stroke-width="6"/>
<text x="1156.500" y="505" text-anchor="middle" font-family="R" font-size="22" letter-spacing=".5" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round" paint-order="stroke">440</text></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
  await p.setContent(`<body style="margin:0">${svg}</body>`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  const png = (await p.screenshot()).toString('base64');
  const out = await p.evaluate(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .9).split(',')[1]; }, png);
  fs.writeFileSync(A + 'house.webp', Buffer.from(out, 'base64')); await b.close();
})();
