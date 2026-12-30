// Leaving the card table (owner, Dec 2026: the guys didn't see "Stand up" and just closed the page, which left them sitting there).
// Shared by poker.js + blackjack.js: the door icon, the "Leave the table?" sheet (the Leave table pill in the bar opens it, and so
// does the Lobby button while you're sitting), and the guard that ignores a tap on a button that has only just moved under the finger.
export const DOOR = '<svg class="lt-door" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4H6.8A1.8 1.8 0 0 0 5 5.8v12.4A1.8 1.8 0 0 0 6.8 20h6.7M10.5 12H20M16.4 8.2 20.2 12l-3.8 3.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export const SOFA = '<svg class="lt-door" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 10V8a2.5 2.5 0 0 1 2.5-2.5h8A2.5 2.5 0 0 1 18.5 8v2M7.4 14.2v-2.3a2 2 0 0 0-4 0v5.6h17.2v-5.6a2 2 0 0 0-4 0v2.3zM6 17.5v1.8M18 17.5v1.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let box = null;
export function leaveSheet({ title = 'Leave the table?', line = '', yes = 'Leave table', no = 'Keep playing', icon = DOOR, onYes, onNo }) {
  box?.remove();
  const d = box = document.createElement('dialog');
  d.className = 'lt'; d.setAttribute('aria-labelledby', 'ltT');
  d.innerHTML = `<div class="lt-c"><span class="lt-i">${icon}</span><h3 id="ltT">${esc(title)}</h3><p>${esc(line)}</p>
    <div class="lt-b"><button data-lt="no">${esc(no)}</button><button class="mint" data-lt="yes">${esc(yes)}</button></div></div>`;
  const shut = () => { d.close(); d.remove(); if (box === d) box = null; };
  d.addEventListener('click', (e) => {
    if (e.target === d) { shut(); return; }                       // a tap outside changes nothing
    const k = e.target.closest('[data-lt]')?.dataset.lt; if (!k) return;
    shut(); (k === 'yes' ? onYes : onNo)?.();
  });
  document.body.append(d); d.showModal();
}

// The bar changes height when a turn ends, so the buttons at its foot slide up under a finger that's still tapping Hit or Check.
// settled() = the foot has been in the same spot on the page, with the same buttons, for 1.2 s.
// the bar's bottom row, the same in both games (owner, Dec 2026: voice floated off to the side, buttons sat on the lines): the ways out on the
// left, voice (+ video) on the right; phones = two rows, voice on top. The moves sit alone over the line.
export const footHtml = (out, voice = '') => (out || voice ? `<div class="lt-foot${out && voice ? ' two' : ''}">${out ? `<div class="lt-l">${out}</div>` : ''}${voice}</div>` : '');

export function footGuard(root, sel, ms = 1200) {
  let y = null, n = 0, at = 0;
  const look = () => {
    const el = root.querySelector(sel), t = el ? Math.round(el.getBoundingClientRect().top + scrollY) : null, k = el?.querySelectorAll('.lt-l button').length || 0;
    if (k !== n || (t !== y && (t == null || y == null || Math.abs(t - y) > 6))) { y = t; n = k; at = performance.now(); }
  };
  new ResizeObserver(look).observe(root);
  setInterval(() => { if (!document.hidden) look(); }, 400);      // moved without a redraw (something above it changed): notice it then, not at his tap, or a good tap is lost
  return { look, settled: () => { look(); return performance.now() - at > ms; } };
}
