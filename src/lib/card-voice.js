// One Card Table voice call for both tables (owner, Dec 2026: "can voice also work in blackjack, and can you switch
// games as a group without losing the chat?"). Poker and blackjack share one call (poker-voice.js, channel
// poker-voice-card). The page you joined from holds the call; while you're in voice (or sitting) it asks to stay alive
// (window.S4Keep), so going to the other table opens it in the keep-playing frame over this one (song-player.js) and
// the call never drops. A page in that frame finds the call on the page under it (window.parent.S4CardVoice) and drives
// it from there: same people, same mute, same hang-up.
import { createVoice } from './poker-voice.js';

export function cardVoice({ sb, me, onChange }) {
  let host = null;
  try { if (window.parent !== window && window.parent.S4CardVoice?.me === me) host = window.parent.S4CardVoice; } catch (e) {}
  if (!host) {
    if (!window.S4CardVoice) {
      const subs = new Set();
      const vc = createVoice({ sb, me, tid: 'card', onChange: (v) => { for (const f of [...subs]) { try { f(v); } catch (e) { subs.delete(f); } } } });
      window.S4CardVoice = { vc, subs, me };
    }
    host = window.S4CardVoice;
  }
  // the frame's copy of the page goes away when you go back: stop telling it things
  const tell = (v) => onChange(JSON.parse(JSON.stringify(v)));
  host.subs.add(tell);
  // the browser stopped the others' voices: the next tap anywhere starts them again (it only listens to a tap)
  document.addEventListener('click', () => { if (host.vc.state().deaf) host.vc.hear(); }, true);
  addEventListener('pagehide', () => host.subs.delete(tell));
  addEventListener('pageshow', (e) => { if (e.persisted) { host.subs.add(tell); tell(host.vc.state()); } });
  return {
    join: () => host.vc.join(),
    leave: () => host.vc.leave(),
    mute: (v) => host.vc.mute(v),
    state: () => JSON.parse(JSON.stringify(host.vc.state())),
    under: host !== window.S4CardVoice,       // the call lives on the page under this one
  };
}
