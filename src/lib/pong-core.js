// Beer pong (/pong/), the rules and the flight. No page in here, so node can run it too (scripts/pong-check.mjs).
// Feet and seconds. The table top (the plexiglass) is y = 0. The man throwing stands at z = 0 and throws toward z = LEN; x = right. Whoever throws, it's always his own view of it.
// A throw is saved as [x0, vx, vy, vz, cup]: cup = the number of the cup it went in, -1 = none. [line, 1, 0, 0, -2] = a re-rack (line 1 = three in a straight line). Everybody who watches flies it again: only + - * / and
// square roots in fly(), so every phone gets the very same bounce and the cups end up in the very same spots. The page trusts the saved cup.
export const LEN = 5.8, LONG = 6.8, WIDE = 2, TABLE = 2.35;                    // the table (shorter than a real one: 8 feet looked like a football field, owner, Dec 2026), and how high it stands over the grass
// LONG = the 10 cup table (owner, Jan 2027: a bit longer, so a bit harder). `len` in here = which table; a 10 cup match from before that stays on the short one (pong_matches.long, migration 106)
export const R = 0.0656;                                           // the ball (40 mm)
export const CUP = { top: 0.155, bot: 0.1, h: 0.4, beer: 0.23 };
export const HAND = [1.3, -0.1];                                   // where it leaves the hand: over the edge of the table
export const RERACK = -2, isRerack = (t) => t[4] === RERACK;
const G = 32.2, AIR = 0.036, LOFT = 11.6, GAP = 0.319, ROW = 0.277, back = (len) => len - 0.3, mid = (len) => back(len) - ROW * 1.5;      // AIR = a ping-pong ball slows down a lot
const BUSH = 2.5;                                             // the bushes, this far behind the table, stop a ball that goes long
const r3 = (n) => Math.round(n * 1000) / 1000, r4 = (n) => Math.round(n * 1e4) / 1e4;

/* ---------- the racks ---------- */
const rows = (l, z) => l.flatMap((n, r) => Array.from({ length: n }, (_, i) => [r4((i - (n - 1) / 2) * GAP), r4(z - r * ROW)]));     // from the back row to the front
export const full = (n, len = LEN) => rows(n === 6 ? [3, 2, 1] : n === 3 ? [2, 1] : [4, 3, 2, 1], n === 10 ? back(len) : back(len) - ROW * 0.5).map(([x, z], i) => ({ i, x, z }));
// one re-rack a side: a diamond at 4, a triangle at 3, or three in a straight line (his pick; owner, Jan 2027), 2 in a row (one behind the other) at 2, the last one goes to the back of the table
// (it was the middle until Jan 2027). t = the saved re-rack: [line, 1, ...]; the old ones are all zeros and keep the spots they had, so a game saved before plays back the same
export const SHAPES = { 4: 'Diamond', 3: 'Triangle', 2: 'Two in a row', 1: 'To the back', line: 'Maryland I' };
export const rerack = (line) => [line ? 1 : 0, 1, 0, 0, RERACK], shape = (n, t) => SHAPES[n === 3 && t[0] === 1 ? 'line' : n];
const col = (n, len) => Array.from({ length: n }, (_, i) => [0, r4(mid(len) + GAP * ((n - 1) / 2 - i))]);      // one behind the other, from the back
export const reracked = (cups, t = [0, 1], len = LEN) => { const n = cups.length, m = mid(len), at = n === 6 ? full(6, len).map((c) => [c.x, c.z]) : n === 4 ? rows([1, 2, 1], m + ROW) : n === 3 ? (t[0] === 1 ? col(3, len) : rows([2, 1], m + ROW * 0.5)) : n === 2 ? col(2, len) : [[0, r4(t[1] === 1 ? back(len) : m)]]; return cups.map((c, j) => ({ i: c.i, x: at[j][0], z: at[j][1] })); };
export const middle = mid;
// the 10 cup table sets itself up again when 6 are left, in their triangle, and that isn't his one re-rack (owner, Jan 2027)
export const SELF = 6, selfRack = (was, now, he) => was.len === LONG && was.s.n[he] === SELF + 1 && now.n[he] === SELF;

