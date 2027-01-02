// Connect 4: the board and the computer player, no page (src/lib/connect-4.js draws it). A board = 42 cells, row by row from the top:
// 0 empty, 1 or 2 = whose piece. Rules: 7 across, 6 up, four in a row any way wins.
export const COLS = 7, ROWS = 6;
export const empty = () => new Array(COLS * ROWS).fill(0);
// every line of four on the board, and which of them run through each cell
const LINES = [], THRU = Array.from({ length: COLS * ROWS }, () => []);
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const er = r + dr * 3, ec = c + dc * 3; if (er >= ROWS || ec >= COLS || ec < 0) continue;
  const line = [0, 1, 2, 3].map((i) => (r + dr * i) * COLS + c + dc * i); LINES.push(line); line.forEach((i) => THRU[i].push(line));
}
// the cell a piece dropped in this column lands in (-1 = the column is full)
export const land = (b, c) => { for (let r = ROWS - 1; r >= 0; r--) if (!b[r * COLS + c]) return r * COLS + c; return -1; };
// the winning cells if the piece in cell i made four (five in a row gives all five), else null
export const won = (b, i) => { const hit = THRU[i].filter((l) => l.every((x) => b[x] === b[i])); return hit.length ? [...new Set(hit.flat())] : null; };
export const full = (b) => b.every(Boolean);
export const open = (b) => [3, 2, 4, 1, 5, 0, 6].filter((c) => !b[c]);   // columns with room, middle first

const WORTH = [0, 1, 6, 30];
function size(b, me) {   // how good the board looks for `me` with nobody at four yet
  let s = 0;
  for (const l of LINES) { let m = 0, o = 0; for (const i of l) { if (b[i] === me) m++; else if (b[i]) o++; } if (m && !o) s += WORTH[m]; else if (o && !m) s -= WORTH[o]; }
  return s;
}
function look(b, me, depth, lo, hi) {
  const cs = open(b); if (!cs.length) return 0; if (!depth) return size(b, me);
  for (const c of cs) { const i = land(b, c); b[i] = me; const w = won(b, i); b[i] = 0; if (w) return 10000 + depth; }
  let top = -Infinity;
  for (const c of cs) { const i = land(b, c); b[i] = me; const s = -look(b, 3 - me, depth - 1, -hi, -lo); b[i] = 0; if (s > top) top = s; if (s > lo) lo = s; if (lo >= hi) break; }
  return top;
}
// The computer. sees = how often it notices it can win, or that you're about to; deep = moves it thinks ahead; loose = how much
// it guesses, stray = how often it just drops one anywhere. Tried against a made-up kid who sees most wins and half the blocks: he wins about 2 in 3 on Easy, 1 in 4 on Medium, never on Hard.
export const LEVELS = {
  easy: { name: 'Easy', win: 0.4, block: 0.25, deep: 0, loose: 1 },       // for little kids: mostly guesses, misses a lot
  medium: { name: 'Medium', win: 0.7, block: 0.55, deep: 1, loose: 60, stray: 0.45 },
  hard: { name: 'Hard', win: 1, block: 1, deep: 6, loose: 0.5 },
};
export function think(board, me, level, rnd = Math.random) {
  const L = LEVELS[level] || LEVELS.medium, b = board.slice(), cs = open(b), wins = (who) => cs.find((c) => { const i = land(b, c); b[i] = who; const w = won(b, i); b[i] = 0; return w; });
  const mine = wins(me), his = wins(3 - me);
  if (mine != null && rnd() < L.win) return mine;
  const saw = his != null && rnd() < L.block; if (saw) return his;
  if (!L.deep || rnd() < (L.stray || 0)) return cs[Math.floor(rnd() * cs.length)];
  // a threat it missed stays missed, or looking ahead would find it anyway
  const pick = his != null && cs.length > 1 ? cs.filter((c) => c !== his) : cs;
  let best = pick[0], top = -Infinity;
  for (const c of pick) { const i = land(b, c); b[i] = me; const s = -look(b, 3 - me, L.deep, -Infinity, Infinity) + (3 - Math.abs(3 - c)) * 0.3 + rnd() * L.loose; b[i] = 0; if (s > top) { top = s; best = c; } }
  return best;
}
