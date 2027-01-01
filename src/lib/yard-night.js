// The washers yard after dark (owner, Jan 2027: going from the Stoop to a game should feel like you never left). Opened from the Stoop, washers has the Stoop's own sky: sundown at the
// old house, the same for everybody. Opened any other way it's day, like always. /washers/?night=1 to look.
import { below } from './card-voice.js';
export function yardDark() {
  const q = new URLSearchParams(location.search).get('night'); if (q !== null) return Math.max(0, Math.min(1, +q || 0));
  for (const w of below()) try { if (w.ydSun) return Math.max(w.ydSun(), w.ydDark || 0); } catch (e) {}
  return 0;
}
// windows with somebody home: left, top, right, bottom in washers-art/house.webp (the same ones as beer pong's LIT in pong-field.js)
const LIT = [[765, 335, 905, 432], [480, 490, 645, 576], [1012, 458, 1063, 508], [1252, 458, 1303, 508], [1380, 460, 1585, 556, 1]];
// only the lit glass, see-through everywhere else: laid over the yard once it's been turned dark
export function litWindows(house) {
  const mk = () => Object.assign(document.createElement('canvas'), { width: house.naturalWidth, height: house.naturalHeight }), o = mk().getContext('2d', { willReadFrequently: true }), q = mk(), g = q.getContext('2d'), to = (v) => Math.max(0, Math.min(1, v));
  o.drawImage(house, 0, 0);
  for (const [x, y, r, b, sheet] of LIT) {
    const w = r - x, h = b - y, im = o.getImageData(x, y, w, h), A = im.data;
    for (let i = 0; i < A.length; i += 4) {
      const [R, G, B] = [A[i], A[i + 1], A[i + 2]], v = ((i / 4 / w) | 0) / h, glass = to((B - R - 25) / 35) * (sheet ? to((G - R - 42) / 12) : B - G < 52 && G - R > 20 ? 1 : 0), bar = to((G - 130) / 60), cloth = sheet ? to((Math.min(R, G, B) - 120) / 60) * to((B - R) / 8) * 0.85 : 0;
      const c = cloth > glass ? [255, 222, 158] : [255, 178 + 34 * v + 30 * bar, 70 + 50 * v + 90 * bar]; [A[i], A[i + 1], A[i + 2], A[i + 3]] = [...c, 255 * Math.max(glass, cloth)];
    }
    g.putImageData(im, x, y);
  }
  // the porch light: the red door and its 440 keep most of their daytime color, like the Stoop's
  { const [x, y, w, h] = [1110, 440, 100, 162], im = o.getImageData(x, y, w, h), A = im.data; for (let i = 0; i < A.length; i += 4) { A[i + 3] = A[i] - A[i + 1] > 45 || Math.min(A[i], A[i + 1], A[i + 2]) > 190 ? 184 : 0; A[i + 1] *= 0.88; A[i + 2] *= 0.8; } g.putImageData(im, x, y); }
  return q;
}
