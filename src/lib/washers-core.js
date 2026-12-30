// Washers (/washers/), the rules and the flight. No page in here, so node can run it too (scripts/washers-odds.mjs).
// Feet and seconds. The box sits at 0,0; x = right, y = up, z = away from you. You stand at z = -START.
// A toss is saved as [x0, vx, vz, points] and flown again by whoever watches it: only + - * / and square roots in fly(), so every phone gets
// the very same flight. Never change fly() or BOX for tosses already saved without keeping `points` (the page trusts the saved points).
export const PER = 4;                                     // washers a turn
export const BOX = { out: 0.68, in: 0.61, h: 0.5, floor: 0.05, can: 0.235, canH: 0.46 }, RING = 0.1, THICK = 0.024;
export const START = 6.3, HAND = 2.35, WALL = 2.1, LOFT = 8.2, G = 24;        // WALL = the bushes along the house, right behind the box. LOFT: a slow, low lob: higher and it leaves the top of the picture
const AIR = (LOFT + Math.sqrt(LOFT * LOFT + 2 * G * (HAND - BOX.h))) / G;                // seconds until it's down at the top of the box
const r3 = (n) => Math.round(n * 1000) / 1000;

// A push of the finger -> a toss. speed = 1 is just right for the can, off = how far off the line to the can it went (0.1 = 0.1 up the lawn per foot), x0 = where he let go
const HARD = 0.52, SIDE = 0.5;                            // under 1 = kinder than real life
export function toss(speed, off, x0 = 0) {
  const far = START * Math.pow(Math.max(0.05, Math.min(6, speed)), HARD);
  return [r3(x0), r3((-x0 + far * Math.max(-1.2, Math.min(1.2, off)) * SIDE) / AIR), r3(far / AIR)];
}

