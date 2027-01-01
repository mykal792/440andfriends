// One Card Table voice call for both tables (owner, Dec 2026: "can voice also work in blackjack, and can you switch
// games as a group without losing the chat?"). Poker and blackjack share one call (poker-voice.js, channel
// poker-voice-card). The page you joined from holds the call; while you're in voice (or sitting) it asks to stay alive
// (window.S4Keep), so going to the other table opens it in the keep-playing frame over this one (song-player.js) and
// the call never drops. A page in that frame finds the call on a page under it (window.parent.S4CardVoice, or one further down) and drives
// it from there: same people, same mute, same hang-up.
// The Stoop (stoop.js) has a call of its own (`stoopVoice`), kept the same way. You're only ever on one: joining one hangs up the other.
import { createVoice } from './poker-voice.js';

const HOSTS = { card: 'S4CardVoice', stoop: 'S4StoopVoice' };
// the pages this one is open over, nearest first
export const below = () => { const l = []; for (let w = window; w.parent !== w;) { w = w.parent; l.push(w); } return l; };
export const stoopVoice = (o) => cardVoice({ ...o, tid: 'stoop' });
export function cardVoice({ sb, me, onChange, tid = 'card' }) {
  const H = HOSTS[tid];
  let host = null;
  for (const w of below()) { try { if (!host && w[H]?.me === me) host = w[H]; } catch (e) {} }
  if (!host) {
    if (!window[H]) {
      const subs = new Set();
      const vc = createVoice({ sb, me, tid, onChange: (v) => { for (const f of [...subs]) { try { f(v); } catch (e) { subs.delete(f); } } } });
      window[H] = { vc, subs, me };
    }
    host = window[H];
  }
  // the other room's call, on this page or the one under it
  const hangUpOthers = async () => {
    for (const w of [window, ...below()]) for (const h of Object.values(HOSTS)) if (h !== H) {
      try { if (w[h]?.vc.state().on) await w[h].vc.leave(); } catch (e) {}
    }
  };
  // the frame's copy of the page goes away when you go back: stop telling it things
  const tell = (v) => onChange(JSON.parse(JSON.stringify(v)));
  host.subs.add(tell);
  // the browser stopped the others' voices: the next tap anywhere starts them again (it only listens to a tap)
  document.addEventListener('click', () => { if (host.vc.state().deaf) host.vc.hear(); }, true);
  addEventListener('pagehide', () => host.subs.delete(tell));
  addEventListener('pageshow', (e) => { if (e.persisted) { host.subs.add(tell); tell(host.vc.state()); } });
  return {
    join: async () => { await hangUpOthers(); return host.vc.join(); },
    leave: () => host.vc.leave(),
    mute: (v) => host.vc.mute(v),
    state: () => JSON.parse(JSON.stringify(host.vc.state())),
    under: host !== window[H],       // the call lives on the page under this one
  };
}
