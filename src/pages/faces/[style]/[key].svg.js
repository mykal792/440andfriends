// /faces/<style>/<key>.svg: the moving avatars (motion, won, lost, dance = sunglasses) on the plain light gray box of the owner's championship layout
// (Dec 2026) instead of the library's darker box with a thick black edge. Made at build from the synced avatar library.
// Used by the title game on the home page (src/lib/playoffs-view.js). A drawing built another way comes out unchanged.
const files = import.meta.glob('../../../data/live/avatars-{motion,won,lost,dance}/*.svg', { query: '?raw', import: 'default', eager: true });

export const getStaticPaths = () => Object.entries(files).map(([f, svg]) => {
  const [, style, key] = f.match(/avatars-(\w+)\/([^/]+)\.svg$/);
  return { params: { style, key }, props: { svg } };
});

// the first two shapes of every drawing = the gray box, then its black edge. The box is cut to the jersey's own outline, else a
// thin gray line (where the edge was) shows under the jersey.
const BOX = /(<g id="c">\s*)(<path d="[^"]*" style="fill:)#c4c4c4(;"\/>)\s*<path d="[^"]*"\/>/;
const plain = (svg) => {
  const clip = svg.match(/clip-path:\s*url\(#([\w-]+)\)/)?.[1];
  return svg.replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(BOX, clip ? `$1<g style="clip-path:url(#${clip});">$2#e4e4e4$3</g>` : '$1$2#e4e4e4$3');
};

export const GET = ({ props }) => new Response(plain(props.svg),
  { headers: { 'Content-Type': 'image/svg+xml' } });
