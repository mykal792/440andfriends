// Washers (/washers/), the rules and the flight. No page in here, so node can run it too (scripts/washers-odds.mjs).
// Feet and seconds. The box sits at 0,0; x = right, y = up, z = away from you. You stand at z = -START.
// A toss is saved as [x0, vx, vz, points] and flown again by whoever watches it: only + - * / and square roots in fly(), so every phone gets
// the very same flight. Never change fly() or BOX for tosses already saved without keeping `points` (the page trusts the saved points).
import { YARD_RADIO } from '../data/league.js';
export const PER = 4;                                     // washers a turn
export const BOX = { out: 0.68, in: 0.61, h: 0.5, floor: 0.05, can: 0.235, canH: 0.46 }, RING = 0.1, THICK = 0.024;
export const START = 6.3, HAND = 2.35, WALL = 2.1, LOFT = 8.2, G = 24;        // WALL = the bushes along the house, right behind the box. LOFT: a slow, low lob: higher and it leaves the top of the picture
// the boombox on the walk by the steps (yard-boom.js). It's really there (owner, Jan 2027: a washer went right through it): x = its middle, z = its front, w = how wide the picture is, half + deep = the solid part,
// top = the handle, low = the corners beside the handle
export const BOOMBOX = { x: -1.62, z: 0.55, w: 1.3, half: 0.604, deep: 0.38, top: 0.83, low: 0.65 };
const AIR = (LOFT + Math.sqrt(LOFT * LOFT + 2 * G * (HAND - BOX.h))) / G;                // seconds until it's down at the top of the box
const r3 = (n) => Math.round(n * 1000) / 1000;

// A toss aimed at the can (the computer's). speed = 1 is just right for the can, off = how far off the line to the can it went, x0 = where he let go
const HARD = 0.52, SIDE = 0.5;                            // under 1 = kinder than real life
export function toss(speed, off, x0 = 0) {
  const far = START * Math.pow(Math.max(0.05, Math.min(6, speed)), HARD);
  return [r3(x0), r3((-x0 + far * Math.max(-1.2, Math.min(1.2, off)) * SIDE) / AIR), r3(far / AIR)];
}

// His finger: the washer goes the way he pushed, seen from above, from wherever he let go (owner, Jan 2027: held to the left and pushed right, it flew left). slope = right per up on the screen
export function flick(speed, slope, x0 = 0) {
  const far = START * Math.pow(Math.max(0.05, Math.min(6, speed)), HARD);
  return [r3(x0), r3(far * Math.max(-0.8, Math.min(0.8, slope)) / AIR), r3(far / AIR)];
}

