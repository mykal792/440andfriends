// Pennsylvania Pizza Party: one pizza and how it's drawn (canvas). No page in here. Everything is in the pizza's own units: middle = 0,0, the rolled
// dough = R across its half. render() paints the whole thing into pie.out at how baked it is (bake: 0 raw, .7 to 1.3 just right, 2 = charcoal).
import { SAUCES, CHEESES, INEDIBLE, likes, NAMES, SQUEEZE, LOOKS } from '../data/pizza.js';
export const S = 680, R = 300, IN = 258, Q = 1.5, SLICES = 12;
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = (l) => l[(Math.random() * l.length) | 0];
const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = S * Q; const g = c.getContext('2d'); g.setTransform(Q, 0, 0, Q, S / 2 * Q, S / 2 * Q); return g; };
const wipe = (g) => g.clearRect(-S / 2, -S / 2, S, S), lay = (g, from) => g.drawImage(from.canvas, -S / 2, -S / 2, S, S);
const mix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t))})`; };
const tone = (b, [raw, done, burnt]) => (b < 1 ? mix(raw, done, clamp(b)) : mix(done, burnt, clamp(b - 1)));
export const phase = (b) => (b < 0.7 ? 'raw' : b <= 1.3 ? 'good' : 'burnt');

// the toppings' pictures, ready for the canvas
const pics = {};
export const loadPics = (svgs) => { for (const [k, s] of Object.entries(svgs)) { const i = pics[k] = new Image(); i.src = `data:image/svg+xml,${encodeURIComponent(s)}`; } };

export function newPie() {
  return { rx: 105, ry: 105, crust: 0, wob: [2, 3, 5, 7].map((n) => [n, rnd(0, TAU), rnd(0.5, 1) / n]), dark: sheet(), light: sheet(), raw: sheet(), melt: sheet(), out: sheet(), shreds: [], tops: [], spots: new Set(), cheesy: new Set(), bake: 0, sauces: new Set() };
}
// the dough's edge: a lump to start with, nearly round once it's rolled, never perfectly (somebody made it by hand)
function edge(g, pie, k = 1) {
  const lump = 0.018 + 0.1 * (1 - rolled(pie)); g.beginPath();
  for (let i = 0; i < 90; i++) { const a = i / 90 * TAU, r = k * (1 + lump * pie.wob.reduce((s, [n, p, v]) => s + v * Math.sin(n * a + p), 0)); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * pie.rx * r, Math.sin(a) * pie.ry * r); }
  g.closePath();
}
export const rolled = (pie) => clamp((pie.rx + pie.ry - 210) / (2 * R - 210));
export function roll(pie, dx, dy) {
  const a = Math.abs(dx), b = Math.abs(dy); pie.rx = Math.min(R, pie.rx + a * 0.085 + b * 0.035); pie.ry = Math.min(R, pie.ry + b * 0.085 + a * 0.035);
  if (rolled(pie) > 0.975) { pie.rx = pie.ry = R; return true; }
  return false;
}
// how much of the pizza has sauce / cheese on it: a grid of spots, ticked off as they're covered
const GRID = []; for (let x = -240; x <= 240; x += 34) for (let y = -240; y <= 240; y += 34) if (Math.hypot(x, y) < 240) GRID.push([x, y]);
const tick = (set, x, y, r) => GRID.forEach(([a, b], i) => { if (Math.hypot(a - x, b - y) < r) set.add(i); });
export const cover = (set) => clamp(set.size / GRID.length / 0.94);
export function sauce(pie, key, x0, y0, x1, y1) {
  const c = SAUCES.find((s) => s.key === key), n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 14)); if (Math.hypot(x1, y1) > R) return; pie.sauces.add(key);
  for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n + rnd(-4, 4), y = y0 + (y1 - y0) * i / n + rnd(-4, 4), r = rnd(34, 43); for (const [g, col, k] of [[pie.dark, c.dark, r], [pie.light, c.light, r - 5]]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, k, 0, TAU); g.fill(); } tick(pie.spots, x, y, 42); }
}
export function clearSauce(pie) { wipe(pie.dark); wipe(pie.light); pie.spots.clear(); pie.sauces.clear(); }
export const MOST = 950;
export function shred(key, x, y) { const d = Math.hypot(x, y), k = d > IN - 12 ? (IN - 12) / d : 1; return { x: x * k, y: y * k, a: rnd(0, Math.PI), l: rnd(11, 19), c: pick(CHEESES.find((c) => c.key === key).c), s: Math.random() }; }
export function drawShred(g, s, y = s.y) { const dx = Math.cos(s.a) * s.l, dy = Math.sin(s.a) * s.l; g.lineCap = 'round'; for (const [w, c] of [[11, s.c[0]], [6.5, s.c[1]]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(s.x - dx, y - dy); g.lineTo(s.x + dx, y + dy); g.stroke(); } }
export function cheese(pie, s) { if (pie.shreds.length >= MOST) return; pie.shreds.push(s); drawShred(pie.raw, s); tick(pie.cheesy, s.x, s.y, 24); }
export function clearCheese(pie) { wipe(pie.raw); pie.shreds.length = 0; pie.cheesy.clear(); }
export const size = (k) => (k === 'sprinkles' ? 122 : k === 'olive' ? 92 : 104);
export const top = (key, x, y) => ({ key, pic: LOOKS[key] ? `${key}-${1 + (Math.random() * LOOKS[key] | 0)}` : key, x, y, a: key === 'sprinkles' ? rnd(0, TAU) : rnd(-0.45, 0.45) });
export const onPie = (x, y) => Math.hypot(x, y) < IN - 8;
// ketchup + mustard out of the bottle: one squeeze = one thing in pie.tops, a line (runs of points, a new run each time it leaves the pizza) + drips
export const squirt = (key) => ({ key, runs: [], dots: [], n: 0, x: 1e4, y: 1e4 });
export function squeeze(q, x, y) {
  if (Math.hypot(x, y) > R - 22) { q.off = true; return false; }
  if (!q.runs.length || q.off) { q.runs.push([]); q.off = false; } const run = q.runs.at(-1), l = run.at(-1); if (l && Math.hypot(l[0] - x, l[1] - y) < 5) return false;
  run.push([x, y]); q.n++; if (Math.random() < 0.09) { const a = rnd(0, TAU), d = rnd(24, 74), p = [x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(3.5, 8)]; if (Math.hypot(p[0], p[1]) < R - 24) q.dots.push(p); }
  return true;
}
function drawSquirt(g, q) {
  const c = SQUEEZE[q.key]; g.lineCap = g.lineJoin = 'round';
  [[21, 0], [14, 0], [3.4, 3]].forEach(([w, up], i) => { g.strokeStyle = g.fillStyle = c[i]; g.lineWidth = w; g.beginPath(); for (const r of q.runs) { const z = r.at(-1); g.moveTo(r[0][0] - up, r[0][1] - up); for (let j = 1; j < r.length - 1; j++) g.quadraticCurveTo(r[j][0] - up, r[j][1] - up, (r[j][0] + r[j + 1][0]) / 2 - up, (r[j][1] + r[j + 1][1]) / 2 - up); g.lineTo(z[0] - up + 0.1, z[1] - up); } g.stroke(); if (i < 2) for (const [x, y, r] of q.dots) { g.beginPath(); g.arc(x, y, r + (i ? 0 : 3.5), 0, TAU); g.fill(); } });
}

function melted(pie, m, b) {
  const g = pie.melt; wipe(g);
  for (const [grow, side] of [[0, 0], [-5, 1]]) for (const s of pie.shreds) { g.fillStyle = s.c[side]; const r = 8 + 18 * m * (0.7 + 0.5 * s.s) + grow; g.beginPath(); g.ellipse(s.x, s.y, r * 1.25, r, s.a, 0, TAU); g.fill(); }
  if (b > 0.55) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(176,96,30,${clamp((b - 0.55) * 0.75, 0, 0.6)})`; pie.shreds.forEach((s, i) => { if (i % 7 === 0) { g.beginPath(); g.ellipse(s.x + 4, s.y + 3, 6 + 7 * s.s, 4 + 5 * s.s, s.a, 0, TAU); g.fill(); } }); g.globalCompositeOperation = 'source-over'; }
}
export function render(pie, bake = pie.bake, tops = true) {
  const g = pie.out, b = pie.bake = bake, r = rolled(pie); wipe(g); g.lineJoin = 'round';
  const crust = tone(b, ['#f3d9a4', '#dd9c4e', '#5b3419']), base = tone(b, ['#fbeac4', '#f0c682', '#8a5a30']);
  edge(g, pie); g.fillStyle = crust; g.fill();
  if (pie.crust < 1) { const q = g.createRadialGradient(-pie.rx * 0.3, -pie.ry * 0.35, 10, 0, 0, Math.max(pie.rx, pie.ry)); q.addColorStop(0, '#fff6de'); q.addColorStop(0.65, '#f8e4b6'); q.addColorStop(1, mix('#dcb877', '#f3d9a4', r)); g.globalAlpha = 1 - pie.crust; g.fillStyle = q; g.fill(); g.globalAlpha = 1; }
  g.strokeStyle = '#333'; g.lineWidth = 7; g.stroke();
  if (pie.crust) {
    g.globalAlpha = pie.crust; g.lineCap = 'round'; edge(g, pie, 0.872); g.fillStyle = base; g.fill(); g.strokeStyle = tone(b, ['#dfbd7d', '#b9762f', '#3c2110']); g.lineWidth = 6; g.stroke();
    g.strokeStyle = tone(b, ['#fff3d2', '#f4c687', '#8a5a36']); g.lineWidth = 9; for (const [a, l] of [[3.5, 0.55], [4.5, 0.3], [5.6, 0.2], [1, 0.16], [2.3, 0.22]]) { g.beginPath(); g.arc(0, 0, 283, a, a + l); g.stroke(); }
    if (b > 0.5) { g.fillStyle = `rgba(122,62,20,${clamp((b - 0.5) * 0.9, 0, 0.55)})`; for (let i = 0; i < 17; i++) { const a = i * 2.4, q = 274 + (i * 7) % 15; g.beginPath(); g.ellipse(Math.cos(a) * q, Math.sin(a) * q, 7 + i % 4 * 2.5, 5, a + 1.57, 0, TAU); g.fill(); } }
    g.globalAlpha = 1; g.save(); edge(g, pie, 0.865); g.clip(); lay(g, pie.dark); lay(g, pie.light);
    const m = clamp(b / 0.75);
    if (pie.shreds.length) { if (m < 1) { g.globalAlpha = 1 - m * m; lay(g, pie.raw); } if (m > 0) { melted(pie, m, b); g.globalAlpha = clamp(m * 1.5); lay(g, pie.melt); } g.globalAlpha = 1; }
    g.restore();
  }
  if (tops) for (const t of pie.tops) { if (t.runs) { drawSquirt(g, t); continue; } const i = pics[t.pic], s = size(t.key); if (!i?.complete || t.lift) continue; g.save(); g.translate(t.x, t.y); g.rotate(t.a); g.drawImage(i, -s / 2, -s / 2, s, s); g.restore(); }
  if (b > 0.3) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(160,84,20,${0.1 * clamp(b)})`; g.fillRect(-S / 2, -S / 2, S, S); if (b > 1.25) { g.fillStyle = `rgba(28,18,12,${clamp((b - 1.25) * 1.15, 0, 0.8)})`; g.fillRect(-S / 2, -S / 2, S, S); } g.globalCompositeOperation = 'source-over'; }
  return g.canvas;
}
export const drawTop = (g, key, x, y, a = 0, s = size(key)) => { const i = pics[key]; if (i?.complete) { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(i, -s / 2, -s / 2, s, s); g.restore(); } };

// slices: 0 starts at the top and they go round like a clock
const WIDE = TAU / SLICES;
export const sliceAt = (x, y) => Math.floor((((Math.atan2(y, x) + Math.PI / 2) % TAU) + TAU) % TAU / WIDE);
export const middle = (i) => (i + 0.5) * WIDE - Math.PI / 2;
// what's on slice i: anything whose middle is on it, or right on the cut
const onIt = (i, x, y) => { const d = Math.hypot(x, y); let off = Math.atan2(y, x) - middle(i); off = Math.atan2(Math.sin(off), Math.cos(off)); return (Math.abs(off) - WIDE / 2) * d < 16 && Math.abs(off) < 1.4; };
export const onSlice = (pie, i) => new Set(pie.tops.filter((t) => (t.runs ? t.runs.flat().filter((p) => sliceAt(p[0], p[1]) === i).length > 3 : onIt(i, t.x, t.y))).map((t) => t.key));
const wedge = (g, r = R + 16) => { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, -WIDE / 2, WIDE / 2); g.closePath(); };
export function drawSlices(g, pie, left, k, gap = 7) { for (const i of left) { const a = middle(i); g.save(); g.scale(k, k); g.rotate(a); g.translate(gap, 0); wedge(g); g.clip(); g.rotate(-a); lay(g, pie.out); g.rotate(a); const q = WIDE / 2, x = Math.cos(q) * (R - 4), y = Math.sin(q) * (R - 4); g.beginPath(); g.moveTo(x, y); g.lineTo(0, 0); g.lineTo(x, -y); g.strokeStyle = 'rgba(70,40,20,.55)'; g.lineWidth = 4; g.stroke(); g.restore(); } }
// one slice on its own canvas, point up, ready to go in a mouth
export const SW = 176, SH = 324;
export function cutSlice(pie, i) {
  const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d');
  g.translate(SW / 2, 6); g.rotate(Math.PI / 2); wedge(g); g.save(); g.clip(); g.rotate(-middle(i)); lay(g, pie.out); g.restore(); wedge(g, R - 6); g.strokeStyle = '#333'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); const q = WIDE / 2; g.moveTo(Math.cos(q) * (R - 8), Math.sin(q) * (R - 8)); g.lineTo(3, 0); g.lineTo(Math.cos(q) * (R - 8), -Math.sin(q) * (R - 8)); g.stroke();
  return c;
}
// a bite out of it: everything above y goes, with tooth marks
export function bite(c, y) { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillRect(0, 0, SW, y); for (let x = -8; x < SW; x += 32) { g.beginPath(); g.arc(x + 16, y, 18, 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over'; }

// what he thinks of the slice: [how he takes it, the topping it's about]
export function taste(pie, i, who) {
  const t = likes(who), on = onSlice(pie, i), p = phase(pie.bake), bad = INEDIBLE.find((k) => on.has(k));
  if (bad) return [bad, bad];
  if (p !== 'good') return [p];
  if (on.has(t.yuck)) return ['yuck', t.yuck];
  if (on.has(t.love)) return ['love', t.love];
  return [on.size || pie.shreds.length > 60 ? 'good' : 'plain'];
}
export function nameFor(pie, label) {
  const n = {}; pie.tops.forEach((t) => { n[t.key] = (n[t.key] || 0) + (t.runs ? t.n / 40 : 1); }); const two = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 2).map((k) => label[k].replace('Gummy worms', 'Gummy Worm').replace(/(ies|ches|s)$/, (m) => ({ ies: 'i', ches: 'ch' }[m] ?? '')));
  return [pick(NAMES[phase(pie.bake)]), two.join(' ') || 'Cheese', pick(NAMES.end)].join(' ');
}
