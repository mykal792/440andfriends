// The press lab (src/pages/press-lab.astro): a reporter asks (ElevenLabs, through the Edge Function press-voice), he
// answers into the mic, and the two are joined into one clip. His answer is read once (lipsync.js) and the avatar mouths
// along as the clip plays (press-stage.js). The question's words go to ElevenLabs; his recording never leaves the page.
import { stage } from './press-stage.js';
import { lipSync, STEP } from './lipsync.js';
import { REST } from './press-mouths.js';
import { micOn, micOff } from './audio-mix.js';
import { currentMember, sb } from './supabase.js';

const $ = (id) => document.getElementById(id), MAX = 180;
const svg = document.querySelector('.pr-svg'), man = svg && stage(svg);
const mic = $('prMic'), play = $('prPlay'), say = $('prSay'), pos = $('prPos');
const tiles = [...document.querySelectorAll('[data-mouth]')];
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const rests = [...document.querySelectorAll('[data-rest]')]; let rest = REST.smile; // the face he wears before and after talking
const RATE = 44100, GAP = .55; // seconds between the question and the answer
const aud = new Audio(); let track = null, url = '', raf = 0;
let question = null, answer = null; // { x: samples, ... } each

const show = (n, l) => { man.say(n, l); tiles.forEach((b) => b.classList.toggle('on', +b.dataset.mouth === n)); };

(async () => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const me = local ? { is_commish: true } : await currentMember().catch(() => null);
  $('prMain').hidden = !(me?.is_commish && man); $('prGate').hidden = !$('prMain').hidden;
  if (man) show(rest, 0);
  if (!$('prMain').hidden) { document.title = 'Press conference | 440 & Friends'; voices(); }
  if (me) $('prGate').querySelector('a').hidden = true;
})();

// ---------- playing ----------
function paint() {
  const t = Math.min(aud.currentTime, track.dur);
  pos.value = Math.round(1000 * t / track.dur); pos.style.setProperty('--at', `${100 * t / track.dur}%`);
  $('prTime').textContent = `${clock(t)} / ${clock(track.dur)}`;
}
function loop() {
  if (aud.paused || !track) return;
  const f = Math.floor((aud.currentTime - track.at) / STEP), a = answer;
  $('prAsk').hidden = !(question && aud.currentTime < question.dur);
  if (track.talk && f >= a.from && f <= a.to) show(a.shapes[f], a.level[f]); else show(rest, 0);
  paint(); raf = requestAnimationFrame(loop);
}
aud.onplay = () => { play.textContent = 'Pause'; cancelAnimationFrame(raf); loop(); };
aud.onpause = aud.onended = () => { play.textContent = 'Play'; cancelAnimationFrame(raf); $('prAsk').hidden = true; if (track) { show(rest, 0); paint(); } };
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

const decode = async (bytes) => {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return (await new Off(1, 1, RATE).decodeAudioData(bytes)).getChannelData(0);
};
// brings a voice to a steady loudness, so the reporter and the phone's mic match
function level(x) {
  let peak = 0, sum = 0, n = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (const v of x) if (Math.abs(v) > peak * .1) { sum += v * v; n++; }
  const g = Math.min(8, .95 / (peak || 1), .2 / (Math.sqrt(sum / (n || 1)) || 1)); return x.map((v) => v * g);
}
// the clip that plays: the question, a breath, his answer (whichever of them there is). A plain WAV, since browser
// recordings often have no length and can't be scrubbed.
function load() {
  const at = question ? question.dur + (answer ? GAP : 0) : 0, from = Math.round(at * RATE);
  const x = new Float32Array(from + (answer?.x.length || 0)); if (question) x.set(question.x.subarray(0, x.length)); if (answer) x.set(answer.x, from);
  track = { at, dur: x.length / RATE, talk: !!answer };
  if (url) URL.revokeObjectURL(url);
  aud.src = url = URL.createObjectURL(wav(x, RATE)); play.hidden = $('prSeek').hidden = false; paint();
}
async function ready(blob) {
  busy = true; say.textContent = 'Getting the mouth ready…';
  try {
    const x = await decode(await blob.arrayBuffer());
    let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (x.length < .4 * RATE || peak < .004) { say.textContent = 'I didn’t hear anything. Tap the mic and try again.'; return; }
    answer = { x: level(x), ...lipSync(x, RATE) };
    // his first and last open mouths: outside them he wears the resting face
    const open = (n) => n !== 1; answer.from = Math.max(0, answer.shapes.findIndex(open) - 12); answer.to = Math.min(answer.shapes.length - 1, answer.shapes.findLastIndex(open) + 15);
    load(); say.textContent = 'Tap the mic to do it over.';
    aud.play().catch(() => {});
  } catch { say.textContent = 'That recording didn’t work. Tap the mic and try again.'; }
  finally { busy = false; }
}

// ---------- the reporter ----------
const q = $('prQ'), pick = $('prVoice'), hear = $('prHear'), note = (t) => { $('prVNote').textContent = t; $('prVNote').hidden = !t; };
async function ask(body) {
  const { data, error } = await sb.functions.invoke('press-voice', { body });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || 'The voice isn’t connected yet. You can still record an answer.');
}
async function voices() {
  try {
    const { voices: list } = await ask({ action: 'voices' });
    if (!list?.length) throw new Error('No voices in your ElevenLabs account yet.');
    pick.replaceChildren(...list.map((v) => new Option(v.about ? `${v.name} (${v.about})` : v.name, v.id)));
    let was = null; try { was = localStorage.getItem('pr-voice'); } catch {}
    if (list.some((v) => v.id === was)) pick.value = was;
    pick.disabled = hear.disabled = false;
  } catch (e) { pick.replaceChildren(new Option('No voice yet', '')); note(e.message); }
}
pick.onchange = () => { try { localStorage.setItem('pr-voice', pick.value); } catch {} };
hear.onclick = async () => {
  if (busy || rec?.state === 'recording') return;
  const text = q.value.trim(), id = `${pick.value}|${text}`; if (!text) { note('Write a question first.'); return; }
  aud.pause(); hush(); note('');
  const box = document.querySelector('.pr-stage'); if (box.getBoundingClientRect().top < 60) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); // see him while the reporter talks
  // the same question in the same voice is only bought once
  if (question?.id !== id) {
    // iPhone only lets a sound start from a tap, so the player is woken now, while the voice is on its way
    track = null; aud.src = wake; aud.play().catch(() => {});
    busy = true; hear.disabled = true; play.hidden = $('prSeek').hidden = true; say.textContent = 'The reporter is standing up…';
    try { const x = await decode(await (await ask({ action: 'say', text, voice: pick.value })).arrayBuffer()); question = { id, x: level(x), dur: x.length / RATE }; }
    catch (e) { note(e.message); if (question || answer) load(); say.textContent = 'Tap the mic and answer the question.'; return; }
    finally { busy = false; hear.disabled = false; }
  }
  answer = null; load(); say.textContent = 'Listen, then tap the mic and answer.';
  aud.play().catch(() => { say.textContent = 'Tap Play to hear the question, then tap the mic.'; });
};
function wav(x, rate) {
  const d = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([d], { type: 'audio/wav' });
}
const wake = URL.createObjectURL(wav(new Float32Array(2205), RATE)); // a blink of silence
