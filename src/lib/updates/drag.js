// Drag poll answers to reorder (from the mockup).
/* drag answers to reorder: the row follows the pointer, the others glide into the gap,
   and the DOM is only reordered once, after the drop animation. */
export function initDrag(renumber) {
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('.grip'); if (!g || e.button > 0) return; e.preventDefault();
  const row = g.closest('.ans'), pa = row.parentElement, items = [...pa.children], from = items.indexOf(row);
  if (items.length < 2) return;
  const grid = row.closest('.pb').dataset.layout === 'grid';
  const scale = row.getBoundingClientRect().height / row.offsetHeight || 1;
  const pos = items.map((c) => ({ x: c.offsetLeft, y: c.offsetTop, w: c.offsetWidth, h: c.offsetHeight }));
  const sc = row.closest('.cbody') || document.scrollingElement, st0 = sc.scrollTop;
  const x0 = e.clientX, y0 = e.clientY; let px = x0, py = y0, to = from, raf = 0, live = true;
  const minY = pos[0].y - pos[from].y - 6, maxY = pos[pos.length - 1].y - pos[from].y + 6;
  items.forEach((c) => c.classList.add(c === row ? 'lift' : 'shift')); document.body.classList.add('dragging-ans');
  const order = () => { const o = items.filter((c) => c !== row); o.splice(to, 0, row); return o; };
  const frame = () => {
    raf = 0; if (!live) return;
    const r = sc.getBoundingClientRect(), edge = 56; let v = 0;
    if (py < r.top + edge) v = -Math.ceil((r.top + edge - py) / 5); else if (py > r.bottom - edge) v = Math.ceil((py - r.bottom + edge) / 5);
    if (v) sc.scrollTop += v;
    const dx = grid ? (px - x0) / scale : 0;
    let dy = (py - y0) / scale + (sc.scrollTop - st0); if (!grid) dy = Math.max(minY, Math.min(maxY, dy));
    row.style.transform = `translate(${dx}px,${dy}px)`;
    const cx = pos[from].x + pos[from].w / 2 + dx, cy = pos[from].y + pos[from].h / 2 + dy;
    let best = to, bd = Infinity;
    pos.forEach((p, k) => { const d = grid ? (p.x + p.w / 2 - cx) ** 2 + (p.y + p.h / 2 - cy) ** 2 : Math.abs(p.y + p.h / 2 - cy); if (d < bd) { bd = d; best = k; } });
    if (best !== to) { to = best; order().forEach((c, k) => { if (c === row) return; const o = items.indexOf(c); c.style.transform = `translate(${pos[k].x - pos[o].x}px,${pos[k].y - pos[o].y}px)`; }); }
    if (v) raf = requestAnimationFrame(frame);
  };
  const move = (ev) => { px = ev.clientX; py = ev.clientY; if (!raf) raf = requestAnimationFrame(frame); };
  const up = () => {
    live = false; cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    row.classList.add('drop'); row.style.transform = `translate(${pos[to].x - pos[from].x}px,${pos[to].y - pos[from].y}px)`;
    setTimeout(() => {
      items.forEach((c) => { c.classList.add('nt'); c.style.transform = ''; c.classList.remove('lift', 'drop', 'shift'); });
      order().forEach((c) => pa.appendChild(c)); pa.offsetWidth; items.forEach((c) => c.classList.remove('nt'));
      document.body.classList.remove('dragging-ans'); renumber(row.closest('.pb'));
    }, 210);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
}
