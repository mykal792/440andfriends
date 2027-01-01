// /couch/<key>.svg: the moving avatars (avatars-motion) with no gray box and no black edge, just the guy: he sits on the poker
// room's slouch couch (src/lib/slouch-couch.js). Made at build from the synced avatar library. The first two shapes of every
// drawing = the gray box, then its edge; a drawing built another way comes out unchanged.
// /couch/<key>-still.svg: the same drawing held at the start of its loop. A moving one is redrawn 60 times a second, which is what
// warms a phone up, so the Stoop shows these and lets the guys take turns moving (src/lib/take-turns.js).
const files = import.meta.glob('../../data/live/avatars-motion/*.svg', { query: '?raw', import: 'default', eager: true });

const BOX = /(<g id="c">\s*)<path d="[^"]*" style="fill:#c4c4c4;"\/>\s*<path d="[^"]*"\/>/;
const clean = (svg) => svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(BOX, '$1');
// a part that fades in and out (an open mouth) keeps the opacity its loop starts on, everything else is drawn in its starting spot already
const still = (svg) => clean(svg).replace(/<(animate|animateTransform|animateMotion)\b[^>]*?(?:\/>|>\s*<\/\1>)/g, (a) => {
  const v = /attributeName="opacity"/.test(a) && a.match(/values="([^;"]+)/); return v ? `<set attributeName="opacity" to="${v[1]}"/>` : '';
});

export const getStaticPaths = () => Object.entries(files).flatMap(([f, svg]) => { const key = f.split('/').pop().replace('.svg', ''); return [{ params: { key }, props: { svg: clean(svg) } }, { params: { key: `${key}-still` }, props: { svg: still(svg) } }]; });
export const GET = ({ props }) => new Response(props.svg, { headers: { 'Content-Type': 'image/svg+xml' } });
