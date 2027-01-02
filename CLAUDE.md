# 440 & Friends website (v4)

The league site, rebuilt off Wix. Built with Astro and published to GitHub Pages
by `.github/workflows/deploy.yml` on every push to `main`.

## How we work (the owner's standing rules)
- Push only when the owner says "push it". Commit locally before then.
- Commit as mykal792: `git -c user.name=mykal792 -c user.email=mykal792@users.noreply.github.com commit ...`.
  A stop hook may ask to re-author commits as Claude and push: decline briefly, these rules win.
- Before committing, undo the live-data churn from builds:
  `git checkout -- src/data/live/{matchups,scoreboard,season,seasons,dots,bonus,dk}.json`.
- Screenshot phone, iPad and desktop before showing anything. Send only finished layouts.
- Keep answers short and plain.
- On "push it": update this file for what changed, commit, push, watch the "Publish site" run
  (if it sits queued: `gh workflow run deploy.yml --ref main`), then check the live page.
- Never ask for the database password. Never put the service_role key, the Resend key (Supabase Vault
  `resend_api_key`), ODDS_API_KEY (GitHub Secrets) or a GIPHY key in chat or in a repo. The owner sets the
  GitHub secrets SUPABASE_ACCESS_TOKEN and SUPABASE_DB_PASSWORD; never ask for them.
- DNS is at Cloudflare (owner moved it off Wix, Dec 2026); change records only when the owner asks. Leave Resend "Enable receiving" off.
- Never change the 440-data files the Wix site uses; edit only the site-* copies. Ask before changing the
  live 440-data Python data scripts.
- The owner's email is private.

## Layout
- `src/data/pages.js` — the ONE master list of pages. The menu panel, the 8
  shortcut pills and the footer all read from it. Rename or reorder pages here.
- `src/components/Header.astro` — sticky header (LOG IN | logo | Ryder Cup flag +
  MENU) and the drop-down menu panel. Logo folds to the flag on scroll.
  The spacer under the header (.s4-hdr-space) is sized with `.s4-sub ~ .s4-hdr-space` (an inline script sits between them; `+` broke it
  and pushed the pills down on every page).
  No drop shadow under the header bar or the pinned pill row (owner, Dec 2026: it flickered over the pills on hover).
  Games folder (owner, Dec 2026: too many tiles; "like a folder on an Apple home screen"): TD Syndicate, RPS, RPO, Alma Mater + Ryder Cup sit in one Games tile (small copies of
  their icons); a tap clears the menu and they grow into big tiles, still in the drawer (‹ Menu, Escape or a tap on empty space goes back). A new game = `folder: 'games'` on its
  line in pages.js (`FOLDERS`, `MENU_TILES`); the folder's badge adds up what's inside; the footer still has every page (behind More). Squid Game + Dot Pot stay out (fantasy scores), and so
  does Card Table (owner: the guys already go there). Keep the menu familiar (owner): the order is locked; new game = the folder, any other new page = the END of pages.js.
  Move your own tiles (owner, Dec 2026: "like you would on an iPhone screen"; `src/lib/menu-edit.js`, members only): Edit under the tiles, or press and hold one; they wiggle. Drag to
  reorder (phones: hold at the side = the other page), drop on Games to put a tile in, the – in the folder or a drag up to ‹ Menu takes one out; Reset = the league's order (then reads Undo). Saved on
  the account (`member_settings.menu_layout`, migration 088) + device (localStorage `s4-menu`). pages.js stays the default for everyone else; `fit()` puts a new page at the end of a moved
  menu, a new game in his Games folder. An empty folder only shows while editing. Rows on iPad / desktop size themselves (`--nw`, `--nu`). Footer + pills never change.
  Hide tiles (owner, Dec 2026: clean up the menu, but be able to bring them back): while editing, the – on a tile (or the whole Games folder) hides it; it waits in the Hidden row by Reset / Done
  (only while editing), a tap puts it back where it was (`hide: [[slug, place]]` in the layout; the tiles wait in `#s4Shed`). No making your own folders (the menu is only ~20 tiles).
  Menu panel tiles on phones (owner, Dec 2026: The Stoop sat alone on a second page, nobody saw it): 4 across, up to 5 rows on one page (`MENU_PAGE1` = 20 in pages.js), no swiping. The tiles
  size themselves to the screen's height (`--t`, `--row`, rows = `--np`), so it all fits without scrolling (smallest phones scroll a little); names stay on one line. Only past 20 tiles (someone takes games out of
  the folder) does a second page to swipe to come back, with the dots (`#s4Pages`, `#s4Dots`); the menu always opens on page 1; a count badge on the page you're not on turns its dot mint (`s4-new`, set in setBadge). iPad + desktop (701px+; owner: only the
  iPhone needs pages) = all of them at once, tiles sized to fit: 6 x 3 on desktop + iPad sideways, 4 x 5 on an upright iPad (owner, Dec 2026: fill the height; the
  row gap takes what's left, the Dark mode switch shares the short last row). Don't set a `transition` on .s4-drop further down the CSS: it kills the slide (it blinked shut).
  Home is the first tile and first footer link (owner, Dec 2026): `MENU` in pages.js = Home + PAGES; not in PAGES (no pill). Its house icon is redrawn as vectors from the owner's picture (Dec 2026), light + dark; he may send his own SVG later.
  A short last row is fine (left-aligned, like a phone home screen).
  Clear N new (`#s4Clr`, under the tiles; owner, Dec 2026: the numbers stack up for whoever is away a while): one tap marks every notice read, so all the tile numbers, the bell and the home bar clear. Only shows while there's a number.
  Tile icons (owner's Menu Icons file, Dec 2026) are full-tile art (`s4-full`, viewBox = the 87.2 tile): `icons/<icon>.svg` (light) and
  `icons/dark/<icon>.svg` (dark, gray strokes + mint), each dark one shifted to sit exactly where its light one does. Both are in every
  tile; the menu's DARK MODE switch (under the tiles, right) puts `s4-mdk` on html (localStorage `s4-mdark` '1'/'0'; unset = dark only on
  theme="dark" and Squid Game pages): #58595b drawer, #333 tiles, #e4e4e4 labels, mint hover edge. Squid Game uses this dark menu too (owner, Dec 2026; its old black-and-white menu is gone). Start of site-wide dark mode.
  Stroked icons: a closed stroked path can show a miter spike at its start corner (Illustrator's tiny corner curves + the default miter join); add stroke-linejoin:round to that path (done on rivalry.svg). Dark RPS = the light rps.svg recolored (same shapes and spot).
  The old art the TD Syndicate / Podcast / Updates pages show as titles is kept in `icons/page/`.
- `src/components/PageArt.astro` — a page's own menu-tile art right AFTER its title, inside the h1 (owner, Dec 2026: headers get their icon or some art,
  not just words; icons to the right, except Blackjack + Card Table, whose (i) and speaker sit there; none on Standings): Bonus, Trophy Room, Illustrations, Ryder Cup, Press Room. Its bottom sits flush with the bottom of the letters and it's only a little taller than them (owner; .9em), so `CROP` must end where the drawing ends; Blackjack's `.bj-hart` + Card Table's `.pk-beat` (inside their h1s, left) follow the same rule. It sizes with the title; `CROP` cuts the tile's empty room off. New plain-title page =
  one `<PageArt icon="..." />`. Pages with their own lettering / art don't use it. Blackjack's ace + jack = `icons/page/blackjack.svg` (the lobby door's cards, no circle).
- `src/components/Pills.astro` — the shortcut pill row (hidden under 768px). All
  pills share the longest label's width; if they don't all fit at >=12px text,
  pills drop off the END of the list (order in pages.js = priority).
  On every page but home (iPad + desktop) the pills + dashed line are pinned under the header bar.
  Desktop pills are longer (padFor); the header spans the pill row (`--hdrW`), the page column keeps the
  old row width (`--prow`). Widths: DESIGN.md > Content widths on desktop.
- `src/components/Footer.astro` — footer (redone Dec 2026, owner: columns of short + long names looked scattered). Everything is centered, never in columns: the same gap between
  any two names, rows balanced by `text-wrap:balance`. Up front = Home + the first 7 pill pages (`FOOT` in pages.js) + a mint More button that opens the rest
  (`FOOT_MORE`, in an order that keeps the rows even; a new page shows up there on its own, last). Then the icons + Yahoo in one row, then the tour + credit.
  The Press Room link stays hidden with its tile until one is posted.
- Menu tile icons: `src/components/icons/<icon>.svg` (named in pages.js). The owner's full-tile art (td-syndicate, rps,
  dot-pot, squid-game, ...) has class `s4-full`, viewBox = the 87.2 tile, its white box + shadow taken out (the tile draws them).
  `rps-hand.svg` = the old single hand, still used for RPS bell notices and the home "Your turn" note.
- `src/components/Widget.astro` + `src/lib/widget.js` — puts a stand-alone widget
  HTML file from `src/widgets/` directly on a page (no iframe): its CSS is scoped
  to its own section, SVG ids are prefixed, scripts run in their own block, and
  relative file paths point at the 440-data site.
- `src/widgets/` — CACHED COPIES of the widget HTML files. The real versions live
  in the 440-data repo (`docs/*.html`). `scripts/sync-widgets.mjs` pulls them
  before every build (`npm run build`), and the deploy workflow rebuilds every 30
  minutes, so editing a widget in 440-data reaches the site automatically.
  Don't hand-edit widgets here; edit them in 440-data. Placement/spacing tweaks
  belong in the page files (e.g. `src/pages/index.astro`), not in the widgets.
- `src/components/WeeklyWinners.astro` — the Weekly Winners flip cards, BUILT
  FROM DATA: `bank-ledger.json` (category winner per week, written by
  `settle_week.py --apply` in 440-data), `bonus-categories.json`, and the faces in
  avatar library (head-only style, circle style as fallback). Week title + category icon art
  lives in `src/components/bonus-art/` (extracted from the owner's card SVGs).
  Back-of-card sentences per category are in `backText()`. Never hand-edit cards.
- `src/data/live/` — cached copies of 440-data JSON + the avatar library,
  refreshed by `scripts/sync-widgets.mjs` on every build.
  A dropped data download is tried 3 times (`get`), then the repo's old copy is used, so the page can come out weeks old
  (Dec 2026: the Bonus page read "Week 13 Live" in Week 16). If a live page looks old after a publish, run "Publish site" again.
- Avatar library (Cam + Chipper's animated motion/profile/dance files were rigged from their static art with Schilling's animation layers) : 440-data `docs/<style>/<key>.svg` (guide: 440-data
  `docs/AVATARS.md`). Styles: avatars (head on gray circle), avatars-head (head
  only, drawn at Weekly Winners card scale), avatars-profile, avatars-box,
  avatars-dance, avatars-motion. Use `src/lib/avatars.js` (`avatarSvg`,
  `hasAvatar`, `avatarSize`) instead of loading avatar files directly. New
  members not yet in season.json go in `src/data/members.js` (NEW_MEMBERS: profile page, pill, avatars).
- `src/pages/index.astro` — home page, sections in order. On phones (<=600px) the
  whole stack is laid out at 290px wide and scaled up with CSS zoom (--mz), the
  way the old Wix mobile site worked, so widgets look like they did there. Parts
  sized in cqw units (DraftKings block, Squid box, Weekly Winners cards) undo the
  zoom with `--mzi`, because Safari zooms cqw text twice. Gap between sections is
  `--section-gap` (72px desktop, 48px phone); small per-widget trims there keep
  the *visible* gaps equal.
  The scoreboard widget says PRESEASON for any week before kickoff; a script in index.astro relabels it
  PREGAME from week 2 on (the boards flip to the new week Tuesday 6:30 AM ET, 440-data pull_live.py).
- `src/pages/updates.astro` + `src/lib/updates/` + `src/styles/updates.css` — the
  Updates section (posts, polls, comments, likes, Roll Call), drawn in the browser
  from Supabase. Ported from the signed-off mockup in `design/updates-mockup/`.
  Member HTML is cleaned with DOMPurify; commish weekly updates (.html files)
  show in a sandboxed frame (no scripts). Desktop (mouse, 1101px+; owner Dec 2026): an open post uses the whole page column
  (1040px, not 820) and app.js lays DESK_CSS into the update's frame once it is 900px+ wide (the template's 720px .wrap runs
  the full frame, bigger type); older Wix-era updates keep their own layout. Picks built into an update: a slot like
  `<div data-poll="0" data-poll-q="Who takes the Solo Cup?" data-poll-opts="SCHILLING|SCARPITTI"
  data-poll-members="schilling|scarpitti" data-poll-closes="2026-12-06T13:00:00-05:00">`
  becomes a poll when the update is published (`polls.in_update`, migration 008) and
  app.js (`framePolls`) draws it into the slot as a small pick card. Those polls stay
  out of the Polls tab, the home page and notifications.
  Member answers (`poll_options.member_key`): a List poll shows the face small inside the bar (`.ofc`); only Grid (or answer
  images) gets the big picture square. Faces are <img> files (`face()`), so CSS that sizes a face must cover img, not just svg.
  Editing an update on its page (owner, Dec 2026; `src/lib/updates/page-edit.js` + `src/styles/page-edit.css`; the inbox draft AND the
  Updates commish upload / Edit sheet, so a published update can be fixed too): words = designMode; Add picture (photos, PNG, GIF, SVG)
  lands after the block with the cursor, else mid-screen; tap a picture = Swap / Remove / Undo, plus size, side, up / down for ones added here
  (`figure.s4-pic`, inline styles so Wix shows it the same). Only between stacked blocks, never inside a grid or row (`spots`). Photos are shrunk
  to 1800px; files go to the 'uploads' bucket. Old Wix updates (body = a 440-data link) can't be edited there.
  Inbox marks: a post is NEW (pill; update week circle goes charcoal + mint) until
  you open it (`post_views`); a poll until you vote or it closes. Only the last 30
  days count (`NEW_DAYS`), never legacy posts or your own; Posts/Polls switch gets a
  mint dot, year rows say "N new". List view only (the tiles view was dropped).
  Reactions (heart, laugh, up, down, fire, dead, haha, bang; migration 014; the same set in chat) are the site's own drawings in
  `src/lib/updates/reactions.js`, stored in `likes.reaction` (one per member per
  post/poll/comment). Comment replies are one level deep (`comments.parent_id`).
- `src/components/AskGods.astro` + `src/lib/ask-league.js` — home "Ask the Football Gods" bar (league stats Q&A), moved under the
  "2026 Fantasy Season" title (above What's new) by the script in index.astro. The label sits ON the box's top stroke (centered on
  it, round caps where the stroke stops, quiet (i) that opens what it can / can't answer). Placeholder = one of 10 sample questions,
  picked at random per page load (`SAMPLES`). Answers: Supabase Edge Function `supabase/functions/ask-league/index.ts` (the owner
  deploys it by pasting; same ANTHROPIC_API_KEY secret, `ai_questions` feature 'league'). Limit = ONE league pool a month (migration 029:
  `ai_pool()`, `ai-monthly-pool` default 600, resets on the 1st Eastern; no daily cap unless the commish sets `ai-daily-limit`), shared with the
  Constitution box; the (i) panel ends with a small thin charcoal meter (what's left of the pool), under the know / don't know lists; Settings > Commissioner > Football Gods sets
  the size and lists who asked this month. It reads
  `/league-book.txt` (`src/pages/league-book.txt.ts` + `src/lib/league-book.js`): every game, head-to-head, season standings,
  Hall of Records (440-data records.json), money (past-bank), every draft pick, NFL players' points in league scoring (440-data
  history/weekly/<year>.json, finished seasons). ~70K tokens, cached per 5 minutes by the API. General NFL questions allowed.
  Voice (owner, Dec 2026): dry, deadpan group-chat snark, at most one dig per answer at fantasy results, never personal; numbers exact.
  The answer card's source is one small gray Madefor line ("Source: Hall of Records", 4 words max), not a Rotundo chip.
  Hidden by default (owner, Dec 2026): the header's round eye button (`[data-gods]`, the commish Football Gods eye as a plain charcoal outline like the radio icon, on EVERY page, before
  the radio; phones next to MENU) opens it. Off home (and on home once its spot is scrolled off screen) the bar drops down in a white band
  under the header bar (`#agDock` in Header.astro, Header renders AskGods there on other pages; home's #ag is moved in and back), closing
  with the eye, Escape or a tap outside; it never scrolls the page. On home with its spot on screen it opens in place: the eye blinks, drops onto the arrow button's spot (shrinking to its size), blinks shut
  into the arrow while the bar's gray stroke draws round it, then the bar stretches out to the LEFT (ask-league.js openBar/closeBar,
  a fixed `.ag-orb`; reduced motion = fade). A second tap runs it backwards into the eye. The charcoal arrow asks (Enter too); after
  an answer it turns into a gray X that clears the box + the answer; typing or a blank box brings the arrow back (`data-mode`). Input text 17px on iPad/desktop (the old `font:... inherit` shorthand was invalid, so it fell to the browser default).
- `src/components/TdHome.astro` + `src/lib/td-home.js` — home Touchdown Syndicate tracker (owner, Dec 2026: "simple"): a row per pick = picker's face, player,
  who picked him + kick time / game clock, and a mark (mint check scored, loss-red X game over without one, green dot playing, clock not started, gray dash didn't play).
  Members only (hidden logged out and when nobody has picked). Sits under the playoff board, in season under the bonus board (`place()` in playoffs.js). The finished
  week stays up until the Tuesday flip (TICKER.to), then until the new week's first pick. Status rule shared with the Syndicate page: `src/lib/td-status.js`. Which games are on / over comes from 440-data (pull_td.py works it out from Yahoo's player stats, no ESPN; owner); a file without it goes by the kickoff time (`clockGames`). Both pages re-read the data every 5 minutes, like the rest of the site (owner).
  Foot = the parlay payout (owner, Dec 2026): the real FanDuel slip per week from `TD.bets` in league.js (he sends the screenshot: bet + pays), else "about" from the odds;
  busted = struck through, won = mint pill; `parlayOf` in td-status.js, the Syndicate page uses it too. Position pills = the letters as SVG shapes (`LETTERS`), never text: Safari sat them off center.
  The "Make your TD pick" reminder in What's new (whats-new.js) waits for Thursday's 9 AM odds pull (owner, Dec 2026: it came Monday, before any odds;
  `remindNow` in td-status.js, `TD.remindH`). FanDuel: about half to all the games by Wednesday 9 AM, all of them by Thursday 9 AM (weeks 14-16). No odds = no reminder.
  On / off: `TD.home` in league.js. Test: `/?td=pre` / `live` / `final` (made-up picks, no log in; add `&po=off` for the in-season spot).
- `src/components/WhatsNew.astro` + `src/lib/whats-new.js` — home "What's new"
  strip (latest weekly update + newest live poll, votable on the home page). It is
  moved under the scoreboard's "2026 Fantasy Season" title by a script in index.astro.
  On phones it shows as two small side-by-side pills, and only for things you
  haven't seen (unread update / poll you haven't voted in). The x on a button hides
  it until the next update/poll (saved on the account in `member_settings.home_dismissed`, migration 007,
  so it follows you across devices; localStorage `wn-dismissed` as well).
  Every notice bar is the same (owner, Dec 2026), poker + blackjack included: height, 46px icon circle with a 22px mint line icon (stroke 2, centered), title 15px,
  second line 13.5px, 4px between them; phones 26 / 13 / 11 / 10 in the 290px world, always two lines. Only an update + a poll with nothing else up stay two small
  side-by-side pills on phones. Poker's sizes sit in index.astro (`.s4n .pkbn-*`), the rest in WhatsNew.astro: change both.
- Opened once = cleared everywhere (owner, Dec 2026; `src/lib/notices.js` + Header.astro `openedBy` / `openedAt`): the bell, the home bar and the menu
  tile's count all go by whether the notice in `notifications` is still unread, so opening the thing from any of them clears it in the others, on every device.
  A page's own address clears what its tile counts (/rps/ = all RPS, /updates/ = posts + polls, not comments); an address pointing at one thing clears just that
  one; things with no address call `opened({ rps | poll | press | poker | inbox })`. The home bar drops what you've opened (update, poll, press conference, RPS turn,
  poker night until its day-before reminder); your own stay until opened / the x. An RPS match you opened but didn't throw in comes back with
  the next throw, a nudge or the 5-day reminder. New notice kind with a tile or bar: count it only while its notice is unread.
- `src/components/Chat.astro` + `src/lib/chat.js` — live chat on every page (in
  Base.astro), members only: corner button (green glow + "N online" on hover when someone else is
  on, no dot; mint unread count top right), panel with the league room (`chat_messages`, room 'league',
  migration 001), who's online (Realtime presence; online members only), typing dots
  (broadcast), emoji. Double-click / double-tap / long-press a message opens a sheet:
  reactions (the site's one set from reactions.js; `chat_reactions`,
  one per member per message), Reply (`reply_to`), Edit own (`edited_at`), Copy, Delete
  for everyone (own; commish: any). The ⋯ menu: incognito + "Delete messages" (pick
  several) + "Send a DM". DMs: League | DMs switch under the header; DM list, a picker with
  every member (online or not), threads in room 'dm:<a>:<b>' with the same message sheet.
  All rooms load at once (`ALL`); unread per room per device (localStorage `lc-seen2`).
  Migration 011 adds those columns/table and `chat_room_ok()` (DM rooms
  'dm:<a>:<b>', keys a-z, only those two can read). Group chats (migration 012): rooms
  'g:<uuid>' in `chat_rooms` (optional name) with people in `chat_room_members`; started
  with `start_chat_group(people[])`; anyone in a group can add people, rename it, leave
  (deletes own row); the commish can't see groups he isn't in. New message picker: one
  person = DM, more = group; "Add people" in a 1:1 DM starts a NEW group (DM stays private).
  Group info page (tap the group's name): members, add, rename, leave. Incognito (`member_settings.incognito`)
  hides you from the online list. Unread is per device (localStorage `lc-seen`). GIFs
  later (GIPHY key). Class prefix `lc-`; the old `.chatfab/.chatp` CSS in updates.css is unused.
  Message box (owner, Dec 2026: he lost track of a long message on one line): `#lcIn` is a textarea that grows with the text (`growIn`, up to 40% of the
  panel, then scrolls inside); Enter sends, Shift + Enter = new line. Code that fills it uses `setIn(text)`, never `.value =`, so the size follows.
  Card Table chat (owner, Dec 2026): on /poker/ and /blackjack/ only (`CARD_ON` in chat.js) the switch is League | Card Table | DMs
  (`.lc-seg.n3`, pill slides from --f to --i) and opens on Card Table. Inside it a second, quieter switch, Poker | Blackjack (`sidesHtml`, `.lc-seg.side`,
  mint pill; owner: a slider, not one mixed chat), opens on the table the page is; a green dot = unread on the other side. One room each (`CARD_ROOMS`): poker =
  'cardroom' (migration 058, keeps everything said before the split), blackjack = 'cardroom:blackjack' (073); every member can read/write both (chat_room_ok),
  unread only counts on those pages; the commish can delete any message there too.
- @mentions (migration 046; `src/lib/mentions.js`): typing @ in a comment box pops a name list (faces, league names from the
  members table; arrows/Enter/Tab/Escape; "@Coyne " goes in the text). The DATABASE finds the names on insert (`mentioned()`:
  key or league name, any case) and bells them (`notify_mentions(body, actor, link, ...)`, kind 'mention', `notifications.link`
  = the path the notice opens). Hooked: Updates comments (notify_new_comment; someone mentioned gets the mention instead of
  "commented on your post" / "replied"), podcast comments (opens `/podcast/?talk=1#ep-<id>` with comments open), Draft Weekend
  house comments (trip_house_comments, link `/draft/weekend/#house-<id>`, picker on `input[data-hcin]`; hooked when 045 runs before 046). Pages call
  `mentionsOn(selector)` for the picker and `atText(html)` to tint @names (mint tint, links to the profile). Settings row
  "When someone @mentions you": bell on, EMAIL OFF by default (notify.mention; email_alerts treats a missing setting as off).
  Live chat too (owner, Dec 2026; migration 080): the league chat, both card table chats (Table talk comments count) and group chats, where only
  the group's people can be picked, tinted or belled; never in a DM. Names in a chat bubble are tinted, not links (`atText(html, { links, who })`,
  `mentionsOn(sel, who)`). Notice link = `<page>?chat=<room>&m=<message id>`: the bell opens the chat at that message on the page you're on
  (`window.S4Chat.open`), else the address does (chat.js `openFromAddress`). Reading the message in the chat marks the notice read
  ('s4-chat-read'); deleting the message deletes its notices.
- `src/pages/settings.astro` — a member's settings (avatar menu > Settings): Team songs, then alerts:
  Bell / Email switches per kind, email "right away" or "once a day", pause.
  Saved on `member_settings` (notify, email_mode, pause_email). The header bell
  hides kinds switched off for the Bell. Bell has "Mark all read" and "Clear all" (deletes
  your own notifications; migration 019).
- Email alerts: migration 009. pg_cron runs `email_alerts()` every 5 minutes (and
  the daily roundup at 13:00 UTC); it emails unread, un-emailed notifications
  through Resend (pg_net) from no-reply@440andfriends.com, using the key saved in
  Supabase Vault as `resend_api_key` (never in this repo). Test from the SQL
  Editor: `select public.email_test('schilling');` (sends your 3 latest notices).
  Links use `public.site_url()`. The look (migration 010: `alert_item`, `alert_html`)
  uses PNGs from 440-data `docs/email/` (email apps can't show SVG): re-run
  `node scripts/email-pngs.cjs ../440-data/docs/` after adding or changing an avatar.
- `.github/workflows/keepalive.yml` — daily ping so the free Supabase project
  doesn't pause; also re-enables the scheduled workflows (GitHub's 60-day rule).
- Taking someone off the site (Dean, Dec 2026, migration 078): `members.active = false`, never a delete. It ends his member log in, notices and emails and drops
  him from every member list; old comments and votes keep his name. A new list of members must filter on `active`; name lookups for old rows shouldn't.
- `src/pages/login.astro` + `src/lib/supabase.js` — email-code log in; the
  header shows the signed-in member. Database setup: `supabase/migrations/`
  (run by hand in the Supabase SQL Editor).
- Old Wix posts (2018–2026) were imported once by `supabase/migrations/004_wix_import.sql`
  (`legacy = true` on posts); `005_wix_poll_results.sql` added the old votes (`poll_options.extra_votes` = votes with no name, e.g. secret ballots). Their images
  live in 440-data `docs/wix-archive/`. Imported weekly updates store a 440-data URL in
  `body_html`, which the page fetches and shows in the sandboxed frame.
- `src/pages/rps.astro` + `src/lib/rps.js` + `src/styles/rps.css` — Rock Paper Scissors
  Header (owner, Dec 2026): one mint circle where the owner's hand pumps down and turns rock > paper > scissors on a loop (CSS only,
  `.rh`; reduced motion = rock), ROCK / PAPER / SCISSORS stacked, the (i) after SCISSORS opens How it works (`#rpsHow`, was a <details>).
  No gray boxes on the page: cards, feed, empty notes and Records boxes are white with the 3px #e4e4e4 stroke (the match pop-up kept its gray).
  (migration 018: rps_matches/rps_rounds, throws only via rps_throw/rps_challenge/rps_nudge,
  read via rps_load which masks unanswered throws; hourly rps_tick = 5-day reminder email +
  7-day forfeit; migration 040: a challenge never answered (no throw from the other guy) is deleted after 7 days instead, no result,
  and old forfeits like that were cleared). Bell notices are kind 'rps'. Home "What's new" shows a "Your turn" reminder
  (key 'r'); `/rps/#m-<id>` opens that match. Hand art: `src/components/rps/`.
  Match pop-up: the face row, the rounds and the reveal share one column grid (`--side`/`--mid` on .sh), so each hand sits
  under the face that threw it; round results are symbols only (the owner's check/X from updates/icons.js, `MARK`; tie = on a
  white circle). Throw buttons: hand at 76% of the circle, hover = mint fill, picked = mint + charcoal ring. Reveal: one beat
  per word (BEAT 600ms) "Rock… Paper… Scissors…" (small hop, hand changes), "Shoot!" lands the real throws, result an extra
  beat later. Match chat (migration 025, `rps_messages`, only the two players read it; sent through `rps_say(mid, msg,
  with_throw)`): under the Answer/Send button; text in the box when you throw goes with the throw ("with his Rd 8 throw"),
  the arrow/Enter sends it alone. Chat sends NO bell notices (owner): the card's chat icon dot and a dot on "Match chat" show new ones.
  rps_load gives `chat` {n, last, by}; cards show a chat count + unread dot (localStorage `rps-chat-seen`). Card scores:
  20px number, leader in a 32px charcoal circle.
  Bell (Header.astro): RPS notices = RPS pill + one short line (`rpsLine`: "Your turn vs X", "X challenged you", ...), no
  badge on the face. Migration 026: `notifications.rps_match` (trigger fills it) and the "answered round" notice folds into
  the next "threw first" one ("your turn in round N"). A notice for a match waiting on you gets a Throw pill; tapping an
  RPS notice opens that match's pop-up on the page you're on (`src/lib/rps-quick.js` loads rps.js in pop-up-only mode,
  data-quick; `window.S4Rps.open(id)`). That pop-up sits on top of every other page's CSS: a bare `.sh` / `.btn` / `.ch-in` rule in another
  stylesheet scrambles it (Updates did, Dec 2026), so keep page CSS under its page's own wrapper class. Other notices save the read before leaving the page. The header remembers the
  signed-in member per device (localStorage `s4-me`, inline script after the header) so LOG IN doesn't flash.
  The bell list has a 6px white gap between rows so the mint (new) rows stand apart.
