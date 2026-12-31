// The house behind The Stoop (/stoop/): the owner's drawing (src/components/stoop-art/house-original.png, 2046 x 768) with the lawn made deeper so
// there's room for the furniture (the walk, sidewalk and road moved down) and 440 on the red door. From the guys' own photo of the yard (owner, Dec 2026):
// the guitar on its stand + the empties by the steps, the bedsheet sign in the front window, the skull flag out of the top window. Writes src/components/stoop-art/house.webp
// (2046 x 918; the owner, Dec 2026: a short front yard, the furniture close to the house). A new drawing: put it in, check CUT (where the empty lawn starts) and the walk's edges, run it: node scripts/stoop-house.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), A = path.join(R, 'src/components/stoop-art/');
const pic = 'data:image/png;base64,' + fs.readFileSync(A + 'house-thin.png').toString('base64');
// the same with the right side from the owner's second drawing laid in (Dec 2026, street.png: the hoop, the car, the side street and its sidewalk). Only the Stoop's: the washers game repeats the right side on wide screens, which would park a second car.
// Both come out of scripts/stoop-lines.py, which takes the drawing's thick black lines down (owner, Dec 2026: the bushes' stroke was much thicker than the furniture's, then the house's too)
const drawn = 'data:image/png;base64,' + fs.readFileSync(A + 'house-original.png').toString('base64'); // the front sidewalk, its two lines shaved from the outside below
const yardPic = 'data:image/png;base64,' + fs.readFileSync(A + 'house-yard.png').toString('base64');
const font = 'data:font/otf;base64,' + fs.readFileSync(path.join(R, 'public/fonts/rotundo.otf')).toString('base64');
const W = 2046, CUT = 688, ADD = 150, WALK = 690 + ADD, H = 768 + ADD, LAWN = '#a7cb3e', PATH = '#f8e8d3';
const tuft = (x, y) => `<g transform="translate(${x} ${y})" fill="#0b0d02"><ellipse cx="0" cy="-3" rx="4.6" ry="9"/><ellipse cx="-12" cy="0" rx="4" ry="8" transform="rotate(-32 -12 0)"/><ellipse cx="12" cy="0" rx="4" ry="8" transform="rotate(32 12 0)"/></g>`;
// the acoustic guitar on its stand, the stand's feet at y (owner, Dec 2026: a real stand, two legs + the arms the body rests on)
const guitar = (x, y) => { const legs = 'M0-46L-27-2M0-46L27-2M-34-1h13M21-1h13', arms = 'M-20-34v10q0 6 6 6h28q6 0 6-6v-10'; return `<g transform="translate(${x} ${y})" stroke-linejoin="round" stroke-linecap="round"><path d="${legs}" fill="none" stroke="#000" stroke-width="11"/><path d="${legs}" fill="none" stroke="#8f9396" stroke-width="4"/><g transform="translate(0 -9) rotate(5)">
<path d="M-6-190h12v90H-6z" fill="#5b3423" stroke="#000" stroke-width="5"/><path d="M-9-216h18l-3 28h-12z" fill="#8a5a35" stroke="#000" stroke-width="5"/><path d="M-11-210h-3M-11-200h-3M11-210h3M11-200h3" stroke="#000" stroke-width="5"/>
<path d="M0-122c15 0 25 7 25 20 0 11-6 13-6 20s15 13 15 34c0 23-15 32-34 32s-34-9-34-32c0-21 15-27 15-34s-6-9-6-20c0-13 10-20 25-20z" fill="#e3b069" stroke="#000" stroke-width="6"/>
<path d="M8-74q18 2 16 22-12 2-20-8z" fill="#5b3423"/><circle cx="0" cy="-76" r="11" fill="#2b1a12" stroke="#8a5a35" stroke-width="3"/><path d="M-15-42h30" stroke="#5b3423" stroke-width="7"/><path d="M-2.500-186V-42M2.500-186V-42" stroke="#f8e8d3" stroke-width="1.400"/></g>
<path d="${arms}" fill="none" stroke="#000" stroke-width="11"/><path d="${arms}" fill="none" stroke="#8f9396" stroke-width="4"/></g>`; };
const bottle = (x, y, c, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#000" stroke-width="3.500" stroke-linejoin="round"><path d="M-3-34h6v9q5 3 5 9V-1H-8v-15q0-6 5-9z" fill="${c}"/><path d="M-8-13H8v7H-8z" fill="#fff" stroke-width="2"/></g>`;
// WE ARE PENN ST in marker on a bedsheet, filling the three front windows (GLASS = each one's left edge + width, in the picture's pixels). One letter to a pane, so the bars never cut one,
// and the bars + each pane's edge are drawn in over it (owner, Dec 2026: the sign looked weird with gaps between the letters and no window lines)
const GLASS = [[1388, 51], [1452, 51], [1516, 51]], GY = 462, GH = 92, MID = 510;
const LET = { W: 'M-8-12L-4 12 0-5 4 12 8-12', E: 'M6-12H-6V12H7M-6 0H4', A: 'M-7 12L0-12 7 12M-4 4H4', R: 'M-6 12V-12Q7-13 7-5T-5 1L7 12', P: 'M-6 12V-12Q8-13 7-5T-5 2', N: 'M-6 12V-12L6 12V-12', S: 'M6-10Q-6-15-6-6T1 0T6 7T-7 10', T: 'M-7-12H7M0-12V12' };
const ink = ['WEARE ', 'PENNST'].map((l, r) => [...l].map((ch, i) => { const [x, w] = GLASS[i >> 1]; return LET[ch] ? `<path d="${LET[ch]}" transform="translate(${x + w * (i % 2 ? 0.765 : 0.24)} ${r ? 533.5 : 486}) rotate(${[-3, 2, -1, 3, -2, 1][(i + r * 2) % 6]}) scale(.84 ${r ? 1.02 : 1.12})"/>` : ''; }).join('')).join('');
const sign = `${GLASS.map(([x, w]) => `<path d="M${x} ${GY}h${w}v${GH}h-${w}z" fill="#d5dbe0"/>`).join('')}<path d="M1389 469q22 7 49-1M1453 548q25-7 49 1M1517 470q26 8 49-2" fill="none" stroke="#bcc4cc" stroke-width="3"/>
<g fill="none" stroke="#2f55a4" stroke-width="4.800" stroke-linecap="round" stroke-linejoin="round">${ink}</g>
${GLASS.map(([x, w]) => { const m = x + w / 2, B = `M${m} ${GY}v${GH}M${x} ${MID}h${w}`; return `<path d="${B}" stroke="#2b1f18" stroke-width="8"/><path d="M${x} ${GY}h${w}v${GH}h-${w}z" fill="none" stroke="#2b1f18" stroke-width="2.500" stroke-linejoin="round"/><path d="${B}" stroke="#fff6ea" stroke-width="4.500"/>`; }).join('')}`;
// the skull flag (the site's own skull, footer-skull.svg) hung out of the top window, down over its sill to just above the door
const skull = fs.readFileSync(path.join(R, 'src/components/footer-skull.svg'), 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>[\s\S]*$/g, '');
const flag = `<g stroke="#000" stroke-linejoin="round" stroke-linecap="round"><path d="M1123 303H1191V331H1123z" fill="#10242e" stroke="none"/><path d="M1126 303H1188" stroke="#fff6ea" stroke-width="5"/>
<g transform="translate(1157 326) scale(.77) translate(-1157 -326)"><path d="M1083 327Q1157 320 1231 327Q1227 348 1231 370T1229 414Q1206 422 1182 415T1132 417T1082 417Q1087 394 1083 372T1083 327z" transform="translate(8 8.5)" fill="#1a0f08" stroke="#1a0f08" stroke-width="7.8" opacity=".4"/><path d="M1083 327Q1157 320 1231 327Q1227 348 1231 370T1229 414Q1206 422 1182 415T1132 417T1082 417Q1087 394 1083 372T1083 327z" fill="#1d1d1f" stroke-width="7.8"/>
<g transform="translate(1126 339) scale(2.48)" fill="#fff" stroke="none">${skull}</g></g></g>`;
// thin see-through shadows for a little depth (owner, Dec 2026: really subtle): light from the upper left, so they fall right + down. SOLID = the outside edge of each window, sill, vent and the door
// (x, y, right, bottom); FALL = the strips under the eaves and the two gables' left edges
const SOLID = [[530, 316, 590, 393], [473, 476, 647, 590], [466, 581, 654, 607], [755, 336, 908, 440], [1002, 448, 1071, 515], [995, 508, 1078, 535], [1241, 448, 1309, 515], [1234, 508, 1316, 535], [1372, 448, 1583, 565], [1365, 560, 1591, 587], [1386, 257, 1476, 373], [1113, 230, 1200, 323], [1105, 452, 1214, 598]];
const FALL = 'M257 341H470L464 351H257zM645 335H755V345H651zM1327 256H1386V265H1327zM1476 256H1543V265H1476zM1376 423H1633V433H1374zM558 267L432 466H444L564 277zM915 335H996L990 344H915zM1144 160L1030 330H1043L1157 160z';
// the door sits back in its arch: shade along the arch's left edge and top, inside the red
const DOOR = 'M1119 602V479a37.500 37.500 0 0 1 75 0V602z', DOOR_IN = 'M1128 602V487a37.500 37.500 0 0 1 75 0V602z';
const boxes = (d, c) => SOLID.map(([x, y, r, b]) => `<rect x="${x + d + 2}" y="${y + d + 2}" width="${r - x - 4}" height="${b - y - 4}" rx="8" fill="${c}"/>`).join('');
const shade = `<mask id="sh" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${CUT}">${boxes(7, '#fff')}<path d="${FALL}" transform="translate(-1.5 -2)" fill="#fff"/>${boxes(0, '#000')}<path d="M866 372h60v90h-60z" fill="#000"/></mask><path d="M0 0h${W}v${CUT}H0z" fill="#1a0f08" opacity=".2" mask="url(#sh)"/>
<path d="${DOOR}${DOOR_IN}" fill="#1a0f08" fill-rule="evenodd" opacity=".34" clip-path="url(#dr)"/><clipPath id="dr"><path d="${DOOR}"/></clipPath>`;
// that sidewalk and street carried on down our deeper lawn, along the drawing's own lines, to the front sidewalk
const street = `<path d="M1901 678L2043 ${WALK + 12}H${W}V678z" fill="#f9e9d8"/><path d="M1894 676h8.500L2042.700 ${WALK + 11}h-8.500z"/><path d="M1982 678L2046 737V678z" fill="#545661"/><path d="M1908 692H1995M1970 763H2046" stroke="#000" stroke-width="5"/>
<path d="M1979 676L2056 747" fill="none" stroke="#000" stroke-width="6.500"/>`;
// a parking meter on the sidewalk, its foot at (x, y): r = the red EXPIRED flag is up
const meter = (x, y, r) => `<g transform="translate(${x} ${y})" stroke="#000" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M-15 0q0-9 15-9t15 9z" fill="#77777a"/><path d="M-5-7V-78H5V-7z" fill="#a9a9ab"/><path d="M-12-78h24l-3 10H-9z" fill="#77777a"/>
<path d="M-22-116q0-26 22-26t22 26v32q0 7-7 7h-30q-7 0-7-7z" fill="#8f9396"/><path d="M-14-114q0-19 14-19t14 19v4h-28z" fill="#f4f1ea" stroke-width="3.500"/>${r ? '<path d="M-10-120h20v9h-20z" fill="#ed402e" stroke-width="2"/>' : '<path d="M0-112l6-11" stroke-width="3"/>'}
<path d="M-7-101h14" stroke-width="4.500"/><circle cx="0" cy="-89" r="4.500" fill="#d9d9d6" stroke-width="3"/><path d="M-16-122q2-10 9-13" fill="none" stroke="#fff" stroke-width="2.500" opacity=".7"/></g>`;
// shingles on the gray roof (owner, Dec 2026: a few lines, like the stone's, not all over): short courses with a tab or two hanging off, laid only where the drawing is roof gray (roofMask)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shingles = () => { let d = ''; for (let y = 176, r = 0; y < 400; y += 25, r++) for (let x = 230 + (r % 2) * 22; x < 1700;) { const n = 1 + Math.floor(rnd() * 3), w = 44;
  d += `M${x} ${y}h${n * w}`; for (let i = 0; i <= n; i++) if (rnd() < .62) d += `M${x + i * w} ${y}v${i % 2 ? 13 : 17}`; x += n * w + w * (1 + Math.floor(rnd() * 3)); } return d; };
