// The site's mini player: once a team song has been played, a small player sits in the
// bottom-left corner of every page (face, name, song, progress, play/pause, X), and the
// song keeps playing while you move around the site.
//
// How the song survives a page change: while a song is PLAYING, a tap on a link to another
// page of the site doesn't leave this page. The new page opens in a full-screen frame
// over it (the "keep-playing frame"), the address bar and title follow the frame, and the
// player (src/lib/song.js) stays in this outer page, so the music never stops. Pages in
// the frame use this outer player (song.js checks window.parent.S4Shell), so a team song
// tapped on any page takes over the player. Back / forward work as usual.
// A PAUSED song needs no frame: it's saved per tab (sessionStorage 's4-song') and set up
// again, paused at the same spot, on the next page.
// 440 Radio (song.js radio/next): any [data-radio] button starts it (the header's radio button on
// iPad/desktop, an item in the avatar menu everywhere; members only); the mini player then shows a RADIO tag
// and a next button. No page of its own.
import './song.js';
import { DATA_URL } from '../data/pages.js';

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
const S = window.S4Song;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shellParent = (() => { try { return window.parent !== window && window.parent.S4Shell ? window.parent.S4Shell : null; } catch (e) { return null; } })();

// a page with something full-screen open (a drawer, a dialog, the phone chat): the mini player steps aside
const modal = () => {
  const h = getComputedStyle(document.documentElement).overflow, b = document.body ? getComputedStyle(document.body).overflow : '';
  return h === 'hidden' || b === 'hidden' || !!document.querySelector('dialog[open]');
};
// a link this site can open in the frame (same site, a page, plain left click)
// (SVG links too, e.g. the profile's JUMP TO PROFILE pills: their href/target are objects, not strings)
const hrefOf = (a) => a.getAttribute('href') || a.getAttribute('xlink:href') || '';
const tgtOf = (a) => a.getAttribute('target') || '';
function sitePage(a, e) {
  if (!a || (e && (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey))) return null;
  const t = tgtOf(a);
  if (a.hasAttribute('download') || (t && t !== '_self' && t !== '_top')) return null;
  let u; try { u = new URL(hrefOf(a), location.href); } catch (x) { return null; }
  if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return null;
  if (/\.(?!html?$)[a-z0-9]{2,5}$/i.test(u.pathname)) return null;           // files (.txt, .svg, ...)
  return u;
}

