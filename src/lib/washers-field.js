// Washers: the yard, drawn on a canvas (the house, the box, the can, the washers). It knows nothing about rules or turns.
//   const f = field(canvas, housePicture)
//   f.set({ lying: [{x,y,z,zone,c}], box: 'navy' | 'white', hand: color | null })    what's in the yard
//   f.hold(x, y) / f.drop()      the washer follows the finger / goes back
//   await f.fly(flight, color, { onHit })    flight = fly() in washers-core.js; the picture moves in on the box while it's up
// Pictures in feet, the same as the flight: box at 0,0, you at z = -START.
import { litWindows } from './yard-night.js';
import { BOX as B, RING, THICK, START, HAND, BOOMBOX as BX } from './washers-core.js';
const INK = '#0b0b0b', LAWN = '#a7cb3e', PATH = '#f8e8d3';
export const PAINT = {                                                       // the owner's two boxes (Penn State): one navy, one white
  navy: { side: '#24427c', top: '#3b5fa3', in: '#1a3160', low: '#152850', back: '#2a4a87', line: '#1a3263', grainIn: '#1a3163', word: '#fff' },
  white: { side: '#f7f7f4', top: '#ffffff', in: '#dcdcd7', low: '#c9c9c4', back: '#ebebe7', line: '#dcdcd6', grainIn: '#c9c9c3', word: '#24427c' },
};
export const RINGS = { mint: ['#8aebc1', '#4fbd8f'], orange: ['#f4862c', '#b95f16'], steel: ['#c9ced2', '#868d93'] };
// the picture: how many of its pixels make a foot, where its lawn line is, which spot sits straight ahead, and the walk's edges there. The house is right behind the box (owner, Dec 2026)
const PIC = { ft: 62, x: 1330, w: 2046, h: 706, z: 1.15, walk: [1097, 1216], top: 661, props: [1020, 440, 220, 260], trees: 1712 };
const FAR = { z: -START - 1.9, h: 3.4 }, NEAR = { z: -4.65, h: 2.35 };        // where the eye is: waiting, and once it's down
export const WALK = -1.55;                                                    // the sidewalk starts here
const DEEP = 0.38;                                                         // how low the bottom of the can looks
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

