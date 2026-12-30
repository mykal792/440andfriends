// Message boxes that grow with what you type (owner, Dec 2026: on one line you lose sight of what you wrote). A <textarea rows="1"
// data-grow> gets taller line by line up to data-grow pixels (160 when left empty), then scrolls inside. Works for boxes drawn later too.
// After changing a box's text from code call grow(el). The live chat has its own (growIn in chat.js), Updates comments grow by themselves.
export function grow(t) {
  if (!t?.offsetParent) return;
  const max = +t.dataset.grow || 160;
  t.style.height = 'auto';
  const edge = t.offsetHeight - t.clientHeight, need = t.scrollHeight + edge;
  t.style.height = Math.min(need, max) + 'px';
  t.style.overflowY = need > max ? 'auto' : 'hidden';
}
if (typeof document !== 'undefined') ['input', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target.matches?.('textarea[data-grow]')) grow(e.target); }));