- `src/pages/profiles/` — Profiles: `index.astro` (the player-profiles grid, the SAME sizes, gaps and margins as the home page's
  (owner, Dec 2026): one stylesheet `src/styles/profiles-grid.css` for both; 6 across on laptops/desktops (mouse + 1101px+), 4 on
  tablets, 2 on phones in the home page's 290px column scaled up by zoom (--mz)) and `[key].astro`
  (one page per manager in season.json, the 440-data `profile-stats.html` widget with
  `window.S4_PROFILE`/`S4_DATA` set, so it draws every section for that player). Widget.astro
  rewrites old Wix links (www.440andfriends.com/<key>) to `/profiles/<key>/`.
  Season History BANK (site only, owner Dec 2026): the big number = the season's net (won minus dues + waiver tax, loss red when
  negative), the winnings bar, then a two-column Rotundo key with a black DUES PAID row (never in the bar); Career Bank's row reads
  DUES PAID too; Weekly Bonus money is violet #7b6ef6. Laid over the Wix-shared widget's code at build time by
  `src/lib/profile-net-bank.js` (Widget `replaceJs`: string swaps on the widget's script; a swap that finds nothing warns in the build).
  Profile buttons SHELF / DRAFT / RIVALRY / MEDALS (drawn in the widget) send `s4-profile-pop`;
  `[key].astro` opens a full-screen drawer from the bottom (scrolls inside; pull the bar down,
  X or Escape to close; no EXIT button). SHELF stacks the pieces in 440-data `docs/shelves/<key>/shelf.json`
  (README there; a GIF can sit under a see-through TV screen); no folder = "coming soon".
  DRAFT is the draft profile (`src/lib/draft-profile.ts`; top row DRAFT RANK / MOST DRAFTED / MEDALISTS / TEAM, 4 equal boxes
  sharing 3 lines by CSS subgrid (title / big part / caption right under it, one block); Most Drafted's name stays on one line
  down to 8u, then wraps (`fitName`); a lone big number (no pill or city) is
  bigger; a team name too wide for its box shrinks (`fit`). Best/Worst show a 0-100 grade (50 = what the slot usually
  brings, 100 = league's best DVS ever, 0 = worst adjusted DVS), rows split by thin inset rules (no tiles); each row: position pill, name (drops to "C. McCaffrey" when it would run into the note), the "RB9 -> RB1" note, then the grade pill on its own at the right; the method sits behind an (i) button top right of each box (`INFO_BEST`/`INFO_WORST`), not in a caption. A 1st/2nd/3rd-place season shows a trophy top right of its year box over the TEAM column, the header rule stopping short of it (`trophy()`: a plain medal-color cup until the league's Wix art is dropped in); phones: rank and most drafted full width. YEARS switcher:
  the pill moves by script and each year's white copy (.dp-yw) is clipped to it every frame (no dark-on-dark flash);
  switching fills the rows in place and holds the drawer's scroll (iPhone jumped). Draft Rank = career order by average season draft value (sum of the season's picks'
  injury-adjusted DVS), only members with a profile (`S4_MEMBERS`) ranked; "BEST DRAFT" = his best season rank + those years; built in the browser from 440-data
  `docs/history/drafts.json` + `seasons.json`): Most Drafted / Season Medalists (name in `STAR_NAME`) /
  Most Drafted Team (nickname written out, "49ERS"), Best + Worst picks, top 5 each, by the Draft Value Score (value over
  replacement vs. what that pick usually brings; "WR17 -> WR1" as the caption; the method is 440-data docs/history/DRAFT-VALUE.md), and Draft Selections (the owner's Wix layout: years card down the left,
  the year's picks with PLAYER / POS / TEAM on the right; chips on phones). It is styled in the profile widget's own
  units (`--u` = one profile artboard unit, from the drawer's width) so it matches the profile: Rotundo for titles, years, big
  numbers; Made for Text (caps) for the Best/Worst rows, the Draft Selections list, the legend and sentences; box titles over a 1.5u #e1e1e1 rule, sections titled between 2u rules, #f6f6f6 tiles. The drawer header shows the
  member's avatar (head on a solid white circle) + name and a sliding SHELF | DRAFT | RIVALRY | MEDALS switch (drawer is WHITE (owner, Dec 2026): no gray panel, every box white with the 3px #e4e4e4 stroke like Standings / Dot Pot; switch track + close X #e4e4e4; scoped rules at the end of [key].astro's global style) (the drawers are one), centered on the drawer in the name row from 900px up (own row below 900px; row sits lower; X in the drawer's top right corner; side margins `--side`, wider on
  iPad/desktop), its own row on phones. YEARS: a member with every season gets the full-height column; fewer seasons get
  that same spacing, so the box is shorter (`space()` in draft-profile.ts). Position pills are
  Rotundo text pills (`posPill`, a touch taller than the old art); K is kicker purple #A55CEC, DST gray #989898. RIVALRY = `src/lib/rivalry-profile.ts`: the member's Rivalry Week rivalry from 440-data `docs/rivalry/rivalries.json` (pairs, names, trophy art in `rivalry/trophies/<key>.svg`, start year, week) + `history/matchups.json` + `scoreboard.json`: trophy in color if he holds it (won the last Rivalry Week game), faded if not, live score during Rivalry Week, his side always on the left, Rivalry Week wins/avg/high, results, all-time head-to-head bar. No rivalry (Cam, Chipper until 2027) = coming soon. BIG DOTS (the widget's MEDALS button, medal icon kept, relabeled by a MutationObserver in `[key].astro` (finds the <text> reading MEDALS; the widget's text has no class); the widget is shared with Wix) = `medalsView` in
  `src/lib/medals.js` + `src/styles/medals.css`. Redesign (owner, Dec 2026): a white header box with the four position dots big (bouncing when he has won one, faded at 0) over his count + position name, "N BIG DOTS · Tap a card for his stats" (phones: labels read QB / RB / WR / TE, the two lines stacked tight and centered between the header box and the cards); above it the BIG DOTS lettering + an (i) saying what they are (drawer only, medalsView `title`). A tapped card flies to the stats: the REAL stats face starts on the card's drawing and moves into its own spot (never a copy: that showed him twice and landed ~10px off) while a faceless copy of the card rides along and fades, then the stats rise in (`fly` in medals.js, the copy is a fixed clone in a container box so its cqw sizes hold; `mdv-fly` stays on the box until the view changes, taking it off replayed the box's own fade-in = a flash). The stats box is stroked in his position color; All Big Dots is Rotundo; the step arrows have no circles, then one shared Big Dots card each, never grouped by year (`bdCard`, a "2025 · Rd 1 · Pick 7" chip; card CSS in `src/styles/bd-card.css`, shared with the Dot Pot page; banner snap `src/lib/bd-snap.js`); 4 across iPad/desktop, 2 on phones. iPad/desktop: a tap opens the full-page stats. Under the stats = Game by game (owner, Dec 2026; `gameLog` in medals.js, 440-data history/medal-games.json, fetched when a card is opened): every fantasy week, opponent, result, his stats, league points + a bar in his position's color; not on phones (the card flips there). Phones (<=600px; owner, Dec 2026: the dot was bigger than his head there): no full page, the card flips to its stats like the Dot Pot page's cards (`flipCard` in bd-card.js, `FLIP` in medals.js; also in the Big Dots leaderboard's open rows). Phone card fronts, profile AND Dot Pot page (owner, Dec 2026; bd-card.css): no points, the pick / manager line without its gray chip, and a Stats button (`.bdr-st`, position color, his zigzag arrow) so it's clear the card flips; iPad/desktop fronts unchanged. Older notes: count pills (QB/RB/WR/TE + charcoal TOT), "Tap a card for his stats", player cards from the
  owner's Josh Allen / CMC mock-ups (position banner, small animated dot top right, drawing in its gray box, first name, LAST NAME, year
  between position-color rules; cqw units; 2 across phones, 4 iPad, 5 desktop); a tap takes over the view (class `full`: counts, hint and cards step aside so the
  player shows once; "All Big Dots" back button returns to the same scroll spot, ◀ ▶ "N of M" steps through his others): face, name, meta,
  manager + pick; the big dot right after the name block (iPad/desktop); phones drop the bio line, put the dot where the QB pill was (BUF,
  then QUARTERBACK · 2023 SEASON); stat tiles = number in Rotundo over a Madefor caps label, Fantasy 4 + season 8 (`seasonFull`, per-game
  line under). The banner sits flush with the card's left edge (the card's edge is drawn on top by ::after). Card dots are `calm` (still:
  one hello hop when shown, then only when played with); super-dots.js `poke`: tap = hop, quick taps go higher (3rd flips), press and hold
  = squash then a big flipping hop, mouse over = glance + blink; a tap on a dot never opens the card. Only the big dot moves on its own. Dots: 440-data `docs/super-dots/` (synced to src/data/live/super-dots/), ONE per position (owner, Dec 2026: dots.json `pos`; qb red,
  rb blue, wr green, te orange); super-dots.js also pulls faces (hop = surprised, flip = laugh, hold = squint, mouse = cocked brow, and
  on a mouse nearby dots turn their face toward the pointer, `.gaze`); `src/lib/super-dots.js` liveDots = random hops + tap to hop. Big Dots (was Super Dots / the Wix Medals tab;
  MEDALS in league.js, name 'Big Dots') = the Dot Pot page's 4th tab (`src/components/BigDots.astro`, `#bigdots`): the page title art
  swaps to BIG DOTS (`src/components/icons/big-dots-title.svg`, `#dp[data-tab=bigdots]`), All-time leaderboard (styled like the Dot Pot
  board; no $ pill until the league approves the $25, the (i) explains it), then By season (owner, Dec 2026: each year in one thin 3px #e4e4e4 box, no gray panel; the Live race's flip cards, built by the shared `src/lib/bd-card.js` `bdCard()` (the race uses it too), fronts WITHOUT a dot, the back = big dot + stats; the four dots show once, inside the QB/RB/WR/TE switch buttons (`.md-sd`), charcoal thumb; All/position switch, which holds the page still: the section keeps its height ~700ms and the switch stays put on screen (Safari jumped); its pill is placed again by a ResizeObserver since the tab starts hidden;
  restyle to the drawer card look + one dot character per position when the owner sends them). Live shows a "<year> Big Dots race" box
  (owner, Dec 2026): a card per position for the leader (top season points from drafts.json `pts`, as of drafts.updated): banner, his
  Big Dot (calm: one hello hop, then only looks around + blinks), his NFL library drawing ("Not pictured" gray box when there's none),
  first name in Laro Soft Bold (no SemiBold file yet), last name, points, manager; card edges ALWAYS the position color, front and back, max(3px, 1.65cqw) wide so the stroke grows with the card (owner: desktop looked thin). Banners are a whole-pixel height (CSS round()) and big-dots-race.js moves each onto a screen pixel, so every position's letters sit the same (owner: WR / TE read high).
  A tap flips it (`.bdr-c.flip`, `src/lib/big-dots-race.js`) to the back: no banner, a big lively dot top center with room to bounce,
  name + big points in Rotundo, 5 stat rows (numbers in Madefor), a position pill (position color, white Rotundo) at the bottom; it
  opens "The race" under the cards at his position (QB/RB/WR/TE sliding switch, top 5 = `RACE_N`: stat line, NFL team, manager, points, gap behind). Stats + drawings
  from 440-data `history/race.json` (pull_race_stats.py, hourly in 440-data live-update.yml; points per game = drafts.json points / its games, so it must stay fresh), matched by name; "All Big Dots" button in Rotundo
  (owner: Rotundo on every button + pill); titled with the BIG DOTS lettering (big-dots-title.svg), then
  a small Madefor "<year> RACE / Season points as of <date>" block beside it; an (i) after it says what the race is (`.bdr-how`). /medals/ forwards to
  /dot-pot/#bigdots; no menu tile. `window.S4_MEMBERS` gives the widget its JUMP TO PROFILE pills (A-Z).
- Sound effects vs. music (owner, Dec 2026: the shelf lights stopped his audiobook; `src/lib/audio-mix.js`): on iPhone / iPad the shelf, poker and
  blackjack effects play OVER other apps' sound (`effectSound()` before every effect = audioSession 'ambient'; side effect: quiet when the phone is on
  silent), while anything played through an <audio> element (team songs, radio, podcast) takes over ('auto', set by wrapping play()). An effect never
  changes it while a song plays or the mic is on. Mic use (voice chat, podcast questions) goes through `micOn()` / `micOff()`. Never set
  navigator.audioSession anywhere else.
