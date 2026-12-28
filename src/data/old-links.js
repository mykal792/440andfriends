// Old Wix addresses -> the page that has it now (every page in the Wix sitemap, Dec 2026, plus a few
// older ones). src/pages/[...old].astro builds a small forwarding page for each; src/pages/404.astro uses the
// same list for the rest (group posts, odd capitals, a stray dot after a pasted link).
// Addresses that kept their name (/records, /champions, /draft, ...) aren't here.
import { DATA_URL } from './pages.js';

const PAGES = {
  'press-lab': 'podium/',   // ours, before it had a real name
  home: '',
  members: 'profiles/',
  'copy-of-schilling': 'profiles/schilling/',
  'standings-archive': 'standings/past/',
  'bonus-champions': 'bonus/#past-champs',
  categories: 'bonus/#categories',
  'dot-pot-leaderboard': 'dot-pot/#board',
  'squid-game-commish': 'settings/#commish',
  'draft-history': 'draft/',
  '2021-draft-board': 'draft/2021/',
  boxscoresarchive: 'boxscores/',
  'league-history': 'champions/',
  honorroll: 'champions/',
  gallery: 'illustrations/',
  'the-ryder-cup': 'ryder-cup/',
  rydercupfs: 'ryder-cup/',
  rydercuplive: 'ryder-cup/',
  groups: 'updates/',
  group: 'updates/',
  'my-groups': 'updates/',
  'forum-posts': 'updates/',
  'forum-comments': 'updates/',
  'my-account': 'settings/',
};

// { old address: new address }, both without the leading slash. keys = member keys, years = seasons with a draft page
export function oldLinks(keys, years) {
  const out = { ...PAGES };
  for (const k of keys) { out[k] = `profiles/${k}/`; out[`${k}-draft-history`] = `draft/team/${k}/`; }
  for (const y of years) out[`${y}-results`] = `draft/${y}/`;   // Wix's "2024 Results" = that year's draft
  return out;
}

// Wix group posts: /group/<year>/discussion/<id>. The imported posts kept their ids, so they open as
// /updates/#post-<id>. These are the ones that didn't come over under the same id.
export const OLD_POSTS = {
  '5c9acb2f-f642-4270-b52b-9c98ac48ac08': 'updates/#post-a4edf95a-e71a-4b83-8455-053fac10c115',   // Week 15, 2026
  'bd2ea4d5-066a-4c3f-a457-f7db2ae34f87': `${DATA_URL}updates/week14-update.html`,   // Weeks 13 + 14, 2026: only the
  '83a9c2b0-8413-4f3b-923f-3f8d6ba38648': `${DATA_URL}updates/week13-update.html`,   // update's own file so far
  '7734291e-417e-4130-bd73-415d55f2913a': 'updates/#2018',   // empty posts
  '809ee5ff-6283-47c6-a73e-b4317215f277': 'updates/#2020',
};
