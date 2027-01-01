// The flick games' picture (washers + beer pong): a finger that starts on the ball / washer (beer pong: anywhere on the table) throws it, anywhere else on the picture the page scrolls (owner, Jan 2027: on his iPad
// the page wouldn't move from there). The canvas's touch-action lets the page scroll; a touch on the ball is kept from it here, before the browser makes up its mind.
//   const mine = grabs(canvas, () => can he throw now?, () => [x, y] of the ball on the canvas);  mine(pointer event) = this press is a throw. A mouse can start anywhere.
// `also(x, y)` = more of the picture that holds still while he can throw (beer pong: the table).
export function grabs(cv, ready, at, also) {
  const near = (x, y) => { const b = cv.getBoundingClientRect(), [u, v] = at(), r = Math.max(76, Math.min(b.width, b.height) * 0.2); return Math.hypot(x - b.left - u, y - b.top - v) <= r || !!also?.(x - b.left, y - b.top); };
  cv.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (e.touches.length === 1 && e.cancelable && ready() && near(t.clientX, t.clientY)) e.preventDefault(); }, { passive: false });
  return (e) => e.pointerType !== 'touch' || near(e.clientX, e.clientY);
}
