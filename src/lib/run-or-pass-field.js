// Run or Pass: the field. A canvas drawn in perspective from the home sideline: x runs 0 to 120 with both end zones, y 0 to 53.3.
// The away team drives right, the home team left. run-or-pass.js moves the ball; this only draws and animates.
const MID = 26.65, K = 0.62, FONT = "'Rotundo 440','Rotundo',sans-serif";
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2), lin = (t) => t;

// the owner's own football (Football_small.svg, the Power Lines bar's), 204.91 x 125.54
const BALL = new Path2D('M204.91,62.75c0-.09,0-.17,0-.26C204.91,39.92,158.07-.01,100.63,0,43.18.01,0,45.15,0,62.53c0,.09,0,.17,0,.26h0c0,.09,0,.17,0,.26,0,22.57,46.84,62.5,104.28,62.49,57.44-.01,100.63-45.15,100.63-62.53,0-.09,0-.17,0-.26h0Z');
const LACES = new Path2D('M47.19 62.38H157.73M66.1 49.49V76.05M90.34 49.49V76.05M114.57 49.49V76.05M138.81 49.49V76.05');

export function makeField(cv, box, room) {
  const c = cv.getContext('2d');
  const F = { mid: MID, tm: null, run: 0, cam: { x: 60, w: 128 }, ball: { x: 60, y: MID, z: 0, r: 0 }, los: null, fd: null, off: 0, trail: [], live: null, flash: null, pin: false };
  let W = 0, H = 0, crowd = null, paper = [];

  const P = (x, y, z = 0) => { const t = y / 53.3, s = 1 / (1 + K * t), u = W / F.cam.w, D = H * 0.68; return [W / 2 + (x - F.cam.x) * u * s, H * 0.95 - D * (1 + K) * t * s - z * u * s, s * u]; };
  const quad = (x0, x1, y0, y1, f) => { const q = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]; c.fillStyle = f; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill(); };
  const line = (a, b, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); };
  // words painted on the grass; turn 1 / -1 = up or down the end zone
  const flat = (txt, x, y, size, col, turn = 0) => {
    const o = P(x, y), a = P(x + 0.1, y), b = P(x, y + 0.1), ux = (a[0] - o[0]) * 10, uy = (a[1] - o[1]) * 10, vx = (b[0] - o[0]) * 10, vy = (b[1] - o[1]) * 10, R = devicePixelRatio || 1;
    c.save();
    if (!turn) c.setTransform(ux * R, uy * R, -vx * R, -vy * R, o[0] * R, o[1] * R); else c.setTransform(vx * turn * R, vy * turn * R, ux * turn * R, uy * turn * R, o[0] * R, o[1] * R);
    c.scale(size / 20, size / 20); c.font = `20px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = col; c.fillText(txt, 0, 7); c.restore();
  };
  // end zone names letter by letter: each takes its own width, so an I doesn't get the room of an M
  const word = (txt, x, turn) => {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.font = `20px ${FONT}`; const w = [...txt].map((l) => c.measureText(l).width / 20); c.restore();
    const gap = 0.09, all = w.reduce((a, b) => a + b, 0) + gap * (w.length - 1), size = Math.min(6.6, 43 / all); let at = -all / 2;
    w.forEach((q, i) => { flat(txt[i], x, MID + (at + q / 2) * size * turn, size, '#fff', turn); at += q + gap; });
  };
  const makeCrowd = () => {
    crowd = document.createElement('canvas'); crowd.width = 1400; crowd.height = 150; const k = crowd.getContext('2d'); k.fillStyle = '#232323'; k.fillRect(0, 0, 1400, 150);
    const cs = [F.tm[0].c, F.tm[1].c, '#e4e4e4', '#8b8b88', '#55554f', '#bababa'];
    for (let y = 6; y < 150; y += 6) for (let x = (y % 12) / 2; x < 1400; x += 6) {
      const r = Math.random(); if (r < 0.12) continue;
      k.globalAlpha = 0.35 + (0.5 * y) / 150; k.fillStyle = r < 0.45 ? cs[x < 700 ? 0 : 1] : cs[(Math.random() * 6) | 0];
      k.beginPath(); k.arc(x + Math.random() * 2, y + Math.random() * 2, 2.1, 0, 7); k.fill();
    }
  };
  const post = (x) => {
    c.strokeStyle = '#f6c835'; c.lineCap = 'round'; const w = Math.max(2, P(x, MID)[2] * 0.45);
    line(P(x, MID), P(x, MID, 3.6), w * 1.3); line(P(x, MID - 4.6, 3.6), P(x, MID + 4.6, 3.6), w); for (const y of [MID - 4.6, MID + 4.6]) line(P(x, y, 3.6), P(x, y, 12), w);
  };
  // the line a play leaves behind; arc = how high the ball went
  const path = (s, a) => {
    c.globalAlpha = a; c.lineCap = 'round'; const z = s.arc || 0, pt = (t) => P(s.x0 + (s.x1 - s.x0) * t, s.y0 + (s.y1 - s.y0) * t, 4 * z * t * (1 - t) + (z ? 0.6 : 0.25));
    if (z) { c.strokeStyle = '#0003'; line(P(s.x0, s.y0), P(s.x0 + (s.x1 - s.x0) * s.t, s.y0 + (s.y1 - s.y0) * s.t), 3); }
    c.strokeStyle = s.col; c.lineWidth = z ? 3.2 : Math.max(4, W / 170); if (s.dash) c.setLineDash([2, 8]);
    c.beginPath(); for (let i = 0; i <= 28; i++) { const p = pt((s.t * i) / 28); i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.stroke(); c.setLineDash([]);
    if (s.end && s.t >= 1) {
      const e = pt(1); c.fillStyle = s.col;
      if (s.end === 'x') for (const q of [-1, 1]) line([e[0] - 6, e[1] - 5 * q], [e[0] + 6, e[1] + 5 * q], 3.5); else { c.beginPath(); c.arc(e[0], e[1], 4.5, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  };
  const football = () => {
    const b = F.ball, p = P(b.x, b.y, b.z + 0.8), q = P(b.x, b.y), r = Math.max(8, Math.min(13, p[2] * 1.25));
    c.fillStyle = '#0005'; c.beginPath(); c.ellipse(q[0], q[1] + 2, r * 0.95, r * 0.35, 0, 0, 7); c.fill();
    c.save(); c.translate(p[0], p[1]); c.rotate(b.r); const k = (r * 2.5) / 204.91; c.scale(k, k); c.translate(-102.46, -62.77); c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = '#fff'; c.lineWidth = 3.4 / k; c.stroke(BALL); c.fillStyle = '#754c29'; c.fill(BALL); c.lineWidth = 1.4 / k; c.stroke(LACES); c.restore();
    if (!F.pin || F.los == null) return;
    // whose ball, and which way they're going
    const t = F.tm[F.off], d = F.off ? -1 : 1, y = p[1] - r - 13; c.font = `14px ${FONT}`; const bw = c.measureText(t.a).width + 34, x = Math.min(W - bw / 2 - 6, Math.max(bw / 2 + 6, p[0]));
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - bw / 2 - 2, y - 15, bw + 4, 28, 14); c.fill(); c.beginPath(); c.moveTo(p[0] - 6, y + 12); c.lineTo(p[0] + 6, y + 12); c.lineTo(p[0], y + 19); c.fill();
    c.fillStyle = t.c; c.beginPath(); c.roundRect(x - bw / 2, y - 13, bw, 24, 12); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(t.a, x - d * 8, y + 4);
    const ax = x + d * (bw / 2 - 10); c.beginPath(); c.moveTo(ax + d * 4, y - 1); c.lineTo(ax - d * 4, y - 6); c.lineTo(ax - d * 4, y + 4); c.fill();
  };

  F.draw = () => {
    if (!F.tm || !W) return;
    const R = devicePixelRatio || 1; c.setTransform(R, 0, 0, R, 0, 0); c.fillStyle = '#1f1f1f'; c.fillRect(0, 0, W, H);
    const top = P(60, 53.3)[1]; if (!crowd) makeCrowd(); const cw = Math.max(W * 1.5, 900);
    c.drawImage(crowd, W / 2 - cw / 2 - (F.cam.x - 60) * 2.2, -4, cw, top + 2);
    const fade = c.createLinearGradient(0, 0, 0, top); fade.addColorStop(0, '#1f1f1fee'); fade.addColorStop(1, '#1f1f1f22'); c.fillStyle = fade; c.fillRect(0, 0, W, top);
    c.fillStyle = '#2b7a51'; c.fillRect(0, top - 3, W, H - top + 3); c.fillStyle = '#fff'; c.fillRect(0, top - 8, W, 5);
    quad(-1.6, 121.6, -1.6, 54.6, '#fff');
    for (let i = 0; i < 20; i++) quad(10 + i * 5, 15 + i * 5, 0, 53.3, i % 2 ? '#37935f' : '#2f8656');
    quad(0, 10, 0, 53.3, F.tm[0].c); quad(110, 120, 0, 53.3, F.tm[1].c); word(F.tm[0].n.toUpperCase(), 5, 1); word(F.tm[1].n.toUpperCase(), 115, -1);
    for (let i = 0; i <= 20; i++) { const x = 10 + i * 5, w = i % 20 ? 0.13 : 0.3; quad(x - w, x + w, 0, 53.3, i % 20 ? '#ffffffc9' : '#fff'); }
    for (let x = 11; x < 110; x++) if (x % 5) for (const y of [0.4, 23.1, 29.2, 51.9]) quad(x - 0.09, x + 0.09, y, y + 1, '#ffffffa8');
    for (let i = 1; i < 10; i++) for (const y of [8, 44.5]) flat(String((i < 5 ? i : 10 - i) * 10), 10 + i * 10, y, 3.7, '#ffffffd9');
    if (F.flash != null) quad(F.flash, F.flash + 10, 0, 53.3, '#ffffff38');
    post(120);
    if (F.fd != null) quad(F.fd - 0.28, F.fd + 0.28, 0, 53.3, '#f6c835'); if (F.los != null) quad(F.los - 0.28, F.los + 0.28, 0, 53.3, '#262626');
    F.trail.forEach((s, i) => path(s, Math.max(0.22, 0.62 - 0.09 * (F.trail.length - 1 - i)))); if (F.live) path(F.live, 1);
    post(0); football();
    for (const f of paper) { c.save(); c.translate(f.x, f.y); c.rotate(f.r); c.fillStyle = f.c; c.fillRect(-4, -2.5, 8, 5); c.restore(); }
  };
  // every animation belongs to the run it started in: F.stop() (leaving the game) ends them all where they are
  F.anim = (ms, f, e = ease) => new Promise((ok) => {
    const id = F.run, t0 = performance.now(); if (CALM) ms = 1;
    const k = (n) => { if (id !== F.run) return; const t = Math.min(1, Math.max(0, (n - t0) / ms)); f(e(t)); F.draw(); t < 1 ? requestAnimationFrame(k) : ok(); };
    requestAnimationFrame(k);
  });
  const hold = (x) => { const m = F.cam.w / 2 - (F.cam.w > 100 ? 6 : 3); return F.cam.w >= 124 ? 60 : Math.max(m, Math.min(120 - m, x)); };
  F.pan = (x, ms = 450) => { const a = F.cam.x, b = hold(x); return Math.abs(a - b) < 0.3 ? Promise.resolve() : F.anim(ms, (t) => { F.cam.x = a + (b - a) * t; }); };
  F.fly = (x1, y1, arc, col, ms, o = {}) => {
    const b = F.ball, s = (F.live = { x0: b.x, y0: b.y, x1, y1, arc, col, t: 0, ...o }), cx = F.cam.x, cx1 = hold((s.x0 + x1) / 2 + (x1 - s.x0) * 0.25); F.pin = false;
    return F.anim(ms, (t) => { s.t = t; b.x = s.x0 + (x1 - s.x0) * t; b.y = s.y0 + (y1 - s.y0) * t; b.z = 4 * arc * t * (1 - t); b.r = arc ? t * 12 : Math.sin(t * 18) * 0.2; F.cam.x = cx + (cx1 - cx) * t; }, arc ? lin : ease);
  };
  F.confetti = async (o) => {
    if (CALM) return; const cs = [F.tm[o].c, '#fff', '#f6c835', '#8aebc1'];
    const mine = (paper = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.7, r: Math.random() * 6, v: 2.5 + Math.random() * 3, w: Math.random() * 0.3 - 0.15, c: cs[(Math.random() * 4) | 0] })));
    await F.anim(2100, () => { for (const f of mine) { f.y += f.v; f.r += f.w; f.x += Math.sin(f.y / 18); } }, lin); if (paper === mine) paper = []; F.draw();
  };
  F.put = (x) => { Object.assign(F.ball, { x, y: MID, z: 0, r: 0 }); };
  F.stop = () => { F.run++; paper = []; F.trail = []; F.live = null; F.flash = null; };
  F.teams = (tm) => { F.tm = tm; crowd = null; };
  F.empty = () => { F.stop(); F.los = F.fd = null; F.pin = false; F.put(60); F.cam.x = hold(60); F.draw(); };
  F.size = () => {
    const w = box.clientWidth; if (!w) return; W = w;
    H = Math.round(W < 520 ? Math.min(280, W * 0.69) : Math.min(W * 0.42, Math.max(W * 0.26, room())));
    const R = devicePixelRatio || 1; cv.width = W * R; cv.height = H * R; cv.style.height = H + 'px'; F.cam.w = W < 520 ? 66 : W < 800 ? 104 : 128; F.cam.x = hold(F.ball.x); F.draw();
  };
  new ResizeObserver(() => { if (box.clientWidth !== W) F.size(); }).observe(box);
  return F;
}
