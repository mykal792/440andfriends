# 440 & Friends design rules (short version)

Full design system (palette, type, shapes, drawings, samples):
https://claude.ai/artifact/Tqj5JAYXLRVeyMMQEw3TVA

## Official palette (owner, Dec 2026)
Only these, plus **tints of the greens and grays**:

| Name | Hex | Job |
|---|---|---|
| charcoal | `#333333` | text, outlines, dark buttons |
| white | `#FFFFFF` | grounds, text on charcoal |
| mint | `#8AEBC1` | the league color: fills, highlights, badges |
| green | `#2EB57B` | live/winning: online dot, chat glow |
| blue | `#0C9BD7` | info, links in graphics |
| orange | `#F4862C` | heads-up, deadlines |
| red | `#ED402E` | errors, delete; QB on the Dot Pot and position pills |
| loss red | `#FF697B` | losing: L pills, losses, negative numbers, money down |
| gray | `#BABABA` | disabled, thumbs-down (never text) |
| light gray | `#E4E4E4` | panels, 3px control borders |

Also official (owner, Dec 2026):

| Name | Hex | Job |
|---|---|---|
| gold | `#F6C835` | 1st place, trophies, champions |
| silver | `#E2E2E2` | 2nd place |
| bronze | `#CD905E` | 3rd place |
| squid pink | `#FB287E` | Squid Game only |
| kicker purple | `#A55CEC` | K position pill only |
| bonus violet | `#7B6EF6` | Weekly Bonus money only (bank bars, payout/dues keys); owner chose it over red, which read as money lost |

Gold, bronze and pink are fills and marks (medals, dots, badges), never small text on white
(gold 1.6:1, silver 1.3:1, bronze 2.7:1, pink 3.7:1). Charcoal text on gold is 8.0:1, on silver 9.8:1, on bronze 4.7:1.

Position pills (Rotundo, white letters): QB `#ED402E`, RB `#0C9BD7`, WR `#2EB57B`, TE `#F4862C`,
K `#A55CEC`, DST `#989898` (a gray tint).
Pills run a little tall (owner): about half as tall as wide, never skinny. Pills in a column of
numbers (+47, -26) are all one width, whatever the number.

Exception the owner approved: the standings chart's 12 team lines keep their own colors.

Tints in use: mint-pale `#E9FBF3`, gray-50 `#FAFAF9`, gray-100 `#F0F0EE`, gray-600 `#6F6F6C` (secondary text).

Text contrast: never white text on mint, green or orange. White on blue/red only at 24px+.
Exception (owner, Dec 2026): position pills (QB / RB / WR / TE / K / DST) always use white text, WR and TE included.
Red text on white only 18px bold+. `#BABABA` and `#808285` are not text colors (use gray-600).

The site's code uses only these (Dec 2026). Small red or green TEXT becomes charcoal with a red or green dot/icon beside it.
The only exception: black behind YouTube videos.

## Type
Rotundo (`'Rotundo 440'`): headings, buttons, pills, tabs, tags. UPPERCASE, 0.02–0.06em tracking.
Madefor (`'Madefor 440'`): everything people read. Body and inputs 16px; smallest 11px.
Don't let Rotundo take over (owner): titles, big numbers, years, short labels. Lists of names (players,
picks), legends and anything that's a sentence are Madefor - in caps (600, ~.03em) for names in a list.

## Shape
Pills (`999px`) for buttons, pills, tabs, inputs, badges. Panels 22px, cards/bubbles 16px, small 12px.
Charcoal outlines on drawings (stroke 2 on a 24px icon); mint fill; gray for "no".
Shadows only on floating things. Light mode only. Motion stops under reduce-motion. No sound.

## Page margins
Phones: everything sits **16px from the screen edge**, on every page, lined up with the header
(avatar on the left, MENU on the right). That is `--gut` (`max(4vw,16px)` in Base.astro), and the
page column `.s4-page` already applies it. A page or widget never adds its own side padding on
top of that (its outer wrapper gets `padding-left:0;padding-right:0`). The home page's 290px
phone column is scaled to the screen width minus 32px, so it lands on the same 16px.
Check it on every new page: on a 390px-wide phone, the page's boxes start at x=16 and end 16px
from the right.

