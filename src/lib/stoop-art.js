// The furniture at The Stoop (stoop.js), drawn in the slouch couch's style: thick black lines, beat up. Every seat = a back, the guy, then a
// front that laps over the bottom of his drawing. Sizes are in the couch's own units (a couch cushion = 58), so one guy is the same size everywhere.
import { art, tear, COUCH } from './slouch-couch.js';
import SKULL from '../components/footer-skull.svg?raw';
const L = 'stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const { U, ARM, H, G } = COUCH;
const svg = (k, w, h, body, defs = '') => `<svg class="yd-v yd-v${k}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${defs}${body}</svg>`;

// the recliner from the guys' own photo of the front yard: dusty pink, puffy, dirty, a rip with the stuffing coming out, the footrest folded in, a lever
function pink(on) {
  const W = 122, x0 = 29, C = 64, P = '#d39a8c', S = '#e0b0a2', D = '#b97e70', line = 'fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"', soft = `fill="none" stroke="${D}" stroke-width="2.4" stroke-linecap="round"`;
  const part = (d, f) => `<path d="${d}" fill="${f}" ${L}/>`;
  const stain = (x, y, r) => `<path d="M${x - r} ${y}q0-${r * .7} ${r * .8}-${r * .6}t${r}-${r * .1} ${r * .3} ${r * .8}-${r} ${r * .5}-${r * 1.1}-${r * .6}z" fill="#7d5a3c" opacity=".42"/>`;
  const sit = on.length ? 8 : 3;
  const arm = (x, d) => part(`M${x} 104V74q${d * -4} -17 ${d * 9} -19 ${d * 20} -1 ${d * 19} 13V104z`, P) + `<path d="M${x + d * 2} 76q${d * 12} 6 ${d * 24} 0" ${line}/><path d="M${x + d * 7} 63q${d * 4} -4 ${d * 9} -2" ${soft}/>`;
  return { W,
    back: svg('b', W, H, part(`M${x0 - 7} 92V50q-3-9 1-19 3-15 21-15h34q18 0 21 15 4 10 1 19V92z`, P) + `<path d="M${x0 - 5} 45q37 9 74 0" ${line}/><path d="M46 24q15-3 30 0M31 56l5 3M91 56l-5 3" ${soft}/>${stain(88, 36, 5)}`),
    front: svg('f', W, H, `<path d="M15 104H107V111H15z" fill="#333" ${L}/><path d="M114 82l6-10" stroke="#000" stroke-width="7" stroke-linecap="round"/><path d="M114 82l6-10" stroke="#8a5a35" stroke-width="3" stroke-linecap="round"/>`
      + part(`M${x0 - 3} 92H${x0 + C + 3}V107q-35 4-70 0z`, P) + `<path d="M${x0 + 8} 101q24 3 48 0" ${soft}/>`
      + part(`M${x0} 80q${C / 2} ${sit} ${C} 0V93q-${C / 2} 6-${C} 0z`, S) + stain(48, 91, 7) + stain(78, 101, 4) + arm(4, 1) + arm(W - 4, -1) + stain(W - 14, 88, 6) + tear(76, 88, -6, .9) + tear(15, 91, 64, .62)) };
}
// a folding lawn chair
function chair(on, i = 0) {
  const W = 78, A = ['#2eb57b', '#f4862c', '#0c9bd7'][i % 3], bar = (d, w = 5) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${w + 3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#d9d9d6" stroke-width="${w - 1.4}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const seat = on ? 'M10 80q29 10 58 0V92q-29 7-58 0z' : 'M10 81q29 4 58 0V91q-29 3-58 0z';
  const web = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="#000" stroke-width="1.8"/>`;
  return { W,
    back: svg('b', W, H, bar('M14 88V36q0-9 9-9H55q9 0 9 9V88') + [18, 29, 40, 51].map((x, j) => web(x, 30, 9, 56, j % 2 ? '#fff' : A)).join('') + [36, 48, 60, 72].map((y, j) => web(15, y, 48, 7.5, j % 2 ? A : '#fff')).join('')),
    front: svg('f', W, H, bar('M14 86L62 109') + bar('M64 86L16 109') + bar('M9 109H69', 4.4)
      + `<path d="${seat}" fill="${A}"/>` + [22, 39, 56].map((x) => `<path d="M${x - 4} ${on ? 83 : 82}v${on ? 10 : 9.6}M${x + 4} ${on ? 83 : 82}v${on ? 10 : 9.6}" stroke="#fff" stroke-width="2.4"/>`).join('') + `<path d="${seat}" fill="none" ${L}/>`   // the white stripes under the black edge (owner, Dec 2026)
      + bar('M8 86V62') + bar('M70 86V62') + `<path d="M4 60H20M58 60H74" stroke="#000" stroke-width="10" stroke-linecap="round"/><path d="M4 60H20M58 60H74" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>`) };
}
const can = (x, y, r, c, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-6-11h12l1.4 2.6V8.6L6 11H-6l-1.4-2.4V-8.4z" fill="#d9d9d6" ${L.replace('"3"', '"2.4"')}/><path d="M-7.4-5.6H7.4V6H-7.4z" fill="${c}" stroke="#000" stroke-width="1.6"/><path d="M-4 .2q4-4 8 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M-2-11h4" stroke="#6f6f6c" stroke-width="1.6"/></g>`;
// what was on the table in the photo: a 2-liter (one, owner took the left one off), shot glasses, a mason jar (no real brands)
const soda = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M-3.5-39h7v5q6 4 6 11V-3q0 3-3 3h-13q-3 0-3-3v-20q0-7 6-11z" fill="#4a2418" ${L.replace('"3"', '"2.4"')}/><path d="M-9.5-22h19v12h-19z" fill="#ed402e" stroke="#000" stroke-width="1.6"/><path d="M-6-14L5-18" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M-4-43h8v5h-8z" fill="${c}" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/></g>`;
const shot = (x, y, f = '') => `<path d="M${x - 4.6} ${y - 11}h9.2l-1.5 11h-6.2z" fill="#e8f4f6" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/>${f ? `<path d="M${x - 3.2} ${y - 5}h6.4l-.6 4h-5.2z" fill="${f}"/>` : ''}`;
const jar = (x, y) => `<path d="M${x - 7} ${y - 18}q-2 2-2 4v11q0 3 3 3h12q3 0 3-3v-11q0-2-2-4z" fill="#e8f4f6" stroke="#000" stroke-width="2" stroke-linejoin="round"/><path d="M${x - 7.6} ${y - 7}h15.2v4q0 1.6-1.6 1.6h-12q-1.6 0-1.6-1.6z" fill="#c9822f"/><path d="M${x - 7} ${y - 22}h14v4h-14z" fill="#d9d9d6" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/>`;
// the dark oval coffee table, the old TV with its rabbit ears, the bottles + glasses, a spilled can. The screen itself is HTML, laid over `S`.
export const TV = { W: 224, H: 164, S: [36, 35, 130, 83] };
export const tvArt = () => svg('t', TV.W, TV.H, `<g transform="translate(0 30)">
  <path d="M52 108l-8 22M172 108l8 22" stroke="#000" stroke-width="13" stroke-linecap="round"/><path d="M52 108l-8 22M172 108l8 22" stroke="#5b3423" stroke-width="7.5" stroke-linecap="round"/><path d="M34 131h22M168 131h22" stroke="#000" stroke-width="6" stroke-linecap="round"/><path d="M50 121H174" stroke="#000" stroke-width="8"/><path d="M50 121H174" stroke="#4a2a1c" stroke-width="3"/>
  <path d="M2 101v7q0 11 110 11t110-11v-7z" fill="#4a2a1c" ${L}/><ellipse cx="112" cy="101" rx="110" ry="12" fill="#6d4130" ${L}/><path d="M22 106q22 4 48 5M150 111q30-1 50-5" stroke="#4a2a1c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  <path d="M176 109q-3-4 6-4.5t13 1.5 4 3.5-10 2.4-13-1.5z" fill="#f6dc8c" stroke="#c9a43c" stroke-width="1.3"/>
  <path d="M106 -4L78 -25M116 -4L146 -24" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M106 -4L78 -25M116 -4L146 -24" stroke="#d9d9d6" stroke-width="2" stroke-linecap="round"/><circle cx="78" cy="-24.500" r="2.6" fill="#d9d9d6" stroke="#000" stroke-width="1.6"/><circle cx="146" cy="-23.500" r="2.6" fill="#d9d9d6" stroke="#000" stroke-width="1.6"/>
  <path d="M42 95h13v6H42zM169 95h13v6h-13z" fill="#333" stroke="#000" stroke-width="2"/>
  <rect x="27" y="-4" width="170" height="100" rx="8" fill="#9a6238" ${L}/><path d="M32 2h160M32 91.500h160" stroke="#b98250" stroke-width="2"/>
  <rect x="33" y="2" width="136" height="89" rx="10" fill="#2b2b2b" stroke="#000" stroke-width="2"/>
  <circle cx="183" cy="17" r="7" fill="#d9d9d6" stroke="#000" stroke-width="2"/><path d="M183 17l3.500-4.200" stroke="#000" stroke-width="2"/><circle cx="183" cy="36" r="5.200" fill="#d9d9d6" stroke="#000" stroke-width="2"/><path d="M177.500 52h11M177.500 58h11M177.500 64h11M177.500 70h11M177.500 76h11" stroke="#000" stroke-width="2" stroke-linecap="round"/>
  ${soda(210, 103, '#f6c835')}${jar(25, 107)}${shot(44, 111, '#c9822f')}${shot(195, 110)}${can(170, 111, -82, '#0c9bd7', .74)}</g>`);
// cans in the grass, one tipped over
export const cansArt = () => svg('c', 74, 26, `<path d="M20 20q8-3 14 0t9 1-6 3.6-17-.6z" fill="#f6dc8c" opacity=".7"/>${can(11, 17, 78, '#ed402e', .8)}${can(48, 13, 6, '#0c9bd7', .8)}${can(65, 18, -100, '#8aebc1', .72)}`);

// every seat, in the order they fill up. `on` = which of its own spots have a guy
const COUCHX = (i) => ARM + U * i + (U - G) / 2;
// one end of the washers game (owner, Dec 2026: from the real yard): a low open wooden box, a silver coffee can standing in the middle, washers about. flip = the other end
const washer = (x, y, c, r = 5.4, k = .5, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse rx="${r}" ry="${r * k}" fill="${c}" stroke="#000" stroke-width="1.7"/><ellipse rx="${r * .4}" ry="${r * .4 * k}" fill="#4d5055" stroke="#000" stroke-width="1.1"/></g>`;
export const WASH = { W: 78, H: 46 };
// painted like theirs (Penn State): the left box navy, the right one white. [front, top edge, inside back, inside floor, brush lines, nails]
export const WASHC = [['#1f3a6b', '#3d62a3', '#152a50', '#1b335f', '#152a50', '#0c1a33'], ['#f4f1ea', '#ffffff', '#c4c7c9', '#dcdedd', '#cfd1d0', '#8f9396']];
export const washersArt = (flip, [F, E, B, I, N, D] = WASHC[flip ? 1 : 0]) => svg(flip ? 'w1' : 'w0', WASH.W, WASH.H, `<g${flip ? ` transform="translate(${WASH.W} 0) scale(-1 1)"` : ''} stroke-linejoin="round" stroke-linecap="round">
<path d="M14 9H60L69 24H5z" fill="${E}" stroke="#000" stroke-width="3"/><path d="M16 11H58L60.500 15.500H13.200z" fill="${B}"/><path d="M13.200 15.500H60.500L65.500 23H8.500z" fill="${I}"/><path d="M16 10.800L13.200 15.800M58 10.800L60.500 15.800" stroke="#000" stroke-width="1.700"/><path d="M13.500 15.500H60" stroke="${N}" stroke-width="1"/>
${washer(17.5, 19.5, '#8aebc1', 6.2, .5)}
<path d="M27.500 7.500V23h19V7.500z" fill="#d9dde0" stroke="#000" stroke-width="2.600"/><path d="M31.500 10v13" stroke="#f4f6f7" stroke-width="2.600"/><path d="M41.500 10.500v12.500" stroke="#aab0b5" stroke-width="3.400"/><path d="M28 15.500q9 3.500 18 0M28 19q9 3.500 18 0" fill="none" stroke="#aab0b5" stroke-width="1"/>
<ellipse cx="37" cy="7.500" rx="9.500" ry="3.900" fill="#4a4f54" stroke="#000" stroke-width="2.600"/><path d="M29.500 7.300q7.500-3.600 15 0" fill="none" stroke="#f4f6f7" stroke-width="1.300"/>
<path d="M5 24H69V42H5z" fill="${F}" stroke="#000" stroke-width="3"/><path d="M8 27.200H66" stroke="${E}" stroke-width="2"/><path d="M12.500 30.600h17q5 0 8 1.200t9-.4h15.500M12 34q9-.4 13-2t10 1.300q3 1.400 0 2.700t-10 .1-12.500-.7M41 34.200q8-1.200 20.500-.4M39.500 37.200q10-1 23 .2M12 39.200q14-1 25 .2t24-.2" fill="none" stroke="${N}" stroke-width="1"/><ellipse cx="29.500" cy="34.200" rx="2.800" ry="1" fill="${N}"/><path d="M9.500 30v.1M9.500 37.500v.1M64.500 30v.1M64.500 37.500v.1" stroke="${D}" stroke-width="2.200"/>
${washer(72, 41.500, '#f4862c', 5.6, .46, -6)}</g>`);

// the black championship trophy, boiled down to the yard's thick lines (owner, Dec 2026): football, two posts, the skull plate, the base. It stands by the champ's chair
export const CUP = { W: 66, H: 122 };
const skull = SKULL.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>[\s\S]*$/g, '');
export const cupArt = () => svg('p', CUP.W, CUP.H, `<g ${L}><path d="M25 27h16q0 9 7 17H18q7-8 7-17z" fill="#3b3b3f"/><path d="M30 34v8M36 34v8" stroke="#6f6f73" stroke-width="1.800"/>
<path d="M12 48h9v42h-9zM45 48h9v42h-9z" fill="#3b3b3f"/><path d="M15 51v36M48 51v36" stroke="#77777a" stroke-width="2"/><path d="M29 48h8v44h-8z" fill="#2a2a2d"/><path d="M21 54h24v31H21z" fill="#29292b"/><path d="M8 43h50v6H8z" fill="#4a4a4e"/>
<path d="M33 1.800c9 0 13 8 13 16S41 33 33 33s-13-7-13-15.200 4-16 13-16z" fill="#3b3b3f"/><path d="M6 90h54v23H6z" fill="#333336"/><path d="M2 113h62v7H2z" fill="#4a4a4e"/></g>
<g fill="none" stroke-linecap="round"><path d="M23.500 20q0-10 5-14" stroke="#8f9396" stroke-width="2"/><path d="M33 4v11" stroke="#fff" stroke-width="1.800"/><path d="M30 6.500h6M30 10h6M30 13.500h6" stroke="#fff" stroke-width="1.700"/><path d="M22 23q11 8 22 0" stroke="#77777a" stroke-width="1.600"/><path d="M9.500 93.500H56" stroke="#5f5f63" stroke-width="1.800"/></g>
<g transform="translate(23.900 62) scale(.725)" fill="#fff">${skull}</g><text x="33" y="107.400" text-anchor="middle" textLength="46" lengthAdjust="spacingAndGlyphs" style="font-family:var(--R)" font-size="12" fill="#fff">CHAMP</text>`);

export const PIECES = {
  couch: { W: ARM * 2 + U * 3, spots: 3, x: COUCHX, art: (on) => { const a = art(3, 'ydc', on); return a; } },
  pink: { W: 122, spots: 1, x: () => 29 + (64 - G) / 2, art: (on) => pink(on) },
  chair: { W: 78, spots: 1, x: () => (78 - G) / 2, art: (on, i) => chair(on.length, i) },
};
export const SIZE = { H, G };

// the boombox (yard-radio.js): the one the owner drew for the podcast page, kept simple because it's small out here (Jan 2027). The notes only show while somebody's listening (`.go`)
export const BOOM = { W: 84, H: 58 };
const note = (c, x, y) => `<g class="nt ${c}"><path d="M${x} ${y}v-11l8-2v11" fill="none" stroke="#000" stroke-width="2.600" stroke-linejoin="round"/><ellipse cx="${x - 2.200}" cy="${y}" rx="3" ry="2.400"/><ellipse cx="${x + 5.800}" cy="${y - 2}" rx="3" ry="2.400"/></g>`;
const cone = (x) => `<circle cx="${x}" cy="39" r="11.800" fill="#fff" stroke="#333" stroke-width="2"/><g class="cone"><circle cx="${x}" cy="39" r="8.600" fill="#58595b"/><circle cx="${x}" cy="39" r="3" fill="#1c1c1c"/><circle cx="${x + 1}" cy="38" r=".9" fill="#a9a9ab"/></g>`;
// notes = false: just the box, for the games' canvas (yard-boom.js), which puts the notes over it itself
export const boomNotes = () => `${note('a', 22, 4)}${note('b', 58, 2)}${note('c', 40, -2)}`;
export const boomArt = (notes = true) => svg('r', BOOM.W, BOOM.H, `${notes ? boomNotes() : ''}<path d="M9 18L11.500 6q.5-2.500 3-2.500H69.500q2.500 0 3 2.500L75 18" fill="none" stroke="#000" stroke-width="4.600" stroke-linejoin="round"/><path d="M13 8q.4-3.600 2.500-3.600H67" fill="none" stroke="#a9a9ab" stroke-width="1.200" stroke-linecap="round"/>
<rect x="3" y="14" width="78" height="42" rx="5" fill="#cdced2" ${L}/><rect x="15" y="17.500" width="54" height="6" rx="3" fill="#58595b"/><path d="M26 20.500H58" stroke="#1c1c1c" stroke-width="1.600" stroke-dasharray="1.600 4"/><path d="M42.500 18v5" stroke="#fff" stroke-width="1.800"/>${cone(17.500)}${cone(66.500)}
<rect x="31.500" y="27" width="21" height="16" rx="2" fill="#fff" stroke="#333" stroke-width="2.200"/><rect x="34.500" y="31" width="15" height="8" fill="#aecbf5"/><circle cx="38.500" cy="35" r="2.600" fill="#333"/><circle cx="45.500" cy="35" r="2.600" fill="#333"/><circle cx="38.500" cy="35" r=".9" fill="#fff"/><circle cx="45.500" cy="35" r=".9" fill="#fff"/>
<rect x="32.500" y="46.500" width="19" height="5" rx="1.500" fill="#f4f6f7" stroke="#333" stroke-width="1.500"/><path d="M37.300 47v4M42 47v4M46.700 47v4" stroke="#333" stroke-width="1.100"/>`);

// the parking meters on the front sidewalk (the state college street). They stand in front of the chairs (owner, Dec 2026). r = the red EXPIRED flag is up. 1 unit = 1 of the picture's pixels
export const METER = { W: 40, H: 154, K: 1 / 1.75 };
export const meterArt = (r) => svg('m', METER.W, METER.H, `<g transform="translate(20 150)" stroke="#000" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M-15 0q0-9 15-9t15 9z" fill="#77777a"/><path d="M-5-7V-78H5V-7z" fill="#a9a9ab"/><path d="M-12-78h24l-3 10H-9z" fill="#77777a"/>
<path d="M-22-116q0-26 22-26t22 26v32q0 7-7 7h-30q-7 0-7-7z" fill="#8f9396"/><path d="M-14-114q0-19 14-19t14 19v4h-28z" fill="#f4f1ea" stroke-width="3.500"/>${r ? '<path d="M-10-120h20v9h-20z" fill="#ed402e" stroke-width="2"/>' : '<path d="M0-112l6-11" stroke-width="3"/>'}
<path d="M-7-101h14" stroke-width="4.500"/><circle cx="0" cy="-89" r="4.500" fill="#d9d9d6" stroke-width="3"/><path d="M-16-122q2-10 9-13" fill="none" stroke="#fff" stroke-width="2.500" opacity=".7"/></g>`);
