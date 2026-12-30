// /couch/<key>.svg: the moving avatars (avatars-motion) with no gray box and no black edge, just the guy: he sits on the poker
// room's slouch couch (src/lib/slouch-couch.js). Made at build from the synced avatar library. The first two shapes of every
// drawing = the gray box, then its edge; a drawing built another way comes out unchanged.
const files = import.meta.glob('../../data/live/avatars-motion/*.svg', { query: '?raw', import: 'default', eager: true });

export const getStaticPaths = () => Object.entries(files).map(([f, svg]) => ({ params: { key: f.split('/').pop().replace('.svg', '') }, props: { svg } }));

const BOX = /(<g id="c">\s*)<path d="[^"]*" style="fill:#c4c4c4;"\/>\s*<path d="[^"]*"\/>/;
export const GET = ({ props }) => new Response(props.svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(BOX, '$1'),
  { headers: { 'Content-Type': 'image/svg+xml' } });
