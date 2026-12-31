// /faces/yard/<key>-<smile|flat|frown>.svg: the guy by the washers box, no gray box behind him, one face per kind of toss (washers.js).
// Smile = his happy avatar (avatars-won), or the moving one for whoever has none yet. Flat + frown = his sad avatar with its own mouth
// cut out and one plain line drawn in its place, because the sad avatars aren't alike (some frown, some only go straight).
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

const bare = (svg) => svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(/(<g id="c">\s*)<path d="[^"]*" style="fill:#c4c4c4;"\/>\s*<path d="[^"]*"\/>/, '$1');
function face(key, mood) {
  const own = MOUTH[key], happy = mood === 'smile', svg = happy ? art('avatars-won', key) ?? art('avatars-motion', key) : art('avatars-lost', key) ?? art('avatars-motion', key);
  if (!own) return svg;
  const [first, count] = own, at = svg.indexOf(`d="${(happy && WON[key]) || first}`), nose = [...svg.matchAll(NOSE)].find((m) => m[1] > 50 && m[2] > 38 && m[2] < 50);
  if (at < 0 || !nose) { console.warn(`washers: ${key}'s drawing changed, look at MOUTH in faces/yard`); return svg; }
  const from = svg.lastIndexOf('<path', at), hold = happy && !DRAWN.includes(key); let n = 0;
  const cut = svg.slice(0, from) + svg.slice(from).replace(/<path\b[^>]*\/>|<path\b[\s\S]*?<\/path>/g, (p) => (++n > count ? p : hold && !(n > 1 && LINE.test(p)) ? p.replace(/<animate\b[^>]*\/>/g, '') : ''));
  if (hold) return cut;
  // the line hangs off the nose, so it moves with his head
  const [, , down, w] = own, wide = Math.abs(parseFloat(nose[3].match(/s(-[\d.]+)/)?.[1] ?? -5.5)), x = nose[1] - wide, y = +nose[2] + down, b = BEND[mood], [l, r] = [x - w / 2, x + w / 2].map((n) => n.toFixed(2)), e = (y - b / 2).toFixed(2);
  return cut.replace(nose[0], (m) => `${m}<path d="M${l},${e}Q${x.toFixed(2)},${(y + b * 1.5).toFixed(2)} ${r},${e}" style="fill:none; stroke:#000; stroke-linecap:round; stroke-width:2.1px;"/>`);
}

export const getStaticPaths = () => Object.keys(files).filter((f) => f.includes('avatars-motion')).map((f) => f.split('/').pop().replace('.svg', ''))
  .flatMap((key) => Object.keys(BEND).map((mood) => ({ params: { face: `${key}-${mood}` }, props: { key, mood } })));
export const GET = ({ props }) => new Response(bare(face(props.key, props.mood)), { headers: { 'Content-Type': 'image/svg+xml' } });
