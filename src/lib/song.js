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
//   S4Song.cue(key, t, dur, track)  set a song up paused at t (the mini player, after a page change)
//   S4Song.track()             the song now loaded ({id, title, artist, ...}) or null
//   S4Song.titleFor(key)       Promise: "Title · Artist" of the song that team's button plays next
//   S4Song.refresh()           re-read the team songs (after Settings changes them)
//
// Team songs (migration 030, Settings > Team songs): each team keeps up to 3 songs in Supabase
// `team_songs`; the starred one plays, or a random one when the team set shuffle. 'site:<key>'
// = the song on the 440-data site (fast start with the intro, below); others are files in the
// 'team-songs' bucket or a full Cloudflare R2 url (440-songs), played from their start point (start_s). Times the player reports are
// counted from that start point. No list (Supabase down) = the 440-data song, as before.
//   S4Song.close()             stop and forget the song (the mini player's X)
//   S4Song.play({id, who, url, title, artist, start, dur})   play any song file under a member's name (the
//                              Champions page's "Let's party" song the commish picks); toggle(who) pauses it
//
// 440 Radio: every team's songs (all of them, up to 3 a team) shuffled into one queue, no
// repeats until all have played, never the same team twice in a row. A song that ends starts
// the next. Tapping another team's song button leaves the radio.
//   S4Song.radio()             start the radio, or play / pause it when it's on
//   S4Song.next()              skip to the next song on the radio
//   state().radio              true while the radio is on
//
// The Podcast shares the player (src/lib/podcast.js), so an episode keeps going from page to page too:
//   S4Song.pod({id, title, num, season, url, start, dur, rate, member})   load and play an episode (inside the tap)
//   S4Song.toggle('pod')       play / pause it; seek('pod', t), skip(s), rate(r) as usual
//   state().pod                {id, title, num, season, rate} while an episode is loaded (who = 'pod')
// A signed-in listener's place is saved to podcast_listens every 15 s, on pause and at the end, here
// (not on the podcast page), so it is kept while they browse other pages.
import './audio-mix.js';   // a song takes over from other apps' sound; sound effects don't
import { DATA_URL } from '../data/pages.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