const SHELL_CSS = `
.s4-shell-f{position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;background:#fff;opacity:0;pointer-events:none}
html.s4-shell,html.s4-shell body{overflow:hidden!important;height:100%}
html.s4-shell .s4-shell-f{opacity:1;pointer-events:auto}
html.s4-soft .s4-shell-f{opacity:1;pointer-events:auto;transition:opacity .42s ease}   /* S4Keep.walk: fades in over the page instead of jumping */
html.s4-shell body>:not(.s4-shell-f):not(.s4-mp):not(.s4-keep):not(.s4-topedge){display:none!important}
html.s4-shell .s4-mp{z-index:2147483001}
/* the way back to a page that stayed alive under the frame (the poker table with voice on) */
.s4-keep{position:fixed;left:50%;transform:translateX(-50%);--up:0px;bottom:calc(20px + max(var(--tk-h,0px),env(safe-area-inset-bottom,0px)) + var(--up));z-index:2147483002;display:flex;align-items:center;gap:10px;
  border:0;border-radius:999px;background:#333;color:#fff;padding:6px 6px 6px 14px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.3);
  font:400 13px/1 'Madefor 440','Madefor',system-ui,sans-serif;white-space:nowrap;max-width:calc(100% - 32px)}
.s4-keep.over{--up:58px}.s4-keep.up{--up:64px}   /* over the music player; the live ticker (--tk-h) counts too */
.s4-keep i{width:9px;height:9px;border-radius:50%;background:#8aebc1;flex:none;animation:s4-keep 1.2s infinite}
@keyframes s4-keep{50%{opacity:.35}}
.s4-keep span{overflow:hidden;text-overflow:ellipsis}
.s4-keep button{border:0;cursor:pointer;flex:none;font:400 12px/1 'Rotundo 440','Rotundo',ui-rounded,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;background:#8aebc1;color:#333;border-radius:999px;padding:9px 14px 8px}
.s4-keep button.g{background:transparent;color:#fff;box-shadow:inset 0 0 0 2px #6f6f6c}
.s4-keep button.snd{width:34px;height:34px;padding:0;display:grid;place-items:center}.s4-keep button.snd[aria-pressed=true]{color:#8aebc1}.s4-keep button.snd svg{width:18px;height:18px}
.s4-keep button:focus-visible{outline:2px solid #fff;outline-offset:2px}
@media (max-width:600px){.s4-keep.seat{--up:66px}   /* wide with its two buttons: rides over the chat button */
 .s4-keep.two{padding:6px;gap:6px}.s4-keep.two i,.s4-keep.two span{display:none}}
@media (hover:hover){.s4-keep button:hover{background:#fff;color:#333}}`;
// ---- the keep-playing frame ----
// The outer page has one. So has a page inside it that asks to stay alive (the Stoop opened over the poker table or a song): a game started there opens in a
// second frame over the Stoop instead of taking its place, or the call and your seat would go with it (owner, Jan 2027). Only for a page that says S4Keep.nest.
//   o = { may(): open links in the frame though this page doesn't ask to stay, lifted(): the music player is up, closed(), loaded(), sync(v), up: the shell this page sits in }
const boxUp = (f) => { try { const d = f.contentDocument; return !!d.querySelector('.yl[open]') || [...d.querySelectorAll('.s4-shell-f')].some(boxUp); } catch (e) { return false; } };
function frames(o) {
  const look = document.createElement('style'); look.textContent = SHELL_CSS; document.head.append(look);
  let frame = null, all = false, soft = false;
  // A page can ask to stay alive too (window.S4Keep = { on(), label(), back }: the poker table while you sit or are in voice
  // chat): site links then open in the frame over it, its live connections stay up, and a pill takes you back.
  const keep = () => { try { return !!window.S4Keep?.on?.() && (!o.up || !!window.S4Keep.nest); } catch (e) { return false; } };
  // history.state.s4shell = an address of a page in the frame, not of this page. Back after the frame closed lands on one with this page still up: taking it
  // for this page's own address let the Stoop open again over itself, two pills and two of you (owner, Jan 2027).
  const notMine = () => !!history.state?.s4shell;
  if (notMine()) history.replaceState({}, '', location.href);      // a reload there: now it is this page
  let homeHref = location.href, homeTitle = document.title, pill = null, pillAsk = 0;
  const samePage = (u) => { try { const h = new URL(homeHref); return u.pathname === h.pathname && u.search === h.search; } catch (e) { return false; } };
  const drawPill = () => {
    const want = frame && keep();
    if (!want) { pill?.remove(); pill = null; return; }
    if (!pill) {
      pill = document.createElement('div'); pill.className = 's4-keep'; pillAsk = 0;
      // Leave table (S4Keep.leave: he's still in a seat) asks once, right in the pill; anything else goes back to the page
      pill.addEventListener('click', (e) => {
        const k = e.target.closest('button')?.dataset.k;
        if (k === 'ask') pillAsk = Date.now() + 6000; else if (k === 'stay') pillAsk = 0;
        else if (k === 'snd') { window.S4Keep.sound?.()?.tap(); }
        else if (k === 'yes') { pillAsk = 0; window.S4Keep.leave?.()?.(); }
        else if (pillAsk <= Date.now()) { close(); return; }
        drawPill();
      });
      document.body.append(pill);
    }
    const t = window.S4Keep.label?.() || 'Back', out = !!window.S4Keep.leave?.(), ask = out && pillAsk > Date.now();
    // sound of its own on that page (the Stoop's radio while you toss washers): S4Keep.sound() = { on, name, tap } or nothing
    const sd = window.S4Keep.sound?.(), snd = sd ? `<button type="button" class="g snd" data-k="snd" aria-pressed="${sd.on}" aria-label="${sd.on ? 'Turn off' : 'Turn on'} ${esc(sd.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>${sd.on ? '' : '<path d="M3 3l18 18"/>'}</svg></button>` : '';
    const html = ask ? '<span>Leave the table?</span><button type="button" class="g" data-k="stay">Stay</button><button type="button" data-k="yes">Yes, leave</button>'
      : `<i></i><span>${esc(t)}</span>${out ? '<button type="button" class="g" data-k="ask">Leave table</button>' : ''}${snd}<button type="button" data-k="back">${esc(window.S4Keep.back || 'Back')}</button>`;
    if (pill.dataset.t !== html) { pill.dataset.t = html; pill.innerHTML = html; pill.classList.toggle('two', out && !ask); pill.classList.toggle('seat', out); }
    pill.classList.toggle('up', !!o.lifted?.());
    pill.style.display = boxUp(frame) ? 'none' : '';      // a set-up box is open in there: the pill sat right on its Play button on a phone (owner, Jan 2027)
    if (o.up) { let two = false; try { two = !!window.parent.document.querySelector('.s4-keep'); } catch (e) {} pill.classList.toggle('over', two); }     // the page under both has its own pill
  };
  setInterval(drawPill, 500); addEventListener('s4-box', drawPill);      // s4-box = yard-lobby.js, its box just opened or closed
  // the color behind the clock on an iPhone / iPad (.s4-topedge, Base.astro) follows the page in the frame
  const topEdge = () => {
    const mine = document.querySelector('.s4-topedge'); if (!mine) return;
    let c = ''; try { const its = frame?.contentDocument.querySelector('.s4-topedge'); if (its) c = getComputedStyle(its).backgroundColor; } catch (e) {}
    mine.style.backgroundColor = c;
    // and the page behind: where the two differ (Home opened over the dark Stoop) iOS pulls that color down over the header as a bar
    document.documentElement.style.backgroundColor = document.body.style.backgroundColor = c;
    if (frame) frame.style.backgroundColor = c;      // what shows past the top and bottom while the page in the frame springs
  };
  // This page is hidden while the frame is up, so everything on it measures 0: turning the iPad then squashed the pills + footer (owner, Jan 2027).
  // Nothing here hears a resize until the frame closes; then it all measures once, before the page shows.
  addEventListener('resize', (e) => { if (document.documentElement.classList.contains('s4-shell')) e.stopImmediatePropagation(); }, true);
  const close = () => {
    if (!frame) return;
    frame.remove(); frame = null; topEdge();
    document.documentElement.classList.remove('s4-shell', 's4-soft'); delete document.documentElement.dataset.over;
    dispatchEvent(new Event('resize'));
    history.pushState({}, '', homeHref); document.title = homeTitle;
    drawPill(); o.closed?.(); if (all) { all = false; o.up?.close(); }
  };
  const open = (u, back = false) => {      // back = the browser's Back / Forward brought the address up already
    if (frame) { try { frame.contentWindow.location.href = u.href; } catch (e) { location.href = u.href; } return; }
    if (!notMine()) { homeHref = location.href; homeTitle = document.title; }
    frame = document.createElement('iframe');
    frame.className = 's4-shell-f'; frame.title = 'Page'; frame.setAttribute('allow', 'autoplay; fullscreen; clipboard-write');
    frame.src = u.href; document.documentElement.dataset.over = u.pathname;       // which page is on top (table-cams.js: the yard's games keep the cameras)
    document.body.append(frame);
    soft = false; try { soft = keep() && !!window.S4Keep.walk?.(u.pathname); } catch (e) {}      // the Stoop walks over to the yard game while it loads
    if (!back) history.pushState({ s4shell: 1 }, '', u.href);
    const show = () => {
      const cl = document.documentElement.classList; if (!frame || cl.contains('s4-shell') || cl.contains('s4-soft')) return;
      if (soft) { const f = frame; soft = false; cl.add('s4-soft'); setTimeout(() => { cl.remove('s4-soft'); if (frame === f) show(); }, 430); return; }
      cl.add('s4-shell'); topEdge();
      // this page is hidden now; its live connections (chat, presence) close, the frame has its own
      // (not when the page asked to stay alive: the poker table's voice chat + table updates keep running)
      if (!keep()) import('./supabase.js').then((m) => m.sb.removeAllChannels()).catch(() => {});
      drawPill();
    };
    frame.addEventListener('load', show, { once: true });
    frame.addEventListener('load', () => { topEdge(); o.loaded?.(); });
    window.S4Shell._show = show;
  };
  window.S4Shell = {
    // a link to the page under both of them closes both
    home(u) { const mine = samePage(u); all = !mine && !!o.up?.home?.(u); return mine || all; },
    close: () => close(),
    // this page is alive under the frame and the page in the frame is it again: never two of them
    twin: (u) => keep() && samePage(u),
    sync(v) {
      if (!frame) return;
      window.S4Shell._show?.();
      try { const p = new URL(v.href).pathname, d = document.documentElement.dataset; if (d.over !== p) d.over = p; } catch (e) {}
      if (v.href && v.href !== location.href) history.replaceState(history.state, '', v.href);
      if (v.title) document.title = v.title;
      o.sync?.(v);
    },
  };
  addEventListener('popstate', () => {
    if (!frame) { if (notMine()) { if (o.may?.() || keep()) open(new URL(location.href), true); else location.reload(); } return; }
    if (samePage(new URL(location.href))) { close(); history.replaceState({}, '', location.href); return; }
    try { if (frame.contentWindow.location.href !== location.href) frame.contentWindow.location.replace(location.href); } catch (e) { location.reload(); }
  });
  const go = (href, e) => {
    let u; try { u = new URL(href, location.href); } catch (x) { return false; }
    if (frame && samePage(u)) { e?.preventDefault(); close(); return true; }   // back to the page under the frame
    if (!frame && !o.may?.() && !keep()) return false;            // nothing playing: an ordinary page change
    if (!frame && u.pathname === location.pathname && u.search === location.search && u.hash) return false;   // a jump on this page
    e?.preventDefault(); open(u); return true;
  };
  addEventListener('click', (e) => { const a = e.target.closest?.('a[href], a[*|href]'); const u = sitePage(a, e); if (u) go(u.href, e); });
  // for code that changes the page itself (e.g. the bell): keeps the song going too
  window.S4Go = (href) => { if (!go(href)) location.href = href; };
  return { now: () => frame };
}