## Where a page starts (owner, Dec 2026)
A page's title or banner sits close under the header: **32px below the dashed line** on iPad and
desktop, **20px under the header bar** on phones (`--page-top` in Base.astro, the `.s4-page` top
padding). Pages and widgets don't add their own space above the title. The home page has its own.

## Page titles carry art (owner, Dec 2026)
A page's title is never just words: it has its own lettering, or its menu icon right after it
(`PageArt.astro`; before it only where buttons already follow the title: Blackjack, Card Table; Standings has none), on one line with it on phones. The art's
bottom sits flush with the bottom of the letters, never below it, and it is only a little taller than they are (.9em; the capitals are .7em).

## Content widths on desktop (owner, Dec 2026)
The site is responsive, so nothing is stuck at the old Wix width, but nothing runs edge to edge on
a big screen either (only the footer and the menu panel are full-width bands). Three widths:
1. **Reading width, about 720px**: long text (rivalry stories, posts, comments, how-it-works copy).
   Wider lines are hard to read on any screen.
2. **Page width (default), about 1040–1090px**: `--pageW`, the page column. Most pages. Pages line up
   with each other as you move around the site.
3. **Wide, up to about 1200px**: data-heavy views (big tables, standings, records) when they gain from
   it. Only for layouts that use the room to show more: a drawing that just scales up looks zoomed
   in. Give it a real desktop layout instead (smaller type, panels side by side). The same goes for
   the home page's sections: they may go wider, but only with a desktop layout (smaller text and
   icons, more shown), never just zoomed. It should never feel zoomed in or oversized.
Phones and tablets: all three fill the screen minus the usual margins (16px phones, 20px tablets).
The header (logo/menu bar, pills, dashed line) spans the pill row (`--hdrW`), which on desktop runs a
little past the page column. On every page but home, the pills and dashed line stay pinned under
the header bar while you scroll (iPad and desktop; phones have no pills).

## Bento boxes (owner)
When boxes sit in two or more rows, the gaps between them (the vertical lines) line up top to bottom, at every screen size. Build every row on the same column grid with the same gap (e.g. 4 equal columns: a wide box spans 2, a pair spans 2 + 2, a sidebar 1 + 3), never 2fr 1fr 1fr over 1fr 1fr, which drifts by half a gap.
Check it on a tablet (1032px) and desktop: the left/right edges of the boxes above and below a gap
should match to the pixel. Phones stack, so a single column is fine there.

## Avatar rows
Whenever avatars (faces) sit in a grid, every row has the same number of them: the column count
always divides the number of faces. 12 people = 6+6, 4×3, 3×4 or 2×6, never 7+5. Mark the grid
`data-even="<min tile width px>"` and `src/lib/even-rows.js` (loaded on every page) picks the
columns. If the count is prime (11, 7, 5), make it even: add a useful tile (the Rock Paper
Scissors challenge picker adds "Surprise me" as the 12th), let the tiles shrink into one row,
or show a list.

## Text in pills and circles
Rotundo text sits **dead center** in every pill, tag, badge, button and circle, round or oblong:
same space above and below the letters, same space left and right. Never low, never left.
- The Rotundo `@font-face` (Base.astro, updates.astro) sets `ascent-override:85%;
  descent-override:15%;line-gap-override:0%`, so the capitals sit in the middle of the line in
  every browser. (The font file has two sets of heights; Safari and Chrome picked different
  ones, so text was low on iPhones.) Any new page or widget that loads Rotundo itself copies
  those three lines.
- Pills get EVEN top and bottom padding (`5px 10px`, not `5px 10px 4px`).
- Letter spacing leaves a gap after the last letter: take it off the right padding
  (`padding:5px calc(10px - .06em) 5px 10px` with `letter-spacing:.06em`).
- A single letter or number in a circle (a "?" or a round count): `display:grid;place-items:center`
  plus `text-box:trim-both cap alphabetic` under `@supports`.
- Check it by measuring the letters, not the box: `node scripts/pill-check.cjs <page urls>` (with
  `astro preview` running) finds every Rotundo pill on a phone-sized page and flags any whose
  letters sit more than 0.6px off center. Small fixes after that are fine (a half-pixel more on top).

