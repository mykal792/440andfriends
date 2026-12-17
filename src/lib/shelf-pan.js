// Phones: the shelf zoomed in on the tower (shelf builder data-frame="zoom"), with small arrows + three dots at the bottom
// (over the floor, never over the shelves) and a sideways swipe to ease the view to the left / right wall and back.
// Used by the Trophy Room's frames (shelf-view.astro) and the profile SHELF drawer, so both pan the same way.
// The shelf lab on phones uses it while editing (host = the tray, so the arrows ride just above it; no swipe, a swipe there
// moves pieces). Call before the builder starts; the nav shows once the shelf is drawn.
export function panNav(root, { host = null, swipe = true } = {}) {
  const stage = root.querySelector('#skStage') || root.querySelector('.sk-stage');
  if (!stage) return;
  const arrow = (d) => `<svg viewBox="0 0 14 14" aria-hidden="true"><path d="${d < 0 ? 'M9 2L4 7l5 5' : 'M5 2l5 5-5 5'}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const btn = (d, label) => { const b = Object.assign(document.createElement('button'), { className: 'sv-ar ' + (d < 0 ? 'l' : 'r'), type: 'button', innerHTML: arrow(d) }); b.setAttribute('aria-label', label); return b; };
  const L = btn(-1, 'Look left'), R = btn(1, 'Look right');
  const dots = Object.assign(document.createElement('div'), { className: 'sv-dots', innerHTML: '<i></i><i class="on"></i><i></i>' });
  const nav = Object.assign(document.createElement('div'), { className: 'sv-nav' }); nav.append(L, dots, R);
  let at = 0;
  const go = (p, quiet) => { at = Math.max(-1, Math.min(1, p)); if (!quiet) root.dispatchEvent(new CustomEvent('sk-pan', { detail: { to: at } }));
    L.setAttribute('aria-hidden', String(at === -1)); R.setAttribute('aria-hidden', String(at === 1));
    dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === at + 1)); };
  L.onclick = () => go(at - 1); R.onclick = () => go(at + 1);
  root._panGo = go;
  const show = () => { if (!stage.querySelector('svg') || nav.isConnected) return; (host || stage).append(nav); go(0, !!host); };
  new MutationObserver(show).observe(stage, { childList: true });
  if (!swipe) return;
  let x0 = null, y0 = 0;
  stage.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; x0 = e.clientX; y0 = e.clientY; }, { passive: true });
  stage.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3) go(at + (dx < 0 ? 1 : -1)); }, { passive: true });
  stage.addEventListener('pointercancel', () => { x0 = null; });
}
