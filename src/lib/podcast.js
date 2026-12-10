// The Podcast page (src/pages/podcast.astro). Anyone can listen when PODCAST.audioUrl is set (public R2 bucket);
// otherwise members only, through the r2-file Edge Function's 6-hour play links. Episodes: Supabase
// podcast_episodes (migration 031). Hosts upload through r2-file's 30-minute upload links.
// Each member's place in each episode is kept in podcast_listens (every 15 s and on pause), so it picks up
// where they left off on any device. Hosts (podcast_hosts, or the commish) add, edit and delete episodes.
import { sb, currentMember } from './supabase.js';
import { noteTap, keepPlace } from './keep-place.js';
import { PODCAST } from '../data/league.js';
const OPEN = !!PODCAST.audioUrl;   // anyone can listen (public bucket); else members only

const root = document.getElementById('pc');
const view = document.getElementById('view');
const BASE = root?.dataset.base || '';
const NEW_DAYS = +(root?.dataset.newDays || 30);
const aud = document.getElementById('aud');
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let ME = null, HOST = false, HOSTS = [], EPS = [], LISTEN = {}, COUNTS = {}, NAMES = {}, MEMBERS = [];
let CUR = null;            // the episode in the player
let urlFor = null, urlAt = 0;
const SPEEDS = [1, 1.25, 1.5, 2];
let speed = +(localStorage.getItem('pc-speed') || 1);

// ---------- little helpers ----------
const face = (k) => `<img class="av" src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const clock = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
const mins = (s) => s ? (s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`) : '';
const day = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const isNew = (e) => !LISTEN[e.id] && Date.now() - new Date(e.published_at) < NEW_DAYS * 864e5 && e.created_by !== ME?.key;
const left = (e) => { const l = LISTEN[e.id]; return l && !l.done && l.pos_s > 5 && e.dur ? Math.max(0, e.dur - l.pos_s) : 0; };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.3" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.3" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 2.2v5.6L8.2 5z" fill="currentColor"/><text x="12" y="15.6" text-anchor="middle" font-size="7" font-family="system-ui" font-weight="700" fill="currentColor">15</text></svg>',
  fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 0 6.6 4.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 2.2v5.6L15.8 5z" fill="currentColor"/><text x="12" y="15.6" text-anchor="middle" font-size="7" font-family="system-ui" font-weight="700" fill="currentColor">30</text></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  bars: '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>',
};

