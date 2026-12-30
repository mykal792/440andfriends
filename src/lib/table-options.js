// The row over both card tables is two buttons, Lobby and Options (owner, Dec 2026: "there's just a lot going on at the top").
// Options opens a few tiles under the row, a tile opens its own panel under those. Look: poker-top.css.
export const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="7" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="8" cy="17" r="2.8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
export const optBtn = (open) => `<button class="pk-lob pk-opt pk-d" data-x="options" aria-expanded="${open}">${GEAR}Options</button>`;
// tiles: [{ x: the data-x a tap sends, label, on: its panel is open, off: can't be used now }]
export const optTiles = (tiles) => `<div class="pk-opts">${tiles.map((t) => `<button class="pk-b ghost pk-d${t.on ? ' on' : ''}" data-x="${t.x}"${t.on == null ? '' : ` aria-expanded="${t.on}"`}${t.off ? ' disabled' : ''}>${t.label}</button>`).join('')}</div>`;