const S = 'songs/';
const full = new Audio(), intro = new Audio();
full.preload = 'auto'; intro.preload = 'auto';
// Quiet without muting where the browser allows it: Chrome shuts the sound output of a
// muted (or volume 0) element, and opening it again stalls both songs for ~0.05 s (the
// skip). A whisper (0.0001) keeps it open. iPhones and iPads don't let pages set the
// volume, so there it has to be mute.
// (iPadOS can read back a volume it then ignores, so the full song played out loud next to the intro,
// a split second apart: the echo on long songs. Any iPhone / iPad (incl. iPad "desktop" Safari) mutes.)
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canVol = !iOS && (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch (e) { return false; } })();
const hush = (a, on) => { if (canVol) { a.muted = false; a.volume = on ? 0.0001 : 1; } else a.muted = on; };
let INDEX = null;
const index = () => (INDEX = INDEX || fetch(DATA_URL + S + 'fast/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
const introUrl = {};          // key -> blob: URL once downloaded
const introGet = {};          // key -> the download in flight
let who = null, playing = false, mode = null, dur = 0, raf = 0, pendingT = null, trk = null;
let radio = null;               // { q: [track], i } while 440 Radio is on
const fns = new Set();

// ---- the teams' songs ----
const siteTrack = (k) => ({ id: 'site:' + k, who: k, site: true, url: DATA_URL + S + 'fast/' + k + '.m4a', start: 0, dur: 0, title: '', artist: '' });
const fileUrl = (path) => /^https?:\/\//.test(path) ? path : SUPABASE_URL + '/storage/v1/object/public/team-songs/' + path.split('/').map(encodeURIComponent).join('/');
let LIB = null, lib = {};                                // lib: key -> { songs: [track], shuffle }
const next = {};                                         // key -> the track that team's button plays next
function load() {
  const get = (q) => fetch(SUPABASE_URL + '/rest/v1/' + q, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  LIB = Promise.all([get('team_songs?select=id,member_key,path,title,artist,start_s,dur,starred,created_at&order=created_at'), get('team_song_prefs?select=member_key,shuffle')])
    .then(([rows, prefs]) => {
      const out = {};
      rows.forEach((r) => {
        const t = r.path.startsWith('site:') ? siteTrack(r.member_key) : { id: r.id, who: r.member_key, site: false, url: fileUrl(r.path), start: +r.start_s || 0, dur: +r.dur || 0 };
        Object.assign(t, { id: r.id, title: r.title || '', artist: r.artist || '', starred: !!r.starred });
        (out[r.member_key] = out[r.member_key] || { songs: [], shuffle: false }).songs.push(t);
      });
      prefs.forEach((p) => { if (out[p.member_key]) out[p.member_key].shuffle = !!p.shuffle; });
      lib = out; for (const k in next) delete next[k];
      return out;
    }).catch(() => lib);
  return LIB;
}
const ready = () => LIB || load();
// the song a team's button plays: the starred one, or with shuffle a random one (not the one just heard)
function pick(k) {
  if (next[k]) return next[k];
  const L = lib[k];
  if (!L || !L.songs.length) return (next[k] = siteTrack(k));
  let t;
  if (L.shuffle && L.songs.length > 1) { const pool = L.songs.filter((x) => !trk || x.id !== trk.id); t = pool[Math.floor(Math.random() * pool.length)]; }
  else t = L.songs.find((x) => x.starred) || L.songs[0];
  return (next[k] = t);
}
const nameOf = (t) => (t && t.title ? t.title + (t.artist ? '  ·  ' + t.artist : '') : '');
const off = () => (trk && !trk.site ? trk.start : 0);

function state() {
  const pod = trk && trk.pod ? { id: trk.epId, title: trk.title, num: trk.num, season: trk.season, rate: full.playbackRate || 1 } : null;
  const raw = pendingT != null ? pendingT : mode === 'intro' ? intro.currentTime : full.currentTime;
  const d = (trk && !trk.site && trk.dur) || dur || full.duration || 0;
  return { who, playing, radio: !!radio, pod, t: Math.max(0, (raw || 0) - off()), dur: Math.max(0, d - off()) };
}
function emit() { const s = state(); fns.forEach((f) => { try { f(s); } catch (e) {} }); }
function tick() { cancelAnimationFrame(raf); let last = 0; const go = (now) => { if (!playing) return; if (now - last > 90) { last = now; emit(); } raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); }

function preload(k) {
  if (!k) return;
  ready().then(() => {
    const t = pick(k);
    if (!t.site) { if (!who && full.dataset.k !== t.id) { full.src = t.url; full.dataset.k = t.id; } return; }
    index().then((ix) => { if (k === who || !who) dur = ix[k]?.dur || dur; });
    if (!introGet[k]) {
      introGet[k] = fetch(DATA_URL + S + 'intro/' + k + '.m4a').then((r) => (r.ok ? r.blob() : null))
        .then((b) => { if (b) { introUrl[k] = URL.createObjectURL(b); if (!who || who === k) { intro.src = introUrl[k]; intro.load(); } } })
        .catch(() => {});
    }
    // the full song: just its header, so the first tap can stream straight away
    if (!who && full.dataset.k !== t.id) { full.src = t.url; full.dataset.k = t.id; }
  });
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
        if (now - steady > 250 && ahead() > 3 && (full.src.startsWith('blob:') || late())) { swap(); return; }
      } else if (Math.abs(e) > 0.4) {                    // far off (still loading): jump near, then fine-tune
        if (now - lastSeek > 800) { lastSeek = now; full.playbackRate = 1; steady = now; try { full.currentTime = intro.currentTime + 0.1; } catch (x) {} }
      } else { full.playbackRate = Math.min(1.5, Math.max(0.5, 1 - e * 2.5)); steady = now; }
    }
    setTimeout(step, 25);
  };
  step();
}
// hand over only once the full player is on the downloaded song, unless the intro is nearly done
const late = () => intro.currentTime > (intro.duration || 12) - 2.5;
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
full.addEventListener('ended', () => {
  if (trk && trk.pod) { podSave(true, true); playing = false; mode = null; emit(); return; }
  if (radio) { advance(false); return; }
  playing = false; mode = null; try { full.currentTime = 0; } catch (e) {} emit();
});
// a radio song that won't load: skip it (three in a row = stop, the network is down)
let fails = 0;
full.addEventListener('error', () => { if (!radio || !playing || mode !== 'full') return; if (++fails >= 3) { fails = 0; stop(); return; } setTimeout(() => radio && advance(false), 600); });
full.addEventListener('playing', () => { fails = 0; });
full.addEventListener('pause', () => { if (mode === 'full' && playing) { playing = false; emit(); } podSave(true); });  // paused from the lock screen etc.
full.addEventListener('play', () => { if (mode === 'full' && !playing) { playing = true; emit(); tick(); } });
full.addEventListener('loadedmetadata', () => {
  if (pendingT != null) { try { full.currentTime = pendingT; } catch (x) {} pendingT = null; }
  if (isFinite(full.duration)) { dur = full.duration; emit(); }
});