// ---------- loading ----------
async function load() {
  const [eps, ls, cs, hs] = await Promise.all([
    sb.from('podcast_episodes').select('*').order('published_at', { ascending: false }),
    ME ? sb.from('podcast_listens').select('episode_id, pos_s, done').eq('member_key', ME.key) : { data: [] },
    sb.rpc('podcast_counts'),
    ME ? sb.rpc('podcast_is_host') : { data: false },
  ]);
  if (eps.error) throw eps.error;
  EPS = eps.data || [];
  LISTEN = Object.fromEntries((ls.data || []).map((l) => [l.episode_id, l]));
  COUNTS = Object.fromEntries((cs.data || []).map((c) => [c.episode_id, c.listeners]));
  HOST = !!hs.data;
  if (HOST && !MEMBERS.length) {
    const [{ data }, { data: hs2 }] = await Promise.all([
      sb.from('members').select('key, display_name').eq('active', true).order('key'),
      sb.from('podcast_hosts').select('member_key'),
    ]);
    MEMBERS = data || []; HOSTS = (hs2 || []).map((h) => h.member_key);
  }
  if (!Object.keys(NAMES).length) {
    const { data } = await sb.from('members').select('key, display_name');
    (data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
  }
  window.s4Badge?.('podcast', EPS.filter(isNew).length);
}

// ---------- drawing ----------
function draw() {
  if (!view) return;
  $('#add').hidden = !HOST;
  if (!ME && !OPEN) {
    view.innerHTML = `<div class="empty">The podcast is for league members. <a href="${BASE}/login/">Log in</a> with your league email to listen.</div>`;
    return;
  }
  if (!EPS.length) {
    view.innerHTML = `<div class="empty">No episodes yet.${HOST ? ' Tap <b>New episode</b> to put up the first one.' : ' The first one is on the way.'}</div>`;
    return;
  }
  if (!CUR || !EPS.some((e) => e.id === CUR.id)) {
    const fromHash = location.hash.startsWith('#ep-') && EPS.find((e) => e.id === location.hash.slice(4));
    CUR = fromHash || (isNew(EPS[0]) ? EPS[0] : EPS.find((e) => left(e))) || EPS[0];
  } else CUR = EPS.find((e) => e.id === CUR.id);
  view.innerHTML = `${player()}${list()}`;
  paint();
}

function hostsLine(e) {
  const hs = (e.hosts || []).filter(Boolean);
  if (!hs.length) return '';
  return `<div class="hosts">${hs.map((k) => `<span class="h">${face(k)}<span>${esc(NAMES[k] || k)}</span></span>`).join('')}</div>`;
}

function player() {
  const e = CUR, playingThis = !aud.paused && aud.dataset.id === e.id;
  const label = playingThis ? 'Now playing' : e.id === EPS[0].id ? 'Latest' : left(e) ? 'Keep listening' : 'Episode';
  return `<section class="now" aria-label="Player">
    <div class="cover"><span class="mic"></span><span class="d num">${e.number != null ? `EP ${esc(e.number)}` : esc(e.season)}</span></div>
    <div class="info">
      <div class="meta"><span class="tag d">${label}</span><span>${day(e.published_at)}${e.dur ? ` · ${mins(e.dur)}` : ''}</span></div>
      <h2 class="d">${esc(e.title)}</h2>
      ${hostsLine(e)}
      ${e.notes ? `<p class="notes" id="notes">${esc(e.notes)}</p><button class="more" id="more" hidden>More</button>` : ''}
    </div>
    <div class="ctl">
      <div class="bar" id="bar" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0"><div class="fill" id="fill"></div><div class="knob" id="knob"></div></div>
      <div class="times"><span id="tNow">0:00</span><span id="tLeft">${e.dur ? '-' + clock(e.dur) : ''}</span></div>
      <div class="btns">
        <button class="speed d" id="speed" aria-label="Playback speed">${speed}×</button>
        <button class="skip" data-skip="-15" aria-label="Back 15 seconds">${ICON.back}</button>
        <button class="pp" id="pp" aria-label="Play">${ICON.play}</button>
        <button class="skip" data-skip="30" aria-label="Forward 30 seconds">${ICON.fwd}</button>
        <span class="speed ghost" aria-hidden="true"></span>
      </div>
    </div>
  </section>`;
}

function row(e) {
  const l = LISTEN[e.id], on = CUR && e.id === CUR.id, playing = on && !aud.paused;
  const pct = l && e.dur ? Math.min(100, (l.done ? e.dur : l.pos_s) / e.dur * 100) : 0;
  const n = COUNTS[e.id] || 0;
  const status = l?.done ? '<span class="st">Played</span>' : left(e) ? `<span class="st">${mins(left(e))} left</span>` : '';
  return `<li class="ep${on ? ' cur' : ''}" id="ep-${e.id}">
    <button class="row" data-pick="${e.id}" aria-label="Play ${esc(e.title)}">
      <span class="no d">${e.number != null ? esc(e.number) : '–'}</span>
      <span class="tx">
        <span class="t">${isNew(e) ? '<span class="new d">New</span>' : ''}${esc(e.title)}</span>
        <span class="m">${day(e.published_at)}${e.dur ? ` · ${mins(e.dur)}` : ''}${n ? ` · ${n} listened` : ''}${status ? ' · ' : ''}${status}</span>
        ${pct && !l?.done ? `<span class="prog"><i style="width:${pct.toFixed(1)}%"></i></span>` : ''}
      </span>
      <span class="go${playing ? ' on' : ''}">${playing ? ICON.bars : ICON.play}</span>
    </button>
    ${HOST ? `<button class="ed" data-edit="${e.id}" aria-label="Edit ${esc(e.title)}">${ICON.edit}</button>` : ''}
  </li>`;
}

function list() {
  const by = {};
  EPS.forEach((e) => { (by[e.season] ||= []).push(e); });
  const seasons = Object.keys(by).sort((a, b) => b - a);
  return `<section class="eps">${seasons.map((s) => `<h3 class="d">${esc(s)} season<span>${by[s].length} episode${by[s].length > 1 ? 's' : ''}</span></h3><ul>${by[s].map(row).join('')}</ul>`).join('')}</section>`;
}

// the moving parts of the player (no redraw: a redraw would restart the knob drag)
function paint() {
  const e = CUR; if (!e || !$('#pp')) return;
  const mine = aud.dataset.id === e.id;
  const dur = (mine && isFinite(aud.duration) && aud.duration) || e.dur || 0;
  const t = mine ? aud.currentTime : (LISTEN[e.id] && !LISTEN[e.id].done ? LISTEN[e.id].pos_s : 0);
  const pct = dur ? Math.min(100, t / dur * 100) : 0;
  $('#fill').style.width = pct + '%'; $('#knob').style.left = pct + '%';
  $('#bar').setAttribute('aria-valuemax', Math.round(dur)); $('#bar').setAttribute('aria-valuenow', Math.round(t));
  $('#tNow').textContent = clock(t); $('#tLeft').textContent = dur ? '-' + clock(dur - t) : '';
  const playing = mine && !aud.paused;
  const pp = $('#pp'); pp.innerHTML = playing ? ICON.pause : ICON.play; pp.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  pp.classList.toggle('wait', mine && !aud.paused && aud.readyState < 3);
}
const notesFold = () => { const n = $('#notes'), m = $('#more'); if (n && m) { m.hidden = n.scrollHeight <= n.clientHeight + 2; } };

// ---------- playing ----------
async function signedUrl(e) {
  if (OPEN) { urlFor = e.id; urlAt = Date.now(); return `${PODCAST.audioUrl.replace(/\/$/, '')}/${e.file_key.split('/').map(encodeURIComponent).join('/')}`; }
  if (urlFor === e.id && Date.now() - urlAt < 5 * 3600e3) return aud.src;
  const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'play', id: e.id } });
  if (error || !data?.url) throw new Error(data?.error || 'Could not open that episode.');
  urlFor = e.id; urlAt = Date.now();
  return data.url;
}

