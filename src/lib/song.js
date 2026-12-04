// The site's team-song player (window.S4Song). One player for the whole site, so the
// song can later keep going from page to page. Profiles call it; nothing else does yet.
//
// Fast start: a profile calls preload(key) on arrival, which downloads that song's
// 12-second intro (440-data docs/songs/intro/<key>.m4a, ~190 KB). A tap plays the
// intro at once while the full song (docs/songs/fast/<key>.m4a) starts loading,
// silently, in the same tap. When the full song has caught up, it takes over from the
// exact spot and the intro stops. Both files come from make_song_files.py in 440-data
// (same encode, so they line up; any "start" offset and fade-in are baked in).
//
//   S4Song.preload(key)        fetch the intro (and the song's length)
//   S4Song.toggle(key)         play / pause that song (call it inside the tap)
//   S4Song.on(fn)              fn({who, playing, t, dur}) on every change, and ~10x a second while playing
//   S4Song.seek(key, t)        jump to t seconds (drag the football)
//   S4Song.state()             the same object, now
import { DATA_URL } from '../data/pages.js';

const S = 'songs/';
const full = new Audio(), intro = new Audio();
full.preload = 'metadata'; intro.preload = 'auto';
let INDEX = null;
const index = () => (INDEX = INDEX || fetch(DATA_URL + S + 'fast/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
const introUrl = {};          // key -> blob: URL once downloaded
const introGet = {};          // key -> the download in flight
let who = null, playing = false, mode = null, dur = 0, raf = 0, handing = false;
const fns = new Set();

function state() {
  const t = mode === 'intro' ? intro.currentTime : full.currentTime;
  return { who, playing, t: t || 0, dur: dur || full.duration || 0 };
}
function emit() { const s = state(); fns.forEach((f) => { try { f(s); } catch (e) {} }); }
function tick() { cancelAnimationFrame(raf); let last = 0; const go = (now) => { if (!playing) return; if (now - last > 90) { last = now; emit(); } raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); }

function preload(k) {
  if (!k) return;
  index().then((ix) => { if (k === who || !who) dur = ix[k]?.dur || dur; });
  if (!introGet[k]) {
    introGet[k] = fetch(DATA_URL + S + 'intro/' + k + '.m4a').then((r) => (r.ok ? r.blob() : null))
      .then((b) => { if (b) { introUrl[k] = URL.createObjectURL(b); if (!who || who === k) { intro.src = introUrl[k]; intro.load(); } } })
      .catch(() => {});
  }
  // the full song: just its header, so the first tap can stream straight away
  if (!who && full.dataset.k !== k) { full.src = DATA_URL + S + 'fast/' + k + '.m4a'; full.dataset.k = k; }
}

// the full song is playing (muted) next to the intro: line it up, then swap
function handOver() {
  if (mode !== 'intro' || handing) return;
  handing = true;
  const lead = 0.25;                                     // give the seek a moment
  full.pause();
  const target = intro.ended ? intro.duration : intro.currentTime + lead;
  const go = () => {
    if (mode !== 'intro' || !playing) { handing = false; return; }
    // the jump didn't land (that part of the song isn't loaded yet): keep the intro
    // going and try again shortly. Once the intro is over, carry on from wherever.
    if (Math.abs(full.currentTime - target) > 0.3 && !intro.ended) {
      handing = false; setTimeout(() => { if (mode === 'intro' && playing) handOver(); }, 500); return;
    }
    if (!intro.ended && intro.currentTime < full.currentTime - 0.012) { requestAnimationFrame(go); return; }
    full.muted = false;
    full.play().catch(() => {});
    intro.pause(); mode = 'full'; handing = false; emit();
  };
  full.addEventListener('seeked', () => requestAnimationFrame(go), { once: true });
  try { full.currentTime = target; } catch (e) { handing = false; }
}
full.addEventListener('playing', () => { if (mode === 'intro') handOver(); });
intro.addEventListener('ended', () => {
  if (mode !== 'intro') return;
  if (full.readyState >= 3) { handing = false; handOver(); }
  else { full.muted = false; mode = 'full'; full.currentTime = intro.duration; full.play().catch(() => {}); }  // network slow: it starts when it can
});
full.addEventListener('ended', () => { playing = false; mode = null; try { full.currentTime = 0; } catch (e) {} emit(); });
full.addEventListener('pause', () => { if (mode === 'full' && playing && !handing) { playing = false; emit(); } });  // paused from the lock screen etc.
full.addEventListener('play', () => { if (mode === 'full' && !playing) { playing = true; emit(); tick(); } });
full.addEventListener('loadedmetadata', () => { if (isFinite(full.duration)) { dur = full.duration; emit(); } });

function start(k) {
  const fresh = who !== k;
  if (fresh) {
    full.pause(); intro.pause();
    who = k; mode = null; dur = 0;
    index().then((ix) => { if (who === k && !dur) { dur = ix[k]?.dur || 0; emit(); } });
  }
  const src = DATA_URL + S + 'fast/' + k + '.m4a';
  if (full.dataset.k !== k) { full.src = src; full.dataset.k = k; }
  playing = true;
  if (mode === 'full') { full.muted = false; full.play().catch(() => stop()); emit(); tick(); return; }
  if (introUrl[k] && (mode === 'intro' || full.currentTime < 0.5)) {
    if (!intro.src.startsWith('blob:') || intro.src !== introUrl[k]) intro.src = introUrl[k];
    if (mode !== 'intro') intro.currentTime = 0;
    mode = 'intro';
    intro.play().catch(() => {});
    full.muted = true;                                   // starts in the same tap so the phone allows it later
    full.play().then(() => { if (full.readyState >= 3) handOver(); }).catch(() => {});
  } else {
    mode = 'full'; full.muted = false;
    full.play().catch(() => stop());
  }
  emit(); tick();
}
function stop() { playing = false; full.pause(); intro.pause(); emit(); }
// jump to t seconds (the progress bar's football was dragged there). Playing or paused,
// it moves to the full song at that spot; if it was playing it keeps going from there.
function seek(k, t) {
  if (who !== k || !isFinite(t)) return;
  if (mode !== 'full') { intro.pause(); handing = false; mode = 'full'; }
  full.muted = false;
  try { full.currentTime = Math.max(0, t); } catch (e) {}
  if (playing && full.paused) full.play().catch(() => {});
  emit();
}
function toggle(k) { if (who === k && playing) stop(); else start(k); }

window.S4Song = { _dbg: () => ({ mode, fullT: full.currentTime, introT: intro.currentTime, fullMuted: full.muted, fullPaused: full.paused, introPaused: intro.paused }), preload, toggle, seek, on: (f) => { fns.add(f); f(state()); return () => fns.delete(f); }, state };