// the empties: a cup he had to drink goes on his right hand side of the table, in a row from his own end (owner, Dec 2026). They're really there: a wild one can knock into them
export const empties = (n, len = LEN) => Array.from({ length: Math.max(0, n) }, (_, j) => ({ i: -2 - j, x: -0.835, z: r4(len - 0.2 - j * 0.325) }));

/* ---------- a push of the finger -> a throw ---------- */
// The speeds that bring it down through the rim's height at (tx, tz)
function lob(x0, tx, tz) {
  let vx = (tx - x0) * 1.15, vz = (tz - HAND[1]) * 1.15;
  for (let k = 0; k < 7; k++) {
    let x = x0, y = HAND[0], z = HAND[1], a = vx, b = LOFT, c = vz; const dt = 1 / 480;
    for (let i = 0; i < 1500; i++) { const s = AIR * Math.sqrt(a * a + b * b + c * c); a -= a * s * dt; b -= (G + b * s) * dt; c -= c * s * dt; x += a * dt; y += b * dt; z += c * dt; if (b < 0 && y <= CUP.h) break; }
    vz *= (tz - HAND[1]) / (z - HAND[1]); vx += (tx - x) * 1.15;
  }
  return [r3(x0), r3(vx), LOFT, r3(vz)];
}
const HARD = 0.36, HELP = 0.34;                                     // HARD: under 1 = kinder than real life. HELP = how much of a near miss is taken off toward the nearest cup
// speed = 1 is just right for the middle of the rack, tx = where across the table he aimed, x0 = where he let go
export function toss(speed, tx, x0, cups, len = LEN, help = HELP) {
  let z = HAND[1] + (mid(len) - HAND[1]) * Math.pow(Math.max(0.05, Math.min(6, speed)), HARD), x = Math.max(-2.2, Math.min(2.2, tx)), best = 0.42, to = null;
  for (const c of cups) { const d = Math.sqrt((c.x - x) * (c.x - x) + (c.z - z) * (c.z - z)); if (d < best) { best = d; to = c; } }
  if (to) { x += (to.x - x) * help; z += (to.z - z) * help; }
  return lob(x0, x, z);
}
export const at = lob;

