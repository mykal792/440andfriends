// /faces/yard/<key>-<smile|flat|frown>.svg: the guy by the washers box, no gray box behind him, one face per kind of toss (washers.js).
// Smile = his happy avatar (avatars-won), or the moving one for whoever has none yet. Flat + frown = his Press Room drawing with the owner's
// shut mouth / frown, whose moustache arches along with it (owner, Dec 2026: the sad avatars' moustache is cut for a smile, so a frown looked
// weird under it). No Press Room drawing yet = his sad avatar with the same mouths, and TASH bends the moustache for the frown.
import { FIT, LIFT, SKIN, SPOT, skin } from '../../../lib/press-mouths.js';
const press = import.meta.glob('../../../components/press-art/**/*.svg', { query: '?raw', import: 'default', eager: true });
const part = (name) => (press[`../../../components/press-art/${name}.svg`] || '').replace(/<\?xml[^>]*>/, '').replace(/^\s*<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const files = import.meta.glob('../../../data/live/{avatars-won,avatars-lost,avatars-motion}/*.svg', { query: '?raw', import: 'default', eager: true });
const art = (style, key) => files[`../../../data/live/${style}/${key}.svg`];

// his mouth in the drawing: how its first path starts, how many paths it is, how far the line sits under the nose, how wide it is
const MOUTH = {
  anthony: ['M43.28,59.91', 1, 10.2, 9.5], coyne: ['M54.83,50.77', 6, 9.8, 9.5], gangus: ['M57.97,52.89', 6, 8.8, 12], garrett: ['M56.03,58.10', 1, 9.8, 11],
  graham: ['M51.8,57.29', 1, 9.8, 9], greg: ['M53.26,47.89', 7, 8, 11.5], hayden: ['M54.47,51.68', 1, 9.9, 11], scarpitti: ['M53.21,51.62', 7, 8.5, 12],
  schilling: ['M52.48,52.27', 4, 8.8, 11.5], scotty: ['M54.26,53.62', 1, 8.9, 9.5], cam: ['M52.480,48.610', 6, 11, 8.5], chipper: ['M57.830,53.080', 4, 8.6, 11],
};
// the happy avatars open and shut their mouths, so the smile is held still: these start differently from the sad ones
const WON = { anthony: 'M43.28,56.45', graham: 'M51.8,58.61', garrett: 'M56.03,56.96', hayden: 'M54.47,52.21', scotty: 'M54.26,54.15' };
const DRAWN = ['anthony', 'graham', 'coyne'];     // their happy avatars hardly smile, or not for long: they get a drawn one
const NOSE = /<path d="M([\d.]+),([\d.]+)c([^"]*)" style="fill:#e[89]9[bc]8[01]; stroke:#000; stroke-linecap:round;[^>]*\/>/g;
// the shut-mouth line some drawings end their mouth with: the only part a held smile leaves out. The others have his beard or hair in that spot (owner, Dec 2026: Schilling's beard vanished)
const LINE = /fill:none; stroke:#000; stroke-linecap:round; stroke-linejoin:round/;
const BEND = { smile: 2.4, flat: 0, frown: -2.7 };

