// The one master list of pages. The menu panel, the shortcut pills and the
// footer all read from here, so a page's name and link only live in one place.
//
// icon  - file name in src/components/icons/
// pill  - position in the shortcut pill row (leave out to keep it menu-only)
// The footer shows Home + the pill pages, and every other page here behind its More button (FOOT, FOOT_MORE below).
//         The menu's order is LOCKED (owner, Dec 2026: it should stay familiar): a new game goes in the Games folder, any other new page
//         goes at the END. Phones show the first MENU_PAGE1 tiles on one page (4 across x 5 rows); past that a second page to swipe to.
// folder - sits inside that folder's tile in the menu (FOLDERS below) instead of having its own; the footer still has it
// only   - still being built: just these members see it, its tile, its footer link and every page under its address (Base.astro locks them). Take it out to open it
// shareName - only if the link preview picture should (scripts/share-cards.cjs)

export const PAGES = [
  // This season
  { slug: 'profiles',      name: 'Profiles',      icon: 'profiles',      pill: 1 },
  { slug: 'standings',     name: 'Standings',     icon: 'standings',     pill: 2 },
  { slug: 'bonus',         name: 'Bonus',         icon: 'bonus',         pill: 3 },
  { slug: 'updates',       name: 'Updates',       icon: 'updates',       pill: 4 },
  // League games
  { slug: 'squid-game',    name: 'Squid Game',    icon: 'squid-game',    pill: 8 },
  { slug: 'dot-pot',       name: 'Dot Pot',       icon: 'dot-pot' },
  { slug: 'td-syndicate',  name: 'TD Syndicate',  icon: 'td-syndicate', folder: 'games', shareName: 'Touchdown Syndicate' },
  { slug: 'rps',           name: 'RPS',           icon: 'rps', folder: 'games' },
  { slug: 'draft',         name: 'The Draft',     icon: 'draft',         pill: 6 },
  { slug: 'poker',         name: 'Card Table',    icon: 'card-table' },   // temporary tile (owner, Dec 2026)
  { slug: 'rpo',           name: 'RPO',           icon: 'run-or-pass', folder: 'games', shareName: 'RPO: Run or Pass?' },   // kept apart from RPS (owner, Dec 2026)
  { slug: 'alma-mater',    name: 'Alma Mater',    icon: 'alma-mater', folder: 'games' },
  { slug: 'washers',       name: 'Washers',       icon: 'washers', folder: 'games' },
  { slug: 'pong',          name: 'Beer Pong',     icon: 'pong', folder: 'games' },
  { slug: 'press-room',    name: 'Press Room',    icon: 'press-room', wait: true },   // tile hidden until one is posted (Header.astro)
  // History
  { slug: 'champions',     name: 'Champions',     icon: 'champions',     pill: 5 },
  { slug: 'records',       name: 'Records',       icon: 'records',       pill: 7 },
  { slug: 'trophy-room',   name: 'Trophy Room',   icon: 'trophy-room' },
  // The league
  { slug: 'rivalry',       name: 'Rivalry',       icon: 'rivalry' },
  { slug: 'constitution',  name: 'Constitution',  icon: 'constitution' },
  { slug: 'podcast',       name: 'Podcast',       icon: 'podcast' },
  { slug: 'illustrations', name: 'Illustrations', icon: 'illustrations' },
  { slug: 'ryder-cup',     name: 'Ryder Cup',     icon: 'ryder-cup', folder: 'games' },
  { slug: 'stoop',         name: 'The Stoop',     icon: 'stoop' },   // the hangout (owner, Dec 2026)
  { slug: 'playroom',      name: 'Playroom',      icon: 'playroom', only: ['schilling'] },   // for the kids (owner, Jan 2027); only his until it's ready
];

// Home leads the menu tiles and the footer links. It isn't in PAGES: it has no pill, and the page itself is index.astro.
export const MENU = [{ slug: '', name: 'Home', icon: 'home' }, ...PAGES];

// Folders in the menu, like an iPhone home screen: one tile (small copies of what's inside) that opens to bigger tiles, still
// in the menu. It sits where its first page would. A new game = `folder: 'games'` on its line above.
export const FOLDERS = [{ slug: 'games', name: 'Games' }];
export const MENU_PAGE1 = 20;   // tiles on a phone's first page
export const MENU_TILES = MENU.reduce((out, p) => {
  const f = p.folder && FOLDERS.find((x) => x.slug === p.folder);
  if (!f) out.push(p);
  else if (!out.some((x) => x.slug === f.slug)) out.push({ ...f, pages: MENU.filter((x) => x.folder === f.slug) });
  return out;
}, []);

export const PILLS = PAGES.filter((p) => p.pill).sort((a, b) => a.pill - b.pill);

// The footer (owner, Dec 2026: all of them at once was a scattered mess): Home + the first 7 pill pages up front, in the menu's order; the rest behind More.
const front = new Set(PILLS.slice(0, 7));
export const FOOT = MENU.filter((p) => !p.slug || front.has(p));
// Behind More, in an order that keeps the rows about the same length (the short names sit between long ones). A page not listed goes last.
const EVEN = ['td-syndicate', 'rps', 'poker', 'squid-game', 'rpo', 'trophy-room', 'dot-pot', 'alma-mater', 'washers', 'pong', 'ryder-cup', 'press-room', 'podcast', 'rivalry', 'constitution', 'illustrations', 'stoop', 'playroom'];
const spot = (p) => (EVEN.indexOf(p.slug) + 1) || 99;
export const FOOT_MORE = PAGES.filter((p) => !front.has(p)).sort((a, b) => spot(a) - spot(b));

export const LINKS = {
  instagram: 'https://www.instagram.com/440andfriends',
  email: '440andFriends@gmail.com',
  yahooLeague: 'https://football.fantasysports.yahoo.com/f1/48648',
  yahoo: 'https://football.fantasysports.yahoo.com/',
};

// Live data published by the 440-data repo.
export const DATA_URL = 'https://mykal792.github.io/440-data/';
