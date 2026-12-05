# Handoff: 440 & Friends site work (as of Dec 5, 2026)

Paste or attach this at the start of a new conversation. Both repos' CLAUDE.md files load on
their own and hold most of the project facts. This file holds what they don't: how we work, the
owner's taste, and what's open.

## Who and where
- Owner: Schilling (GitHub `mykal792`), the league commish.
- Site: `mykal792/440andfriends` (Astro). Deploys to GitHub Pages on every push to `main`:
  https://mykal792.github.io/440andfriends/
- Data + widgets: `mykal792/440-data` (Python pulls, JSON + widget HTML in `docs/`), served at
  https://mykal792.github.io/440-data/
- Design system artifact (owner's palette and rules): https://claude.ai/artifact/Tqj5JAYXLRVeyMMQEw3TVA
  (version 15). Keep it in step with `DESIGN.md` whenever a rule changes.

## How we work
- Pushing site and data changes straight to `main` is fine. Afterwards, wait for the deploy run
  and confirm it succeeded.
- Commits go out as `git -c user.name=mykal792 -c user.email=mykal792@users.noreply.github.com commit`
  and end with the session's Co-Authored-By / Claude-Session lines.
- Before showing the owner anything, check it with screenshots: phone (iPhone 13), iPad (1032px)
  and desktop (1280px). In Playwright, route `mykal792.github.io/440-data/*` to local
  `../440-data/docs/` files, because that host is blocked from the container.
- Yahoo is reachable only from GitHub Actions (the `YAHOO_TOKEN_B64` secret). Long pulls get rate
  limited (999 errors); run them again to fill the gaps.
- nflverse release downloads work locally.
- Fix palette mistakes without asking. Keep answers short and plain. The owner reads on a phone.

## Security (always)
- The owner's email is private.
- Never ask for the database password.
- Never put the service_role key, the Resend key (Supabase Vault `resend_api_key`), the
  ODDS_API_KEY (GitHub Secrets) or a GIPHY key in chat or in a repo.
- Don't touch the Wix nameservers or the existing www CNAME.
- Leave Resend "Enable receiving" off.

## The owner's taste (beyond DESIGN.md)
- Rotundo only for titles, big numbers, years, short labels and team codes. Lists of names,
  legends and sentences use Made for Text. Names in a list are 600 weight, all caps (the
  `MadeforV` variable font).
- Pills run a little taller than you'd think. Pills in a column of numbers all share one width.
  Position pills are Rotundo text pills: QB red #ED402E, RB blue, WR green, TE orange,
  K purple #A55CEC, DST #989898.
- Never ellipsize names; let them wrap or shrink.
- Thin row rules stop short of the box edges (inset), on desktop as well as phones.
- Bento boxes: the gaps line up from row to row (one shared column grid).
- Switches and pickers slide, never jump. Example: the draft YEARS column has a sliding
  charcoal pill.
- Avatar in the drawer header: head on a solid white disc.
- Drawers close with the X, a pull-down or Escape. There is no EXIT button.

## Recently finished (all live)
- DRAFT drawer on profiles (`src/lib/draft-profile.ts`, CSS in `src/pages/profiles/[key].astro`),
  restyled to match the player profile, using `--u` artboard units.
- Best/Worst picks use the Draft Value Score (value over replacement against what that pick
  usually brings). The method is in 440-data `docs/history/DRAFT-VALUE.md` and the code in
  `draft_value.py` (settings at the top; `FLOOR=True`). Each tile caption shows the year, the
  pick and the player's NFL team code that season.
- Most Drafted Team shows the city in small caps over the nickname in Rotundo.
- Three stroke weights site-wide; close-X rule; kicker purple; DST gray.
- A multi-league platform note is in both CLAUDE.md files (the long-term goal; the 440 site
  comes first).

## Open / later
- RIVALRY and MEDALS drawers are empty ("coming soon").
- "Season Medalist" wording stays for now. It's one constant, `STAR_NAME`, if the owner
  renames it.
- Each new season: run 440-data Actions > "Pull drafts" with dry run off and **weekly** ticked;
  run it again if the log reports gaps.
- Launch-day steps are in 440andfriends CLAUDE.md > Launch day.
