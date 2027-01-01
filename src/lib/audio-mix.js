// Who gets the speaker on an iPhone / iPad (owner, Dec 2026: the shelf's light clicks stopped his audiobook).
//   effectSound()  call before a sound effect (shelf, poker, blackjack): it plays OVER whatever else the phone is playing.
//                  iOS ties that to the ring/silent switch: with the phone on silent, effects are quiet.
//   songs          nothing to call: anything played through an <audio> element (team songs, the radio, the podcast,
//                  previews) hands the choice back to Safari, which stops other apps' sound, as a music app does.
//   micOn() / micOff()  around recording or voice chat; nothing here touches the setting while the mic is live
//                  (Safari cuts the mic if it changes).
// It's Safari's Audio Session API (16.4+), one setting for the page and its same-site frames. Browsers without it are unchanged.
const AS = typeof navigator !== 'undefined' ? navigator.audioSession : null;
const set = (t) => { try { if (AS && AS.type !== t) AS.type = t; } catch (e) {} };
// (the mic may be live on the page under this one: a game opened over the Stoop must not touch it either)
const live = () => { try { return AS.type === 'play-and-record' || shared().mics > 0; } catch (e) { return false; } };

// every player that has been started, shared with the frames (the keep-playing frame, the Trophy Room's shelves)
function shared() {
  let w = window;
  try { while (w.parent !== w && w.parent.document) w = w.parent; } catch (e) {}
  return (w.s4Audio = w.s4Audio || { players: new Set(), mics: 0 });
}
function songPlaying() {
  const all = shared().players; let yes = false;
  all.forEach((a) => { try { if (a.paused) all.delete(a); else yes = true; } catch (e) { all.delete(a); } });
  return yes;
}

export function effectSound() { if (AS && !live() && !songPlaying()) set('ambient'); }
// counted: a podcast question recorded over the card table must not end the table's voice call
let mine = 0;
export function micOn() { mine++; shared().mics++; set('play-and-record'); }
export function micOff() { if (!mine) return; mine--; if (--shared().mics <= 0) set('auto'); }
if (AS) addEventListener('pagehide', (e) => { if (!e.persisted) while (mine) micOff(); });

function songSound(a) { shared().players.add(a); if (!live()) set('auto'); }
if (AS && !window.s4Mix) {
  window.s4Mix = true;
  // play() from code, before the sound starts (players made with new Audio() aren't in the page, so no event reaches us)
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { songSound(this); return play.apply(this, arguments); };
  // the browser's own play button on an <audio controls>
  document.addEventListener('play', (e) => songSound(e.target), true);
}