// ---- 440 Radio buttons (every page, in the frame too) ----
if (window.S4Song) {
  const R = window.S4Song;
  const mark = (st) => document.querySelectorAll('[data-radio]').forEach((b) => {
    const on = !!st.radio, pl = on && st.playing;
    b.classList.toggle('s4-r-on', on); b.classList.toggle('s4-r-pl', pl);
    b.setAttribute('aria-pressed', pl ? 'true' : 'false');
    const sh = b.querySelector('[data-radio-short]'); if (sh) sh.textContent = pl ? 'Pause radio' : on ? 'Play radio' : '440 Radio';
    const lb = b.querySelector('[data-radio-label]'); if (lb) lb.textContent = on && st.who ? (pl ? 'Now playing: ' : 'Paused: ') + ((window.S4_PROFILE_NAMES || {})[st.who] || st.who) : 'Shuffle every team song';
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-radio]'); if (!b) return;
    e.preventDefault(); R.radio();
    // started from the avatar menu: close it so the player shows
    const um = b.closest('.s4-umenu'); if (um) { um.hidden = true; document.getElementById('s4MeBtn')?.setAttribute('aria-expanded', 'false'); }
  });
  R.on(mark);
}

if (shellParent) {
  // ---- a page inside the keep-playing frame: tell the outer page where we are ----------
  let last = '', inner = null;      // inner = the page in a second frame, over this one
  try { if (window.parent.document.documentElement.classList.contains('s4-mp-up')) document.documentElement.classList.add('s4-mp-up'); } catch (e) {}
  const tell = () => {
    const now = inner ? { ...inner, href: location.href } : { href: location.href, title: document.title, profile: window.S4_PROFILE || null, podcast: !!document.getElementById('pc'), modal: modal() };
    const k = JSON.stringify(now);
    if (k !== last) { last = k; try { shellParent.sync(now); } catch (x) {} }
  };
  if (shellParent.twin?.(new URL(location.href))) setTimeout(() => shellParent.close()); else tell();
  addEventListener('hashchange', tell); addEventListener('popstate', tell); addEventListener('load', tell);
  setInterval(tell, 400);
  // a link back to the page under the frame (e.g. the poker table that kept voice on) just closes the frame
  document.addEventListener('click', (e) => {
    const u = sitePage(e.target.closest?.('a[href], a[*|href]'), e);
    if (u && shellParent.home && shellParent.home(u)) { e.preventDefault(); shellParent.close(); }
  }, true);
  frames({ up: shellParent, closed: () => { inner = null; last = ''; tell(); }, sync: (v) => { inner = v; } });
  // links off the site leave the frame (other sites may refuse to be shown in one)
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href], a[*|href]');
    if (!a || sitePage(a, e) || tgtOf(a) === '_blank' || e.defaultPrevented) return;
    if (/^(javascript|mailto|tel|sms):/i.test(hrefOf(a)) || hrefOf(a).startsWith('#')) return;
    a.setAttribute('target', '_top');
  });
} else if (S) {
  // ---- the outer page: the mini player, saving a paused song, the frame ---------------
  const KEY = 's4-song';
  let frameNow = () => null, here = { profile: window.S4_PROFILE || null, podcast: !!document.getElementById('pc'), modal: false };
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (v && v.who && !S.state().who) S.cue(v.who, v.t, v.dur, v.track, v.radio); } catch (e) {}

  const songName = (k) => S.titleFor(k).then((n) => (n || 'Team song').replace('  ·  ', ' · '));

  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/></svg>';
  const NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 6.6v10.8c0 .8.9 1.3 1.6.8l8-5.4c.6-.4.6-1.3 0-1.7l-8-5.4c-.7-.4-1.6 0-1.6.9z" fill="currentColor"/><rect x="16" y="5.5" width="3.2" height="13" rx="1.4" fill="currentColor"/></svg>';
  const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const RADIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 7.6 16.6 3.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/><rect x="2.8" y="7.6" width="18.4" height="12.6" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.6" cy="13.9" r="3" fill="currentColor"/><path d="M14.2 11.8h3.8M14.2 15.9h3.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
  // the podcast's mic, drawn in lines (the menu tile's mic, simplified)
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.6" y="2.6" width="6.8" height="11.8" rx="3.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.8 9.6h6.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M5.3 11.4v.7a6.7 6.7 0 0 0 13.4 0v-.7M12 18.8v2.6M8.6 21.4h6.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const MIN = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.4 2.6 4 6l3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const css = document.createElement('style');
  css.textContent = `
.s4-mp{position:fixed;left:var(--gut,16px);bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:44;box-sizing:border-box;width:310px;height:58px;
  display:flex;align-items:center;gap:10px;padding:0 9px 0 6px;background:#fff;border-radius:999px;box-shadow:0 8px 22px #0002,0 0 0 3px #e4e4e4;
  transition:transform .3s cubic-bezier(.2,.9,.3,1.1),opacity .25s,bottom .3s cubic-bezier(.2,.9,.3,1),width .42s cubic-bezier(.5,0,.2,1),padding .42s,box-shadow .3s}
.s4-mp[hidden]{display:flex;opacity:0;transform:translateY(calc(100% + 30px));pointer-events:none;visibility:hidden;transition:transform .25s,opacity .2s,visibility 0s .25s}
.s4-mp-av{flex:none;display:block;width:44px;height:44px;border-radius:50%;overflow:hidden;background:#e4e4e4}
.s4-mp-av img{display:block;width:100%;height:100%}
.s4-mp-mic{display:none}
.s4-mp.s4-mp-p .s4-mp-av{background:#333;color:#8aebc1;display:grid;place-items:center}
.s4-mp.s4-mp-p .s4-mp-av img{display:none}
.s4-mp.s4-mp-p .s4-mp-mic{display:block;width:26px;height:26px}
.s4-mp.s4-mp-p .s4-mp-mic svg{display:block;width:100%;height:100%}
.s4-mp-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;text-decoration:none;color:#333}
.s4-mp-nm{font:400 14px/1 var(--display);letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s4-mp-sg{font:400 10.5px/1.2 'Madefor 440',system-ui,sans-serif;letter-spacing:.03em;text-transform:uppercase;color:#6f6f6c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.s4-mp-sg span{display:inline-block}
.s4-mp-sg.run{text-overflow:clip;-webkit-mask:linear-gradient(90deg,#000 88%,#0000);mask:linear-gradient(90deg,#000 88%,#0000)}
.s4-mp-sg.run span{padding-right:24px;animation:s4mpRun var(--rt,10s) linear infinite}
@keyframes s4mpRun{0%,18%{transform:none}82%,100%{transform:translateX(var(--rd))}}
@media (prefers-reduced-motion:reduce){.s4-mp-sg.run span{animation:none}.s4-mp-sg.run{text-overflow:ellipsis;-webkit-mask:none;mask:none}}
.s4-mp-bar{position:relative;height:3px;margin-top:2px;border-radius:2px;background:#e4e4e4;cursor:pointer}
.s4-mp-bar::before{content:"";position:absolute;left:0;right:0;top:-8px;bottom:-8px}
.s4-mp-bar i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:2px;background:#333}
.s4-mp-pp{flex:none;width:40px;height:40px;border-radius:50%;border:0;padding:0;background:#333;color:#8aebc1;display:grid;place-items:center}
.s4-mp-pp svg{width:22px;height:22px}
.s4-mp-tag{display:none;flex:none;margin-right:6px;padding:2px calc(6px - .06em) 3px 6px;border-radius:999px;background:#333;color:#8aebc1;font:400 9px/1 var(--display);letter-spacing:.06em;vertical-align:1px}
.s4-mp.s4-mp-r .s4-mp-tag{display:inline-block}
/* wide enough for the longest name in the league (--nmw, measured once the fonts are in), so no name is cut and the bar
   keeps one width from song to song; 191 / 229 = everything beside the words */
@media (min-width:768px){.s4-mp{width:max(310px,191px + var(--nmw,0px))}.s4-mp.s4-mp-r{width:max(356px,229px + var(--tgw,0px) + var(--nmw,0px))}}
.s4-mp-nm{display:flex;align-items:center}
.s4-mp-nm b{font-weight:400;min-width:0;overflow:hidden;text-overflow:ellipsis}
.s4-mp-nx{display:none;flex:none;width:32px;height:32px;margin-left:-4px;border-radius:50%;border:0;padding:0;background:none;color:#333;place-items:center;transition:background .2s}
.s4-mp.s4-mp-r .s4-mp-nx{display:grid}
.s4-mp-nx svg{width:20px;height:20px}
@media (hover:hover){.s4-mp-nx:hover{background:#8aebc1}}
.s4-mp-nx:focus-visible,.s4-mp-pp:focus-visible,.s4-mp-x:focus-visible{outline:3px solid #8aebc1;outline-offset:2px}
.s4-mp-x{flex:none;width:28px;height:28px;border-radius:50%;border:0;padding:0;background:#e4e4e4;color:#6f6f6c;display:grid;place-items:center}
.s4-mp-x svg{width:11px;height:11px}

/* minimized: the bar rolls into a circle with the radio icon (owner: never the face), tap it to open again */
.s4-mp>:not(.s4-mp-ball):not(.s4-mp-ring){transition:opacity .2s .18s}
.s4-mp-mn{flex:none;width:28px;height:28px;margin-left:-4px;border-radius:50%;border:0;padding:0;background:#e4e4e4;color:#6f6f6c;display:grid;place-items:center}
.s4-mp-mn svg{width:12px;height:12px}
.s4-mp-mn:focus-visible,.s4-mp-ball:focus-visible{outline:3px solid #8aebc1;outline-offset:2px}
.s4-mp-ball{position:absolute;left:0;top:0;width:var(--mph,58px);height:var(--mph,58px);border-radius:50%;border:0;padding:0;background:#fff;color:#333;
  display:grid;place-items:center;opacity:0;pointer-events:none;transform:rotate(200deg) scale(.6);transition:opacity .2s,transform .5s cubic-bezier(.3,1.3,.5,1)}
.s4-mp-ball>*{grid-area:1/1}
.s4-mp-ball svg{width:32px;height:32px}
.s4-mp.s4-mp-min{width:var(--mph,58px)!important;padding:0;overflow:visible}
.s4-mp.s4-mp-min>:not(.s4-mp-ball):not(.s4-mp-ring){opacity:0;pointer-events:none;transition:opacity .12s}
.s4-mp.s4-mp-min .s4-mp-ball{opacity:1;pointer-events:auto;transform:none;transition:opacity .15s .22s,transform .55s .12s cubic-bezier(.3,1.3,.5,1)}
/* the ring is the song's clock: charcoal sweeps round from the top as it plays (mint track while playing, gray when paused) */
.s4-mp.s4-mp-min{box-shadow:0 8px 22px #0002}
.s4-mp-ring{position:absolute;left:-3px;top:-3px;width:calc(var(--mph,58px) + 6px);height:calc(var(--mph,58px) + 6px);transform:rotate(-90deg);pointer-events:none;display:none;overflow:visible}
.s4-mp.s4-mp-min .s4-mp-ring{display:block;opacity:1}
.s4-mp-ring circle{fill:none;stroke-width:3}
.s4-mp-ring .tr{stroke:#e4e4e4;transition:stroke .3s}
.s4-mp.s4-mp-on .s4-mp-ring .tr{stroke:#8aebc1}
.s4-mp-ring .pg{stroke:#333;stroke-linecap:round}
.s4-mp.s4-mp-min.s4-mp-on .s4-mp-ball>*{animation:s4mpBop .9s ease-in-out infinite}
@keyframes s4mpBop{0%,100%{transform:none}30%{transform:translateY(-2px) rotate(-6deg)}60%{transform:translateY(0) rotate(4deg) scale(1.04,.96)}}
@media (hover:hover){.s4-mp-mn:hover,.s4-mp-x:hover{background:#8aebc1;color:#333}.s4-mp.s4-mp-min .s4-mp-ball:hover{background:#8aebc1}}
@media (prefers-reduced-motion:reduce){.s4-mp.s4-mp-min.s4-mp-on .s4-mp-ball>*{animation:none}.s4-mp,.s4-mp-ball{transition:none}}
@media (max-width:767px){
  .s4-mp{--mph:54px;left:16px;width:calc(100vw - 16px - 16px - 54px - 12px);max-width:330px;height:54px;gap:8px;padding:0 7px 0 5px}
  .s4-mp-av{width:40px;height:40px}
  .s4-mp-nm{font-size:13px}
  .s4-mp-pp{width:38px;height:38px}
  .s4-mp-nx{width:30px;height:30px;margin-left:-3px}
  .s4-mp-x,.s4-mp-mn{width:26px;height:26px}
  /* phones: no room for the RADIO tag beside the name, so a small radio badge sits on the face instead */
  .s4-mp.s4-mp-r .s4-mp-tag{display:none}
  .s4-mp.s4-mp-r .s4-mp-rb{display:grid}
}
/* small phones: tighter so the longest names still fit */
@media (max-width:389px){.s4-mp{gap:5px}}
@media (max-width:374px){.s4-mp-nm{font-size:11px}}
.s4-mp-rb{display:none;position:absolute;left:31px;top:31px;width:19px;height:19px;border-radius:50%;background:#333;color:#8aebc1;place-items:center;box-shadow:0 0 0 2px #fff;pointer-events:none}
.s4-mp-rb svg{width:12px;height:12px}
.s4-mp.s4-mp-min .s4-mp-rb{display:none}`;
  document.head.append(css);

  const el = document.createElement('div');
  el.className = 's4-mp'; el.hidden = true;
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Team song player');
  el.innerHTML = `<a class="s4-mp-av" aria-hidden="true" tabindex="-1"><img alt="" width="44" height="44"><span class="s4-mp-mic">${MIC}</span></a><span class="s4-mp-rb" aria-hidden="true">${RADIO}</span><div class="s4-mp-tx"><a class="s4-mp-nm"><span class="s4-mp-tag">Radio</span><b></b></a><span class="s4-mp-sg"></span><span class="s4-mp-bar" role="slider" aria-label="Song position" tabindex="-1"><i></i></span></div><button type="button" class="s4-mp-pp" aria-label="Play">${PLAY}</button><button type="button" class="s4-mp-nx" aria-label="Next song">${NEXT}</button><button type="button" class="s4-mp-mn" aria-label="Minimize player">${MIN}</button><button type="button" class="s4-mp-x" aria-label="Close player">${X}</button><button type="button" class="s4-mp-ball" aria-label="Open player" tabindex="-1">${RADIO}</button><svg class="s4-mp-ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="tr" cx="32" cy="32" r="30.5"/><circle class="pg" cx="32" cy="32" r="30.5" pathLength="100" stroke-dasharray="0 100"/></svg>`;
  document.body.append(el);
  const av = el.querySelector('.s4-mp-av'), img = av.querySelector('img'), nm = el.querySelector('.s4-mp-nm'), sg = el.querySelector('.s4-mp-sg');
  const bar = el.querySelector('.s4-mp-bar'), fill = bar.querySelector('i'), pp = el.querySelector('.s4-mp-pp');
  // the longest name + the RADIO tag, measured in the player's own type (see the widths in the css)
  const fitNames = () => {
    const m = document.createElement('span');
    m.className = 's4-mp-nm'; m.style.cssText = 'position:absolute;visibility:hidden;display:inline-block;overflow:visible';
    el.append(m);
    const wide = (h) => { m.innerHTML = h; return Math.ceil(m.getBoundingClientRect().width); };
    const names = Object.values(window.S4_PROFILE_NAMES || {});
    el.style.setProperty('--nmw', Math.max(0, ...names.map((n) => wide(esc(n)))) + 2 + 'px');
    el.style.setProperty('--tgw', wide('<span class="s4-mp-tag" style="display:inline-block;margin:0">Radio</span>') + 6 + 'px');
    m.remove();
  };
  fitNames(); document.fonts?.load("400 14px 'Rotundo 440'").then(fitNames, () => {});
  nm.style.color = 'inherit'; nm.style.textDecoration = 'none';
  el.querySelector('.s4-mp-nx').addEventListener('click', () => S.next());
  pp.addEventListener('click', () => { const w = S.state().who; if (w) S.toggle(w); });
  el.querySelector('.s4-mp-x').addEventListener('click', () => { S.close(); try { sessionStorage.removeItem(KEY); } catch (e) {} });
  // minimize: kept per tab, so it stays small on the next page
  const MINK = 's4-mp-min', ball = el.querySelector('.s4-mp-ball'), ring = el.querySelector('.s4-mp-ring .pg');
  const setMin = (on) => {
    el.classList.toggle('s4-mp-min', on);
    ball.tabIndex = on ? 0 : -1;
    el.querySelectorAll('a,button:not(.s4-mp-ball)').forEach((b) => { b.tabIndex = on ? -1 : (b.classList.contains('s4-mp-av') ? -1 : 0); });
    try { on ? sessionStorage.setItem(MINK, '1') : sessionStorage.removeItem(MINK); } catch (e) {}
  };
  try { if (sessionStorage.getItem(MINK)) setMin(true); } catch (e) {}
  el.querySelector('.s4-mp-mn').addEventListener('click', () => { setMin(true); ball.focus({ preventScroll: true }); });
  ball.addEventListener('click', () => setMin(false));
  bar.addEventListener('click', (e) => {
    const st = S.state(), r = bar.getBoundingClientRect(); if (!st.who || !st.dur) return;
    S.seek(st.who, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * st.dur);
  });

  let shown = null, isOn = null, saved = 0;
  const draw = (st) => {
    const tid = st.who && (st.pod ? 'pod:' + st.pod.id : S.track()?.id || st.who);
    if (tid !== shown) {
      shown = tid;
      el.classList.toggle('s4-mp-p', !!st.pod);
      ball.innerHTML = st.pod ? MIC : RADIO;
      if (st.pod) {
        // an episode of the podcast: the mic, "Episode N", the title rolling under it
        const href = BASE + 'podcast/#ep-' + st.pod.id;
        av.href = href; nm.href = href; img.removeAttribute('src');
        nm.querySelector('b').textContent = st.pod.num != null ? 'Episode ' + st.pod.num : 'The Podcast';
        sg.innerHTML = '<span>' + esc(st.pod.title || '') + '</span>'; sg.classList.remove('run');
        requestAnimationFrame(() => {
          const over = sg.firstChild.offsetWidth - sg.clientWidth;
          if (over > 2) { sg.style.setProperty('--rd', -(over + 24) + 'px'); sg.style.setProperty('--rt', Math.max(6, (over + 24) / 18 + 4) + 's'); sg.classList.add('run'); }
        });
      } else if (st.who) {
        const href = BASE + 'profiles/' + st.who + '/';
        av.href = href; nm.href = href;
        img.src = DATA_URL + 'avatars/' + encodeURIComponent(st.who) + '.svg';
        nm.querySelector('b').textContent = (window.S4_PROFILE_NAMES || {})[st.who] || st.who;
        sg.textContent = ''; sg.classList.remove('run');
        songName(st.who).then((n) => {
          if (shown !== tid) return;
          sg.innerHTML = '<span>' + esc(n) + '</span>';
          // too long for the pill: it rolls sideways to show the rest, then back (like the Dot Pot stat lines)
          requestAnimationFrame(() => {
            const over = sg.firstChild.offsetWidth - sg.clientWidth;
            if (over > 2) { sg.style.setProperty('--rd', -(over + 24) + 'px'); sg.style.setProperty('--rt', Math.max(6, (over + 24) / 18 + 4) + 's'); sg.classList.add('run'); }
          });
        });
      }
    }
    el.classList.toggle('s4-mp-r', !!st.radio);
    el.classList.toggle('s4-mp-on', !!st.playing);
    ball.setAttribute('aria-label', (st.pod ? 'Open the podcast player' : st.radio ? 'Open 440 Radio' : 'Open player') + (st.playing ? ' (playing)' : ''));
    el.setAttribute('aria-label', st.pod ? 'Podcast player' : st.radio ? '440 Radio' : 'Team song player');
    if (st.playing !== isOn) { isOn = st.playing; pp.innerHTML = isOn ? PAUSE : PLAY; pp.setAttribute('aria-label', isOn ? 'Pause' : 'Play'); }
    fill.style.width = (st.dur ? Math.min(100, (st.t / st.dur) * 100) : 0) + '%';
    { const pc = st.dur ? Math.min(100, (st.t / st.dur) * 100) : 0; ring.setAttribute('stroke-dasharray', pc.toFixed(2) + ' 100'); ring.style.opacity = pc < 0.3 ? 0 : 1; }
    // hidden: no song, on that member's own profile (its header has the player), or a full-screen pop-up is open
    if (!st.who && el.classList.contains('s4-mp-min')) setMin(false);
    // (and on the Podcast page while an episode is loaded: that page has the big player)
    el.hidden = !st.who || (here.profile === st.who && !st.radio) || (st.pod && here.podcast) || here.modal;
    // remember it for the next page (a paused song comes back there, paused)
    const now = Date.now();
    if (now - saved > 1000 || !st.playing) {
      saved = now;
      try { if (st.who) sessionStorage.setItem(KEY, JSON.stringify({ who: st.who, t: st.t, dur: st.dur, track: S.track(), radio: S.radioState?.() || null })); else sessionStorage.removeItem(KEY); } catch (e) {}
    }
  };
  S.on(draw);
  // sit level with the chat button (it rides up over bars at the bottom, e.g. the Syndicate's pick bar),
  // and while the player shows, the header's round radio button steps aside (one radio on screen)
  const pageDoc = () => { try { const f = frameNow(); return f && document.documentElement.classList.contains('s4-shell') ? f.contentDocument : document; } catch (e) { return document; } };
  const place = () => {
    const d = pageDoc(); if (!d || !d.body) return;
    const up = !el.hidden;
    document.documentElement.classList.toggle('s4-mp-up', up);
    if (d !== document) d.documentElement.classList.toggle('s4-mp-up', up);
    let b = '';
    const fab = d.querySelector('.lc-fab'), r = fab && fab.getBoundingClientRect();
    if (r && r.height > 0) b = Math.round(d.defaultView.innerHeight - r.bottom) + 'px';
    else { const l = parseFloat(getComputedStyle(d.body).getPropertyValue('--s4-lift')) || 0; if (l) b = `calc(${20 + l}px + env(safe-area-inset-bottom,0px))`; }
    if (el.style.bottom !== b) el.style.bottom = b;
  };
  setInterval(place, 400); S.on(() => requestAnimationFrame(place));
  setInterval(() => { if (!frameNow()) { const m = modal(); if (m !== here.modal) { here.modal = m; draw(S.state()); } } }, 400);

  // ---- the keep-playing frame ----
  const F = frames({
    may: () => S.state().playing, lifted: () => !el.hidden,
    closed() { here = { profile: null, podcast: !!document.getElementById('pc'), modal: false }; draw(S.state()); place(); },
    loaded: () => setTimeout(place, 50),
    sync(v) { here = { profile: v.profile, podcast: !!v.podcast, modal: v.modal }; draw(S.state()); },
  });
  frameNow = F.now;
}
