// Video faces on the real poker table (owner, Dec 2026: "get this live on the site"). The extra layer on top of table-video.js: the Camera on /
// Hide faces strip under the bar and when to look at all. Nothing in the game or the voice call waits on it: poker.js loads it last and a failure
// here only means avatars, like before. Off switch: POKER.video in src/data/league.js.
// Your camera only ever starts from your own tap, only while you have a seat, and stops when you leave the table or open another page over it.
import { createVideo } from './table-video.js';
import '../styles/table-video.css';

const KEEP = 'pk-nofaces';             // Hide faces, remembered on this device
const get = () => { try { return localStorage.getItem(KEEP) === '1'; } catch (e) { return false; } };

// ctx: { sb, me, root, stage, bar, redraw() } from poker.js
export function startCams({ sb, me, root, stage, bar, redraw }) {
  const strip = document.createElement('div'); strip.className = 'tv-strip live'; strip.hidden = true; bar.after(strip);
  let video = null, v = null, hide = get(), look = null, seated = false, drawn = '', big = false;

  function draw() {
    const n = v ? v.showing.length : 0;
    strip.hidden = !video || !look || !(seated || n || v.cams);
    // bigger circles only while there's a face to see
    if (big !== n > 0) { big = n > 0; root.classList.toggle('cams', big); redraw(); }
    if (strip.hidden) return;
    const others = v.cams;
    const msg = v.note === 'setup' ? 'Video isn\'t connected right now, so only you can see your camera.' : v.note
      || (hide ? `Faces are hidden on this device.${v.on ? ' The others still see you.' : ''}` : v.on ? 'Your camera is on. Everyone at the table can see you.'
        : others ? `${others} camera${others > 1 ? 's' : ''} on.` : 'Show your face in your circle. It\'s up to you.');
    const btn = (k, c, t, x = '') => `<button class="pk-b ${c} pk-d" data-tv="${k}"${x}>${t}</button>`;
    const btns = [
      seated ? btn('cam', v.on ? 'ghost' : 'mint', v.on ? 'Camera off' : v.busy ? 'Starting…' : 'Camera on', v.busy ? ' disabled' : '') : '',
      others || hide ? btn('hide', 'ghost', hide ? 'Show faces' : 'Hide faces', ` aria-pressed="${hide}"`) : '',
    ].filter(Boolean);
    const html = `<span class="tv-t"><b class="pk-d">Video</b><span>${msg.replace(/[&<>]/g, '')}</span></span><span class="tv-b" style="--n:${btns.length}">${btns.join('')}</span>`;
    if (html !== drawn) { strip.innerHTML = html; drawn = html; }
  }
  const under = () => document.documentElement.classList.contains('s4-shell');       // another page is open over the table
  // called on every redraw: am I looking at the table, do I have a seat
  function tick(room, seat) {
    const on = room && !under();
    seated = !!seat;
    if (on && !video) {
      video = createVideo({ sb, id: me, room: 'card', hidden: hide, onChange: (s) => { v = s; draw(); video?.paint(stage); } });
      v = video.state();
    }
    if (video && on !== look) { look = on; video.setHidden(hide || !on); }
    if (video && (!seated || !on) && (v.on || v.busy)) video.stop();
    draw();
  }
  let last = [false, false];
  new MutationObserver(() => tick(...last)).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  strip.addEventListener('click', (e) => {
    const k = e.target.closest('[data-tv]')?.dataset.tv; if (!k) return;
    if (k === 'cam') { if (v.on) video.stop(); else video.start(); }
    if (k === 'hide') { hide = !hide; try { localStorage.setItem(KEEP, hide ? '1' : '0'); } catch (x) {} video.setHidden(hide); draw(); }
  });
  let inTick = false;
  return {
    paint: (el) => video?.paint(el),
    tick(room, seat) { last = [room, seat]; if (inTick) return; inTick = true; try { tick(room, seat); } finally { inTick = false; } },
  };
}
