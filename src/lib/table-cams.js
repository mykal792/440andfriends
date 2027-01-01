// Video faces on the real card tables, poker + blackjack (owner, Dec 2026: "get this live on the site", then "that same code" for blackjack). The extra layer on top of table-video.js:
// when to look at all, and what the call's buttons (call-bar.js, voice + video together) show. Nothing in the game or the voice call waits on it: poker.js / blackjack.js load it last and a failure
// here only means avatars, like before. Off switches: POKER.video and BLACKJACK.video in src/data/league.js.
// Your camera only ever starts from your own tap, only while you have a seat or a spot on the slouch couch, and stops when you leave the table or open another page over it.
// One exception (owner, Jan 2027: a game must not cut you off from the guys): the Stoop, washers and beer pong are one place (YARD). A game opened over the Stoop shows the
// Stoop's own cameras, the way card-voice.js shares the voice: the first page keeps them (window.S4Cams[room]), each page on top is one more `end` looking at the same pictures.
import { createVideo, viewer } from './table-video.js';
import { below } from './card-voice.js';
import '../styles/table-video.css';

const KEEP = 'pk-nofaces';             // Hide faces, remembered on this device
const YARD = /\/(stoop|washers|pong)\/?$/;
const get = () => { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } };

// the cameras of one room, kept by the page underneath: on while any page looking at them wants them, mine only while I have a seat on one of those
function keeper(sb, me, place) {
  const H = { me, ends: new Set(), video: null, v: null, hide: get(), seated: false };
  let off = null;
  H.apply = () => {
    const on = [...H.ends].filter((e) => e.look); H.seated = on.some((e) => e.seat);
    if (on.length && !H.video) { off = H.hide; H.video = createVideo({ sb, id: me, room: place, hidden: off, onChange: (s) => { H.v = s; for (const e of [...H.ends]) { try { e.tell(); } catch (x) { H.ends.delete(e); } } } }); H.v = H.video.state(); }
    if (!H.video) return;
    if (off !== (H.hide || !on.length)) { off = H.hide || !on.length; H.video.setHidden(off); }
    if (!H.seated && (H.v.on || H.v.busy)) H.video.stop();
  };
  H.faces = () => { H.hide = !H.hide; try { localStorage.setItem(KEEP, H.hide ? '1' : '0'); } catch (x) {} H.apply(); for (const e of [...H.ends]) { try { e.tell(); } catch (x) { H.ends.delete(e); } } };
  return H;
}
function host(sb, me, place) {
  for (const w of below()) { try { const h = w.S4Cams?.[place]; if (h?.me === me) return h; } catch (e) {} }
  return ((window.S4Cams ||= {})[place] ||= keeper(sb, me, place));
}

// room = whose cameras you see: 'card' = the poker table, 'blackjack' = the blackjack table (each table only shows its own), 'stoop' = the yard and its games
// redraw() = the table (the circles changed size), changed() = the call's buttons
export function startCams({ sb, me, root, stage, redraw, changed, room: place = 'card' }) {
  const H = host(sb, me, place), faces = viewer(me), end = { look: false, seat: false, tell: () => { draw(); faces.paint(stage); } };
  H.ends.add(end);
  addEventListener('pagehide', (e) => { if (e.persisted) return; H.ends.delete(end); H.apply(); });
  let big = false, told = '';
  const state = () => (H.video && end.look ? { seat: H.seated, on: H.v.on, busy: H.v.busy, others: H.v.cams, hide: H.hide, showing: H.v.showing,
    note: H.v.note === 'setup' ? 'Video isn\'t connected right now, so only you see your camera.' : H.v.note } : null);
  function draw() {
    if (H.video) faces.set(H.video.pics);
    const n = H.v ? H.v.showing.length : 0;
    // bigger circles only while there's a face to see
    if (big !== n > 0) { big = n > 0; root.classList.toggle('cams', big); redraw(); }
    const now = JSON.stringify(state());
    if (now !== told) { told = now; changed(); }
  }
  // another page is open over the table; over = it's one of the yard's games, so the cameras carry on there
  const html = document.documentElement, covered = () => html.classList.contains('s4-shell'), over = () => place === 'stoop' && YARD.test(html.dataset.over || '');
  // called on every redraw: am I looking at the table, do I have a seat (or a spot on the couch: moving between them never stops the camera)
  function tick(room, seat) {
    const c = covered(); faces.rest(c);
    end.look = !!room && (!c || over()); end.seat = !!seat;
    H.apply(); draw();
  }
  let last = [false, false];
  new MutationObserver(() => tick(...last)).observe(html, { attributes: true, attributeFilter: ['class', 'data-over'] });
  let inTick = false;
  return {
    state,
    start: () => { if (H.video && end.look && H.seated) H.video.start(); },
    stop: () => H.video?.stop(),
    faces: H.faces,
    paint: (el) => faces.paint(el),
    tick(room, seat) { last = [room, seat]; if (inTick) return; inTick = true; try { tick(room, seat); } finally { inTick = false; } },
  };
}
