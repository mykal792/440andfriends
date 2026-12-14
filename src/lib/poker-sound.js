// Table sounds for /poker/, made on the spot with Web Audio (no sound files): card snaps for the deal and
// the board, chip clicks for bets, two knocks for a check, a swoosh for a fold, a soft chime when it's
// your turn and a chip shower for a win. Off/on is kept per device (localStorage 'pk-sound', on by default).
let ctx = null, master = null, noiseBuf = null;
export let on = (() => { try { return localStorage.getItem('pk-sound') !== '0'; } catch (e) { return true; } })();
export function setOn(v) { on = v; try { localStorage.setItem('pk-sound', v ? '1' : '0'); } catch (e) {} if (v) wake(); }

function wake(gesture) {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    // iPhone: 'playback' lets the table be heard with the ring/silent switch on, like a video (iOS 17+)
    // (not while voice chat holds the mic: 'play-and-record' must stay or Safari cuts the mic)
    try { const A = navigator.audioSession; if (A && A.type !== 'play-and-record') A.type = 'playback'; } catch (e) {}
    ctx = new AC();
    // owner, Dec 2026: couldn't hear anything on his phone. Louder, through a limiter so stacked sounds don't crackle
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12;
    master = ctx.createGain(); master.gain.value = 1.6; master.connect(lim).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (gesture) {   // iOS only opens the speaker for sound started inside a tap: play a silent blip
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
  }
  return ctx;
}
// browsers only allow sound after a tap. iPhone also stops it when the screen locks or the tab is left
// ('interrupted'), so keep waking on taps until it is running, not just the first one.
// owner, Dec 2026: after leaving the tab (to another app) and coming back the sound was gone until a reload. iOS can hand back
// a context that says 'running' but plays nothing, so once the page has been hidden the old context is thrown away and the
// next tap builds a fresh one (and sets the audio session again; voice chat may have changed it).
let stale = false;
const kick = () => {
  if (!on) return;
  if (stale) { stale = false; try { ctx?.close(); } catch (e) {} ctx = null; }
  if (!ctx || ctx.state !== 'running') wake(true);
};
['pointerdown', 'touchend', 'click', 'keydown'].forEach((e) => addEventListener(e, kick, { capture: true, passive: true }));
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (ctx && Date.now() - hiddenAt > 1500) stale = true;     // a real trip away, not a flicker
  if (on && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
});
addEventListener('pageshow', (e) => { if (e.persisted && ctx) stale = true; });

const ready = () => { if (on && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); return on && ctx && ctx.state === 'running'; };
function noise(t, dur, f, q, vol, type = 'bandpass', sweepTo) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.setValueAtTime(f, t); bp.Q.value = q;
  if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(master); src.start(t); src.stop(t + dur + 0.02);
}
function tone(t, f, dur, vol, type = 'sine', to) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
const r = (a, b) => a + Math.random() * (b - a);

function snap(t) { noise(t, 0.05, r(2600, 3400), 1.2, 0.5); noise(t, 0.09, 900, 0.8, 0.12, 'lowpass'); }
function chip(t) { tone(t, r(2600, 3400), 0.06, 0.34, 'triangle'); tone(t + 0.004, r(4600, 5600), 0.04, 0.14); noise(t, 0.035, 4200, 1.5, 0.28); }

export const play = {
  card(n = 1, gap = 0.07) { if (!ready()) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) snap(t + i * gap); },
  board(n) { this.card(n, 0.11); },
  deal(players) { this.card(Math.min(6, players * 2), 0.06); },
  chips(n = 3) { if (!ready()) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) chip(t + i * r(0.035, 0.06)); },
  // two knuckle raps on the felt (pitched up from 150 Hz: phone speakers can't play that low)
  check() { if (!ready()) return; const t = ctx.currentTime; for (const d of [0, 0.14]) { tone(t + d, 520, 0.08, 0.45, 'sine', 240); noise(t + d, 0.05, 1100, 1.2, 0.45, 'bandpass'); } },
  fold() { if (!ready()) return; noise(ctx.currentTime, 0.26, 2400, 0.7, 0.5, 'bandpass', 500); },
  // your turn (owner Dec 2026: easy to miss): a bright three-note chime; nudge = the soft reminder while you still haven't moved
  turn() { if (!ready()) return; const t = ctx.currentTime; [[0, 784], [0.13, 988], [0.26, 1319]].forEach(([d, f], i) => { tone(t + d, f, i === 2 ? 0.6 : 0.3, 0.32, 'triangle'); tone(t + d, f * 2, 0.2, 0.06); }); },
  nudge() { if (!ready()) return; const t = ctx.currentTime; tone(t, 1319, 0.3, 0.24, 'triangle'); tone(t + 0.16, 1319, 0.4, 0.2, 'triangle'); },
  // a pot pushed to someone = chips; YOUR win = chips + a cash-register ka-ching (owner)
  win(mine) {
    if (!ready()) return; const t = ctx.currentTime;
    for (let i = 0; i < (mine ? 14 : 8); i++) chip(t + i * r(0.03, 0.06));
    if (mine) {
      noise(t + 0.05, 0.12, 1800, 0.9, 0.35, 'bandpass', 900);                          // drawer
      [[0.2, 2093], [0.2, 2637], [0.32, 3136], [0.32, 2093]].forEach(([d, f]) => tone(t + d, f, 0.9, 0.22, 'triangle'));   // ka-ching
    }
  },
};