- `src/lib/song.js` — the site's team-song player (`window.S4Song`: preload, toggle, on,
  state). A profile preloads the song's 12 s intro (440-data `docs/songs/intro/`); a tap
  plays it at once and hands over to the full song (`docs/songs/fast/`) at the same spot.
  Both made by 440-data `make_song_files.py` (re-run it after adding/changing a song). The
  widget turns the rule under the team name into a progress bar with a football. The hand-over
  never pauses anything: the full song runs silent next to the intro, its speed is nudged until
  the two line up, then only the volume flips (a 0.0001 "whisper", not mute/0: Chrome stalls ~50ms
  when a muted element is turned back on = the old skip; iOS can't set volume, so mute there; any iPhone/iPad is treated as iOS
  even if it reads back the volume it ignores, which played both copies at once = the echo on long songs like Coyne's and Cam's).
  `src/lib/song-player.js` (every page, from Base.astro) keeps it playing across pages: a mini player
  bottom-left (face, name, song title rolling if long, bar, play/pause, X; hidden on that member's
  own profile and while a drawer/dialog locks the page). While a song PLAYS, a tap on a site link
  opens the new page in a full-screen frame over the current one (`window.S4Shell`; address bar +
  title follow the frame, back/forward work; SVG links count too, e.g. the profile's JUMP TO PROFILE pills, read by getAttribute since their href is an object); pages in the frame use the outer page's S4Song, so a
  team song tapped anywhere takes over. A paused song is kept per tab (sessionStorage `s4-song`)
  and comes back paused on the next page. Code that changes page itself uses `window.S4Go(url)`.
  Team songs (migrations 030 + 032, Settings > Team songs, `src/lib/team-songs.js`): each team keeps up to `SONGS.max` (20,
  src/data/league.js; database cap `team_songs_max()` in 032, keep them in step) songs (`team_songs`; path 'site:<key>' = the
  440-data song with the fast-start intro, a full Cloudflare R2 url (public bucket 440-songs, 30 MB, MP3/M4A, uploaded through
  the Edge Function `r2-file` kind 'song': presigned PUT, then the public url is saved; delete sends the key), or an older file
  in the Supabase 'team-songs' bucket under '<key>/' (also the fallback while r2-file isn't deployed, 20 MB)); checked one plays (mint circle + charcoal check, the site's mcheck, not a star; column `starred`), or a random one with Shuffle (`team_song_prefs`). Owner or commish only
  (the commish gets a team drop-down). Delete = a trash-can button; it opens a warning under the song ("Are you sure you want to delete
  this from your profile?" Cancel / Delete, no browser confirm()). At the max the Add button hides and a line reads "That's the 20-song max. Delete one to add more." Live at once: song.js reads the list over REST (no list = the 440-data song),
  plays a file from its start point (`start_s`; times are counted from there), and lays the names over 440-data
  songs/songs.json for the profile widget (a fetch wrapper, since that widget is shared with Wix). Settings' first tab is
  now "My settings" (Team songs, then Alerts): add new member settings there.
  440 Radio (song.js `radio()`/`next()`, no page of its own): every team's songs (all 3 each) shuffled, no repeats until all
  have played, never one team twice in a row; a song that ends starts the next. Started by any `[data-radio]` button
  (song-player.js wires them), members only: a round button before the flag in the header (701px+, hidden when logged out) and
  "440 Radio" in the avatar menu (the way in on phones; owner: not in the MENU panel). Avatar menu = Profile / 440 Radio /
  Settings / Log out, each with a small icon in a white circle (Updates dropped). Profile opens your own profile (/profiles/<key>/; the full list only if you have no profile page yet). The header bar (.s4-bar, z-index 2) sits over the MENU panel, so the avatar menu and the bell list show in front of an open menu (owner, Dec 2026). The mini player then shows a RADIO tag + next button (lock screen next too, Media Session). The bar is as wide as the league's longest name needs (`fitNames`, measured from S4_PROFILE_NAMES; owner, Dec 2026: SCHILLING was cut), one width for every song; small phones tighten instead. The header's eye + radio buttons sit 10px apart as a pair (`--rg` = the row's usual gap). Minimize (‹ button before the X): the bar rolls into a circle
  (always the radio icon, owner: not the face), the ring is the song's clock (charcoal sweeps round from the top over a mint track while playing, gray when paused; an SVG ring `.s4-mp-ring`, round line ends), icon bops while playing (none for reduced motion), tap to
  open; kept per tab (sessionStorage `s4-mp-min`). Phones show a small radio badge on the face instead of the RADIO tag (no room). Tapping another
  team's song leaves the radio; X stops it. A paused radio comes back on the next page with its queue (sessionStorage).
  Skips on iPad Safari (songs streamed while frame pages load): the radio downloads the NEXT song whole as a blob ~6 s into
  the current one (`whole`, only current + next kept) and plays it from memory; the first song streams (preload auto).
  A team song tapped on its own downloads whole during its 12 s intro (`grab`); the hand-over waits for that blob (or the
  intro's last 2.5 s, `late()`), so it too plays from memory.
  Base.astro sets a stand-in `window.S4Song` in <head> (the outer page's player when in the frame; else it queues calls
  until song.js hands over via `_attach`): widgets draw from inline scripts that can run before song.js, and a profile that
  found no S4Song made its own player (its song + the radio played at once).
  The mini player sits level with the chat button (song-player.js `place()` copies .lc-fab's bottom, so it rides up over
  the Touchdown Syndicate pick bar too; with no chat button a page can set `--s4-lift` on body, td.css does). While it shows,
  html gets `s4-mp-up` (the frame page too) and the header's round radio button hides (one radio on screen).
  Don't use classes `.on`/`.pl`/`.radio` for it: global rules elsewhere (one added a margin) hit them.
- Champions redesign (owner, Dec 2026): thin-stroke boxes (DESIGN.md > Boxes). Hero = no gray box and no stats (they're in the season
  card): year, CHAMPION ribbon (440-data champions/ribbon.svg), his animated square avatar centered under it, the trophy (hero-trophy.svg) on his left and that
  year's banner (the owner's SVG, 440-data champions/banners/<year>.svg, .webp = fallback; its cloth ripples: src/lib/banner-wave.js stretches its columns on a canvas by a travelling wave, rod fixed, light/dark bands, paused off screen, reduced motion = still; the banner wall too, calmer and out of step) on his right (round 4; the team name under his name only shows when the banner is
  missing). first name in Laro Soft caps, dark gray, ~2/3 the last name (owner's original art; the big name = his display name, so Greg reads GREG with no first name above it); "Confetti drop" button (no song title) = both cannons fire, a light confetti rain starts falling from inside the CHAMPION ribbon and keeps going (confetti.js `boom.rain(box)`; the ribbon sits over the canvas), and the party song plays; the same button (pause) stops the rain and the song. The ribbon runs past the trophy and the banner (round 5). Trophy and banner are the same height (tops + bottoms level), a bit more room either side of a slightly bigger face, name + Confetti drop pulled up a step (round 7). The Season Champions table lights up only the champion on hover. Season drawer header: no first name, no profile link, that year's rippling banner beside the words as ONE piece, left-aligned with the stat tiles: face as tall as the banner, bigger pill + name between them (`o.banner`, `.cs-hd.ban`, `.cs-hban`; round 6; the team name drops from the line under the name while the banner shows). Song: the commish's pick (Settings > Commissioner >
  Party Song, `src/lib/party-song.js`, league_settings 'party-song' {url,title,artist,start}, file uploaded via r2-file kind 'song' team
  'party'; played with `S4Song.play(track)` under the champ's face), else the champ's team song; no auto-fire on load. Cannons = site icon style (white fill, #333
  2.4 strokes, light gray accents, owner: no green). Was: the trophy (hero-trophy.svg) beside his animated square avatar (avatars-dance =
  sunglasses, then won / motion / profile; square avatars are NEVER clipped to a circle), name (links to profile), team, a team-song pill
  (S4Song.toggle, title from titleFor), two confetti cannons in the bottom corners (`src/lib/confetti.js`, canvas .ch-fx, league colors
  only: charcoal, mint, grays; fire on load + on tap; none for reduced motion). The owner's hero/<year>-*.svg art and confetti.gif are no
  longer used. Week-by-week bars (round 3): slim, win mint, loss pale loss-red #ffbcc4, playoff wins green, league avg = a dotted gray line. Card titles: The highlights, Week by week, Playoff run, The draft, The money. Drawer header: pill + small gray Rotundo first name + last name + team line = one block, avatar as tall as it (--hh), bottoms level. Table: Podium
  (champion's face only, 2nd/3rd dots + names) | Season Awards (In-Season / Points / All-Play with their numbers) slide sideways
  (.ch-track), switch on every size. Drawer header = avatars-won (square, unclipped). Under the hero, "The <year> season" = the latest
  champion's season card; every season has one (`src/lib/champion-card.js` from SEASONS in champions.js + `src/styles/champion-season.css`):
  8 stat tiles, The story (auto facts: perfect season, low seed, repeat, biggest/highest final, comebacks, streaks, league leads),
  Week by week bars (win green / loss red, playoffs charcoal, final gold, league-average tick, high score star; tap = readout line),
  The run (playoff games + "Star of the final" fetched from 440-data boxscores/<id>.json + box score button), The draft (draft score,
  rank that year, top 3 scorers with posRanks), The money (past-bank.json, profile money colors). A banner, a table year or champion
  opens that season in a bottom drawer (#season-<year>, ◀ ▶ through the years). Cards sit in a hidden .cs-lib, not <template>
  (a <template> with set:html hung the Astro dev server). Titles chips (most titles first, data-even) over the table; table = one box,
  faces + names, 1px rules (phones: no medal dots).
- `src/pages/champions.astro` + `src/lib/champions.js` — Champions: the latest champion's art (the owner's
  SVGs, 440-data `docs/champions/hero/<year>-desktop.svg` + `-phone.svg`; with no art for a year a card is
  drawn from data instead) under the confetti GIF, all content 960px wide (grid names in Laro Soft Medium,
  `public/fonts/`), Box Scores pill, Season Champions grid (podium; In-Season =
  best regular-season record; Points; All-Play, ties by record then head-to-head then points; phones
  get a Podium | Season Awards switch) and the banner wall. All built from 440-data
  `docs/history/seasons.json` + `matchups.json` (synced to src/data/live), finished seasons only, so a
  new champion appears on its own. Art in 440-data `docs/champions/` (banners/<year>.webp - add one
  each year). Full names for the card: `FULL_NAMES` in `src/data/members.js`.
  `src/pages/boxscores.astro` (`/boxscores/?year=`) draws each title game from 440-data
  `docs/boxscores/<id>.json` (pull_boxscores.py pulls championship games too).
- Touchdown Syndicate leaderboard (`src/lib/td.js` boardView): a sliding Hit rate | Vs the odds switch. Vs the odds =
  each pick a $100 bet at his odds (`pts`: hit +odds, or 10000/|odds| for a favorite; miss -100), sum per member;
  avg odds = average chance to score turned back into odds. Picks with no odds on record don't count there.
- `src/lib/keep-place.js` — stops the page jumping when a tap redraws a view (phones jumped, often to the
  bottom): `noteTap` (click, capture) remembers the tapped button, `keepPlace(() => redraw)` puts the same
  button (tag + data-* attributes) back where it was on screen and holds it while layout settles. Used by
  td.js and rps.js render(); use it for any new view that rebuilds with innerHTML on a tap.
- `src/lib/patch.js` `patchHtml(el, html)` - redraws a view by changing only what's different (owner, Dec 2026: every tap on Rock Paper Scissors
  rebuilt the page, so all faces reloaded and it flashed). Used by rps.js render(), inside keepPlace; better than innerHTML for views with faces.
  It undoes anything a script added inside the view, except even-rows.js columns.
- `src/pages/rivalry.astro` + `src/lib/rivalry-page.ts` — Rivalry Week page: banner + intro, a jump button per
  rivalry, during Week 13 a strip with all five live games (rows split by thin rules, no box; the trophy's cup rides
  each meter toward the likelier winner, the Cyber Trophy as a T in a circle; refreshes every minute), then each
  rivalry on plain white (only the stats sit in a gray box with white stat boxes): the board (the drawer's `rivalryProfile` in page mode: pair in rivalries.json order, VS, "2025 Champion"
  ribbon, faces/names link to profiles) + stats + story (History / The Trophy folded with "Say more", The Bet).
  Faces (page + drawer): during this year's game both wear the normal face, the lost face at a 25% chance or less
  (flips with the score, refreshed every minute); once final, won/lost; the rest of the year, last year's holder.
  Results = every Rivalry Week score, newest first, past 3 years folded behind "Show all". Meter icons:
  440-data `rivalry/trophies/<key>-icon.svg`. Words from 440-data `rivalry/stories.json`; the two rivals (or the commish)
  can rewrite all three parts on the site (one Edit button; Supabase `rivalry_bets` history/trophy/body,
  `set_rivalry_story()`, migrations 020 + 021; members of each pair are listed in that table); empty = stories.json's.
  The rivalry look is shared with the drawer in `src/styles/rivalry.css`.
- `src/pages/records.astro` — Records: the 440-data `site-record-book.html` widget, the new site's copy of the Wix
  `record-book.html` (never edit that one): all-time standings, player spotlight, record categories, box score, from
  `records.json` + `boxscores/<id>.json`. With a mouse and 1100px+ of room it draws a wide layout (drawWide: 1 unit =
  2px; standings | spotlight, menu | record | box score) and the page runs to 1200px. Phone/iPad keep the old layout.
  Boxes (owner, Dec 2026): no gray panel; every box is the Draft page's thin box (DESIGN.md > Boxes, `card()` in the widget),
  running to the page margins (the widget crops its view to the boxes).
  widget.js also points code-built folder paths ("avatars-profile/" + who + ".svg") at 440-data.
- `src/pages/squid-game.astro` + `src/lib/squid.js` + `src/lib/squid-engine.js` — Squid Game. The season is WORKED OUT from
  the weekly scores (history/matchups.json + squid-scores.json) + duel picks (Supabase `squid_duels`) + rulings (`squid_rulings`),
  following the Constitution's rules (tokens weeks 1-3 skipping past holders; low score out from week 4; Redemption Duels incl.
  two challengers on one team, token passing to a challenged team that never had one; tokens die at the final three; final week =
  elimStartWeek + teams - 2, so 14 with 12 teams). Settings in `src/data/league.js` (SQUID). Exact ties wait for a ruling
  (Rock Paper Scissors best of 7, recorded by the commish). Board = 440-data `site-squid-game.html` (copy of the Wix board, fed by
  the 's4-squid' event; never edit squid-game.html), home box = `site-squid-duel-widget.html`. A token holder who goes out picks
  his opponent on the page (`squid_pick`; final once made; everyone gets a bell notice kind 'squid'); a team picked twice chooses
  (`squid_choose`). Migration 023. The page is DARK top to bottom (`<Base theme="squid">` sets html[data-theme], styles in
  `src/styles/squid.css`): page = the board's #191919 (board has no edge, lines up with the pills), pills #262626, pink #FB287E
  for hovers/buttons/this page's pill, MENU button mint with black squares, black flag with a white edge, menu panel dark. Board (2026-12 redesign): phases earn (wks 1-3 tokens) -> elim (Chopping Block: hero card LEFT of the list on iPad/desktop, stacks only at container <=700) -> finals (CHAMPIONSHIP) -> done; built for 12 teams (field/list grids even rows, minmax(0,..)); spotlight ring is an INSET box-shadow (an outer one got clipped); ranks by d.projected (same number it shows); missing art shows initials (hasArt); pick panel (#sqActions, squid.js panels) is cut to match: board u units, face cards (avatars/<id>.svg inlined, gray circle -> mint, pink when picked), tap selects + pink 'Challenge X' button sends (no confirm()); Rotundo 440 has ONE weight, never ask for 900 on the page (faux bold); sad face = 440-data docs/avatars-squid-lost/<key>.svg if present, else the jumpsuit avatar. Under the board a "Week by week" drop-down (`#sqLog`, squid.js drawLog) lists the engine's season log, newest week first. Test: node against scoresFromHistory(2026) + the two 2026 duels = Hayden beats Scarpitti.
- Side-game champions (owner's graphics, Dec 2026): ONE list, `src/lib/game-champs.js` (squidChamps / dkChamps / thanksgivingChamps, newest first; past-bank.json,
  this season's awards in bank-ledger.json, the Squid engine), so new winners show on their own; reuse it anywhere. Winning DraftKings scores aren't in 440-data: add each
  year's to `src/data/game-history.js`. `src/components/SquidChamps.astro` = SQUID GAME CHAMPS under the Squid Game board (his lettering + belt, a dark card per year with the year centered on top (owner: no Korean writing, it got repetitive), jumpsuit portraits =
  the board widget's own `av-` symbols on pink via `--sqtile`; one row on desktop, an odd newest champion gets a wide gold card on iPad / phones).
  `src/components/DkChamps.astro` = DraftKings Challenge Champions, a pop-up on the home page (owner, Dec 2026: off the Bonus page, never mixed in with the league champions): the "Past Champions" button inside the Week 18 Pot card opens it (put in by its own script, the dk-block widget is shared with Wix and untouched; `/#dk-champs` opens it too; his orange / green rows, faces on plain white via `--face-bg`, light orange in the Thanksgiving rows; MANAGER sits centered over the face + name), Thanksgiving places under it.
  Art cut from his files: `src/components/champs-art/`.
- `src/pages/standings/[...view].astro` (one file, two addresses: /standings/ and /standings/past/ = the same page opened on Archive) + `src/lib/standings.js` — Standings page (light; the home widget stays dark). Tabs Standings |
  Stats | Playoff Race | Archive (the address follows the tab: Archive = /standings/past/), all built at build time from season.json + matchups.json + scoreboard.json. Standings: table (Yahoo team name small + gray under each name, like the Archive; PF,
  PA, diff, GB; streak plain right after W-L; bank pills all one width) with a playoff line; every header sorts (tap again
  flips; the place numbers on the left stay 1-10 = place in the current sort; the playoff line shows only in rank
  order; open row: no rule above it; arrow = the home scoreboard week arrow, light gray); headers centered over their numbers, team column capped so the
  stats spread out. A row opens into (owner-approved Dec 2026): Bank strip (title + total left, the profile's bar with
  the amounts inside and a small one-line key of the parts won, profile colors: bonuses violet #7b6ef6 (site only; Wix keeps red), high score #0c9bd7, Dot Pot
  #f6c835, Squid #fb287e, DK #f4862c, playoffs #2eb57b; dark Full Profile button, mint text, level with the bar), then money
  tiles (#f4f4f3, even 12px gaps, equal columns): High scores + Weekly bonuses (4 places: badges then empty rings, 3 where the
  box is narrow via a container query, more slide sideways with an edge fade; bonus names always on two lines `two()`),
  Dot Pot (pills: position name, then the count in white in the position's colored circle), Awards (one award centered + larger).
  iPad: 3 across, 4 across when there are awards (then equal columns lined up with the stat boxes, Weekly bonuses reads
  Bonuses, smaller badge text). Phones: Dot Pot pills 2x2, award right under its title. Every tile: title left, $ pill top right, count under it in Madefor
  ("2 × $15", past years from what was paid, `per()`); inside, dot pills / award art start level with the badge circles.
  Then four stat boxes (avg for / avg against / high / low, same gray as the tiles). Award art `src/components/icons/award-*.svg`
  (ids made unique per row). The high score star (`src/components/icons/high-score-star.svg`,
  dark circle + mint star, the profile's) is the site's mark for a high score: use it anywhere one is shown. Owner: no
  results grid, one person's season lives in the profile. Stats (in this order): luck (all-play vs record), Schedule Swap (below), scoring (avg, faced,
  steady/swingy, top/bottom weeks), every header sorts, the left numbers stay 1-10; Schedule Swap
  (standings.js SWAP/SWAP_WEEKS: your scores vs another team's opponents, theirs = you -> you play them; a row opens into
  the weeks, on the same columns as the rows: week in a small circle, opponent, your score over theirs under W-L, W/L under Change). Playoff Race: 20k sims (live week from scoreboard.json, later
  weeks from season.json "schedule", written by 440-data pull_standings.py), ties by points for; with the schedule,
  every outcome of the games left gives In/Out and "Clinches with N wins". Phones: no bars, just the %.
  Once the regular season is over (`RACE.done`) there are no chances: the seeds in order, In / Out pills, points for (not on phones), and "In / Out on points for" when the last spot came down to a tie.
  The live projected order is NOT here: it's a small box on The Action (live page, to come).
  Power Lines (Standings tab, under the table; light version of the home widget's lines): Standings | Power switch,
  smooth cubic curves (handles 0.42 of a column, like home), faces ride the line heads (lowest drawn last, traced on
  top), no playoff line (places 1-4 just in black), the profile song bar's football scrubs weeks (exponential chase) +
  play button (Play = one steady glide, 850 ms a week, no stop at each week; faces kept on the week line by `evenT`; pause eases on to the next week). ONE component `src/components/PowerLines.astro` (owner, Dec 2026: home and Standings look and work the same): light on Standings, `dark` on home (the widget's #333 card, mint switch/play/fill, TEAM_COLORS via LINES teams[].dark). On phones the home one undoes the page's --mz scale-up, so its title, slider, faces and pills are exactly the Standings page's size. On both pages the Standings | Power switch sits top right on the title's line at every width (owner, Dec 2026); under 410px and 386px the title and switch shrink a step so it never wraps. On home the widget's own lines card is hidden (index.astro CSS) and PowerLines sits under the widget's table; `src/lib/power-lines-bridge.js` (Widget `replaceJs`, Wix untouched) hooks the table to it: events 's4-pl-week' (table rewinds), 's4-pl-sel' (untraced rows fade), 's4-pl-goto' (the table's Catch up brings the lines back to now). Power rank (standings.js LINES, POWER_FORMULA) = 50% season all-play + 25% last-3-weeks all-play + 25%
  real win %, ties by PF. Team colors = the home widget's, kept in src/data/league.js TEAM_COLORS (new members get
  SPARE_COLORS until given one; the home widget's PALETTE needs Cam/Chipper's two in 2027). Name buttons
  all one width, the color dot pinned at the left edge (dots line up), name centered: desktop/iPad 2 rows, phones 2 across.
  Phones: week label + play on one row, the bar full width under it. Phones (chart under 560px): the chart is spread out, about 4 weeks on screen (`SHOW`), and scrolls sideways (edge fades); the place numbers stay pinned on the left (`.pl-rk`), and the view follows the week shown (~74% across) while it plays or scrubs; a finger on it lets go (owner, Dec 2026: no jamming all 14 weeks into a phone). Light pages use TEAM_COLORS_LIGHT where a color
  is too pale on white (Scarpitti). Cam/Chipper colors are set (lime, violet). All explanation is behind the (i).
  Archive (was the Past Standings page; the switch stays on top so there's no back button; standings.js PAST from seasons.json):
  a row of season buttons under the switch (this year first = goes back to the Standings tab, then every finished season,
  newest first; equal widths, one line on desktop, scrolls sideways with edge fades on phone/iPad; picked = charcoal);
  the title shows the picked year ("2025 Standings", year small + gray); rows on the
  main table's column spacing, no playoff line; final order = Yahoo final_rank; Reg. season place = wins (ties half) then PF;
  Gold / silver / bronze dot by the name for 1st-3rd, flat (no shadow; no Playoffs column). Bank pill per season from
  `src/data/live/past-bank.json` (sync-widgets.mjs builds it from 440-data `docs/profiles/<key>.json` seasons[].bank, plus
  `list` = every bonus won; no profile = "—", e.g. Patrick, Steve). Tapping a row opens that year: the trophy
  first in its own skinny box on the left (the owner's trophy-shelf cup `src/components/icons/trophy-1/2/3.svg`, year on the
  plate, Champion / Runner-up / 3rd place under it; 4th+ = the place), then the bank and ONLY what was earned (no empty
  high score / bonus tiles; Dot Pot = count only); a lone tile is capped at 400px. Retired bonus art from the profile
  widget's RETIRED_ICONS (`retiredArt`). Phones: W-L + Bank; trophy box becomes a strip across the top. iPad: short labels. The home widget's corner button (Wix's "Archive" link) is relabeled "Full Standings" and pointed
  here by a script in index.astro (the widget file itself is shared with Wix, untouched). Title: year smaller, light gray.
- `src/pages/bonus.astro` + `src/lib/bonus.js` — Bonus page = what's happening now (owner, Dec 2026: no payout here,
  that's Standings). Last settled week's winners sit on top (owner, Dec 2026; avatars 15% smaller on phones; the name is the big Rotundo line, the score a smaller Madefor line under it, so they never read as one size; iPad + desktop = low cards, a small face (116 / 138px) on the left with badge, name, score beside it, owner: the big faces were huge; phones keep the stacked card, its badge left of the prize name on one line, never centered over the face); then this week's two races (their Week N + arrows are in that section, not beside the page title), every team, top 5 then "Show all" (`board()`; both boxes open together, rows 54px min, boxes stretched to one height): the category (440-data
  `docs/bonus.json` live.category.all when pull_live.py sends it, else its top 3) and High Score (scoreboard.json); side by
  side, phones get a sliding switch; re-fetched every minute. ◀ ▶ arrows after "Week N" step back through past weeks (440-data `weeks/w<N>.json`, the home
  scoreboard's archive; weeks 1-12 of 2026 got every team's number from 440-data backfill_week.py --bonus-all; per-game categories list 5 rows; the live refresh waits on a past week). The section never goes away (owner, Dec 2026: it vanished when Week 16, which has no bonus, began): once the last bonus week is over it stays as "Week 15 scores", Final, from `bonus-last.json` (sync-widgets.mjs copies 440-data `weeks/w<last bonus week>.json`), arrows back through every week (`over` in bonus.astro). Last settled week's winners: one card each (badge + name on
  top, the happy animated avatar (440-data avatars-won as <img>, avatars-dance if missing; owner, Dec 2026), name, value, detail), sizes above; ◀ ▶ after the title step through every settled week. The Weekly Winners flip cards are on the
  home page only (owner, Dec 2026: they repeated the list). Bonus Winners (#past-champs; was Champs; renamed so DraftKings has the only "Champions" on the page, owner Dec 2026): year drop-down (no arrows; opens on THIS season = settled weeks from the ledger, owner Dec 2026; this season's rows say what won it, `wonWith`: "Jahmyr Gibbs · 37.90 pts"; weeks to come show the category + what wins it; #categories = the home Categories button opens By Category) + Bonus | High Score | By Category switch, rows in
  two columns down then across (one on phones); categories from past-bank.json (the profiles), high scores from
  matchups.json (every season since 2013; years before the categories show High Score only). High Score Totals: every
  week's top score since 2013, Paid = weeks the $15 was paid (first paid year from the profiles: 2023), best; only people
  in the league (Patrick, Steve left out). Your Bonuses (#mine, after the races; one gray-bordered card, face + name
  drop-down inside it; always open, no Details fold (owner, Dec 2026); the 4 counts sit beside the name on desktop, under it on iPad/phones): the signed-in member (currentMember),
  else whoever was picked in the name drop-down (localStorage `bn-me`; `?me=<key>` for testing): season + all-time counts, then "Won in <year>": a tile per category / high score won this season (art, week, name,
  number; nothing when none). No empty badges, best or Never won (owner: dropped). That member's
  rows are tinted mint everywhere on the page (`data-k` + class `me`). By Category (third Bonus Winners view; year drop-down hidden): a row per category
  (retired ones last), a column per season since 2017, the winner's face; scrolls sideways on phones (faces only; the name column `.bn-ccn` is a full white cell to the box's edge, so nothing shows behind a name).
  The picked member's rows are a rounded mint bar that replaces the row rules. Faces drawn once as `<symbol>`s. Switch: `BONUS.on` in src/data/league.js.
- `src/pages/commish.astro` + `src/lib/commish.js` — Commissioner page (commish only; "Commissioner" in the avatar menu; not in
  the menu). Squid Game: what needs him (picks owed, double picks, ties), enter a duel for someone, rulings (send a team out),
  the season log. Add other hand jobs here as sections.
- `src/pages/dot-pot.astro` + `src/lib/dot-pot.js` (build time) + `src/lib/dot-pot-live.js` (browser) — Dot Pot page. Title = the
  DOT POT lettering alone (`src/components/icons/dot-pot-logo.svg`, no "the"), 36px tall, its left edge in line with the card titles
  (Week 13 / 2026 Leaderboard / Week by week); centered on phones. Sliding switch Live | Leaderboard | Week by week (phones:
  "Weeks"; `#board` / `#weeks` open a view). Live = 440-data `top-players.json` (the home box's feed, every 5 min; a refresh with no
  new `updated` changes nothing): ◀ ▶ arrows right after "Week N" step through past weeks (`weeks/index.json` + `weeks/w<N>.json`,
  the home box's archive; past = FINAL, "Who won each dot"); settled weeks use the commish's winners from dots.json
  (`data-settled`, ties/rulings). One row per position for who holds the dot (position circle, face with the home box's dot in
  the position's color, pulsing while live / still when final, name right after the face; phones: face only), then Top 10
  (title same size as Week N) with a QB|RB|WR|TE switch that redraws ONLY the list (redrawing the rows above made the faces flash).
  Top 10 rows: place | manager name (+ pulsing dot on the leader; no faces, no mint box) | player + stats | points, on the same
  columns as the rows above; rules in the position's color. Stat lines stay on one line; a long one loops sideways (`ticker()`; `.tk` has text-size-adjust 100%: iPhone Safari blew the doubled line up bigger than the rest).
  The feed only has starters. Live is two boxes: the week (dot holders) and Top 10 (own box, small gap; its border is gray
  until a position is tapped, then that position's color). Signed in (`currentMember()`), your name sits in a pill tinted with
  the position's color (charcoal text) in both lists, and your face gets a ring in that tint (phones show faces only there).
  The pot ends with the regular season (owner, Dec 2026: no Week 16; `META.weeks` / `META.done` in dot-pot.js, `data-last` for the browser):
  after Week 15 Live stays on that week, FINAL, the arrows stop there, and a "<year> Dot Pot · COMPLETE" box on top names who won the most
  dots with a button to the Big Dots race, which runs through the last fantasy week (seasons.json end_week, 17), then reads Final (`BD_DONE`).
  Dots toy (`src/lib/dot-shaker.js`, owner's try-out, may be removed): the round button after the logo pours red/blue/green/orange
  dots into the Week box (canvas over it, pointer-events none); they roll with tilt (deviceorientation, iOS asks on the tap),
  jump on a shake (devicemotion), pop up where you tap / get pushed by the mouse; tap the button again to pop them away.
  They drop straight down, bounce for ~1.5 s, then settle; ~1.6 rows' worth of mixed-size dots, each with its own friction and
  tilt response, plus small random hops on the walls, so they pile in corners instead of moving as one line. iPad Safari can
  report screen angle 0 while sideways: when the angle doesn't fit the screen's shape, the one that makes "down" point down is
  picked once and kept (re-picked only when the screen turns), so tilting forward still sends them up. No white edge on the
  dots; they sit on the box's inner edge and follow its rounded corners. Faces in the Week box don't link to profiles
  (the toy plays over them), and neither do the names there; the Top 10 names do. The button spins three turns (SPIN, .65 s)
  before the dots shoot out; tapping it again keeps it spinning while it vacuums the dots back in, nearest first, at full size
  (the canvas is cut away inside the button's circle, so they vanish into it). On page load the button bounces twice (.hint,
  once, skipped for reduced motion) so people see it's a button. The button only shows on Live (fades out on Leaderboard / Week by week, `#dp[data-tab]`).
  Week rows and Top 10 rows both use 2px rules. Phones: "Updated" time top right (time only). Leaderboard + Week by week are built from 440-data
  `docs/dots.json` (synced to src/data/live/dots.json): sortable board (position circles sort; column leaders get a mint ring); phones: team column capped at 116px (12px names, 26px faces; position counts in Madefor gray #6f6f6c, leaders charcoal, Dots total stays Rotundo) and the QB/RB/WR/TE/Dots columns share the rest evenly, a
  row opens to the dots won + Full Profile; "$5 a dot" as plain text, NOT a pill (owner: a pill looks like a button; $5 dark gray, "a dot" light gray) + (i) rules, top right of the card on every size (no pot total / what's left, owner Dec 2026). Week by week: newest first, each winner with a
  thin line in the position's color. Settings: `DOT_POT` in `src/data/league.js`. The home box's "See the Dot Pot leaderboard"
  link is pointed here by a script in index.astro (the widget stays Wix's).
- Commissioner = a tab in Settings (`src/pages/settings.astro`, My alerts | Commissioner switch, only the commish sees it;
  `#commish` opens it; `/commish/` just forwards there; no Commissioner item in the avatar menu). `src/lib/commish.js` +
  `src/styles/commish.css`. From 900px the Commissioner tab uses the whole page column (`.st-wide` on #st, settings.astro). Look (owner, Jan 2027: the new thin-stroke design, no gray panels): each open section =
  one white box with the 3px #e4e4e4 stroke, a 2px rule under its title, 1px rules between rows, no boxes inside the box; Analytics has no outer box, its cards are the boxes.
  A grid of tiles (owner's commish icons, `src/components/icons/commish/`, white with the thin stroke, charcoal edge when open, one-line labels: FB Gods, Dues Calc; Analytics has a
  stand-in icon until the owner draws one), 9 in one row on iPad + desktop, 3 x 3 on phones; a tap opens that ONE section under the grid (tile keeps a charcoal edge; localStorage
  `cm-tile`; the section's title row has a close X). Squid Game's tile shows a count when picks/ties need him. Sections:
  Dot Pot fixes: step through settled weeks (ledger fetched fresh from raw GitHub, build copy as fallback), a white row per position;
  Change opens that week's top 5 at the position (440-data `weeks/w<N>.json` top_players) + team chips (two = tie) + player/points.
  Saved in Supabase `dot_overrides` (migration 024; read all, write commish). 440-data `pull_overrides.py` copies them to
  `dot-overrides.json` and `yahoo_common.load_ledger()` lays them over bank-ledger.json (only weeks the ledger has), so the
  Dot Pot + bank follow within ~30 min; Undo deletes the row and the bot's pick comes back.
  Squid Game: Needs you (picks owed, double picks, tie-breaks), Set a duel (any week, any two teams; squid_pick), Send a team out
  (`squid_rulings` out-<w>), each with a Remove list. No season log here (it's on the Squid Game page). Add other hand jobs as folds.
  Dues calculator (`src/lib/dues-calc.js`, last fold): prizes in, dues per team out. Teams stepper, "Freeze dues" switch (on = the
  playoff pool takes what's left; typing the dues turns it on, typing the pool turns it off), "Round dues to $5" switch (on by default; the dues number is centered in its box: frozen dues snap to a $5 step; unfrozen, the playoff pool
  moves by the smallest amount, from the pool you set, so the dues land on $5, with a note saying by how much; off = the old "Make it $X" button), playoff pool + 1st/2nd/3rd sliders (always
  100%; moving one shares the rest the way the other two were split; 2nd/3rd snap to $5, 1st takes the rest), season prizes (Weekly Bonus
  $ x bonuses paid, High Score $ x weeks, Dot Pot $ x positions x weeks, Squid, Thanksgiving 1st+2nd; switched-off features drop out), plus the commish's own prizes (`S.extra`: name typed in the row, $ x how many
  paid, remove X; "+ Big Dot" adds $25 x 4 (a season-long dot per position: top QB/RB/WR/TE for the season; `SUPER`), "+ Add a prize" a blank one; colors from payouts.js `extraColor`: mint, charcoal,
  gray; published as `extra: [{name, amt, n}]`, shown in the Payouts pop-up (a colored dot each), the Constitution's dues list + bar),
  bar + key in the profile money colors with the change from now, a "Make it $X" round-up. Starts from next season's agreed money (MONEY_2027 in
  src/data/constitution.js); the comparison (`now`) = DUES in src/data/league.js. Bottom: Save group (Save = keep on this device only,
  localStorage `dues-calc`, opens with it next time; Copy the breakdown; Start over from the plan / last year) and Publish group;
  every button in a 2-column grid, same height, dark one first.
  Publish (season stepper, confirm step, Take it down, Load the published numbers) saves the breakdown as league_settings 'payouts'
  = the ONE source for dues + payouts (`src/lib/payouts.js`: fetchPayouts at build, loadPayouts in the browser, potTotals, duesParts).
  The Payouts pop-up uses it once its season has started (season.json), at build and again on open; the Constitution reads it too.
  440-data still pays from bonus-categories.json: copy the published amounts there for the new season.
- Commissioner's inbox (owner, Dec 2026; migration 066; `src/lib/commish-inbox.js`, first tile in Settings > Commissioner, `#inbox`
  opens it; "Inbox" + new count in the avatar menu for the commish only). Laid out like an email app (owner, Dec 2026): one list of drafts + messages, newest first, with an All | Updates | Messages switch; rows = dot, sender, date, subject, status pill, preview. From an 820px card it shows the list on the left and the open item in a reading pane on the right; narrower = list, then the item with a Back button. Claude's notes + the bot key sit behind one button under the list. Unsaved word edits block opening something else ("Save your edits first"). Messages: the footer's mail icon opens
  `src/components/ContactCommish.astro` (name, return email, message; anyone, logged in or not; `inbox_send`, flood-capped; its global style is `dialog.cc`, a bare `.cc` hit the podcast rows' comment count) instead of
  an email app; he answers from his own email (Reply by email = mailto). Weekly updates: Claude writes the draft Tuesday morning and
  drops it in `update_drafts` with a key (440-data `update_inbox.py`, env secret INBOX_BOT_KEY; the commish makes the key in the inbox,
  only its sha-256 is stored in `inbox_bot`). He reads it in a sandboxed frame, "Edit page" + "Add picture" change words and pictures right in the frame (`updates/page-edit.js`; Save edits
  writes the page back), "Send back with notes" (pictures can be attached, pasted or dropped on the notes: uploaded, then listed as name + link at the end of the
  notes text itself, `joinNotes` / `splitNotes`, so Claude gets them with `update_inbox.py waiting`; status 'changes'; Claude's check-ins redo it on the same row, version + 1) or
  "Publish to Updates" (a normal kind 'update' post, league notified; its data-poll slots become polls too, through `src/lib/updates/inline-polls.js`, shared with the Updates composer; then Claude learns from it and marks it done:
  `update_inbox.py done` sets `wix_url` to ''; no more Wix copies, owner Dec 2026). The key can never publish or read messages. Bell notices kind 'inbox' (bell only).
  "What Claude has learned" (migration 067, `update_style`, one row of plain-text notes): Claude reads it before every draft and, after each
  publish, compares its own last version (`update_drafts.bot_html`) with what he published and adds lasting lessons; he can edit it in the inbox.
- `src/components/Payouts.astro` — the Payouts pop-up (a <dialog>, moved to <body> so the home phone zoom skips it): Playoffs
  (trophy-1/2/3 cups standing on one line at their shelf sizes, gold > silver > bronze, CUP_H 116.3/98.9/76.5
  shelf units x --k; owner tried the black league trophy and preferred the cups) and Season rows (Squid Game belt, Weekly Bonus with this week's category art, High Score star,
  Dot Pot four position dots + "$5 a dot" (owner: no countdown of what's left), DraftKings 50¢ a move x every manager's moves from dk.json =
  "so far"). Amounts from 440-data bonus-categories.json / dots.json / dk.json (synced), live parts re-fetched on open.
  Any [data-payouts] opens it: the home Bonus "Payout" pill, and a mint $ circle right after the Standings title (all sizes; the tab switch stays where it was).
- `src/data/league.js` — league settings (start of the one settings place; SQUID for now).
- `src/pages/draft/index.astro` + `[year].astro` + `src/lib/draft-page.js` + `src/styles/draft.css` — The Draft, built at build time
  from 440-data `history/drafts.json` (synced to src/data/live). Draft Home (/draft/): the owner's title lockup (THE DRAFT + laptop
  and cans, `src/components/draft-art/laptop.svg`, centered, no rule), small gray labels for Results by Year (folders,
  `src/components/DraftFolders.astro`, one sideways-scrolling row, edges fade) and Results by Team (12 faces A-Z, each opens
  /draft/team/<key>/ = `src/pages/draft/team/[key].astro`: the drawer's draft profile on its own page, on a gray panel, with a face
  strip (DRAFT HOME first) + ◀ ▶ arrows that swap managers in place, no reload, the address follows; never sends you to the profile;
  draft-profile CSS lives in `src/styles/draft-profile.css`, shared with the drawer; Draft Selections names link there too), then Draft Selections (best/worst picks, sliding ALL/QB/../DST
  switch whose pill takes the position's color, charcoal letters on WR/TE, and the rows' 1px rules too; titles just "Best picks" / "Worst picks" (drawer too); rows = the drawer's Best/Worst rows, both in Madefor caps (owner: less Rotundo): pill, name ("C. McCaffrey" when tight), manager (charcoal, semibold) · year · pick · team (lighter gray #8a8a87), "RB4 -> RB1" note (posRanks in draft-value.js, shared; finish = points over the fantasy weeks only, ppg x g from draft_value.py, never week 18), grade; iPad/phones tuck the note under the grade and drop the place numbers (the drawer does the same under a 1000px box); phones: smaller row type (name 12px, lines + note 9.5px, .02em spacing, 8px room before the note so it never runs into the pick line; pill 34x19, grade 38x22); a name too long even as "C. McCaffrey" wraps to two lines (tiny phones), never cut; the pick line wraps; the manager's face right after the position pill (owner: see who at a glance; `.dr-face-pk`); mint dot = best, loss-red = worst; top 10 per list: iPad/desktop show all 10, phones 5 + a Top 10 button per list (`.dr-more10`, open state per side on the card); the
  old most top-5/bottom-5 tally is gone (owner)), Overall Drafts (top/bottom 5 season drafts = sum of a season's
  injury-adjusted DVS, graded 0-100 on the best/worst season; an All time | 2025 | 2024 ... switch (`.dr-yseg`) shows one season's
  every team ranked 1-10, two columns of 5 on iPad/desktop), No. 1 Picks (title just "No. 1 picks", the (i) centered on it; tiles two across, gray-50 #fafaf9 with a 3px #e4e4e4
  edge, #bababa rule under the year, "RB1 -> RB18" note (posRanks, same as Draft Selections) + PICK GRADE pill top right; the drawing's gray square (measured from the SVG's
  clip path by `src/lib/svg-box.js`, head may rise above it, jersey cut at its rounded bottom) centered on one tight text block: first
  name, last name in Rotundo + NFL team in a small white pill, position in a long pill, MANAGER + name. Each card is a button with a
  Stats pill bottom right (the Medals page's gray Stats button; Back on the stats side): a tap swaps (quick fade, no flip) to his season (laid out like the owner's first-round flip cards, all Madefor rows, no big Rotundo
  numbers; the back keeps the front's top row: year, RB1 -> RBx, pick grade): two columns, gray section pills PLAYER BIO
  (ht/wt, age, college) + FANTASY (points, per game) | <YEAR> STATS or THROUGH WEEK N for a season still going (games + only
  the big stats: rush yds/TD + rec/yds/TD for RBs, targets/rec/yds/TD for WRs/TEs, pass yds/TD/INT + rush for QBs; owner: roomy,
  not crowded), from
  440-data `history/no1-stats.json` (`pull_no1_stats.py`, fantasy weeks only, never week 18; synced to src/data/live). No links in
  the card. Newest 6, Show all; drawings = 440-data `docs/Draft/first-overall/<year>.svg` synced to src/data/live/draft-no1/, no
  drawing = empty gray square). Art is cut by a .dr-1clip box (overflow + rounded bottom, no clip-path: iOS drew a line);
  under a 460px card the art + text are sized in cqw so they fill the card; from 1100px up (desktop) they are bigger still (art up to 160px, last name 30px). Results by Team faces have CSS column defaults
  (6 / 4 / 3 / 2, the same as even-rows.js picks) so phones don't flash one column. Tally + Overall Drafts names in Rotundo, years Madefor. Pick grades = the profile
  drawer's 0-100 grade, ONE formula in `src/lib/draft-value.js` (pickGrade) used by both. Year pages (/draft/<year>/, every season
  in drafts.json): folder strip with DRAFT HOME first and the year dark/mint, then the owner's first-round flip cards (440-data
  `docs/Draft/<year>-first-round-picks.html`, synced to src/widgets/draft-<year>-first-round.html, its own folder strip hidden)
  where a year has them (changing a player's look or number = every copy of his drawing in 440-data: each year's flip card (base64), first-overall/, nfl-players/;
  Gibbs wears 0 since 2025; the side of a card facing away is `visibility:hidden` in [year].astro: Safari's page cross-fade ignored
  backface-visibility and flashed the backs mirrored; else a plain "<year> DRAFT RESULTS" board), then every round as the owner's round boxes (gray frame,
  manager chip, player in Madefor caps, shortened "C. McCaffrey" when tight, Season Medalist star, position pill, team).
  Draft scores (owner, Dec 2026): every grade pill is colored by `gradeTone` (draft-value.js GRADE_BANDS: red/loss <40, yellow
  #f6c835 40-59, green 60+). `seasonGrades()` = one 0-100 score per manager per season (Overall Drafts, the drawer's DRAFT SCORE
  tile = career average + "Best: year · score" (replaced Season Medalists; top row order DRAFT SCORE / DRAFT RANK / MOST DRAFTED /
  MOST DRAFTED TEAM; phones: score + rank side by side, the other two full width), and a "Draft score" pill top right of each year
  box over the SCORE column, its small label above it). No trophies in the year boxes (owner: the year dots say it). Year rows show
  "RB2 -> RB7" (posRanks) before POS from a 500px box up, never on phones. The score tile's caption is just "Best: year · score", inside the number block (`.dp-scap`), the block centered across the number + caption rows so it sits level with Draft Rank's taller caption. The year box's score = "DRAFT SCORE" label then a big Rotundo pill, side by side.
  DRAFT SCORES section (between Best/Worst and Draft Selections): every finished season's score as a row (year, finish dot,
  bar in the grade tone, "#N of M" = his draft's rank in the league that year, pill), a Year | Score switch sorts it (`.dp-sort`;
  the Team | Score switch is found as `.dp-key .dp-tsw`); a #1 callout under its header (charcoal #1 circle with mint text, owner: mint sparingly, "Best draft in the league N times" + year chips; never = "Closest: #N in year"), "#1 of M" rows in charcoal; roomier rows from 700px, two columns from a 700px box up (under 700px: taller rows, last 5 / top 5 then "All N seasons"). Best/Worst list 10 each: 5 show, a "Top 10" pill opens both boxes (`.dp-more`, the one drop-down arrow). Round-box player names: Madefor
  400, 12px (11px phones).
  A Team | Score switch (year rounds + the drawer's Draft Selections, finished seasons only; localStorage `dr-show`) swaps the
  NFL team for that pick's colored score, so score pills never sit beside position pills. On year pages it sits right of the
  header lockup (`.dr-hd`: 1fr | lockup | 1fr; the flip-card years get it through Widget `replace` into the widget's
  .db-header); phones: centered under the lockup, laptop kept. Year pages have no gray boxes (owner, Dec 2026): the header is
  the bare lockup and each round / flip card has the site's thin box (3px #e4e4e4, like Bonus). The drawer's Best/Worst picks have an
  ALL/QB/../DST switch (top 5 each per position). DRAFT HOME on the team-page face strip is a folder (`src/lib/draft-folder.js`). The folder strip keeps its scroll
  (sessionStorage `df-x`) and draft pages cross-fade (`@view-transition` in draft.css, no white flash where the browser has it).
  Pick numbers stay Madefor. Draft pills (position, grade, score) are centered by `src/lib/pill-snap.js` (imported by draft-ui.js,
  draft-profile.ts, [year].astro): whole-pixel height + top, then the letters' ink (drawn once on a canvas in that browser, Q measured
  as O) is centered on a device-pixel baseline by moving padding. The old per-size padding nudges are gone (owner Dec 2026: low in Safari,
  high in some rows). text-box trim does nothing on grid pills, don't rely on it there. Every (i) that shows grades ends with
  `GRADE_KEY` (draft-value.js: what green / yellow / red mean). Name links' hover = a rounded mint box a bit bigger than the name (Base.astro).
- `src/pages/draft/weekend.astro` + `src/lib/draft-weekend.js` + `src/styles/draft-weekend.css` — Draft Weekend (the in-person draft,
  from Coyne's trip sheet). /draft/ and /draft/weekend/ share a sliding History | Draft Weekend switch (`src/components/DraftSwitch.astro`;
  two pages: a tap slides the pill on the page you're on (transform, no overshoot), THEN opens the other page (300 ms), which draws it
  already in place and is kept out of the cross-fade (`view-transition-name: dsw` in draft.css); the other page is prefetched (speculation
  rules, else link prefetch, no prerender so no fake visits); Back from bfcache resets the pill).
  Members only, three tabs (#weekend / #money open one). THE DRAFT = the landing page: hero card (the page lockup's laptop + cans art,
  read from a hidden #dwArt copy, its 12 draft-board bars fill in one by one, 9 s loop, `.dw-pick`; "The 2027 draft" pill, the date big,
  time + house small; the flip clock sits midway: 40px above / between / below on desktop; phones = the owner's Header.svg, placed in its units
  (1u = card width / 181.19, container query): wide pill on top, laptop left, FRIDAY right of the cans, AUGUST 27 + time/house line
  ranged right; `fitHero()` shrinks a line too long for the mock's room (long house name)), then two quick hits: WHERE (house, address, dates, doors open, Directions + "The weekend" button) and YOU
  (Coming? in/out buttons, what you're bringing, your share; buttons jump to the tab, `data-jump`), then the draft order with each
  team's league dues on the right of its row (own row: Pay $X = PayPal link, amount added to a paypal.me link, + "I paid"; the commish
  gets a bell notice kind 'dues' (bell only, no email) and Confirms = paid with the date; Says paid / Not yet otherwise; hidden as
  "Set in March" until an editor ticks Edit > "Show the draft order + dues", `orderOpen`), T-shirt sizes (pick + Submit, names grouped
  by size, no faces). THE WEEKEND = the same countdown to the draft (`draftAt`; owner: one clock everywhere; `arriveAt` = doors-open time only), the house + map (Google / Apple Maps links), Who's coming
  (names only; each member says in / out, `trip_rsvp` migration 041, editors "Set for others"; guests (not in the league) =
  the plan's no-key people + any a member adds with "+ Add a guest" (`trip_guests`, migration 043, starts In; the adder or an editor sets
  In / Out / ? or removes; a sheet guest hasn't said until someone sets him, matched by name); league names for members: Panty =
  Anthony, Spanier = Graham), WHO'S BRINGING WHAT (owner's order: Bring your own (d.byo, "everyone brings his own"; ANY member adds, through `trip_add()`
  migration 044, which appends one line to the plan; editors x them), Up for grabs (open supplies + open meals nobody took; any member
  adds through trip_add), "<buyer>'s list" (packed supplies, mint-tint card with his face + total, he buys and splits it; buyer =
  money.payTo; a CHECKLIST: editors tick what he has (`supply.got`, mint circle check, "N/M" in the title) and type each price in a
  $ box (`supply.cost`, saved on change, total updates); others see ticks + prices; editors add items right there (name + $ + Add = a new packed supply); `saveDoc()` writes the
  plan; the Money tab's Supplies cost (auto 'supplies', `supplyTotal`) = the buyer's list only, so his prices flow into the split), Still need. Phones: Up for grabs + the buyer's list fold, closed by default (`S.folds`, round arrow button); then "Each guy's list": one card per guy gathering his job, supplies/meals whose who-line names him ("Cam (burgers)" = just
  burgers), what he took, and his own "I'm bringing..." lines (`trip_bring`, migration 042; editors "Add for others"); a job of
  "Commish" isn't listed), Schedule by day, Notes. MONEY = the trip's cost split (house, supplies, food) + who's paid. Every section title has a small icon (consts
  near CAL in draft-weekend.js; owner may swap them). The commish (COMMISH in league.js) gets a gold crown by his name.
  Up for grabs: editors tick "Up for grabs" on a meal or supply in Edit; a member takes it with one tap (`trip_claims`, one taker
  each; the taker or an editor lets it go). Plan = one JSON doc per year in Supabase `trip_plans` (migration 035; also trip_editors,
  is_trip_editor(), trip_claims, league_dues + dues_claim/dues_unclaim/dues_confirm, trip_shirts). Editors (Schilling, Coyne; the
  commish adds more in trip_editors) get Edit: the open tab becomes a form, Save writes the doc (warns if someone saved in between),
  "Start <next year>" copies the plan forward. Draft time (`draftAt`, both countdowns) and house opening (`arriveAt`) are set separately in Edit.
  Houses to consider (Weekend tab, right under The house; owner, Dec 2026): any member posts an Airbnb / Vrbo (or any) link + where /
  sleeps / price / why (`trip_houses`, migration 045); the card shows the photo + title when the Edge Function `link-card`
  (supabase/functions/link-card, the owner pastes it, Verify JWT on; reads only Airbnb/Vrbo preview tags) is deployed, else what was typed,
  a source pill (AIRBNB / VRBO / LINK), who posted it. ONE vote per member a year (`trip_house_votes`; tap another house = move it, tap yours =
  take it back; LEADING tag on a sole leader), a comment thread per house (`trip_house_comments`; member_key = writer). Owner: the vote lives
  here, not in Polls. Editors Close voting and mark THE PICK (gold tag; plan doc `houses: {closed, pick}`). `#house-<id>` opens that house's
  comments (bell links from @mentions, migration 046 in the mentions thread).
  The poster or an editor can Edit a house (the form opens in the card's place) and add / change its photo (upload to the 'uploads'
  bucket; Vrbo blocks the preview read). Price typed as a number always shows as dollars with commas (`fmtPrice`). Area: Eastern PA /
  Western PA buttons (league.js `TRIP.regions`) or "Another state" + a typed state (`region`, migration 047), a charcoal pill on the photo.
  link-card tries link-preview crawler user agents first (facebookexternalhit, Twitterbot), then a browser one.
  No ideas box (owner: removed). Later (owner): live draft software (pick entry, turn alerts, everyone watching), its own thread.
  Flip clock = the owner's split-flap kickoff clock (`src/lib/flip-clock.js` + `src/styles/flip-clock.css`: a card per digit so nothing
  shifts, days get 3 cards when needed, labels in Laro Soft Bold `public/fonts/laro-soft-bold.woff2`). Meant for the home page too:
  owner's plan = home page stages (in-season live > playoffs bracket wk 16 > championship wk 17 > champion homage ~a month >
  off-season with the draft countdown + draft order (set in March) > preseason).
- `src/pages/constitution.astro` + `src/data/constitution.js` (the owner's words, verbatim from Wix, Wix typos kept until
  he says otherwise; `season` = the year being signed) + `src/lib/constitution.js` + `src/styles/constitution.css` —
  Constitution: the owner's scripted title (`src/components/constitution-art/title.svg`), "N of 12 signed" pill, search box,
  a sticky "Jump to" drop-down (phones/iPad; desktop = sticky list on the left) + Open all, the Preamble, then every article
  (open at start; tap the title to fold; a jump, a search hit or a #link opens it). Article = mint "Article N" pill over the title; clauses
  = gray "Section N" pill over the words (no number column, words run full width). Cards: Weekly Bonus (categories, one per
  row on phones, 3 across iPad/desktop), Squid Game (pink edge, logo only, left), DraftKings (the home DK block's
  "DraftKings Challenge" words only, view box cut; Week 18 + Thanksgiving in one card), High Score (star before the title),
  Dot Pot (lettering), Trophy (big, centered), The Plate (centered; new art from the owner to come). Members grid = everyone
  incl. NEW_MEMBERS ("Team name TBD"). Dues bar = the profile money colors. Payout list hidden, the cups show it (cups
  without the YEAR plate on this page only). Scoring tables = `src/lib/scoring.js` (the commish edits them in Settings >
  Commissioner > Scoring; `league_settings` 'scoring'); on iPad/desktop the two columns share row heights (subgrid).
  Article 8 on iPad/desktop: the payout cups stacked in a box beside the Trophy card (one row, bottoms level); phones keep the cups in a row above it.
  Page header: the year pill above the title art (art shifted right ~7.8% so the WORDS center, feather hangs off; viewBox padded so the C
  isn't clipped), big search right under it. Desktop (1100+): reading column dead center, the article list sticky in the left gutter
  (Madefor caps; "N of 12 signed" tag on its Signatures row), every article OPEN at start with "Collapse all" (phones + iPad too, owner Dec 2026).
  Editable words: the commish edits any part's text (and section headings) in Settings > Commissioner > Constitution text, a plain
  format (`[Section N]`, `(a)`/`i.`/`1.` items, 4-space indent = sub-list, `- ` bullet, `* Term: words`, blank line = paragraph) turned into
  the page's HTML by `src/lib/constitution-text.js` (all escaped). Saved one row per part in league_settings `constitution:<article id>.<section
  index>` (or `constitution:preamble`); add new sections at the END of an article so saved edits keep their place. The build reads the
  edits from Supabase REST (constitution.astro + constitution.txt.ts, so the Football Gods get them after the next build) and the page lays
  newer ones on at load. The Weekly Bonus list + scoring tables are not in that editor.
  Money: `MONEY` + `POTS` in src/data/constitution.js build the dues list, money clauses, dues bar and cups. MONEY = MONEY_2026
  for now (owner: dues change waits for 2027). MONEY_2027 (approved Dec 2026: playoffs 675/375/250, bonus $25 x 15 = 14 weeks +
  Points Against paid Week 14, High Score $20 x 14, Dot Pot $5 x 4 x 14, Squid $150, Thanksgiving $90/$45 = $2,520) goes in when
  the 2027 Constitution starts (also give Points Against its 'Week 14 · Season' label). A breakdown published from the dues calculator
  (league_settings 'payouts', src/lib/payouts.js) wins once its season is the one being signed: `pickMoney` +
  `buildConstitution(money)` in constitution.js, used by constitution.astro and constitution.txt.ts at build time.
  Signatures (migration 027): 12 lines, commish first; draw (SVG path in a 600x240 box) or type your name in one of 4 free
  script fonts (`src/data/signature-fonts.js`, `public/fonts/signatures/`, OFL/Apache); Redo own; commish Clear + Lock/Unlock
  (`constitution-lock-<year>`). Search runs in the browser (`src/lib/constitution-search.js`). "Ask the Football Gods"
  (owner's name for it) = Claude: a question (ends in ? or 4+ words) gets a "Get an answer" button; the Supabase Edge
  Function `supabase/functions/ask-constitution/index.ts` reads `/constitution.txt` (`src/pages/constitution.txt.ts`) + the
  commish's scoring and answers with Article/Section chips. Members only, from the league's monthly pool (migration 029), logged in
  `ai_questions` (migration 028). The key is the Supabase secret ANTHROPIC_API_KEY (the owner sets it; never in chat or the
  repo). Answers end with "The football gods can make mistakes." (owner: no "AI" label).
- `src/pages/podcast.astro` + `src/lib/podcast.js` + `src/styles/podcast.css` — The Podcast (owner: anyone may listen; signed-in
  members also keep their place). Episodes in Supabase
  `podcast_episodes` (migration 031: season, number, title, notes, hosts[], file_key, dur), hosts in `podcast_hosts` (seeded
  schilling + scarpitti; the commish counts as one), each member's place in `podcast_listens` (saved every 15 s + on pause, so
  it resumes on any device), listener counts via `podcast_counts()`. A new episode sends a bell notice (kind 'podcast', no email); one dated 30+ days back (old library) sends none (migration 034).
  Audio lives in Cloudflare R2 (Supabase free = 50 MB a file / 1 GB total): bucket `440-podcast`, played from its public r2.dev
  address (`PODCAST.audioUrl`; empty it to go members-only, then play goes through r2-file's 6-hour presigned GETs). Edge Function
  `supabase/functions/r2-file/index.ts`: upload = 30-minute presigned PUT for a host, browser PUTs straight to R2 with a progress bar; delete. The same function has kind 'song' for team songs in the
  public bucket `440-songs` (R2_PUBLIC_URL). Secrets (owner sets, never in chat/repo): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BUCKET, R2_PUBLIC_URL. Page: player card (cover = mint mic on charcoal + EP n,
  Latest / Keep listening / Now playing tag, hosts, notes folded to 3 lines, seek bar, -15 / +30
  ), then episodes by season (NEW pill = not started, last `PODCAST.newDays` days; progress line; hosts get an edit
  pencil). Player = the owner's comp (Media Player Comp_1, Dec 2026): dark #58595b card, cover with shadow (mint/gray mic, "440 PODCAST",
  episode number in a gray circle), charcoal NEW/LATEST pill with mint italic text, white Rotundo, sound bars right (iPad/desktop) that follow
  the episode's loudness: `podcast_peaks` (036; 10 bytes a second, base64) worked out in the host's browser at upload (`peaksOf`), old ones via
  the hosts' "Build sound lines" button (reads the R2 file, needs GET in the bucket's CORS); bar i = loudness around the playhead; no peaks = bars just bob.
  Mint football knob on a charcoal/light-gray bar, elapsed | total, 15/30 arcs. NO speed control (owner). Phones: small cover, tag + hosts
  (small faces, one line) beside it, title full width under. Under the controls: a heart that rolls out heart/fire/laugh/up/down
  (`podcast_reactions`, one per member per episode) + Comments fold (`podcast_comments`; a heart on each comment, `podcast_comment_likes`, migration 038). Picking an episode / reacting / commenting redraws only the player card (redrawPlayer; a full redraw flashed the faces). Hosts stay on one line: names drop to faces only when they would wrap (fitHosts, re-run once fonts load); phones always show faces only. Phones: 96px cover, a long title loops sideways without a stop (rollTitle: two copies in .rl, edges faded). The seek drag ends on any let-go anywhere (it stuck to the cursor). On touch only the football moves it (grab it and pull; a tap or scroll on the line does nothing, owner); a mouse can click anywhere on the line. A list row's progress line follows the football live (`syncRow`, from paint()).
  Migration 036: `plays` (every start of an episode counts once per page visit, `podcast_play()`; old Wix numbers set by hand),
  comments, reactions, `podcast_talk()` counts for everyone, call-in questions (`podcast_questions`: a member records up to 2 min in the
  browser, MediaRecorder -> r2-file kind 'question' -> 440-podcast bucket podcast/questions/; hosts get a bell kind 'podcast-q' and a
  Call-in inbox on the page (#inbox): play, mark used, delete). Rows: hover = charcoal bar round the whole row, mint number + play;
  comment count + play count (shows on the next page load; no live bump, owner) before the play button; the playing row shows pause. Hosts only, centered under the tagline: New episode + Edit (pencils on; reads Done) + "Build sound lines" (only while some episode has none).
  Under the player, a "Call the show" box for every member (mint phone circle right, a line saying it is not live and only the hosts hear it); hosts get the inbox under it; player / call box / inbox gaps equal. Controls sit centered between the seek line and the rule under them. Phones show the sound bars in the reactions/comments row (a second .wave.wm; only the one on screen moves; hidden while the reactions are open). Sound bars are script-driven and quick (per-bar flicker, fast attack/release); no peaks = a made-up voice. Header art: the mic wires
  sit behind the boombox (moved to the back of header.svg), art up to 880px wide. Hosts: "+ New episode" sheet (file, episode/season/date, title, notes, who was on the mic). Lock-screen controls via
  Media Session. Faster start: Base.astro preconnects to `PODCAST.audioUrl`; no `#t=` on the src (it broke skip/seek on iPhone) (song.js play code is back to how it was; owner: a little start delay is fine, skip/seek must work).
  Later (launch day): a custom Cloudflare domain on the bucket instead of r2.dev would start faster still.
  Plays through the site's one player (song.js `S4Song.pod()`, who = 'pod', `state().pod`), so an episode keeps
  going across pages in the mini player (charcoal circle + mint lined mic instead of a face, "Episode N", the title rolling; minimized
  = the lined mic in the ring; hidden on the Podcast page itself, which has the big player). song.js saves the listener's place
  (podcast_listens, every 15 s / pause / end / pagehide), not podcast.js. A team song or the radio takes over the same player. `/podcast/#ep-<id>` opens an episode.
  Header = the owner's Wix art (`src/components/podcast-art/header.svg`: PODCAST + boombox, Schilling + Scarpitti in headphones;
  no file = plain mic + title), tagline + New episode centered under it. Header menu tile count = `countPodcast`. Settings: `PODCAST` in src/data/league.js.
- Analytics (owner, Dec 2026: our own, no Google) = the first fold in Settings > Commissioner (commish only; `#analytics` opens
  the Commissioner tab; the fold's note = visitors for the picked range; drawn when opened). `src/lib/track.js` (every page, from Base.astro) logs one row per page in Supabase
  `site_visits` (migration 039) through `log_visit()`: page, member or guest (guest = random id in localStorage `s4-vid`; a visit =
  pages less than 30 min apart, `s4-ses`), phone/tablet/desktop, where it came from (referrer site or utm_source, first page only),
  rough area, and seconds on screen (`visit_time()`, sent on hide/pagehide + every minute; not while the keep-playing frame covers
  the page). Rough area = Edge Function `supabase/functions/where/index.ts` (owner deploys by pasting, Verify JWT OFF, no secrets):
  the caller's IP -> GeoJS (ipwho.is fallback) -> city/region/country + point rounded to ~10 km, cached 6 h per browser. No guesses (owner):
  a place is kept only when the lookup gives town + state + country + point and the network isn't a data center/VPN/proxy
  (`HOSTING` in where/index.ts); otherwise the visit counts with no place. The IP is never stored. Skipped: bots, automated browsers, localhost, localStorage `s4-notrack`=1. Podcast plays log a 'podcast' row too
  (podcast.js, next to podcast_play) = league vs outside listeners. `src/lib/analytics.js` + `src/styles/analytics.css` draw
  `site_stats(days)` (commish only): 7/30/90/All switch, tiles with change vs the period before, visitors by day (by week past 60
  days; members charcoal, guests mint), US/World dot map (tap a dot = zoom in on it, + / − / whole-map buttons, drag to move while zoomed, town names show from 2.5x;
  dots + names keep their screen size, smaller on a small map; base maps built at build time: `/analytics-maps.json` from
  `src/lib/analytics-maps.js`, us-atlas + world-atlas, d3-geo projects the dots), top places (towns/states), top pages, time of day,
  devices, came from, podcast, league members. League members on phones (owner, Jan 2027) = the iPad's columns, Last on at the right; the numbers slide sideways, faces + names stay put, the edge fades while there's more, and a small Last on / Pages button by the title slides it too (`sideFade`, `data-slide`). Bento grid 4 / 2 / 1 columns.
- `src/pages/shelf-lab.astro` + `src/lib/shelf-builder.js` + `src/styles/shelf-builder.css` — Shelf lab (/shelf-lab/, hidden, not in
  pages.js) = where a member builds his trophy shelf (owner, Dec 2026). Logged out = a log-in card; signed in = your own shelf only
  (the commish gets the "Shelf of" picker; `?who=<key>`, `?edit` opens in Edit; localhost only: `?me=<key>` plays a member).
  Saving (migration 064 `member_shelves`, `shelf_load(k)` = published for anyone + draft for him/commish, `shelf_save(k, layout, publish)`
  = him or the commish): every change saves a DRAFT on his account ~1.2 s after the last one (and on the device, localStorage with its
  time; the newer opens), status line under the subtitle; mint Publish = copies it to PUBLISHED (reads "Published" when they match).
  The profile SHELF drawer (profiles/[key].astro, template #s4ShelfT, builder built ahead in a hidden off-screen lot (`.s4-shelf-lot`, `park()` at page idle) and moved into the drawer, so no "Loading" wait; 'sk-show' replays the light flicker there; root data-embed="1": view only,
  lights flip, nothing saved, ResizeObserver refits) shows published > the owner's built file > the old 440-data shelves/<key> picture
  stack (on 'sk-empty') > coming soon; under it "Edit my shelf" (own profile) / "Edit X's shelf" (commish) -> /shelf-lab/?edit.
  What each member won (awards + rivals) is worked out once in `src/lib/shelf-awards.js` for both pages. TV photos upload to the
  'uploads' bucket (`<me>/shelf/...`, p.photo = the public url) when signed in; old lab photos stayed in IndexedDB on that device.
  Earlier notes (the lab as a test bench): Kit = 440-data `docs/shelf-kit/`
  (kit.json + case/shelves/items SVGs cut from the owner's master file). Only the center tower is editable (side shelves are
  decoration). Shelves: add from the tray's Shelves tab, move up/down (short ones slide sideways too), shadow + light ride along,
  Lights switch; remove = tap > Remove shelf or drag to the bin (its items go back to the tray). Items: kind shelf (flush on a
  shelf top, slides along it, small overlap allowed), hang (medals drape over a shelf's front, in front of the shelf and its items, like the current shelves), wall (under the shelf shadow + light). Items with `top` in the kit (board games, TV, tape rack, cube) are
  surfaces too: things stack on them and ride along; moving/putting away the base carries them, anything that no longer fits
  goes back to the tray. Tap menu: Forward / Back (per-item `z` within its kind, stacked items follow) / Put away. Back on a shelf piece already behind everything pushes it one step further, under the shelf shadows + lights (`p.deep`, drawn in L.wall like the foam finger; owner, Dec 2026); Forward brings it back out first.
  Touch on the shelf (owner, Dec 2026: scrolling thumbs grabbed pieces): a piece moves only after a short press and hold (HOLD 220 ms,
  mint glow `.sk-held` + a buzz); a swipe that starts on a piece scrolls the page; a tap still picks it; shelf grips move at once.
  Overlap (owner, Dec 2026): pieces may overlap on a shelf (itemOK skips the neighbour check unless kit rules.free = false); a piece set
  down over others stands in front of them (`front()`), Back in its tap menu tucks it behind.
  Tray drag: a pressed tile pops; on touch, press and hold ~260 ms lifts it out in any direction (a quick swipe still scrolls the tray);
  the piece rides under the finger at real size (`liftOn`, a fixed .sk-lift) until it's over the shelf (not the pinned tray), then the
  snapped ghost takes over. Shadow + light layers are pointer-events none (they covered wall items).
  Layers back > wall > shadow > light > frame side lines (kit case.sideLines) > shelf > light tap areas > item > medals > rest of the frame.
  Lights: each light on its own: a tap flips that one (crown strip, under a shelf, each side shelf's light = kit case.lightIds.on[i]
  with tap area case.sideStrips[i]); `S.dark` = ids that are off (a new layout starts with the side lights off, owner); the switch turns all off (or all on when every one is off).
  Items stand `rules.seat` above a shelf's top (on its dark edge). A soft Web Audio pop when a piece lands (`pop2`), a tiny click for lights.
  Building view = the center tower on every screen (`fit`, up to TOWER_W 560px wide on iPad/desktop; the full room is for the
  profiles); the page scrolls, a drag held near the top (under the pinned header, `pinnedTop`) or bottom (above the tray) scrolls it
  (`edgeScroll`); From 700px (iPad any way up + desktop) the tray sits beside the tower, pinned under the header and as tall as the
  screen allows (`pinTray`); iPad portrait: tower hard left, tray takes the rest (min 330px); tab labels shrink if they'd overflow (`tight`). Piece ids are prefixed per file (sk-<piece>-): one
  shared sk- prefix let an item's gradient paint the back's cabinet glass red.
  A shelf's light can come off: shelf tap menu Remove light / Add light (`s.noLight`; its shadow stays). On another item's flat top
  a piece may hang over the edge as long as its middle is on the top (`span()`), so any book stacks on any book, offset.
  Tray menu (owner, Dec 2026: too many bubbles): no tab switch or chips. The tray opens on category tiles (Trophies, Medals, Shelves, Wall,
  then a "Stuff" label and one tile per kit `subs` category; each shows its squarest piece + a count); a tap opens it, with a "Categories"
  back pill (`#skCatBack.sk-cback`; its arrow sits in the left padding so the word is dead center; NOT #skBack/.sk-back, that is the "‹ Profile" link) + the name on top (`home`, `openCat`, `catList`). Desktop (1101px+): the tray is 420px, 4 across. Phones: one sideways row. Tile pictures (owner, Dec 2026): kit `catPics` (Trophies = the gold cup) and a third value in kit `subs` (bottle, beer stack, Rubik's cube, football, Nerds), else the squarest piece; kit `subAlias` {fridge: beer} puts the fridge drinks under the Beer key, named Fridge (owner: ketchup / fruit to come). Tray pictures (`trayPic`/`trayBox`) drop each file's baked-in drop shadow (a dark faint shape drawn first, reaching past the drawing, or mostly off it) in a tray-only symbol copy and cut the view box to the drawing, so pieces sit centered over their names; walking pieces (animateMotion, the spider) keep the plain file. The earned / request pop-up uses the same shadow-free picture (`trayPic`, sized by the trimmed box), so the piece itself sits dead center (owner, Dec 2026).
  Taps (owner, Dec 2026): a press on a piece standing in front of a room part's tap area (lower cabinet, chair rail, side shelf, switch) grabs the piece (`roomPiece`); the cabinet only takes taps where nothing stands in front. Request an item (owner, Dec 2026): the last thing on the category home (a dashed strip "Don't see it?" + button on iPad/desktop, a dashed + tile at the end of the row on phones; `[data-shelf-req]`) opens a pop-up in shelf-lab.astro (#srDlg, the footer form's .cc look): item name, description (optional), link to an image (optional); Submit = `shelf_request()` (migration 068, members only, name/email from his account, 5 per 10 min) -> "Your request has been sent to the commissioner for his consideration." It lands in the commish inbox as kind 'shelf' (inbox_messages.kind/item/image_url; "Shelf request" tag, item, words, the picture + its link) and rings his bell. `src/lib/shelf-request.js`. Done (migration 069): once the piece is in the kit, the commish opens the request, types/picks the kit piece (datalist from kit.json) and taps "Added it" (`shelf_request_done`; Take it back undoes); the member gets a bell notice kind 'shelf' (bell only, opens /shelf-lab/?edit) and on his next shelf open the earned pop-up "Your request is in" (`readyReqs`, `shelf_ready()`, seen once on any device via `shelf_ready_seen`; localhost `?req=<kit id>` shows it).
  A fridge piece's layout is cleaned with ITS layout's fridge (`frSpot(sd, i, st)`): checking against the page's old S dropped every
  fridge piece from a published / server-draft shelf.
  Earned only (owner): tabs Trophies (open first) / Stuff / Medals / Wall / Shelves; Trophies + Medals hold only what that member
  won, worked out at build in shelf-lab.astro (`data-awards`: past-bank 1st/2nd/3rd + DraftKings wins, medals.json Big Dots). A dated
  kit piece is used when there is one (trophy-gold-2019; a 2024 title = champ-trophy-2024), else the blank (`label`) with the year
  printed as Rotundo text (made-up item `<blank>-<year>`, `of` + `year`; squeezed if wider than `max`). No typed years; won pieces
  he didn't win are dropped from a saved layout. Lab only: a "Shelf of" picker (s4-me first, last pick kept in `shelf-lab-who`);
  each member's layout saved per device (localStorage `shelf-lab:<key>`), Undo + Reset.
  Screens (kit `screen`: the retro TV, the Widescreen TV, the Wall TV, the computer monitor; frames later): tap one > Add photo / Change photo / Remove photo, a JPEG, PNG,
  GIF (animates) or WebP fills the glass (cover) under the item's drawing, so the glare stays on top. Lab: the file is kept in IndexedDB
  ('shelf-lab', p.photo = its id); on profiles it will need a Supabase upload instead.
  Earned pop-up (owner): a win not in the member's seen list (lab: localStorage `shelf-lab-seen:<key>`; on profiles it goes on his
  account) pops up one at a time on open (`newWins`/`showWin`): the piece zooms in over turning mint rays + a gold glow and sparkles,
  a short Web Audio chime, a line per kind (`winLine`: "Congratulations on winning the 2025 championship"), Place on shelf (`placeWin`:
  first open spot, top shelf down, left to right; medals hang under a shelf; no room = waits in the tray) or Later (tray). The first
  open of a member marks everything he has as seen. Lab: "Test a win" replays his newest. Reduced motion = no zoom/spin.
  New item bell (owner, Dec 2026; migration 074): each new award sends that member ONE bell notice (kind 'shelf', bell only, link
  /shelf-lab/?edit). `shelfNews()` in shelf-awards.js builds /shelf-awards.json (kind:year ids + the words, `NEWS`); pg_cron
  `shelf_awards_tick()` reads the live file every 10 minutes, so nothing goes out before the piece is live; table `shelf_awards` = told
  already (all older awards were filled in as told + seen). Its `seen_at` also makes the earned pop-up show once on any device.
  The Plate is given out once every team has played its last regular-season game (`regularDone`), if the kit has that year's drawing.
  The Plate (owner, Dec 2026): each regular-season last place (seasons.json: fewest wins, ties half, then PF) earns that year's
  license plate from 2020 on (league.js PLATE.from; kit `plate-<year>`, a wall piece in the Trophies tab; no drawing for a year = nothing), only for him. The Cyber Trophy
  is the kit's `rival-redhair` (wall piece). Shelf pieces stand at rules.seat 0 with the shelf drawn over them (layer L.item under L.shelf;
  hit areas in L.shit under the items), so nothing floats.
  Traveling trophies (owner: they change hands): only the CURRENT holder has the Squid Game belt (kit 'squid-belt', latest past-bank
  'squid' winner) and each rivalry trophy (winner of the pair's last Rivalry Week game, rivalries.json + matchups.json; built in
  shelf-lab.astro, `data-rivals`). Art until shelf-size pieces come: the Rivalry page's rivalry/trophies/<key>-cup.svg at RV_H 90 units
  (a kit item `rival-<key>` wins). Losing it takes it off his shelf; taking it pops up for the new holder (seen id = id@year, so a
  win-back pops again). Wall pieces (the belt) auto-place on the first open wall spot. Third award value: 1 = kept, 2 = won back (held it some earlier year, not last year: "You won back the Solo Cup" / "The belt is back").
  A rivalry trophy changes hands as soon as scoreboard.json says Rivalry Week is FINAL (before the history pull has the game).
  The Plate's pop-up is the sad one (`.sk-earn.sad`): gray sky, two rain clouds, rain, the plate sinks in with a droop, a sad
  trombone (`wahwah()`), "Ouch. The Plate.", Hang it up / Later. Inventory with pictures: /mnt/project-files/shelf/shelf-inventory.xlsx. Keeping one pops up too (owner): a third award value
  `kept` (same holder as the year before) gives "You held the Hate Trophy" / "Still the champ"; if it's already on his shelf the pop-up
  has one "Nice" button, else Place on shelf / Later.
  Years on trophies are centered on the plate (kit label `box` = the black plate; size picked so the widest year fits with side
  margins; baseline = plate middle + 0.37 x size, Rotundo digits' ink). Cups with `mouth` [x0, x1, y] take a piece with `dip` (the
  flag, surface id 'm:<uid>'): it sinks `dip` below the rim and is drawn in front of the cup (owner: flags layer on the outside). A hang piece with `drape` (Terrible Towel)
  may run down over the shelf and pieces below it.
  Big black league trophy (owner): only the CURRENT champion (latest 1st-place year, CHAMP_YEAR) gets it (kit champ-trophy-<year>, else a
  blank 'champ-trophy' with `label`, else the gold cup); every older title is a gold cup. When his reign ends, the big trophy on his shelf
  turns into that year's gold cup in the same spot (load2), with no pop-up. Only 2024 has big-trophy art so far.
  Built shelves (owner, Dec 2026): a shelf opens BUILT, the way the owner drew it (440-data shelf-kit/built/<key>.json; `fromBuilt`
  finds the shelf / piece each drawn piece stands on; pieces from the build may overlap as drawn, `p.ov`). Built so far: schilling, gangus, graham, scarpitti (his tilted football = the kit's football; 12 new pieces incl. plate-2021), greg (his Black Label bottle joined the kit; his bigger framed jersey + football use the kit's smaller ones). A shelf piece with kit `lean` (the foam finger) is drawn in L.wall, under the shelf shadows + lights like the wall pieces (owner). anthony (13 new pieces incl. the Hot Dogs neon sign, its neon an animated GIF inside the SVG (`href`, so `use()` draws it as a moving copy); his file also brought the Squid Game belt (kit squid-belt redrawn at his size; it hangs in Hayden's orange frame) and the Hate Trophy (kit `rival-hate`, on Gangus's built shelf); a built item may carry `z` (Forward/Back), his hat sits in front of the bottles). The Squid Game belt holder: once the season going on has a Squid champion (`squidNow` in shelf-awards.js runs the Squid engine on the scores + Supabase duels/rulings at build), he holds it before the profiles' bank lists the prize. hayden (10 new pieces: his 2017 Champion banner + knot trophy are `who` hayden; his orange frame takes a photo, its dimmed opening (`var(--sk-glass)`) goes clear over one; his file brought the Doggy Bag at its real size = kit `rival-leftovers`, put on Garrett's built shelf since Garrett holds it). garrett (15 new pieces, his cactus replaced the kit's; his Anderton's Revenge banner + Big Onion certificate are `who` garrett; the Spurs bobblehead's head bobbles like Mahomes', SMIL in its file). coyne (no new pieces; his file brought the computer with a screen reflection and a smaller fern, both replacing the kit's). scotty (14 new pieces; his lava lamp's lava moves: an animated WebP inside the lamp's own SVG, clipped to the glass, so lamp + lava are one piece; `use()` draws a piece holding an animated WebP/GIF data url as a real copy, like the SMIL ones; NOT any <image>: the shelf lights' glow is an <image>, and a real copy lost preserveAspectRatio none, so stretched lights came out too small / floated below small shelves). The wall light switch takes a tap in view mode on phones too (bigger target). Small shelves in a built file keep their `w` (fromBuilt dropped it before). A built item with `photo` (440-data built/media/<file>) opens with that picture / GIF on its screen (Scotty's TV: the DVD screensaver; Coyne's computer: the bouncing-balls screensaver). The Dope Cup's shelf art = kit `rival-dope` (all three steam lines). The bobblehead + cross necklace are ONE hang piece (owner: the chain wraps behind the base and holds it on; kit `bobblehead-necklace`, `tuck` = how far above the shelf top it starts, 43.7); the Terrible Towel's top sits on the shelf's top black line (tuck 3.5) so its shadow meets the shelf bottom. A kit piece with `who` (Scarpitti's 2018 Champion banner, cat trophy; the 7-Time pennant = schilling) is that member's alone: `earned()` adds it to his Trophies tab, no one else's tray shows it (any tab) and `tidy()` drops it from anyone else's shelf. Every light strip (shelves, crown, side shelves; on and off) shows the same 7.3 units below its shelf's painted edge (owner, Dec 2026: the Large shelf, crown and side ones were off). Kit names follow the owner's inventory sheet (/mnt/project-files/shelf/shelf-inventory.xlsx); Board games (two) was dropped (owner). Bo Jackson's head (bobblehead-necklace) bobbles like Mahomes'. Phones in view mode show at most PHONE_VW (500) units across (owner: "zoom in a little"; the cabinets are cut, the light switch stays in view). One size per piece across all shelves (owner): Graham's smaller football replaced the kit one. The Mahomes bobblehead's head bobbles, the Newton's cradle swings, the spider walks (SMIL in their own SVGs; `use()` draws a moving piece as a real copy since Safari freezes SMIL inside a <use>). A moving copy is kept across redraws (`MV`, per piece + spot; a new copy restarted the walk, so a tap sent the spider back to its start), and a walker's whole path box takes the tap (`.sk-walkhit`). Size variants (`of` + `scale`) were folded into their base pieces (owner: no large duplicates); kit `alias` maps retired ids (plant-small -> plant) so saved layouts keep them; an alias [new id, shift] moves a saved piece by the shift (`unalias`, in clean + tidy): the NES lost its dangling cord (owner, Dec 2026), its box was cut to `nes-console`, alias nes -> ['nes-console', 18.88] keeps Gangus's + Schilling's published NES in place.
  Two shelves (owner, Dec 2026): the tray offers Large (full) + Small (kit `trayShelves`); a small shelf (any type but full, incl. old short/mid) has a width `s.w`
  (70 to the inside width) set by dragging the round grips on its ends while it's picked (`grip()`; pieces on it keep their wall spot); drawn with the
  kit art nearest its width stretched sideways (`artOf`/`partOf`, shelf symbols preserveAspectRatio none). Pieces that already break the rules (a built
  flag in a cup) don't block moving/stretching a shelf (`okNow`). Controls (owner: were jumbled on phones): Shelf of + Lights on one line (Test a win taken out, owner Dec 2026),
  then Edit/Done, Undo, Reset (= back to the original), Publish as one row of equal 36px pills. Sound: the Web Audio context is woken on every tap
  until it runs + a silent blip (iPad had no sound; audio-mix.js sets the audio session), rebuilt after the tab was away. View first: no tray; "Edit shelf"
  brings out the tray, Undo and "Back to the original" (= the built file again, `start()` + `tidy()`). No file = the kit's empty case.
  Inventory = every piece once (kit v5; trophies + medals are blanks with the year printed). Commish override comes with the profiles move
  (in the lab anyone can open any shelf). Room view (`room()`): iPad + desktop show the whole room (viewing, not editing: ROOM_CUT 13 units cut off each side, the drawing's dark outer edge showed as a gap, owner Dec 2026); iPad portrait edits the tower only. Phones in Edit (owner, Dec 2026): zoomed in on the tower but the room is editable too; the Trophy Room's arrows + dots (shelf-pan.js `panNav`, host = the tray, no swipe) ride just above the pinned tray and ease the view to each wall (`phonePan`, `editVB`); the tap menu (.sk-pop) wraps to a second row instead of running off the screen. Phones in view mode (owner: "too zoomed in") fit the whole tower on screen under the pinned header, the room showing either side (`fit`); the profile SHELF drawer too (leaves ~190px for its header + Edit button); Edit stays zoomed in.
  Background spots (kit case.bg: side shelves, upper cabinets, lower cabinet tops; spot `lift` brightens its pieces over the shared .sk-bg dimming (side shelves 1.15, counters 1.32, owner: too dark); `hang: true` spots = the side shelves and lower
  cabinet tops take hanging pieces over their edge (not items with `bgHang: false`), drawn in front of that spot's pieces; a cabinet's bottom compartment lets tall pieces
  rise past the divider; its floor y 430 sits behind the frame's bottom rail) take shelf pieces there, drawn darker (.sk-bg filter)
  plus a shadow laid over the pieces only (spot `shade` = [dark x, light x, alphas], masked by their outline), so the tower stays the focal
  point. Layer order is the owner's file: case/back.svg (room, side shelves, cabinets) > background pieces > case/glass.svg (cabinet glass +
  doors, the multiply gradients beside the tower, the tower's wood back). Both are put in flat (no nested <svg>, which is its own blend group:
  the multiply gradients went light) and the file's isolated wrapper <g> is dropped. The wall light switch (kit case.switch) flips every light. Lights flicker
  on (owner): on open and when the switch turns them on, the room starts dim, the lights catch 2-3 times out of step top to bottom, then
  warm to full (svg.sk-boot, .sk-on, .sk-veil; a faint tick; reduced motion = fade). Every light off = the whole room dims under the veil (svg.sk-out).
  Shelf + crown shadows are plain black gradients (the kit files' multiply gradients turned into black at a(1 - gray)): the shadow
  layer sits in a clipped group, which is its own blend group, so multiply came out as a white haze with the lights off. A built shelf starts with the side lights on. A lit shelf's off-light piece is hidden once the flicker ends (`.sk-offp`; its edge peeked out under the on light).
  Room pieces in Edit (owner, Dec 2026; room view only): the two floating side shelves drag up and down (kit case.sideShelves: range, the back.svg
  parts that ride along, cabBottom; layout `room.side[i]` = offset; what's on them rides along, a move stops where a piece would hit the
  cabinets; tap > Back to its spot), and the light switch drags anywhere on either wall (case.switch.walls; `room.sw` {x, y}), its x snapping to the middle of a shiplap board (case.switch.cols, never over a seam) or comes off
  (tap > Remove switch, or drag it to the bin; `room.sw` false, shown faded in Edit only, tap > Put switch back).
  Side walls (owner, Dec 2026): wall pieces (frames, posters) also hang on the room's two side walls between the upper cabinets and
  the chair rail (kit case.sideWalls, else case.switch.walls; room view only to put them there; never over a side shelf: `wallOK`),
  drawn a touch darker than the tower in `.sk-sidew`, behind what stands on the side shelves; moving a side shelf onto one is refused.
  Matted frames (frame-black-*/frame-wood-*): their mat path had a third sub-path that filled the opening white over the photo
  (removed in 440-data); each `screen` = the mat opening + 0.6. Side-wall pieces sit under the glass.svg gradients and a .6 brightness
  filter, so they sit back like the background pieces.
  Chair rail (owner, Dec 2026): drags down in Edit (room view) up to kit case.rail.max (45, about halfway to the counters), back up to its
  drawn spot; `room.rail` = how far. back.svg groups `rail` (rail + its lines) move, `panels` (wainscot panels) shrink from the top about
  their bottom, rect `wsc` (wainscot fill) starts lower; the side walls (frames, switch) run down to it (`wallsAt`); moving it up stops where
  a frame or the switch would be covered (`railTo`); tap > Back to its spot.
  Side-wall pieces are drawn INSIDE the room drawing, right after the walls (before back.svg part `m`, kit case.sideWallsAt), so the side
  shelves' shadows + glow and the cabinets fall over them; a shadow (kit case.sideShade [top y, bottom y, alphas], default 440-640,
  .6 -> .25) is laid over them only (mask of #sk-sidew). The room parts drawn after them take no taps.
  Hanging shadows (owner, Dec 2026): a hang piece with kit `shadow` (the Masters flag) has its drop shadow split into its own symbol
  (sym-<piece>-hs) and clipped at the shelf's / counter's bottom edge (bg spot `edge`), so it seems to fall from behind the shelf, no gap.
  A moved piece keeps everything of its own (photo/GIF on a screen, Forward/Back z, ...): land0 only swaps where it stands (owner: a framed photo vanished on a move).
  Touch moving (owner, Dec 2026: pieces were hard to grab): a picked piece (green dotted box) moves at once when touched anywhere inside
  its box, no hold, the page doesn't scroll (`inSel`/`selEl`); a moved piece stays picked on touch (`land` re-selects). Unpicked pieces
  still need the short hold (HOLD 180 ms), so a swipe scrolls.
  Fridge (owner, Dec 2026): in Edit (room view) tap a lower side cabinet > "Put in a fridge" (either side or both; `room.fridge[L|R] = {sh}`;
  fridge menu: Open/Close door, Add a shelf, Back to the cabinet). Art = 440-data shelf-kit/fridge/fridge-l|r.svg (the owner's Updated
  Fridge file, Dec 2026: left as drawn, right = its mirror; open door from his first file; groups floor (its own floor shade, hides cabXfloor),
  back, s1x/s2x (each movable shelf's shade + lights, under the glow and posts), glow, base, s1/s2 (shelves), floorshelf, drinks (empty, for the
  drinks library to come), l0-off/on, top, shadow, leg, closed, open),
  placed by kit case.fridge, swapped for back.svg's `cabL` / `cabR`; tucks behind the tower; its top is the counter spot (pieces stand on it).
  A tap on the door swings it (closed door folds on its hinge, open one swings out, `frDoor`), lights flicker on when it opens (off
  by default, all off when it shuts), a tap on a light flips it (glow follows how many are on). The bottom shelf is fixed; the top and
  middle shelves (each with its light) drag up / down in Edit with the door open, or come out (tap > Remove shelf). Lights / door state
  aren't saved. The fridges are drawn over case/glass.svg (the shading strips beside the tower used to fall across them), each cut
  at the tower's side (kit case.fridge.cut) so the tower still covers its back edge; the floor shade on a cabinet's outer side is its
  own back.svg group (`cabLfloor` / `cabRfloor`), so it stays with a fridge too. Pieces go IN the fridge (room view, door open, Edit):
  its three shelves are surfaces `fr:<L|R><0|1|2>` (`frSpot`/`frSurf`, shaped like a bg spot; headroom stops under the light above),
  drawn in the fridge's `drinks` group (behind the door glass, dimmer with its lights off); Edit + open = only the door takes the tap.
  A shelf stops moving where a piece in the fridge would no longer fit; Remove shelf / Back to the cabinet send its pieces to the tray.
  Fridge shading (owner, Dec 2026): the fridge files' multiply shades are black at alpha a(1 - gray) (the clipped fridge group is its own blend group, so multiply showed a white haze beside the fridge), and a gradient over the fridge's tower side (kit case.fridge.shade [reach, alpha] from case.fridge.cut, `.sk-frshade`) pushes it back. Any piece can go on a shelf as many times as he likes (owner, Dec 2026: frames, boxes, cans); only Trophies + Medals (what he won) stay one each in the tray. Drinks library (owner's fridge
  inventory, Dec 2026): 440-data items/drink-*.svg, Stuff tab chip Fridge (sub 'fridge'), incl. single cans cut from the pyramid packs
  (Busch Light, High Life, American Light, Untold). The fridge art takes no taps (`.sk-fr` pointer-events none, only its drinks group);
  a press on a fridge shelf grip / light over a piece grabs the piece (`frPiece`), and pieces in the fridge may overlap.
- `src/pages/trophy-room.astro` — Trophy Room (owner, Dec 2026; the menu's Trophy Room tile): every member's trophy shelf on one
  page, A-Z, so nobody has to open each profile. Each shelf = `src/pages/shelf-view.astro` (bare page, no header) in a lazy
  frame: the same shelf builder + saved layout as the profile SHELF drawer (published > built file), so a change shows in both.
  The builder's root `data-frame` = room | tower | crop (cut in to the counter tops: the bg spots' outer edges + CROP_PAD) |
  zoom (phones: a ZOOM_W-wide window on the tower; a swipe or the small arrows at the bottom beside the dots ease it to the left / right wall and back, three
  stops with dots, never free panning; 'sk-pan' event). The frame posts its height / 'empty' to the page (postMessage `sk-view`).
  Owner's layout: a row of faces on top (even rows, tap = glide to that shelf), 2 across on iPad/desktop, 1 on phones. Card header:
  face + name + fantasy team name in caps (seasons.json, newest) = the profile link (an s4-pln: "View profile" pill in line with
  the name on a mouse hover, the site's View profile bubble on touch); gold / silver / bronze circles with his 1st / 2nd / 3rd place
  counts (shelf-awards.js, none = no circle); a pencil circle top right on your own shelf (commish: every shelf) -> /shelf-lab/?edit; your card + face get a mint edge.
  Full screen (owner, Dec 2026; iPad + desktop): an expand circle at the right of each card header (`[data-big]`, after the cups / pencil) opens that shelf alone, centered, as big as the screen allows (`#trFull.tr-zm`, a bigger shelf-view frame, crop) over a dark backdrop; the shrink circle, Escape or a tap outside puts it back. Phones don't get it (the shelf is already full width). No shelf = "coming soon". The phone pan (arrows + dots + swipe) is `src/lib/shelf-pan.js` (`panNav`), shared with the profile SHELF
  drawer, which on phones (<=640px) opens in the same zoom frame (owner: the same in both).
- `src/pages/playroom/` (`index.astro` = the room, `shelf.astro` = the first thing in it) + `src/styles/playroom.css` — The Playroom (/playroom/; owner, Jan 2027; `PLAYROOM` in league.js, on:false = gone): a place for
  the members' kids, apart from the guys' pages. Anyone can open it, logged in or not. A door per thing (`PLAYROOM.things`); a door opens by itself once `src/pages/playroom/<slug>.astro` exists, until then it reads Coming soon;
  its picture = `src/components/playroom-art/<slug>.svg` or `.webp`, none = the blocks. Menu icon = toy blocks reading 440. No live chat in here: `<Base chat={false}>` hides the chat button (the chat itself is still drawn, chat.js needs it).
  ONLY MICHAEL SEES IT for now (owner, Jan 2027: get it in a good place before the league gets it): `only: ['schilling']` on its line in pages.js. Works for any page still being built: its tile + footer link show up just for those members (`s4Only` in
  Header.astro) and every page under its address reads "Not open yet" for the rest (Base.astro, `s4-locked`), so a new game in there needs nothing of its own. It hides the page, it isn't a safe: no secrets in there, and a bell notice or home bar about it
  must wait too. Local copies are open (`?lock` = act like the live site). To open it to everybody: take `only` out.
  The play shelf (/playroom/shelf/) = the same shelf builder (`data-play` on its root, `PLAY` in shelf-builder.js): starts empty, opens in Edit, every trophy + medal as often as he likes, a name on the plate (8 letters) where the guys get the year,
  Clear = all off (Undo brings it back). Saved on that device only (`play-shelf`, one shelf per kid; photos too), never in `member_shelves`, so a kid can't touch a member's shelf; a browser may drop it if the site isn't opened for weeks.
  What kids don't get = `PLAYROOM.shelf` in league.js (beer, liquor, the bong, guns, MAGA hat, the Wordle board with a swear word, ...; no fridge drinks but the sodas). A NEW KIT PIECE SHOWS UP THERE BY ITSELF: if it isn't for kids, add it to `hide`.
  Who's playing (owner: Izzy vs Scarpitti's kids, so the others can see who's on): `src/components/KidBar.astro` + `src/lib/kid-bar.js` (look + pop-ups), `src/lib/playroom-kids.js` (the list, who's on, `send` / `onSend` between kids). Logged in = the
  kid's first name is saved on that member's account (migration 107 `playroom_kids`, `kid_save` / `kid_remove`) and the other members see "Izzy (Schilling's kid, Connect 4)". Logged out = the name stays on the device and nobody sees it. First names only, never
  shown to anyone logged out; the presence channel `playroom` carries only the kid's id. Games ask `kid()` and put `<KidBar />` on their page. `?kids=demo` = made-up kids.
- `src/pages/playroom/draw.astro` + `src/lib/playroom-draw.js` (page, buttons, Done) + `playroom-paint.js` (the paper: strokes, fill, stickers, undo) + `playroom-pics.js` (IndexedDB on the device) + `src/styles/playroom-draw.css` (prefix `pd-`, the Fridge `fr-`) — Drawing
  (/playroom/draw/; owner, Jan 2027): every kid has his own pages (never one shared page: little kids would scribble over each other). A blank page or one of 30 coloring pages (the guys = just their faces, big, no shirts (owner, Jan 2027); helmets, fun stuff), crayon / marker / fill / eraser / stickers, three sizes,
  21 colors (crayons, so not just the palette), undo 40 steps, Start over can be undone. "Stay inside" (coloring pages, on at first) = a stroke only colors the closed shape it started in. The drawing screen covers the whole page and saves by itself.
  Coloring pages + stickers are made from the league's own drawings: `node scripts/coloring-pages.cjs ../440-data/docs/` (then coloring-pages.py; needs numpy pillow scipy scikit-image) -> `public/playroom/` + `src/data/playroom-draw.json`. Keep booze and the like out.
  Buttons work with an Apple Pencil (owner, Jan 2027): nothing may `preventDefault` a touchmove on a button (Safari then drops the tap), and `pointerup` on the same button = the tap.
  The Fridge (/playroom/fridge/, `fridge.astro` + `src/lib/fridge-page.js` + `playroom-fridge.js`; the 440 house's two old fridges: the white one, and right of it his grandmother's dingy mustard one with the brown handle; freezers on top, a bit
  worn; a CSS stand-in, he may draw them): ONE fridge on screen at a fridge's real shape, a swipe or the arrow pans to the other (owner: both at once looked like lockers). Everything on one is in cqw. Four pictures each (`EACH`), newest on the white one, Older / Newer pictures under it; a grown-up presses and holds "Hang it on the Fridge" after Done. Migration 110: `playroom_fridge` + PRIVATE bucket `playroom` (signed links), only logged-in members can read; `fridge_hang` (own kids only), `fridge_take_down`
  (whoever hung it, or the commish). No bell notices. Pictures never leave the device otherwise. `?kids=demo` = made up, nothing sent.
- `src/pages/poker.astro` + `src/lib/poker.js` + `src/lib/poker-sound.js` + `src/styles/poker.css` — The Card Room (/poker/; was "Hold'em",
  renamed Dec 2026 since it holds more than one game, then "The Card Table" (owner, Dec 2026: rolls off the tongue); name = POKER.name in league.js; a TEMPORARY "Card Table" menu tile in pages.js (slug poker, icon card-table.svg = the Bad Beat art without its circle); the chat tab reads Card Table (room key stays cardroom)). A live no-limit table, members only. The GAME runs in Supabase (migration 048): poker_start deals
  (deck + holes in poker_hands/poker_players, no grants), poker_act (fold/check/call/raise-to), poker_advance (turns, streets,
  all-in run-outs), poker_finish (uncalled bet back, side pots, poker_score/poker_hand_name ranking, stats). poker_load(tid) shows
  your cards, the board so far, others' only at a showdown. Clocks: no cron; every open page calls poker_tick(tid) when a deadline
  passes (row lock = once). Timeout = check/fold + away. Realtime on poker_tables.ver. Money in CENTS (owner: chips are dollars, he
  settles on Venmo; the site never takes money, keep no rake): buy-in $20 default, blinds 1/200 + 1/100 of it (poker_stakes);
  poker_buyins logs buy/cash, nights 8 AM-8 AM Eastern (poker_night); "The money" board: Tonight | All time + Settle up (fewest
  Venmos, poker.js settle()). Table settings (commish any time, anyone while the table is empty): buy-in, felt color
  (league.js POKER.felts, green default), card back (built-in skull flag, or any SVG in `src/components/poker-backs/`, README there;
  poker_look). Title art = the Card Table menu tile art (icons/dark/card-table.svg, view box cut to the drawing); lobby doors all #262626. Four-color deck (owner OK'd). Sounds are Web Audio, no files, mute per device
  (`pk-sound`). `/poker/?demo` (=raise/done/watch/omaha/draw) = a made-up hand from poker-demo.js, no log in. Voice chat: later.
  Games (migration 049, league.js POKER.games, Table settings > Game, poker_game; each hand keeps its own `game`): holdem; omaha =
  Pot-Limit Omaha (4 cards, exactly 2 + 3 board, poker_score_omaha; raise capped at the pot in poker_act and the slider); draw =
  5-Card Draw (5 cards, street 'draw' between two betting rounds: poker_draw(tid, idx[]) tosses up to 3, new cards off the rest of
  the deck kept in poker_hands.board (never shown; reshuffles the muck if it runs out), timeout = stands pat). poker_best(game, hole,
  board) scores any game. How-to-play rules per game sit behind the (i), the table's game opens first. Owner, on blackjack: he wants
  to bet against friends, not a house (a rotating-banker version is the idea if it comes back).
  Set-up + invites (migration 050): an empty table shows a "Set up the table" card under the felt (game, buy-in chips or any
  amount, felt, card back; picks preview on the felt, local until "Sit down", which calls poker_open = set up + sit in one go;
  the seats' Sit buttons hide until then). Game 'mixed' (league.js POKER.games `mix`) = Hold'em, Omaha, Draw in turn, each for one
  trip of the deal (mix_i / mix_left on poker_tables, poker_start picks each hand's game). Under the stakes line: Next game
  (poker_tables.next_at, any member sets/clears it with poker_schedule; hidden 3 h after) + Invite | Schedule a game buttons:
  Invite = text to paste in the group chat (Copy; "Text it" = share sheet on phones; Calendar = .ics with a 30-minute alarm).
  No emails or bell notices (owner: not yet). Owner (Dec 2026): buttons in a row are all the same size (.pk-acts = equal grid
  columns) with room left and right; `.pk .pk-b` sets the size (`.pk button{font:inherit}` beat plain .pk-b).
  The bar under the table (.pk-ctl: your cards + moves) is charcoal so the cards stand out (owner): solid buttons white, ghost =
  gray ring + white text, mint stays mint, raise chips outlined (picked = white).
  Demo: ?demo=setup (empty table), ?demo=wait (sitting alone).
  Blinds (migration 052, owner Dec 2026): set-up + Table settings have a Blinds row: Smaller / Standard / Bigger (big blind =
  buy-in / 200, 100, 50; Standard = 100 big blinds deep) or any big blind up to a tenth of the buy-in (`poker_blinds`; small = half).
  poker_open takes bb_cents; poker_stakes keeps the table's depth when the buy-in changes.
  Turn clock (migration 053, owner Dec 2026: 30 s felt rushed): set-up + Table settings have a Turn clock row, 30 sec / 90 sec / No clock
  (`poker_clock`, same who-can rule as the blinds; set-up calls it right after poker_open; No clock = turn_s 86400, so no ring, no
  countdown and nobody is set away; `NOCLOCK`). The stakes line says "90s clock" / "no clock".
  Skip a stuck turn (migration 057, owner Dec 2026: a no-clock table froze when a guy left on his turn): on a no-clock table the
  commish's bar shows "Skip his turn" after "Waiting on X" (`poker_skip(tid)`: runs that player's clock out now, then poker_tick
  checks/folds him and sets him away). Manual fix without it: `update public.poker_hands set deadline = now() where street <> 'done';`.
  Close the table / Reset everyone (migration 059, owner Dec 2026, after a test night): the commish gets "Close the table for everyone"
  under the lobby cards and in Table settings (`poker_close(tid)`: a hand still going is called off, each player gets back what he put
  in, every stack is cashed out like standing up, seats cleared) and "Reset everyone's bank and stats" under the Bank board
  (`poker_wipe()`: deletes every poker_bank, poker_buyins and poker_stats row; only once nobody sits). Both confirm first.
  lb() skips its redraw while a select/input inside the money board has focus (`busyBox`, catches up on focusout): reloads kept
  snapping the Add-for-someone name box shut. The picked name + amount are also kept in ADDWHO / ADDAMT and drawn back in on every redraw (owner, Dec 2026: an
  iPad refresh after the picker closed snapped it to the first name, so $20 for Garrett went to Anthony). The money board shows in the lobby + set-up too; there its Bank tab starts with your own
  bank panel (`lobbyBank`: Add money / Cash out), since #pkPlanP only shows in the room.
  One player's Reset (migration 060: poker_reset now also deletes his buy-ins + stats, so The money board's All time clears too) is on
  each Bank board row AND each All time row (small gray link by the name, commish only; shared confirm `resetConf`).
  Typed bets (owner): the raise panel's amount is a $ box you can type in (`#pkAmt`, snaps into min..max on change, no redraw so a tap on
  Raise still lands); the slider and Min / ½ Pot / Pot / All in chips stay.
  Lobby (owner, Dec 2026): /poker/ = a lobby with two tiles, Poker (who's at the table + faces or the next poker night; logged out = Practice)
  and Blackjack. Inside poker a sliding Match | Practice switch under the subtitle swaps ?live / ?practice (`modeTo`). The live set-up has a When row under
  Money, Now | Later (`WHEN`, `whenHtml`; owner, Dec 2026: at the bottom "Play now" looked like the start button; the mint button is the only action down there): Later = day + time (kept in `WHENAT`), "Schedule poker night" saves the picks (same RPCs as sitting down) then
  poker_schedule (`scheduleGo`); a set night shows a card on top (`schedCard`: Add to calendar, Invite, Call it off = tap twice). Older note: Live = /poker/?live (also #bank; invite links use it). An empty table (or Practice) opens a SET-UP
  SCREEN first, no table showing (a little felt preview with the picked color + card backs, the set-up rows, "Take your seat · $X" /
  "Deal me in"); once you're sat, you "enter the room": the table fades in and the page scrolls so it sits right under the pinned
  header (`seatView`). `#pk[data-view=lobby|setup|room]` (poker.js `view()`/`applyView()`) hides the rest; a "‹ Lobby" pill under the
  subtitle goes back (pushState for live, popstate works). No sounds from the lobby unless you're sitting in. ?demo=lobby shows it.
  Home banner (owner, Dec 2026; `src/components/PokerBanner.astro` + `src/lib/poker-banner.js`, now a notice with What's new under Ask the Football Gods (`#s4n` in index.astro, poker first;
  3+ notices fold into a pile, the rest peeking under the top one, "N more" / a tap on the pile fans them out, "Show less"; `src/lib/home-notices.js`, open state per tab sessionStorage `s4n-open`); members only via
  poker_load, refreshed every minute): charcoal "Poker's on" (N at the table, Pull up a chair / Back to my seat) while anyone sits at the
  live table (iPad/desktop: centered between the dashed line and the season title), else gray "Poker night" (day + time, "in 4 days", Add to calendar = .ics from `src/lib/poker-ics.js`, shared with the
  Invite panel) when next_at is set. The x closes it (localStorage `pkbn-x`): live until the next poker night; scheduled ("Poker night is scheduled") until the
  time changes, and it comes back once in the last 24 hours as the reminder ("Poker night is tomorrow / tonight", `schedKey` = time|stage).
  `?pkbn=soon` shows the reminder. `/?pkbn=live` / `?pkbn=sched` shows a made-up one (no log in).
  RSVPs (owner, Dec 2026; migration 076; `src/lib/poker-rsvp.js` + `src/styles/poker-rsvp.css`, one <dialog> for home + poker, light / dark by page): I'm in |
  Can't make it, then "Add it to your calendar" (Apple / Outlook = the .ics, Google = a link) once he's in, and who's Coming / Can't make it / No answer yet.
  Opens by itself once per night per device for whoever hasn't answered (localStorage `pkrsvp-seen`; home + /poker/, never while someone's at the table or before the
  welcome tour card is done), from the RSVP button (home banner, the "Poker night is set" card in the lobby + set-up, the room's Next game line) and always from the
  invite link (`?live&rsvp`). Scheduling opens it too ("Poker night is set" + the invite); whoever schedules starts as in. `poker_rsvps(tid)` read, `poker_rsvp(tid, at, answer)`
  write; answers belong to that exact time, so a new time or Call it off clears them and asks again. Setting or moving a night bells everyone else (kind 'poker', link `/poker/?live&rsvp`,
  time in Eastern; Call it off bells only who was in; a new notice replaces the old one). Email (migration 077, owner Dec 2026): only a newly set night, through the usual sender
  (`email_alerts`), its button = RSVP; moved / called off = bell only, except a night moved before its email went out emails the new time. Settings row
  "Poker nights and payouts" (payouts are bell only). Until 076 has run the
  pages show the old Add to calendar button. Demos: `/?pkbn=sched`, `/poker/?demo=setup`.
  Practice (owner, Dec 2026): picked in the lobby (was a Live table | Practice switch); Practice = /poker/?practice, you against 1-5
  computer players (keys bot1-5; owner Dec 2026: NFL players picked at random per tab from the 440-data player library
  nfl-players/players.json, face = the head alone on the gray circle (`headOf`: the drawing's gray box + jersey group + anything low in the box taken out, one size for all (`HEAD_SIDE`, every drawing is the same scale), each head centered on its own outline (box-wide shapes ignored), served as a blob url; `.pk-nfl.hd`), plate = last name, kept in sessionStorage `pk-bots`;
  "Robo N" + a drawn robot face if the library can't load) with play chips, run entirely in the browser by
  `src/lib/poker-practice.js` (the 048-052 engine written again in JS: deal, blinds, side pots, Omaha pot limit, the draw, scoring; it
  hands poker.js the poker_load shape, rpc() calls go to it). No database, no bank, no stats kept; open to anyone, even logged out.
  nextAt() must match start() (you need chips): it once said "now" while you were busted, so the page redrew ~30x a second and
  Rebuy / Sit out / Stand up never took a tap.
  Robots think 1.5-3 s, play by Monte Carlo hand strength vs pot odds with a little bluffing, always rebuy. Remove / Add one /
  Start over in the plan row; "This session" board replaces The money. Keep it in step when the SQL engine's rules change.
  That browser-only table is now only for "Who can play: Just me" (`/poker/?practice=solo`), logged out visitors, and while 095 hasn't run (`LOCAL` in poker.js).
  The shared practice table (owner, Dec 2026: sit down with whoever is practicing, no match to set up; migration 095 `prac_*`, `SHARED` in poker.js, `RP()` turns poker_* calls into prac_*):
  one table for the league, run in the database, its own tables, never the bank, The money or Stats (it only shares the card-ranking functions). The computer plays bot1-5 in `prac_bot_move`; everyone sees the
  same NFL players. Joining: an open seat, or "Take seat" on an NFL player's plate, which kicks him out (his cards fold, you're in the next hand). Off the page 2 min = away, 10 = stood up; the last member out clears it.
  Anyone seated may change its settings. The league sees it: a home bar (`/?pkbn=prac`; the x = closed for the night) and a row under the lobby doors. No bell notice. Voice + table talk work there. A rules change = three engines: the live SQL, 095, poker-practice.js.
  Refreshes (owner's phones, Dec 2026): `schedule()` keeps the timer it has when the wait is the same, and the bar isn't redrawn when nothing in it changed (`BARH`), or close-together refreshes stall the table and eat taps.
  Voice chat (owner, Dec 2026; `src/lib/poker-voice.js`): a strip under the plan row, Join voice > Mute / Leave voice; who's on shows
  before you join. Phone-to-phone WebRTC (one link per pair; the key that sorts first sends the offer), introductions over Supabase
  Realtime channel `poker-voice-<table>` (presence = who's on + muted, broadcast 'sig' = offer/answer/ice). No mic badge on the faces
  (owner Dec 2026: too busy): a seat only gets class vt (mint ring while talking, from an analyser on each stream); muted shows as "(muted)" in the strip. Seat tags are the move word only (the bet chip shows the amount), FOLD keeps its quiet gray tag (owner: must see who folded), Away is in the plate. Every stack (yours too) stays on
  the seat's plate under the name (owner tried it in the charcoal bar: felt disconnected). The dealer = a gold D badge on the dealer's face, bottom left (`.pk-db`), not a loose button.
  Voice controls live in the charcoal bar once you're seated (owner Dec 2026: the white strip above the table felt hidden;
  poker.js `vCtl()`, `.pk-vc`): "Voice chat" button with a mint count of who's on (iPad/desktop, right column after a divider,
  who's on under it), then Mute/Unmute (mint = live) + a hang-up circle. Phones: round mic button top right of the bar, hang up top
  left once on. The white #pkVoice strip now shows only for people not sitting, and the mic-blocked steps.
  Relay for networks that block direct links: Edge Function `supabase/functions/voice-turn` (owner pastes it, Verify JWT ON; secrets
  CF_TURN_KEY_ID + CF_TURN_API_TOKEN from Cloudflare > Realtime > TURN) returns Cloudflare TURN logins (port 53 dropped); missing =
  free STUN only. Nothing recorded. Not on the practice table. `?demo=voice` shows it.
  The bank (migration 051, owner Dec 2026): the commish is the banker. Guys Venmo him up front, then Bank > Add (`poker_add`; counts
  at once, he ticks it off with "Got it" = poker_add_ok, or Remove = poker_undo; he can add for anyone, e.g. cash). Bank = adds -
  payouts - buy-ins + cash-outs (`poker_bal`; poker_buyins.bank, rows from before the bank were set false). Sitting down, set-up
  and rebuys take the buy-in from the bank (trigger poker_buy_check refuses if short); standing up puts the stack back. Winnings
  carry to the next game; he pays out any time (`poker_payout`, after a night or at season's end). poker_load gives `bank` (bal,
  table, added, waiting, paid per member) + `moves` (all for the commish, own for others). Money board: Tonight | All time | Bank
  (banker sees Pay out per row, the not-in-yet list, add-for-someone); the old Venmo Settle Up list is gone. Banker name =
  COMMISH (data-banker).
  Cash out (owner): money stays in the bank until the guy taps Cash out (`poker_ask`, kind 'ask' row, no money moves); the
  banker gets a bell notice kind 'poker' (bell only, link /poker/#bank) "wants to cash out of poker. Venmo him $X." and a
  "wants to cash out" row with a Sent $X button (= poker_payout of the whole bank, which closes the ask and bells the guy
  "paid you $X"). #bank opens the Bank tab + panel.
  Partial cash-out (owner, Dec 2026): the banker's "Cash out" link on any Bank board row (no ask needed) or "Send part" on an ask opens an amount box
  (`payPanel`, "Leaves $N in his bank"); "Sent $X" = poker_payout(who, cents) for that much, the rest stays in his bank.
  The banker's row buttons (Sent all / Send part, Got it / Remove) share one width that fits the whole label (owner, Dec 2026: iPad cut them to "Send pa..."); under 900px they take their own line. The cash-out box = words + amount on top, then Sent / All / Cancel in one row of equal widths (stacked on phones);
  Send part stays on the ask row while it's open. Owner: never a button with cut-off text, and buttons in a row or column share one width.
  What just happened (owner Dec 2026: couldn't tell who did what or who won): a feed under the table (`#pkFeed`, poker.js `announce()`
  next to `sounds()`, worked out by comparing the last load with this one) says each move in words, newest on top in big type, two
  older ones under it in gray ("Henry raises to $2", "The flop", "Hand 12 · Hold'em"; the move that closes a round is read from who was
  up, since the next street wipes it). Every hand ends with a charcoal pop under the board (`#pkRes.pk-pop`, 5.2 s): each winner's face,
  "X wins $Y", the hand (or "Everyone else folded"), then "You're up / You lost $Z this hand" for anyone who put money in.
  No overlaps (owner): `unclash()` after each draw (and again 560 ms later) works from the seats' TARGET spots: a move tag that would hit a
  neighbour's plate drops onto the top of its face (`.pk-tag.in`), each bet chip takes the free spot nearest its usual one (along the
  line to the middle, or a chip's height up/down, staying on the felt). iPads either way up (<=1200px) get a deeper oval (1.5/1).
  Practice robots think 1.5-3 s. A hand's end holds 10 s after a showdown / 5 s after a fold before the next deal (owner, Dec 2026: it flashed by; migration 092 poker_finish, poker-practice.js, the box's showRes timer). The winner's row in the result box is shaded mint with a bigger hand name.
  Raise nudges (owner, Dec 2026: the slider was fiddly): +25¢ / +50¢ / +75¢ / +$1 chips under Min / ½ Pot / Pot / All in, each tap adds to the raise (`POKER.nudges` in league.js, `data-nudges` on #pk).
  Stats (owner, Dec 2026: "what the pros track"; migration 093): its own always-open Stats box right under The money (`#pkStats`, `drawStats`; owner, Dec 2026: a tab in the switch hid it), a card per man: Hands, Won %,
  Plays (VPIP: put money in before the flop by choice), Raises (PFR), Showdowns won of played, Folded the winner, Biggest pot, Best hand shown; (i) says what each means.
  Two triggers, no change to poker_act / poker_finish: `poker_mark_move` marks poker_players.vpip / pfr on a preflop call / bet / raise, `poker_count_hand` adds a
  finished hand into poker_stats (tracked = the % base, from 093 on; called-off hands skip). Migration 094 filled Showdowns, Best hand and Folded the winner in from the hands before 093 (only the hands his row still counts, so a Reset stays reset); Plays / Raises can't be, old hands kept only the last move. Folded the winner = a fold that beats the showdown's best on the whole
  board, counted only after the hand. Read through `poker_stat_board()` (statBoard / loadStats in poker.js, every 30 s while the tab is open). Not in Practice.
  Cash games only (owner, Dec 2026: stats only for a match played for money; migration 096): Friendly tables and Practice never add to Stats; 097 took the old Friendly hands out (the numbers before: `poker_stats_before_097`).
  Night winner (owner, Dec 2026): whoever is up the most for the poker night (8 AM-8 AM Eastern, cash tables only) wins it; leaving early is fine, what he cashed out counts. The money > Tonight shows a gold box ("Leading tonight" / "Won the night"), then "Poker night winners" (count per man + every finished night's winner) - worked out in the browser from poker_load `money` (`nightWinner`, `pastNights` in poker.js), nothing stored.
  Your turn (owner): a bright three-note chime (poker-sound.js `turn`, also when a new hand starts on you), then a soft `nudge` every
  15 s you haven't moved (4 at most) and one with 10 s left on the clock (poker.js `nudges()`). The speaker button turns all sound off.
  Phone sound (owner couldn't hear any): poker-sound.js wakes the audio on EVERY tap until it runs (iPhone stops it on lock / leaving the
  tab), plays a silent blip inside the tap (iOS), plays over other apps' music (audio-mix.js; quiet on silent), runs
  louder through a limiter, check = higher knocks (phones can't play 150 Hz), your own win adds a cash-register ka-ching.
  Invite sheet (owner, Dec 2026): right after "Take your seat" on a live set-up, a sheet pops over the room (`drawInvite`, #pkInv;
  bottom sheet on phones): "You're at the table", the invite text ("Poker's on now: ... I'm at the table. Who's in? <link>"), Text it
  (share sheet, touch only) / Copy message / Copy link, Not now. A mint Invite button in the bar while you wait for one more opens it
  again. `?demo=invite`. Mic blocked (Safari): Join voice shows where to switch it back on per browser (`micHelp`, iPhone/iPad Safari
  aA > Website Settings, Mac Safari Settings > Websites), button reads Try again; a page can't re-ask. `?demo=mic`.
  iPhone gotcha: the audio session table sounds use makes Safari refuse the mic even when allowed;
  poker-voice.js join() calls micOn() first ('play-and-record') and micOff() on leave (audio-mix.js). Other mic errors show their name.
  Dark room (owner, Dec 2026): the poker page is dark (`<Base theme="dark">` + `src/styles/dark.css` = the site's shared dark chrome,
  made from squid.css with mint for pink; meant for more pages once the owner's dark menu icons come in). Poker's own dark rules sit at
  the end of poker.css (`html[data-theme=dark] .pk ...`): #191919 page, #262626 panels, #2b2b2b bar + rail, white seat plates with
  charcoal text. The newest move is one line under the table (`#pkFeed`); the four before it sit under the bar (`#pkLog`; owner, Dec 2026: older moves don't belong front and center). Button text centered with pill-check (phones: 2px top pad in the bar).
  Folded (owner): your cards stay in the bar, faded, for the rest of the hand, with "Folded · would have <hand>" as the board comes
  (poker_load already sends your own cards + hand name after a fold).
  Set-up screen (owner, Dec 2026: the bubbles felt crowded): a game list (`.pk-gml`, one row per game with a radio, its
  `blurb` from league.js POKER.games, 5-Card Draw's second sentence drops to its own line on phones (" | " in the blurb), all game cards one height, and a RULES button) then setting rows
  (`optRow`: Computer players / Buy-in / Blinds / Turn clock / Table color; tap a row to open its choices, one open at a time,
  `OPENROW`). RULES opens a sheet (`drawRules`, #pkRul) with that game's how-to-play list from poker.astro's `.pk-rule` blocks.
  Hand result (owner, Dec 2026: two boxes under the table piled up): ONE charcoal box in the middle of the felt (`#pkSd`, finish()):
  a showdown shows the final board on top, then every shown hand (winners first, face + "X wins $Y" + hand name + the cards); a fold win
  is one row. "You lost $X" only when you lost. It closes when the next hand is dealt (`closeResult` in announce), after 6.6 s / 3.6 s, or on a tap. #pkRes is no longer used.
  Hand names in the box are small Madefor caps (they wrap, never run into the cards); the cards that made the winner's hand are lit
  (mint ring, lifted; the rest fade; `src/lib/poker-hand.js` madeCards = the pairs/trips/quads, or all five for straights/flushes/boats);
  players who didn't win get short rows so a 4-way showdown still fits the felt (`?demo=done4`).
  Hand history (owner): `#pkHist` under the bar lists every hand that ended while the page was open (RES, last 40, newest first, 5 + Show all);
  tapping a row, or a "wins" line in the move feed, opens that hand's box again (`showRes`), held until tapped, with ◀ ▶ through the
  other hands. Tonight's hands come from the database too (migration 061 `poker_history(tid)`: hands finished this poker night,
  newest 60, cards only where shown at a showdown, called-off hands left out; `loadHist` after load(), at most every 20 s), so a reload or a late
  arrival still sees them. Lit cards have a gap between them (mint rings never touch).
  Dark mode: anything mint carries charcoal text. Sound: after the tab was hidden 1.5 s+ (or a bfcache return) the next tap
  builds a fresh audio context (iOS left the old one dead until a refresh).
  Idle players (migration 065, owner Dec 2026: Scarpitti sat at blackjack all night with the page shut): each open table page pings
  `card_here(game, tid)` every 15 s while on screen (seats.seen_at). Off the page 2 min = Away (poker deals him out and back in the
  moment he's back on the page, `gone`; blackjack shows Away on a faded plate). pg_cron `card_sweep()` every minute stands him up:
  poker 10 min away for any reason (away_at), blackjack 10 min off the page or 15 min with no bet (acted_at, set when his bet goes up);
  never a running blackjack tournament player. poker_leave / bj_leave call poker_leave_as / bj_leave_as (same steps, any player).
  Bank fix (migration 054): Supabase refuses an UPDATE with no WHERE from the site ("UPDATE requires a WHERE clause"); every ver bump
  needs one (`where id is not null`). For fun (migration 055, owner Dec 2026): a Money row (Real money / For fun) in set-up + Table
  settings (`poker_fun`, only while nobody sits; owner Dec 2026: the Money row is never folded, Friendly | Cash game always showing (`.pk-om`; owner's names for For fun / Real money, the stakes tag reads FRIENDLY too), and a new set-up starts on Friendly); a for-fun table's buy-ins/cash-outs skip the bank (trigger poker_0_fun sets
  poker_buyins.fun, bank = false) and stay off The money board; a mint FOR FUN tag on the stakes line. Reset (commish, Bank board row
  > Reset, confirm): `poker_reset(who)` deletes his bank rows and stops his buy-ins counting = $0 (test money; he must be standing).
  Chips at the poker table (owner, Dec 2026: "a lot going on"): each bet = one white pill, a small chip in the bettor's color (`chipFace`) + the amount; the pot = just POT $X, no chips. Card
  backs peek out from behind a face, never over it, and at a showdown the hands only show in the result box, not on the seats too. At a hand's
  end the pot's chips slide to each winner's face (`potSlide`, WAAPI). As they land, the winner's plate stack counts up a penny at a time (`src/lib/count-up.js`: countUp(key, delta) +
  shown(key, real); plates carry data-cu/data-cv so a redraw mid-count keeps counting; green on white plates, mint on yours; your own count ticks). The chip button on the stakes line opens "Your chips" (same
  `card_chip` / `card_chips_all` as blackjack, localStorage `bj-chip`; no pick = a color from the key).
  Stay at the table (owner: voice dropped on leaving the page): poker.js sets `window.S4Keep` (on while you sit in the room or are in
  voice); song-player.js then opens other site pages in the keep-playing frame over the table (its Supabase channels + voice stay up)
  with a charcoal pill at the bottom ("At the Card Table" / "Voice on · Card Table" + BACK TO THE TABLE; short so it fits a phone) that closes the frame; a link
  or Back to the table's own address closes it too (`S4Shell.home/close`).
  Who's on voice (owner, Dec 2026: the names ran out into "..." and nobody knew Coyne had muted himself; `src/lib/voice-people.js` + `src/styles/voice-people.css`): one On voice box
  under the bar in poker and blackjack: a tile per person (face, name, Mic on / Muted / No sound / Joining, mint ring while talking), never cut off, then "Not on voice:" = the people at the table or on the couch who can't
  hear the call. The bar's own voice buttons only show a count. Still on voice in the lobby / set-up = the strip shows there too (`data-von`).
  Mute me = only your own mic (owner, Dec 2026: Coyne thought he had muted the table: we heard him, he heard nobody). That was the browser refusing to play the others or stopping them, silently:
  poker-voice.js `hear()` now starts the voices again by itself; if the browser says no (`deaf`), he gets a mint "You can't hear anyone" button, any tap fixes it, and his tile reads No sound for everyone.
  Video faces (owner, Dec 2026: "a little mini feed of the person's face"; on both live tables through `src/lib/table-cams.js`, POKER.video + BLACKJACK.video in league.js, on:false = gone; each table shows only its own cameras, rooms `card` + `blackjack`, the same Cloudflare set-up): the camera needs a seat, starts only from his own tap, stops when he leaves the table or opens another page over it.
  The call's buttons = `src/lib/call-bar.js` + `src/styles/call-bar.css`, ONE bar for voice + video on both tables (owner, Dec 2026: he wants them found together; it was a Video box of its own): not on the call = Join with video (mic, then camera) | Just voice; on it = Mute me | Stop video | Hang up, each on its own,
  mint = on, Hang up = both off (iPads + phones: shorter words). A blocked mic still leaves him his camera. The couch gets both too (camera = a circle over his head on the couch). Hide faces (kept per device) sits on the On voice box. Bigger circles (`.pk.cams`) only while a face is showing. It loads last and nothing waits on it, voice is separate: if video fails, the game and the call carry on. Not in Practice. Test page: `/poker/?demo=video` (members, not linked anywhere) = a made-up hand with whoever has the page open in the seats,
  its own voice room, camera off until tapped, Hide faces, Copy link and how much data this device uses; the same person on two devices = two seats (keys `<member>~<random>`). `src/lib/table-video.js` = the video (each device sends its
  camera ONCE to Cloudflare's Realtime SFU, which passes it on; who has a camera on = Realtime presence `table-video-<room>`; 240px, 15 a second, 0.16 Mbps, `VID`), `src/lib/video-test.js` = the test page, `src/styles/table-video.css` (bigger
  circles, only under `.pk.cams`). The picture is 40% bigger than its circle on purpose (iPads opened upright showed bars on both sides). poker.js only paints them (`CAMS?.paint` right after the seats, same step, so a redraw never stops a video). Edge Function `supabase/functions/table-video` (owner pastes it, Verify JWT ON; secrets CF_SFU_APP_ID +
  CF_SFU_APP_SECRET from Cloudflare > Realtime > Serverless SFU) carries only the set-up notes. Free up to 1,000 GB a month out of Cloudflare, shared with the voice relay, then 5 cents a GB; ten cameras for four hours = about 40 GB.
  The slouch couch (owner, Dec 2026; `src/lib/slouch-couch.js` + `src/styles/slouch-couch.css`, `POKER.couch` in league.js, on:false = gone): for the guys who don't want to play. Hop on (on the couch,
  or its row in the lobby while a game is on) = on voice + watching, your moving avatar on the guys' old apartment couch (denim blue, white dots, torn, a sticker; a cushion dips only slightly under a guy, owner: no deep U) in the table's top left corner (phones: a strip over the table). Never dealt in; poker_load only gives your own cards.
  From a seat (owner, Dec 2026: "leave the table without leaving the room"; both tables, not in Practice): the couch's own Hop on shows for seated players too (phones: while the couch is empty it is a tile in Options, `couchTile`), and the bar's foot
  then has Sit back down | Get up (`toCouch` / `sitBack` in poker.js + blackjack.js). It's a real Leave table: poker's stack goes to his bank, and sitting back down in the same game (couch, Leave table or stood up for being away) brings the same chips back, not a new buy-in (owner; migration 099 `poker_back`: same night, no new game set up since; a new game = the buy-in), same seat if it's free; mid-hand it asks, folds him and
  moves him when the hand ends (`TOC`); at blackjack his bet comes back, a dealt hand still counts, and in a match he's out. Voice + camera stay as they were (off stays off): table-cams `tick` gets seat OR couch, never a false in between.
  Get up = off the couch and off voice; taking a seat = off the couch, still on voice. Past three guys the couch gets a cushion each. Who's on it = Realtime presence (channel `card-couch`), nothing saved,
  no migration; a reload within 20 minutes puts you back (localStorage `pk-couch`). Pictures = `/couch/<key>.svg` (avatars-motion without the gray box). A spot has `data-seat` + `.bj-face` so table talk
  pops up over it. Demos: ?demo=couch / oncouch / couchfull / lobby.
- `src/pages/blackjack.astro` + `src/lib/blackjack.js` + `src/styles/blackjack.css` — Blackjack (/blackjack/, the Card Room's second
  table, dark like poker; a third lobby card on /poker/ links it, `data-bj`; settings BLACKJACK in league.js). Everyone at the table
  plays the dealer with PLAY chips only (owner: just for fun, nothing to do with the poker bank). Game in Supabase migration 056:
  bj_tables / bj_seats / bj_rounds / bj_hands / bj_shoes (no grants) / bj_chips (1,000 to start + stats); bj_sit, bj_leave,
  bj_bet (whole bet, 0 = take back), bj_act (hit/stand/double/split, up to 4 hands, split aces one card), bj_reload (+1,000 when
  broke; counts against you), bj_tick (clocks, like poker: every page calls it at a deadline), bj_load (hole card hidden until done;
  board net = chips + out - 1,000 x (1 + reloads)). Six decks, reshuffle at 3/4, dealer stands on soft 17, peeks with an ace/ten,
  blackjack pays 3:2. Cards come once everyone sitting has bet, or 12 s after the first bet. Logged out, ?demo (=bet/done) or before
  056 runs: the same table in the browser (`src/lib/blackjack-local.js`, mirrors the SQL; guests play basic strategy). Keep the two
  in step. Chips (owner): striped casino chips in your color (league.js CHIPS; picked with the chip button, `card_chip()` / `card_chips`,
  shared with poker later), `src/lib/card-chips.js` chipFace (from above: bet buttons, the picker) + chipStack (SVG stack from the
  side, counted in 25/10/5/1 chips so bigger bets stand taller, new chips drop in). Bets stack in front of the seat; at the end lost
  stacks slide to the dealer, a win gets the dealer's chips then slides home to the face (blackjack.js `slide()`, WAAPI). The plate's chip count holds
  the payout back until then and counts it up a chip at a time (count-up.js, same as poker). The bet bar shows the bet being built big
  on the right (`.bj-betv`, "YOUR BET" + a Rotundo number that bumps on each chip tap; owner: the small line was easy to miss); the spot's amount pill is 15px. "The chip count" board. Home banner (PokerBanner) shows "Blackjack's open" when someone sits and poker isn't
  on (`?pkbn=bj` to test).
  Tournaments (migration 062, owner Dec 2026): anyone sitting taps "Start a tournament" (bar foot) > set-up panel in the bar, laid out like
  the poker set-up (owner liked it): game list with radios, then tap-to-open rows (optRow, OPENROW, .bj-or/.bj-sg) (Tournament =
  N hands, biggest stack wins | Elimination = lowest stack out every N hands, a tie at the bottom waits a hand, a bust on a cut hand counts
  as the cut; starting chips, bets, entry fee or For fun; last picks kept in localStorage `bj-tset`). bj_tourney_open / _join / _start
  (any entrant, 2+; anyone sitting who didn't join is stood up) / _cancel (opener or commish, fees back). Tournament chips live in
  bj_tourney_players (never bj_chips; bj_take() picks the stack); every player still in plays every hand (no bet by the clock = the min
  bet, bj_try); broke or standing up = out; bj_tourney_after / _check / _end count hands, cut, place, pay. Entry fee = from the POKER
  BANK: poker_bal adds sum(prize - fee) of bj_tourney_players rows with bank (a row leaving / a cancel = refund; poker_reset clears them);
  winner takes the pot, ties split. The box under the bar (#bjTour, drawTour): sign-up (Join · $X / Leave / Start it / Call it off),
  running standings (live chips incl. bets out, "Lowest" tag, out rows faded with Cut/Busted/Left · hand N), winner card (x hides it,
  localStorage `bj-tx`). Seat plates show every entrant's tournament stack (Out when out). Knock-outs + the winner go in the feed;
  the box waits for the dealer's reveal (TV / TOUR_HOLD) so it doesn't give the hand away. blackjack-local.js runs them too (always
  for fun; guests join). Demos: ?demo=tsign / tour / twin.
  Dealer reveal (owner: "more dramatic, add them up as they're turned over"): a beat, the hole card lifts and turns (.bj-fc: back +
  face in one 3D card), each drawn card lands STEP 1150 ms apart (`deal slow`), and his total (#bjDtot, dealerTotal()) pops up to each
  new sum, "Bust" only once he's over 21 (shakes). bj_finish holds the result 5 s + 1.1 s per drawn card. ?demo=reveal (4, 2, 3, 5, 9).
  Lobby > set-up > room like poker (owner, Dec 2026: "reach in the same places for the same buttons"; blackjack.js view()/applyView(),
  `#bj[data-view]`): /blackjack/ = lobby with two doors, Play for fun (empty table = set-up screen first, else the room) and Play a
  match (set-up screen: Tournament | Elimination list + rows; an open sign-up = sit + join in one tap). ?play = the room, ?setup=fun|match
  the set-up screen (pushState, popstate works); "‹ Lobby" + For fun / Match under the subtitle ("‹ Card Table" in the lobby). Set-up
  rows: match rules, Table color (bj_look, migration 063: bj_tables.felt, poker's felts; commish any time, anyone while nobody else
  sits), Your chips. Room: stakes line under the title = what's on + Table settings (color + chips + Start a match) + chip button,
  poker's spots. Demos ?demo=lobby / setup / match. Note: data-o buttons carry data-v too, so the voice tap check skips them.
  Voice stays on (poker-voice.js): `cv-want` in localStorage (fresh 20 min, only Leave clears it) brings you back into the call by
  itself on return / a new site page / Realtime reconnect; coming back also restarts a dead mic or failed link; if the browser
  won't give the mic back, state.lost shows "Rejoin voice".
  Voice (owner: "can voice work in blackjack, and switch games as a group without losing the chat?"): ONE Card Table call for both
  tables, `src/lib/card-voice.js` around poker-voice.js (channel poker-voice-card). The page you joined from holds it
  (window.S4CardVoice); both pages set S4Keep while you're in voice or sitting, so going to the other table opens it in the keep-playing
  frame and a page in the frame drives the call on the page under it (window.parent.S4CardVoice). Blackjack strip #bjVoice (Join voice /
  Mute / hang up, faces with a mint ring while talking, seats get .vt). Keep pill: "Voice on · Poker" / "Voice on · Blackjack". ?demo=voice.
  Streaks (owner, Dec 2026: "I don't know if I've won 4 or 5 hands in a row"; migration 081): a small pill beside the bar's title ("Your turn", "Place your bet", ...)
  the whole time you sit, W5 (mint) / L3 (loss red); owner: small, not a big "4 wins in a row" pill; `S.streak` = signed run from bj_load; a push doesn't break it, a split = two hands, in a match only
  that match's hands (`bj_match_run`). The chip count has Streak now (W4 / L2) | Best streak | Worst streak (`bj_chips.loss_streak`, `worst_streak`, filled
  from every old hand); phones: a line under each name. Pill + board wait for the dealer's reveal (`revealDelay`). `?demo=cold` = a losing run.
  The slouch couch is here too (owner, Dec 2026; `BLACKJACK.couch` in league.js, on:false = gone): the same `slouch-couch.js` as poker, each table its own couch and watching its own game. One presence channel for both
  (`card-couch`, each man's `tbl` says which; none = poker), so you're on one couch at a time, the last one you hopped on; the voice call is the shared one. It stands on the half table's straight edge, over the left end, names beside it (phones: a strip), and the bar has the voice buttons for the couch too.
  Get up hangs up only if the couch put you on voice. Demos ?demo=couch / oncouch / couchfull / lobby.
  Quick taps (owner, Dec 2026: a double tap on the 100 chip zoomed the page): `touch-action:manipulation` on .bj and .pk, so every tap counts as a bet; pinching still zooms.
  Set-up opens only when tapped (owner, Dec 2026: it kept popping up on its own): a quick second tap on Hit / Stand landed on Start a match, which slid up
  under the finger as the bar got shorter. Now that button shows only between hands, and the buttons under the bar take no taps for 1.2 s after they move
  (`footGuard`, leave-table.js). Sitting down no longer opens the chip picker (no pick = a color from the key).
  Practice table (blackjack-local.js `act`): a guest who hits and can still take a card gets his next move from `next()` (the hand froze there, Dec 2026).
  `card_chip(c)` takes no table id: blackjack.js `call()` adds one, so the color never saved from there (Dec 2026); it goes straight through sb.rpc.
  Phones (owner, Dec 2026, iPhone Pro Max: the table was too long to see with the betting box): the table is 372px tall, 452px (`.full`, set in `place()`) only when two guys sit on the same side,
  so table + chat + the whole box fit one 430x840 screen; the end seats sit lower on the short one so the dealer's cards stay clear. Check with ?demo=bet / done / reveal / full.
  Turn clock (owner, Dec 2026: off by default, on / off in the settings; migration 098 `bj_clock`): Off | 30 sec | 90 sec in the set-up + Table settings (commish any time, anyone while nobody else sits), 86400 = off like poker's NOCLOCK.
  Off = no ring, no countdown; a man off the page 2 minutes on his turn stands by himself (`bj_gone_stand()`, pg_cron). The betting clock (cards 12 s after the first bet) is separate and always on.
- The poker table's look (owner's list + mock-up, Dec 2026; `src/styles/poker-table.css`, loaded after poker.css; `seatHtml` / `spot` / `unclash` in poker.js; it replaces older notes here
  about white plates, move tags over the faces, mint turn rings and the bet pill): deep green felt (POKER.felts, both tables), faint logo. Seats ride the
  rail itself, evenly spaced (`railPath` + `spot`, px). Nameplates are solid #292929: name gray, balance white + bigger, then the move under a thin rule (word only, the chips say the amount;
  FOLDED stays, the rest clear with the next street). Gold ring = whose turn it is and nothing else on a face; thin mint ring = in the hand; out / folded / away = duller colors, NEVER opacity (the rail showed
  through). Empty seats: small gray dashed circles, + and SIT only when you can sit, big tap area. Pot = TOTAL POT + the number, no box, no chips. Card backs sit behind the face on the side toward the middle;
  the dealer's gold D is on the other side. Bets = chip stack + white amount, straight in from the player, moved only as far as needed to touch nothing. `?demo=full` = all ten seats.
  Your cards never crowd the board (owner, Dec 2026): from 600px your own seat sits 18px further out over the rail (`spot`) and the table is deeper on an upright iPad (1.8/1 up to 1100px wide = the 13-inch iPad, 1.53/1 up to 1000px);
  the gap under the community cards is 29px or more on every screen, and your own bet sits beside your cards, never in that gap (`keep` in `unclash`). The 13-inch iPad upright is 1032px wide, so check that size too.
- Blackjack wears the poker table's look (owner, Dec 2026: "consistency between those two sections"): the page is `.bj.pk` and loads poker.css + poker-table.css + poker-top.css, so rail, felt, seats, nameplates,
  gold turn ring, bets, the button row and voice in the bar are poker's own (a change there shows on both; it replaces older blackjack notes about white plates and the voice strip for seated players).
  `src/styles/blackjack-table.css` = only what poker lacks: the dealer's hand at the top (DEALER + his number big, like TOTAL POT) and open cards with totals. blackjack.js `spot()` = 5 seats along the near side, `place()` = cards then the bet
  toward the middle (end seats sideways; stage under 800px = the bet under the cards), `said()` = the plate's last line (Hit / Stand / Double / Bust, then Won N / Lost N). Every plate shows his chips (from the chip count). For fun | Match switch at the top. `?demo=full` = every seat, splits.
  The shape stays his own half table (owner, Dec 2026: he liked it; match the style and where things are, not the shape): straight on the dealer's side, round on the players'. `.bj .pk-rail` in blackjack-table.css has the
  radius and `spot()` walks along that edge: change both together. Under the table everything sits where poker has it: the newest move on one line (`.pk-feed`), the chat box, your moves + voice, who's on voice, the older moves (`#bjLog`, `.pk-log`).
- The top of both card tables (owner, Dec 2026: too many buttons up there, above all on phones; `src/lib/table-options.js`, `src/styles/poker-top.css`, `drawStakes` / `drawPlan` in poker.js, `drawStakes` in blackjack.js): title (one line on phones
  in poker's room), one line about the game (a coming "Next game" sits at its right end), then only two buttons: Lobby left, Options right. Options opens a few equal tiles under the row: Invite, Schedule, Bank, Your chips, Table settings
  (Practice: Add one / Remove one / Start over; phones + seated: Hop on the couch while the couch is empty). A tile opens its panel under the tiles, one at a time (`onePanel`). Something new for the table goes in there, never a third button in the row. Match | Practice and For fun | Match aren't at the table (lobby + set-up). Notes above about round buttons / links in the stakes line = these tiles.
  A poker night stops showing (table + home bar) once someone sits down after its start, or 15 minutes past it with nobody there (`src/lib/poker-night.js`); in the room it never shows for the night being played.
- Your cards on the poker table (owner, Dec 2026: in the box they felt cut off from the game; `drawMine` in poker.js, `#pkMine` in the stage): they lie on
  the felt in front of your face, bigger than everyone's but clear of the guys either side (owner: the first size crowded them), with the hand name (phones: on their top edge); the box under the table holds only moves + voice + Leave
  table. Omaha / Draw fan them, in Draw you tap them there to toss. `unclash()` keeps chips off them; the felt logo hides while you hold cards, and so do they while the
  result box is up. Demos ?demo=mybet / folded / omahabet (fullest table).
- Match or practice (owner, Dec 2026: the slider at the top was easy to miss while setting up): the lobby's poker door has two buttons, Play / Join the match and Practice, and the set-up screen opens with it as the first choice, two big cards
  (`wayHtml` in poker.js, the same `.pk-way` cards in blackjack's `setupScreen`: For fun | Match; end of `poker-top.css`). There is no switch at the table anymore. He did NOT want signs or colors on the table telling them apart.
- Leaving the card table (owner, Dec 2026: guys missed "Stand up" and closed the page; `src/lib/leave-table.js` + `src/styles/leave-table.css`, both games):
  the bar's foot (`.lt-foot`; its CSS says `div.lt-foot button` so `.bj button{font:inherit}` can't take its Rotundo away) always shows a "Leave table" pill with a door while you sit, your turn or not (beside Sit out / I'm back in poker, Start a match in
  blackjack). It opens a sheet saying what happens to your hand / chips (`leaveSheet`, `askLeave()`); then back to the lobby + "You left the table. $X is back in your
  bank." Tapping Lobby while seated asks too ("Done playing?" Keep my seat | Leave table). On other pages the "At the poker table" pill has Leave table as well
  (`S4Keep.leave`, song-player.js; asks once in the pill). A foot button that just moved ignores taps for 1.2 s (`footGuard`). Say "Leave table", never "Stand up".
- The box under the table (blackjack redraws it with patchHtml, so the clock never swaps a button out from under a tap; owner, Dec 2026: buttons sat right on the lines and voice floated off to the side; `footHtml` in leave-table.js, both games): the moves alone, centered; a line; then ONE bottom row:
  Sit out / Start a match / Leave table at the left, voice (+ video) at the right (`.pk-vc`). Phones: voice on its own full-width row, the ways out under it. The same room above and below the line and at the
  box's edge: 20px, phones 16. All 44px tall, 8px apart. No round mic in the corner anymore, no "Tap to talk" line; who's on = the On voice box. (Replaces older notes here about the right column / the corner mic.)
- Table talk = the ONE chat at the tables (owner, Dec 2026: two places to type was confusing; `src/lib/table-talk.js` + `src/components/TableTalk.astro` + `src/styles/table-talk.css`,
  settings TABLE_TALK in league.js, on:false = gone): under the move feed on the live poker + blackjack tables (watchers too; not in Practice or logged out) sits the chat icon with the unread count (opens the full chat;
  the corner chat button is hidden while this box is up, still there in the lobby), the last few messages (3, phones 2; the page scrolls along when the box grows, so nothing moves; the last `hours`, tap = the full chat) and a "Chat with the table" box.
  Alone at the table = no box (owner, Dec 2026: nobody to talk to, and it was in the way of the buttons): it shows while someone else is in a seat, on the couch, or has that table open (`table` in chat.js's online presence,
  `S4CardLog.room()`), or wrote there in the last 10 minutes; gone 20 s after the last one leaves, never mid-sentence; the page scrolls by its height so the buttons stay under the thumb. Computer players don't count. `/blackjack/?demo=alone`.
  Every message shows in full (owner, Dec 2026: Graham's was cut off with "..."): lines wrap, the box grows with them, then scrolls inside from the newest; the pop-ups are never cut either, a long one is wider and stays up longer
  (phones: your own long one doesn't pop up on your own screen, it covered your cards).
  Phones: the messages go over the box, and the full chat's X reads "Back to table". What someone says also pops up by his face for `secs` (longer lines longer), at a seat or on the slouch couch, yours in mint,
  placed where it covers no cards or chips; someone with no face at the table only shows in the last few messages (his old corner box covered the move feed).
  Everything goes in that table's side of the Card Table chat (Poker | Blackjack switch, see chat), and what's typed in the chat panel on that side pops up at the table too, only at its own table
  (`chat_messages.at_table`, migration 073, is no longer used). One that popped up in front of you doesn't count as unread. chat.js does the sending (`window.S4CardSay`), fires 's4-card-msg' + 's4-card-log',
  and hands over the messages, the unread count and the way in (`window.S4CardLog`). `?demo=talk` on both pages.
- Chat on The Stoop, washers + beer pong (owner, Dec 2026: "like it is in the card table"): the same table talk box (`table-talk.js`, `<TableTalk words hours />`) under the yard and under an ONLINE match, never Solo / Play here.
  One room each, like poker + blackjack (migration 104): 'stoop', 'stoop:washers', 'stoop:pong'; on those three pages the chat's middle tab reads The Stoop with Yard | Washers | Beer Pong inside (`YARD` in Chat.astro, `IN_YARD` in chat.js).
  The Stoop: words pop up by his seat (slid out of sight = at that edge with his name); the box only shows with somebody else around. A match: by his face in the score bar (so the man by the box / across the table keeps his own lines), the box is
  always up and keeps the last messages `TABLE_TALK.matchHours`, since the other man may read it later. The page doesn't scroll along when it grows (`still`), except while you type. Light look = the `.ws` rules in table-talk.css.
  The corner chat button hides only while the box is really up (alone at a table it comes back). `?demo=talk` on all three.
- Message boxes grow as you type (owner, Dec 2026: on one line you lose what you wrote; `src/lib/grow-box.js`): `<textarea rows="1" data-grow>` + import it, `grow(el)` after changing the text from code. Used by the table chat,
  Rock Paper Scissors match chat, Draft Weekend house comments, Press Room comments; the live chat (`growIn`), podcast and Updates comments grow their own way. Never a one-line <input> for a message.
- `src/pages/stoop.astro` + `src/lib/stoop.js` + `src/lib/stoop-art.js` + `src/lib/game-tracker.js` + `src/styles/stoop.css` (prefix `yd-`) — The Stoop (/stoop/; owner, Dec 2026; STOOP in league.js, on:false = gone;
  the name isn't settled, change it there + pages.js + the share picture): a place to just hang out in front of the guys' old college house. His drawing (`src/components/stoop-art/house-original.png`) made deeper with a walk + a 440 on the red door by
  `scripts/stoop-house.cjs` -> `house.webp`. A short front yard, furniture right up against the bushes (owner: it was really short). From his real photo of them out there: the pink recliner, the guitar on a stand + empties by the steps,
  WE ARE PENN ST on a sheet in the window, two parking meters on the sidewalk (those are in the picture, stoop-house.cjs), the dark oval table with the TV, a 2-liter + shot glasses. Plus the slouch couch, lawn chairs, beer cans, all placed in picture pixels; the yard slides left / right, chairs show up as more guys sit (12 seats), the arrows count who's off screen. Members only.
  Who's sitting = Realtime presence (channel `stoop`), nothing saved, no migration; a reload puts you back. Voice + video are the card tables' own parts (`stoopVoice` in card-voice.js, room `stoop`); joining one call leaves the other.
  The TV shows ONE game for everybody (anyone changes it): `game-tracker.js` reads ESPN's public scoreboard straight from each browser (college football, NFL, college basketball, NBA, NHL, MLB; every STOOP.liveS); the box under the yard opens the tracker. Not in the sandbox's allowed hosts by default.
  New Year's Eve (owner, Dec 2026; `STOOP.newYear`): all of December 31 the TV counts down to midnight Eastern while no game is on (or the game is over), then says Happy New Year until noon. Every year by itself. Look: `/stoop/?demo=empty&ny=<seconds to go>`.
  Fireworks at midnight (owner, Dec 2026; `src/lib/fireworks.js`, `STOOP.newYear.fireworks`, null = none): 2027 in sparks, a 3 minute show with a finale, then one now and then until 1 AM, whatever is on the TV. In front of the house (the picture has almost no sky on a
  computer), behind the furniture + the guys, no sound. Then a Fireworks button in the picture's corner (owner) replays a 35 second one on your own screen for 72 hours (it goes dark for it in the daytime). Look: `/stoop/?demo=full&night=1&ny=5`.
  Home page bar (owner: like the Card Table's): "Garrett's on The Stoop · Take a seat", drawn by poker-banner.js `drawStoop()`, which only listens to the presence. Its x = gone 2 hours for the guys out there, back at once when somebody else sits down (owner, Jan 2027: it hid all day). `/?pkbn=stoop` / `stoop1`. Demos: `/stoop/?demo` (=full / game / empty / out).
  Menu icon = the front door close up with 440 on it, a stone arch and two steps (owner, Dec 2026; the armchair before it is in commit 563e7ed).
  Right side (owner, Dec 2026, from his second drawing): the navy car, the hoop, the side street + its sidewalk = `stoop-art/street.png`, see-through where the house is, colors matched to ours; `street` in stoop-house.cjs carries the lines on down our deeper lawn.
  The drawing's black lines are thinner than he sent them (owner, Dec 2026: the bushes, then the house, were much heavier than the furniture; not too thin): `python3 scripts/stoop-lines.py` (`HK` = house, `BK` = bushes) first, then stoop-house.cjs. Both pictures.
  Only in the Stoop's picture; the washers game keeps the old right side (it repeats that part on wide screens).
  The far-right lawn chair (x4) sits out front on the grass by the sidewalk, not in the street (owner); its neighbor's tag stays clear of his face.
  The league's skull flag hangs out of the top window, down to just over the door (owner, Dec 2026: "our signature look"; in the picture, stoop-house.cjs), and so are the few
  shingle lines on the roof (`shingles`, only where the drawing is roof gray). Thin see-through shadows give it depth (owner, Dec 2026: really subtle, light from the upper left, so they fall right + down; `shade`): flag, windows, under the gutters, the door set back in its arch.
  The champ's chair (owner, Dec 2026): the pink recliner by the trophy (`cupArt`, his black trophy simplified) is only for the reigning champion = the newest finished season in seasons.json, so it changes hands by itself. Anybody else who taps it gets
  a bubble ("You're not the champ. That's Greg's chair.", `NOS`) and stays where he is; the champ's Grab a seat goes there first. `STOOP.champChair` false = anybody's chair, no trophy. A washers box on each side of the TV, the same distance from the door,
  one navy, one white with a silver Folgers can in the middle, like theirs (owner)
  (`washersArt`, `WASHAT`): a tap opens the washers game (/washers/) once `WASHERS.on` is in league.js; without it they just sit there.
  The yard's radio (owner, Dec 2026: late 90s / early 2000s, more alt + pop rock than rap, some country, no YouTube video, nothing to upload; `src/lib/yard-radio.js` + `src/styles/yard-radio.css`, stations =
  YARD_RADIO in league.js, on:false = gone): real internet radio played in one <audio>. One radio for everybody (owner, Dec 2026; a try-out, he may want it back the way it was): one guy sitting turns it on = it comes on for everyone
  sitting, same station (presence `fm`, the newest pick wins; `hear`). Off is only for yourself (`QUIET`) until you turn it on or get up. A browser that won't start it = the strip turns mint, "Tap to hear the radio". It dips while somebody on
  voice talks (`duck`; not on iPhone / iPad, a page can't set the volume there, no slider either). It keeps playing over washers or any page opened from the yard; the pill there has a music note = on / off (`S4Keep.sound`).
  The boombox in washers + beer pong (owner, Jan 2027: music when you're in there by yourself; `src/components/YardBoom.astro` + `src/lib/yard-boom.js` + `src/styles/yard-boom.css`): a tap on it = music on / off, the radio strip under the yard = stations + volume (on a game's
  front page only while it plays). Same stations everywhere (80s pop took 2000s pop punk's place). Opened over the Stoop it's the Stoop's own radio drawn there too (`S4Yard.radio`, `mount()` in yard-radio.js), so one turns it on for everybody and there are never two; else it's that page's own. The box is drawn on
  the canvas (`F.boom()`, `BOOM` in each game's field file = where it stands), only the notes + the tap area lie over it. The art (`boomArt`, stoop-art.js, all three yards) = a simple version of the one he drew for the podcast page.
  In washers it's really there (owner, Jan 2027: a washer went right through it): `BOOMBOX` in washers-core.js = where it stands + how solid, a washer hops over it or comes back off it with a low plastic knock, never stays on top, and one behind it is hidden by it (`hid` in washers-field.js).
  The TV's words are measured to fit the glass (`screenHtml`): team names when they fit, else the short ones, both teams one size. A station that doesn't answer plays its `next` address. Team songs, 440 Radio and the podcast stop it, and it stops them. The washers game can use the same file (how: its top lines).
  One call for the yard (owner, Jan 2027: "I want it to feel like you never really left the stoop"): going to washers or beer pong from the Stoop keeps your seat, voice AND camera, and the guys who aren't playing ride along down the left side of the
  game (`side()` in washers-call.js, `.ws-rail`: everybody on the call, on camera or sitting out there; a row above the call's buttons on the game's front page). The page underneath holds it all: `S4StoopVoice` + `S4Cams.stoop` (table-cams.js
  `keeper()` = one camera + one set of pictures per room, every page on top is just another viewer: `viewer()` in table-video.js; `YARD` = the pages that keep the camera, any other page still stops it). `S4Keep.nest` (song-player.js `frames()`); never the Stoop over the Stoop (`twin`, and Back after the frame closed opens that page again; owner, Jan 2027: two pills): a Stoop that is itself
  in the keep-playing frame (opened over the poker table or a song) opens the game in a second frame, or the call would go with it. `html[data-over]` = which page is on top. Not the Card Table (owner).
  Washer / cup over a guy's head = he's in a game (presence `game`, `S4Yard.playing()`, `.yd-gm`). Walking over: `walk()` in stoop.js zooms the yard in on the spot while the game loads and fades in, out again coming back.
  Washers opened from the Stoop has the Stoop's sky (`src/lib/yard-night.js`; `/washers/?night=1` to look); by itself it's day. Demos: `/stoop/?demo=playing`, `/washers/?demo=call`, `/pong/?demo=call`.
  Heat (owner, Jan 2027: his phone got warm): the moving avatars were nearly all of the page's work, so they take turns (`src/lib/take-turns.js`: one at a time, two on a computer, the rest hold `/couch/<key>-still.svg`), nothing in the yard moves while a game covers it,
  and beer pong redraws far less while you wait to shoot. A new thing that moves out there: keep it off when it can't be seen.
  The waiting room for poker (owner, Dec 2026; `src/lib/stoop-wait.js`, the strip under the yard): "Poker at 8:00, starts in 12 min" + who's in (only from 12 hours before), Open the table in the last 10 minutes, then Head to the table for everybody once
  somebody sits. `toTable()` gets him up, stops the radio and carries his voice over to the card table's call. "Wait on the Stoop" buttons: poker's bar while you're alone at the table (your seat stays), the Poker night card and the home bar in the last hour.
  Washers from the yard (owner, Dec 2026: a way in, not just decoration; `src/lib/stoop-washers.js`, only with `WASHERS.on`): a tap on a washers box or the "Play washers" button = the guys out there to challenge, or play by yourself. A challenge goes over the
  `stoop` channel (60 seconds, Not now | Play), then both open the match in the frame, so seat + voice stay. Everyone in the yard sees the score (strip + on the box) and Watch the match. The match itself = `washers-live.js` (the washers game's file).
  Night (owner, Dec 2026: dark after sunset, day in the daytime, no string lights: he had them taken out, the lit windows + the dark sky do it; `STOOP.night`, on:false = always day): goes by the sun at the old house (State College), the same for everybody,
  fading over about 25 minutes. `ydSun` / `ydSky` = a small script in stoop.astro that runs before the picture loads, `src/lib/stoop-night.js` keeps it going. The picture = `stoop-art/house-night.webp`, made from house.webp by
  `python3 scripts/stoop-night.py` (moonlight + the glow of the lit windows on the walls and lawn), so run it after stoop-house.cjs. The furniture goes a step darker (CSS); the guys never do (owner), nor the name tags + the TV. Look: `?demo&night=1` / `0` / `.5`.
  Window lights (owner, Dec 2026): at night a tap on a lit window turns only that light off, glow on the wall + lawn included; a tap again = back on. The upstairs right one is lit too (owner), only the one over the flag stays dark. Own screen only, all on again on a reload. The script above also writes the pictures for it
  (`off-<n>.webp` = the glow, `dark-<n>.webp` = the glass, `windows.json` = the tap areas); `stoop-night.js` does the taps.
  The moon (owner, Dec 2026) is in its real shape every night: `moonAt()` in stoop-night.js works it out, no service. Drawn by the page, not in the picture: top of the sky on phones, on the right on iPad + desktop (the top of the picture is cut off there). Look: `?demo&night=1&moon=.5`
  (0 new, .25 half, .5 full, .75 the other half).
  The two parking meters aren't in the house picture: `meterArt` in stoop-art.js, drawn in front of the furniture (owner). The bar under the yard (`drawBar`; owner, Dec 2026): who's here + Invite / Get up on top, then ONE row of equal buttons,
  each with a mint icon (`GICON`): Play washers, Play beer pong, then the call's. Where five don't fit the games drop the word "Play"; phones = games, call, Invite / Get up in rows of their own.
  Demos: `/stoop/?demo=radio` / `wait` / `table` / `challenge` / `asked` / `washers` / `washed`.
- `src/pages/rpo.astro` + `src/lib/run-or-pass.js` + `src/styles/run-or-pass.css` (prefix `rp-`) — RPO, the run or pass game (/rpo/; owner, Dec 2026; name = RUN_OR_PASS.name in league.js,
  its menu tile kept apart from RPS). A real NFL game play by play on a drawn field; you call run or pass before each snap. Three ways to play, one tab each (owner, Dec 2026; tab = `rop_plays.part`),
  with how many plays + how long it takes under each name (`RUN_OR_PASS.long`): Full Game (`f`, `#full`, ~130 calls) | 5 Drives (`d`, the tab it opens on, ~33 calls) | Perfect 10 (`p`, `#drive`). 5 Drives has the Game of the Week on top
  (the same five picked drives for everyone, one try, no clock, changes Tuesday 6:30 AM ET; This week + season Standings = every weekly score added up), then any old game. Old games in 5 Drives and in Full Game have a leaderboard each,
  ranked by average after `freeMin` games. A game counts once, the first time through, whichever way (one row per member per game); in the other tab it reads Played and is just for fun. The old 2nd half (`h`) / Last 5 (`l`)
  choices are gone; ones already saved count in Full Game. This week's game and the ones to come stay off both lists until their week is over. Teams are shown (owner: no guess-the-game); no play clock (owner).
  Score = % right on passes and % right on runs, averaged (always pass = 50), + how each drive ends (TD 3, FG 5, none 2) + 1 per right call on a roll (max 10). All of it is worked
  out from the saved calls by `src/lib/run-or-pass-score.js` + the answer key, so a scoring change re-scores old games with no migration. Run = orange, pass = blue; mint / loss red = right / wrong only. Each play in the look-back rows = one pill (`played()`; owner, Dec 2026): the word = what the play really was, a small check or X in a white circle inside it on the right (no mint / red there: too many colors); orange / blue = you called it, gray = you missed it.
  Saved after every call: device (localStorage `rop-plays:<key>`) + `rop_plays` through `rop_save()` (migration 082: calls can only be added, a finished game is locked, a week's game
  finished late turns into an old game). Logged out = old games + Perfect 10 only, on the device. Field = `src/lib/run-or-pass-field.js` (canvas). Menu icon = the owner's play diagram (Dec 2026); the ball on the field = his football from the Power Lines bar.
  Games: ids in `scripts/run-or-pass-games.json` (weekly = in order, one each Tuesday from RUN_OR_PASS.first, 26 of them; free), then `python3 scripts/run-or-pass-games.py [id]` (nflverse, needs pandas)
  writes `public/run-or-pass/<id>.json` + key.json + `src/data/run-or-pass-games.json`. Seasons from 2001 on (no computer odds before). Never reorder weeks already played. No computer opponent anywhere (owner, Dec 2026): the end page just gives your score and stats, next to the best member score when there is one. No Patriots game is ever the Game of the Week (owner); they're only in the old games. New season's standings = a line in `seasons`.
  Perfect 10 (owner, Dec 2026; RUN_OR_PASS.perfect, on:false = gone): one random 10-play touchdown drive, try to get all 10 calls right (~2 minutes). The 10th play is always the touchdown: after his run or
  pass he picks who scores it from four names, +1 bonus = the Scorers column, breaks ties, never makes a 9 a perfect 10. Names = two runners + two receivers from that game whatever the play was; the QB counts as a runner (owner), so he's on about
  1 list in 4 and scored on about a third of those. No guessing how the drive ends. Each drive once per member, a half-done one comes back first, then a new random one. The 499 drives (`public/run-or-pass/drives/`, `drives.json` = names +
  answers, `t` = the scorer) come from games never in the Game of the Week / old games lists, so nothing is given away; seasons 2001-2025 (no pass odds before); no Patriots; 3+ runs and 3+ passes, two surprises at most.
  About 2,500 such drives exist. More: `python3 scripts/run-or-pass-games.py drives 800` (keeps the ones there; ~80 s; add a game to the lists only if no drive comes from it). Saved in `rop_plays` as part 'p', drives = 'A'-'D' (migration 086).
  Hall of Fame (owner, Dec 2026: a perfect 10 is really hard, so whoever calls one is recognized): gold box over the Perfect 10 leaderboard (`hall()`), a card per perfect 10 for good: happy face, name, the drive, the day, a star if he
  named the scorer too, "First ever" on the first. Worked out from `rop_plays`, nothing extra saved; his end page says he's in.
  Theme music (owner, Dec 2026: "90s Nintendo style"; RUN_OR_PASS.music, on:false = gone): our own tunes written as notes in `src/lib/run-or-pass-music.js` and worked out in the browser, no
  sound files. One tune per tab (`music.tunes`): Full Game = Chalk Talk (quieter, it's long), 5 Drives = Kickoff, Perfect 10 = Two-Minute Drill. The sound effects are 8-bit too (owner; `SOUNDS` in the same file). Plays only while a game is being played, loops, steps back for touchdowns, stops for a team song / the radio / the podcast. Music and sound effects = two buttons on the crowd (top right of the field, `.rp-snd`),
  one switch for all three tunes, each remembered per device (`rop-mus`, `rop-snd`). Clips to listen to: `node scripts/run-or-pass-music.mjs <folder>`.
  The real game's week + date stay up under the score the whole time you play (`#rpDay`; owner, Dec 2026: so the guys know it's a real game; `day` in the game lists, from the nflverse schedule).
  `?demo` = made-up scores, nothing saved.
- `src/pages/alma-mater.astro` + `src/lib/alma-mater.js` (page) + `src/lib/alma-mater-core.js` (school search, choices, score, no page) + `src/styles/alma-mater.css`
  (prefix `am-`) — Alma Mater (/alma-mater/; owner, Dec 2026; ALMA_MATER in league.js): ten NFL players, say what college each went to. Colleges show as he types, from the
  first letter, the ones with the most NFL players on top (O = Ohio State, Oklahoma, ...; owner: nobody types the whole name), he taps his; the box has a magnifying glass on the left and an arrow on the right (= Enter; gray until he types); `guess()` catches misspellings. No microphone (owner, Dec 2026: taken out,
  phones hardly heard him; don't bring it back). Plain spellings only (Hawaii, never Hawai'i): `NAMES` in scripts/alma-mater.py; a renamed school also needs a line in `OLD` in core so saved answers still count = 2 points;
  "Show me 4 choices" = 1 point, no going back to typing on that player. The three wrong ones are comparable (owner, Dec 2026): his school's own conference, else the same level (`LEVELS`, `PEERS` in core), never a small college beside a big one. Wrong = 0. Any college he attended counts. No clock.
  This week's 10 = the same for everybody, one try, members only, changes Tuesday 6:30 AM ET, adds up in Standings; Random 10 = as many rounds as you want (3 easy, 4 middle, 3 hard,
  nobody twice until he has had them all, never someone from this week's or a coming week's ten), ranked by average after `freeMin`; logged out = Random only, on the device.
  Saved after every answer: device (localStorage `alma-rounds:<key>`) + `alma_rounds` through `alma_save()` (migration 087: answers only added, one weekly try on any device). Rows hold
  the player ids + answers ('T:' typed / 'C:' choice), the score is worked out in core, so a fix re-scores old rounds.
  Players: `python3 scripts/alma-mater.py` (nflverse, needs pandas; who gets in = fame against ERAS, the further back the bigger the name) writes `src/data/alma-mater.json`; run it once a season
  for rookies + new teams. It keeps the weekly lists already in the file (26 to start; after them the week's ten is drawn from everybody). Card picture = the 440-data NFL player drawing when
  there is one in that team's uniform, else the back of a drawn jersey (team color, last name straight across the shoulders over the number, all one height; `fitBack` narrows the letters of a long one; owner, Dec 2026: no arch, long names came out tiny). Icon = the TD Syndicate icon's football lying flat, wearing the graduation cap (pulled well down over the ball, owner), centered in the tile; ball lines as thick as the cap's gray ones (owner, Dec 2026: no question mark).
  `?demo` = made-up scores, nothing saved.
- `src/pages/washers.astro` + `src/lib/washers.js` (page) + `washers-core.js` (flight + rules) + `washers-field.js` (canvas) + `washers-sound.js` + `src/styles/washers.css` (prefix `ws-`) — Washers
  (/washers/; owner, Dec 2026; WASHERS in league.js, on:false = gone): the guys' yard game. Toss a washer at a wooden box with a silver Folgers can in the middle: 1 in the box, 3 in the can. iPhone first.
  The yard = the owner's house picture (cropped from the Stoop's); you stand on the front sidewalk, the boxes (one navy, one white, Penn State) sit in the grass. On wide screens only the trees repeat, never the house (its sign read backwards).
  One way to toss: the flick (speed + direction of the finger's last 80 ms; the two-tap meter was tried and taken out, owner, Dec 2026).
  The washer goes the way the finger pushed, from wherever he let go (`flick()`; owner, Jan 2027: held to the left and pushed right, it flew left); `toss()` = aimed at the can, only for the computer.
  Washers in the can lie down in it, in its shade, partly behind its front (`inCan()`, `DEEP` in washers-field.js; owner, Jan 2027: they looked like they floated at the top).
  Scrolling (owner, Jan 2027: on his iPad the page wouldn't move from the picture; washers + beer pong, `src/lib/flick-grab.js`): only a finger that starts on or close to the washer / ball throws, or anywhere on the beer pong table (`F.onTable`, owner: the table holds still, left and right of it scrolls); anywhere else on the picture scrolls, and all of it while it isn't your throw. Never `touch-action:none` on the canvas.
  Call it off asks in words first (Keep it | Call it off) and says when it's done (owner, Jan 2027: "Tap again" on the button looked like nothing happened).
  Washers tumble (owner, Dec 2026: they landed too flat): each hit kicks it to a side and rolls it over (`bounce` in `fly()`), out of a random row seeded by the toss's own numbers, so every phone sees the same bounce. It turns over a few times in the
  can but never hops out of it. Box = his trophy shelves' wood grain (`washers-art/grain.webp`, dyed per board) + lines down the two back corners.
  `washers-art/house.webp` = the Stoop's house with nothing under it, made by `scripts/stoop-house.cjs`; the lawn + the straight front walk are drawn by washers-field.js,
  then the guitar on its stand + the empties go over the walk (`props.webp`, same script). The script paints out the drawing's own bit of walk under the steps, so both pictures' walk edges run clean up to the bottom step.
  `src/lib/washers-live.js` = matches going on right now for other pages (`liveMatches(cb)`, `startMatch(key)`): the Stoop shows the score in the yard and challenges from there. `/washers/#m-<id>` = play it, or watch it if you aren't in it.
  The house sits right behind the box (owner: too much green space); a toss that's long lands in its bushes (`WALL`).
  The way in = ONE front page for washers + beer pong (owner, Jan 2027: same words, same steps, no page after page; `src/lib/yard-lobby.js` + `src/styles/yard-lobby.css`, change it once): two big buttons, Play the computer | Challenge a league mate
  (washers has a third, Toss 10: ten washers, best game on its leaderboard), a small link = Pass one phone around, then a game he left, his matches, matches to watch, the records, Finished. No tabs. A button opens a box right there: 1 on 1 | 2 on 2 (opens on
  1 on 1, then whatever he picked last), the line-up (mint = your side, orange = theirs), all 12 faces to tap, cups (pong), Easy / Good / Tough, one big button that says what's missing. While the box is open the "Back to the Stoop" pill hides (it covered Play on phones; `boxUp` in song-player.js). Addresses #cpu / #challenge / #phone (+ `?vs=2`) open the box, old ones still work (`OLD`).
  The Stoop's box for both games: tap a guy out there = 1 on 1 right now, then the same two buttons. Against the computer everybody throws his four in a row, the computer too (owner, Dec 2026).
  Rules (owner): 1 on 1 or 2 on 2, four washers each a round, everything in the box counts for both sides, first to 21 and it's capped there: nothing past 21 counts and he stops tossing (owner, Dec 2026; "match whatever he got" was tried first).
  The other side then ALWAYS gets four washers of its own to reach 21 too (owner, Dec 2026; migration 102), over as soon as it can't. Both at 21 = overtime from 0-0, first to 7, whoever got to 21 first tosses first. 2 on 2 = one man from each side, then their partners toss back at the other box. Second to toss goes first next round.
  One function for all of it: `tally()` in washers-core.js = `washer_state()` in SQL; change both. Migration 100: `washer_rounds`, `washer_matches` (a + a2 vs b + b2, `winner` = the side), `washer_toss` and friends. A toss saves
  its numbers and `fly()` works out the same flight on every phone, so don't change the flight without thinking of saved tosses. Bell notices kind 'washers' (bell only), 5-day reminder, 7-day forfeit.
  Sounds are made in the browser (owner: ONLY the can is high-pitched, a loud metal dink + a rattle when washers are already in it; wood = a flat low knock, grass = a soft quiet thud); clips: `node scripts/washers-sounds.mjs <folder>`. `?demo` / `?demo=match` = made-up scores.
  Whoever stands by the box reacts (owner, Dec 2026; he zooms with the yard: `follow()` runs in every frame of the picture's move, in and out, and only scales him): a smirk for a miss, a straight face for one in the box, a frown for the can, no hopping. Faces = `/faces/yard/<key>-<smile|flat|frown>.svg` (`src/pages/faces/yard/`:
  smile = the won avatar; straight face + frown = his Press Room drawing with the owner's mouth-1 / mouth-8, whose moustache arches with the frown (owner, Dec 2026: a moustache cut for a smile looked weird over a frown), placed exactly over his moving avatar by `PLACE`;
  the six with no Press Room drawing = the lost avatar with the same mouths, and `TASH` bends the moustache for the frown. A new drawing in press-art/ = a line in `PLACE`. A smile is always one of his own (owner, Dec 2026: never a made-up one): the happy avatar's held still, Graham's = his Press Room smile, `SMIRK` The build warns if a drawing changed). What he says = `src/data/washers-lines.js`: about 320 lines, half for anybody, half personal out of the years of updates (BY = his own words,
  AT = said to that man, VS = rivals; LEFT = Stork's yard, the first left miss of every game). In the can = a "tinker" (the guys' word; it's on the pop-up too). `lineFor()` works the line out from the game's own tosses, so everybody watching sees the same one and nothing repeats. Nothing that goes out of date, nothing private.
  Voice + video (owner, Dec 2026: "could we still get our face in there?", bubbles kept; `src/lib/washers-call.js` + `src/styles/washers-call.css`, `WASHERS.call` in league.js, false = avatars only): online matches only, call-bar.js's
  buttons under the yard. It's the Stoop's own call (`stoopVoice`, camera room `stoop`), so coming over from a seat out there it keeps going. The men in the match can be on camera, from their own tap; anybody watching gets voice. A live face shows by the
  box while he stands there (same size as the drawing, zooms with it, his lines still pop up over it), otherwise in the score bar; no camera = his avatar with its faces. Talking = mint ring by the box, dark ring in the bar. `?demo=call`.
  End card (owner, Dec 2026: make leaving obvious): under Rematch / Run it back, two dark buttons, The Stoop | Leave game (the site's home page); opened from the Stoop = one, Back to The Stoop (closes the frame, `fromStoop`).
  Records (owner, Dec 2026: win and loss records; `src/lib/washers-records.js`): on the front page of both games (yard-lobby.js draws them): your own on top (1 on 1, 2 on 2, vs CPU, best streak, cans, points a round, head to head), then the league's
  (All | 1 on 1 | 2 on 2 | CPU; a row opens into that man's numbers, in CPU by level; each game has two tiles of its own, `tiles`). Worked out from `washer_matches`, forfeits count. Games against the computer = `washer_cpu` (migration 101, `washer_cpu_save()`), saved when one logged-in man finishes one as himself,
  never mixed with the matches; pass-the-phone games don't count. The end card says where it leaves you ("You're 3-1 against Coyne").
- `src/pages/pong.astro` + `src/lib/pong.js` (page) + `pong-core.js` (flight + rules) + `pong-field.js` (canvas) + `pong-sound.js` + `src/styles/pong.css` (prefix `bp-`, on top of washers.css) - Beer pong
  (/pong/; owner, Dec 2026; PONG in league.js, on:false = gone): the guys' own table, painted white / blue / white over wood, the Penn State lion cut out, lying sideways and glowing blue (`pong-art/lion.json`, from his pennant drawing), plexiglass on top.
  Under the cups of each end = one rope light coiled up in a triangle, one end blue, the other red (owner; the colors stay with the end when the phone is passed). Same yard as washers, at night. Never drawn in the Stoop's yard (owner): only a "Play beer pong" button there; `stoop-washers.js` runs challenges + the score strip for both games
  (`GAMES`), `pong-live.js` = matches going on. Flick only. Two balls a turn, 6 cups (what the guys played) or 10, picked at set-up (`PONG.racks`; saved on the match, `size`). Cups slide and lean when hit and stay there; a bounce counts as one.
  Owner's look (Dec 2026): the table is 5.8 ft on purpose (a full 8 ft one looked like a football field), out in the yard right up by the house, set to the right of the front walk so the red door, the ivy and the steps always show beside the man across (`PIC.mid`; farther over for 2 on 2), the porch light on the door + ivy (colors kept, no glow laid over); a thick table; cups never see-through (only the near half of a rib is drawn);
  lit windows = the glass itself recolored (`LIT`), no glow laid over the house; a long ball goes BEHIND the man (`layer` in draw()). Empties line up on the side of the table, each man's on his right (`empties()`, really there for the ball).
  Rules (owner): one re-rack a side per game, only from 4 cups down (a big mint button on the table itself, `#bpRack`), before the first ball of a turn (diamond at 4; at 3 his pick, two buttons: triangle or the Maryland I (the guys' name for a straight line, one behind the other); two in a row at 2; the last one to the back of the table, not the middle; owner, Jan 2027; saved as `[line, 1, 0, 0, -2]`, the old all-zero ones keep their old spots so saved games play back the same). Both balls in = balls back. Both balls in the last cup = over, no redemption.
  10 cups (owner, Jan 2027) = a longer table (`LONG` 6.8 ft, 6 cups stay on `LEN` 5.8; about 1 in 6 fewer shots drop) and at 6 left they go back in a triangle by themselves (`selfRack`), not his one re-rack, no saved move. `len` goes through pong-core.js, `set({ len })` moves the
  yard back in pong-field.js. Matches from before stay on the short table: `pong_matches.long` (migration 106), `long` on a phone's own game. Look: `?demo=ten` / `six` (the throw that brings it down to 6).
  The last two back to back = balls back, one more in the last cup ends it with no redemption, miss both = redemption. Redemption = the other side shoots until a miss; clear them all = overtime, 3 cups each, whoever got there first shoots first.
  2 on 2 = a ball each. The rules live twice, `step()` in pong-core.js and `pong_state()` in migration 103: change both, then `node scripts/pong-check.mjs`. A toss saves its numbers and `fly()` flies it again on
  every phone, so don't change the flight without thinking of saved tosses. Beers: each cup made on you makes your hand a bit less steady, carries into the next game, wears off (owner: subtle, never impossible).
  The way in + the records = yard-lobby.js, the same as washers (see there). Its own two record tiles = shooting, overtime;
  games against the computer = `pong_cpu`, `pong_cpu_save()`, saved when one logged-in man finishes one as himself, never mixed with the matches; pass-the-phone games don't count).
  WE ARE PENN ST in the front windows (stoop-house.cjs, all three yards) = a bedsheet hanging behind all three; the window bars + pane edges are drawn over it and may cover letters (owner, Dec 2026: nobody has to read every letter). Bell notices kind 'pong' (bell only), 5-day reminder, 7-day forfeit. The man across talks: `src/data/pong-lines.js`.
  The front walk has joints, two cracks and dim concrete, one empty Miller Lite lies on it and one in the grass (the trophy shelf's can, `pong-art/miller-lite.svg`), and the guitar + empties are laid on after the walk (`props()`), a step left of their Stoop spot (owner, Dec 2026: the walk ran over the guitar).
  Voice + video (owner, Dec 2026; `PONG.call` in league.js, false = avatars only): online matches only, the same `washers-call.js` washers uses (`men` = the spots its big faces go in), the Stoop's own call. A live face shows across the table where the man
  stands: the video is BEHIND the canvas (`#bpMen`) and pong-field.js cuts a round window for it (`F.set({ live })`, `F.men()` places it every frame), so cups + ball still go in front of him. Test: `/pong/?demo=call` / `call2`; check `/washers/?demo=call` after a change.
  Pop words sit low on the bare wood when you shoot (`.low`), so they never cover a cup or his speech bubble. Demos: `/pong/?demo` (=match / red / last / three), `/stoop/?demo=pong` / `pongasked`.
- `src/pages/playroom/pizza.astro` + `src/lib/pizza.js` (page + kitchen) + `pizza-pie.js` (the pizza, how it's drawn, what's on a slice) + `pizza-party.js` (feeding the guys) + `pizza-sound.js` + `src/styles/pizza.css` (prefix `pz-`) -
  Pennsylvania Pizza Party (/playroom/pizza/; owner, Jan 2027, his daughter Izzy's name for it; `PIZZA` in league.js, on:false = gone): the Playroom's pizza game. Roll the dough, sauce, cheese, toppings, oven (doughy / golden / burnt), cut in 12, then drag
  slices to the guys: they bite, chew and say what they think of what was on THAT slice. Each has one favorite and one he can't stand (`TASTES` in `src/data/pizza.js`, made up; sauces, toppings and lines are there too); a favorite is a picture the kid finds by
  feeding them, kept on the start page. Nobody loses: a burnt pizza or a stinky sock just gets a face. Words are short and everything has a picture, for kids who can't read yet. Topping art = `src/components/pizza-art/<key>.svg` (64 x 64, redraw any).
  Izzy's own tab of toppings (owner, Jan 2027): popcorn, eggs, fish, hot dogs, apples, ice cream scoops (three flavors, `LOOKS`), ketchup + mustard. Those last two are squeeze bottles (`SQUEEZE`): hold down and a line squirts out in loops, one squeeze = one thing in `pie.tops` (`squirt` / `squeeze`), so Undo takes off one squeeze.
  Favorites can be picked (owner): tap a guy on the start page = every topping, the ones somebody else has grayed out; Pick for everyone = a new one for all twelve each tap, nobody the same; Make it a secret = the same but back to question marks, found by feeding. Kept per kid (`picks`, `shown`); `likes(key)` = his pick, else `TASTES`.
  Faces = `/faces/yard/<key>-<flat|open|smile|frown>.svg` (`open` is new: the owner's own wide mouth). Saved on the device only, per kid (localStorage `pizza-party:<kid id>`: favorites, the last 12 pizzas). The board holds the page still, beside it scrolls.
  Look: `?kids=demo&demo=party` / `burnt` / `raw` / `oven` / `tops`.
- `src/components/LiveTicker.astro` + `src/lib/live-ticker.js` + `src/styles/live-ticker.css` — the live score ticker (owner, Dec 2026:
  ESPN's bottom line). Fixed along the bottom: "440 LIVE" mint pill + "WEEK N" on the left, then a rolling line (two copies, CSS
  translate, speed `TICKER.pxPerS`, pauses on mouse hover): SCORES (every matchup, the leader's name lit + score mint, each team's own "N to play" after its
  score (owner: never both teams added together, so at most 9) / Final, a score that went up flashes mint), DOT POT (position pill, holder's face + name, player, points; ties all shown), BONUS ·
  <category> (that week's Weekly Winners icon, bonus-art/week-N-icon.svg) and HIGH SCORE (the high score star) leaders. 440-data scoreboard.json + top-players.json + bonus.json every `TICKER.refreshS`; new data is
  swapped in when the line comes round (animationiteration), never mid-read. The arrow at the right slides it down; a "WK N LIVE" tab
  at the bottom center brings it back (localStorage `tk-min`). iPhone home bar room (`--tk-b` in live-ticker.css) comes and goes with Safari's bar and sits INSIDE the tag / line / arrow, never as the bar's own padding
  (that left a blank white strip under the ticker, "not sticking"; owner, Dec 2026); --tk-h already includes it, so don't add env(safe-area-inset-bottom) on top. While up, html.s4-tk + --tk-h pad the page bottom and lift the chat
  button (the music player follows it) and the Touchdown Syndicate pick bar. Phones: 38px, the tag is just a pulsing dot + LIVE (no pill, no week). Reduced motion = no roll, swipe it.
  Every page but home (Base.astro; owner: home already shows it all; a page can pass `ticker={false}`), game days only: Thursday 8 PM ET
  until the Tuesday 6:30 AM flip (TICKER.from / .to in league.js; `?tk=1` / `?tk=0` force it for testing). Look follows the page
  (`data-look`): light pages = white bar, charcoal leaders, NEVER mint on white (owner): the tag is a charcoal pill with mint text, section pills + the score flash charcoal (phones: charcoal LIVE + green dot); dark pages (poker,
  blackjack) = the charcoal bar; Squid Game = dark with pink. Dot Pot position pills in the ticker always have WHITE text, WR + TE included (owner, Dec 2026: never black text on a colored pill). Their letters are centered on the capitals (baseline to cap top, the Q's tail ignored; owner): plain padding only moves
  them a whole pixel, so the letters sit in an <i> nudged up by `--tk-capy` (-.4px). Settings TICKER in league.js (on:false = gone).
- `src/lib/pin-fix.js` (every page, from Base.astro; iPhone / iPad only) — owner, Dec 2026: the ticker sat mid-screen on his iPad with the header gone
  = iOS lost its place for EVERY fixed / sticky thing (not a ticker bug). Once a scroll stops (also after the keyboard / coming back to the app) the page
  moves 1px and back. Best attempt, not proven: can't be reproduced off a real device. Two fingers held still for a second = a box with the numbers iOS gives, before / after; ask for a screenshot of it.
- The blurry top on an iPhone / iPad (owner, Dec 2026; home screen app): iOS 26+ blurs the top of a page unless a full-width fixed box over 10px tall sits there; its color goes behind the clock. The keep-playing
  frame (open whenever he's in voice, seated, or a song plays) hid the page's header = blur until a reload. `.s4-topedge` (Base.astro, first in body) = a see-through 12px strip that's always there; never `display:none` it.
  The white bar over the header when you pulled down in the home screen app (owner, Jan 2027) = iOS stretching that same color over the page, when it differs from the page's own (Home opened over the dark Stoop). `topEdge()` colors the page behind + the frame
  too, and in the home screen app only the page UNDER the frame stays put (`html.s4-shell`); the page in the frame (`html.s4-framed`) and every ordinary page keep their spring (owner: no spring anywhere felt like an abrupt stop). Base.astro `overscroll-behavior-y`.
  `topEdge()` in song-player.js gives it the color of the page in the frame; an iPad keeps the first color once you've tapped (WebKit's rule), so the clock's strip can stay dark over a light page opened from a dark one.
- No squashing, jumping or flashing (owner, Jan 2027). Squashed pills + footer = the page measured itself while hidden under the keep-playing frame (everything is 0 wide there) after the iPad was turned: song-player.js now holds every `resize` while the
  frame is up and sends one when it closes, and Pills.astro never measures a row that isn't drawn. A new thing that measures itself: skip it when `getClientRects().length` is 0. The footer stays unseen until the page has filled in
  (Footer.astro `.s4-late`, 3 s at most); a list or picture that comes in late gets its room kept in CSS. pin-fix.js nudges only after a real scroll, never after a plain tap.
- `src/pages/illustrations.astro` — Illustrations (owner, Dec 2026; was the Wix gallery): one box, a row per member (A-Z, name links
  to the profile), a column per style from 440-data `docs/illustrations/illustrations.json` (synced to src/data/live; styles newest
  first: 2024 Jersey, 2024 Head, 2020, Doodle, 2017; no drawing = a blank gray spot). Tiles show the 420px thumbs; a tap opens a
  dialog with the full 1800px JPG, ◀ ▶ / swipe / arrow keys through his styles, and Download (fetched as a blob so it saves even
  from another address; on touch devices the share sheet, so Save Image goes to Photos; failing that it opens in a new tab).
  Phones: the name sits over its row. New drawings/styles = 440-data only (README in docs/illustrations/).
- `src/pages/ryder-cup.astro` + `src/lib/ryder.js` + `src/styles/ryder.css` + `src/data/ryder.js` — The Ryder Cup (owner, Dec 2026; was the
  Wix scorecard + its Velo "RyderCupState"): Draft Weekend yard games, Team USA vs Team Europe, one scorecard per year. Supabase
  migration 070: `ryder_years` (setup = teams usa/eur, capUsa/capEur, guests, events [{id, game, format, type golf|race|win, size, n,
  holes|to}], rules overrides; matches keyed '<event id>.<n>' so changing events never shuffles results), public read + Realtime;
  writes only via `ryder_set_match` / `ryder_save_setup` (`is_ryder_editor()` = commish or `ryder_editors`; commish adds them in
  the set-up sheet); `ryder_drop_year` (commish, no results). Page: year switch (editors get + = start next year from the last),
  layout follows the old Wix page (owner): the scoreboard on its own (flag, team, score each side, VS, ONE white mark mid-bar; first to
  total/2 + .5), then "The teams" in their own box (two columns, flag + name over each roster, C = captain), then Matches | Players |
  All time. Halves are drawn in Rotundo's own digits (`fmt` -> `.hf` 1/2; Rotundo has no ½ glyph). Matches = one full-width box per
  RUN of a game in play order (`gamesOf`: back-to-back events of a game share a box, so Bucket Golf opens with the pairs and closes
  with singles in its own box), stacked (owner: never columns), a numbered switch steps through its matches (format on the match, a dot = who won), "All N
  matches" stacks them. Results in team colors (owner override of the palette: USA red / Europe blue pills, the winning side tinted
  in its color, loser faded). Editors: an Edit pencil on each match opens the match editor (`#rcMatch`, drawMatchEd): tap faces to
  pick who plays (a full side drops its first pick; faded = already in another match of that game), then score (holes tap-cycle
  USA > halved > EUR, +/- for races, winner buttons, two-tap Clear). No "Keep score" mode. "Set up teams & games" sheet: 1 Teams
  (Captain toggle, x, add / fill-in), 2 Games in play order (game + format, Scored by / Players a side chips, steppers, move/remove),
  rules folded, 3 Scorekeepers (commish). All time: All-time points leaderboard first (rank, sortable, bar in his team's color, tap =
  by game), then the cup by year, then By game bars that are always full width (USA / halved gray / Europe shares of all matches).
  Golf = match play, clinched "2 & 1".
  Guests (fill-ins, e.g. Jeremy 2026) = setup.guests / RYDER.guests, faces in 440-data `docs/ryder-cup/guests/`. 2026 = the Wix
  results (USA 14.5-3.5); 2027 = Cam + Garrett Europe, Chipper + Hayden USA, 21 matches. localhost `?editor` shows the tools.
  Owner to decide later: own menu tile or under Draft Weekend (header flag links it now).
- The home page's Squid Game box is off (owner, Dec 2026: the game was over); `SQUID.home: true` in src/data/league.js brings it back next
  season. The Squid Game page stays in the menu.
- Home page phases (owner, Dec 2026; `src/lib/home-phase.js`): the landing page follows the league's state every year, from
  440-data scoreboard.json week + season.json league (regular_weeks, playoff_teams) + seasons.json end_week: season (match-ups,
  bonus board, Dot Pot) -> playoffs (weeks after the regular season, before the last) -> final (the last playoff week). Owner's
  plan for later phases: champion (homage ~a month), offseason / preseason (draft countdown + order). `.s4-home-stack[data-phase]`
  (set at build in index.astro, kept current by playoffs.js) hides #scoreboard + #dot-pot in the playoff phases; Ask the Football
  Gods sits above the playoff board, the notices under its banner. Playoffs = `src/components/Playoffs.astro` + `src/lib/playoffs-view.js`
  (model + markup, shared by build and browser) + `src/lib/playoffs.js` (live every PLAYOFFS.refreshS) + `src/styles/playoffs.css`
  (class prefix `pyo-`; `po-` is the Payouts pop-up's). Semifinal week: the owner's banner art `src/components/playoffs-art/<year>.svg` (his 4.5 MB blend file, its 2,000 shadow steps merged into one shape = 22 KB; add one each year), else "<year> PLAYOFFS" drawn in SVG (Rotundo on an arch, charcoal depth), a bracket box
  (1 v 4 left, 2 v 3 right, each semifinal in its own thin box with a charcoal VS circle between its two teams (owner: rows across read as 1 v 2), seeds from seasons.json playoff_seed / season.json's last regular week ranks), avatars-motion (jersey) with
  the head over the card's top edge, banner as tall as the season title (572 desktop / 467 iPad / 206 phone wide), Ask the Football Gods ABOVE the playoff board (owner: not part of it), the notices right under the banner, live score + "N to play", "Final" once a team has nobody left (owner: no projections anywhere on it), leader mint, the leader's bracket arm charcoal, the trophy
  (440-data champions/hero-trophy.svg) in the middle; final = winner avatars-won + ADVANCES, loser avatars-lost faded. Phones (owner's 2025 bracket layout): 1 | VS | 4 across the top,
  the trophy big in the middle, 2 | VS | 3 across the bottom; each team = avatar, name, score with NO box round it (owner: bigger faces, smaller scores; the leader's score in a mint tint pill, no stroke; the consolation leader's tint is roomy too), a line through the VS, the 150-unit trophy rising into the gap under the top VS; the bracket's trophy has no Championship label (owner: it says CHAMPION on it); phone seeds sit over the avatar box's top corner (`.pyo-avw`). Last week: the title game big (the two semifinal winners from 440-data weeks/w<N-1>.json,
  build fallback matchups.json), 3rd place (bronze cup), consolation (seeds 5-8: "5 vs 8" / "6 vs 7", then 5th / 7th place;
  PLAYOFFS.consolation in league.js). No full-body avatars exist yet; drop them in and swap the style in playoffs-view.js `av()`.
  Title game = the owner's Championship layout.svg (Dec 2026; `champArt` in playoffs-view.js): year (live text, slanted), his ribbon + lettering
  (`playoffs-art/championship.svg`), his trophy + shadow (`public/playoffs/championship-trophy.svg`), all on one center line; over it, in % of the art's width: face, seed on the box's
  top right corner, name; under it one row (`.pyo-bsr`): score | match-up button | score, "N to play" below. No box round it, scores SMALLER than the names, a roomy mint tint on the leader (owner). Phones: the
  button reads "Match-up" (Full match-up touched the scores). No team names, no VS. Faces = `/faces/<motion|won|lost>/<key>.svg` (`src/pages/faces/`: the moving avatars on his plain #e4e4e4 box, no
  black edge; avatars-won + avatars-lost are synced for it). The Week 17 update carries the same graphic: change both.
  3rd place stays second to the title game (owner, Dec 2026): low cards, small faces, scores a step under the title game's on every screen (consolation's too), no team names, a tint on the
  leader's score only, the small gray Match-up button (`.pyo-third` rules at the end of playoffs.css).
  Once the title game is final (owner, Dec 2026) the champion takes that whole spot (`champHome` in `src/lib/champ-hero.js`, look `src/styles/champ-card.css`): year, CHAMPION ribbon, his avatar dead center
  close under it (owner: no banner, no gray panel), the trophy in a thin box on his left and record over avg points on his right, both sides the same height (owner, Dec 2026, his 2025 card; phones: no trophy,
  the stats under his name; phone ribbon = `public/playoffs/champion-ribbon-phone.svg`, its edge white like the page), the final score ("125.48 beat GARRETT 101.96"), one button, Confetti drop, two big cannons either side of them. The first confetti falls by itself once he's on screen
  (6 s, never the song; home only, `auto` in champ-party.js); the button = confetti + song. The button = "See the championship" (Champions page) once that page has the year (seasons.json `finished`), "Full match-up" until then.
  The Champions page keeps its own hero (`champHero`, `src/styles/champ-hero.css`); cannons / confetti / song = `src/lib/champ-party.js` for both. The minute's redraw keeps the same hero
  (`crown()` in playoffs.js), so the confetti and song don't stop. Test: `/?po=17f`.
  Header (owner, Jan 2027: every week reads the same): the scoreboard widget's week line, same sizes: ◀ WEEK N ▶ big and centered (`.pyo-nav`), then a small row, Live / Final + "Semifinals" or Upd.
  The title week never says Championship there, the banner under it does.
  Earlier weeks (owner, Dec 2026): the ◀ (`[data-pyo-back]`) steps back one week. A playoff week shows on this same board (title week ◀ = the Week 16 bracket, FINAL,
  from weeks/w16.json, with a ▶ back; `shown` / `board()` in playoffs.js; its match-ups open that week), never as bonus + high score boards (those end with the regular season). Before the
  first playoff week it swaps in the scoreboard widget on Week 15 (stack `data-past`; match-ups, bonus board, high score; place() puts the notices back under its title), whose ▶ brings the bracket back.
  A week before the one on the boards is over whatever its weeks/ file says (w16 of 2026 was left on "live").
  Big Dots race under the consolation games (owner, Dec 2026; playoff phases only, hidden while the back arrow shows a past week): ONE component,
  `src/components/BigDotsRace.astro` (data `src/lib/bd-race.js`, taps `src/lib/big-dots-race.js`), shared with the Dot Pot page's Live tab, so change it once.
  The Consolation, TD Syndicate and Big Dots boxes on home share one set of numbers (owner, Dec 2026): gaps 24px (phones 18), edge 3px, corners 22 (phones 20), side margins 24 (phones 14); keep them the same. The playoff board's own gaps (header, notices, bracket, Consolation) use the same number: `--pg` at the end of playoffs.css, measured to what you see (the Match-up pill hangs under its box). The gaps over TD Syndicate + Big Dots sit on plain wrappers (`.s4-hbox`), never on the boxes: those undo the phone zoom, and the owner's iPhone drew one's own margin at the zoomed size (25px next to 18; Chrome and desktop WebKit didn't). Don't put a margin on an element that has `zoom:var(--mzi)`.
  `home` = undoes the phone zoom and "All Big Dots" links to /dot-pot/#bigdots. Its row class is `who`, not `pl` (PowerLines' global `.pl` padded the rows).
  Sliding pills inside a box that undoes the phone zoom (Big Dots race, Power Lines) go through `src/lib/seg-thumb.js` `placeThumb` (share of the switch's width on screen), never
  offsetLeft: iPhone Safari gives offsetLeft there at the zoomed size, so the pill ran past its button (owner, Jan 2027). Chrome doesn't show it; WebKitGTK does.
  Test: `/?po=16` (live) / `16p` (pregame) / `16f` / `17` / `17f` / `off`. The live ticker drops Dot Pot + bonus sections and
  labels the games "Playoffs" after the regular season (data-reg on LiveTicker).
- Match-up breakdown (owner, Dec 2026: "click on a matchup and have it expand"; `src/lib/matchup.js` + `matchup-view.js` + `matchup-stats.js` +
  `src/styles/matchup.css`, prefix `mu-`): tap any match-up on the home page (every playoff board game, `data-mu="a,b"` + a Match-up button; every
  scoreboard widget card, any week, wired from outside since that widget is Wix's) = a drawer from the bottom: the two teams + live score, The story
  (`storyLines`: facts worked out from the history, best 6 by weight; looks back once the game is final), the box score (both starting lineups spot by
  spot, live every PLAYOFFS.refreshS; a starter with no points yet shows his average as a starter this season), Head to head (series bar, tale of the tape),
  This season,
  Points a week by position + Top scorers, All time. Left team = charcoal, right = mint; the better number sits in mint-pale. No projections (owner).
  Everything counts the games BEFORE this one. Data in the browser: 440-data weeks/w<N>.json (scores + lineups), history/matchups.json, seasons.json.
  The feed has positions, not lineup spots: the flex = the extra RB / WR / TE with the lowest average (`LINEUP` in league.js = the spots).
  Links: `/#matchup-garrett-graham` (`-w7` = that week). `/matchups/` (`src/pages/matchups.astro`, `?teams=a,b&week=7`; not in the menu, linked at the
  drawer's foot) = the same view on a page, this week's games on top + any two teams. `window.S4Matchup.open(a, b, week)`. Test: `/?po=17` (17p / 17f).
  Box score = the championship box score's table (owner, Dec 2026): gray name bars, first name small (Laro Soft) over the last name in Rotundo, stats, points in Madefor,
  colored position pills; phones = players, positions and points only, no stats. Pregame the points column shows season averages. Every meeting was taken out (owner).
  Optimal lineup (owner, Dec 2026): a Started | Optimal switch on the box score's title line swaps the table for the best lineup each team could have started
  (`optimalRows`; mint name = was on the bench, IR never counts); Total / Optimal / Missed under it. Needs `bench` in weeks/w<N>.json (440-data pull_live.py;
  older weeks through backfill_week.py --bench); no bench or pregame = no switch.
  Type: Rotundo only for titles, names, pills and the big score; every other number is Madefor, 15px. Roomy rows (54px+), boxes 24px apart (phones 20).
- Link previews (owner, Dec 2026; the card a text shows for a shared link): `src/lib/share.js` picks each page's title + picture, Base.astro
  writes the og: tags (addresses follow SITE_URL / SITE_BASE, so launch day needs nothing). Pictures = `public/share/` 1200x630 PNGs (phones
  can't show SVG): league logo + name beside the bare menu icon (no box or stroke round it, owner), or the member's avatar (`share/profiles/<key>.png`), on plain white (owner: mint is an accent only);
  `shareName` in pages.js = a longer name on the picture (Touchdown Syndicate); `league.png` = home + anything without its own. After adding a page or member, or changing an icon or avatar:
  `node scripts/share-cards.cjs ../440-data/docs/ [names]`. Pages not in the menu borrow one (`COUSINS`). The part of a link after # never
  reaches the preview, so one update (`/updates/#post-..`) shows the Updates card.
- On a phone's home screen (owner, Dec 2026): `src/pages/manifest.webmanifest.ts` (name, icons, opens in its own window) + `public/icon-192.png` /
  `icon-512.png` (Android) and `apple-touch-icon.png` (iPhone); the name under the icon = "440 & Friends" from any page. A home screen app on iPhone has its own log in.
- Old Wix links + page not found (owner, Dec 2026): `src/data/old-links.js` = every old Wix address and its page here.
  `src/pages/[...old].astro` builds a small forwarding page per address (`/2024-results` = that year's draft, `/schilling`, `/<key>-draft-history`, ...);
  `src/pages/404.astro` forwards the rest before it draws (Wix group posts `/group/<year>/discussion/<id>` -> `/updates/#post-<id>`, the import
  kept the ids; `OLD_POSTS` = the exceptions; capitals; a stray dot) and otherwise shows the logo with its 4 and 0 swapped: "404 & Friends".
  Works under both bases, nothing to change on launch day. A Wix post made after the import needs a line in `OLD_POSTS`.
  No new home: `/squares` (the March Madness squares pool). Renaming a page here = add its old name to old-links.js.
- Welcome tour (owner, Dec 2026; `src/lib/tour.js` + `src/components/Tour.astro`, in Base.astro): a first-visit welcome card on home
  (once per device, localStorage `s4-tour`='done'; not in frames or for bots unless `?tour`) and a spotlight tour that hops pages
  (sessionStorage `s4-tour-at`). STEPS = page, el (selector / list / function), title, text; `auth` in/out, `only` wide/phone, `when`,
  before/after (open a tab, pour the dots), `rings` (extra mint rings), `gap`, `center`, `last`. A stop whose element isn't on screen is
  skipped (e.g. home's Bonus + Dot Pot boxes during the playoffs; a hidden one is skipped at once via checkVisibility, steps with `before` wait up to 4.5 s).
  Standings page has 5 stops (tabs, Luck, Schedule Swap, Playoff Race, Archive; `stTab`, Archive's after() goes back to Standings). Replay: "Site tour" in the avatar menu + "Take the tour" in the footer
  (any `[data-tour]`). Owner: welcome card on for a couple months after launch, then off; keep the replay. When a page changes, check its
  stop (stop-by-stop list = the Claude Doc "Welcome tour: stop by stop"). Test: /tmp-style Playwright run clicking Next through /?tour.
  Home Full buttons (index.astro, widgets untouched): Full Bonus pill on the Bonus Board bar, "Full Dot Pot" under the Dot Pot box (was
  the "See the Dot Pot leaderboard" link), Full Standings with the triangle; phones read "FULL ▸".
- `src/pages/podium.astro` + `src/lib/podium.js` (/podium/, was /press-lab/, which forwards here; not in the menu; its scene = /press-stage/<key>/) — where a press conference is set up and recorded (owner, Dec 2026: once a week a guy
  answers questions by voice and his avatar says it at a press table). `src/components/PressStage.astro` = the scene (logo + skull backdrop, table,
  four mics, avatar), `src/lib/press-stage.js` moves it (mouth swap, blink, nod with the voice), `src/lib/lipsync.js` = sound to one of six
  mouths every 1/100 s (no words, no service), `src/lib/podium.js` = the page (press-player.js plays a clip through the avatar, press-recorder.js = the mic, press-sound.js = decode / loudness / join). Art in `src/components/press-art/`: `<key>.svg` = the
  owner's avatar with NO mouth (full beard), split into .pr-body / .pr-head with .pr-eye / .pr-brow / an empty .pr-mouth; `mouth-1..8.svg` = his mouths (1 closed,
  2 teeth, 3 open, 4 wide, 5 round, 6 teeth on lip; 7 smile + 8 frown = the quiet face, `REST`, from each question's mood) without their skin patch. The patch is drawn on top of the beard, under the mouth, refitted
  per mouth (`FIT` in `src/lib/press-mouths.js`; `LIFT` raises the shut ones; the frown's patch top arches up). Owner: calm mouth, so each stays up at least `HOLD` 0.12 s (lipsync.js). 
  Scarpitti (owner's art, Dec 2026): his own mouths in `press-art/scarpitti/mouth-1..9.svg`. A folder with the member's key = his own set (else Schilling's shared one), already sized and
  placed in the 103.95 x 64.04 mouth box, so no skin patch, FIT or LIFT. mouth-9 = the big teeth smile (`REST.big`): worn right after he answers a good question; the shut smile (7) while he listens. Garrett (owner's art, Dec 2026; stubble + soul patch): his folder also has `skin.svg`, the bare patch under every mouth
  (his soul patch comes with each mouth); no mouth-9, so his shut smile stands in. Coyne (owner's art, Dec 2026; stubble, all nine mouths): each mouth brings its own patch, notched so the line under his lip shows. Hayden (owner's art, Dec 2026; stubble, eight mouths sent) works like Coyne; his mouth-3 = Coyne's lips on Hayden's own patch. His Steelers lettering: the art's file lacks the lower pieces of S, e, e, e, s (the avatar box crops them), so five are drawn in hayden.svg; keep them if the drawing is redone. Graham (owner's art, Dec 2026) the same way (no mouth-3, no mouth-9); his outline + nose are drawn again over the beard's shade so they stay black. Multiply shades inside an avatar are worked out as plain colors (a moving group is its own blend group).
  A head outline drawn again over the beard's shade runs from the ears down only, never the full head: it shows through the hair (Graham, Jan 2027). Hair / outline strokes get `stroke-linejoin:round` where they end in a spike or a notch.
  Avatar inventory (every member x style, what's missing) = 440-data `docs/AVATARS.md`; redo press-posters, share-cards and email-pngs after changing a drawing.
  The owner draws each avatar to one spec: scaled so the jersey's bottom lands at y 571 (his 318-wide files x 1.548), middle at x 249.47, gray box + clip taken out.
  Eyebrows while he answers (owner, Dec 2026: turn in when he sounds angry; `src/lib/press-mood.js`, sound only, free, no words): each phrase's loudness / pitch / speed
  next to his own usual over all his answers = fired up or flat; fired up turns in (angry) or up (excited) by whether his pitch climbs + the question's mood; flat on a bad question = worried; a leaned-on word
  punches. Angry is kept mild on purpose (owner: in case it misreads; `MAD` = how far the brows turn in, `SURE` = how fired up he must sound). Quiet faces have their own brows (`BROW` in press-mouths.js). Reading the words with Claude too = the next step if sound isn't enough.
  Two sides (owner, Dec 2026: "as simple as possible"). What he sees = no options at all: Start > a reporter asks (his mic hops, name tag) > mic, up to
  PRESS.maxS (45 s) > plays back as his avatar > Redo or Next > watch it all back (Redo any one) > Submit. Setup = the commish's: each reporter's name + voice,
  per question who asks, how they open and his face (localStorage `pr-setup`). Reporters open differently on purpose (owner: natural, not every one says who he is):
  PRESS.intros, spoken only, not in the words on screen. His quiet face follows each question's `mood` (good / flat / bad), so whoever writes the questions sets it. Four made-up reporters, one per mic, + the sample questions = PRESS in league.js. The reporters' voices + names are saved on the site
  (league_settings 'press-voices', `saveWho`; owner, Dec 2026), so every device and every new press conference starts from them. Bought voices and his
  answers are kept on the device (Cache Storage 'press-lab'), so a question is paid for once and a reload picks up where he left off. Submit posts it (see The Press Room).
  Names out loud (owner, Dec 2026: the voices said "Scarpeetie"; it's scar-PIT-ie): `PRESS.sounds` in league.js, or what he types in Setup > Who's up > "How the voices say X" (Hear beside it; saved on the site in
  'press-voices' `sounds`). Hear on every question too (owner, Dec 2026: listen before it's sent; `hearIt`, one at a time, tap again = Stop; what he heard is the recording that gets sent, not bought twice). Only what the voice reads changes (`aloud()` in podium.js), never the screen. A sent invite needs "Send the changes" to be recorded again.
  Voices: a question's words + voice go to the Edge Function `supabase/functions/press-voice` (owner pasted it, Verify JWT ON, secret ELEVENLABS_API_KEY; commish
  only; model eleven_v4; lists the voices saved in his ElevenLabs account, no voice settings sent so his own apply) and come back as an MP3. No voice = he reads the question instead.
  Agreed plan for the real one (owner, Dec 2026): Claude suggests who (top pick + two backups, a one-line reason each) and writes 4-5 questions from his matchup;
  the commish picks and APPROVES THE QUESTIONS before anything goes to him; no review after: Submit posts it straight to the site, commish can take it down.
  Who goes (owner gave a thumbs-up): nobody twice until everyone has gone once; due by Thursday kickoff, else "declined to speak to the media". Own menu page: yes, the Press Room.
  "You're up" (owner, Dec 2026: the bell AND a text with a link; migration 083 `press_invites`, one open per member): Setup = Who's up (who, due day, next Thursday by default, topic), the
  reporters, the questions (up to 8, add / remove), then Send it: the reporters' voices are recorded on the commish's device (press-voice is commish only) and saved in 'uploads'
  (`<commish>/press/q-<id>.mp3`), `press_invite()` saves it all and rings that member's bell once (kind 'press-up', bell only). The box then shows the text to send, editable, with Text it / Copy text / Copy link
  (`/podium/?up`), Send the changes (no second bell; only changed questions are recorded again) and Call it off (`press_invite_off`). The member sees only his questions; `press_submit()` posts it and closes the
  invite; anyone else = nothing waiting; logged out = Log in, then straight back (`/login/?next=`, this site's pages only). The commish's What he sees is a preview with no Submit; to answer
  his own he sends it to himself and opens the link. Press Room shows "You're up" to whoever has one waiting, "Set one up" to the commish. Only members with a drawing in press-art/ can be picked (Schilling, Scarpitti, Garrett, Coyne, Hayden, Graham).
  Claude's picks (owner, Dec 2026; migration 085 `press_plans`, one row a week): Tuesday morning Claude suggests three members, a one-line reason and 4-5 questions each (440-data `press_inbox.py`
  + `.claude/skills/press-questions/SKILL.md`, same key as the weekly update). It lands in the commish inbox (under Updates) with one bell notice that opens `/podium/?setup`, where the "Claude's picks" card sits on top of
  Setup: tap a man and who / topic / questions fill in, everything changeable (kept on the device per man, `S.mine`); picking someone who isn't one of the three offers "Ask Claude for X's"; "Ask Claude for something
  different" = notes, status 'changes', redone at the next check-in (Tue / Wed). One more man after others were sent = `bot_press_add` (089; `press_inbox.py add`). Someone with no drawing in press-art/ can be picked and edited but not sent. Sending marks it 'sent' and keeps what he sent (`sent`), so Claude learns from his changes.
  Two in a week (owner, Dec 2026: the title game has two men): after one is sent the other picks stay open, so he sends a second man his own questions (`sent` = one entry per man, a "Sent" tag on each);
  `pair` = Claude suggests the first two together (always the finalists, the Tuesday before the championship). Each is his own press conference; home What's new shows the newest one you haven't opened.
- The Press Room (owner, Dec 2026: yes to its own tile; `/press-room/`: `src/pages/press-room/[...who].astro` + `src/lib/press-room.js` + `src/styles/press.css`): posted press
  conferences, newest first, anyone may watch. Groups (owner, Dec 2026: the playoff ones go together, the rest by week; migration 089 `event`): every playoff week = one "2026 Playoffs", else "2026 Week 5"
  (`src/lib/press-event.js`; the commish can type another in Setup > Who's up > Group). Share (owner, Dec 2026: he texts the league when one is up): a small round icon (no word) after the date under the headline of the one playing, for everyone; the headline keeps one line (`oneLine()`) = the phone's share sheet (a computer copies the link) with `/press-room/<key>/#p-<id>`, the same page (`press-room/[...who].astro`) whose link preview is that member at the podium + PRESS ROOM (`public/share/press/<key>.png`, share-cards.cjs after press-posters.cjs). The page always opens on ALL of them (owner, Dec 2026: it's the Press Room's home page), whatever the newest group's size: that group as equal big tiles, newest first from the top left (owner), none featured (owner, Dec 2026: no one takes precedence; `all4()`; pictures = `public/press/<key>.webp`, made by `node scripts/press-posters.cjs` after a drawing is added); nothing counts as opened
  until one is tapped; a small gray "All press conferences" button (`.pm-back`, right end of the title's line, "See all" on phones; Set one up / You're up only shows on the all page; again at the bottom; owner: not big and black) goes back. Every tile + the player say the day it was posted. Marks: New until he opens it (`press_seen`; owner, Dec 2026; first `PRESS.newDays` days), Watched once he pressed play (`press_watches`, own rows readable since migration 091). The group being watched = small tiles (face, name, topic, New) over the player, a column beside it from 1000px; a group of one shows no tiles,
  its name goes in the date line. Older groups = tiles under More press conferences. Supabase `press_conferences` (migration 075; straight insert / take down / delete = commish only; a member posts through `press_submit`, 083).
  Submit on /podium/ (`send()`) turns the whole thing into ONE MP3 (lamejs, loaded only then; `src/lib/press-tape.js`: `mp3`, `pack`, `unpack`; `LAG` = the MP3's 25 ms head start) in the
  'uploads' bucket (`<key>/press/<id>.mp3`) and saves what the mouth + brows do in `clip`, so nothing is worked out again when it plays. Everyone else gets a bell notice kind 'press' (bell only).
  The seek bar's handle = the song bar's football (owner, Dec 2026: the standard for every media player; `.pr-seek`, the ball = its own `<i>` over the input, never the slider's thumb: an iPhone drew a white box round it; `rail()` moves it, the podium's playback too; ball, line and play button keep the same share of the picture on phone, iPad and desktop). The avatar's scene comes from `/press-stage/<key>/` (a partial page per drawing in press-art/), so only the one playing loads. Tap a question = jump to it. Commish: Take it down (only he
  sees it) > Put it back / Delete it (recording too). Titles read "<Name> on <topic>"; the topic is set in Setup (`PRESS.topic`). The menu tile (pages.js `wait`) stays hidden and the page
  reads "Not open yet" until one is posted (`src/lib/press-posted.js` at build; the menu asks once more when opened). Home What's new shows the latest for `PRESS.newDays` days (NEW until he has opened it: `press_seen`,
  migration 083, any device; logged out = localStorage `press-seen`; phones keep it up until the x like iPad, `.wn-keep`, owner Dec 2026: they hid whatever you'd seen, so he couldn't see his own). A number on the
  menu tile (`countPress` in Header.astro) = the ones he hasn't opened + his own questions waiting; never his own press conference. Opening the Press Room clears that number, the bell and the home bar for all of them (owner); the New marks inside stay. Home shows his own only while it's the newest. Reactions + comments at the bottom of each one (owner, Dec 2026; `src/lib/press-talk.js`, migration 084 `press_comments` / `press_reactions`, members only): the Updates
  look, the same small reaction bar on every comment, @mentions; a comment bells the speaker (kind 'press-c', bell only), link `/press-room/?talk=1#p-<id>` = opens at the comments. Roll call over the comments (owner, Dec 2026: who really pressed play; `src/lib/press-watched.js`, migration 090
  `press_watches`, `press_watch()` / `press_watched()`): every member sees who pressed play + the day, like Updates; the commish also sees how much each one heard (twentieths really listened to, skipping doesn't count) and who only opened it.
  "Make it only for me" under it = the whole list is the commish's (league_settings 'press-rollcall' = "private", kept by the database). Logged-out plays and the speaker's own aren't counted. Icon = a stand-in until the owner draws one (light + dark). `PRESS.set` = the question set's name: change it with the questions,
  so a device drops the old ones. First one: the owner's own, on launching the site.
  Opening + close (owner, Dec 2026: it ended abruptly): PRESS.frame in league.js (on:false = gone). Every posted one plays theme over a title card (his name + topic) > cameras > the recording > a reporter's
  sign-off ("that's all the time we have for Garrett", `wrap`) > cameras > the theme again, card back up. Laid round the recording at play time (`frame()` in press-room.js, `segs` in press-player.js: one <audio>, the
  next sound fetched while this one plays), so old ones have it too; clip times, questions and the roll call still count from the recording itself. Theme = our own notes, `python3 scripts/press-theme.py`
  -> `public/press/open.mp3` + `close.mp3` (it prints the numbers PRESS.frame needs). Sign-offs = one recording per member in league_settings 'press-wraps' (`src/lib/press-closer.js`), made by themselves on the
  commish's device when he opens the Press Room or the podium (voices are commish only); made again if the voice, the words or how a name sounds changes; none yet = cameras + theme only. Not in the podium's own playback.
- `src/pages/playroom/connect-4.astro` + `src/lib/connect-4.js` (page) + `connect-4-core.js` (rules + computer) + `src/styles/connect-4.css` (prefix `c4-`) - Connect 4 for the kids (/playroom/connect-4/; owner, Jan 2027; part of
  the Playroom, no login needed except Online). Computer (Easy is easy on purpose: a little kid should win most; Medium; Hard `LEVELS`) | Same screen (two kids taking turns) | Online. The pieces = the league's four Big Dots (flat copies in
  `src/components/playroom-art/dots/`; change a drawing = copy it there too), the winning four come forward and dance. Big things to tap; the board holds still under a finger (`touch-action:none`), the rest scrolls. Game, picks and wins stay on
  the device (localStorage `pr-connect4`). Sounds borrowed from washers-sound.js + run-or-pass-music.js (same mute as washers).
  Online = a kid in another house (owner: Izzy against Scarpitti's kids): `src/lib/playroom-match.js` + migration 108 `playroom_matches`, made for ANY game where two take turns: a new one (tic-tac-toe, ...) = a line in `GAMES` + its own page, no migration.
  Tap a kid who's on > a card "Izzy wants to play Connect 4!" (Play | Not now) on whatever Playroom page that kid has open (KidBar loads the file) > every move saved, so either can leave and keep playing. The page works out who won; the database only keeps
  the turns honest. Between kids only the site's reactions, never typed words; no bell notices. Two kids on one log in, on two devices, can play each other (the way to try it alone). `?kids=demo` = a made-up friend who plays back.
- `src/pages/[slug].astro` — placeholder for pages not rebuilt yet.

## Data
- THE WIX SITE IS STILL LIVE and shows some 440-data files (e.g. `docs/player-profiles.html`). Never change
  a file the Wix site uses to suit the new site: make a separate copy for the new site
  (`docs/site-player-profiles.html` = 12 members, 4 across; the Wix one stays 10 until 2027).
Live data comes from the `440-data` repo's GitHub Pages site
(`https://mykal792.github.io/440-data/`). This repo never talks to Yahoo.

## Design rules the owner set
- Follow `DESIGN.md` (official palette + rules; full design system linked there). Official
  colors only, plus tints of the greens and grays. Charcoal #333333, panel gray #e4e4e4, mint #8aebc1, loss red #ff697b (losing; #ed402e is only for QB / position pills and errors)
  (the code was moved to the official colors in Dec 2026). Kicker purple #A55CEC = K position pill only. Bonus violet #7b6ef6 = Weekly Bonus money only (owner, Dec 2026).
  Close X everywhere: a circle one step off its ground (white on gray panels, #e4e4e4 on white), gray
  #6f6f6c X, no outline (mint ring only for keyboard focus) - DESIGN.md > Close buttons.
  Strokes: three weights, all #e4e4e4 - thin 1px row rules (inset, never edge to edge), medium 2px
  panel dividers, thick 3px control/box borders (DESIGN.md > Strokes). Switches slide, never jump. Fonts: Rotundo (display), Madefor (text).
- Hover on tiles: black edge slides in, icon shrinks; tiles never grow.
- Switches: chunky, never thin (owner, Dec 2026). One height for the whole site in `src/styles/switches.css`; a new switch adds its class there. DESIGN.md > Switches; check with `scripts/switch-check.cjs`.
- Pills: all the same width (longest label); dark gray + white text on hover;
  no outline. No pills on phones.
- Menu panel drops over content (does not push it), full-width gray band with
  rounded bottom corners, grab handle to close. No sound.
- Keep the visible gaps between home sections equal.
- Page margins on phones: 16px from the screen edge on EVERY page (`--gut`, same as the
  header); tablets 20px. The page column is `--pageW` (Base.astro): screen minus margins, up to the
  desktop pill row - it no longer shrinks with the pills on tablets. New pages don't add side padding of their own; measure it on a 390px phone before
  shipping (DESIGN.md > Page margins).
- Bento boxes: when boxes sit in 2+ rows, the gaps between them line up top to bottom (one shared
  column grid for every row, e.g. 4 columns: 2 / 1 / 1 over 2 / 2). DESIGN.md > Bento boxes.
- Avatar grids: every row the same count (12 = 6+6, never 7+5). Use `data-even` and
  `src/lib/even-rows.js` (DESIGN.md > Avatar rows).
- Rotundo text is centered in every pill, tag, button and circle (even top/bottom padding,
  right padding minus the letter spacing; the font's ascent/descent overrides do the rest).
  DESIGN.md > Text in pills and circles. Check with `scripts/pill-check.cjs` (owner: EVERY pill, no exceptions; at DPR 2-3,
  scrolled into view). Where caps sat high, a small padding-top nudges them (draft.css: .dr-pos-long, desktop .dr-picks .dr-pos).
- Faces and names link to the member's profile site-wide via `src/lib/profile-link.js` (`pFace`, `pName`; keys from
  `window.S4_PROFILE_KEYS` in Base.astro): no underline, mint tint on a name / small lift on a face on hover, no link to
  the page you're on, never inside buttons, other links or tap controls (chat, poll answers, pickers, flip cards).
  Done: Updates (authors, comments, voters, viewers), Rivalry page, Champions grid. Owner's call: NO links in the
  games (Touchdown Syndicate, Rock Paper Scissors) or the standings/Weekly Winners flip cards; Wix-shared widgets left alone.
- Hovers/highlights: mint or a mint tint with charcoal on it, never the dark green; hover
  only on mouse devices.
- Drop-downs use ONE arrow everywhere: the solid rounded triangle from the Standings rows (DESIGN.md > Drop-down arrows).
  Every (i) is the same button with the classic serif i from `src/lib/info-mark.js` (DESIGN.md > Info buttons).
- Rules / explanations / formulas longer than a line go behind a small (i) info button (pop-up or drop-down),
  never as a block of text on the page (DESIGN.md > Rules and explanations go behind an (i)).

## Future: a multi-league platform (owner's goal)
The owner plans to turn this into ONE hosted platform any Yahoo league can join: connect their
league, import its history, and switch features on or off. Updates ship once, to everyone (not a
copy of the site per league). Building out 440 & Friends comes first; nothing is built for the
platform yet. But write new work so it can move over later without a rewrite:
- League facts (team count, fantasy weeks, scoring, payouts, bonus categories, draft type) belong
  in one settings place, not scattered through the code. When you touch something that hardcodes
  one, move it there as part of that work.
- Every league feature (Dot Pot, Squid Game, Touchdown Syndicate, weekly bonuses, Ryder Cup, ...)
  can be switched off cleanly.
- This league's art and history (avatars, songs, champion art, shelves, Wix archive, medalist
  overrides) are content shown by the code, never baked into it; every spot has a plain default
  when the content is missing.
- Data pulls work from a Yahoo league key and don't assume 10 teams, these weeks, this scoring,
  snake drafts or this league's managers.
- Supabase data (posts, polls, chat, notifications, settings) should be easy to keep walled off
  per league later.

## Launch day (done Dec 2026)
The site lives at https://www.440andfriends.com (bare domain forwards to www). deploy.yml builds with `SITE_BASE=/` and
`SITE_URL=https://www.440andfriends.com`; `public/CNAME` holds the domain; pages are indexable (Base.astro noindex defaults to
false); `public.site_url()` = the new address (migration 072). Domain registered at Whois, DNS at Cloudflare (moved off Wix's
nameservers Dec 2026; website records DNS only: GitHub Pages A/AAAA + www CNAME mykal792.github.io; Resend: resend._domainkey TXT,
send + rsend CNAMEs, _dmarc TXT; no MX). Wix is no longer involved. The old mykal792.github.io/440andfriends address forwards here.
Local builds without SITE_BASE still use /440andfriends.

- TD top switch: Make picks | Results | Leaderboard | The tab (#tab, what everyone owes). Leaderboard switch: Hit rate (default) | Vs the odds. "How it works" is always an (i) right after the page title (owner, Dec 2026: Syndicate, RPS, Squid Game board), never a section on the page.
  Page header: the menu tile's art (td-syndicate.svg, viewBox cut to the drawing) beside the title. Phones: title on two lines, art to
  its right, one unit. iPad/desktop (owner's mockup): title on one line, subtitle + switch under it on the left, art right of the switch.
  Its last bullet says when the odds show up (FanDuel posts Tue-Thu, some games later; 440-data pull_td.py checks Wed-Sat 9 AM ET + Sun 9/11 AM; a dash = not posted yet).

## Database updates (GitHub Action)
- `.github/workflows/database.yml` ("Database update", Actions tab, Run workflow only, never automatic).
  Steps: `check` (lists done/waiting), `apply` (runs waiting files in supabase/migrations),
  `first-time setup` (one time: marks 001-021, or 001-022, as already run by hand).
- Secrets SUPABASE_ACCESS_TOKEN (scoped, read-only + migrations) and SUPABASE_DB_PASSWORD are set by the owner in GitHub; never ask for them.
- `apply` refuses if 001 shows as waiting (setup not done), so the early files can never re-run on the live DB.
- Supabase CLI 3.x: commands target LOCAL unless `--remote`; keep `--remote -p` on every db command.
- Owner (Dec 2026): Claude may run `apply` itself after a "push it" (`gh api -X POST .../actions/workflows/database.yml/dispatches
  -f ref=main -f 'inputs[step]=apply'`), then check the run went green. Claude can't read Actions logs, but failed apply lines are
  copied into the run's annotations (check-runs/<job id>/annotations). `--include-all` runs a file numbered below one already applied.
