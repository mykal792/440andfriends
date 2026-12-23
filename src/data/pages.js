// The one master list of pages. The menu panel, the shortcut pills and the
// footer all read from here, so a page's name and link only live in one place.
//
// icon  - file name in src/components/icons/
// pill  - position in the shortcut pill row (leave out to keep it menu-only)
// footer - [column, row] in the footer grid (leave out to keep it out of the footer)
// footerLabel - only if the footer should say something different
// shareName - only if the link preview picture should (scripts/share-cards.cjs)

export const PAGES = [
  // This season
  { slug: 'profiles',      name: 'Profiles',      icon: 'profiles',      pill: 1 },
  { slug: 'standings',     name: 'Standings',     icon: 'standings',     pill: 2, footer: [1, 1] },
  { slug: 'bonus',         name: 'Bonus',         icon: 'bonus',         pill: 3, footer: [2, 1] },
  { slug: 'updates',       name: 'Updates',       icon: 'updates',       pill: 4, footer: [1, 3] },
  // League games
  { slug: 'squid-game',    name: 'Squid Game',    icon: 'squid-game',    pill: 8 },
  { slug: 'dot-pot',       name: 'Dot Pot',       icon: 'dot-pot' },
  { slug: 'td-syndicate',  name: 'TD Syndicate',  icon: 'td-syndicate', shareName: 'Touchdown Syndicate' },
  { slug: 'rps',           name: 'RPS',           icon: 'rps' },
  { slug: 'draft',         name: 'The Draft',     icon: 'draft',         pill: 6, footer: [2, 3] },
  { slug: 'poker',         name: 'Card Table',    icon: 'card-table' },   // temporary tile (owner, Dec 2026)
  { slug: 'rivalry',       name: 'Rivalry',       icon: 'rivalry',       footer: [3, 1], footerLabel: 'Rivalry Week' },
  // History
  { slug: 'champions',     name: 'Champions',     icon: 'champions',     pill: 5, footer: [1, 2] },
  { slug: 'records',       name: 'Records',       icon: 'records',       pill: 7, footer: [2, 2] },
  { slug: 'trophy-room',   name: 'Trophy Room',   icon: 'trophy-room',   footer: [4, 2] },
  // The league
  { slug: 'constitution',  name: 'Constitution',  icon: 'constitution',  footer: [3, 3] },
  { slug: 'podcast',       name: 'Podcast',       icon: 'podcast',       footer: [4, 1], footerLabel: 'The Podcast' },
  { slug: 'press-room',    name: 'Press Room',    icon: 'press-room', wait: true },   // tile hidden until one is posted (Header.astro)
  { slug: 'illustrations', name: 'Illustrations', icon: 'illustrations', footer: [4, 3] },
  { slug: 'ryder-cup',     name: 'Ryder Cup',     icon: 'ryder-cup' },
];

export const PILLS = PAGES.filter((p) => p.pill).sort((a, b) => a.pill - b.pill);

export const FOOTER_COLUMNS = [1, 2, 3, 4].map((col) =>
  PAGES.filter((p) => p.footer && p.footer[0] === col).sort((a, b) => a.footer[1] - b.footer[1])
);

export const LINKS = {
  instagram: 'https://www.instagram.com/440andfriends',
  email: '440andFriends@gmail.com',
  yahooLeague: 'https://football.fantasysports.yahoo.com/f1/48648',
  yahoo: 'https://football.fantasysports.yahoo.com/',
};

// Live data published by the 440-data repo.
export const DATA_URL = 'https://mykal792.github.io/440-data/';