async function play(e, from) {
  if (window.S4Song?.state?.().playing) window.S4Song.toggle(window.S4Song.state().who);   // one thing playing at a time
  if (aud.dataset.id !== e.id || urlFor !== e.id || Date.now() - urlAt > 5 * 3600e3) {
    const url = await signedUrl(e);
    const l = LISTEN[e.id];
    const start = from ?? (l && !l.done ? l.pos_s : 0);
    aud.dataset.id = e.id; aud.src = url; aud.preload = 'auto';
    await new Promise((ok) => { aud.addEventListener('loadedmetadata', ok, { once: true }); aud.load(); });
    if (start > 0 && start < aud.duration - 5) aud.currentTime = start;
  }
  aud.playbackRate = speed;
  await aud.play();
  media(e);
}

async function toggle() {
  if (!CUR) return;
  try {
    if (aud.dataset.id === CUR.id && !aud.paused) { aud.pause(); return; }
    await play(CUR);
  } catch (err) { toast(err.message || 'Could not play that episode.'); paint(); }
}

function pick(id) {
  const e = EPS.find((x) => x.id === id); if (!e) return;
  if (CUR?.id === id) { toggle(); return; }
  if (!aud.paused) aud.pause();
  CUR = e;
  history.replaceState(null, '', `#ep-${id}`);
  keepPlace(() => { view.innerHTML = `${player()}${list()}`; paint(); notesFold(); });
  toggle();
}

// lock screen / headphones
function media(e) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: e.title, artist: 'The 440 & Friends Podcast', album: e.number != null ? `Episode ${e.number}` : String(e.season), artwork: [{ src: `${BASE}/apple-touch-icon.png`, type: 'image/png', sizes: '180x180' }] });
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => aud.play());
  ms.setActionHandler('pause', () => aud.pause());
  ms.setActionHandler('seekbackward', () => { aud.currentTime = Math.max(0, aud.currentTime - 15); });
  ms.setActionHandler('seekforward', () => { aud.currentTime = Math.min(aud.duration || 1e9, aud.currentTime + 30); });
  try { ms.setActionHandler('seekto', (d) => { aud.currentTime = d.seekTime; }); } catch (x) { /* older Safari */ }
}

