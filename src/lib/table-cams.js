// Video faces on the real card tables, poker + blackjack (owner, Dec 2026: "get this live on the site", then "that same code" for blackjack). The extra layer on top of table-video.js:
// when to look at all, and what the call's buttons (call-bar.js, voice + video together) show. Nothing in the game or the voice call waits on it: poker.js / blackjack.js load it last and a failure
// here only means avatars, like before. Off switches: POKER.video and BLACKJACK.video in src/data/league.js.
// Your camera only ever starts from your own tap, only while you have a seat or a spot on the slouch couch, and stops when you leave the table or open another page over it.
import { createVideo } from './table-video.js';
import '../styles/table-video.css';

const KEEP = 'pk-nofaces';             // Hide faces, remembered on this device
const get = () => { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } };

// room = whose cameras you see: 'card' = the poker table, 'blackjack' = the blackjack table (each table only shows its own)
// redraw() = the table (the circles changed size), changed() = the call's buttons
export function startCams({ sb, me, root, stage, redraw, changed, room: place = 'card' }) {
  let video = null, v = null, hide = get(), look = null, seated = false, big = false, told = '';
  const state = () => (video && look ? { seat: seated, on: v.on, busy: v.busy, others: v.cams, hide,
    note: v.note === 'setup' ? 'Video isn\'t connected right now, so only you see your camera.' : v.note } : null);
  function draw() {
    const n = v ? v.showing.length : 0;
    // bigger circles only while there's a face to see
    if (big !== n > 0) { big = n > 0; root.classList.toggle('cams', big); redraw(); }
    const now = JSON.stringify(state());
    if (now !== told) { told = now; changed(); }
  }
  const under = () => document.documentElement.classList.contains('s4-shell');       // another page is open over the table
  // called on every redraw: am I looking at the table, do I have a seat (or a spot on the couch: moving between them never stops the camera)
  function tick(room, seat) {
    const on = room && !under();
    seated = !!seat;
    if (on && !video) {
      video = createVideo({ sb, id: me, room: place, hidden: hide, onChange: (s) => { v = s; draw(); video?.paint(stage); } });
      v = video.state();
    }
    if (video && on !== look) { look = on; video.setHidden(hide || !on); }
    if (video && (!seated || !on) && (v.on || v.busy)) video.stop();
    draw();
  }
  let last = [false, false];
  new MutationObserver(() => tick(...last)).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  let inTick = false;
  return {
    state,
    start: () => { if (video && look && seated) video.start(); },
    stop: () => video?.stop(),
    faces() { hide = !hide; try { localStorage.setItem(KEEP, hide ? '1' : '0'); } catch (x) {} video?.setHidden(hide); draw(); },
    paint: (el) => video?.paint(el),
    tick(room, seat) { last = [room, seat]; if (inTick) return; inTick = true; try { tick(room, seat); } finally { inTick = false; } },
  };
}