// How it bounces is luck, but the same luck on every phone: the numbers of the toss itself are the seed.
function luck(t) { let s = 1; for (const n of t) s = (s * 7919 + Math.round(n * 1000) + 100000) % 2147483647; s = s || 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; f(); f(); return f; }
// Flies it. A washer comes in flat with a wobble, lands on some part of its edge, and turns over (tip = how far it has rolled over, spin = which way it faces;
// both only for the eyes) and kicks off to whichever side (owner, Dec 2026: it landed too flat). there = washers already lying there (from earlier fly()s). Gives back every frame (60 a second), the sounds and where it ended up.
export function fly([x0, vx0, vz0], there = []) {
  const B = BOX, M = BOOMBOX, dt = 1 / 240, inCan = there.filter((w) => w.zone === 'can').length;
  let x = x0, y = HAND, z = -START, vx = vx0, vy = LOFT, vz = vz0, zone = 'out', still = 0, lift = 0, tip = 0, spin = 0, roll = 0, round = 9, down = false;
  const lk = luck([x0, vx0, vz0]), side = () => lk() * 2 - 1;
  const path = [[x, y, z, 0.2, 0]], hits = [], hit = (k, t, v) => { if (v > 0.35 && !(hits.length && hits[hits.length - 1][0] === k && t - hits[hits.length - 1][1] < 0.05)) hits.push([k, t, Math.min(1, v / 14)]); };
  // it hit something this hard: a kick to the side and a tumble
  const bounce = (v, kick, turns) => { const k = Math.min(1, v / 12); vx += side() * kick * k; vz += side() * kick * k; roll = (roll < 0 || (!roll && lk() < 0.5) ? -1 : 1) * (0.35 + 0.65 * lk()) * turns * k; round = side() * 7; down = true; };
  for (let i = 1; i < 240 * 5; i++) {
    const t = i * dt, py = y, px = x, pz = z;
    vy -= G * dt; x += vx * dt; y += vy * dt; z += vz * dt;
    const m = Math.max(Math.abs(x), Math.abs(z));
    let floor = 0.012, soft = 0.24, drag = 0.5, name = 'grass';
    if (zone === 'out') {
      if (py > B.h && y <= B.h && m < B.out + RING * 0.5) {
        if (m < B.in - 0.03) zone = 'box';
        else {                                             // the top edge of a board: in or out, whichever side more of it is on
          const away = m > (B.out + B.in) / 2 ? 1 : -1, ax = Math.abs(x) > Math.abs(z); hit('wood', t, -vy); bounce(-vy, 1.6, 26);
          vy = -vy * 0.3; y = B.h + 0.002; vx *= 0.35; vz *= 0.35;
          if (ax) vx = (x > 0 ? 1 : -1) * away * 1.3; else vz = (z > 0 ? 1 : -1) * away * 1.3;
        }
      } else if (y < B.h && m < B.out + RING) {            // into the side of the box
        const w = B.out + RING; hit('wood', t, Math.sqrt(vx * vx + vz * vz) * 1.5);
        if (Math.abs(px) >= w) { x = px > 0 ? w : -w; vx *= -0.25; vz *= 0.6; } else if (Math.abs(pz) >= w) { z = pz > 0 ? w : -w; vz *= -0.25; vx *= 0.6; }
        else if (Math.abs(x) > Math.abs(z)) { x = x > 0 ? w : -w; vx *= -0.25; } else { z = z > 0 ? w : -w; vz *= -0.25; }
      }
      else if (YARD_RADIO.on && y < M.top && Math.abs(x - M.x) < M.half + RING && z > M.z - RING && z < M.z + M.deep + RING) {      // the boombox: over the top of it or back off it
        const dx = x - M.x, top = Math.abs(dx) < 0.52 ? M.top : M.low, v = Math.sqrt(vx * vx + vz * vz), w = M.half + RING;
        if (py >= top && y < top) {                        // down on top: it hops on, and never stays up there
          hit('boom', t, -vy); bounce(-vy, 1.8, 24); y = top + 0.002; vy = Math.max(1.1, -vy * 0.38); vx *= 0.7; vz *= 0.7;
          const go = vz > 0.5 ? 1 : vz < -0.5 ? -1 : z > M.z + M.deep / 2 ? 1 : -1; if (vz * go < 1.3) vz = 1.3 * go;
        } else if (y < top) {
          hit('boom', t, v * 1.5); bounce(v * 1.5, 1.2, 22);
          if (pz <= M.z - RING) { z = M.z - RING; vz = -Math.max(0.5, v * 0.34); vx *= 0.6; } else if (pz >= M.z + M.deep + RING) { z = M.z + M.deep + RING; vz = Math.max(0.3, v * 0.3); vx *= 0.6; }
          else { const q = dx > 0 ? 1 : -1; x = M.x + q * w; vx = q * Math.max(0.5, Math.abs(vx) * 0.4); vz *= 0.7; }
        }
      }
    } else if (y > B.h + 0.03) zone = 'out';
    if (zone === 'box') {
      const d = Math.sqrt(x * x + z * z) || 0.001, nx = x / d, nz = z / d, lim = B.in - RING;
      if (py > B.canH && y <= B.canH && d < B.can + RING * 0.75) {
        if (d < B.can - RING * 0.4) zone = 'can';
        else {                                             // the rim
          const out = d > B.can ? 1 : -1; hit('tin', t, -vy); bounce(-vy, 0, 30); vy = -vy * (0.24 + 0.14 * lk()); y = B.canH + 0.002;
          vx = vx * 0.2 + nx * out * 0.8; vz = vz * 0.2 + nz * out * 0.8; { const q = side() * 0.9; vx -= nz * q; vz += nx * q; }
        }
      } else if (y < B.canH && d < B.can + RING) {         // the outside of the can
        const v = vx * nx + vz * nz; x = nx * (B.can + RING); z = nz * (B.can + RING);
        if (v < 0) { hit('tin', t, -v * 2); vx -= 1.35 * v * nx; vz -= 1.35 * v * nz; }
      }
      if (y < B.h) {
        if (Math.abs(x) > lim) { x = x > 0 ? lim : -lim; if (vx * x > 0) { hit('wood', t, Math.abs(vx) * 1.5); vx *= -0.35; } }
        if (Math.abs(z) > lim) { z = z > 0 ? lim : -lim; if (vz * z > 0) { hit('wood', t, Math.abs(vz) * 1.5); vz *= -0.35; } }
      }
      floor = B.floor; soft = 0.28; drag = 0.6; name = 'wood';
    }
    if (zone === 'can') {
      const d = Math.sqrt(x * x + z * z) || 0.001, lim = B.can - RING;
      if (d > lim) { const nx = x / d, nz = z / d, v = vx * nx + vz * nz; x = nx * lim; z = nz * lim; if (v > 0) { hit('tin', t, v * 2); vx -= 1.4 * v * nx; vz -= 1.4 * v * nz; } }
      if (y > B.canH + 0.02) zone = 'box';
      floor = B.floor + 0.01 + inCan * THICK; soft = 0.27; drag = 0.5; name = 'tin';
    } else if (zone === 'box' || y < 0.3) {                // it lands on the ones already there
      lift = 0; for (const w of there) if (w.zone === zone && (w.x - x) * (w.x - x) + (w.z - z) * (w.z - z) < RING * RING * 2.6) lift = Math.max(lift, w.y - floor + THICK);
      floor += lift;
    }
    if (z > WALL - RING) { z = WALL - RING; if (vz > 0) { hit('bush', t, vz * 1.4); vz = -Math.min(0.6, vz * 0.1); vx *= 0.3; } }       // too long: the bushes stop it
    if (y <= floor) {
      y = floor; if (vy < -1.2) {
        const v = -vy; hit(name, t, v); vy = v * soft * (0.75 + 0.6 * lk()); vx *= drag; vz *= drag; bounce(v, name === 'tin' ? 0.8 : name === 'wood' ? 2.2 : 2.6, name === 'tin' ? 34 : name === 'wood' ? 24 : 17);
        if (zone === 'can') vy = Math.min(vy, Math.sqrt(2 * G * Math.max(0.02, B.canH - 0.03 - floor)));      // what's in the can stays in the can
      } else { vy = 0; vx *= 0.965; vz *= 0.965; }
    }
    // turning over in the air; on the ground it falls flat, on whichever face is nearer
    if (!down) { tip = 0.2 + 0.14 * Math.sin(t * 13); spin = t * 9; } else {
      spin += round * dt; round *= 0.992;
      if (vy === 0) { const flat = Math.round(tip / Math.PI) * Math.PI; roll += ((flat - tip) * 900 - roll * 34) * dt; if (Math.abs(flat - tip) < 0.01 && Math.abs(roll) < 0.3) { tip = flat; roll = 0; } }
      tip += roll * dt;
    }
    if (i % 4 === 0) path.push([x, Math.max(y, Math.min(y + RING, floor + RING * Math.abs(Math.sin(tip)))), z, tip, spin]);
    still = vy === 0 && roll === 0 && vx * vx + vz * vz < 0.004 ? still + 1 : 0; if (still > 12) break;
  }
  return { path, hits, end: { x, y, z, zone, spin }, points: zone === 'can' ? 3 : zone === 'box' ? 1 : 0 };
}
// what to say about a miss: which way it went
export const missed = (e) => (Math.abs(e.x) > 1.05 && Math.abs(e.x) > Math.abs(e.z) ? (e.x < 0 ? 'Left' : 'Right') : e.z < 0 ? 'Short' : 'Long');

