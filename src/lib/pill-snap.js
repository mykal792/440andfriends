// Pill snap: centers the Rotundo letters in every small Draft pill, the same in every row and every browser.
// Why it's needed (owner, Dec 2026): Rotundo's file says its letters need more room above than they use, and
// browsers read that differently (Chrome takes the site's ascent-override, Safari doesn't), and the Draft pages
// size things in fractions of the screen, so the browser rounded the letters up or down a pixel from row to row.
// For each pill: whole-pixel height, top moved onto a pixel (position: relative), then the text is shifted by
// padding (moved from bottom to top, height unchanged) so the capitals' middle sits on the pill's middle and the
// baseline lands on a whole pixel. Re-runs after resizes and redraws.
const SEL = '.dr-pos,.dr-grade,.dp-pill,.dp-grade,.dp-gbig,.dp-sc1n';
// where the letters' ink sits around the baseline, as this browser draws them: drawn once on a canvas at the
// screen's pixel density and scanned (a Q's tail doesn't count: it is measured as an O)
const inkCache = new Map();
function ink(text, font, fs, dpr) {
  const key = text + '|' + font + '|' + dpr; if (inkCache.has(key)) return inkCache.get(key);
  const c = document.createElement('canvas'), W = Math.ceil(fs * (text.length + 2) * dpr), H = Math.ceil(fs * 3 * dpr);
  c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(dpr, dpr); x.font = font; x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
  x.fillText(text.replace(/Q/g, 'O'), fs * 0.5, fs * 2);
  const d = x.getImageData(0, 0, W, H).data; let top = -1, bot = -1, sum = 0, wsum = 0;
  for (let y = 0; y < H; y++) { let a = 0; for (let i = 0; i < W; i++) a += d[(y * W + i) * 4 + 3]; if (a) { if (top < 0) top = y; bot = y; sum += a * (y + 0.5); wsum += a; } }
  const r = top < 0 ? null : { mid: ((top + bot + 1) / 2) / dpr - fs * 2 };   // ink middle, from the baseline (negative = above)
  inkCache.set(key, r); return r;
}
let busy = 0;
function snap() {
  busy = 0;
  const els = [...document.querySelectorAll(SEL)].filter((e) => e.offsetParent || e.getClientRects().length);
  if (!els.length) return;
  const dpr = devicePixelRatio || 1;
  for (const e of els) for (const k of ['top', 'position', 'height', 'padding-top', 'padding-bottom']) e.style.removeProperty(k);
  // pass 1: whole-pixel height + top on a pixel
  const r1 = els.map((e) => e.getBoundingClientRect());
  els.forEach((e, i) => {
    const r = r1[i]; if (!r.height) return;
    const h = Math.round(r.height), dy = Math.round(r.top * dpr) / dpr - r.top;
    if (Math.abs(h - r.height) > 0.01) e.style.setProperty('height', h + 'px', 'important');
    if (Math.abs(dy) > 0.01) { if (getComputedStyle(e).position === 'static') e.style.setProperty('position', 'relative'); e.style.setProperty('top', dy.toFixed(3) + 'px'); }
  });
  // pass 2: where the letters sit now, and the shift that centers the capitals on a whole-pixel baseline
  // the letters go in a <ps-t> (its own tag, so page rules for span/i/b never restyle it: one turned the score pill Madefor) with a zero-size mark on their baseline, so the browser tells us where it put them
  const info = els.map((e) => {
    let w = e.querySelector(':scope > ps-t');
    if (!w) {
      const t = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (!t) return null;
      w = document.createElement('ps-t'); t.replaceWith(w); w.append(t);
      const m = document.createElement('ps-m'); m.setAttribute('aria-hidden', 'true'); w.append(m);
    }
    const m = w.querySelector('ps-m'), br = e.getBoundingClientRect(); if (!m || !br.height) return null;
    const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize);
    const base = m.getBoundingClientRect().bottom - br.top;                     // baseline, from the pill's top
    const k = ink(w.textContent.trim(), `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`, fs, dpr); if (!k) return null;
    const want = Math.round((br.height / 2 - k.mid) * dpr) / dpr;               // ink centered, on a device pixel
    return { s: want - base, pt: parseFloat(cs.paddingTop), pb: parseFloat(cs.paddingBottom) };
  });
  els.forEach((e, i) => {
    const f = info[i]; if (!f || Math.abs(f.s) < 0.05) return;
    // a grid/flex pill centers its text in the padding box: moving 2s of padding from bottom to top moves the text s
    // (or, with no padding to move, add 2s on one side: the pills have a set height, so that moves the text s)
    let pt = f.pt + f.s, pb = f.pb - f.s;
    if (pt < 0 || pb < 0) { pt = f.pt + Math.max(0, 2 * f.s); pb = f.pb + Math.max(0, -2 * f.s); }
    e.style.setProperty('padding-top', pt + 'px', 'important');
    e.style.setProperty('padding-bottom', pb + 'px', 'important');
  });
}
const later = () => { if (!busy) busy = requestAnimationFrame(() => requestAnimationFrame(snap)); };
if (typeof window !== 'undefined' && !window.__pillSnap) {
  window.__pillSnap = true;
  const css = document.createElement('style');
  css.textContent = 'ps-t{display:inline;font:inherit;letter-spacing:inherit;color:inherit}ps-m{display:inline-block;width:0;height:0;vertical-align:baseline;margin:0;padding:0}';
  document.head.append(css);
  later(); document.fonts?.ready.then(later);
  addEventListener('resize', later); addEventListener('load', later);
  // drawers and switches redraw rows: snap again once they settle (our own style writes are not watched)
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-pressed', 'aria-expanded'] });
}
