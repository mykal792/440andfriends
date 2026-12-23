// The press lab's recorder and player (src/pages/press-lab.astro). Record > the clip is read once (lipsync.js) > it plays
// through an <audio> element while the avatar mouths along (press-stage.js). Nothing leaves the page.
import { stage } from './press-stage.js';
import { lipSync, STEP } from './lipsync.js';
import { REST } from './press-mouths.js';
import { micOn, micOff } from './audio-mix.js';
import { currentMember } from './supabase.js';

const $ = (id) => document.getElementById(id), MAX = 180;
const svg = document.querySelector('.pr-svg'), man = svg && stage(svg);
const mic = $('prMic'), play = $('prPlay'), say = $('prSay'), pos = $('prPos');
const tiles = [...document.querySelectorAll('[data-mouth]')];
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const rests = [...document.querySelectorAll('[data-rest]')]; let rest = REST.smile; // the face he wears before and after talking
const aud = new Audio(); let track = null, url = '', raf = 0;

const show = (n, l) => { man.say(n, l); tiles.forEach((b) => b.classList.toggle('on', +b.dataset.mouth === n)); };

(async () => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const me = local ? { is_commish: true } : await currentMember().catch(() => null);
  $('prMain').hidden = !(me?.is_commish && man); $('prGate').hidden = !$('prMain').hidden;
  if (man) show(rest, 0);
  if (me) $('prGate').querySelector('a').hidden = true;
})();

// ---------- playing ----------
function paint() {
  const t = Math.min(aud.currentTime, track.dur);
  pos.value = Math.round(1000 * t / track.dur); pos.style.setProperty('--at', `${100 * t / track.dur}%`);
  $('prTime').textContent = `${clock(t)} / ${clock(track.dur)}`;
}
function loop() {
  if (aud.paused) return;
  const f = Math.min(track.shapes.length - 1, Math.floor(aud.currentTime / STEP));
  show(f < track.from || f > track.to ? rest : track.shapes[f], track.level[f]); paint(); raf = requestAnimationFrame(loop);
}
aud.onplay = () => { play.textContent = 'Pause'; cancelAnimationFrame(raf); loop(); };
aud.onpause = aud.onended = () => { play.textContent = 'Play'; cancelAnimationFrame(raf); show(rest, 0); if (track) paint(); };
play.onclick = () => { if (aud.paused) { hush(); aud.play().catch(() => { say.textContent = 'Could not play that. Try recording again.'; }); } else aud.pause(); };
pos.oninput = () => { if (track) { aud.currentTime = pos.value / 1000 * track.dur; paint(); } };
rests.forEach((b) => b.onclick = () => {
  rest = +b.dataset.rest; rests.forEach((r) => { r.classList.toggle('on', r === b); r.setAttribute('aria-pressed', r === b); });
  if (aud.paused) show(rest, 0);
});
tiles.forEach((b) => b.onclick = () => { aud.pause(); show(+b.dataset.mouth, 0); });

// a team song, the radio or the podcast steps aside
const hush = () => { try { const s = window.S4Song.state(); if (s.playing) window.S4Song.toggle(s.who); } catch {} };

// ---------- recording ----------
let rec = null, stream = null, ctx = null, tick = 0, meter = 0, busy = false;
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
function letGo() {
  clearInterval(tick); cancelAnimationFrame(meter); $('prRing').style.transform = '';
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; micOff(); }
  ctx?.close?.().catch(() => {}); ctx = null;
  mic.classList.remove('on'); mic.setAttribute('aria-label', 'Record again'); $('prRec').hidden = true;
}
mic.onclick = async () => {
  if (busy) return;
  if (rec?.state === 'recording') { rec.stop(); return; }
  if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { say.textContent = 'This browser can’t record. Try Safari or Chrome.'; return; }
  busy = true; aud.pause(); hush(); micOn();
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    micOff(); busy = false;
    say.textContent = e?.name === 'NotFoundError' ? 'No microphone found on this device.' : 'The microphone is blocked. Allow it for this site in your browser’s settings, then tap the mic again.'; return;
  }
  try {
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)), chunks = [];
    rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => { const kind = rec.mimeType || type || 'audio/webm'; letGo(); ready(new Blob(chunks, { type: kind })); };
    rec.start(250);
  } catch { letGo(); busy = false; say.textContent = 'Recording didn’t start. Try again.'; return; }
  busy = false; play.hidden = $('prSeek').hidden = true; show(rest, 0);
  const t0 = Date.now(); $('prRecT').textContent = '0:00'; $('prRec').hidden = false;
  mic.classList.add('on'); mic.setAttribute('aria-label', 'Stop recording'); say.textContent = 'You’re live. Tap to stop.';
  tick = setInterval(() => { const s = (Date.now() - t0) / 1000; $('prRecT').textContent = clock(s); if (s >= MAX && rec.state === 'recording') rec.stop(); }, 200);
  // the ring round the mic swells with his voice, so he can see it hears him
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an);
    const b = new Uint8Array(an.fftSize); let l = 0;
    const go = () => { an.getByteTimeDomainData(b); let m = 0; for (const v of b) m = Math.max(m, Math.abs(v - 128)); l += (Math.min(1, m / 50) - l) * .3; $('prRing').style.transform = `scale(${(1 + l * .32).toFixed(3)})`; meter = requestAnimationFrame(go); };
    go();
  } catch {}
};
addEventListener('pagehide', () => { if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); } letGo(); aud.pause(); });

async function ready(blob) {
  busy = true; say.textContent = 'Getting the mouth ready…';
  try {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const buf = await new Off(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    const x = buf.getChannelData(0); let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (buf.duration < .4 || peak < .004) { say.textContent = 'I didn’t hear anything. Tap the mic and try again.'; return; }
    track = lipSync(x, buf.sampleRate);
    // his first and last open mouths: outside them he wears the resting face
    const open = (n) => n !== 1; track.from = track.shapes.findIndex(open) - 12; track.to = track.shapes.findLastIndex(open) + 15;
    // played as a plain WAV, brought up to full volume: browser recordings often have no length and can't be scrubbed
    if (url) URL.revokeObjectURL(url);
    aud.src = url = URL.createObjectURL(wav(x, buf.sampleRate, Math.min(6, .9 / peak)));
    play.hidden = $('prSeek').hidden = false; say.textContent = 'Tap the mic to do it over.'; paint();
    aud.play().catch(() => {});
  } catch { say.textContent = 'That recording didn’t work. Tap the mic and try again.'; }
  finally { busy = false; }
}
function wav(x, rate, gain) {
  const d = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * gain)) * 32767, true);
  return new Blob([d], { type: 'audio/wav' });
}
