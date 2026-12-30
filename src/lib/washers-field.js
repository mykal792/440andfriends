// Washers: the yard, drawn on a canvas (the house, the box, the can, the washers). It knows nothing about rules or turns.
//   const f = field(canvas, housePicture)
//   f.set({ lying: [{x,y,z,zone,c}], box: 'navy' | 'white', hand: color | null })    what's in the yard
//   f.hold(x, y) / f.drop()      the washer follows the finger / goes back
//   await f.fly(flight, color, { onHit })    flight = fly() in washers-core.js; the picture moves in on the box while it's up
// Pictures in feet, the same as the flight: box at 0,0, you at z = -START.
import { BOX as B, RING, THICK, START, HAND } from './washers-core.js';
const INK = '#0b0b0b', LAWN = '#a7cb3e', PATH = '#f8e8d3';
export const PAINT = {                                                       // the owner's two boxes (Penn State): one navy, one white
  navy: { side: '#24427c', top: '#3b5fa3', in: '#1a3160', low: '#152850', line: '#16294f', word: '#fff' },
  white: { side: '#f7f7f4', top: '#ffffff', in: '#dcdcd7', low: '#c9c9c4', line: '#d3d3ce', word: '#24427c' },
};
export const RINGS = { mint: ['#8aebc1', '#4fbd8f'], orange: ['#f4862c', '#b95f16'], steel: ['#c9ced2', '#868d93'] };
// the picture: how many of its pixels make a foot, where its lawn line is, which spot sits straight ahead, and the walk's edges there. The house is right behind the box (owner, Dec 2026)
const PIC = { ft: 62, x: 1330, w: 2046, h: 706, z: 1.15, walk: [1078, 1235], trees: 1712 };
const FAR = { z: -START - 1.9, h: 3.4 }, NEAR = { z: -4.65, h: 2.35 };        // where the eye is: waiting, and once it's down
export const WALK = -1.55;                                                    // the sidewalk starts here
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

