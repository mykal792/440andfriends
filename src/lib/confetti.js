// Confetti for a canvas (Champions hero cannons). League colors only (DESIGN.md): charcoal, grays, mint.
//   const boom = confetti(canvas);  boom(x, y, dir)   x, y = the muzzle in canvas CSS pixels, dir 1 = shoot right, -1 = left
// Pieces fly up and in, slow down, then flutter down (a strip turning over = its height following a cosine).
// The canvas sizes itself to its box; the loop only runs while pieces are in the air.
// boom.rain(box) = a light, steady rain of smaller, paler pieces falling from under `box` (the CHAMPION ribbon) until
// boom.rain(null); boom.raining() says whether it's on.
export const CONFETTI_COLORS = ['#333333', '#333333', '#8aebc1', '#8aebc1', '#bababa', '#e4e4e4'];

export function confetti(cv, { colors = CONFETTI_COLORS, count = 90 } = {}) {
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0;
  const bits = [];
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  };
  size(); addEventListener('resize', size);
  const rnd = (a, b) => a + Math.random() * (b - a);

  let rainBox = null, owed = 0;
  function tick(now) {
    const dt = Math.min(0.033, (now - (last || now)) / 1000); last = now;
    if (rainBox) {                                            // ~16 new pieces a second, along the ribbon's width
      const r = rainBox.getBoundingClientRect(), c = cv.getBoundingClientRect();
      owed += dt * 16 * Math.max(.5, r.width / 700);
      for (; owed >= 1; owed--) bits.push({
        x: r.left - c.left + rnd(.08, .92) * r.width, y: r.bottom - c.top - rnd(14, 24), vx: rnd(-20, 20), vy: rnd(30, 70), rain: true,
        w: rnd(4, 7), h: rnd(6, 10), round: Math.random() < 0.18, a: rnd(.45, .7),
        c: colors[(Math.random() * colors.length) | 0],
        rot: rnd(0, 6.3), spin: rnd(-4, 4), turn: rnd(0, 6.3), tsp: rnd(3, 7), wob: rnd(1, 2.4), ph: rnd(0, 6.3),
      });
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      if (b.rain) { b.vy += (95 - b.vy) * 1.5 * dt; b.vx -= b.vx * dt; }   // drifts down at a slow, steady speed
      else {
        b.vy += 900 * dt;                                     // gravity
        const drag = b.vy > 0 ? 3.2 : 1.1;                    // falling pieces catch the air
        b.vx -= b.vx * drag * dt; b.vy -= b.vy * (b.vy > 0 ? drag * 0.9 : 0.6) * dt;
      }
      b.x += (b.vx + Math.sin(now / 1000 * b.wob + b.ph) * (b.vy > 0 ? 28 : 0)) * dt; b.y += b.vy * dt;
      b.rot += b.spin * dt; b.turn += b.tsp * dt;
      if (b.y > H + 20) { bits.splice(i, 1); continue; }
      const fade = Math.min(1, (H - b.y) / 80) * (b.a || 1);
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.scale(1, Math.cos(b.turn)); ctx.fillStyle = b.c;
      if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.w / 2, 0, 7); ctx.fill(); }
      else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    raf = bits.length || rainBox ? requestAnimationFrame(tick) : 0;
    if (!raf) { last = 0; ctx.clearRect(0, 0, W, H); }
  }

  function boom(x, y, dir = 1) {
    if (!W) size();
    for (let i = 0; i < count; i++) {
      const a = rnd(40, 82) * Math.PI / 180, v = rnd(560, 1250);   // angle up from the ground, toward the middle
      bits.push({
        x, y, vx: Math.cos(a) * v * dir, vy: -Math.sin(a) * v,
        w: rnd(6, 11), h: rnd(9, 16), round: Math.random() < 0.18,
        c: colors[(Math.random() * colors.length) | 0],
        rot: rnd(0, 6.3), spin: rnd(-9, 9), turn: rnd(0, 6.3), tsp: rnd(4, 11), wob: rnd(1.5, 3.5), ph: rnd(0, 6.3),
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  boom.rain = (box) => { if (!W) size(); rainBox = box || null; owed = 0; if (rainBox && !raf) raf = requestAnimationFrame(tick); };
  boom.raining = () => !!rainBox;
  return boom;
}
