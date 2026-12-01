// The avatar library: 440-data/docs/<style>/<key>.svg, synced into
// src/data/live/<style>/ before every build (see 440-data/docs/AVATARS.md).
//
//   avatarSvg('garrett', 'avatars-head')   -> inline SVG markup, or '' if missing
//   hasAvatar('cam', 'avatars-profile')    -> true / false
//
// Styles: avatars (head on gray circle), avatars-head (head only),
// avatars-profile, avatars-box, avatars-dance, avatars-motion (animated).

const files = import.meta.glob('../data/live/avatars*/*.svg', { query: '?raw', import: 'default', eager: true });

const raw = (key, style) => files[`../data/live/${style}/${String(key).toLowerCase()}.svg`] ?? '';

export const hasAvatar = (key, style = 'avatars') => raw(key, style) !== '';

// Inline-ready SVG: no XML header, ids made unique per person+style so several
// avatars can share a page, optional removal of the gray circle background.
export function avatarSvg(key, style = 'avatars', { stripCircle = false, className = '', attrs = '' } = {}) {
  let svg = raw(key, style);
  if (!svg) return '';
  const k = String(key).toLowerCase();
  svg = svg.replace(/<\?xml[^>]*\?>/g, '');
  if (stripCircle) svg = svg.replace(/<circle[^>]*#e4e4e4[^>]*\/>/i, '');
  const pfx = `av-${style}-${k}-`;
  const ids = [...new Set([...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))].sort((a, b) => b.length - a.length);
  for (const id of ids) {
    const e = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    svg = svg.replace(new RegExp(`(\\sid=")${e}(")`, 'g'), `$1${pfx}${id}$2`)
      .replace(new RegExp(`(url\\(#)${e}(\\))`, 'g'), `$1${pfx}${id}$2`)
      .replace(new RegExp(`(href="#)${e}(")`, 'g'), `$1${pfx}${id}$2`);
  }
  return svg.replace('<svg', `<svg${className ? ` class="${className}"` : ''}${attrs ? ` ${attrs}` : ''}`);
}

// Width/height of an avatar's drawing (from its viewBox), in its own units.
export function avatarSize(key, style = 'avatars') {
  const m = raw(key, style).match(/viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/);
  return m ? { w: parseFloat(m[1]), h: parseFloat(m[2]) } : null;
}
