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
function sitePage(a, e) {
  if (!a || (e && (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey))) return null;
  if (a.hasAttribute('download') || (a.target && a.target !== '_self' && a.target !== '_top')) return null;
  let u; try { u = new URL(a.href, location.href); } catch (x) { return null; }
  if (u.origin !== location.origin || !u.pathname.startsWith(BASE)) return null;
  if (/\.(?!html?$)[a-z0-9]{2,5}$/i.test(u.pathname)) return null;           // files (.txt, .svg, ...)
  return u;
}

if (shellParent) {
  // ---- a page inside the keep-playing frame: tell the outer page where we are ----------
  let last = '';
  const tell = () => {
    const now = { href: location.href, title: document.title, profile: window.S4_PROFILE || null, modal: modal() };
    const k = JSON.stringify(now);
    if (k !== last) { last = k; try { shellParent.sync(now); } catch (x) {} }
  };
  tell();
  addEventListener('hashchange', tell); addEventListener('popstate', tell); addEventListener('load', tell);
  setInterval(tell, 400);
  // links off the site leave the frame (other sites may refuse to be shown in one)
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || sitePage(a, e) || a.target === '_blank' || e.defaultPrevented) return;
    if (/^(javascript|mailto|tel|sms):/i.test(a.getAttribute('href') || '') || a.getAttribute('href')?.startsWith('#')) return;
    a.target = '_top';
  });
} else if (S) {
  // ---- the outer page: the mini player, saving a paused song, the frame ---------------
  const KEY = 's4-song';
  let frame = null, here = { profile: window.S4_PROFILE || null, modal: false };
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (v && v.who && !S.state().who) S.cue(v.who, v.t, v.dur); } catch (e) {}

  let SONGS = null;
  const songName = (k) => (SONGS = SONGS || fetch(DATA_URL + 'songs/songs.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})))
    .then((all) => (all[k] && all[k].title ? all[k].title + (all[k].artist ? ' · ' + all[k].artist : '') : 'Team song'));

  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/></svg>';
  const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const css = document.createElement('style');
  css.textContent = `
.s4-mp{position:fixed;left:var(--gut,16px);bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:44;box-sizing:border-box;width:310px;height:58px;
  display:flex;align-items:center;gap:10px;padding:0 9px 0 6px;background:#fff;border-radius:999px;box-shadow:0 8px 22px #0002,0 0 0 3px #e4e4e4;
  transition:transform .3s cubic-bezier(.2,.9,.3,1.1),opacity .25s}
.s4-mp[hidden]{display:flex;opacity:0;transform:translateY(calc(100% + 30px));pointer-events:none;visibility:hidden;transition:transform .25s,opacity .2s,visibility 0s .25s}
.s4-mp-av{flex:none;display:block;width:44px;height:44px;border-radius:50%;overflow:hidden;background:#e4e4e4}
.s4-mp-av img{display:block;width:100%;height:100%}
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
.s4-mp-x{flex:none;width:28px;height:28px;border-radius:50%;border:0;padding:0;background:#e4e4e4;color:#6f6f6c;display:grid;place-items:center}
.s4-mp-x svg{width:11px;height:11px}
@media (max-width:767px){
  .s4-mp{left:16px;width:calc(100vw - 16px - 16px - 54px - 12px);max-width:330px;height:54px;gap:8px;padding:0 7px 0 5px}
  .s4-mp-av{width:40px;height:40px}
  .s4-mp-nm{font-size:13px}
  .s4-mp-pp{width:38px;height:38px}
}
.s4-shell-f{position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;background:#fff;opacity:0;pointer-events:none}
html.s4-shell,html.s4-shell body{overflow:hidden!important;height:100%}
html.s4-shell .s4-shell-f{opacity:1;pointer-events:auto}
html.s4-shell body>:not(.s4-shell-f):not(.s4-mp){display:none!important}
html.s4-shell .s4-mp{z-index:2147483001}`;
  document.head.append(css);

  const el = document.createElement('div');
  el.className = 's4-mp'; el.hidden = true;
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Team song player');
  el.innerHTML = `<a class="s4-mp-av" aria-hidden="true" tabindex="-1"><img alt="" width="44" height="44"></a><div class="s4-mp-tx"><a class="s4-mp-nm"></a><span class="s4-mp-sg"></span><span class="s4-mp-bar" role="slider" aria-label="Song position" tabindex="-1"><i></i></span></div><button type="button" class="s4-mp-pp" aria-label="Play">${PLAY}</button><button type="button" class="s4-mp-x" aria-label="Close player">${X}</button>`;
  document.body.append(el);
  const av = el.querySelector('.s4-mp-av'), img = av.querySelector('img'), nm = el.querySelector('.s4-mp-nm'), sg = el.querySelector('.s4-mp-sg');
  const bar = el.querySelector('.s4-mp-bar'), fill = bar.querySelector('i'), pp = el.querySelector('.s4-mp-pp');
  nm.style.color = 'inherit'; nm.style.textDecoration = 'none';
  pp.addEventListener('click', () => { const w = S.state().who; if (w) S.toggle(w); });
  el.querySelector('.s4-mp-x').addEventListener('click', () => { S.close(); try { sessionStorage.removeItem(KEY); } catch (e) {} });
  bar.addEventListener('click', (e) => {
    const st = S.state(), r = bar.getBoundingClientRect(); if (!st.who || !st.dur) return;
    S.seek(st.who, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * st.dur);
  });

  let shown = null, isOn = null, saved = 0;
  const draw = (st) => {
    if (st.who !== shown) {
      shown = st.who;
      if (st.who) {
        const href = BASE + 'profiles/' + st.who + '/';
        av.href = href; nm.href = href;
        img.src = DATA_URL + 'avatars/' + encodeURIComponent(st.who) + '.svg';
        nm.textContent = (window.S4_PROFILE_NAMES || {})[st.who] || st.who;
        sg.textContent = ''; sg.classList.remove('run');
        songName(st.who).then((n) => {
          if (shown !== st.who) return;
          sg.innerHTML = '<span>' + esc(n) + '</span>';
          // too long for the pill: it rolls sideways to show the rest, then back (like the Dot Pot stat lines)
          requestAnimationFrame(() => {
            const over = sg.firstChild.offsetWidth - sg.clientWidth;
            if (over > 2) { sg.style.setProperty('--rd', -(over + 24) + 'px'); sg.style.setProperty('--rt', Math.max(6, (over + 24) / 18 + 4) + 's'); sg.classList.add('run'); }
          });
        });
      }
    }
    if (st.playing !== isOn) { isOn = st.playing; pp.innerHTML = isOn ? PAUSE : PLAY; pp.setAttribute('aria-label', isOn ? 'Pause' : 'Play'); }
    fill.style.width = (st.dur ? Math.min(100, (st.t / st.dur) * 100) : 0) + '%';
    // hidden: no song, on that member's own profile (its header has the player), or a full-screen pop-up is open
    el.hidden = !st.who || here.profile === st.who || here.modal;
    // remember it for the next page (a paused song comes back there, paused)
    const now = Date.now();
    if (now - saved > 1000 || !st.playing) {
      saved = now;
      try { if (st.who) sessionStorage.setItem(KEY, JSON.stringify({ who: st.who, t: st.t, dur: st.dur })); else sessionStorage.removeItem(KEY); } catch (e) {}
    }
  };
  S.on(draw);
  if (!frame) setInterval(() => { if (!frame) { const m = modal(); if (m !== here.modal) { here.modal = m; draw(S.state()); } } }, 400);

  // ---- the keep-playing frame ----
  const open = (u) => {
    if (frame) { try { frame.contentWindow.location.href = u.href; } catch (e) { location.href = u.href; } return; }
    frame = document.createElement('iframe');
    frame.className = 's4-shell-f'; frame.title = 'Page'; frame.setAttribute('allow', 'autoplay; fullscreen; clipboard-write');
    frame.src = u.href;
    document.body.append(frame);
    history.pushState({ s4shell: 1 }, '', u.href);
    const show = () => {
      if (document.documentElement.classList.contains('s4-shell')) return;
      document.documentElement.classList.add('s4-shell');
      // this page is hidden now; its live connections (chat, presence) close, the frame has its own
      import('./supabase.js').then((m) => m.sb.removeAllChannels()).catch(() => {});
    };
    frame.addEventListener('load', show, { once: true });
    window.S4Shell._show = show;
  };
  window.S4Shell = {
    sync(v) {
      if (!frame) return;
      window.S4Shell._show?.();
      here = { profile: v.profile, modal: v.modal };
      if (v.href && v.href !== location.href) history.replaceState(history.state, '', v.href);
      if (v.title) document.title = v.title;
      draw(S.state());
    },
  };
  addEventListener('popstate', () => {
    if (!frame) return;
    try { if (frame.contentWindow.location.href !== location.href) frame.contentWindow.location.replace(location.href); } catch (e) { location.reload(); }
  });
  const go = (href, e) => {
    let u; try { u = new URL(href, location.href); } catch (x) { return false; }
    if (!frame && !S.state().playing) return false;                       // nothing playing: an ordinary page change
    if (!frame && u.pathname === location.pathname && u.search === location.search && u.hash) return false;   // a jump on this page
    e?.preventDefault(); open(u); return true;
  };
  addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); const u = sitePage(a, e); if (u) go(u.href, e); });
  // for code that changes the page itself (e.g. the bell): keeps the song going too
  window.S4Go = (href) => { if (!go(href)) location.href = href; };
}