// what stands by the steps. The washers game lays it over its own walk (washers-art/props.webp, PROPS = its corner + size in the picture)
const props = `${bottle(1205, 634, '#8a5a35')}${bottle(1220, 658, '#2eb57b')}${guitar(1072, 690)}`, PROPS = { x: 1020, y: 440, width: 220, height: 260 };
// the drawing's own bit of walk under the steps painted out (mulch, its edge, lawn), so the new walk's edges run straight up to the bottom step with nothing sticking out beside them
const patch = `<path d="M1060 661H1212L1240 664V669H1060z" fill="#6b381c"/><path d="M1060 669h182v8h-182z"/><path d="M1060 677h182V689h-182z" fill="${LAWN}"/>`;
// the walk: from the bottom step (y 661) to the sidewalk, one straight edge each side
const edge = (a, b) => `<path d="M${a - 4.5} 654H${a + 4.5}L${b + 4.5} ${WALK + 13}H${b - 4.5}z"/>`;
// yard = the Stoop's picture. Without it = the washers game's (src/components/washers-art/house.webp): just the house, nothing under it, because that game draws its own lawn and walk
const svg = (roof, yard = true) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>@font-face{font-family:R;src:url(${font})}</style>
<defs><clipPath id="t"><path d="M0 0h${W}v${yard ? CUT : CUT - 5}H0z"/></clipPath><clipPath id="b"><path d="M0 ${WALK}h${W}v${H - WALK}H0z"/></clipPath></defs>
${yard ? `<path d="M0 0h${W}v${H}H0z" fill="${LAWN}"/>
<g fill="#9bc139"><ellipse cx="420" cy="752" rx="330" ry="16"/><ellipse cx="1600" cy="760" rx="260" ry="16"/><ellipse cx="190" cy="808" rx="190" ry="12"/></g>
${[[60, 770], [330, 800], [640, 812], [1610, 806], [1840, 796]].map((p) => tuft(...p)).join('')}` : ''}
<image href="${yard ? yardPic : pic}" width="${W}" height="768" clip-path="url(#t)"/>
<image href="${roof}" width="${W}" height="768"/><g clip-path="url(#t)">${patch}</g>
${yard ? `<image href="${drawn}" y="${ADD}" width="${W}" height="768" clip-path="url(#b)"/><path d="M0 ${WALK}h2036v4.500H0z" fill="${LAWN}"/><path d="M0 ${WALK + 47.5}h${W}v3.500H0z" fill="#96bc3b"/>${street}
<path d="M1000 ${WALK + 12}h330v27.500h-330z" fill="${PATH}"/><path d="M1000 ${WALK + 4.5}h330v8.5h-330z" fill="#000"/>
<path d="M1097 661L1048 ${WALK + 14}H1268L1216 661z" fill="${PATH}"/><path d="M1075 752H1239M1052 ${WALK + 6}H1262" stroke="#bba48b" stroke-width="6"/>
${edge(1097, 1048)}${edge(1216, 1268)}<path d="M1000 ${WALK + 39}h330v8.5h-330z" fill="#000"/>` : ''}
<text x="1156.500" y="505" text-anchor="middle" font-family="R" font-size="22" letter-spacing=".5" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round" paint-order="stroke">440</text>
${shade}${sign}${yard ? props : ''}${flag}${yard ? meter(752, 864, 1) + meter(1702, 864, 0) : ''}</svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
  const roof = await p.evaluate(async ([pic, d, w]) => { const i = new Image(); i.src = pic; await i.decode(); const mk = () => Object.assign(document.createElement('canvas'), { width: w, height: 768 }).getContext('2d'); const a = mk(), b = mk(); a.drawImage(i, 0, 0);
    const m = a.getImageData(0, 0, w, 768); b.strokeStyle = '#454449'; b.lineWidth = 4.5; b.lineCap = b.lineJoin = 'round'; b.stroke(new Path2D(d)); const o = b.getImageData(0, 0, w, 768);
    for (let k = 0; k < m.data.length; k += 4) { const [r, g, u] = m.data.subarray(k, k + 3); if (Math.max(Math.abs(r - 95), Math.abs(g - 93), Math.abs(u - 98)) > 16) o.data[k + 3] = 0; } b.putImageData(o, 0, 0); return b.canvas.toDataURL(); }, [pic, shingles(), W]);
  const WS = path.join(R, 'src/components/washers-art/');
  for (const [to, art, clip] of [[A + 'house.webp', svg(roof)], [WS + 'house.webp', svg(roof, false), { x: 0, y: 0, width: W, height: 706 }], [WS + 'props.webp', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${props}</svg>`, PROPS]]) {
    if (!fs.existsSync(path.dirname(to))) continue;
    await p.setContent(`<body style="margin:0">${art}</body>`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
    const png = (await p.screenshot({ omitBackground: true, clip: clip ?? { x: 0, y: 0, width: W, height: H } })).toString('base64');
    const out = await p.evaluate(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .9).split(',')[1]; }, png);
    fs.writeFileSync(to, Buffer.from(out, 'base64'));
  }
  await b.close();
})();
