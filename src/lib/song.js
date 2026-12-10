// The site's team-song player (window.S4Song). One player for the whole site: it keeps
// going from page to page (src/lib/song-player.js: the mini player + keep-playing frame).
// Profiles start songs; a team song tapped anywhere takes over the player.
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
//   S4Song.cue(key, t, dur)    set a song up paused at t (the mini player, after a page change)
//   S4Song.close()             stop and forget the song (the mini player's X)
import { DATA_URL } from '../data/pages.js';

const S = 'songs/';
const full = new Audio(), intro = new Audio();
full.preload = 'metadata'; intro.preload = 'auto';
// Quiet without muting where the browser allows it: Chrome shuts the sound output of a
// muted (or volume 0) element, and opening it again stalls both songs for ~0.05 s (the
// skip). A whisper (0.0001) keeps it open. iPhones and iPads don't let pages set the
// volume, so there it has to be mute.
const canVol = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch (e) { return false; } })();
const hush = (a, on) => { if (canVol) { a.muted = false; a.volume = on ? 0.0001 : 1; } else a.muted = on; };
let INDEX = null;
const index = () => (INDEX = INDEX || fetch(DATA_URL + S + 'fast/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
const introUrl = {};          // key -> blob: URL once downloaded
const introGet = {};          // key -> the download in flight
let who = null, playing = false, mode = null, dur = 0, raf = 0, pendingT = null;
const fns = new Set();

function state() {
  const t = pendingT != null ? pendingT : mode === 'intro' ? intro.currentTime : full.currentTime;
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

// The full song plays MUTED next to the intro from the first tap. A loop nudges its speed
// until the two are lined up to a few milliseconds, then only the mute flips: full on,
// intro off. Nothing is paused or restarted at the hand-over, so there's no gap (the old
// pause-seek-play swap left a short silence while the full song spun back up).
let syncId = 0;
function sync() {
  const id = ++syncId; let lastSeek = -1e9, steady = 0;
  const step = () => {
    if (id !== syncId || mode !== 'intro' || !playing) { full.playbackRate = 1; return; }
    if (intro.ended) { swap(); return; }
    if (!full.paused && !full.seeking && full.readyState >= 3) {
      const e = full.currentTime - intro.currentTime, now = performance.now();
      if (Math.abs(e) <= 0.015) {
        // lined up: back to normal speed, and swap once it has run steady for a moment (a speed
        // change makes the browser re-start its sound output, a short stall we must not hear)
        if (full.playbackRate !== 1) { full.playbackRate = 1; steady = now; }
        if (now - steady > 250 && ahead() > 3) { swap(); return; }
      } else if (Math.abs(e) > 0.4) {                    // far off (still loading): jump near, then fine-tune
        if (now - lastSeek > 800) { lastSeek = now; full.playbackRate = 1; steady = now; try { full.currentTime = intro.currentTime + 0.1; } catch (x) {} }
      } else { full.playbackRate = Math.min(1.5, Math.max(0.5, 1 - e * 2.5)); steady = now; }
    }
    setTimeout(step, 25);
  };
  step();
}
function ahead() {
  const b = full.buffered, t = full.currentTime;
  for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.05 && b.end(i) > t) return (b.end(i) >= (full.duration || 1e9) - 0.1 ? 99 : b.end(i) - t);
  return 0;
}
function swap() {
  syncId++; full.playbackRate = 1; mode = 'full';
  if (intro.ended && (full.paused || full.currentTime < intro.duration - 0.5)) {
    // the full song never caught up (slow network): carry on from the intro's end when it can
    try { full.currentTime = intro.duration; } catch (x) {}
  }
  hush(full, false); hush(intro, true);
  if (full.paused) full.play().catch(() => {});
  setTimeout(() => { if (mode === 'full') intro.pause(); hush(intro, false); }, 150);
  emit();
}
intro.addEventListener('ended', () => { if (mode === 'intro') swap(); });
full.addEventListener('ended', () => { playing = false; mode = null; try { full.currentTime = 0; } catch (e) {} emit(); });
full.addEventListener('pause', () => { if (mode === 'full' && playing) { playing = false; emit(); } });  // paused from the lock screen etc.
full.addEventListener('play', () => { if (mode === 'full' && !playing) { playing = true; emit(); tick(); } });
full.addEventListener('loadedmetadata', () => {
  if (pendingT != null) { try { full.currentTime = pendingT; } catch (x) {} pendingT = null; }
  if (isFinite(full.duration)) { dur = full.duration; emit(); }
});

function start(k) {
  const fresh = who !== k;
  if (fresh) {
    full.pause(); intro.pause(); syncId++; full.playbackRate = 1; pendingT = null;
    who = k; mode = null; dur = 0;
    index().then((ix) => { if (who === k && !dur) { dur = ix[k]?.dur || 0; emit(); } });
  }
  const src = DATA_URL + S + 'fast/' + k + '.m4a';
  if (full.dataset.k !== k) { full.src = src; full.dataset.k = k; }
  playing = true;
  if (mode === 'full') { hush(full, false); full.play().catch(() => stop()); emit(); tick(); return; }
  if (introUrl[k] && (mode === 'intro' || full.currentTime < 0.5)) {
    if (!intro.src.startsWith('blob:') || intro.src !== introUrl[k]) intro.src = introUrl[k];
    if (mode !== 'intro') intro.currentTime = 0;
    mode = 'intro'; hush(intro, false);
    intro.play().catch(() => {});
    hush(full, true);                                   // starts in the same tap so the phone allows it later
    full.play().catch(() => {});
    sync();
  } else {
    mode = 'full'; hush(full, false);
    full.play().catch(() => stop());
  }
  emit(); tick();
}
function stop() { playing = false; full.pause(); intro.pause(); emit(); }
// jump to t seconds (the progress bar's football was dragged there). Playing or paused,
// it moves to the full song at that spot; if it was playing it keeps going from there.
function seek(k, t) {
  if (who !== k || !isFinite(t)) return;
  if (mode !== 'full') { intro.pause(); syncId++; full.playbackRate = 1; mode = 'full'; }
  pendingT = null;
  hush(full, false);
  try { full.currentTime = Math.max(0, t); } catch (e) {}
  if (playing && full.paused) full.play().catch(() => {});
  emit();
}
function toggle(k) { if (who === k && playing) stop(); else start(k); }
// a song that was paused on the last page: set it up at t, paused, so play carries on there
function cue(k, t, d) {
  if (!k || who) return;
  who = k; mode = 'full'; playing = false; dur = d || 0; pendingT = Math.max(0, t || 0);
  full.src = DATA_URL + S + 'fast/' + k + '.m4a'; full.dataset.k = k;
  index().then((ix) => { if (who === k && !dur) { dur = ix[k]?.dur || 0; emit(); } });
  emit();
}
// the mini player's X: stop and forget the song
function close() { stop(); syncId++; who = null; mode = null; dur = 0; pendingT = null; emit(); }

const local = { _dbg: () => ({ mode, fullT: full.currentTime, introT: intro.currentTime, rate: full.playbackRate, rs: full.readyState, seeking: full.seeking, fullMuted: full.muted || full.volume < 0.01, fullPaused: full.paused, introPaused: intro.paused }), preload, toggle, seek, cue, close, on: (f) => { fns.add(f); f(state()); return () => fns.delete(f); }, state };

// A page shown inside the site's keep-playing frame (src/lib/song-player.js) uses the
// player of the page around it, so the song carries on when this page is left. Its
// listeners are dropped when the page goes.
function outer() {
  try { const P = window.parent !== window && window.parent.S4Shell && window.parent.S4Song; return P || null; } catch (e) { return null; }
}
const P = outer();
window.S4Song = window.S4Song || (P ? { ...P, on: (f) => { const off = P.on(f); addEventListener('pagehide', off); return off; } } : local);