// ---------- your place in each episode ----------
let savedAt = 0;
async function save(force) {
  const id = aud.dataset.id; if (!id || !ME) return;
  const now = Date.now(); if (!force && now - savedAt < 15000) return;
  savedAt = now;
  const done = aud.ended || (aud.duration && aud.currentTime > aud.duration - 30);
  const row = { member_key: ME.key, episode_id: id, pos_s: done ? 0 : Math.floor(aud.currentTime), done: !!(done || LISTEN[id]?.done), updated_at: new Date().toISOString() };
  LISTEN[id] = row;
  await sb.from('podcast_listens').upsert(row).then(() => {}, () => {});
}

aud.addEventListener('timeupdate', () => { paint(); if (!aud.paused) save(false); });
['play', 'pause', 'waiting', 'playing', 'loadedmetadata'].forEach((ev) => aud.addEventListener(ev, () => {
  paint();
  if (ev === 'pause') save(true);
  if (ev === 'play' || ev === 'pause') {           // the row's play / bars and the player's label
    const r = document.querySelector('.ep.cur .go'); if (r) { const on = !aud.paused; r.classList.toggle('on', on); r.innerHTML = on ? ICON.bars : ICON.play; }
    const tag = $('.now .tag'); if (tag && !aud.paused) tag.textContent = 'Now playing';
  }
}));
aud.addEventListener('ended', () => { save(true); const r = $(`#ep-${aud.dataset.id} .m`); if (r) r.dataset.done = '1'; });
aud.addEventListener('error', () => { if (aud.dataset.id) { urlAt = 0; toast('The episode stopped loading. Tap play to pick it back up.'); paint(); } });
addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
// a team song starting stops the podcast
window.S4Song?.on?.((st) => { if (st.playing && !aud.paused) aud.pause(); });

// ---------- seeking ----------
function seekTo(clientX) {
  const bar = $('#bar'); const r = bar.getBoundingClientRect();
  const dur = (aud.dataset.id === CUR.id && aud.duration) || CUR.dur || 0; if (!dur) return;
  const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * dur;
  if (aud.dataset.id === CUR.id) aud.currentTime = t;
  else { LISTEN[CUR.id] = { ...(LISTEN[CUR.id] || {}), pos_s: t, done: false }; paint(); }
}
let drag = false;
view?.addEventListener('pointerdown', (ev) => { if (ev.target.closest('#bar')) { drag = true; ev.target.closest('#bar').setPointerCapture(ev.pointerId); seekTo(ev.clientX); } });
view?.addEventListener('pointermove', (ev) => { if (drag) seekTo(ev.clientX); });
view?.addEventListener('pointerup', () => { drag = false; });
view?.addEventListener('keydown', (ev) => {
  if (!ev.target.closest('#bar') || aud.dataset.id !== CUR?.id) return;
  if (ev.key === 'ArrowLeft') { aud.currentTime = Math.max(0, aud.currentTime - 15); ev.preventDefault(); }
  if (ev.key === 'ArrowRight') { aud.currentTime += 30; ev.preventDefault(); }
});

view?.addEventListener('click', (ev) => {
  noteTap(ev);
  const b = ev.target.closest('button'); if (!b) return;
  if (b.id === 'pp') toggle();
  else if (b.dataset.skip) { if (aud.dataset.id === CUR.id) aud.currentTime = Math.max(0, Math.min(aud.duration || 1e9, aud.currentTime + +b.dataset.skip)); }
  else if (b.id === 'speed') { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; localStorage.setItem('pc-speed', speed); aud.playbackRate = speed; b.textContent = speed + '×'; }
  else if (b.id === 'more') { $('#notes').classList.toggle('open'); b.textContent = $('#notes').classList.contains('open') ? 'Less' : 'More'; }
  else if (b.dataset.pick) pick(b.dataset.pick);
  else if (b.dataset.edit) sheet(EPS.find((e) => e.id === b.dataset.edit));
});

