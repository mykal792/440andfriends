// Cloth ripple for the champion banners (owner, Dec 2026: "subtly have the banner feel like it's waving").
// The banner SVG is drawn once into an offscreen canvas. Each frame, every device-pixel column of it is
// stretched down by a wave that travels across the cloth, so the rod at the top stays put and the bottom
// edge ripples. A soft light / dark band follows the wave's slope, stronger toward the bottom.
// The <img> stays in the page for layout and as the fallback (no canvas, no script, reduced motion).

const TAU = Math.PI * 2;

/**
 * @param {HTMLImageElement} img  the banner <img> (its src should be the SVG)
 * @param {{amp?: number, period?: number, shade?: number, phase?: number}} [opt]
 *   amp = how far the bottom edge moves, as a share of the height; period = seconds per wave;
 *   shade = strength of the light/dark bands; phase = start offset (so a wall of banners isn't in step)
 */
export function wave(img, opt = {}) {
  const amp = opt.amp ?? 0.022, period = opt.period ?? 3.4, shade = opt.shade ?? 0.13, phase0 = opt.phase ?? 0;
  if (!img || img.dataset.wave) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  img.dataset.wave = '1';
  const url = img.currentSrc || img.src;
  if (!/\.svg(\?|$)/.test(url)) return;

  let src = null, cv = null, ctx = null, sh = null, shx = null, W = 0, H = 0, raf = 0, on = false, seen = true;

  const load = async () => {
    // Firefox won't draw an SVG with no width/height onto a canvas, so give the root its viewBox size.
    const txt = await (await fetch(url)).text();
    const vb = (txt.match(/viewBox="([^"]+)"/) || [])[1];
    if (!vb) return null;
    const [, , vw, vh] = vb.split(/[\s,]+/).map(Number);
    const fixed = txt.replace(/<svg\b/, `<svg width="${vw}" height="${vh}"`);
    const u = URL.createObjectURL(new Blob([fixed], { type: 'image/svg+xml' }));
    const im = new Image();
    im.src = u;
    await im.decode();
    return im;
  };

  const build = () => {
    // Layout size, not getBoundingClientRect: the wall's banners are still folded up (a transform) when this runs.
    const r = { width: img.offsetWidth, height: img.offsetHeight };
    if (!r.width || !r.height) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(r.width * dpr); H = Math.round(r.height * dpr);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'bw-cv';
      cv.setAttribute('aria-hidden', 'true');
      img.after(cv);
      ctx = cv.getContext('2d');
      sh = document.createElement('canvas');
      shx = sh.getContext('2d');
    }
    cv.width = W; cv.height = H; sh.width = W; sh.height = H;
    Object.assign(cv.style, { position: 'absolute', left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: r.width + 'px', height: r.height + 'px', pointerEvents: 'none' });
    // The flat drawing, a little shorter than the box, so the wave has room to stretch it down.
    const base = document.createElement('canvas');
    base.width = W; base.height = H;
    base.getContext('2d').drawImage(src, 0, 0, W, Math.round(H * (1 - amp)));
    cv._base = base;
    return true;
  };

  // How far down each column is pulled (-1..1), and its slope (for the light).
  const wv = (x, t) => {
    const a = TAU * (x / (W * 1.15)) - TAU * t / period + phase0;
    const b = TAU * (x / (W * 0.52)) - TAU * t / (period * 0.62) + phase0 * 1.7;
    return [(Math.sin(a) + 0.32 * Math.sin(b)) / 1.32, (Math.cos(a) + 0.32 * 2.2 * Math.cos(b)) / 1.7];
  };

  const draw = (now) => {
    const t = now / 1000, base = cv._base, H0 = H * (1 - amp);
    ctx.clearRect(0, 0, W, H);
    for (let x = 0; x < W; x++) {
      const [d] = wv(x, t);
      ctx.drawImage(base, x, 0, 1, H0, x, 0, 1, H0 + amp * H * (1 + d) / 2);
    }
    // Light / dark bands: a sideways gradient that follows the slope, faded out toward the rod.
    shx.globalCompositeOperation = 'source-over';
    shx.clearRect(0, 0, W, H);
    const g = shx.createLinearGradient(0, 0, W, 0), N = 24;
    for (let i = 0; i <= N; i++) {
      const [, s] = wv(W * i / N, t), a = Math.min(1, Math.abs(s)) * shade;
      g.addColorStop(i / N, s > 0 ? `rgba(255,255,255,${a * 0.7})` : `rgba(0,0,0,${a})`);
    }
    shx.fillStyle = g;
    shx.fillRect(0, 0, W, H);
    const v = shx.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.12, 'rgba(0,0,0,.25)'); v.addColorStop(1, 'rgba(0,0,0,1)');
    shx.globalCompositeOperation = 'destination-in';
    shx.fillStyle = v;
    shx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(sh, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  };

  const loop = (now) => { raf = 0; if (!on) return; draw(now); raf = requestAnimationFrame(loop); };
  const go = () => { const want = seen && !document.hidden && !!cv; if (want && !on) { on = true; raf = requestAnimationFrame(loop); } else if (!want) { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; } };

  load().then((im) => {
    if (!im) return;
    src = im;
    let live = false;
    const start = () => {
      live = true;
      draw(performance.now());
      img.style.opacity = '0';
      new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; go(); }).observe(img);
      document.addEventListener('visibilitychange', go);
      go();
    };
    // a banner in a hidden drawer has no size yet: it starts once it gets one
    new ResizeObserver(() => { if (build()) { if (live) draw(performance.now()); else start(); } }).observe(img);
    if (build()) start();
  }).catch(() => {});
}
