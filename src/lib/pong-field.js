// Beer pong: the picture, drawn on a canvas. The yard at night, and the guys' own table (owner, Dec 2026): wood painted in equal thirds, white / blue / white, the Penn State lion
// cut out of the middle and lit blue from below, a triangle cut out of each end with red and blue rope light twisted round it, clear plexiglass over the whole thing.
// It knows nothing about rules or turns.
//   const f = field(canvas, { house, props, wood, lion })
//   f.set({ far, near, hand, men, tipsy })   far = the cups you throw at [{ i, x, z }], near = the ones in front of you (as the other side sees them), hand = you're up,
//                                            men = [{ img }] at the far end, tipsy = 0-1, how much the picture sways, size = 6 or 10 cups, turn = you stand at the red end,
//                                            gone = [his empties, yours], lined up on the side of the table
//   f.hold(x, y) / f.drop()                  the ball follows the finger / goes back
//   await f.fly(flight, away, { onHit })     flight = fly() in pong-core.js; away = thrown from this end, else it comes at you
// Feet: the table top is y = 0, you stand at z = 0 and look toward z = LEN.
import { LEN as SHORT, WIDE, TABLE, R, CUP, HAND, middle, empties } from './pong-core.js';
const THICK = 0.42;      // how thick the table is: a box with the lights inside
const INK = '#0b0b0b', NIGHT = '#232c5c';
// the table this game is on: everything behind it (him, the yard, the boombox) moves back with a longer one (10 cups). set({ len }) changes it
let LEN = SHORT, T3 = LEN / 3, MAN = LEN + 0.6;      // T3 = one board, MAN = where he stands
const fit = (len) => { LEN = len; T3 = LEN / 3; MAN = LEN + 0.6; PIC.z = LEN + 2.6; EYE.far[2] = LEN - 4.3; BOOM[1] = LEN + 1; };
// mid = the spot in the picture straight behind the table: right of the door, so the red door, the ivy and the steps show beside the man across (owner, Dec 2026); a little farther over when there are two of them. ft = a pixel's size in feet
const PIC = { ft: 0.0109, mid: [1345, 1415], w: 2046, h: 706, z: LEN + 2.6, trees: 1712, walk: [1097, 1216], top: 661, props: [1020, 440, 220, 260], nudge: 34 };
// windows with somebody home (left, top, right, bottom in the picture; the last one has the sheet hanging in it). Only the glass itself changes color, so the frames, the tree and the bushes stay in front of it
const LIT = [[765, 335, 905, 432], [480, 490, 645, 576], [1012, 458, 1063, 508], [1252, 458, 1303, 508], [1380, 460, 1585, 556, 1]], WALK = [-3.4, 0.9], SLAB = [0.4, 1.7],
  CRACKS = [[[0, 3.1], [0.2, 3.3], [0.33, 3.15], [0.5, 3.5], [0.62, 3.45]], [[1, 5.0], [0.8, 5.25], [0.66, 5.15], [0.5, 5.6]], [[0.33, 3.15], [0.4, 2.8]]],
  CANS = [[-2.2, 4.55, 1.25], [2.5, 5.3, -1.35]];     // WALK = the sidewalk out front, from here to there
// where the eye is: waiting; over the far cups while a ball is on its way; over your own cups when one comes at you
const EYE = { wait: [0, 2.75, -2.75, 0.4], far: [0, 3.15, LEN - 4.3, 0.56], near: [0, 2.8, -2.05, 0.58] };
const BOOM = [2.2, LEN + 1, 1.35];      // the boombox on the lawn right of the table (yard-boom.js): x, z, how wide
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)), mix = (a, b, t) => a + (b - a) * t;

