// The link preview (title + picture) a page gets when its link is shared in a text. Used by Base.astro at build time.
// Pictures: public/share/, drawn by scripts/share-cards.cjs. A page or member with no picture yet shows the league's.
import fs from 'node:fs';
import path from 'node:path';
import { PAGES } from '../data/pages.js';

const has = (img) => fs.existsSync(path.resolve('public/share', img + '.png'));

// pages that aren't in the menu -> the menu page whose picture they use
const COUSINS = { blackjack: 'poker', podium: 'press-room', boxscores: 'champions', matchups: 'records', 'shelf-lab': 'trophy-room' };

// at: the address after the site's base ('/profiles/schilling/'); names: { key: 'SCHILLING' }
export function sharePreview(at, title, names = {}) {
  const [top, sub] = at.split('/').filter(Boolean);
  if (top === 'profiles' && names[sub]) {
    const n = names[sub], img = 'profiles/' + sub;
    return { title: `${n.charAt(0) + n.slice(1).toLowerCase()}'s Profile`, img: has(img) ? img : 'league' };
  }
  // the Press Room's Share button (/press-room/<key>/): his face at the podium
  if (top === 'press-room' && names[sub]) {
    const n = names[sub], img = 'press/' + sub;
    return { title: `${n.charAt(0) + n.slice(1).toLowerCase()} in the Press Room`, img: has(img) ? img : 'press-room' };
  }
  const page = PAGES.find((p) => p.slug === (COUSINS[top] ?? top));
  return { title: title || '440 & Friends Fantasy Football League', img: page && has(page.icon) ? page.icon : 'league' };
}
