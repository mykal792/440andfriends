// What a phone uses when someone adds the site to their home screen: the name under the icon, the icon,
// and "open in its own window" (Android needs this file for that; iPhones use it too).
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const icon = (size: number, purpose: string) => ({ src: `${base}/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose });

export const GET = () => new Response(JSON.stringify({
  id: `${base}/`,
  name: '440 & Friends',
  short_name: '440 & Friends',
  start_url: `${base}/`,
  scope: `${base}/`,
  display: 'standalone',
  background_color: '#ffffff',
  theme_color: '#ffffff',
  icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
}), { headers: { 'Content-Type': 'application/manifest+json' } });
