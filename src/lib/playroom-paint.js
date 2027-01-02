// The Playroom's drawing paper (owner, Jan 2027): what a crayon, marker, fill, eraser and sticker do. No buttons in here (those: playroom-draw.js).
// Three sheets on top of each other: paint, the coloring page's lines, stickers. A 4th nobody sees (`flat`, blank pages only) has the same strokes
// without the crayon's grain, so the fill doesn't leak through a crayon line. Everything a kid does is one entry in `ops`; undo = the `base` picture
// + the ops left, drawn again. Old ones melt into `base` (MAX). Start over is an op too, so it can be undone.
const MAX = 40, MASKPX = 9e6;   // steps you can undo; fill shapes kept in memory (pixels)
const GRAIN = 256;
const mk = (w, h, o) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.x = c.getContext('2d', o); return c; };
const wipe = (c) => c.x.clearRect(0, 0, c.width, c.height);
const copy = (from, to) => { wipe(to); to.x.drawImage(from, 0, 0); };

// the paper's grain: where a crayon skips. The same every time, so a redo looks the same
const grain = (() => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = GRAIN, a = new Float32Array(n * n).map(r), b = new Float32Array(n * n);
  const at = (x, y) => a[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) t += at(x + i, y + j); b[y * n + x] = t / 9; }
  return b;
})();
const pats = {};
function crayon(color) {
  if (pats[color]) return pats[color];
  const c = mk(GRAIN, GRAIN), d = c.x.createImageData(GRAIN, GRAIN), v = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  grain.forEach((g, i) => { d.data.set(v, i * 4); d.data[i * 4 + 3] = Math.max(0, Math.min(255, (g - .405) * 5200)); });
  c.x.putImageData(d, 0, 0); return (pats[color] = c.x.createPattern(c, 'repeat'));
}
const pics = new Map();
export const picture = (src) => { if (!pics.has(src)) pics.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { pics.delete(src); no(new Error('picture')); }; i.src = src; })); return pics.get(src); };

// grows a 0/1 shape (or numbered shapes) by n pixels
function grow(m, w, h, n) {
  for (; n > 0; n--) { const s = m.slice(); for (let y = 1, i; y < h - 1; y++) for (i = y * w + 1; i < y * w + w - 1; i++) if (!s[i]) m[i] = s[i - 1] || s[i + 1] || s[i - w] || s[i + w]; }
  return m;
}

export class Paper {
  constructor(box, stickerUrl, changed) { this.box = box; this.url = stickerUrl; this.changed = changed; this.live = new Map(); }

