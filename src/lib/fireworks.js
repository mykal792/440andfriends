// Fireworks over the Stoop at midnight on New Year's (owner, Dec 2026: "can you add fireworks at midnight?"). stoop.js calls tick(seconds since midnight) once a second.
// They go up from the lawn, in front of the house and behind the furniture + the guys, so nobody's face is ever covered (on a computer the picture has almost no sky, behind the roof they'd be lost).
// First a big 2027 in sparks, then `show` seconds of it with a finale, then one now and then until `hours` is up. Each screen aims at the part of the yard it's showing. No sound.
// replay() = the button (owner: "see them again even after midnight").
// Every spark is worked out from its burst's age, nothing piles up; the loop only runs while something is in the air. Off = STOOP.newYear.fireworks in league.js. Reduced motion = none.
const COL = ['#8aebc1', '#f6c835', '#0c9bd7', '#f4862c', '#ed402e', '#fb287e', '#ffffff', '#2eb57b'], W = 2046, H = 918, LAWN = 690;
const R = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], TAU = Math.PI * 2;
export function fireworks({ pan, before, show = 180, hours = 1, replay = 35 }) {
  let cv = null, c = null, air = [], raf = 0, timers = [], first = true, lastCol = '';
  const size = () => { const w = Math.round(Math.min(2400, cv.clientWidth * Math.min(2, devicePixelRatio || 1))); if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W); } };
  // the part of the picture on this screen, in its own pixels
  const view = () => { const k = W / pan.scrollWidth, l = pan.scrollLeft * k, w = pan.clientWidth * k, a = pan.getBoundingClientRect(), b = cv.getBoundingClientRect(); return { l, w, top: Math.max(0, (a.top - b.top) * k) }; };
  const later = (f, ms) => { const t = setTimeout(() => { timers = timers.filter((x) => x !== t); f(); }, ms); timers.push(t); };
  const color = () => { let x; do x = pick(COL); while (x === lastCol); return (lastCol = x); };
  function rocket(big = 1) {
    const v = view(), x = v.l + v.w * R(.1, .9), y = v.top + R(90, 290), kind = pick(['ball', 'ball', 'two', 'ring', 'gold']), up = R(.75, 1);
    air.push({ t0: performance.now(), x, y, x0: x + R(-50, 50), up, kind, col: kind === 'gold' ? '#f6c835' : color(), col2: color(), life: kind === 'gold' ? 2.6 : 1.9, s: sparks(kind, big) });
    go();
  }
  function sparks(kind, big) {
    const r = R(330, 470) * big, n = kind === 'ring' ? 40 : kind === 'gold' ? 64 : 90, out = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R(-.06, .06), q = kind === 'ring' ? 1 : Math.sqrt(R(.08, 1)); out.push([Math.cos(a * (kind === 'ring' ? 1 : 7)) * r * q, Math.sin(a * (kind === 'ring' ? 1 : 7)) * r * q * (kind === 'ring' ? .62 : 1)]); }
    return out;
  }
  // the year, written in sparks: dots picked off the letters, flying out from the middle, hanging there, then falling
  async function year(y) {
    try { await document.fonts.load("200px 'Rotundo 440'"); } catch {}
    const v = view(), w = Math.min(780, v.w * .8), q = document.createElement('canvas'); q.width = 400; q.height = 150; const g = q.getContext('2d', { willReadFrequently: true });
    let px = 130; do g.font = `${px}px 'Rotundo 440', sans-serif`; while (g.measureText(y).width > 390 && (px -= 4)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(y, 200, 78);
    const d = g.getImageData(0, 0, 400, 150).data, k = w / 400, step = 7, s = [];
    for (let j = 3; j < 150; j += step) for (let i = 3; i < 400; i += step) if (d[(j * 400 + i) * 4 + 3] > 130) s.push([(i - 200) * k, (j - 75) * k, R(0, 1)]);
    air.push({ t0: performance.now(), x: v.l + v.w / 2, y: v.top + 75 * k + 50, x0: v.l + v.w / 2, up: 1, kind: 'year', col: '#f6c835', col2: '#ffffff', life: 5.2, s, r: step * k * .40 });
    go();
  }
  function paint(b, t) {
    c.lineCap = 'round';
    if (t < 0) {       // on its way up
      const p = 1 + t / b.up, at = (u) => { const e = 1 - (1 - u) ** 2; return [b.x0 + (b.x - b.x0) * e, LAWN + (b.y - LAWN) * e]; }, [x1, y1] = at(Math.max(0, p - .13)), [x2, y2] = at(p);
      c.globalAlpha = 1; c.strokeStyle = '#ffe9b0'; c.lineWidth = 5; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); return;
    }
    const u = t / b.life, fade = b.kind === 'year' ? Math.min(1, (1 - u) * 3.2) : Math.min(1, (1 - u) * 1.9);
    if (t < .5) { const r = b.kind === 'year' ? 520 : 330, g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r); g.addColorStop(0, b.col); g.addColorStop(1, 'transparent'); c.globalAlpha = .55 * (1 - t / .5); c.fillStyle = g; c.fillRect(b.x - r, b.y - r, 2 * r, 2 * r); }
    if (b.kind === 'year') {
      const e = 1 - Math.exp(-5.5 * t), drop = Math.max(0, t - 3.4);
      for (const k of [0, 1]) { c.globalAlpha = fade * (k ? .75 + .25 * Math.sin(t * 17) : 1); c.fillStyle = k ? b.col2 : b.col; c.beginPath();
        b.s.forEach(([x, y, z]) => { if ((z > .72) !== !!k) return; const X = b.x + x * e, Y = b.y + y * e + drop * drop * (50 + 90 * z); c.moveTo(X + b.r, Y); c.arc(X, Y, b.r, 0, TAU); }); c.fill(); }
      return;
    }
    const gold = b.kind === 'gold', K = gold ? 2 : 2.6, G = gold ? 62 : 44, pos = ([vx, vy], q) => { const e = (1 - Math.exp(-K * q)) / K * 1.25; return [b.x + vx * e, b.y + vy * e + G * q * q]; }, tail = gold ? .34 : .13;
    for (const k of [0, 1]) {
      c.globalAlpha = fade * (k && u > .45 ? .55 + .45 * Math.sin(t * 26) : 1); c.strokeStyle = k && b.kind === 'two' ? b.col2 : k && u > .45 ? '#fff' : b.col; c.lineWidth = (gold ? 4.5 : 6.5) * (1 - u * .45); c.beginPath();
      for (let i = k; i < b.s.length; i += 2) { const [x1, y1] = pos(b.s[i], Math.max(0, t - tail)), [x2, y2] = pos(b.s[i], t); c.moveTo(x1, y1); c.lineTo(x2, y2); } c.stroke();
    }
  }
  function frame(now) {
    raf = 0; if (!cv || !pan.clientWidth) { air = []; return; } size(); c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0); c.clearRect(0, 0, W, H);
    air = air.filter((b) => (now - b.t0) / 1000 - b.up < b.life);
    for (const b of air) paint(b, (now - b.t0) / 1000 - b.up);
    if (air.length) go();
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const volley = (n, over, big) => { for (let i = 0; i < n; i++) later(() => rocket(big), R(0, over)); };
  const clear = () => { timers.forEach(clearTimeout); timers = []; air = []; if (raf) cancelAnimationFrame(raf); raf = 0; cv?.remove(); cv = null; first = true; };
  const open = () => { if (cv) return; cv = document.createElement('canvas'); cv.className = 'yd-fw'; cv.setAttribute('aria-hidden', 'true'); before.before(cv); c = cv.getContext('2d'); size(); };
  function step(s, end, y) {      // second s of a show that's `end` seconds long
    if (s < end - 12) { if (s && s % 40 === 0) year(y); else if (s > 2) volley(s % 9 === 0 ? 5 : s % 2 ? 1 : 2, 950); }
    else if (s < end) volley(4, 950, 1.1);       // the finale
    else if (s === end) year(y);
  }
  const begin = (y) => { open(); year(y); volley(3, 900, .8); };
  let again = 0;
  return {
    tick(s, y) {
      if (again || !pan.clientWidth) return;      // a game is open over the yard
      if (!(s >= 0 && s < hours * 3600)) { if (cv) clear(); return; }
      if (document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      if (first) { first = false; begin(String(y)); return; }       // midnight, or whoever walks in a bit late
      if (s <= show) step(s, show, String(y)); else if (s > show + 6 && s % 7 === 0) volley(Math.random() < .5 ? 1 : 2, 1200);
    },
    // the button: a shorter show, only on his own screen. done() once the last of it is out
    replay(y, done) {
      if (again) return;
      if (cv) clear(); first = false; let s = 0; begin(String(y));
      again = setInterval(() => { if (document.hidden || !pan.clientWidth) return; s++; step(s, replay, String(y)); if (s > replay + 6) { clearInterval(again); again = 0; done?.(); } }, 1000);
    },
    busy: (s) => !!again || (s >= 0 && s <= show + 6),
  };
}
