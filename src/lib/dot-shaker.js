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
    R = W < 600 ? 7 : 9;
    return { L: b.left - p.left + 3, T: b.top - p.top + off + 3, Rt: b.right - p.left - 3, B: b.bottom - p.top + off - 3, bx: t.left - p.left + t.width / 2, by: t.top - p.top + off + t.height / 2 };
  }
  let wall = null;

  function pour() {
    wall = size();
    const n = COLORS.length * (W < 600 ? 4 : 7);   // fewer on phones, so they have room to roll
    for (let i = 0; i < n; i++) {
      const tx = wall.L + 30 + Math.random() * (wall.Rt - wall.L - 60);
      dots.push({ x: wall.bx, y: wall.by, vx: (tx - wall.bx) * (1.2 + Math.random() * 0.6), vy: -500 - Math.random() * 400, c: COLORS[i % COLORS.length], delay: i * 0.035, inside: false });
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }


  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const steps = 3, h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (const d of dots) {
        if (d.delay > 0) { d.delay -= h; continue; }
        // in flight from the button: plain gravity down until it drops inside the box
        const ax = d.inside ? gx * G : 0, ay = d.inside ? gy * G : G;
        d.vx += ax * h; d.vy += ay * h;
        d.vx *= 0.999; d.vy *= 0.999;
        d.x += d.vx * h; d.y += d.vy * h;
        if (!d.inside && d.y > wall.T + R && d.vy > 0) d.inside = true;
        if (d.inside) {
          if (d.x < wall.L + R) { d.x = wall.L + R; d.vx = -d.vx * 0.55; }
          if (d.x > wall.Rt - R) { d.x = wall.Rt - R; d.vx = -d.vx * 0.55; }
          if (d.y < wall.T + R) { d.y = wall.T + R; d.vy = -d.vy * 0.55; }
          if (d.y > wall.B - R) { d.y = wall.B - R; d.vy = -d.vy * 0.55; d.vx *= 0.995; }
        }
      }
      // dots bump each other
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i]; if (!a.inside) continue;
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j]; if (!b.inside) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, m = 2 * R;
          if (d2 >= m * m || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (m - d) / 2;
          a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) { const imp = -rv * 0.8; a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny; }
        }
      }
    }
    ctx.clearRect(0, 0, W, H);
    if (clearing) {
      dots.forEach((d) => { if (d.pop != null) d.pop -= dt * 4; });
      dots = dots.filter((d) => d.pop == null || d.pop > 0);
      if (!dots.length) { clearing = false; cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, W, H); return; }
    }
    for (const d of dots) {
      if (d.delay > 0) continue;
      const r = d.pop != null && d.pop < 1 ? R * (d.pop < 0.5 ? d.pop * 2 : 1 + (1 - d.pop) * 0.6) : R;
      ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2); ctx.fillStyle = d.c; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
    raf = requestAnimationFrame(tick);
  }

  // tilt: gravity follows the device; the screen's turn (iPad sideways) is taken out
  function onTilt(e) {
    if (e.beta == null) return;
    tilt = true;
    const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
    [gx, gy] = turn(Math.sin(g) * Math.cos(b), Math.sin(b));
  }
  // device axes -> screen axes (an iPad held sideways turns the screen 90°)
  function turn(x, y) {
    const a = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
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

  // first tap pours, the next clears (each dot pops away), then it pours again
  let clearing = false;
  btn.addEventListener('click', () => {
    sensors();
    if (clearing) return;
    if (!dots.length) { pour(); btn.classList.add('on'); return; }
    clearing = true; btn.classList.remove('on');
    dots.forEach((d, i) => { d.pop = 1 + i * 0.02; });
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