/* ---------- the flight ---------- */
// luck, but the same luck on every phone: the numbers of the throw itself are the seed
function luck(t) { let s = 1; for (const n of t.slice(0, 4)) s = (s * 7919 + Math.round(n * 1000) + 200000) % 2147483647; s = s || 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; f(); f(); return f; }
const PUSH = 0.085;            // the ball's weight next to a cup of beer's (a touch more than real life, so you can see it)
const STICK = 0.2;             // softer than this and the cup only wobbles, it doesn't slide
// Gives back every frame (60 a second): path = the ball [x, y, z], racks = every cup [x, z, lean x, lean z, dent, dent x, dent z]; the sounds; which cup it went in (-1 = none) and where the cups stand now.
export function fly(t, rack, gone = 0, len = LEN) {      // gone = how many empties stand on the side
  const lk = luck(t), dt = 1 / 480, H = CUP.h, cups = gone ? [...rack, ...empties(gone, len)] : rack;
  let x = t[0], y = HAND[0], z = HAND[1], vx = t[1], vy = t[2], vz = t[3], made = -1, wet = 0, dead = 0, rest = 0;
  const C = cups.map((c) => ({ i: c.i, x: c.x, z: c.z, vx: 0, vz: 0, lx: 0, lz: 0, wx: 0, wz: 0, q: 0, qv: 0, qx: 1, qz: 0, mu: 4 + 9 * lk() }));      // mu = how wet the table is under it
  const path = [[x, y, z]], snap = () => C.map((c) => [c.x, c.z, c.lx, c.lz, c.q, c.qx, c.qz]), racks = [snap()], hits = [];
  const hit = (k, s, v) => { if (v > 0.4 && !(hits.length && hits[hits.length - 1][0] === k && s - hits[hits.length - 1][1] < 0.04)) hits.push([k, s, Math.min(1, v / 13)]); };
  // the ball against a cup: n = away from the plastic, e = bounce, up = how high on the cup
  const knock = (c, nx, ny, nz, deep, e, up, s, kind) => {
    x += nx * deep; y += ny * deep; z += nz * deep;
    const rx = vx - c.vx - c.wx * up, ry = vy, rz = vz - c.vz - c.wz * up, vn = rx * nx + ry * ny + rz * nz; if (vn >= 0) return;
    const j = -(1 + e) * vn; vx += j * nx; vy += j * ny; vz += j * nz;
    const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz; vx -= tx * 0.06; vy -= ty * 0.06; vz -= tz * 0.06;
    const p = j * PUSH, h = Math.sqrt(nx * nx + nz * nz), k = p * h;
    // it slides if it was hit hard enough, always rocks, and the plastic gives where it was hit
    if (k > STICK) { c.vx -= p * nx; c.vz -= p * nz; }
    c.wx -= p * nx * 5.5 * up / H; c.wz -= p * nz * 5.5 * up / H;
    if (ny > 0.2) { const dx = x - c.x, dz = z - c.z, d = Math.sqrt(dx * dx + dz * dz) || 1; c.wx += dx / d * p * ny * 2.6; c.wz += dz / d * p * ny * 2.6; }
    if (h > 0.01) { c.qx = nx / h; c.qz = nz / h; } c.qv += Math.min(9, p * 9);
    hit(kind, s, -vn);
  };
  let i = 1;
  for (; i < 480 * 5; i++) {
    const s = i * dt;
    if (made < 0) {
      const v = AIR * Math.sqrt(vx * vx + vy * vy + vz * vz); vx -= vx * v * dt; vy -= (G + vy * v) * dt; vz -= vz * v * dt;
      x += vx * dt; y += vy * dt; z += vz * dt;
      if (y < H + R + 0.02 && y > 0) for (const c of C) {
        const cx = c.x + c.lx * y, cz = c.z + c.lz * y, dx = x - cx, dz = z - cz, d = Math.sqrt(dx * dx + dz * dz) || 1e-6; if (d > CUP.top + R + 0.02) continue;
        const ux = dx / d, uz = dz / d, wall = CUP.bot + (CUP.top - CUP.bot) * Math.min(1, y / H);
        const o = d - CUP.top, u = y - H, far = Math.sqrt(o * o + u * u) || 1e-6, lip = R + 0.007;
        if (far < lip) knock(c, ux * o / far, u / far, uz * o / far, lip - far, 0.42 + 0.2 * lk(), H, s, 'rim');
        else if (y < H) {
          if (d > wall && d - wall < R) knock(c, ux * 0.991, -0.13, uz * 0.991, R - d + wall, 0.45, y, s, 'cup');
          else if (d < wall) {
            if (wall - d < R) knock(c, -ux * 0.991, 0.13, -uz * 0.991, R - wall + d, 0.3, y, s, 'in');
            if (c.i >= 0 && y - R * 0.6 < CUP.beer) { made = c.i; wet = s; hits.push(['splash', s, Math.min(1, Math.max(0.3, -vy / 12))]); c.wx += vx * 0.05; c.wz += vz * 0.05; c.vx += vx * 0.02; c.vz += vz * 0.02; }
          }
        }
      }
      if (z > len + BUSH) { z = len + BUSH; vz *= -0.15; vx *= 0.4; }
      // the plexiglass, then the lawn
      const on = Math.abs(x) < WIDE / 2 + 0.01 && z > -0.01 && z < len + 0.01;
      if (on && y < R && y > -0.12) {
        y = R; if (vy < -0.35) { hit('table', s, -vy); vy = -vy * (0.74 + 0.08 * lk()); vx = vx * 0.9 + (lk() - 0.5) * 0.12; vz *= 0.88; } else { vy = 0; vx *= 0.9985; vz *= 0.9985; if (vx * vx + vz * vz < 0.01) rest++; }
      } else if (y < R - TABLE) { y = R - TABLE; if (vy < -1) hit('grass', s, -vy); vy = -vy * 0.32; vx *= 0.6; vz *= 0.6; dead = dead || s; }
    } else {
      // in the beer: it dunks, pops back up and floats
      const c = C.find((k) => k.i === made), up = CUP.beer + R * 0.25, lim = CUP.bot + (CUP.top - CUP.bot) * (CUP.beer / H) - R;
      vy += ((up - y) * 420 - vy * 15) * dt; vx += ((c.vx - vx) * 6) * dt; vz += ((c.vz - vz) * 6) * dt; x += vx * dt; y += vy * dt; z += vz * dt;
      const dx = x - c.x - c.lx * y, dz = z - c.z - c.lz * y, d = Math.sqrt(dx * dx + dz * dz) || 1e-6; if (d > lim) { const v = (vx * dx + vz * dz) / d; x -= dx / d * (d - lim); z -= dz / d * (d - lim); if (v > 0) { vx -= 1.5 * v * dx / d; vz -= 1.5 * v * dz / d; c.wx += v * dx / d * 0.12; c.wz += v * dz / d * 0.12; } }
      if (y < R * 0.9) y = R * 0.9;
    }
    // the cups: sliding, bumping into each other, rocking back up straight, the dent popping back out
    let busy = 0;
    for (const c of C) {
      const v = Math.sqrt(c.vx * c.vx + c.vz * c.vz); if (v > 0) { const slow = Math.max(0, 1 - c.mu * dt / v); c.vx *= slow; c.vz *= slow; c.x += c.vx * dt; c.z += c.vz * dt; busy = 1; }
      c.wx += (-c.lx * 900 - c.wx * 9) * dt; c.wz += (-c.lz * 900 - c.wz * 9) * dt; c.lx += c.wx * dt; c.lz += c.wz * dt; c.qv += (-c.q * 5200 - c.qv * 26) * dt; c.q += c.qv * dt;
      const ex = WIDE / 2 - CUP.bot, ez = len - CUP.bot; if (Math.abs(c.x) > ex) { c.x = c.x > 0 ? ex : -ex; c.vx = 0; } if (c.z > ez) { c.z = ez; c.vz = 0; }
      if (Math.abs(c.lx) + Math.abs(c.lz) > 0.004) busy = 1;
    }
    for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      const p = C[a], q = C[b]; if (!p.vx && !p.vz && !q.vx && !q.vz) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-6, m = CUP.top * 2; if (d >= m) continue;
      const nx = dx / d, nz = dz / d, o = (m - d) / 2; p.x -= nx * o; p.z -= nz * o; q.x += nx * o; q.z += nz * o;
      const v = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz; if (v > 0) { const j = v * 0.62; p.vx -= j * nx; p.vz -= j * nz; q.vx += j * nx; q.vz += j * nz; q.wx += j * nx * 2; q.wz += j * nz * 2; hit('cup', s, v * 6); }
    }
    if (i % 8 === 0) { path.push([x, y, z]); racks.push(snap()); }
    if (made >= 0 ? s - wet > 0.75 && !busy || s - wet > 1.4 : (dead && s - dead > 0.45) || rest > 60) break;
  }
  return { path, racks, hits, made, end: [x, y, z], cups: C.filter((c) => c.i >= 0).map((c) => ({ i: c.i, x: r4(c.x), z: r4(c.z) })) };
}
// what to say about a miss
export function missed(r, cups) {
  if (r.hits.some(([k]) => k === 'rim')) return 'Rim'; if (r.hits.some(([k]) => k === 'cup')) return 'Off the cup';
  const p = r.path.find((q, i) => i > 20 && q[1] < CUP.h) ?? r.end, xs = cups.map((c) => c.x), zs = cups.map((c) => c.z);
  return p[2] < Math.min(...zs) - 0.1 ? 'Short' : p[2] > Math.max(...zs) + 0.1 ? 'Long' : p[0] < Math.min(...xs) ? 'Left' : p[0] > Math.max(...xs) ? 'Right' : 'Miss';
}

