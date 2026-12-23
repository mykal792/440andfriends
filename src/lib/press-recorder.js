// Records one answer from the mic. start() asks for the mic; stop() ends it; done(blob) gets the recording.
//   on = { tick(seconds), loud(0-1), done(blob), fail(words) }
import { micOn, micOff } from './audio-mix.js';
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];

export function recorder(max, on) {
  let rec = null, stream = null, ctx = null, tick = 0, meter = 0, busy = false;
  function letGo() {
    clearInterval(tick); cancelAnimationFrame(meter); on.loud(0);
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; micOff(); }
    ctx?.close?.().catch(() => {}); ctx = null;
  }
  const live = () => rec?.state === 'recording';
  async function start() {
    if (busy || live()) return false;
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { on.fail('This browser can’t record. Try Safari or Chrome.'); return false; }
    busy = true; micOn();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) {
      micOff(); busy = false;
      on.fail(e?.name === 'NotFoundError' ? 'No microphone found on this device.' : 'The microphone is blocked. Allow it for this site in your browser’s settings, then tap the mic again.'); return false;
    }
    try {
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)), chunks = [];
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { const kind = rec.mimeType || type || 'audio/webm'; letGo(); on.done(new Blob(chunks, { type: kind })); };
      rec.start(250);
    } catch { letGo(); busy = false; on.fail('Recording didn’t start. Try again.'); return false; }
    busy = false;
    const t0 = Date.now(); on.tick(0);
    tick = setInterval(() => { const s = (Date.now() - t0) / 1000; on.tick(Math.min(s, max)); if (s >= max) stop(); }, 100);
    // how loud he is right now, so the ring round the mic can show it hears him
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
      const b = new Uint8Array(an.fftSize); let l = 0;
      const go = () => { an.getByteTimeDomainData(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v - 128)); l += (Math.min(1, m / 50) - l) * .3; on.loud(l); meter = requestAnimationFrame(go); };
      go();
    } catch {}
    return true;
  }
  const stop = () => { if (live()) rec.stop(); };
  addEventListener('pagehide', () => { if (live()) { rec.onstop = null; rec.stop(); } letGo(); });
  return { start, stop, get live() { return live(); }, get busy() { return busy; } };
}