// the walk comes straight down from the steps to the sidewalk (owner, Dec 2026: no bend in it): its left + right edge where it gets there, in feet
const FOOT = [-3, -1.2];
export function field(cv, house, wood, props) {
  const c = cv.getContext('2d'); let W = 0, H = 0, F = 0, HZ = 0, S = { lying: [], box: 'navy', hand: null }, cam = { ...FAR }, held = null, air = null, raf = 0, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let lit = null; const pic = new Image(); pic.onload = () => draw(); pic.src = house;
  const set = new Image(); if (props) { set.onload = () => draw(); set.src = props; }                         // the guitar + the empties by the steps, laid over the walk
  let boom = null, onBoom = null, dim = null, dimAt = -1;
  const grain = new Image(), dyed = {}; if (wood) { grain.onload = () => draw(); grain.src = wood; }          // the grain off the owner's trophy shelves, dyed to go with the board
  const P = (x, y, z) => { const k = F / Math.max(0.2, z - cam.z); return [W / 2 + x * k, HZ + (cam.h - y) * k, k]; };
  const poly = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const shape = (pts, fill, k, w = 0.036) => { poly(pts); c.lineJoin = 'round'; if (fill) { c.fillStyle = fill; c.fill(); } if (k) { c.lineWidth = Math.max(1.5, k * w); c.strokeStyle = INK; c.stroke(); } };
  const ring = (x, y, z, r, from = 0, to = 1, n = 40) => { const o = []; for (let i = 0; i <= n; i++) { const a = (from + (to - from) * (i / n)) * 6.28319; o.push(P(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); } return o; };

  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return;
    W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0); F = H * 1.13; HZ = H * 0.27; draw();
  }
  function yard() {
    const [x, y, k] = P(0, 0, PIC.z), s = k / PIC.ft * 0.62;
    c.fillStyle = '#7bcffc'; c.fillRect(0, 0, W, H);
    c.fillStyle = LAWN; c.fillRect(0, y - 26 * s, W, H - y + 26 * s);
    c.fillStyle = '#9bc139'; for (const [a, b, r] of [[2.6, -0.5, 1.2], [-3.4, 0.1, 1.1]]) { const q = P(a, 0, b); c.beginPath(); c.ellipse(q[0], q[1], r * q[2], r * q[2] * 0.09, 0, 0, 7); c.fill(); }
    c.fillStyle = '#0b0d02'; for (const [a, b] of [[1.35, -1.15], [4.6, 0.3], [3.4, -0.9], [-4.2, -0.4], [-6, 0.2]]) { const [u, v, q] = P(a, 0, b); for (const [d, g] of [[-0.09, -0.5], [0, 0], [0.09, 0.5]]) { c.beginPath(); c.ellipse(u + d * q, v - (d ? 0.045 : 0.075) * q, 0.03 * q, 0.075 * q, g, 0, 7); c.fill(); } }
    if (pic.complete && pic.naturalWidth) {                                   // a wide screen runs past the picture: the trees right of the house repeat (never the house: its sign would read backwards)
      const l = x - PIC.x * s, w = PIC.w * s, h = PIC.h * s, put = (f, at) => { c.save(); c.translate(at, y - h + 1); c.scale(f, 1); c.drawImage(pic, 0, 0, w, h); c.restore(); };
      if (l > 0) put(-1, l + 1); for (let r = l + w - 1, f = -1, n = PIC.w - PIC.trees; r < W; r += n * s - 1, f = -f) { c.save(); c.translate(f < 0 ? r + n * s : r, y - h + 1); c.scale(f, 1); c.drawImage(pic, PIC.trees, 0, n, PIC.h, 0, 0, n * s, h); c.restore(); } put(1, l);
    }
    // the front walk: two straight lines from the bottom step to the sidewalk; the guitar + the bottles go over it
    {
      const at = (px, py) => [x + (px - PIC.x) * s, y + 1 + (py - PIC.h) * s], z1 = Math.max(cam.z + 0.8, WALK), end = P(0, 0, z1), w0 = 6 * s, w1 = w0 * 1.3;
      const T = PIC.walk.map((e) => at(e, PIC.top)), E = FOOT.map((e) => [W / 2 + e * end[2], end[1] + 1]), mix = (i, t) => [T[i][0] + (E[i][0] - T[i][0]) * t, T[i][1] + (E[i][1] - T[i][1]) * t];
      poly([T[0], T[1], E[1], E[0]]); c.fillStyle = PATH; c.fill();
      c.strokeStyle = '#bba48b'; for (const t of [0.26, 0.6]) { const a = mix(0, t), b = mix(1, t); c.lineWidth = Math.max(1.5, w0 * (0.5 + t * 0.4)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.fillStyle = INK; for (const i of [0, 1]) { const up = mix(i, -7 * s / (E[i][1] - T[i][1])); poly([[up[0] - w0, up[1]], [up[0] + w0, up[1]], [E[i][0] + w1, E[i][1]], [E[i][0] - w1, E[i][1]]]); c.fill(); }
      if (set.complete && set.naturalWidth) { const [a, b, u, v] = PIC.props, q = at(a, b); c.drawImage(set, q[0], q[1], u * s, v * s); }
    }
    if (boom) { const [u, v, q] = P(BX.x, 0, BX.z), w = BX.w * q; c.fillStyle = 'rgba(40,30,10,.28)'; c.beginPath(); c.ellipse(u + w * 0.02, v, w * 0.52, w * 0.06, 0, 0, 7); c.fill(); }      // its shadow; the box itself = boombox()
    // the sidewalk along the bottom, where you stand
    { const a = P(0, 0, WALK), e = Math.max(cam.z + 0.5, WALK - 3), k = a[2];
      if (WALK - cam.z > 0.6) { c.fillStyle = PATH; c.fillRect(0, a[1], W, H - a[1]); c.fillStyle = INK; c.fillRect(0, a[1] - k * 0.03, W, Math.max(3, k * 0.06));
        c.lineCap = 'butt'; c.strokeStyle = '#bba48b'; for (let x = -7.5; x < 9; x += 2.5) { const p = P(x, 0, WALK), q = P(x, 0, e); c.lineWidth = Math.max(1.5, k * 0.04); c.beginPath(); c.moveTo(p[0], p[1] + k * 0.03); c.lineTo(q[0], q[1]); c.stroke(); } } }
    const over = y - PIC.h * s; if (over > 0) { c.fillStyle = '#7bcffc'; c.fillRect(0, 0, W, over + 1); }
    if (S.night) {          // the same yard after dark: all of it turned down, then the lit windows
      c.save(); c.globalAlpha = S.night; c.fillStyle = 'rgba(20,26,70,.18)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#4c5a96'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
      if (pic.complete && pic.naturalWidth) { lit ??= litWindows(pic); c.drawImage(lit, x - PIC.x * s, y - PIC.h * s + 1, PIC.w * s, PIC.h * s); } c.restore();
    }
  }
  // the boombox stands apart from the rest of the yard, so a washer can go behind it. After dark it's turned down like the yard is
  function boombox() {
    if (!boom) return; const n = S.night || 0, [u, v, q] = P(BX.x, 0, BX.z), w = BX.w * q, h = w * boom.height / boom.width;
    if (n && dimAt !== n) {
      dimAt = n; dim = Object.assign(document.createElement('canvas'), { width: boom.width, height: boom.height }); const g = dim.getContext('2d'), all = (how, fill) => { g.globalCompositeOperation = how; g.fillStyle = fill; g.fillRect(0, 0, dim.width, dim.height); };
      g.drawImage(boom, 0, 0, dim.width, dim.height); g.globalAlpha = n; all('source-atop', 'rgba(20,26,70,.18)'); all('multiply', '#4c5a96'); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(boom, 0, 0, dim.width, dim.height);
    }
    c.drawImage(n ? dim : boom, u - w / 2, v - h + w * 0.02, w, h); onBoom?.(u, v, w, h);
  }
  const hid = (p) => !!boom && p[0] < -0.7 && p[2] > BX.z + (p[1] > BX.low ? BX.deep + RING * 0.9 : 0.2);      // behind the boombox
  // a washer, turned any way: tip = how far it has rolled over (0 and PI = flat), turn = which way it faces. (x, y, z) = the middle of its top
  function washer([x, y, z], [face, edge], tip = 0, turn = 0, big = 1) {
    const ct = Math.cos(tip), st = Math.sin(tip), cu = Math.cos(turn), su = Math.sin(turn), n = [-st * cu, ct, -st * su], H = THICK * big / 2, R = RING * big, k = P(x, y, z)[2]; y -= THICK / 2;
    const at = (r, h) => { const o = []; for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.28319, u = Math.cos(a) * r, v = Math.sin(a) * r; o.push(P(x + u * ct * cu - v * su + n[0] * h, y + u * st + n[1] * h, z + u * ct * su + v * cu + n[2] * h)); } return o; };
    const e = [-x, cam.h - y, cam.z - z], q = (n[0] * e[0] + n[1] * e[1] + n[2] * e[2]) / Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]), f = q > 0 ? 1 : -1, open = Math.min(1, Math.abs(q) / 0.33);      // f = the face you can see, open = how much of it: thinner lines when it's nearly on edge
    const lw = Math.max(1, k * 0.017 * big * (0.5 + 0.5 * open));
    c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = INK; c.fillStyle = edge;
    poly(at(R, -H * f)); c.fill(); c.stroke(); poly(at(R, 0)); c.stroke(); for (const h of [-0.5, 0, 0.5]) { poly(at(R, H * f * h)); c.fill(); }
    const path = (pts) => pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.beginPath(); path(at(R, H * f)); c.closePath(); path(at(R * 0.4, H * f).reverse()); c.closePath(); c.fillStyle = face; c.fill('evenodd'); c.stroke(); if (open < 0.55) return;
    // the shine stays on the upper left, however it's turned
    const s = at(R * 0.74, H * f), m = s.reduce((b, p, i) => (p[0] * 0.8 + p[1] < s[b][0] * 0.8 + s[b][1] ? i : b), 0); c.beginPath(); path([-3, -2, -1, 0, 1, 2, 3].map((d) => s[(m + d + 34) % 34])); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = lw; c.lineCap = 'round'; c.stroke();
  }
  const shadow = (x, z, y, up) => { const [u, v, k] = P(x, y, z), r = RING * k * (1 + up * 0.12); c.fillStyle = `rgba(20,30,0,${0.34 / (1 + up * 0.5)})`; c.beginPath(); c.ellipse(u, v, r, r * 0.36, 0, 0, 7); c.fill(); };

  // wood grain on a board: a, b, d = its near-top-left, top-right and bottom-left corners on screen, cut = which part of the grain
  function woodgrain(a, b, d, color, [u, v, w, h]) {
    if (!grain.complete || !grain.naturalWidth) return;
    if (!dyed[color]) { const q = Object.assign(document.createElement('canvas'), { width: grain.naturalWidth, height: grain.naturalHeight }), g = q.getContext('2d'); g.drawImage(grain, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, q.width, q.height); dyed[color] = q; }
    c.save(); poly([a, b, [b[0] + d[0] - a[0], b[1] + d[1] - a[1]], d]); c.clip(); c.transform(b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], a[0], a[1]); c.imageSmoothingQuality = 'high'; c.drawImage(dyed[color], u, v, w, h, 0, 0, 1, 1); c.restore();
  }
  function boxBack(T) {
    const o = B.out, i = B.in, h = B.h, k = P(0, h, 0)[2];
    const g = P(0, 0, -o); c.fillStyle = S.night > 0.5 ? '#26372a' : '#8db034'; c.beginPath(); c.ellipse(g[0], g[1], o * 1.14 * g[2], o * 0.17 * g[2], 0, 0, 7); c.fill();
    shape([P(-o, h, -o), P(-o, h, o), P(o, h, o), P(o, h, -o)], T.top, k);
    const lip = [P(-i, h, -i), P(-i, h, i), P(i, h, i), P(i, h, -i)], f = B.floor; shape(lip, T.in, k, 0.026);
    c.save(); poly(lip); c.clip();
    // the inside: the back board catches the light, the two side ones don't, a line down each back corner, the felt on the bottom
    const bl = P(-i, h, i), br = P(i, h, i), dl = P(-i, f, i), dr = P(i, f, i), nl = P(-i, f, -i), nr = P(i, f, -i);
    poly([bl, br, dr, dl]); c.fillStyle = T.back; c.fill(); woodgrain(bl, br, dl, T.grainIn, [60, 0, 560, 200]);
    for (const q of [-1, 1]) { const A = P(q * i, h, -i), E = P(q * i, h, i), D = P(q * i, f, i), N = P(q * i, f, -i); c.save(); poly([A, E, D, N]); c.clip(); woodgrain([A[0], A[1]], E, [A[0] + D[0] - E[0], A[1] + D[1] - E[1]], T.grainIn, [0, 60, 500, 200]); c.restore(); }
    shape([nl, dl, dr, nr], '#6d6f73', k, 0.026);
    c.strokeStyle = INK; c.lineWidth = Math.max(1.5, k * 0.026); c.lineCap = 'butt'; for (const [p, q] of [[bl, dl], [br, dr]]) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
    c.restore(); poly(lip); c.stroke();
  }
  // the can's mouth: its far wall, darker the deeper it goes
  const mouth = () => poly(ring(0, B.canH, 0, B.can));
  function canBack() {
    const k = P(0, B.canH, 0)[2], a = P(0, B.canH, B.can)[1], b = P(0, B.canH, -B.can)[1], g = c.createLinearGradient(0, a, 0, b); g.addColorStop(0, '#7b8187'); g.addColorStop(0.45, '#43474c'); g.addColorStop(1, '#22252a');
    shape(ring(0, B.canH, 0, B.can), g, k, 0.03);
  }
  // what's in the can lies down in it, in its shade (owner, Jan 2027: it looked like it was floating at the top). From out here you'd see none of it, so the can is drawn a bit less deep than it is
  function inCan(l) {
    if (!l.length) return; c.save(); mouth(); c.clip();
    l.forEach((w) => washer([w.p[0] * 0.8, DEEP + (w.p[1] - 0.06) * (B.canH - DEEP) / (B.canH - 0.06), w.p[2] * 0.4 + 0.07], w.c, w.tip || 0, w.turn || 0));
    const a = P(0, B.canH, B.can)[1], b = P(0, B.canH, -B.can)[1], g = c.createLinearGradient(0, a, 0, b); g.addColorStop(0, 'rgba(15,18,22,.05)'); g.addColorStop(1, 'rgba(15,18,22,.3)'); mouth(); c.fillStyle = g; c.fill(); c.restore(); mouth(); c.lineWidth = Math.max(1.5, P(0, B.canH, 0)[2] * 0.03); c.strokeStyle = INK; c.stroke();
  }
  function canFront() {
    const r = B.can, h = B.canH, k = P(0, h, 0)[2], y0 = B.floor, front = (y) => ring(0, y, 0, r, 0.5, 1);
    const wall = [...front(h), ...front(y0).reverse()];
    shape(wall, '#d5d9dc', k, 0.03);
    c.save(); poly(wall); c.clip();
    const band = (a, b, col) => { const p = (t, y) => P(Math.cos(t * 6.28319) * r, y, Math.sin(t * 6.28319) * r); poly([p(a, h), p(b, h), p(b, -0.1), p(a, -0.1)]); c.fillStyle = col; c.fill(); };
    band(0.6, 0.67, '#ffffff'); band(0.86, 1, '#a4aab0'); band(0.8, 0.86, '#bfc5c9');
    c.strokeStyle = '#989fa5'; c.lineWidth = Math.max(1, k * 0.012); for (const t of [0.3, 0.42, 0.54, 0.66]) { c.beginPath(); front(y0 + (h - y0) * t).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
    c.restore();
    c.beginPath(); front(h).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.lineWidth = Math.max(1.5, k * 0.05); c.strokeStyle = INK; c.stroke();
    c.lineWidth = Math.max(0.8, k * 0.02); c.strokeStyle = '#f4f6f7'; c.stroke();
  }
  function boxFront(T) {
    const o = B.out, i = B.in, h = B.h, k = P(0, h, -o)[2];
    shape([P(-o, h, -o), P(o, h, -o), P(i, h, -i), P(-i, h, -i)], T.top, k, 0.026);
    const a = P(-o, h, -o), b = P(o, 0, -o), w = b[0] - a[0], t = b[1] - a[1];
    shape([a, P(o, h, -o), b, P(-o, 0, -o)], T.side, k);
    { const e = k * 0.018; woodgrain([a[0] + e, a[1] + e], [b[0] - e, a[1] + e], [a[0] + e, b[1] - e], T.line, [0, 0, 700, 258]); }
    c.fillStyle = T.word; c.font = `${t * 0.56}px "Rotundo 440",Rotundo,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.strokeStyle = T.side; c.lineWidth = t * 0.16; c.strokeText('440', a[0] + w / 2, a[1] + t * 0.71); c.fillText('440', a[0] + w / 2, a[1] + t * 0.71);
  }

  function draw() {
    if (!W) return; yard();
    const T = PAINT[S.box] || PAINT.navy, o = B.out, all = S.lying.map((w) => ({ p: [w.x, w.y, w.z], zone: w.zone, c: RINGS[w.c] }));
    let f = null; if (air) { const [x, y, z] = air.at; f = { p: [x, y, z], c: RINGS[air.c], tip: air.tip, turn: air.turn, zone: air.zone }; }
    const put = (w) => washer(w.p, w.c, w.tip || 0, w.turn || 0), far = (a, b) => b.p[2] - a.p[2] || a.p[1] - b.p[1];
    // where the one in the air belongs in the pile: behind the box, in the can, in the box, or in front of everything
    const m = f && Math.max(Math.abs(f.p[0]), Math.abs(f.p[2])), low = f && f.p[1] < B.h, spot = !f ? '' : hid(f.p) ? 'hid' : low && m < o ? (Math.hypot(f.p[0], f.p[2]) < B.can && f.zone === 'can' ? 'can' : 'box') : f.p[2] > o && low ? 'back' : 'front';
    if (f) { const over = m < B.in ? B.floor : 0; if (!(over && spot !== 'box')) shadow(f.p[0], f.p[2], over, Math.max(0, f.p[1])); }
    const grass = all.filter((w) => w.zone === 'out');
    for (const w of grass) shadow(w.p[0] + 0.012, w.p[2] - 0.02, 0, 0);
    [...grass.filter((w) => hid(w.p)), ...(spot === 'hid' ? [f] : [])].sort(far).forEach(put); boombox();
    [...grass.filter((w) => w.p[2] > 0 && !hid(w.p)), ...(spot === 'back' ? [f] : [])].sort(far).forEach(put);
    boxBack(T);
    {
      const box = [...all.filter((w) => w.zone === 'box'), ...(spot === 'box' ? [f] : [])].sort(far), z = -0.02;
      box.filter((w) => w.p[2] > z).forEach(put); canBack();
      const up = spot === 'can' && f.p[1] >= B.canH; inCan([...all.filter((w) => w.zone === 'can'), ...(spot === 'can' && !up ? [f] : [])].sort((a, b) => a.p[1] - b.p[1])); if (up) put(f);
      canFront(); box.filter((w) => w.p[2] <= z).forEach(put);
    }
    boxFront(T);
    grass.filter((w) => w.p[2] <= 0).sort(far).forEach(put);
    if (spot === 'front') put(f);
    if (S.hand && !air) { const h = held || [0, HAND, -START]; washer(h, RINGS[S.hand], held ? 0.12 : 0, held ? -1.57 : 0, 1.05); }
  }
  const home = () => P(0, HAND, -START);
  return {
    size, draw, home, boom(im, fn) { boom = im; onBoom = fn; dimAt = -1; draw(); },      // fn = told where it is every time the picture is drawn
    pos: (x, y, z) => P(x, y, z), near: (z) => F / (z - (calm ? FAR : NEAR).z),      // near = how big a foot gets there once the picture has moved in
    set(s) { S = { ...S, ...s }; draw(); },
    // px from the washer's own spot; it lags a little behind the finger, and only so far
    hold(dx, dy) { const k = F / (-START - FAR.z), l = (v, m) => m * Math.tanh(v / m); held = [l(dx / k, 0.62), HAND - l(dy / k, 0.42), -START]; draw(); return held; },
    drop() { held = null; draw(); },
    back() { cam = { ...FAR }; draw(); },
    fly(r, color, { onHit, onFrame, quick } = {}) {
      return new Promise((ok) => {
        cancelAnimationFrame(raf); const n = r.path.length, t0 = performance.now(), T = n / 60, land = r.hits[0]?.[1] ?? 1; let h = 0; held = null;
        const step = (now) => {
          const t = Math.max(0, now - t0) / 1000 * (quick ? 1.6 : 1), i = Math.min(n - 1, t * 60), a = Math.floor(i), b = Math.min(n - 1, a + 1), u = i - a, p = r.path[a], q = r.path[b];
          while (h < r.hits.length && r.hits[h][1] <= t) { const q = r.hits[h++]; onHit?.(...q); }
          const e = ease(t / (land * 0.98)); if (!calm) cam = { z: FAR.z + (NEAR.z - FAR.z) * e, h: FAR.h + (NEAR.h - FAR.h) * e };
          const at = [0, 1, 2, 3, 4].map((j) => p[j] + (q[j] - p[j]) * u);
          air = { at, c: color, tip: at[3], turn: at[4], zone: Math.hypot(at[0], at[2]) < B.can ? r.end.zone === 'can' || at[1] > B.canH ? 'can' : 'box' : 'out' };
          draw(); onFrame?.();
          if (t < T) raf = requestAnimationFrame(step); else { air = null; S.lying = [...S.lying, { ...r.end, c: color }]; draw(); ok(); }
        };
        raf = requestAnimationFrame(step);
      });
    },
    // the picture eases back to where you stand
    rest(onFrame, ms = 450) { return new Promise((ok) => { if (calm) { cam = { ...FAR }; draw(); onFrame?.(); return ok(); } const a = { ...cam }, t0 = performance.now(); const s = (now) => { const e = ease(Math.max(0, now - t0) / ms); cam = { z: a.z + (FAR.z - a.z) * e, h: a.h + (FAR.h - a.h) * e }; draw(); onFrame?.(); if (e < 1) raf = requestAnimationFrame(s); else ok(); }; raf = requestAnimationFrame(s); }); },
    stop() { cancelAnimationFrame(raf); air = null; held = null; cam = { ...FAR }; },
  };
}
