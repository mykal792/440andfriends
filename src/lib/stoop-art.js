// The furniture at The Stoop (stoop.js), drawn in the slouch couch's style: thick black lines, beat up. Every seat = a back, the guy, then a
// front that laps over the bottom of his drawing. Sizes are in the couch's own units (a couch cushion = 58), so one guy is the same size everywhere.
import { art, tear, COUCH } from './slouch-couch.js';
const L = 'stroke="#000" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const { U, ARM, H, G } = COUCH;
const svg = (k, w, h, body, defs = '') => `<svg class="yd-v yd-v${k}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${defs}${body}</svg>`;

// the ugly armchair: pinkish tan, rolled arms, a faded flower print, stains, a rip with the stuffing coming out, a missing foot (a brick)
function pink(on) {
  const W = 122, x0 = 30, C = 62, P = '#cf9f8f', S = '#dcb0a0', D = '#b28173', fl = 'url(#ydfl)';
  const defs = (k) => `<defs><pattern id="ydfl${k}" width="27" height="25" patternUnits="userSpaceOnUse" patternTransform="rotate(-7)"><g fill="#b97f70"><circle cx="6" cy="5" r="2"/><circle cx="9.4" cy="7.4" r="2"/><circle cx="8.1" cy="11.3" r="2"/><circle cx="4" cy="11.3" r="2"/><circle cx="2.7" cy="7.4" r="2"/></g><circle cx="6" cy="8.2" r="1.7" fill="#eed3a6"/><path d="M19 17q3-4 6-1-2 4-6 1zm-1 1q-4 0-4 4 4 0 4-4z" fill="#a09a6c"/></pattern></defs>`;
  const part = (k, d, f, a = '') => `<path d="${d}" fill="${f}"/>${a}<path d="${d}" fill="${fl.replace(')', k + ')')}" ${L}/>`;
  const stain = (x, y, r) => `<path d="M${x - r} ${y}q0-${r * .7} ${r * .8}-${r * .6}t${r}-${r * .1} ${r * .3} ${r * .8}-${r} ${r * .5}-${r * 1.1}-${r * .6}z" fill="#7d5a3c" opacity=".42"/>`;
  const cush = [0].map((i) => { const a = x0 + C * i, b = a + C; return part('f', on.includes(i) ? `M${a} 80q${C / 2} 10 ${C} 0V95q-${C / 2} 6-${C} 0z` : `M${a} 79q${C / 2} 4 ${C} 0V95q-${C / 2} 4-${C} 0z`, S); }).join('');
  const arm = (x, d) => part('f', `M${x} 104V70q${d * -3} -15 ${d * 10} -18 ${d * 17} -1 ${d * 17} 11V104z`, P) + `<path d="M${x + d * 6} 66q${d * 3} -6 ${d * 9} -4" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"/>`;
  return { W,
    back: svg('b', W, H, part('b', `M${x0 - 5} 92V40q0-17 17-19 19-6 38 0 17 2 17 19V92z`, P) + '<path d="M44 47l3 3M78 47l-3 3" stroke="#000" stroke-width="2.4" stroke-linecap="round"/>', defs('b')),
    front: svg('f', W, H, `<path d="M16 103h10l-2 8h-7z" fill="#333" ${L}/><path d="M${W - 34} 104h20v8h-20z" fill="#b5533c" ${L}/>${part('f', `M${x0 - 4} 91H${W - x0 + 4}V104H${x0 - 4}z`, D)}${cush}${stain(50, 90, 8)}${stain(74, 98, 4)}${arm(5, 1)}${arm(W - 5, -1)}${stain(W - 14, 78, 6)}${tear(76, 87, -6, .9)}${tear(16, 90, 64, .62)}`, defs('f')) };
}
// a folding lawn chair, one strap gone
function chair(on, i = 0) {
  const W = 78, A = ['#2eb57b', '#f4862c', '#0c9bd7'][i % 3], bar = (d, w = 5) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${w + 3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#d9d9d6" stroke-width="${w - 1.4}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const web = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="#000" stroke-width="1.8"/>`;
  return { W,
    back: svg('b', W, H, bar('M14 88V36q0-9 9-9H55q9 0 9 9V88') + [18, 29, 40, 51].map((x, j) => web(x, 30, 9, 56, j % 2 ? '#fff' : A)).join('') + [36, 48, 60, 72].map((y, j) => web(15, y, 48, 7.5, j % 2 ? A : '#fff')).join('')),
    front: svg('f', W, H, bar('M14 86L62 109') + bar('M64 86L16 109') + bar('M9 109H69', 4.4)
      + `<path d="${on ? 'M10 80q29 10 58 0V92q-29 7-58 0z' : 'M10 81q29 4 58 0V91q-29 3-58 0z'}" fill="${A}" ${L}/>` + [22, 39, 56].map((x) => `<path d="M${x - 4} ${on ? 84 : 82.4}v${on ? 9 : 9.4}M${x + 4} ${on ? 84 : 82.4}v${on ? 9 : 9.4}" stroke="#fff" stroke-width="2.4"/>`).join('')
      + bar('M8 86V62') + bar('M70 86V62') + `<path d="M4 60H20M58 60H74" stroke="#000" stroke-width="10" stroke-linecap="round"/><path d="M4 60H20M58 60H74" stroke="#fff" stroke-width="4.6" stroke-linecap="round"/>`
      + (i % 3 === 1 ? '<path d="M44 92q4 8-1 14" fill="none" stroke="#fff" stroke-width="4"/>' : '')) };
}
const can = (x, y, r, c, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M-6-11h12l1.4 2.6V8.6L6 11H-6l-1.4-2.4V-8.4z" fill="#d9d9d6" ${L.replace('"3"', '"2.4"')}/><path d="M-7.4-5.6H7.4V6H-7.4z" fill="${c}" stroke="#000" stroke-width="1.6"/><path d="M-4 .2q4-4 8 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M-2-11h4" stroke="#6f6f6c" stroke-width="1.6"/></g>`;
// the coffee table, the old TV with its rabbit ears, the cans (some of them spilled). The screen itself is HTML, laid over `SCREEN`.
export const TV = { W: 168, H: 134, S: [36, 32, 78, 55] };
export const tvArt = () => svg('t', TV.W, TV.H, `
  <path d="M24 108l-6 25M144 108l6 25M44 108v18M124 108v18" stroke="#000" stroke-width="9" stroke-linecap="round"/><path d="M24 108l-6 25M144 108l6 25M44 108v18M124 108v18" stroke="#8a5a35" stroke-width="4" stroke-linecap="round"/>
  <path d="M14 96H154L166 107H2z" fill="#b98250" ${L}/><path d="M2 107H166V114H2z" fill="#8a5a35" ${L}/><path d="M34 101h40M96 103h46" stroke="#8a5a35" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M10 104q-3-5 5-5t11 2 5 4-9 2.6-12-1.6z" fill="#f6dc8c" stroke="#c9a43c" stroke-width="1.4"/><path d="M8 108q2 6-1 11 -3 3-4-1 1-5-1-10z" fill="#f6dc8c" stroke="#c9a43c" stroke-width="1.2"/>
  <path d="M78 24L52 3M84 24L112 4" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M78 24L52 3M84 24L112 4" stroke="#d9d9d6" stroke-width="2" stroke-linecap="round"/><circle cx="52" cy="3" r="3" fill="#d9d9d6" stroke="#000" stroke-width="1.6"/><path d="M108 8l8-8 2 7z" fill="#d9d9d6" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M36 97h12v4H36zM112 97h12v4h-12z" fill="#333" stroke="#000" stroke-width="2"/>
  <rect x="28" y="24" width="112" height="73" rx="7" fill="#7a4e2d" ${L}/><path d="M32 30h104M32 91h104" stroke="#91623c" stroke-width="2"/>
  <rect x="33" y="29" width="84" height="61" rx="9" fill="#2b2b2b" stroke="#000" stroke-width="2"/>
  <circle cx="128" cy="41" r="6" fill="#d9d9d6" stroke="#000" stroke-width="2"/><path d="M128 41l3-3.6" stroke="#000" stroke-width="2"/><circle cx="128" cy="57" r="4.4" fill="#d9d9d6" stroke="#000" stroke-width="2"/><path d="M123 69h10M123 74h10M123 79h10M123 84h10" stroke="#000" stroke-width="2" stroke-linecap="round"/>
  ${can(19, 98, -82, '#0c9bd7', .82)}${can(152, 91, 0, '#ed402e', .86)}`);
// cans in the grass, one tipped over
export const cansArt = () => svg('c', 74, 26, `<path d="M20 20q8-3 14 0t9 1-6 3.6-17-.6z" fill="#f6dc8c" opacity=".7"/>${can(11, 17, 78, '#ed402e', .8)}${can(48, 13, 6, '#0c9bd7', .8)}${can(65, 18, -100, '#8aebc1', .72)}`);

// every seat, in the order they fill up. `on` = which of its own spots have a guy
const COUCHX = (i) => ARM + U * i + (U - G) / 2;
export const PIECES = {
  couch: { W: ARM * 2 + U * 3, spots: 3, x: COUCHX, art: (on) => { const a = art(3, 'ydc', on); return a; } },
  pink: { W: 122, spots: 1, x: () => 30 + (62 - G) / 2, art: (on) => pink(on) },
  chair: { W: 78, spots: 1, x: () => (78 - G) / 2, art: (on, i) => chair(on.length, i) },
};
export const SIZE = { H, G };
