// iPhone / iPad: puts the header, the live ticker and the chat button back when Safari lets go of them.
//
// iOS sometimes loses track of where the screen is on the page (after the keyboard, coming back to the app, or for no
// clear reason), and then EVERY fixed or sticky thing rides along with the page: the ticker sat mid-screen and the header
// was gone (owner's iPad, Dec 2026). Other sites report the same on iOS 26; a reload clears it, and some say a tiny scroll made by
// the page does too (NOT proven here: it can't be reproduced off a real iPhone / iPad). So once a scroll has stopped (and after the keyboard or coming back) the page moves
// 1px and back, which makes iOS work the spots out again. Never while a finger is down, a box is being typed in, or a
// drawer has the page locked. Other browsers are left alone.
//
// Two fingers held still on the page for a second shows the numbers iOS gives, before and after that 1px move: a
// screenshot of them says what went wrong if things still come loose.
const UA = navigator.userAgent;
const IOS = /iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
if (IOS) init();

function init() {
  const QUIET = 250, HOLD = 1000;
  const vv = window.visualViewport, html = document.documentElement;
  const frame = () => new Promise((y) => requestAnimationFrame(() => y()));
  let timer = 0, fingers = 0, busy = false, skip = 0, moved = false;      // moved = the page really scrolled since the last nudge

  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
  const locked = () => [html, document.body].some((e) => getComputedStyle(e).overflowY === 'hidden') || getComputedStyle(document.body).position === 'fixed';

  async function nudge() {
    if (busy || fingers || document.hidden || typing() || locked() || (vv && Math.abs(vv.scale - 1) > 0.01)) return;
    const y = scrollY, max = html.scrollHeight - innerHeight;
    if (max < 2 || y < 0 || y > max + 1) return;      // nothing to scroll, or in the middle of a bounce
    busy = true; moved = false;
    const by = y + 1 <= max ? 1 : -1;
    scrollTo({ left: scrollX, top: y + by, behavior: 'instant' });
    await frame(); await frame();
    // a new scroll has started in between: leave it alone
    if (!fingers && Math.abs(scrollY - y - by) < 1) scrollTo({ left: scrollX, top: y, behavior: 'instant' });
    skip = performance.now() + 120;                     // our own two scrolls don't count as a new one
    busy = false;
  }
  const soon = (ms = QUIET) => { clearTimeout(timer); timer = setTimeout(nudge, ms); };

  addEventListener('scroll', () => { if (!busy && performance.now() > skip) { moved = true; soon(); } }, { passive: true });
  const count = (e) => { fingers = e.touches.length; if (!fingers && moved) soon(); };     // a plain tap never nudges the page (it did: a tiny jump after every tap, Jan 2027)
  ['touchstart', 'touchend', 'touchcancel'].forEach((n) => addEventListener(n, count, { passive: true, capture: true }));
  addEventListener('focusout', () => soon(500));
  addEventListener('pageshow', () => soon(400));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(400); });

  // ---- two fingers held still: the numbers ----
  const read = () => {
    const r = (q) => { const e = document.querySelector(q)?.getBoundingClientRect(); return e ? `${Math.round(e.top)}-${Math.round(e.bottom)}` : 'none'; };
    return `scroll ${Math.round(scrollY)} of ${html.scrollHeight}, window ${innerWidth}x${innerHeight}, view ${vv ? `${Math.round(vv.height)} top ${Math.round(vv.offsetTop)} page ${Math.round(vv.pageTop)} x${vv.scale.toFixed(2)}` : 'none'}, header ${r('.s4-hdr')}, ticker ${r('.s4tk-bar')}`;
  };
  let hold = 0, at = null;
  addEventListener('touchstart', (e) => {
    clearTimeout(hold); if (e.touches.length !== 2) return;
    const a = e.touches[0]; at = [a.clientX, a.clientY];
    const touch = `finger ${Math.round(a.clientY)}, on the page ${Math.round(a.pageY)}, on the screen ${Math.round(a.screenY)}`, top = a.pageY;
    hold = setTimeout(() => show(touch, top), HOLD);
  }, { passive: true });
  addEventListener('touchmove', (e) => { const a = e.touches[0]; if (at && a && Math.hypot(a.clientX - at[0], a.clientY - at[1]) > 12) clearTimeout(hold); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((n) => addEventListener(n, () => clearTimeout(hold), { passive: true }));

  function show(touch, top) {
    document.getElementById('s4-pin')?.remove();
    const box = document.createElement('button'), before = read();
    box.id = 's4-pin'; box.type = 'button';
    // on the page itself, not fixed: fixed things are what's lost
    box.style.cssText = `position:absolute;left:16px;right:16px;top:${Math.max(0, Math.round(top))}px;z-index:2147483000;padding:14px 16px;border:0;border-radius:16px;background:#333;color:#fff;font:400 13px/1.45 'Madefor 440',system-ui,sans-serif;text-align:left;white-space:pre-line`;
    const home = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const draw = (after) => { box.textContent = `${home ? 'Home screen app' : 'Browser'} · ${(UA.match(/Version\/[\d.]+/) || [''])[0]}\nTouch: ${touch}\nBefore: ${before}\nAfter: ${after}\nTap to close`; };
    draw('lift your fingers');
    box.onclick = () => box.remove();
    document.body.append(box);
    addEventListener('touchend', function up(e) { if (e.touches.length) return; removeEventListener('touchend', up); setTimeout(() => draw(read()), QUIET + 400); }, { passive: true });
  }
}