  // doc = { w, h, line: address of a coloring page's picture | null, paint, flat: blobs, stickers }
  async open(doc) {
    const { w, h } = this, W = doc.w, H = doc.h;
    if (w !== W || h !== H) {
      this.w = W; this.h = H;
      for (const k of ['paint', 'lines', 'top', 'scratch', 'basePaint', 'baseFlat']) this[k] = mk(W, H);
      this.flat = mk(W, H, { willReadFrequently: true });
      this.box.replaceChildren(this.paint, this.lines, this.top);
    } else for (const k of ['paint', 'lines', 'top', 'basePaint', 'baseFlat', 'flat']) wipe(this[k]);
    this.ops = []; this.gone = []; this.live.clear(); this.shapes = null; this.masks = new Map(); this.line = !!doc.line;
    this.stickers = (doc.stickers || []).map((s) => ({ ...s })); this.baseStickers = this.stickers.map((s) => ({ ...s }));
    const [line, paint, flat] = await Promise.all([doc.line && picture(doc.line), ...[doc.paint, doc.flat].map((b) => b && blobPic(b)), ...this.stickers.map((s) => picture(this.url(s.id)))]);
    if (paint) this.paint.x.drawImage(paint, 0, 0); if (flat) this.flat.x.drawImage(flat, 0, 0);
    if (line) this.drawLines(line);
    copy(this.paint, this.basePaint); copy(this.flat, this.baseFlat); this.drawTop();
  }
  // gray picture -> see-through ink, and every closed-in piece of paper gets a number (`shapes`)
  drawLines(img) {
    const { w, h } = this, c = this.lines.x, x = Math.round((w - img.width) / 2), y = Math.round((h - img.height) / 2);
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(img, x, y);
    const d = c.getImageData(0, 0, w, h), p = d.data, n = w * h, lab = new Uint16Array(n), q = new Int32Array(n), open = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const g = p[i * 4]; open[i] = g > 128 ? 1 : 0; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 38; p[i * 4 + 3] = 255 - g; }
    c.putImageData(d, 0, 0);
    let id = 0;
    for (let s = 0; s < n; s++) {
      if (!open[s] || lab[s]) continue;
      id++; let a = 0, b = 1; q[0] = s; lab[s] = id;
      while (a < b) { const i = q[a++], X = i % w; if (X && open[i - 1] && !lab[i - 1]) { lab[i - 1] = id; q[b++] = i - 1; } if (X < w - 1 && open[i + 1] && !lab[i + 1]) { lab[i + 1] = id; q[b++] = i + 1; } if (i >= w && open[i - w] && !lab[i - w]) { lab[i - w] = id; q[b++] = i - w; } if (i < n - w && open[i + w] && !lab[i + w]) { lab[i + w] = id; q[b++] = i + w; } }
    }
    this.shapes = grow(lab, w, h, 3);   // a little under the ink, so no white shows along it
  }
  // which piece of paper is under a finger (on a line: the nearest one)
  shapeAt(x, y) {
    if (!this.shapes) return 0;
    const { w, h } = this; x = Math.round(x); y = Math.round(y);
    for (let r = 0; r < 48; r += 2) for (let a = 0, n = r ? Math.max(8, r * 2) : 1; a < n; a++) {
      const X = Math.round(x + r * Math.cos(a / n * 6.283)), Y = Math.round(y + r * Math.sin(a / n * 6.283)), v = X >= 0 && Y >= 0 && X < w && Y < h && this.shapes[Y * w + X]; if (v) return v;
    }
    return 0;
  }
  // a shape as a small cut-out: { c, x, y }
  cut(test) {
    const { w, h } = this; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (test(i)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 < 0) return null;
    const W = x1 - x0 + 1, H = y1 - y0 + 1, c = mk(W, H), d = c.x.createImageData(W, H), p = new Uint32Array(d.data.buffer);
    for (let y = 0; y < H; y++) for (let x = 0, i = (y + y0) * w + x0; x < W; x++, i++) if (test(i)) p[y * W + x] = 0xffffffff;
    c.x.putImageData(d, 0, 0); return { c, x: x0, y: y0 };
  }
  mask(id) {
    if (!this.masks.has(id)) { const s = this.shapes; this.masks.set(id, this.cut((i) => s[i] === id)); if (this.masks.size > 24) this.masks.delete(this.masks.keys().next().value); }
    return this.masks.get(id);
  }
  // blank page: everything connected to this spot in the same color
  flood(x, y) {
    const { w, h } = this, n = w * h, p = this.flat.x.getImageData(0, 0, w, h).data, m = new Uint8Array(n), q = new Int32Array(n);
    const s = Math.round(y) * w + Math.round(x), R = p[s * 4], G = p[s * 4 + 1], B = p[s * 4 + 2], A = p[s * 4 + 3];
    const same = (i) => { i *= 4; return A < 8 ? p[i + 3] < 100 : Math.abs(p[i + 3] - A) < 100 && Math.abs(p[i] - R) + Math.abs(p[i + 1] - G) + Math.abs(p[i + 2] - B) < 60; };
    let a = 0, b = 1; q[0] = s; m[s] = 1;
    while (a < b) { const i = q[a++], X = i % w; if (X && !m[i - 1] && same(i - 1)) { m[i - 1] = 1; q[b++] = i - 1; } if (X < w - 1 && !m[i + 1] && same(i + 1)) { m[i + 1] = 1; q[b++] = i + 1; } if (i >= w && !m[i - w] && same(i - w)) { m[i - w] = 1; q[b++] = i - w; } if (i < n - w && !m[i + w] && same(i + w)) { m[i + w] = 1; q[b++] = i + w; } }
    grow(m, w, h, 2); return this.cut((i) => m[i]);
  }

  // ---------- one stroke: { t: 's', k: crayon | marker | eraser, c, w, in: shape to stay inside (0 = anywhere), o: grain start, p: [[x, y], ...] } ----------
  trace(x, p, from, end) {
    x.beginPath();
    if (p.length === 1) { x.moveTo(p[0][0], p[0][1]); x.lineTo(p[0][0] + .1, p[0][1]); }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (let i = Math.max(1, from); i < p.length; i++) { const a = i === 1 ? p[0] : mid(p[i - 2], p[i - 1]), b = mid(p[i - 1], p[i]); x.moveTo(a[0], a[1]); x.quadraticCurveTo(p[i - 1][0], p[i - 1][1], b[0], b[1]); }
    if (end && p.length > 1) { const a = mid(p[p.length - 2], p[p.length - 1]), b = p[p.length - 1]; x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); }
    x.stroke();
  }
  stroke(op, from = 0, end = true) {
    const p = op.p, rub = op.k === 'eraser', put = (x, flat) => {
      x.lineCap = x.lineJoin = 'round'; x.lineWidth = op.w;
      if (op.k === 'crayon' && !flat) { const t = crayon(op.c); t.setTransform(new DOMMatrix().translate(op.o[0], op.o[1])); x.strokeStyle = t; } else x.strokeStyle = rub ? '#000' : op.c;
      this.trace(x, p, from, end);
    };
    const m = op.in && this.mask(op.in), P = this.paint.x;
    if (m) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const r = op.w / 2 + 2;
      for (let i = Math.max(0, from - 2); i < p.length; i++) { const [x, y] = p[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      x0 = Math.max(0, Math.floor(x0 - r)); y0 = Math.max(0, Math.floor(y0 - r)); const W = Math.min(this.w, Math.ceil(x1 + r)) - x0, H = Math.min(this.h, Math.ceil(y1 + r)) - y0; if (W < 1 || H < 1) return;
      const s = this.scratch.x; s.save(); s.beginPath(); s.rect(x0, y0, W, H); s.clip(); s.clearRect(x0, y0, W, H); put(s);
      s.globalCompositeOperation = 'destination-in'; s.drawImage(m.c, m.x, m.y); s.restore();
      P.drawImage(this.scratch, x0, y0, W, H, x0, y0, W, H); return;
    }
    for (const x of this.line ? [P] : [P, this.flat.x]) { x.save(); if (rub) x.globalCompositeOperation = 'destination-out'; put(x, x !== P); x.restore(); }
  }
  pour(op) {
    const m = op.in ? this.mask(op.in) : op.m; if (!m) return;
    const s = this.scratch.x, W = m.c.width, H = m.c.height; s.save(); s.beginPath(); s.rect(0, 0, W, H); s.clip(); s.clearRect(0, 0, W, H); s.drawImage(m.c, 0, 0);
    s.globalCompositeOperation = 'source-in'; s.fillStyle = op.c; s.fillRect(0, 0, W, H); s.restore();
    for (const x of this.line ? [this.paint.x] : [this.paint.x, this.flat.x]) x.drawImage(this.scratch, 0, 0, W, H, m.x, m.y, W, H);
  }
  play(op) {
    const S = this.stickers, at = (n) => S.findIndex((s) => s.n === n);
    if (op.t === 's') this.stroke(op); else if (op.t === 'f') this.pour(op);
    else if (op.t === 'k') S.push({ ...op.s }); else if (op.t === 'm') { const i = at(op.n); if (i >= 0) S.push({ ...S.splice(i, 1)[0], x: op.x, y: op.y }); } else if (op.t === 'x') { const i = at(op.n); if (i >= 0) S.splice(i, 1); }
    else if (op.t === 'c') { wipe(this.paint); wipe(this.flat); S.length = 0; }
  }
  drawTop() { wipe(this.top); for (const s of this.stickers) picture(this.url(s.id)).then((i) => { s.i = i; }, () => {}); this.paintTop(); }
  paintTop() {
    wipe(this.top); let wait = false;
    for (const s of this.stickers) { if (!s.i) { wait = true; picture(this.url(s.id)).then((i) => { s.i = i; this.paintTop(); }, () => {}); continue; } const k = s.s / Math.max(s.i.width, s.i.height); this.top.x.drawImage(s.i, s.x - s.i.width * k / 2, s.y - s.i.height * k / 2, s.i.width * k, s.i.height * k); }
    return wait;
  }
  done(op) {
    this.ops.push(op); this.gone = [];
    // the oldest steps melt into the base picture
    let px = 0; for (const o of this.ops) if (o.m) px += o.m.c.width * o.m.c.height;
    while (this.ops.length > MAX || (px > MASKPX && this.ops.length > 1)) { const o = this.ops.shift(); if (o.m) px -= o.m.c.width * o.m.c.height; this.melt(o); }
    this.changed?.();
  }
  melt(o) { const { paint, flat, stickers } = this; this.paint = this.basePaint; this.flat = this.baseFlat; this.stickers = this.baseStickers; this.play(o); this.paint = paint; this.flat = flat; this.stickers = stickers; }
  again() { copy(this.basePaint, this.paint); copy(this.baseFlat, this.flat); this.stickers = this.baseStickers.map((s) => ({ ...s })); this.ops.forEach((o) => this.play(o)); this.paintTop(); this.changed?.(); }
  undo() { if (!this.ops.length || this.live.size) return; this.gone.push(this.ops.pop()); this.again(); }
  redo() { if (!this.gone.length || this.live.size) return; const o = this.gone.pop(); this.ops.push(o); this.play(o); this.paintTop(); this.changed?.(); }
  clear() { if (this.live.size) return; const o = { t: 'c' }; this.play(o); this.paintTop(); this.done(o); }

  // ---------- fingers: tool = { k, c, w, inside, sticker, size } ----------
  hit(x, y) { for (let i = this.stickers.length - 1; i >= 0; i--) { const s = this.stickers[i]; if (!s.i) continue; const k = s.s / Math.max(s.i.width, s.i.height) / 2; if (Math.abs(x - s.x) < s.i.width * k && Math.abs(y - s.y) < s.i.height * k) return s; } return null; }
  down(id, x, y, tool) {
    const k = tool.k;
    if (k === 'fill') {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const op = { t: 'f', c: tool.c }; if (this.line) { op.in = this.shapeAt(x, y); if (!op.in) return; } else op.m = this.flood(Math.min(this.w - 1, x), Math.min(this.h - 1, y));
      this.play(op); this.done(op); return;
    }
    const s = (k === 'sticker' || k === 'eraser') && this.hit(x, y);
    if (k === 'sticker') {
      if (s) { this.stickers.splice(this.stickers.indexOf(s), 1); this.stickers.push(s); this.live.set(id, { s, dx: s.x - x, dy: s.y - y, x0: s.x, y0: s.y }); this.paintTop(); return; }
      if (!tool.sticker) return;
      const n = { n: Date.now() * 10 + Math.floor(Math.random() * 10), id: tool.sticker, x, y, s: tool.size }; this.stickers.push(n); this.live.set(id, { s: n, dx: 0, dy: 0, add: true }); this.paintTop(); return;
    }
    if (s) { const o = { t: 'x', n: s.n }; this.play(o); this.paintTop(); this.done(o); return; }
    const op = { t: 's', k, c: tool.c, w: tool.w, in: tool.inside && k !== 'eraser' ? this.shapeAt(x, y) : 0, o: [Math.floor(Math.random() * GRAIN), Math.floor(Math.random() * GRAIN)], p: [[x, y]] };
    this.live.set(id, { op }); this.stroke(op, 0, false);
  }
  move(id, pts) {
    const l = this.live.get(id); if (!l) return;
    if (l.s) { const [x, y] = pts[pts.length - 1]; l.s.x = Math.max(0, Math.min(this.w, x + l.dx)); l.s.y = Math.max(0, Math.min(this.h, y + l.dy)); this.paintTop(); return; }
    const p = l.op.p, from = p.length;
    for (const a of pts) { const b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1.5) p.push([Math.round(a[0] * 10) / 10, Math.round(a[1] * 10) / 10]); }
    if (p.length > from) this.stroke(l.op, from, false);
  }
  up(id) {
    const l = this.live.get(id); if (!l) return; this.live.delete(id);
    if (l.s) { const s = l.s; if (l.add) this.done({ t: 'k', s: { n: s.n, id: s.id, x: s.x, y: s.y, s: s.s } }); else if (Math.hypot(s.x - l.x0, s.y - l.y0) > 2) this.done({ t: 'm', n: s.n, x: s.x, y: s.y }); return; }
    if (l.op.p.length > 1) this.stroke(l.op, l.op.p.length, true); this.done(l.op);
  }

  // ---------- out ----------
  flatten(max) {
    const k = Math.min(1, max / Math.max(this.w, this.h)), c = mk(Math.round(this.w * k), Math.round(this.h * k)), x = c.x;
    x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); for (const s of [this.paint, this.lines, this.top]) x.drawImage(s, 0, 0, c.width, c.height);
    return c;
  }
  async save() {
    const png = (c) => new Promise((ok) => c.toBlob(ok, 'image/png')), jpg = (c, q) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
    const stickers = this.stickers.map(({ n, id, x, y, s }) => ({ n, id, x, y, s }));
    const [paint, flat, thumb] = await Promise.all([png(this.paint), this.line ? null : png(this.flat), jpg(this.flatten(520), .85)]);
    return { paint, flat, thumb, stickers };
  }
  jpeg(max = 1500, q = .88) { return new Promise((ok) => this.flatten(max).toBlob(ok, 'image/jpeg', q)); }
}
async function blobPic(b) { const u = URL.createObjectURL(b); try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); } }
