// The box an SVG's first clip path draws (the gray square behind a No. 1 pick drawing), as fractions of
// that square: where the whole drawing sits around it. Build time only. Only path end points are read,
// which is enough for a rounded rectangle (its corner arcs end on the box's edges).
export function clipBox(svg) {
  const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1]?.split(/[\s,]+/).map(Number);
  const d = (svg.match(/<clipPath[^>]*>\s*<path[^>]*\sd="([^"]+)"/) || [])[1];
  if (!vb || !d) return null;
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const take = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  let x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0;
  const xs = [], ys = [];
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const c = cmd.toLowerCase(), rel = cmd !== cmd.toUpperCase();
    if (!(c in take)) return null;
    if (c === 'z') { x = sx; y = sy; continue; }
    const a = Array.from({ length: take[c] }, () => +toks[i++]);
    if (c === 'h') x = rel ? x + a[0] : a[0];
    else if (c === 'v') y = rel ? y + a[0] : a[0];
    else { const ex = a[a.length - 2], ey = a[a.length - 1]; x = rel ? x + ex : ex; y = rel ? y + ey : ey; }
    if (c === 'm') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
    xs.push(x); ys.push(y);
  }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0;
  if (!(w > 0) || !(y1 > y0)) return null;
  return { ratio: (y1 - y0) / w, left: (vb[0] - x0) / w, top: (vb[1] - y0) / w, width: vb[2] / w };
}