// the Press Room drawings are the same drawings, bigger: how many of ours one of theirs is, where their nose sits, and where it goes on ours
const SCALE = .1865, MOUTHS = { flat: 1, frown: 8 };
const PLACE = { schilling: [248.65, 229.48, 48.63, 43.93, .1915], scarpitti: [250.71, 245.13, 49.17, 45.82], garrett: [251.99, 261.51, 49.41, 48.39], coyne: [249.47, 219.52, 48.94, 40.91], hayden: [249.47, 236.4, 48.94, 41.52], graham: [251.14, 245.59, 49.26, 46.64] };
const n2 = (n) => +n.toFixed(2);
function pressFace(key, mood) {
  const own = !!part(`${key}/mouth-1`), n = MOUTHS[mood], [px, py, x, y, scale = SCALE] = PLACE[key], sits = art('avatars-motion', key).match(/<g transform="(translate\([^"]*)"/)?.[1] ?? ''; // every guy sits a little lower in his moving avatar
  const mouth = `<g transform="translate(${SPOT.join(' ')})">${own ? part(`${key}/skin`) : `<path d="${skin(...FIT[n])}" fill="${SKIN}"/>`}<g transform="translate(0 ${own ? 0 : LIFT[n]})">${part(`${own ? `${key}/` : ''}mouth-${n}`)}</g></g>`;
  // he breathes and blinks, like the other faces
  const him = part(key).replace(/<g class="pr-mouth">\s*<\/g>/, mouth)
    .replace('<g class="pr-head">', '<g class="pr-head"><animateTransform attributeName="transform" type="translate" values="0 0;0 5;0 0" keyTimes="0;.5;1" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1" dur="3.6s" repeatCount="indefinite"/>')
    .replace(/<circle class="pr-eye" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"\/>/g, (_, cx, cy, r) => `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r}"><animate attributeName="ry" values="${r};${r};.6;${r};${r}" keyTimes="0;.62;.645;.67;1" dur="4.3s" repeatCount="indefinite"/></ellipse>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 97.89 104.56"><clipPath id="yd-c"><path d="M2.89-20H95.25V84.19c0,4.81-2.77,9.02-6.79,11.08-1.7.88-3.62,1.38-5.66,1.38H15.34c-2.04,0-3.96-.5-5.66-1.38-4.03-2.06-6.79-6.27-6.79-11.08Z"/></clipPath><g transform="${sits}"><g clip-path="url(#yd-c)"><g transform="translate(${n2(x - px * scale)} ${n2(y - py * scale)}) scale(${scale})">${him}</g></g></g></svg>`;
}
// the moustache over a frown for everybody else: color, its dots' color + size of one step + where one sits, then from the nose down: half the width of the
// opening, how far down its corners are, how far down its middle is, and whether the corners need filling in (cam's is drawn on its own and already hangs)
const TASH = {
  anthony: { w: 6, side: 8, top: 5.3 }, gangus: { color: '#52372d', dots: ['#000', 2.02, 1.98, 59.12, 55.02], w: 9.7, side: 10, top: 5.9 },
  greg: { color: '#653328', dots: ['#3b1e17', 2.15, 2.21, 54.98, 50.1], w: 10.6, side: 9.8, top: 5.2 }, scotty: { color: '#3e3e3d', dots: ['#000', 2.02, 1.96, 51.03, 48.63], w: 8.2, side: 10.3, top: 5.6 },
  chipper: { color: '#493029', dots: ['#281a16', 1.91, 1.86, 55.95, 50.36], w: 11.8, side: 9.6, top: 5.8 },
};
function tash(key, x, y) {
  const o = TASH[key]; if (!o) return '';
  const { w, side, top, color, dots } = o, at = (dx, dy) => `${n2(x + dx)},${n2(y + dy)}`, r = 3.2;
  const open = `<path d="M${at(-w, side)}C${at(-w, side - 2.6)} ${at(-w * .55, top)} ${at(0, top)}S${at(w, side - 2.6)} ${at(w, side)}L${at(w * .8, side + 1)}L${at(-w * .8, side + 1)}Z" fill="#e99c81"/>`;
  if (!color) return open;
  const fill = `d="M${at(-w - .5, side)}V${n2(y + top + r)}Q${at(-w - .5, top)} ${at(-w + r, top)}L${at(w - r, top)}Q${at(w + .5, top)} ${at(w + .5, top + r)}V${n2(y + side)}Z"`, [c, dx, dy, cx, cy] = dots;
  return `<pattern id="yd-t" patternUnits="userSpaceOnUse" x="${n2(cx - dx / 4)}" y="${n2(cy - dy / 4)}" width="${dx}" height="${dy}"><circle cx="${dx / 4}" cy="${dy / 4}" r=".32" fill="${c}"/><circle cx="${dx * .75}" cy="${dy * .75}" r=".32" fill="${c}"/></pattern><path ${fill} fill="${color}"/><path ${fill} fill="url(#yd-t)"/>${open}`;
}

const bare = (svg) => svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(/(<g id="c">\s*)<path d="[^"]*" style="fill:#c4c4c4;"\/>\s*<path d="[^"]*"\/>/, '$1');
function face(key, mood) {
  const own = MOUTH[key], happy = mood === 'smile', svg = happy ? art('avatars-won', key) ?? art('avatars-motion', key) : art('avatars-lost', key) ?? art('avatars-motion', key);
  if (!happy && PLACE[key] && part(key)) return pressFace(key, mood);
  if (!own) return svg;
  const [first, count] = own, at = svg.indexOf(`d="${(happy && WON[key]) || first}`), nose = [...svg.matchAll(NOSE)].find((m) => m[1] > 50 && m[2] > 38 && m[2] < 50);
  if (at < 0 || !nose) { console.warn(`washers: ${key}'s drawing changed, look at MOUTH in faces/yard`); return svg; }
  const from = svg.lastIndexOf('<path', at), hold = happy && !DRAWN.includes(key); let n = 0;
  const cut = svg.slice(0, from) + svg.slice(from).replace(/<path\b[^>]*\/>|<path\b[\s\S]*?<\/path>/g, (p) => (++n > count ? p : hold && !(n > 1 && LINE.test(p)) ? p.replace(/<animate\b[^>]*\/>/g, '') : ''));
  if (hold) return cut;
  // the line hangs off the nose, so it moves with his head
  const [, , down, w] = own, wide = Math.abs(parseFloat(nose[3].match(/s(-[\d.]+)/)?.[1] ?? -5.5)), x = nose[1] - wide, y = +nose[2] + down, b = BEND[mood], [l, r] = [x - w / 2, x + w / 2].map((n) => n.toFixed(2)), e = (y - b / 2).toFixed(2);
  if (!happy) { // the Press Room's own shut mouth / frown, the same distance under the nose as theirs
    const n = MOUTHS[mood], low = key === 'cam' ? 2.2 : 0;
    return cut.replace(nose[0], (m) => `${mood === 'frown' ? tash(key, x, +nose[2]) : ''}${m}<g transform="translate(${n2(x + (SPOT[0] - 249.3) * SCALE)} ${n2(+nose[2] + (SPOT[1] + LIFT[n] - 229.48) * SCALE + low)}) scale(${SCALE})">${part(`mouth-${n}`)}</g>`);
  }
  return cut.replace(nose[0], (m) => `${m}<path d="M${l},${e}Q${x.toFixed(2)},${(y + b * 1.5).toFixed(2)} ${r},${e}" style="fill:none; stroke:#000; stroke-linecap:round; stroke-width:2.1px;"/>`);
}

export const getStaticPaths = () => Object.keys(files).filter((f) => f.includes('avatars-motion')).map((f) => f.split('/').pop().replace('.svg', ''))
  .flatMap((key) => Object.keys(BEND).map((mood) => ({ params: { face: `${key}-${mood}` }, props: { key, mood } })));
export const GET = ({ props }) => new Response(bare(face(props.key, props.mood)), { headers: { 'Content-Type': 'image/svg+xml' } });
