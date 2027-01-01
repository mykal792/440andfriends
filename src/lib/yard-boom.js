// The boombox in washers + beer pong (owner, Jan 2027). Same radio + stations as The Stoop (yard-radio.js, YARD_RADIO in league.js).
//   startBoom(root, F)   F = the game's canvas: F.boom(picture, where) draws the box in the yard and says where it is every time, so the tap area + the notes ride along.
// Tap the box = music on / off; the strip under the yard (#wbRadio) has the stations + the volume.
// Opened over the Stoop it's the Stoop's own radio (S4Yard.radio), drawn here too: it plays on when you go back, and never two at once. Else it's this page's own, and the station is kept on the device.
import { yardRadio } from './yard-radio.js';
import { BOOM, boomArt } from './stoop-art.js';
import { YARD_RADIO as SET } from '../data/league.js';

export function startBoom(root, F) {
  const tap = document.getElementById('wbTap'), el = document.getElementById('wbRadio'); if (!SET.on || !tap || !el) return;
  const state = (on) => { tap.classList.toggle('go', on); tap.setAttribute('aria-pressed', on); tap.setAttribute('aria-label', on ? 'Turn off the music' : 'Play music'); };
  let R = null; try { if (window.parent !== window) R = window.parent.S4Yard?.radio?.(el, state); } catch (e) {}
  if (R) addEventListener('pagehide', R.off);
  else {
    const KEY = 'yr-st'; let callAt = 0, was = '', talk = false; const keep = (k) => { try { localStorage.setItem(KEY, k); } catch (e) {} };
    R = yardRadio({ el, stations: SET.stations, alone: true, onPick: keep, again: () => Date.now() - callAt < 8000, onChange: () => state(R.on()) });      // again: an iPhone can pause it when the call starts or ends
    try { R.tune(localStorage.getItem(KEY)); } catch (e) {}
    root.addEventListener('ws-voice', ({ detail: v }) => { const k = `${v.on}`; if (k !== was) { was = k; callAt = Date.now(); } const t = !!v.on && Object.values(v.people).some((p) => p.talk && !p.muted); if (t !== talk) { talk = t; R.duck(t); } });
  }
  tap.addEventListener('click', () => R.flip());
  const im = new Image(BOOM.W * 5, BOOM.H * 5); im.onload = () => {
    tap.hidden = false; F.boom(im, (x, y, w, h) => { tap.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform:translate3d(${(x - w / 2).toFixed(1)}px,${(y - h).toFixed(1)}px,0)`; });
  };
  im.src = 'data:image/svg+xml,' + encodeURIComponent(boomArt(false).replace(/^<svg/, `<svg xmlns="http://www.w3.org/2000/svg" width="${BOOM.W * 5}" height="${BOOM.H * 5}"`));
}
