# 440 & Friends design rules (short version)

Full design system (palette, type, shapes, drawings, samples):
https://claude.ai/artifact/Tqj5JAYXLRVeyMMQEw3TVA

## Official palette (owner, Dec 2026)
Only these nine, plus **tints of the greens and grays**:

| Name | Hex | Job |
|---|---|---|
| charcoal | `#333333` | text, outlines, dark buttons |
| white | `#FFFFFF` | grounds, text on charcoal |
| mint | `#8AEBC1` | the league color: fills, highlights, badges |
| green | `#2EB57B` | live/winning: online dot, chat glow |
| blue | `#0C9BD7` | info, links in graphics |
| orange | `#F4862C` | heads-up, deadlines |
| red | `#ED402E` | errors, delete, losing |
| gray | `#BABABA` | disabled, thumbs-down (never text) |
| light gray | `#E4E4E4` | panels, 3px control borders |

Tints in use: mint-pale `#E9FBF3`, gray-50 `#FAFAF9`, gray-100 `#F0F0EE`, gray-600 `#6F6F6C` (secondary text).

Text contrast: never white text on mint, green or orange. White on blue/red only at 24px+.
Red text on white only 18px bold+. `#BABABA` and `#808285` are not text colors (use gray-600).

Not yet migrated in code: `#2d2d2d` (→ `#333333`), `#1fbf75`/`#1f9e6a` (→ green `#2EB57B`),
`#c0503a`/`#e5484d` (→ red `#ED402E`), `#808285`/`#9a9a98` text (→ gray-600).

## Type
Rotundo (`'Rotundo 440'`): headings, buttons, pills, tabs, tags. UPPERCASE, 0.02–0.06em tracking.
Madefor (`'Madefor 440'`): everything people read. Body and inputs 16px; smallest 11px.

## Shape
Pills (`999px`) for buttons, pills, tabs, inputs, badges. Panels 22px, cards/bubbles 16px, small 12px.
Charcoal outlines on drawings (stroke 2 on a 24px icon); mint fill; gray for "no".
Shadows only on floating things. Light mode only. Motion stops under reduce-motion. No sound.