## Strokes (lines and borders)
Three weights only, all light gray `#E4E4E4` unless a drawing needs charcoal:
- **thin 1px** - the rule between rows of a list or table (draft picks, bell rows, settings rows, RPS
  tables). Rules stop at the card's inner margin (16px phone, 24px desktop), never edge to edge.
- **medium 2px** - a rule that splits a panel into parts (chat header/footer bars, a card's foot,
  the line after a small heading like YEARS); also icon outlines and the close X.
- **thick 3px** - borders on controls and boxes: inputs, outline buttons, chips, poll and post boxes,
  the breaks between posts in the Updates list.
Widget art (the SVG widgets from 440-data) keeps its own drawn strokes.

## Boxes (owner, Dec 2026)
A section box is white with a **3px `#E4E4E4` stroke** and rounded corners (22px desktop/iPad, 20px
phones), sitting straight on the white page: the Draft page's look (`.dr-card`, `.dr-round`), now
also Records. No thick gray bezel (a white card on a gray panel) - that was the old Wix look. Inside
a box, a 2px rule under its heading and 1px rules between rows. Boxes run to the page margins.
SVG widgets draw the same box with `vector-effect: non-scaling-stroke`, so the line is 3 real
pixels at any size (440-data `site-record-book.html` `card()`).

## Close buttons
One close X everywhere (drawers, sheets, chat, games): a plain circle a step off its ground - white on
gray panels, light gray `#E4E4E4` on white - with a gray `#6F6F6C` X (2px, round ends). No outline or
ring; a mint focus ring only for keyboard focus. 32-40px.

## Hover and highlights
Hover and "it's your turn" highlights use mint or a mint tint, with charcoal text and icons on
them. Don't use the dark green (#2EB57B) for hovers, buttons or highlights; keep it rare. Tap
devices skip hover looks (`@media (hover:hover)`), so a tapped button doesn't stay lit.

## Switches and toggles
The pill inside any switch or toggle **slides** from one side to the other (about 0.3s, a slight
overshoot: `cubic-bezier(.3,1.2,.5,1)`). It never jumps. On/off switches: the knob slides and turns
mint on charcoal. Two- or three-way switches (League | DMs, Posts | Polls, Right away | Once a day):
one dark pill moves behind the labels; the labels just change color. The same goes for a
list of choices (the draft drawer's YEARS column: the charcoal pill slides up and down). If the switch is redrawn on a
change, play the slide as an animation from the old side. Under reduce-motion it just moves.

Size (owner, Dec 2026: no thin sliders, a little taller and chunkier): the dark pill is 38px tall (track 46px); 34px (track 40-42px) on
a small switch that shares a line with a title or sits inside a box. One place sets it for the whole site: `src/styles/switches.css`; a
new switch adds its class there. At least 10px between a word and the end of its pill, on phones too (shrink the type a step before
squeezing it), and the letters centered top to bottom. Check: `scripts/switch-check.cjs` (LOW / TIGHT / OFF).

## Drop-down arrows (owner, Dec 2026)
Anything that opens or folds (a row, a list, a menu) uses ONE arrow: the solid rounded triangle from the
Standings rows (light gray #c4c4c4; points down when closed, up when open, turns smoothly). Never a thin
stroke chevron or a text arrow. The path: `M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90
Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z` (viewBox 0 0 9.3 15.6, rotated -90deg closed /
90deg open). Sort arrows in table headers are the small solid triangle next to the header.

## Info buttons (owner, Dec 2026)
Every (i) is the same button: a 24px circle (#e4e4e4, gray #6f6f6c mark; charcoal with white mark when open;
mint on hover) holding the classic serif i (dot, a flag top left, a base; owner Dec 2026, it reads as "info"
better than the old dot + bar), never a typed letter. ONE drawing: `src/lib/info-mark.js` (`I_MARK`, `I_PATH`).
Sits right of the section title. A quieter one (smaller, #f0f0ee with a lighter mark) is fine where it sits
inside a control's label, e.g. the home "Ask the Football Gods" bar.

## Rules and explanations go behind an (i) (owner, Dec 2026)
Any block of text that explains rules, a formula or how a section works (more than a short line)
goes behind a small (i) info button next to that section's title: tap it and a small pop-up or
drop-down shows the text; tap again (or the X / outside) to close. Pages never show big blocks of
explanation text up front. A short one-line caption under a chart or table is fine.