// Flies it. there = washers already lying there (from earlier fly()s). Gives back every frame (60 a second), the sounds and where it ended up.
export function fly([x0, vx0, vz0], there = []) {
  const B = BOX, dt = 1 / 240, inCan = there.filter((w) => w.zone === 'can').length;
  let x = x0, y = HAND, z = -START, vx = vx0, vy = LOFT, vz = vz0, zone = 'out', still = 0, lift = 0;
  const path = [[x, y, z]], hits = [], hit = (k, t, v) => { if (v > 0.35 && !(hits.length && hits[hits.length - 1][0] === k && t - hits[hits.length - 1][1] < 0.05)) hits.push([k, t, Math.min(1, v / 14)]); };
  for (let i = 1; i < 240 * 5; i++) {
    const t = i * dt, py = y, px = x, pz = z;
    vy -= G * dt; x += vx * dt; y += vy * dt; z += vz * dt;
    const m = Math.max(Math.abs(x), Math.abs(z));
    let floor = 0.012, soft = 0.24, drag = 0.5, name = 'grass';
    if (zone === 'out') {
      if (py > B.h && y <= B.h && m < B.out + RING * 0.5) {
        if (m < B.in - 0.03) zone = 'box';
        else {                                             // the top edge of a board: in or out, whichever side more of it is on
          const away = m > (B.out + B.in) / 2 ? 1 : -1, ax = Math.abs(x) > Math.abs(z); hit('wood', t, -vy);
          vy = -vy * 0.3; y = B.h + 0.002; vx *= 0.35; vz *= 0.35;
          if (ax) vx = (x > 0 ? 1 : -1) * away * 1.3; else vz = (z > 0 ? 1 : -1) * away * 1.3;
        }
      } else if (y < B.h && m < B.out + RING) {            // into the side of the box
        const w = B.out + RING; hit('wood', t, Math.sqrt(vx * vx + vz * vz) * 1.5);
        if (Math.abs(px) >= w) { x = px > 0 ? w : -w; vx *= -0.25; vz *= 0.6; } else if (Math.abs(pz) >= w) { z = pz > 0 ? w : -w; vz *= -0.25; vx *= 0.6; }
        else if (Math.abs(x) > Math.abs(z)) { x = x > 0 ? w : -w; vx *= -0.25; } else { z = z > 0 ? w : -w; vz *= -0.25; }
      }
    } else if (y > B.h + 0.03) zone = 'out';
    if (zone === 'box') {
      const d = Math.sqrt(x * x + z * z) || 0.001, nx = x / d, nz = z / d, lim = B.in - RING;
      if (py > B.canH && y <= B.canH && d < B.can + RING * 0.75) {
        if (d < B.can - RING * 0.4) zone = 'can';
        else {                                             // the rim
          const out = d > B.can ? 1 : -1; hit('tin', t, -vy); vy = -vy * 0.3; y = B.canH + 0.002;
          vx = vx * 0.2 + nx * out * 0.8; vz = vz * 0.2 + nz * out * 0.8;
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
      floor = B.floor + 0.01 + inCan * THICK; soft = 0.22; drag = 0.5; name = 'tin';
    } else if (zone === 'box' || y < 0.3) {                // it lands on the ones already there
      lift = 0; for (const w of there) if (w.zone === zone && (w.x - x) * (w.x - x) + (w.z - z) * (w.z - z) < RING * RING * 2.6) lift = Math.max(lift, w.y - floor + THICK);
      floor += lift;
    }
    if (z > WALL - RING) { z = WALL - RING; if (vz > 0) { hit('bush', t, vz * 1.4); vz = -Math.min(0.6, vz * 0.1); vx *= 0.3; } }       // too long: the bushes stop it
    if (y <= floor) {
      y = floor; if (vy < -1.2) { hit(name, t, -vy); vy *= -soft; vx *= drag; vz *= drag; } else { vy = 0; vx *= 0.965; vz *= 0.965; }
    }
    if (i % 4 === 0) path.push([x, y, z]);
    still = vy === 0 && vx * vx + vz * vz < 0.004 ? still + 1 : 0; if (still > 12) break;
  }
  return { path, hits, end: { x, y, z, zone }, points: zone === 'can' ? 3 : zone === 'box' ? 1 : 0 };
}
// what to say about a miss: which way it went
export const missed = (e) => (Math.abs(e.x) > 1.05 && Math.abs(e.x) > Math.abs(e.z) ? (e.x < 0 ? 'Left' : 'Right') : e.z < 0 ? 'Short' : 'Long');

// A match, the guys' own rules (owner, Dec 2026): four washers each a round, whatever is in the box counts for both sides, first to 21 and you can go over.
// Whoever tosses second in a round goes first in the next one. All four in a row, or one by one (`alt`, a man against the computer: nobody has to hand over the phone).
// Two on two: a round is one man from each side at the same box, then their partners toss back at the other one, so the man up is round % 2.
// Done once a side is there and the other can't get there with what it has left in that round. Both there in the same round = overtime right away:
// from 0-0, first to 7, whoever got to 21 first tosses first. washer_state() in migration 100 does the very same: change both.
export const OT = 7, other = (k) => (k === 'a' ? 'b' : 'a');
export const sideIn = (lead, j, alt) => ((alt ? j % 2 === 0 : j < PER) ? lead : other(lead));       // who has toss j of a round
export function tally(pts, target = 21, alt = false) {
  const R = PER * 2, s = { a: 0, b: 0 }, starts = [0], leads = ['a'], sides = [], rounds = []; let ot = null, first = null, w = null, k = 0, j = 0, otk = -1;
  for (const p of pts) {
    const me = sideIn(leads[k], j, alt), x = ot || s; sides.push(me); rounds.push(k); x[me] += p; j++;
    if (ot) { if (x[me] >= OT) { w = me; break; } } else {
      if (!first && s[me] >= target) first = me;
      if (s.a >= target && s.b >= target) { ot = { a: 0, b: 0 }; otk = k + 1; starts.push(sides.length); leads.push(first); k++; j = 0; continue; }
      if (first) { const y = other(first); let left = 0; for (let q = j; q < R; q++) left += sideIn(leads[k], q, alt) === y; if (s[y] + left * 3 < target) { w = first; break; } }
    }
    if (j === R) { starts.push(sides.length); leads.push(other(leads[k])); k++; j = 0; }
  }
  // round = the one being tossed (from 0), start = its first toss, man = which of the two is up, otk = the round overtime began
  return { a: s.a, b: s.b, ot, otk, n: sides.length, round: k, start: starts[k], man: k % 2, starts, leads, sides, rounds, due: w ? null : sideIn(leads[k], j, alt), over: !!w, winner: w };
}