// A match, the guys' own rules (owner, Dec 2026): four washers each a round, whatever is in the box counts for both sides, first to 21 and it stops there: nothing counts past it.
// Whoever tosses second in a round goes first in the next one. Everybody tosses all four in a row, the computer too (owner, Dec 2026).
// Two on two: a round is one man from each side at the same box, then their partners toss back at the other one, so the man up is turn % 2.
// A side at 21 is done tossing, and the other one always gets four washers to get there too (owner, Dec 2026): a last turn of its own, tossed by the man
// who was next anyway. Done as soon as it can't. Both at 21 = overtime right away: from 0-0, first to 7, whoever got to 21 first tosses first.
// washer_state() in migration 102 does the very same: change both.
export const OT = 7, other = (k) => (k === 'a' ? 'b' : 'a');
export const sideIn = (lead, j) => (j < PER ? lead : other(lead));       // who has toss j of a round
export function tally(pts, target = 21) {
  const R = PER * 2, s = { a: 0, b: 0 }, starts = [0], leads = ['a'], turns = [0], sides = [], men = []; let ot = null, first = null, w = null, k = 0, j = 0, otk = -1, last = -1;
  const has = (r, q) => (r === last ? (q < PER ? leads[r] : null) : q < R ? sideIn(leads[r], q) : null);      // who tosses number q of round r (null = nobody)
  const round = (lead, same) => { starts.push(sides.length); leads.push(lead); turns.push(turns[k] + (same ? 0 : 1)); k++; j = 0; };
  for (const p of pts) {
    const me = has(k, j), x = ot || s; sides.push(me); men.push(turns[k] % 2); x[me] += p; j++;
    if (ot) { if (x[me] >= OT) { w = me; break; } } else {
      s[me] = Math.min(target, s[me]);
      if (first && s[me] >= target) { ot = { a: 0, b: 0 }; otk = k + 1; round(first); continue; }
      const now = !first && s[me] >= target; if (now) first = me;
      if (first && s[other(first)] + (now ? PER : PER - j) * 3 < target) { w = first; break; }
      if (now) { last = k + 1; round(other(me), me === leads[k]); continue; }      // he led the round: the other side's man at this box is still to go
    }
    if (j === R) round(other(leads[k]));
  }
  // round = the one being tossed (from 0), start = its first toss, man = which of the two is up (and which box), men = the same for each toss, otk = the round overtime began,
  // last = the last turn's round, chase = the points the side up still needs to force overtime
  const due = w ? null : has(k, j);
  return { a: s.a, b: s.b, ot, otk, last, has, n: sides.length, round: k, start: starts[k], man: turns[k] % 2, starts, leads, sides, men, due, chase: k === last && due ? target - s[due] : 0, over: !!w, winner: w };
}