function load1(t) {
  if (trk && trk.pod) podSave(true);
  full.defaultPlaybackRate = 1;
  full.pause(); intro.pause(); syncId++; full.playbackRate = 1; pendingT = null;
  trk = t; who = t.who; mode = null; dur = 0;
  const k = t.who;
  if (t.site) index().then((ix) => { if (who === k && !dur) { dur = ix[k]?.dur || 0; emit(); } });
  meta();
}
function start(k, quick = true) {
  // a new song: another team, or this team's song had finished (shuffle picks again)
  const fresh = who !== k || mode === null;
  if (fresh) { radio = null; const t = pick(k); delete next[k]; load1(t); }
  play1(fresh, quick);
}
// play the loaded song. quick = a tap started it, so the fast-start intro may be used (a song
// the radio starts on its own uses the full song only: phones may refuse a second element then)
function play1(fresh, quick) {
  const k = who;
  if (full.dataset.k !== trk.id) { full.src = whole[trk.id] || trk.url; full.dataset.k = trk.id; }
  playing = true;
  if (mode === 'full') { hush(full, false); full.play().catch(() => stop()); emit(); tick(); return; }
  if (quick && trk.site && introUrl[k] && (mode === 'intro' || !whole[trk.id]) && (mode === 'intro' || full.currentTime < 0.5)) {
    if (!intro.src.startsWith('blob:') || intro.src !== introUrl[k]) intro.src = introUrl[k];
    if (mode !== 'intro') intro.currentTime = 0;
    mode = 'intro'; hush(intro, false);
    intro.play().catch(() => {});
    hush(full, true);                                   // starts in the same tap so the phone allows it later
    full.play().catch(() => {});
    sync();
    grab(trk);
  } else {
    mode = 'full'; hush(full, false); hush(intro, false);
    if (fresh && off()) { if (full.readyState >= 1) { try { full.currentTime = off(); } catch (e) {} } else pendingT = off(); }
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
  try { full.currentTime = Math.max(0, t) + off(); } catch (e) {}
  if (playing && full.paused) full.play().catch(() => {});
  emit();
}
function toggle(k) {
  if (k === 'pod') { if (!trk || !trk.pod) return; if (playing) stop(); else { const r = trk.rate || 1; play1(false, false); full.playbackRate = r; } return; }
  if (who === k && playing) stop(); else start(k);
}
// a song that was paused on the last page: set it up at t, paused, so play carries on there
function cue(k, t, d, track, rad) {
  if (!k || who) return;
  radio = rad && Array.isArray(rad.q) && rad.q.length ? { q: rad.q, i: Math.max(0, rad.i | 0) } : null;
  trk = track && track.url ? track : siteTrack(k);
  who = k; mode = 'full'; playing = false; dur = d || 0; pendingT = Math.max(0, t || 0) + off();
  full.src = trk.url; full.dataset.k = trk.id;
  if (trk.site) index().then((ix) => { if (who === k && !dur) { dur = ix[k]?.dur || 0; emit(); } });
  meta(); emit();
}
// any song file, shown under a member's face (the Champions page's party song)
function playTrack(t) {
  if (!t || !t.url || !t.who) return;
  if (trk && trk.id === t.id && who === t.who) { toggle(t.who); return; }
  radio = null;
  load1({ id: t.id || 'url:' + t.url, who: t.who, site: false, url: t.url, start: +t.start || 0, dur: +t.dur || 0, title: t.title || '', artist: t.artist || '' });
  play1(true, false);
}
// the mini player's X: stop and forget the song
function close() { if (trk && trk.pod) podSave(true); stop(); syncId++; radio = null; who = null; trk = null; mode = null; dur = 0; pendingT = null; meta(); emit(); }

// ---- the Podcast ----
function pod(e) {
  if (!e || !e.url) return;
  if (trk && trk.pod && trk.epId === e.id) { if (e.rate) trk.rate = e.rate; if (!playing) toggle('pod'); return; }
  radio = null;
  load1({ id: 'pod:' + e.id, pod: true, who: 'pod', epId: e.id, url: e.url, start: 0, dur: +e.dur || 0, title: e.title || '', num: e.num ?? null, season: e.season ?? null, rate: +e.rate || 1, member: e.member || null });
  dur = +e.dur || 0;
  full.src = trk.url; full.dataset.k = trk.id;
  mode = 'full'; playing = true; hush(full, false); hush(intro, false);
  if (e.start > 0) pendingT = e.start;
  full.playbackRate = trk.rate; full.defaultPlaybackRate = trk.rate;
  full.play().catch(() => stop());
  emit(); tick();
}
function rate(r) { if (!trk || !trk.pod || !(r > 0)) return; trk.rate = r; full.defaultPlaybackRate = r; full.playbackRate = r; emit(); }
function skipBy(s) { if (!trk || !trk.pod) return; const st = state(); seek('pod', Math.max(0, Math.min(st.dur || 1e9, st.t + s))); }
// the listener's place in the episode (podcast_listens), saved from here so it keeps saving on other pages
let podAt = 0;
function podSave(force, ended) {
  if (!trk || !trk.pod || !trk.member) return;
  const now = Date.now(); if (!force && now - podAt < 15000) return; podAt = now;
  const t = full.currentTime || 0, d = full.duration || trk.dur || 0;
  const done = !!(ended || (d && t > d - 30));
  const row = { member_key: trk.member, episode_id: trk.epId, pos_s: done ? 0 : Math.floor(t), done, updated_at: new Date().toISOString() };
  trk.saved = row;
  import('./supabase.js').then((m) => m.sb.from('podcast_listens').upsert(row)).then(() => {}, () => {});
}
full.addEventListener('timeupdate', () => { if (playing && trk && trk.pod) podSave(false); });
addEventListener('pagehide', () => podSave(true));

// ---- 440 Radio ----
function allSongs() {
  const keys = new Set([...Object.keys(lib), ...(window.S4_PROFILE_KEYS || [])]), out = [];
  keys.forEach((k) => { const L = lib[k]; if (L && L.songs.length) out.push(...L.songs); else out.push(siteTrack(k)); });
  return out;
}
// shuffled, the same team never twice in a row (where the mix allows), not starting on `after`
function deal(after) {
  const a = allSongs();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < a.length; i++) {
    const prev = i ? a[i - 1] : after;
    if (!prev || a[i].who !== prev.who) continue;
    const j = a.findIndex((x, n) => n > i && x.who !== prev.who);
    if (j > 0) [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// the song after the one playing (a new shuffle once every song has played)
function advance(quick) {
  if (!radio) return;
  radio.i++;
  if (radio.i >= radio.q.length) radio = { q: deal(trk), i: 0 };
  for (const id in whole) if (id.startsWith('_')) delete whole[id];
  load1(radio.q[radio.i]);
  play1(true, quick);
  soon();
}
// The radio downloads the NEXT song whole while this one plays, so it starts from memory: a song
// streamed while the pages around it load (the keep-playing frame) ran dry for a moment on an
// iPad (the skips). Only this song and the next are kept.
const whole = {};                 // track id -> blob: URL of the whole song
let soonT = 0;
// A team song tapped on its own: while its 12 s intro plays, the whole song downloads and the
// silent full player moves onto it (the sync loop lines it up again before the hand-over), so
// the song plays from memory too. Too slow (the hand-over came first) = it keeps streaming.
function grab(t) {
  if (whole[t.id]) return;
  for (const id in whole) if (!id.startsWith('_') && id !== t.id && !(radio && radio.q[radio.i + 1]?.id === id)) { URL.revokeObjectURL(whole[id]); delete whole[id]; }
  fetch(t.url).then((r) => (r.ok ? r.blob() : null)).then((b) => {
    if (!b || whole[t.id]) return;
    whole[t.id] = URL.createObjectURL(b);
    if (trk && trk.id === t.id && mode === 'intro' && playing && !late()) {
      full.src = whole[t.id]; full.dataset.k = t.id; hush(full, true); full.play().catch(() => {});
    }
  }).catch(() => {});
}
function soon() {
  if (!radio) return;
  if (radio.i + 1 >= radio.q.length) { radio = { q: radio.q.slice(radio.i).concat(deal(radio.q[radio.q.length - 1])), i: 0 }; }
  const t = radio.q[radio.i + 1];
  const keep = new Set([trk && trk.id, t.id]);
  for (const id in whole) if (!keep.has(id)) { URL.revokeObjectURL(whole[id]); delete whole[id]; }
  clearTimeout(soonT);
  // wait a little so the song starting now gets the network first
  soonT = setTimeout(() => {
    if (!radio || whole[t.id] || whole['_' + t.id]) return;
    whole['_' + t.id] = 1;
    fetch(t.url).then((r) => (r.ok ? r.blob() : null)).then((b) => {
      delete whole['_' + t.id];
      if (b && radio && radio.q[radio.i + 1]?.id === t.id) whole[t.id] = URL.createObjectURL(b);
    }).catch(() => { delete whole['_' + t.id]; });
  }, 6000);
}
function startRadio() {
  if (radio) { if (playing) stop(); else play1(false, true); return; }
  // called inside a tap: wake both players now so the phone lets them play once the list is in
  ready().then(() => {
    radio = { q: deal(trk), i: -1 };
    advance(true);
  });
  if (!playing) { try { intro.muted = true; intro.play().catch(() => {}); full.muted = true; full.play().catch(() => {}); } catch (e) {} }
}
function skip() { if (radio) advance(true); }

// the phone's lock screen / headphones: title, play / pause, and next on the radio
function meta() {
  const ms = navigator.mediaSession; if (!ms) return;
  try {
    if (!trk) { ms.metadata = null; return; }
    if (trk.pod) {
      if (window.MediaMetadata) ms.metadata = new MediaMetadata({ title: trk.title || 'The Podcast', artist: 'The 440 & Friends Podcast', album: trk.num != null ? 'Episode ' + trk.num : String(trk.season || '') });
      ms.setActionHandler('play', () => toggle('pod'));
      ms.setActionHandler('pause', () => stop());
      ms.setActionHandler('nexttrack', null);
      try { ms.setActionHandler('seekbackward', () => skipBy(-15)); ms.setActionHandler('seekforward', () => skipBy(30)); ms.setActionHandler('seekto', (d) => seek('pod', d.seekTime)); } catch (x) {}
      return;
    }
    try { ms.setActionHandler('seekbackward', null); ms.setActionHandler('seekforward', null); ms.setActionHandler('seekto', null); } catch (x) {}
    const team = (window.S4_PROFILE_NAMES || {})[trk.who] || trk.who;
    const set = (n) => { if (trk && window.MediaMetadata) { const [title, artist] = (n || '').split('  ·  '); ms.metadata = new MediaMetadata({ title: title || team + ' team song', artist: artist || team, album: radio ? '440 Radio' : '440 & Friends' }); } };
    set(nameOf(trk));
    if (!nameOf(trk)) siteName(trk.who).then(set);
    ms.setActionHandler('play', () => { if (who) start(who); });
    ms.setActionHandler('pause', () => stop());
    ms.setActionHandler('nexttrack', radio ? () => skip() : null);
  } catch (e) {}
}
const track = () => (trk ? { ...trk } : null);
const radioState = () => (radio ? { q: radio.q, i: radio.i } : null);
// the title of what plays: the loaded song, else the one that team's button plays next
function titleFor(k) {
  if (trk && who === k) return ready().then(() => nameOf(trk) || siteName(k));
  return ready().then(() => nameOf(pick(k)) || siteName(k));
}
let SITE_NAMES = null;
const siteName = (k) => (SITE_NAMES = SITE_NAMES || realFetch(DATA_URL + S + 'songs.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})))
  .then((all) => nameOf(all[k]));
function refresh() { load(); return LIB; }

const local = { _dbg: () => ({ src: full.src.slice(0, 40), mode, fullT: full.currentTime, introT: intro.currentTime, rate: full.playbackRate, rs: full.readyState, seeking: full.seeking, fullMuted: full.muted || full.volume < 0.01, fullPaused: full.paused, introPaused: intro.paused }), preload, toggle, play: playTrack, seek, cue, close, track, pod, rate, skip: skipBy, titleFor, refresh, radio: startRadio, next: skip, radioState, on: (f) => { fns.add(f); f(state()); return () => fns.delete(f); }, state };

// A page shown inside the site's keep-playing frame (src/lib/song-player.js) uses the
// player of the page around it, so the song carries on when this page is left. Its
// listeners are dropped when the page goes.
function outer() {
  try { const P = window.parent !== window && window.parent.S4Shell && window.parent.S4Song; return P || null; } catch (e) { return null; }
}
const P = outer();
const mine = P ? { ...P, on: (f) => { const off = P.on(f); addEventListener('pagehide', off); return off; } } : local;
// Base.astro's stand-in (a page drawn before this loaded) hands its waiting calls over to the real player
if (window.S4Song && window.S4Song._stub) { const stub = window.S4Song; window.S4Song = mine; stub._attach(mine); }
else window.S4Song = window.S4Song || mine;

// The profile widget (440-data profile-stats.html, shared with the Wix site, so not edited for
// this) names the song from 440-data songs/songs.json. Here that file comes back with each
// team's own song names (Settings > Team songs) laid over it.
const realFetch = window.fetch.bind(window);
window.fetch = function (u, o) {
  const url = typeof u === 'string' ? u : u && u.url;
  if (url && /(^|\/)songs\/songs\.json(\?|$)/.test(url)) {
    return realFetch(u, o).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then(async (base) => {
      const S4 = window.S4Song, out = { ...base };
      const keys = new Set([...Object.keys(base), ...(window.S4_PROFILE_KEYS || [])]);
      await Promise.all([...keys].map((k) => S4.titleFor(k).then((n) => { if (n) { const [title, artist] = n.split('  ·  '); out[k] = { ...(base[k] || {}), title, artist: artist || '' }; } }).catch(() => {})));
      return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
    });
  }
  return realFetch(u, o);
};
