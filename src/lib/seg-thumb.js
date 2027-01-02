// Put a sliding switch's pill under its picked button. Measured on screen as a share of the switch, never with offsetLeft:
// on phones some home page boxes undo the page's zoom (--mzi), and iPhone Safari gives offsetLeft there at the zoomed size,
// so the pill landed further and further past its button (owner, Jan 2027).
export function placeThumb(seg, on, thumb) {
  const s = seg?.getBoundingClientRect(), b = on?.getBoundingClientRect();
  if (!thumb || !s?.width || !b?.width) return;
  thumb.style.left = ((b.left - s.left) / s.width) * 100 + '%';
  thumb.style.width = (b.width / s.width) * 100 + '%';
}
