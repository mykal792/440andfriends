// Dot Pot page toy: the dots button by the logo pours red / blue / green / orange dots into the Week box.
// On a phone or iPad they roll with the tilt (deviceorientation) and jump when you shake it (devicemotion);
// tap or mouse over them to knock them around; tap the button again to pop them all away.
// A canvas over the box draws them; it never takes taps (pointer-events: none), so the rows still work.
const btn = document.querySelector('.dp-shake');
const pane = document.getElementById('dpl');
const box = pane?.querySelector('.dpl-box');
if (btn && box) {
  const COLORS = ['#ed402e', '#0c9bd7', '#2eb57b', '#f4862c'];   // QB RB WR TE
  const cv = document.createElement('canvas');
  cv.className = 'dp-toy';
  pane.append(cv);
  const ctx = cv.getContext('2d');
  let dots = [], raf = 0, last = 0, W = 0, H = 0, off = 0, R = 9;
  let gx = 0, gy = 1, tilt = false, asked = false;
  const G = 2200;   // px/s² at a full tilt

  // the canvas runs from the button down to the bottom of the Week box; walls = the box's inside
  function size() {
    const p = pane.getBoundingClientRect(), b = box.getBoundingClientRect(), t = btn.getBoundingClientRect();
    off = Math.max(0, p.top - t.top);                 // how far the button sits above the pane
    W = p.width; H = b.bottom - p.top + off;
    const dpr = devicePixelRatio || 1;
    cv.style.top = `${-off}px`; cv.style.width = `${W}px`; cv.style.height = `${H}px`;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = W < 600 ? 8 : W < 1100 ? 10 : 11;
    const cr = Math.max(0, (parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0) - 3);
    return { cr, L: b.left - p.left + 3, T: b.top - p.top + off + 3, Rt: b.right - p.left - 3, B: b.bottom - p.top + off - 3, bx: t.left - p.left + t.width / 2, by: t.top - p.top + off + t.height / 2 };
  }
  let wall = null;

  // enough dots for about a row and a half across the box, so they pile up and roll over each other
  function pour() {
    wall = size();
    const n = Math.round(((wall.Rt - wall.L) / (2 * R)) * 1.6 / 4) * 4;
    for (let i = 0; i < n; i++) {
      // straight down out of the button, a little spray so they don't fall in one file
      dots.push({ x: wall.bx + (Math.random() - 0.5) * 6, y: wall.by, vx: (Math.random() - 0.5) * 320, vy: 900 + Math.random() * 500, c: COLORS[i % COLORS.length], r: R * (0.82 + Math.random() * 0.36),
        // sizes vary a little and each dot rolls a little differently, so piles fold over instead of lining up
        f: 0.988 + Math.random() * 0.011, k: 0.85 + Math.random() * 0.3, age: 0, delay: i * 0.025, inside: false });
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  const E_DOT = 0.45;   // how much bounce is kept between dots (0 = dead stop, 1 = forever)
  // walls: lively for the first second and a half (the pour bounces around), then calmer. The floor is a bit
  // bumpy: a dot rolling fast gets small random hops, so a line of dots breaks up instead of sliding as one
  function walls(d) {
    const R = d.r, e = d.age < 1.5 ? 0.72 : 0.45;
    const hop = (v) => (Math.abs(v) > 40 ? Math.random() * Math.abs(v) * 0.14 : 0);
    if (d.x < wall.L + R) { d.x = wall.L + R; if (d.vx < 0) d.vx = -d.vx * e; d.vx += hop(d.vy); d.vy *= d.f; }
    if (d.x > wall.Rt - R) { d.x = wall.Rt - R; if (d.vx > 0) d.vx = -d.vx * e; d.vx -= hop(d.vy); d.vy *= d.f; }
    if (d.y < wall.T + R) { d.y = wall.T + R; if (d.vy < 0) d.vy = -d.vy * e; d.vy += hop(d.vx); d.vx *= d.f; }
    if (d.y > wall.B - R) { d.y = wall.B - R; if (d.vy > 0) d.vy = -d.vy * e; d.vy -= hop(d.vx); d.vx *= d.f; }
    // the box's rounded corners: keep the dot inside the curve, so it sits on the line there too
    const c = wall.cr;
    if (c > R) {
      const cx = d.x < wall.L + c ? wall.L + c : d.x > wall.Rt - c ? wall.Rt - c : null;
      const cy = d.y < wall.T + c ? wall.T + c : d.y > wall.B - c ? wall.B - c : null;
      if (cx !== null && cy !== null) {
        const dx = d.x - cx, dy = d.y - cy, dist = Math.hypot(dx, dy), max = c - R;
        if (dist > max) {
          const nx = dx / dist, ny = dy / dist;
          d.x = cx + nx * max; d.y = cy + ny * max;
          const vn = d.vx * nx + d.vy * ny;
          if (vn > 0) { d.vx -= (1 + e) * vn * nx; d.vy -= (1 + e) * vn * ny; }
        }
      }
    }
  }
  function bump() {
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i]; if (!a.inside) continue;
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j]; if (!b.inside) continue;
        const m = a.r + b.r, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= m * m || d2 === 0) continue;
        // heavier (bigger) dots get pushed less
        const ma = a.r * a.r, mb = b.r * b.r, wa = mb / (ma + mb), wb = ma / (ma + mb);
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = m - d;
        a.x -= nx * o * wa; a.y -= ny * o * wa; b.x += nx * o * wb; b.y += ny * o * wb;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = -rv * (1 + E_DOT);
          a.vx -= imp * wa * nx; a.vy -= imp * wa * ny; b.vx += imp * wb * nx; b.vy += imp * wb * ny;
          // a touch of friction along the contact, so a pile rolls instead of sliding like ice
          const tx = -ny, ty = nx, tv = ((b.vx - a.vx) * tx + (b.vy - a.vy) * ty) * 0.04;
          a.vx += tv * tx; a.vy += tv * ty; b.vx -= tv * tx; b.vy -= tv * ty;
        }
      }
    }
  }

  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const steps = 4, h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const d of dots) {
        if (d.suck) continue;
        if (d.delay > 0) { d.delay -= h; continue; }
        // in flight from the button: plain gravity down until it drops inside the box
        d.age += h;
        const ax = d.inside ? gx * G * d.k : 0, ay = d.inside ? gy * G * d.k : G;
        d.vx += ax * h; d.vy += ay * h;
        d.vx *= 0.9995; d.vy *= 0.9995;
        d.x += d.vx * h; d.y += d.vy * h;
        if (!d.inside && d.y > wall.T + d.r) d.inside = true;
      }
      for (let k = 0; k < 2; k++) { bump(); dots.forEach((d) => d.inside && walls(d)); }
    }
    ctx.clearRect(0, 0, W, H);
    if (clearing) {
      // vacuumed back into the button, the pour in reverse: nearest dots go first, each speeds up toward the
      // button at full size and vanishes into it (the drawing is cut away inside the button's circle)
      for (const d of dots) {
        const k = d.suck; if (!k) continue;
        if (k.wait > 0) { k.wait -= dt; continue; }
        k.t = Math.min(1, k.t + dt / k.dur);
        const e = k.t * k.t;
        const bend = Math.sin(k.t * Math.PI) * k.bend;
        d.x = k.x0 + (wall.bx - k.x0) * e - (wall.by - k.y0) * bend;
        d.y = k.y0 + (wall.by - k.y0) * e + (wall.bx - k.x0) * bend;
      }
      dots = dots.filter((d) => !d.suck || d.suck.t < 1);
      if (!dots.length) { clearing = false; btn.classList.remove('spin', 'vac'); cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, W, H); return; }
    }
    ctx.save();
    if (clearing) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(wall.bx, wall.by, wall.br, 0, Math.PI * 2, true); ctx.clip('evenodd'); }
    for (const d of dots) {
      if (d.delay > 0) continue;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fillStyle = d.c; ctx.fill();
    }
    ctx.restore();
    raf = requestAnimationFrame(tick);
  }

  // tilt: gravity follows the device. Device axes are turned into screen axes by the screen's angle; an iPad
  // (desktop-mode Safari) can report 0 while sideways, so when the angle doesn't match the screen's shape we
  // take whichever of the two angles that fit has the dots falling toward the bottom of the screen
  let latch = { wide: null, a: null };
  function onTilt(e) {
    if (e.beta == null) return;
    tilt = true;
    const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
    const x = Math.sin(g) * Math.cos(b), y = Math.sin(b);
    const wide = innerWidth > innerHeight;
    let a = screen.orientation?.angle ?? window.orientation ?? 0;
    a = ((a % 360) + 360) % 360;
    if ((a === 90 || a === 270) !== wide) {
      // decide once (while the device is clearly upright-ish) and keep it, so tilting past flat sends the
      // dots to the top instead of flipping the guess; decide again only when the screen turns
      if (latch.wide !== wide) latch = { wide, a: null };
      if (latch.a === null) {
        const [c1, c2] = wide ? [90, 270] : [0, 180];
        const y1 = turn(x, y, c1)[1], y2 = turn(x, y, c2)[1];
        if (Math.abs(y1 - y2) > 0.5) latch.a = y1 > y2 ? c1 : c2;
      }
      a = latch.a ?? (wide ? 90 : 0);
    }
    [gx, gy] = turn(x, y, a);
  }
  let lastA = 0;
  function turn(x, y, deg = lastA) {
    lastA = deg;
    const a = (deg * Math.PI) / 180;
    return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
  }
  function onMotion(e) {
    const a = e.acceleration; if (!a || a.x == null) return;
    if (Math.hypot(a.x, a.y) < 6) return;
    const [x, y] = turn(a.x, -a.y);   // screen y runs down
    dots.forEach((d) => { if (d.inside) { d.vx -= x * 60; d.vy -= y * 60; } });
  }
  async function sensors() {
    if (asked) return; asked = true;
    // iPhone / iPad ask once, and only from a tap; a "no" just means no tilt events arrive
    try { if (typeof DeviceOrientationEvent?.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch { /* no tilt */ }
    try { if (typeof DeviceMotionEvent?.requestPermission === 'function') await DeviceMotionEvent.requestPermission(); } catch { /* no shake */ }
    addEventListener('deviceorientation', onTilt);
    addEventListener('devicemotion', onMotion);
  }

  // a hint that it's a button: a couple of bounces a moment after the page opens, then it sits still
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    btn.classList.add('hint');
    btn.addEventListener('animationend', (e) => { if (e.animationName === 'dp-hint') btn.classList.remove('hint'); });
  }

  // first tap: the button spins, then spits the dots out. Next tap: it spins again and sucks them all back in
  let clearing = false, busy = false;
  const SPIN = 650;   // ms, matches .dp-shake.spin in dot-pot.astro
  function spin() { btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin'); }
  btn.addEventListener('click', () => {
    btn.classList.remove('hint');
    sensors();
    if (clearing || busy) return;
    if (!dots.length) {
      busy = true; spin(); btn.classList.add('on');
      setTimeout(() => { busy = false; btn.classList.remove('spin'); pour(); }, SPIN);
      return;
    }
    clearing = true; btn.classList.remove('on'); btn.classList.add('vac');   // spins the whole time it sucks
    // the button may have moved (scroll, resize): aim at where it is now
    const p = pane.getBoundingClientRect(), t = btn.getBoundingClientRect();
    wall.bx = t.left - p.left + t.width / 2; wall.by = t.top - p.top + off + t.height / 2; wall.br = t.width / 2;
    const byNear = dots.slice().sort((a, b) => Math.hypot(a.x - wall.bx, a.y - wall.by) - Math.hypot(b.x - wall.bx, b.y - wall.by));
    const gap = Math.min(0.025, 1.2 / byNear.length);   // the whole pile goes in about a second and a half
    byNear.forEach((d, i) => { d.suck = { x0: d.x, y0: d.y, t: 0, wait: 0.15 + i * gap, dur: 0.35 + Math.random() * 0.12, bend: (Math.random() - 0.5) * 0.25 }; d.inside = false; });
  });

  // poke them: a tap in the box pops nearby dots up like popcorn; a mouse sweeping through pushes them
  const near = (x, y, r) => dots.filter((d) => d.inside && Math.hypot(d.x - x, d.y - y) < r);
  const at = (e) => { const p = pane.getBoundingClientRect(); return [e.clientX - p.left, e.clientY - p.top + off]; };
  let mx = null, my = null;
  box.addEventListener('pointerdown', (e) => {
    if (!dots.length) return;
    const [x, y] = at(e);
    near(x, y, 110).forEach((d) => { const dx = d.x - x, dy = d.y - y, k = 1 - Math.hypot(dx, dy) / 110; d.vx += dx * 14 * k + (Math.random() - 0.5) * 300; d.vy -= 900 * k + Math.random() * 500; });
  });
  box.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !dots.length) return;
    const [x, y] = at(e);
    if (mx !== null) { const vx = (x - mx) * 40, vy = (y - my) * 40; near(x, y, 2.4 * R).forEach((d) => { d.vx += vx * 0.5; d.vy += vy * 0.5 - 120; }); }
    mx = x; my = y;
  });
  box.addEventListener('pointerleave', () => { mx = my = null; });

  // the walls move with the page (resize, the week box growing); hide with the Live tab
  const fix = () => { if (!dots.length) return; const o = wall; wall = size(); const dx = wall.L - o.L, dy = wall.T - o.T; dots.forEach((d) => { d.x += dx; d.y += dy; }); };
  addEventListener('resize', fix);
  new ResizeObserver(fix).observe(box);
}
