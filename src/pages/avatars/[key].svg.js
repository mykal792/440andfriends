// Each member's avatar (head on gray circle) as its own static file, e.g.
// /avatars/greg.svg, for places that pick the face in the browser (the
// signed-in header, chat). Built from the synced avatar library.
const files = import.meta.glob('../../data/live/avatars/*.svg', { query: '?raw', import: 'default', eager: true });

export function getStaticPaths() {
  return Object.keys(files).map((f) => ({ params: { key: f.split('/').pop().replace('.svg', '') } }));
}

export function GET({ params }) {
  const svg = files[`../../data/live/avatars/${params.key}.svg`];
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
