// Table sounds for /poker/, made on the spot with Web Audio (no sound files): card snaps for the deal and
// the board, chip clicks for bets, two knocks for a check, a swoosh for a fold, a soft chime when it's
// your turn and a chip shower for a win. Off/on is kept per device (localStorage 'pk-sound', on by default).
let ctx = null, master = null, noiseBuf = null;
export let on = (() => { try { return localStorage.getItem('pk-sound') !== '0'; } catch (e) { return true; } })();
export function setOn(v) { on = v; try { localStorage.setItem('pk-sound', v ? '1' : '0'); } catch (e) {} if (v) wake(); }

function wake() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
// browsers only allow sound after a tap: wake on the first one
addEventListener('pointerdown', () => { if (on) wake(); }, { once: true, capture: true });

const ready = () => on && ctx && ctx.state === 'running';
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
function chip(t) { tone(t, r(3600, 4400), 0.045, 0.16, 'triangle'); tone(t + 0.004, r(5200, 6200), 0.03, 0.08); noise(t, 0.03, 5000, 2, 0.12); }

export const play = {
  card(n = 1, gap = 0.07) { if (!ready()) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) snap(t + i * gap); },
  board(n) { this.card(n, 0.11); },
  deal(players) { this.card(Math.min(6, players * 2), 0.06); },
  chips(n = 3) { if (!ready()) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) chip(t + i * r(0.035, 0.06)); },
  check() { if (!ready()) return; const t = ctx.currentTime; for (const d of [0, 0.13]) { tone(t + d, 150, 0.09, 0.5, 'sine', 70); noise(t + d, 0.04, 400, 1, 0.25, 'lowpass'); } },
  fold() { if (!ready()) return; noise(ctx.currentTime, 0.22, 2400, 0.7, 0.22, 'bandpass', 500); },
  // your turn (owner Dec 2026: easy to miss): a bright three-note chime; nudge = the soft reminder while you still haven't moved
  turn() { if (!ready()) return; const t = ctx.currentTime; [[0, 784], [0.13, 988], [0.26, 1319]].forEach(([d, f], i) => { tone(t + d, f, i === 2 ? 0.6 : 0.3, 0.32, 'triangle'); tone(t + d, f * 2, 0.2, 0.06); }); },
  nudge() { if (!ready()) return; const t = ctx.currentTime; tone(t, 1319, 0.3, 0.24, 'triangle'); tone(t + 0.16, 1319, 0.4, 0.2, 'triangle'); },
  win(big) {
    if (!ready()) return; const t = ctx.currentTime;
    for (let i = 0; i < (big ? 14 : 7); i++) chip(t + i * r(0.03, 0.07));
    if (big) [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.1 + i * 0.09, f, 0.5, 0.13));
  },
};