// ---------- hosts: add / edit / delete ----------
const ov = $('#ov'), sh = $('#sh');
function close() { ov.classList.remove('open'); document.documentElement.classList.remove('pc-lock'); sh.innerHTML = ''; }
ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov.classList.contains('open')) close(); });

function nextNumber() { return EPS.reduce((m, e) => Math.max(m, e.number || 0), 0) + 1; }
const SEASON = () => { const d = new Date(); return d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(); };   // Jan/Feb still count as last season

function sheet(e) {
  const edit = !!e;
  const hosts = new Set(edit ? e.hosts || [] : HOSTS.length ? HOSTS : [ME.key]);
  const when = new Date(edit ? e.published_at : Date.now());
  const local = new Date(when.getTime() - when.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  sh.innerHTML = `<button class="x" id="shX" aria-label="Close">${ICON.x}</button>
    <h2 class="d">${edit ? 'Edit episode' : 'New episode'}</h2>
    <form id="epForm" novalidate>
      ${edit ? '' : `<label class="drop" id="drop"><input type="file" id="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"><span class="dz-t d">Choose the audio file</span><span class="dz-s">MP3 or M4A, up to 600 MB</span></label>`}
      <div class="two">
        <label class="f"><span>Episode</span><input name="number" type="number" min="0" value="${edit ? (e.number ?? '') : nextNumber()}"></label>
        <label class="f"><span>Season</span><input name="season" type="number" min="2000" max="2100" value="${edit ? e.season : SEASON()}" required></label>
        <label class="f"><span>Date</span><input name="date" type="date" value="${local}" required></label>
      </div>
      <label class="f"><span>Title</span><input name="title" maxlength="140" value="${edit ? esc(e.title) : ''}" placeholder="Week 14: Playoff picture" required></label>
      <label class="f"><span>Show notes</span><textarea name="notes" rows="4" maxlength="4000" placeholder="What's in this one (optional)">${edit ? esc(e.notes) : ''}</textarea></label>
      <div class="f"><span>On the mic</span><div class="who">${MEMBERS.map((m) => `<button type="button" class="pick${hosts.has(m.key) ? ' on' : ''}" data-host="${esc(m.key)}" aria-pressed="${hosts.has(m.key)}">${face(m.key)}<span>${esc(m.display_name)}</span></button>`).join('')}</div></div>
      <div class="up" id="up" hidden><div class="ub"><i id="ubar"></i></div><span id="utx">Uploading…</span></div>
      <p class="err" id="err" role="alert"></p>
      <div class="acts">
        <button class="btn d" type="submit" id="save">${edit ? 'Save' : 'Put it up'}</button>
        ${edit ? '<button class="btn d ghost" type="button" id="del">Delete episode</button>' : '<button class="btn d ghost" type="button" id="cancel">Cancel</button>'}
      </div>
      <div class="sure" id="sure" hidden><p>Delete this episode and its audio file for everyone?</p><div class="acts"><button class="btn d ghost" type="button" id="no">Cancel</button><button class="btn d red" type="button" id="yes">Delete</button></div></div>
    </form>`;
  ov.classList.add('open'); document.documentElement.classList.add('pc-lock');
  const form = $('#epForm', sh), err = $('#err', sh);
  $('#shX', sh).onclick = close;
  if ($('#cancel', sh)) $('#cancel', sh).onclick = close;
  sh.querySelectorAll('[data-host]').forEach((b) => b.onclick = () => {
    const k = b.dataset.host; hosts.has(k) ? hosts.delete(k) : hosts.add(k);
    b.classList.toggle('on', hosts.has(k)); b.setAttribute('aria-pressed', hosts.has(k));
  });
  const file = $('#file', sh);
  if (file) file.onchange = () => {
    const f = file.files[0]; if (!f) return;
    $('.dz-t', sh).textContent = f.name;
    $('.dz-s', sh).textContent = `${(f.size / 1048576).toFixed(1)} MB`;
    $('#drop', sh).classList.add('got');
    if (!form.title.value) form.title.value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  };
  if (edit) {
    $('#del', sh).onclick = () => { $('#sure', sh).hidden = false; $('.acts', sh).hidden = true; };
    $('#no', sh).onclick = () => { $('#sure', sh).hidden = true; $('.acts', sh).hidden = false; };
    $('#yes', sh).onclick = async () => {
      const { error } = await sb.from('podcast_episodes').delete().eq('id', e.id);
      if (error) { err.textContent = error.message; return; }
      sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'delete', key: e.file_key } }).catch(() => {});
      if (aud.dataset.id === e.id) { aud.pause(); aud.removeAttribute('src'); delete aud.dataset.id; }
      close(); toast('Episode deleted.'); await refresh();
    };
  }
  form.onsubmit = async (ev) => {
    ev.preventDefault(); err.textContent = '';
    const title = form.title.value.trim(), season = +form.season.value;
    if (!title) { err.textContent = 'Give it a title.'; return; }
    if (!season) { err.textContent = 'Which season?'; return; }
    const d = new Date(form.date.value + 'T12:00:00');
    // today = now (so the bell goes out); another day = noon that day
    const pub = form.date.value === new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) && !edit ? new Date() : d;
    const fields = { title, season, number: form.number.value === '' ? null : +form.number.value, notes: form.notes.value.trim(), hosts: [...hosts], published_at: pub.toISOString() };
    const btn = $('#save', sh); btn.disabled = true;
    try {
      if (edit) {
        const { error } = await sb.from('podcast_episodes').update(fields).eq('id', e.id);
        if (error) throw error;
        close(); toast('Saved.');
      } else {
        const f = file.files[0];
        if (!f) throw new Error('Choose the audio file first.');
        const dur = await duration(f);
        const { data: up, error: ue } = await sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'upload', name: f.name, type: f.type, size: f.size } });
        if (ue || !up?.url) throw new Error(up?.error || (await ue?.context?.json?.().catch(() => null))?.error || 'Could not start the upload.');
        $('#up', sh).hidden = false;
        await put(up.url, f, up.type, (p) => { $('#ubar', sh).style.width = (p * 100).toFixed(1) + '%'; $('#utx', sh).textContent = `Uploading… ${Math.round(p * 100)}%`; });
        const { error } = await sb.from('podcast_episodes').insert({ ...fields, file_key: up.key, file_type: up.type, file_size: f.size, dur });
        if (error) { sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'delete', key: up.key } }).catch(() => {}); throw error; }
        close(); toast('It’s up. Everyone got a bell.');
      }
      await refresh();
    } catch (x) { err.textContent = x.message || String(x); btn.disabled = false; $('#up', sh).hidden = true; }
  };
}