/* ---------- the rules (the guys' own; owner, Dec 2026) ----------
   Two balls a turn. Both in = the balls come back. A cup comes off the table when it's hit, except the last one.
   The last cup: both balls in it = over, no redemption. One ball in it = the other side's redemption: they shoot until they miss.
   The last two cups on back to back balls: the balls come back and the last cup has to be hit once more to end it on the spot; miss both = redemption.
   Redemption clears the table = overtime: 3 cups each, whoever got there first shoots first, a fresh re-rack each.
   One re-rack a side per game, before the first ball of a turn (or any ball of redemption), with 4, 3, 2 or 1 left.
   Two on two: one ball each; in redemption they take turns. pong_state() in migration 103 does the very same: change both. */
export const other = (k) => (k === 'a' ? 'b' : 'a'), OT = 3;
export const begin = (size = 6) => ({ n: { a: size, b: size }, up: 'a', ball: 0, got: 0, last: false, again: false, red: false, ot: 0, rr: { a: 1, b: 1 }, man: 0, turn: 0, winner: null });      // n = cups still standing in front of each side; last = the last cup has been hit; got = made this turn
export const canRerack = (s) => !s.winner && s.rr[s.up] > 0 && !s.last && (s.red || s.ball === 0) && s.n[other(s.up)] <= 4;
export function step(s0, cup) {
  const s = { ...s0, n: { ...s0.n }, rr: { ...s0.rr } }, me = s.up, he = other(me); if (s.winner) return s;
  if (cup === RERACK) { s.rr[me]--; return s; }
  const pass = (k) => { s.up = k; s.ball = 0; s.got = 0; s.man = 0; s.last = false; s.again = false; s.turn++; }, hit = cup >= 0;
  if (s.red) {
    if (!hit) { s.winner = he; return s; }
    s.n[he]--; s.man = 1 - s.man;
    if (!s.n[he]) { s.ot++; s.red = false; s.n = { a: OT, b: OT }; s.rr = { a: 1, b: 1 }; pass(he); }
    return s;
  }
  if (hit) { if (s.n[he] > 1) s.n[he]--; else if (s.last) { s.winner = me; return s; } else s.last = true; s.got++; }
  if (s.ball === 0) { s.ball = 1; s.man = 1; return s; }
  const both = s.got === 2;
  if (s.last && !both) { s.n[he] = 0; s.red = true; const r = true; pass(he); s.red = r; }
  else if (both) { s.again = s.last; s.ball = 0; s.got = 0; s.man = 0; s.turn++; }
  else pass(he);
  return s;
}
// how many empties side k has beside him
export const gone = (w, k) => (w.s.ot ? OT : w.size) - w.s.n[k];
// The whole match so far: the rules + where every cup stands. racks.a = the cups in front of side a, the way side b sees them. Give it what it gave you last time and it only does the new ones.
export function play(moves, size = 6, was = null, len = LEN) {
  let w = was ?? { k: 0, size, len, s: begin(size), racks: { a: full(size, len), b: full(size, len) } };
  for (let i = w.k; i < moves.length; i++) w = next(w, moves[i]).w;
  return w;
}
export function next(w, t, flight = null) {
  const s = step(w.s, t[4]), he = other(w.s.up), racks = { ...w.racks }; let r = flight;
  if (isRerack(t)) racks[he] = reracked(racks[he], t, w.len);
  else { r ??= fly(t, racks[he], gone(w, he), w.len); racks[he] = r.cups; if (t[4] >= 0 && w.s.n[he] > (w.s.red ? 0 : 1)) racks[he] = racks[he].filter((c) => c.i !== t[4]); }
  if (selfRack(w, s, he)) racks[he] = reracked(racks[he], undefined, w.len);
  if (s.ot > w.s.ot) { racks.a = full(OT, w.len); racks.b = full(OT, w.len); } else if (s.red && !w.s.red) racks[he] = [];
  return { w: { k: w.k + 1, size: w.size, len: w.len, s, racks }, r };
}