export function field(cv, house) {
  const c = cv.getContext('2d'); let W = 0, H = 0, F = 0, HZ = 0, S = { lying: [], box: 'navy', hand: null }, cam = { ...FAR }, held = null, air = null, raf = 0, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pic = new Image(); pic.onload = () => draw(); pic.src = house;
  const P = (x, y, z) => { const k = F / Math.max(0.2, z - cam.z); return [W / 2 + x * k, HZ + (cam.h - y) * k, k]; };
  const poly = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  const shape = (pts, fill, k, w = 0.036) => { poly(pts); if (fill) { c.fillStyle = fill; c.fill(); } if (k) { c.lineWidth = Math.max(1.5, k * w); c.strokeStyle = INK; c.stroke(); } };
  const ring = (x, y, z, r, from = 0, to = 1, n = 40) => { const o = []; for (let i = 0; i <= n; i++) { const a = (from + (to - from) * (i / n)) * 6.28319; o.push(P(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); } return o; };

  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return;
    W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); c.setTransform(d, 0, 0, d, 0, 0); F = H * 1.13; HZ = H * 0.27; draw();
  }
  function yard() {
    const [x, y, k] = P(0, 0, PIC.z), s = k / PIC.ft * 0.62;
    c.fillStyle = '#7bcffc'; c.fillRect(0, 0, W, H);
    c.fillStyle = LAWN; c.fillRect(0, y - 1, W, H - y + 1);
    // the walk comes on toward you
    const L = (PIC.walk[0] - PIC.x) * s, R = (PIC.walk[1] - PIC.x) * s, on = (px, z) => { const q = P(px / k, 0, z); return q; }, z1 = cam.z + 0.8;
    c.lineJoin = 'round'; poly([on(L, PIC.z), on(R, PIC.z), on(R * 1.12, z1), on(L * 1.12, z1)]); c.fillStyle = PATH; c.fill(); c.strokeStyle = INK; for (const e of [L, R]) { const a = on(e, PIC.z), b = on(e * 1.12, z1), w = 5 * s; c.beginPath(); c.moveTo(a[0] - w, a[1] - 2); c.lineTo(a[0] + w, a[1] - 2); c.lineTo(b[0] + w * 5, b[1]); c.lineTo(b[0] - w * 5, b[1]); c.fillStyle = INK; c.fill(); }
    c.strokeStyle = '#bba48b'; for (let z = PIC.z - 1.6; z > z1 + 0.5; z -= 2.2) { const f = 1 + 0.12 * (PIC.z - z) / (PIC.z - z1), a = on(L * f, z), b = on(R * f, z); c.lineWidth = Math.max(1.5, a[2] * 0.05); c.beginPath(); c.moveTo(a[0] + a[2] * 0.1, a[1]); c.lineTo(b[0] - a[2] * 0.1, b[1]); c.stroke(); }
    c.fillStyle = '#9bc139'; for (const [a, b, r] of [[2.6, -0.5, 1.2], [-3.4, 0.1, 1.1]]) { const q = P(a, 0, b); c.beginPath(); c.ellipse(q[0], q[1], r * q[2], r * q[2] * 0.09, 0, 0, 7); c.fill(); }
    // the sidewalk along the bottom, where you stand
    { const a = P(0, 0, WALK), e = Math.max(cam.z + 0.5, WALK - 3), k = a[2];
      if (WALK - cam.z > 0.6) { c.fillStyle = PATH; c.fillRect(0, a[1], W, H - a[1]); c.fillStyle = INK; c.fillRect(0, a[1] - k * 0.03, W, Math.max(3, k * 0.06));
        c.strokeStyle = '#bba48b'; for (let x = -7.5; x < 9; x += 2.5) { const p = P(x, 0, WALK - 0.03), q = P(x, 0, e); c.lineWidth = Math.max(1.5, k * 0.04); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); } } }
    c.fillStyle = '#0b0d02'; for (const [a, b] of [[1.35, -1.15], [-1.3, -0.5], [4.6, 0.3], [3.4, -0.9], [-4.2, -0.4], [-6, 0.2]]) { const [u, v, q] = P(a, 0, b); for (const [d, g] of [[-0.09, -0.5], [0, 0], [0.09, 0.5]]) { c.beginPath(); c.ellipse(u + d * q, v - (d ? 0.045 : 0.075) * q, 0.03 * q, 0.075 * q, g, 0, 7); c.fill(); } }
    if (pic.complete && pic.naturalWidth) {                                   // a wide screen runs past the picture: the trees right of the house repeat (never the house: its sign would read backwards)
      const l = x - PIC.x * s, w = PIC.w * s, h = PIC.h * s, put = (f, at) => { c.save(); c.translate(at, y - h + 1); c.scale(f, 1); c.drawImage(pic, 0, 0, w, h); c.restore(); };
      if (l > 0) put(-1, l + 1); for (let r = l + w - 1, f = -1, n = PIC.w - PIC.trees; r < W; r += n * s - 1, f = -f) { c.save(); c.translate(f < 0 ? r + n * s : r, y - h + 1); c.scale(f, 1); c.drawImage(pic, PIC.trees, 0, n, PIC.h, 0, 0, n * s, h); c.restore(); } put(1, l);
    }
    const over = y - PIC.h * s; if (over > 0) { c.fillStyle = '#7bcffc'; c.fillRect(0, 0, W, over + 1); }
  }
  // a washer: flat unless it's in the air (tip = how far it leans, turn = which way)
  function washer([x, y, z], [face, edge], tip = 0, turn = 0, big = 1) {
    const at = (r, up) => { const o = []; for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.28319, u = Math.cos(a) * r, v = Math.sin(a) * r, l = u * Math.cos(turn) + v * Math.sin(turn); o.push(P(x + u, y + up + l * tip, z + v)); } return o; };
    const k = P(x, y, z)[2], R = RING * big, lw = Math.max(1.2, k * 0.017 * big);
    c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = INK;
    poly(at(R, -THICK * big)); c.fillStyle = edge; c.fill(); c.stroke();
    const path = (pts) => pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.beginPath(); path(at(R, 0)); c.closePath(); path(at(R * 0.4, 0).reverse()); c.closePath(); c.fillStyle = face; c.fill('evenodd'); c.stroke();
    c.beginPath(); path(at(R * 0.74, 0).slice(9, 16)); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = lw; c.lineCap = 'round'; c.stroke();
  }
  const shadow = (x, z, y, up) => { const [u, v, k] = P(x, y, z), r = RING * k * (1 + up * 0.12); c.fillStyle = `rgba(20,30,0,${0.34 / (1 + up * 0.5)})`; c.beginPath(); c.ellipse(u, v, r, r * 0.36, 0, 0, 7); c.fill(); };

  function boxBack(T) {
    const o = B.out, i = B.in, h = B.h, k = P(0, h, 0)[2];
    const g = P(0, 0, -o); c.fillStyle = '#8db034'; c.beginPath(); c.ellipse(g[0], g[1], o * 1.14 * g[2], o * 0.17 * g[2], 0, 0, 7); c.fill();
    shape([P(-o, h, -o), P(-o, h, o), P(o, h, o), P(o, h, -o)], T.top, k);
    shape([P(-i, h, -i), P(-i, h, i), P(i, h, i), P(i, h, -i)], T.in, k, 0.026);
    c.save(); poly([P(-i, h, -i), P(-i, h, i), P(i, h, i), P(i, h, -i)]); c.clip();
    shape([P(-i, B.floor, -i), P(-i, B.floor, i), P(i, B.floor, i), P(i, B.floor, -i)], '#6d6f73', k, 0.022);     // felt on the bottom
    c.restore();
  }
  function canBack() { const r = B.can, k = P(0, B.canH, 0)[2]; shape(ring(0, B.canH, 0, r), '#3f4348', k, 0.03); }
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
    c.strokeStyle = T.line; c.lineWidth = Math.max(1, k * 0.016); c.lineCap = 'round';
    for (const [x0, x1, y] of [[0.05, 0.36, 0.34], [0.64, 0.94, 0.28], [0.08, 0.3, 0.72], [0.7, 0.95, 0.68]]) { c.beginPath(); c.moveTo(a[0] + w * x0, a[1] + t * y); c.quadraticCurveTo(a[0] + w * (x0 + x1) / 2, a[1] + t * (y + 0.09), a[0] + w * x1, a[1] + t * y); c.stroke(); }
    c.fillStyle = T.word; c.font = `${t * 0.56}px "Rotundo 440",Rotundo,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('440', a[0] + w / 2, a[1] + t * 0.71);
  }

  function draw() {
    if (!W) return; yard();
    const T = PAINT[S.box] || PAINT.navy, o = B.out, all = S.lying.map((w) => ({ p: [w.x, w.y, w.z], zone: w.zone, c: RINGS[w.c] }));
    let f = null; if (air) { const [x, y, z] = air.at; f = { p: [x, y, z], c: RINGS[air.c], tip: air.tip, turn: air.turn, zone: air.zone }; }
    const put = (w) => washer(w.p, w.c, w.tip || 0, w.turn || 0), far = (a, b) => b.p[2] - a.p[2] || a.p[1] - b.p[1];
    // where the one in the air belongs in the pile: behind the box, in the can, in the box, or in front of everything
    const m = f && Math.max(Math.abs(f.p[0]), Math.abs(f.p[2])), low = f && f.p[1] < B.h, spot = !f ? '' : low && m < o ? (Math.hypot(f.p[0], f.p[2]) < B.can && f.zone === 'can' ? 'can' : 'box') : f.p[2] > o && low ? 'back' : 'front';
    if (f) { const over = m < B.in ? B.floor : 0; if (!(over && spot !== 'box')) shadow(f.p[0], f.p[2], over, Math.max(0, f.p[1])); }
    const grass = all.filter((w) => w.zone === 'out');
    for (const w of grass) shadow(w.p[0] + 0.012, w.p[2] - 0.02, 0, 0);
    [...grass.filter((w) => w.p[2] > 0), ...(spot === 'back' ? [f] : [])].sort(far).forEach(put);
    boxBack(T);
    {
      const box = [...all.filter((w) => w.zone === 'box'), ...(spot === 'box' ? [f] : [])].sort(far), z = -0.02;
      box.filter((w) => w.p[2] > z).forEach(put); canBack();                 // (the ones in the can are drawn higher than they lie, or you'd never see them)
      [...all.filter((w) => w.zone === 'can'), ...(spot === 'can' ? [f] : [])].sort((a, b) => a.p[1] - b.p[1]).forEach((w) => put({ ...w, p: [w.p[0], w.p[1] < B.canH ? 0.375 + w.p[1] * 0.185 : w.p[1], w.p[2]] }));
      canFront(); box.filter((w) => w.p[2] <= z).forEach(put);
    }
    boxFront(T);
    grass.filter((w) => w.p[2] <= 0).sort(far).forEach(put);
    if (spot === 'front') put(f);
    if (S.hand && !air) { const h = held || [0, HAND, -START]; washer(h, RINGS[S.hand], held ? 0.12 : 0, held ? -1.57 : 0, 1.05); }
  }
  const home = () => P(0, HAND, -START);
  return {
    size, draw, home, pos: (x, y, z) => P(x, y, z),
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
          while (h < r.hits.length && r.hits[h][1] <= t) onHit?.(...r.hits[h++]);
          const e = ease(t / (land * 0.98)); if (!calm) cam = { z: FAR.z + (NEAR.z - FAR.z) * e, h: FAR.h + (NEAR.h - FAR.h) * e };
          const loose = Math.max(0, 1 - Math.max(0, t - land) * 3), at = [0, 1, 2].map((j) => p[j] + (q[j] - p[j]) * u);
          air = { at, c: color, tip: loose * (0.22 + 0.16 * Math.sin(t * 13)), turn: t * 9, zone: Math.hypot(at[0], at[2]) < B.can ? r.end.zone === 'can' || at[1] > B.canH ? 'can' : 'box' : 'out' };
          draw(); onFrame?.();
          if (t < T) raf = requestAnimationFrame(step); else { air = null; S.lying = [...S.lying, { ...r.end, c: color }]; draw(); ok(); }
        };
        raf = requestAnimationFrame(step);
      });
    },
    // the picture eases back to where you stand
    rest(ms = 450) { return new Promise((ok) => { if (calm) { cam = { ...FAR }; draw(); return ok(); } const a = { ...cam }, t0 = performance.now(); const s = (now) => { const e = ease(Math.max(0, now - t0) / ms); cam = { z: a.z + (FAR.z - a.z) * e, h: a.h + (FAR.h - a.h) * e }; draw(); if (e < 1) raf = requestAnimationFrame(s); else ok(); }; raf = requestAnimationFrame(s); }); },
    stop() { cancelAnimationFrame(raf); air = null; held = null; cam = { ...FAR }; },
  };
}