/* ---------- things that never change, worked out once ---------- */
// the triangle cut out of each end: round the cups with a little air, soft corners. Points go round it at even steps. It fits the rack: 6 cups or 10
const cutout = (size, LEN) => {
  const ten = size === 10, back = LEN - (ten ? 0.075 : 0.155), tip = back - (ten ? 1.5 : 1.36), half = ten ? 0.8 : 0.72, V = [[-half, back], [half, back], [0, tip]], out = [], r = 0.13;
  for (let i = 0; i < 3; i++) { const p = V[(i + 2) % 3], c = V[i], q = V[(i + 1) % 3], u = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [x / l, y / l]; }, a = u(c, p), b = u(c, q), k = r * (i === 2 ? 1.35 : 1.7), s = [c[0] + a[0] * k, c[1] + a[1] * k], e = [c[0] + b[0] * k, c[1] + b[1] * k]; for (let t = 0; t <= 8; t++) { const w = t / 8, m = 1 - w; out.push([m * m * s[0] + 2 * m * w * c[0] + w * w * e[0], m * m * s[1] + 2 * m * w * c[1] + w * w * e[1]]); } }
  const L = [0]; for (let i = 1; i <= out.length; i++) { const a = out[i - 1], b = out[i % out.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const all = L[out.length], n = 90; let j = 0;
  const edge = Array.from({ length: n }, (_, i) => { const s = (i / n) * all; while (L[j + 1] < s) j++; const a = out[j], b = out[(j + 1) % out.length], t = (s - L[j]) / (L[j + 1] - L[j]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; });
  // the rope light: one long rope coiled up in there, triangle inside triangle down to the middle (owner, Dec 2026: a coil, not a rope round the edge)
  const mid = [0, (back * 2 + tip) / 3], turns = 4.6, coil = Array.from({ length: Math.round(turns * n) }, (_, i) => { const p = edge[i % n], k = 0.9 - (i / (turns * n)) * 0.8; return [mid[0] + (p[0] - mid[0]) * k, mid[1] + (p[1] - mid[1]) * k]; });
  return { edge, coil, mid };
};
const HOLES = {}, holes = (size) => (HOLES[size + '/' + LEN] ??= cutout(size === 10 ? 10 : 6, LEN));
// one end is blue, the other red: the light, its white-hot middle, the wash it throws
const GLOW = { red: ['#ff2f3f', '#ffe1dc', '255,40,60', '#5a0f22'], blue: ['#2b7bff', '#dcecff', '40,120,255', '#0e2560'] };

export function field(cv, art) {
  const c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 0, H = 0, F = 0, HY = 0, S = { far: [], near: [], hand: false, men: [], tipsy: 0, size: 6, turn: false, gone: [0, 0] }, cam = [...EYE.wait], held = null, air = null, raf = 0, idle = 0, drops = [], t0 = performance.now(), roll = 0;
  const img = (src, then) => { const i = new Image(); if (src) { i.onload = () => { then?.(i); draw(); }; i.src = src; } return i; };
  let night = null, front = null; const set = img(art.props), house = img(art.house, () => { night = dark(); });
  set.addEventListener?.('load', () => { if (house.naturalWidth) { night = dark(); draw(); } });
  // the can in the same night as the yard
  let can = null; img(art.can, (i) => { can = Object.assign(document.createElement('canvas'), { width: 233, height: 397 }); const g = can.getContext('2d'); g.drawImage(i, 0, 0, 233, 397); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(24,32,84,.34)'; g.fillRect(0, 0, 233, 397); g.fillStyle = 'rgba(8,10,34,.2)'; g.fillRect(150, 0, 83, 397); });
  let boom = null, onBoom = null;
  const dyed = {}, grain = img(art.wood), faces = {};
  const face = (src) => (faces[src] ??= img(src));

  // the guitar (a step left of its spot on the Stoop, clear of the walk) and the empties by the steps, in the same night. Laid on after the walk, so the walk never runs over them
  function props() {
    const [, , w, h] = PIC.props, k = set.naturalWidth / w, q = Object.assign(document.createElement('canvas'), { width: w + PIC.nudge, height: h }), g = q.getContext('2d');
    { g.drawImage(set, 0, 0, 150 * k, h * k, 0, 0, 150, h); g.drawImage(set, 150 * k, 0, 70 * k, h * k, 150 + PIC.nudge, 0, 70, h); }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,26,70,.18)'; g.fillRect(0, 0, q.width, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#4c5a96'; g.fillRect(0, 0, q.width, h); g.globalCompositeOperation = 'destination-in';
    const m = Object.assign(document.createElement('canvas'), { width: q.width, height: h }).getContext('2d'); m.drawImage(set, 0, 0, 150 * k, h * k, 0, 0, 150, h); m.drawImage(set, 150 * k, 0, 70 * k, h * k, 150 + PIC.nudge, 0, 70, h); g.drawImage(m.canvas, 0, 0);
    return q;
  }
  // the house after dark: the owner's drawing turned down to night, some lights on
  function dark() {
    const q = Object.assign(document.createElement('canvas'), { width: house.naturalWidth, height: house.naturalHeight }), g = q.getContext('2d');
    g.drawImage(house, 0, 0); if (set.naturalWidth) front = props();
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,26,70,.18)'; g.fillRect(0, 0, q.width, q.height);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#4c5a96'; g.fillRect(0, 0, q.width, q.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(house, 0, 0);
    // somebody's home: the glass turns warm, a little brighter toward the bottom, the thin bars in it stay
    const o = Object.assign(document.createElement('canvas'), { width: q.width, height: q.height }).getContext('2d', { willReadFrequently: true }); o.drawImage(house, 0, 0); g.globalCompositeOperation = 'source-over';
    for (const [x, y, r, b, sheet] of LIT) {
      const was = o.getImageData(x, y, r - x, b - y), now = g.getImageData(x, y, r - x, b - y), A = was.data, B = now.data, w = r - x, h = b - y;
      for (let i = 0; i < A.length; i += 4) {
        const [R0, G0, B0] = [A[i], A[i + 1], A[i + 2]], v = ((i / 4 / w) | 0) / h, glass = Math.max(0, Math.min(1, (B0 - R0 - 25) / 35)) * (sheet ? Math.max(0, Math.min(1, (G0 - R0 - 42) / 12)) : B0 - G0 < 52 && G0 - R0 > 20 ? 1 : 0), bar = Math.max(0, Math.min(1, (G0 - 130) / 60));
        const cloth = sheet ? Math.max(0, Math.min(1, (Math.min(R0, G0, B0) - 120) / 60)) * Math.max(0, Math.min(1, (B0 - R0) / 8)) : 0, put = (c, k) => { for (let j = 0; j < 3; j++) B[i + j] += (c[j] - B[i + j]) * k; };
        if (glass) put([255, 178 + 34 * v + 30 * bar, 70 + 50 * v + 90 * bar], glass); if (cloth) put([255, 222, 158], cloth * 0.85);
      }
      g.putImageData(now, x, y);
    }
    // the porch light: the red door, its 440 and the ivy keep more of their daytime color (nothing laid over them)
    for (const [x, y, r, b, k, is] of [[1110, 440, 1210, 602, 0.72, (R0, G0, B0) => R0 - G0 > 45 || Math.min(R0, G0, B0) > 190], [948, 160, 1165, 546, 0.4, (R0, G0, B0, px, py) => G0 - B0 > 25 && G0 - R0 > 8 && px > (py < 462 ? 949 : py < 495 ? 961 : 969)]]) {
      const A = o.getImageData(x, y, r - x, b - y).data, now = g.getImageData(x, y, r - x, b - y), B = now.data;
      for (let i = 0; i < A.length; i += 4) if (is(A[i], A[i + 1], A[i + 2], x + ((i / 4) % (r - x)), y + Math.floor(i / 4 / (r - x)))) for (let j = 0; j < 3; j++) B[i + j] += (A[i + j] * [1, 0.88, 0.8][j] - B[i + j]) * k;
      g.putImageData(now, x, y);
    }
    return q;
  }

  /* ---------- the eye ---------- */
  let cp = 1, sp = 0;
  const P = (x, y, z) => { const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2], d = Math.max(0.12, dz * cp - dy * sp), k = F / d; return [W / 2 + dx * k, HY - (dy * cp + dz * sp) * k, k]; };
  const poly = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const line = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); };
  const flat = (x0, z0, x1, z1, y = 0) => [P(x0, y, z0), P(x0, y, z1), P(x1, y, z1), P(x1, y, z0)];
  const shape = (pts, fill, w, ink = INK) => { poly(pts); if (fill) { c.fillStyle = fill; c.fill(); } if (w) { c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = ink; c.stroke(); } };
  function size() { const r = cv.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1); if (!r.width) return; W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0); F = Math.min(H * 1.12, W * 1.62); HY = H * 0.47; draw(); }

  /* ---------- the yard ---------- */
  // the front walk is poured in squares: the joints across it, two cracks. A = its two corners by the steps, E = the two nearest you
  function paving(A, E, near) {
    const at = (u, z) => { const y = P(0, -TABLE, z)[1], t = (y - A[0][1]) / (E[0][1] - A[0][1]), l = A[0][0] + (E[0][0] - A[0][0]) * t; return [l + (A[1][0] + (E[1][0] - A[1][0]) * t - l) * u, y]; };
    c.save(); c.clip(); c.lineCap = c.lineJoin = 'round';
    for (let z = SLAB[0]; z < PIC.z + 6; z += SLAB[1]) { if (z < near) continue; const a = at(0, z), b = at(1, z), k = P(0, -TABLE, z)[2]; if (a[1] < A[0][1] + 2) break; c.lineWidth = Math.max(1.2, k * 0.035); c.strokeStyle = 'rgba(14,15,32,.75)'; line([a, b]); c.stroke(); c.lineWidth *= 0.5; c.strokeStyle = 'rgba(150,155,200,.16)'; line([[a[0], a[1] + k * 0.03], [b[0], b[1] + k * 0.03]]); c.stroke(); }
    for (const run of CRACKS) { if (run[0][1] < near) continue; const k = P(0, -TABLE, run[0][1])[2]; c.lineWidth = Math.max(1, k * 0.02); c.strokeStyle = 'rgba(14,15,32,.7)'; line(run.map(([u, z]) => at(u, z))); c.stroke(); }
    c.restore();
  }
  // an empty on the ground (the Miller Lite can off the trophy shelf; owner, Jan 2027): x + z in feet, how it is turned
  function litter(x, z, turn) {
    const p = P(x, -TABLE, z), k = p[2]; if (k > F / 0.5 || p[0] < -60 || p[0] > W + 60) return; const h = k * 0.44, w = h * 0.586;
    c.save(); c.translate(p[0], p[1]); c.fillStyle = 'rgba(6,10,20,.4)'; c.beginPath(); c.ellipse(0, 0, h * 0.62, w * 0.28, 0, 0, 7); c.fill();
    c.translate(0, -w * 0.42); c.rotate(turn);
    if (can) c.drawImage(can, -w / 2, -h / 2, w, h); c.restore();
  }
  function yard() {
    const g = P(0, -TABLE, PIC.z), s = g[2] * PIC.ft, y = g[1], x = W / 2;
    const sky = c.createLinearGradient(0, 0, 0, Math.max(1, y)); sky.addColorStop(0, '#1b2350'); sky.addColorStop(1, '#2f3d78'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    { const g2 = c.createLinearGradient(0, y, 0, H); g2.addColorStop(0, '#31492f'); g2.addColorStop(1, '#1d3024'); c.fillStyle = g2; c.fillRect(0, y - 26 * s, W, H - y + 26 * s); }
    const mid = PIC.mid[S.men.length > 1 ? 1 : 0], l = x - mid * s, w = PIC.w * s, h = PIC.h * s, put = (at) => c.drawImage(night, at, y - h + 1, w, h);
    if (night) { for (let r = l + 1, f = -1, n = 222; r > 0; r -= n * s - 1, f = -f) { c.save(); c.translate(f < 0 ? r : r - n * s, y - h + 1); c.scale(f, 1); c.drawImage(night, 0, 0, n, PIC.h, 0, 0, n * s, h); c.restore(); } for (let r = l + w - 1, f = -1, n = PIC.w - PIC.trees; r < W; r += n * s - 1, f = -f) { c.save(); c.translate(f < 0 ? r + n * s : r, y - h + 1); c.scale(f, 1); c.drawImage(night, PIC.trees, 0, n, PIC.h, 0, 0, n * s, h); c.restore(); } put(l); }
    // the sidewalk out front, crosswise under your end of the table
    { const near = Math.max(WALK[0], cam[2] + (0.7 + (-TABLE - cam[1]) * sp) / cp), [z0, z1] = [near, WALK[1]], gy = -TABLE; if (z1 > near) { const L = P(-14, gy, z1), N2 = P(-14, gy, z0), Rr = P(14, gy, z1), N3 = P(14, gy, z0); shape([L, Rr, [Math.max(W, N3[0]), Math.max(H, N3[1])], [Math.min(0, N2[0]), Math.max(H, N2[1])]], '#6b6d8c'); const k = Math.max(1.5, L[2] * 0.02); c.strokeStyle = INK; c.lineWidth = k; line([L, Rr]); c.stroke(); c.strokeStyle = 'rgba(20,20,45,.55)'; for (let i = -7; i <= 7; i++) { if (!i) continue; line([P(i * 2.1 - 1.05 * Math.sign(i), gy, z1), P(i * 2.1 - 1.05 * Math.sign(i), gy, z0)]); c.stroke(); } } }
    // the front walk
    { const a = (px, py) => [l + px * s, y - h + 1 + py * s], A = PIC.walk.map((e) => a(e, PIC.top)), gz = Math.max(WALK[1], cam[2] + (0.6 + (-TABLE - cam[1]) * sp) / cp), wx = (i) => (PIC.walk[i] - mid) * PIC.ft + (i ? 0.25 : -0.25), E = [P(wx(0), -TABLE, gz), P(wx(1), -TABLE, gz)]; poly([A[0], A[1], [E[1][0], E[1][1]], [E[0][0], E[0][1]]]); c.fillStyle = '#41435c'; c.fill(); paving(A, E, gz); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, 5 * s); for (const i of [0, 1]) { c.beginPath(); c.moveTo(...A[i]); c.lineTo(E[i][0], E[i][1]); c.stroke(); }
      if (front) c.drawImage(front, l + (PIC.props[0] - PIC.nudge) * s, y - h + 1 + PIC.props[1] * s, front.width * s, front.height * s); }
    c.strokeStyle = 'rgba(12,22,16,.75)'; c.lineCap = 'round'; for (let i = 0; i < 46; i++) { const rn = (k) => { const v = Math.sin((i + 1) * k) * 43758.5; return v - Math.floor(v); }, gx = rn(12.99) * 26 - 13, gz = WALK[1] + 0.3 + rn(78.23) * (PIC.z - WALK[1] - 0.8), p = P(gx, -TABLE, gz), k = p[2] * 0.1; if (Math.abs(gx) < 1.3 || (gx > (PIC.walk[0] - mid) * PIC.ft - 0.5 && gx < (PIC.walk[1] - mid) * PIC.ft + 0.5) || p[0] < -20 || p[0] > W + 20) continue; c.lineWidth = Math.max(1, k * 0.14); c.beginPath(); for (const b of [-0.5, 0, 0.5]) { c.moveTo(p[0] + b * k, p[1]); c.lineTo(p[0] + b * k * 2, p[1] - k * (b ? 0.6 : 0.9)); } c.stroke(); }
    for (const e of CANS) litter(...e);
    if (boom) { const [u, v, q] = P(BOOM[0], -TABLE, BOOM[1]), w = BOOM[2] * q, h = w * boom.height / boom.width; c.fillStyle = 'rgba(6,10,20,.4)'; c.beginPath(); c.ellipse(u, v, w * 0.54, w * 0.07, 0, 0, 7); c.fill(); c.drawImage(boom, u - w / 2, v - h + w * 0.02, w, h); onBoom?.(u, v, w, h); }
    // the light off the table on the lawn
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [z, col, r] of [[LEN / 2, '60,140,255', 3], [LEN - 0.8, GLOW[S.turn ? 'blue' : 'red'][2], 1.8], [0.8, GLOW[S.turn ? 'red' : 'blue'][2], 1.8]]) { const q = P(0, -TABLE, z), k = r * q[2]; if (q[2] > F / 0.3) continue; c.save(); c.translate(q[0], q[1]); c.scale(1, 0.42); const m = c.createRadialGradient(0, 0, 0, 0, 0, k); m.addColorStop(0, `rgba(${col},.42)`); m.addColorStop(1, `rgba(${col},0)`); c.fillStyle = m; c.beginPath(); c.arc(0, 0, k, 0, 7); c.fill(); c.restore(); }
    c.restore();
  }

  /* ---------- the table ---------- */
  // wood grain laid on a board, a square at a time so it follows the table away from you
  function woodgrain(z0, z1, color, a) {
    if (!grain.complete || !grain.naturalWidth) return; const key = color; if (!dyed[key]) { const q = Object.assign(document.createElement('canvas'), { width: grain.naturalWidth, height: grain.naturalHeight }), g = q.getContext('2d'); g.drawImage(grain, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, q.width, q.height); dyed[key] = q; }
    const im = dyed[key], n = 7, w = WIDE / 2; c.save(); c.globalAlpha = a;
    for (let i = 0; i < n; i++) { const u = mix(z0, z1, i / n), v = mix(z0, z1, (i + 1) / n), A = P(-w, 0, u), B = P(w, 0, u), D = P(-w, 0, v), E = P(w, 0, v); c.save(); poly([A, B, E, D]); c.clip(); c.transform((B[0] - A[0]), B[1] - A[1], D[0] - A[0] + (E[0] - B[0] - D[0] + A[0]) / 2, D[1] - A[1], A[0], A[1]); c.drawImage(im, (i * 83) % 200, (i * 61) % Math.max(1, im.height - 130), Math.min(420, im.width - 200), 120, -0.2, 0, 1.4, 1); c.restore(); }
    c.restore();
  }
  const NEARER = (x, z, near) => (near ? [-x, LEN - z] : [x, z]);
  function hole(near) {
    const T = holes(S.size), at = ([x, z]) => P(...((q) => [q[0], 0, q[1]])(NEARER(x, z, near))), m = at(T.mid), k = m[2], pts = T.edge.map(at), [hue, hot, wash, deep] = GLOW[near === !!S.turn ? 'red' : 'blue'];
    poly(pts); c.fillStyle = deep; c.fill(); c.save(); c.clip(); c.globalCompositeOperation = 'lighter'; { const g = c.createRadialGradient(m[0], m[1], 0, m[0], m[1], k * 0.85); g.addColorStop(0, `rgba(${wash},.85)`); g.addColorStop(1, `rgba(${wash},.25)`); c.fillStyle = g; c.fillRect(m[0] - k * 2, m[1] - k * 2, k * 4, k * 4); } c.restore();
    c.lineJoin = c.lineCap = 'round'; c.save(); poly(pts); c.clip(); const rope = T.coil.map(at); line(rope);
    c.globalCompositeOperation = 'lighter'; for (const [w, a] of [[0.13, 0.12], [0.085, 0.2]]) { c.lineWidth = k * w; c.strokeStyle = `rgba(${wash},${a})`; c.stroke(); } c.globalCompositeOperation = 'source-over';
    c.lineWidth = Math.max(2.4, k * 0.05); c.strokeStyle = hue; c.stroke(); c.lineWidth = Math.max(0.9, k * 0.019); c.strokeStyle = hot; c.stroke(); c.restore();
    poly(pts); c.lineWidth = Math.max(1, k * 0.045); c.strokeStyle = INK; c.stroke();
    // the light it throws on the paint round it
    c.save(); c.globalCompositeOperation = 'lighter'; for (const [w, a] of [[0.3, 0.09], [0.18, 0.13], [0.1, 0.2]]) { c.lineWidth = k * w; c.strokeStyle = `rgba(${wash},${a})`; c.stroke(); } c.restore();
  }
  function lion() {
    if (!art.lion) return; const k = P(0, 0, LEN / 2)[2], t = S.turn ? -1 : 1, X = 0.6, Z = 0.71, at = ([x, y]) => P(y * Z * -t, 0, LEN / 2 - x * X * t), L = art.lion.map((l) => l.map(at));
    c.save(); poly(flat(-1, T3, 1, T3 * 2)); c.clip(); c.globalCompositeOperation = 'lighter'; const m = P(0, 0, LEN / 2), far = P(0, 0, LEN / 2 + 1), hh = Math.abs(far[1] - m[1]) * 1.5; c.translate(m[0], m[1]); c.scale(1, hh / (k * 1.35)); const g = c.createRadialGradient(0, 0, 0, 0, 0, k * 1.35); g.addColorStop(0, 'rgba(40,140,255,.75)'); g.addColorStop(0.6, 'rgba(30,110,255,.35)'); g.addColorStop(1, 'rgba(20,80,255,0)'); c.fillStyle = g; c.fillRect(-k * 2, -k * 2, k * 4, k * 4); c.restore();
    const lit = c.createLinearGradient(0, far[1], 0, P(0, 0, LEN / 2 - 1)[1]); lit.addColorStop(0, '#7cd0ff'); lit.addColorStop(0.5, '#d8f3ff'); lit.addColorStop(1, '#7cd0ff');
    const halo = () => { c.save(); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; for (const [w, a] of [[0.2, 0.1], [0.1, 0.16], [0.045, 0.3]]) { c.lineWidth = k * w; c.strokeStyle = `rgba(60,160,255,${a})`; c.stroke(); } c.restore(); };
    poly(L[0]); halo(); c.fillStyle = lit; c.fill(); poly(L[1]); c.fillStyle = '#123a86'; c.fill(); poly(L[2]); halo(); c.fillStyle = lit; c.fill(); poly(L[3]); c.fillStyle = '#123a86'; c.fill();
  }
  function table() {
    const w = WIDE / 2, y = -THICK, k0 = P(0, 0, 0)[2], kn = Math.min(k0, F / 0.6);
    // legs, the boards along the edge
    for (const [x, z] of [[-w + 0.12, LEN - 0.7], [w - 0.12, LEN - 0.7], [-w + 0.12, 0.7], [w - 0.12, 0.7]]) { const a = P(x, y, z), b = P(x, -TABLE, z), t = a[2] * 0.075; c.lineCap = 'butt'; c.strokeStyle = INK; c.lineWidth = t * 1.5; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.strokeStyle = '#6d6a80'; c.lineWidth = t; c.stroke(); }
    for (const s of [-1, 1]) for (const [i, col] of [[2, '#8f8ea6'], [1, '#0f337a'], [0, '#a2a1b8']]) shape([P(s * w, 0, T3 * i), P(s * w, 0, T3 * (i + 1)), P(s * w, y, T3 * (i + 1)), P(s * w, y, T3 * i)], col, 2);
    { const f = [P(-w, 0, 0), P(w, 0, 0), P(w, y, 0), P(-w, y, 0)], g = c.createLinearGradient(0, f[0][1], 0, f[2][1]); g.addColorStop(0, '#d3d2e0'); g.addColorStop(1, '#9f9eb6'); shape(f, g, Math.max(2, kn * 0.012)); c.strokeStyle = 'rgba(70,66,100,.4)'; c.lineWidth = Math.max(1, kn * 0.007); for (const v of [0.35, 0.7]) { line([P(-w + 0.03, y * v, 0), P(-0.3, y * (v + 0.04), 0), P(0.4, y * (v - 0.04), 0), P(w - 0.03, y * v, 0)]); c.stroke(); } }
    // three equal thirds
    for (const [i, col, gr, a] of [[2, '#e6e5f0', '#a5a3bd', 0.55], [1, '#17479c', '#0c2c6b', 0.75], [0, '#f3f2f8', '#aeacc4', 0.5]]) { poly(flat(-w, T3 * i, w, T3 * (i + 1))); c.fillStyle = col; c.fill(); woodgrain(T3 * i, T3 * (i + 1), gr, a); }
    c.save(); poly(flat(-w, 0, w, LEN)); c.clip();
    for (const z of [T3, T3 * 2]) { const a = P(-w, 0, z), b = P(w, 0, z); c.lineWidth = Math.max(1.2, a[2] * 0.018); c.strokeStyle = INK; line([a, b]); c.stroke(); }
    lion(); hole(false); hole(true);
    c.restore();
  }
  // the plexiglass: what's on it shows upside down in it, the sky runs across it in long streaks, and its edge catches the light
  function plexi() {
    const w = WIDE / 2; c.save(); poly(flat(-w, 0, w, LEN)); c.clip();
    for (const [z, d, a] of [[1.2, 0.6, 0.11], [2.05, 0.18, 0.09], [3.9, 0.7, 0.1], [4.8, 0.16, 0.08]]) { poly([P(-w, 0, z), P(-w, 0, z + d), P(w, 0, z + d + 1.5), P(w, 0, z + 1.5)]); c.fillStyle = `rgba(255,255,255,${a})`; c.fill(); }
    c.restore();
    const edge = flat(-w, 0, w, LEN), k = P(0, 0, 0)[2]; poly(edge); c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    const e = flat(-w + 0.025, 0.03, w - 0.025, LEN - 0.03); poly(e); c.lineWidth = Math.min(3, Math.max(1, k * 0.008)); c.strokeStyle = 'rgba(214,240,255,.75)'; c.stroke();
    for (const [x, z] of [[-1, 0], [1, 0], [-1, LEN], [1, LEN]]) { const q = P(x * (w - 0.09), 0, z ? LEN - 0.09 : 0.09); c.beginPath(); c.ellipse(q[0], q[1], q[2] * 0.022, q[2] * 0.012, 0, 0, 7); c.fillStyle = '#c9ced2'; c.fill(); c.lineWidth = 1; c.stroke(); }      // the screws
  }

  /* ---------- the cups + the ball ---------- */
  // a point on a cup: a = round it, y = up it, r = out from the middle. q = [x, z, lean x, lean z, dent, dent x, dent z]
  const on = (q, a, y, r) => { let u = Math.cos(a) * r, v = Math.sin(a) * r; const [x, z, lx, lz, d = 0, dx = 1, dz = 0] = q, k = Math.max(-0.32, Math.min(0.32, d)) * (y / CUP.h) * (y / CUP.h), al = u * dx + v * dz; u += dx * al * -k + (u - dx * al) * k * 0.7; v += dz * al * -k + (v - dz * al) * k * 0.7; return P(x + u + lx * y, y - lx * u - lz * v, z + v + lz * y); };
  const N = 26, ring = (q, y, r) => Array.from({ length: N }, (_, i) => on(q, (i / N) * 6.28319, y, r));
  const hull = (pts) => { const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const o = []; for (const p of l) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return [...half(s), ...half(s.reverse())]; };
  const rad = (y) => CUP.bot + (CUP.top - CUP.bot) * (y / CUP.h);
  function mirror(q, a = 0.2) { const low = ring(q, 0, CUP.bot), top = ring(q, -CUP.h * 0.8, rad(CUP.h * 0.8)), h = hull([...low, ...top]), b = P(q[0], 0, q[1]); c.save(); poly(flat(-1, 0, 1, LEN)); c.clip(); const g = c.createLinearGradient(0, b[1], 0, b[1] + b[2] * CUP.h * 0.8); g.addColorStop(0, `rgba(196,28,38,${a})`); g.addColorStop(1, 'rgba(196,28,38,0)'); poly(h); c.fillStyle = g; c.fill(); c.restore(); }
  function shade(q) { const p = P(q[0], 0, q[1]); c.fillStyle = 'rgba(10,8,30,.35)'; poly(Array.from({ length: 20 }, (_, i) => P(q[0] + 0.02 + Math.cos(i / 20 * 6.283) * CUP.bot * 1.22, 0, q[1] - 0.01 + Math.sin(i / 20 * 6.283) * CUP.bot * 1.22))); c.fill(); return p; }
  function cup(q, inside) {      // solid plastic: nothing shows through it, only the near half of a rib is ever drawn (owner, Dec 2026). q.e = an empty
    const k = P(q[0], 0.2, q[1])[2], top = ring(q, CUP.h, CUP.top), low = ring(q, 0, CUP.bot), body = hull([...top, ...low]), lw = Math.max(1.1, k * 0.014), xs = body.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    shade(q);
    poly(body); const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#a3121d'); g.addColorStop(0.2, '#d8202c'); g.addColorStop(0.42, '#f04550'); g.addColorStop(0.62, '#d31d29'); g.addColorStop(1, '#7f0d18'); c.fillStyle = g; c.fill();
    c.lineWidth = Math.max(0.7, k * 0.009); c.lineCap = 'round'; for (const [y, col] of [[0.09, 'rgba(90,5,15,.6)'], [0.11, 'rgba(255,170,170,.4)'], [0.25, 'rgba(90,5,15,.55)'], [0.27, 'rgba(255,170,170,.35)']]) { line(Array.from({ length: 15 }, (_, i) => on(q, Math.PI * (1.04 + 0.92 * i / 14), y, rad(y)))); c.strokeStyle = col; c.stroke(); }
    poly(body); c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
    // looking in: white plastic, beer, foam round the edge
    poly(top); c.fillStyle = '#e9e7ee'; c.fill(); c.save(); c.clip();
    const beer = ring(q, CUP.beer, rad(CUP.beer) * 0.98), mb = P(q[0], CUP.beer, q[1]), wall = c.createLinearGradient(0, Math.min(...top.map((p) => p[1])), 0, Math.max(...top.map((p) => p[1]))); wall.addColorStop(0, '#fff'); wall.addColorStop(1, '#a9a4bb'); poly(top); c.fillStyle = wall; c.fill();
    if (q.e) { const f = ring(q, 0.015, CUP.bot); poly(f); c.fillStyle = '#c4bfd2'; c.fill(); c.lineWidth = Math.max(0.8, k * 0.008); c.strokeStyle = 'rgba(60,55,90,.5)'; c.stroke(); } else {
    poly(beer); c.fillStyle = '#e39a1c'; c.fill(); c.lineWidth = Math.max(1, k * 0.028); c.strokeStyle = '#fff3cf'; c.stroke(); const gl = P(q[0] - 0.03, CUP.beer, q[1] + 0.03); c.beginPath(); c.ellipse(gl[0], gl[1], k * 0.035, k * 0.014, 0, 0, 7); c.fillStyle = 'rgba(255,240,180,.8)'; c.fill(); }
    c.restore();
    if (inside) { c.save(); const ty = top.reduce((a, p) => Math.max(a, p[1]), -1e9), front = top.filter((p) => p[1] >= (Math.min(...top.map((s) => s[1])) + ty) / 2).sort((a, b) => a[0] - b[0]); c.beginPath(); c.moveTo(x0 - 60, front[0][1]); front.forEach((p) => c.lineTo(p[0], p[1])); c.lineTo(x1 + 60, front.at(-1)[1]); c.lineTo(x1 + 60, -999); c.lineTo(x0 - 60, -999); c.closePath(); c.clip(); inside(mb); c.restore(); }
    poly(top); c.lineWidth = lw * 2.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = lw * 1.35; c.strokeStyle = '#fdfcff'; c.stroke();
  }
  function ball([x, y, z], big = 1) {
    const [u, v, k] = P(x, y, z), r = R * k * big; const g = c.createRadialGradient(u - r * 0.35, v - r * 0.45, r * 0.1, u, v, r * 1.05); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#f4f2ea'); g.addColorStop(1, '#b9b3c8');
    c.beginPath(); c.arc(u, v, r, 0, 7); c.fillStyle = g; c.fill(); c.lineWidth = Math.max(1.1, r * 0.13); c.strokeStyle = INK; c.stroke(); return [u, v, r];
  }
  function under([x, y, z]) {        // its shadow, and itself in the plexiglass
    if (Math.abs(x) >= WIDE / 2 || z >= LEN || z <= 0) return;
    if (Math.abs(x) < WIDE / 2 && z > 0 && z < LEN && y > 0) { const [u, v, k] = P(x, 0, z), f = 1 / (1 + y * 1.4); c.fillStyle = `rgba(10,8,30,${0.45 * f})`; c.beginPath(); c.ellipse(u, v, R * k * (1 + y * 0.25), R * k * 0.45 * (1 + y * 0.25), 0, 0, 7); c.fill(); if (y < 1) { const m = P(x, -y, z); c.save(); c.globalAlpha = 0.28 * (1 - y); c.beginPath(); c.arc(m[0], m[1], R * m[2], 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore(); } }
  }

  function lawn([x, y, z]) { const [u, v, k] = P(x, -TABLE, z), f = 1 / (1 + (y + TABLE) * 0.6); c.fillStyle = `rgba(5,10,20,${0.5 * f})`; c.beginPath(); c.ellipse(u, v, R * k * 1.2, R * k * 0.45, 0, 0, 7); c.fill(); }

  /* ---------- all of it ---------- */
  const spot = (n, i) => (n > 1 ? [-0.72, 0.72][i] : 0);
  let onMan = null;
  function men() {
    S.men.forEach((m, i) => {
      if (S.live?.[i]) { const p = P(spot(S.men.length, i), 0, MAN), r = (S.men.length > 1 ? 0.7 : 0.84) * p[2], y = Math.max(r + 6, P(0, 0, LEN)[1] - r + 0.02 * p[2]); onMan?.(i, p[0], y, r); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(p[0], y, r - 1, 0, 7); c.fill(); c.restore(); return; }     // on camera: a round window, his video is behind the picture
      const im = face(m.img); if (!im.naturalWidth) return; const p = P(spot(S.men.length, i), 0, MAN), w = 1.8 * p[2], h = w * im.naturalHeight / im.naturalWidth, top = P(0, 0, LEN)[1] + 3 - h; c.save(); c.drawImage(im, p[0] - w / 2, top, w, h); c.restore(); });
  }
  function draw() {
    if (!W) return; cp = Math.cos(cam[3]); sp = Math.sin(cam[3]); c.save(); c.clearRect(0, 0, W, H);
    if (roll) { c.translate(W / 2, H / 2); c.rotate(roll); c.scale(1 + Math.abs(roll) * 1.6, 1 + Math.abs(roll) * 1.6); c.translate(-W / 2, -H / 2); }
    const flip = (q) => Object.assign([-q[0], LEN - q[1], -(q[2] || 0), -(q[3] || 0), q[4] || 0, -(q[5] ?? 1), -(q[6] || 0)], { e: q.e }), empty = (n) => empties(n, LEN).map((k) => Object.assign([k.x, k.z, 0, 0, 0, 1, 0], { e: true })), still = (l, n) => [...l.map((k) => [k.x, k.z, 0, 0, 0, 1, 0]), ...empty(n)];
    const far = air?.away ? air.rack : still(S.far, S.gone[0]), near = (air && !air.away ? air.rack : still(S.near, S.gone[1])).map(flip), all = [...far, ...near].sort((a, b) => b[1] - a[1]);
    const b = air ? (air.away ? air.at : [-air.at[0], air.at[1], LEN - air.at[2]]) : null, home = air && air.in >= 0 ? (air.away ? air.rack[air.in] : flip(air.rack[air.in])) : null;
    // the ball goes in where it really is: behind him, between him and the table, under the edge beside it, or over the table among the cups, whichever is farther away first
    let put = !b || !!home; const layer = (now) => { if (!put && now) { if (Math.abs(b[0]) > 1 || b[2] > LEN || b[2] < 0) lawn(b); ball(b); put = true; } };
    yard(); layer(b && b[2] > MAN); men(); layer(b && b[1] < 0 && (b[2] > LEN || Math.abs(b[0]) > 1) && b[2] > 0); table();
    all.forEach((q) => mirror(q)); if (!put) under(b); plexi(); layer(b && b[2] > LEN);
    for (const q of all) { if (!put && b[2] > q[1] + 0.02 && b[1] < CUP.h + 0.3) { ball(b); put = true; } const mine = home && Math.hypot(home[0] - q[0], home[1] - q[1]) < 0.001; cup(q, mine ? () => ball(b) : null); }
    if (!put) ball(b);
    for (const d of drops) { const p = P(d.x, d.y, d.z); c.beginPath(); c.arc(p[0], p[1], Math.max(1, d.r * p[2]), 0, 7); c.fillStyle = d.c; c.fill(); }
    if (S.hand && !air) { const [x, y, z] = held ?? rest(); const [u, v, r] = ball([x, y, z], 1.12); if (!held) { c.beginPath(); c.arc(u, v, r + 6 + 2 * Math.sin((performance.now() - t0) / 260), 0, 7); c.lineWidth = 2.5; c.strokeStyle = 'rgba(138,235,193,.9)'; c.stroke(); } }
    c.restore();
  }
  // a few beers in: the ball drifts from side to side in his hand and the yard leans a little (owner, Dec 2026: subtle, funny, never impossible)
  const drift = (now = performance.now()) => { const t = (now - t0) / 1000; return S.tipsy * 0.13 * (Math.sin(t * 1.55) + 0.45 * Math.sin(t * 2.7 + 1)); };
  const rest = () => [drift(), HAND[0], HAND[1]];
  let want = null;
  function live() {
    cancelAnimationFrame(idle); let was = 0; const tick = () => { if (air || !S.hand) return; idle = requestAnimationFrame(tick); const now = performance.now(); if (!want && now - was < (S.tipsy ? 30 : 75)) return; was = now; const t = (now - t0) / 1000; if (!calm) roll = S.tipsy * 0.024 * Math.sin(t * 0.9); if (want) held = [want[0] + drift(), want[1], HAND[1]]; draw(); };      // waiting with no finger on the ball, only the ring moves: far fewer redraws, or a phone gets warm
    if (S.hand && !air) idle = requestAnimationFrame(tick); else { roll = 0; draw(); }
  }
  const splash = (x, z, v) => { if (calm) return; for (let i = 0; i < 6 + v * 12; i++) { const a = Math.random() * 6.283, s = 0.25 + Math.random() * 0.7; drops.push({ x, y: CUP.h * 0.9, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 1.6 + Math.random() * 2.6 * (0.5 + v), r: 0.008 + Math.random() * 0.014, c: Math.random() < 0.35 ? '#fff3cf' : '#f0a92a' }); } };
  function glide(to, ms) { return new Promise((ok) => { if (calm || !W) { cam = [...to]; draw(); return ok(); } const a = [...cam], s0 = performance.now(); cancelAnimationFrame(raf); const s = (now) => { const e = ease((now - s0) / ms); cam = a.map((v, i) => mix(v, to[i], e)); draw(); if (e < 1) raf = requestAnimationFrame(s); else ok(); }; raf = requestAnimationFrame(s); }); }

  return {
    size, draw, pos: (...p) => { cp = Math.cos(cam[3]); sp = Math.sin(cam[3]); return P(...p); }, home: () => P(...rest()),
    // is this spot on the picture on the table (its cups and its front side too)?
    onTable(x, y) { const w = WIDE / 2, a = P(-w, 0, LEN), b = P(-w, 0, 0), t = (y - a[1]) / (b[1] - a[1]), half = (W / 2 - a[0]) + (a[0] - b[0]) * Math.max(0, Math.min(1, t)), mid = P(0, 0, LEN / 2)[0]; return y > P(0, CUP.h, LEN)[1] && y < P(0, -THICK, 0)[1] && Math.abs(x - mid) <= half + 6; },
    boom(im, fn) {      // in the same night as the yard
      const q = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = q.getContext('2d'); g.drawImage(im, 0, 0, q.width, q.height); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(24,32,84,.36)'; g.fillRect(0, 0, q.width, q.height); boom = q; onBoom = fn; draw();
    },
    men(fn) { onMan = fn; },      // told where each live face goes, every time the picture is drawn: (which man, x, y, radius)
    head: (i, n) => { const p = P(spot(n, i), 0, MAN), t = P(0, 0, LEN)[1] - p[2] * 1.72; return [p[0], t, p[2]]; },
    set(s) { if (s.len && s.len !== LEN) fit(s.len); S = { ...S, ...s }; if (!air) live(); },
    hold(dx, dy) { cam = [...EYE.wait]; const k = F / (HAND[1] - EYE.wait[2]), l = (v, m) => m * Math.tanh(v / m); want = [l(dx / k, 0.62), HAND[0] - l(dy / k, 0.42)]; held = [want[0] + drift(), want[1], HAND[1]]; draw(); return held; },
    drop() { held = want = null; live(); },
    // where on the table a line on the screen from the ball, leaning this much, crosses the middle of the rack
    aim(from, lean) { const a = P(...from), m = P(0, CUP.h, middle(LEN)); return (a[0] + lean * (a[1] - m[1]) - W / 2) / m[2] + cam[0]; },
    fly(r, away, { onHit, quick } = {}) {
      return new Promise((ok) => {
        cancelAnimationFrame(raf); cancelAnimationFrame(idle); const n = r.path.length, s0 = performance.now(), T = n / 60, from = [...cam], to = away ? EYE.far : EYE.near, first = (r.hits[0]?.[1] ?? 1) * 0.92, wet = r.hits.find(([k]) => k === 'splash')?.[1] ?? 99; let h = 0, was = 0; held = want = null; const r0 = roll;
        const inn = r.made >= 0 ? r.cups.findIndex((k) => k.i === r.made) : -1;
        const step = (now) => {
          const t = Math.max(0, now - s0) / 1000 * (quick ? 1.5 : 1), i = Math.min(n - 1, t * 60), a = Math.floor(i), b = Math.min(n - 1, a + 1), u = i - a, p = r.path[a], q = r.path[b], cups = r.cups.length;
          while (h < r.hits.length && r.hits[h][1] <= t) { const x = r.hits[h++]; if (x[0] === 'splash') { const g = away ? [p[0], p[2]] : [-p[0], LEN - p[2]]; splash(g[0], g[1], x[2]); } onHit?.(...x); }
          const e = ease(t / first); if (!calm) { cam = from.map((v, j) => mix(v, to[j], e)); roll = r0 * (1 - e); }
          const at = p.map((v, j) => mix(v, q[j], u)), rack = r.racks[a].map((k, j) => k.map((v, m) => mix(v, r.racks[b][j][m], m > 4 ? 0 : u))); rack.forEach((k, j) => { if (j >= cups) k.e = true; });
          air = { away, at, rack, in: inn >= 0 && (t >= wet || (at[1] < CUP.h && Math.hypot(at[0] - rack[inn][0], at[2] - rack[inn][1]) < CUP.top)) ? inn : -1 };
          const dt = Math.min(0.05, t - was); was = t; for (const d of drops) { d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; } drops = drops.filter((d) => d.y > 0.01);
          draw(); if (t < T) raf = requestAnimationFrame(step); else { S[away ? 'far' : 'near'] = r.cups; drops = []; ok(); }
        };
        raf = requestAnimationFrame(step);
      });
    },
    // a re-rack: the cups slide to their new spots
    async move(cups, away) { const k = away ? 'far' : 'near', a = S[k], s0 = performance.now(); air = null; if (calm) { S[k] = cups; return draw(); } await new Promise((ok) => { const f = (now) => { const e = ease((now - s0) / 700); S[k] = cups.map((c) => { const o = a.find((x) => x.i === c.i) ?? c; return { i: c.i, x: mix(o.x, c.x, e), z: mix(o.z, c.z, e) }; }); draw(); if (e < 1) raf = requestAnimationFrame(f); else ok(); }; raf = requestAnimationFrame(f); }); },
    // the ball is picked up, the cup (gone = its number) with it, and the eye goes back to where you stand
    async rest(ms = 480) { air = null; roll = 0; await glide(EYE.wait, ms); },
    look: (k, ms = 500) => glide(EYE[k], ms), still(k, a) { cam = [...EYE[k]]; air = a ?? null; draw(); },
    stop() { cancelAnimationFrame(raf); cancelAnimationFrame(idle); air = null; held = want = null; drops = []; roll = 0; cam = [...EYE.wait]; },
  };
}