function duration(f) {
  return new Promise((ok) => {
    const a = new Audio(); const u = URL.createObjectURL(f);
    const done = (v) => { URL.revokeObjectURL(u); ok(v); };
    a.preload = 'metadata'; a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : null); a.onerror = () => done(null);
    setTimeout(() => done(null), 15000); a.src = u;
  });
}

function put(url, f, type, onp) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url); x.setRequestHeader('Content-Type', type);
    x.upload.onprogress = (e) => e.lengthComputable && onp(e.loaded / e.total);
    x.onload = () => x.status < 300 ? ok() : no(new Error(`Upload failed (${x.status}).`));
    x.onerror = () => no(new Error('Upload failed. Check the connection and try again.'));
    x.send(f);
  });
}

$('#add')?.addEventListener('click', () => sheet(null));

// ---------- start ----------
async function refresh() {
  try { await load(); keepPlace(() => { draw(); notesFold(); }); }
  catch (x) { if (view) view.innerHTML = `<div class="empty">Couldn't load the episodes. ${esc(x.message || '')}</div>`; }
}
async function start() {
  if (!view) return;
  ME = await currentMember().catch(() => null);
  if (!ME && !OPEN) { draw(); return; }
  await refresh();
  if (location.hash.startsWith('#ep-')) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
}
addEventListener('s4-auth', async () => { ME = await currentMember({ fresh: true }).catch(() => null); ME || OPEN ? refresh() : draw(); });
addEventListener('resize', notesFold);
start();
