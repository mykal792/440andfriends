// The Podcast page (src/pages/podcast.astro). Anyone can listen when PODCAST.audioUrl is set (public R2 bucket);
// otherwise members only, through the r2-file Edge Function's 6-hour play links. Episodes: Supabase
// podcast_episodes (migration 031). Hosts upload through r2-file's 30-minute upload links.
// Each member's place in each episode is kept in podcast_listens (every 15 s and on pause), so it picks up
// where they left off on any device. Hosts (podcast_hosts, or the commish) add, edit and delete episodes.
import { sb, currentMember } from './supabase.js';
import { noteTap, keepPlace } from './keep-place.js';
import { PODCAST } from '../data/league.js';
import { RX, RX_KEYS } from './updates/reactions.js';
import { pFace, pName } from './profile-link.js';
import { mentionsOn, atText } from './mentions.js';
import { track } from './track.js';
import { micOn, micOff } from './audio-mix.js';
const OPEN = !!PODCAST.audioUrl;   // anyone can listen (public bucket); else members only

const root = document.getElementById('pc');
const view = document.getElementById('view');
const BASE = root?.dataset.base || '';
const NEW_DAYS = +(root?.dataset.newDays || 30);
// the episode plays in the site's one player (window.S4Song, src/lib/song.js), so it keeps going on other
// pages in the mini player (src/lib/song-player.js); that player also saves your place
const SP = () => window.S4Song;
const now = () => SP()?.state?.() || {};
const mineOn = (e) => { const s = now(); return !!(e && s.pod && s.pod.id === e.id); };
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let ME = null, HOST = false, HOSTS = [], EPS = [], LISTEN = {}, NAMES = {}, MEMBERS = [];
let TALK = {}, RXN = [], COMMENTS = {}, QS = [];   // comment/reaction counts, everyone's reactions, comments per episode, call-in inbox
let CUR = null;            // the episode in the player
let EDITING = false;       // hosts: the Edit button shows the pencils
let TALK_OPEN = new URLSearchParams(location.search).has('talk');     // the comments under the player are open (?talk = a bell @mention brought you here)
let urlFor = null, urlAt = 0, urlLast = '';
// the five reactions the player offers (owner): the heart shows, tapping it rolls out the rest
const PRX = ['heart', 'fire', 'laugh', 'up', 'down'];
let RX_OPEN = false;
const PEAKS = {};          // episode id -> Uint8Array of loudness (10 a second), or null = none saved
let waveRaf = 0;
const speed = 1;   // no speed control (owner, Dec 2026)
localStorage.removeItem('pc-speed');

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
function toast(msg, ms = 3200) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }

// the cover's mic, the skip arrows and the football knob come from the owner's player comp (Media Player Comp_1)
const MIC = `<svg class="mic" viewBox="76 42 31 66" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-width="2.77"><path d="M99.56 55.38c-2.08-2.08-4.96-3.37-8.14-3.37s-6.06 1.29-8.14 3.37M104.74 50.2c-3.41-3.4-8.12-5.52-13.33-5.52s-9.91 2.11-13.33 5.52" stroke="#8aebc1"/><g stroke="#e4e4e4"><path d="M104.25 78.69v3.51c0 7.27-5.75 13.17-12.83 13.17h0c-7.09 0-12.83-5.9-12.83-13.17v-3.51M91.41 95.86v8.83M84.68 104.69h13.47M83.91 76.9h15"/><rect x="83.24" y="59.09" width="16.35" height="31.28" rx="8.18"/></g></g><g fill="#8aebc1">${[[91.4,63.12],[93.83,65.54],[88.98,65.54],[91.4,67.97],[86.55,67.97],[96.25,67.97],[88.98,70.39],[93.83,70.39],[86.55,72.82],[91.4,72.82],[96.25,72.82]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".8"/>`).join('')}</g></svg>`;
const SKIP = (n, back) => back
  ? `<svg viewBox="208 219 47 45" aria-hidden="true"><path d="M221.92 256.35c6.68 5.54 16.56 5.82 23.59.17 8.04-6.46 9.32-18.21 2.86-26.24s-18.21-9.32-26.24-2.86c-2.33 1.87-4.09 4.19-5.26 6.74" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M212.67 231.46l2.5 9.66 7.12-6.99z" fill="currentColor"/><text x="234" y="246.6" text-anchor="middle" class="sn">${n}</text></svg>`
  : `<svg viewBox="365 219 47 45" aria-hidden="true"><path d="M399.07 256.35c-6.68 5.54-16.56 5.82-23.59.17-8.04-6.46-9.32-18.21-2.86-26.24 6.46-8.04 18.21-9.32 26.24-2.86 2.33 1.87 4.09 4.19 5.26 6.74" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M398.71 234.13l7.11 6.99 2.5-9.66z" fill="currentColor"/><text x="388" y="246.6" text-anchor="middle" class="sn">${n}</text></svg>`;
const BALL = '<svg viewBox="201.5 164.6 23.4 14.6" aria-hidden="true"><path d="M224.36 171.94c0-2.46-5.1-6.8-11.35-6.8s-10.95 4.92-10.95 6.81v.06c0 2.46 5.1 6.8 11.35 6.8s10.95-4.92 10.95-6.81z" fill="#8aebc1"/><path d="M207.19 171.9h12.04M209.25 170.5v2.89M211.89 170.5v2.89M214.53 170.5v2.89M217.17 170.5v2.89" stroke="#333" stroke-width=".98" fill="none"/></svg>';
const WAVE = [11.4, 18.9, 37.8, 18.9, 28.8, 18.9, 44.8, 18.9, 30.3, 56, 18.9, 30.9];
const ICON = {
  talk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.6 3.6V17.5h-.9A1.5 1.5 0 0 1 3 16V7a1.5 1.5 0 0 1 1.5-1.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 2.8c.6-.4 1.4-.3 1.9.3l2.3 3c.5.6.4 1.5-.1 2l-1.4 1.4c.9 2 2.4 3.7 4.4 4.7l1.5-1.4c.6-.5 1.4-.6 2-.1l3 2.3c.6.5.7 1.3.3 1.9l-1.3 2c-.7 1-2 1.5-3.2 1.1C10.4 18.2 5.8 13.6 4 7.9c-.4-1.2.1-2.5 1.1-3.2z" fill="currentColor"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.3" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.3" fill="currentColor"/></svg>',
  back: SKIP(15, true),
  fwd: SKIP(30, false),
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  x: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  bars: '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>',
};

// ---------- loading ----------
async function load() {
  const [eps, ls, tk, hs, rx] = await Promise.all([
    sb.from('podcast_episodes').select('*').order('published_at', { ascending: false }),
    ME ? sb.from('podcast_listens').select('episode_id, pos_s, done').eq('member_key', ME.key) : { data: [] },
    sb.rpc('podcast_talk'),     // migration 036; until it runs, no counts
    ME ? sb.rpc('podcast_is_host') : { data: false },
    ME ? sb.from('podcast_reactions').select('episode_id, member_key, reaction') : { data: [] },
  ]);
  if (eps.error) throw eps.error;
  EPS = eps.data || [];
  LISTEN = Object.fromEntries((ls.data || []).map((l) => [l.episode_id, l]));
  TALK = Object.fromEntries((tk.data || []).map((c) => [c.episode_id, c]));
  RXN = rx.data || [];
  HOST = !!hs.data;
  if (HOST && !MEMBERS.length) {
    const [{ data }, { data: hs2 }] = await Promise.all([
      sb.from('members').select('key, display_name').eq('active', true).order('key'),
      sb.from('podcast_hosts').select('member_key'),
    ]);
    MEMBERS = data || []; HOSTS = (hs2 || []).map((h) => h.member_key);
  }
  if (HOST) { const { data } = await sb.from('podcast_questions').select('*').order('created_at', { ascending: false }); QS = data || []; }
  if (!Object.keys(NAMES).length) {
    const { data } = await sb.from('members').select('key, display_name');
    (data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
  }
  window.s4Badge?.('podcast', EPS.filter(isNew).length);
}
async function loadComments(id) {
  if (!ME) return;
  const { data } = await sb.from('podcast_comments').select('*').eq('episode_id', id).order('created_at');
  COMMENTS[id] = data || [];
  const ids = COMMENTS[id].map((c) => c.id);
  if (ids.length) {   // hearts on the comments (migration 038; until it runs, none)
    const { data: lk } = await sb.from('podcast_comment_likes').select('comment_id, member_key').in('comment_id', ids);
    COMMENTS[id].forEach((c) => { c.likes = (lk || []).filter((l) => l.comment_id === c.id).map((l) => l.member_key); });
  }
}

// ---------- drawing ----------
function draw() {
  if (!view) return;
  $('#tools').hidden = !HOST;
  $('#edit').hidden = !EPS.length;
  if (HOST) peaksMissing().then((n) => { $('#peaks').hidden = !n; });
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
    const inPlayer = now().pod && EPS.find((e) => e.id === now().pod.id);
    CUR = fromHash || inPlayer || (isNew(EPS[0]) ? EPS[0] : EPS.find((e) => left(e))) || EPS[0];
  } else CUR = EPS.find((e) => e.id === CUR.id);
  view.innerHTML = `${player()}${callBox()}${inbox()}${list()}`;
  view.classList.toggle('editing', EDITING);
  loadPeaks(CUR);
  paint();
  rollTitle();
  fitHosts();
}
// redraw just the player card (picking an episode, reactions, comments): the list and inbox stay put, so nothing flashes
const redrawPlayer = () => {
  const n = $('.now'); if (!n) { redraw(); return; }
  keepPlace(() => {
    n.outerHTML = player(); paint(); notesFold(); rollTitle(); fitHosts(); loadPeaks(CUR);
    document.querySelectorAll('.ep').forEach((li) => li.classList.toggle('cur', li.id === 'ep-' + CUR.id));
  });
};
const redraw = () => keepPlace(() => { view.innerHTML = `${player()}${callBox()}${inbox()}${list()}`; view.classList.toggle('editing', EDITING); paint(); notesFold(); rollTitle(); fitHosts(); loadPeaks(CUR); });

function hostsLine(e) {
  const hs = (e.hosts || []).filter(Boolean);
  if (!hs.length) return '';
  return `<div class="hosts">${hs.map((k) => `<span class="h">${pFace(k, `<span class="avw">${face(k)}</span>`)}${pName(k, `<span class="hn">${esc(NAMES[k] || k)}</span>`)}</span>`).join('')}</div>`;
}

// the sound bars: beside the title on iPad/desktop, in the reactions/comments row on phones (only the one on screen moves)
const waveBox = (cls) => `<div class="wave${cls}" aria-hidden="true">${WAVE.map((h, i) => `<i style="--h:${(h / 56).toFixed(3)};--d:${(i * 0.13 % 0.9).toFixed(2)}s"></i>`).join('')}</div>`;
function player() {
  const e = CUR, playingThis = mineOn(e) && now().playing;
  const label = playingThis ? 'Now playing' : isNew(e) ? 'New' : e.id === EPS[0].id ? 'Latest' : left(e) ? 'Keep listening' : 'Episode';
  return `<section class="now${playingThis ? ' live' : ''}" aria-label="Player">
    <div class="cover">${MIC}<span class="brand d">440 Podcast</span>${e.number != null ? `<span class="epn d" aria-label="Episode ${esc(e.number)}">${esc(e.number)}</span>` : ''}</div>
    <div class="info">
      <div class="meta"><span class="tag d">${label}</span><span class="when d">${day(e.published_at)}${e.dur ? ` · ${mins(e.dur)}` : ''}</span></div>
      <h2 class="d" id="ttl"><span>${esc(e.title)}</span></h2>
      ${hostsLine(e)}
      ${e.notes ? `<p class="notes" id="notes">${esc(e.notes)}</p><button class="more" id="more" hidden>More</button>` : ''}
    </div>
    ${waveBox('')}
    <div class="ctl">
      <div class="bar" id="bar" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0"><div class="fill" id="fill"></div><div class="knob" id="knob">${BALL}</div></div>
      <div class="times d"><span id="tNow">0:00</span><span id="tAll">${e.dur ? clock(e.dur) : ''}</span></div>
      <div class="btns">
        <span aria-hidden="true"></span>
        <button class="skip" data-skip="-15" aria-label="Back 15 seconds">${ICON.back}</button>
        <button class="pp" id="pp" aria-label="Play">${ICON.play}</button>
        <button class="skip" data-skip="30" aria-label="Forward 30 seconds">${ICON.fwd}</button>
        <span aria-hidden="true"></span>
      </div>
    </div>
    ${talk(e)}
  </section>`;
}

// ---------- reactions + comments, under the player ----------
function talk(e) {
  const t = TALK[e.id] || {}, cs = COMMENTS[e.id];
  const n = cs ? cs.length : (t.comments || 0);
  const mine = ME && RXN.find((r) => r.episode_id === e.id && r.member_key === ME.key)?.reaction;
  const count = {}; RXN.forEach((r) => { if (r.episode_id === e.id) count[r.reaction] = (count[r.reaction] || 0) + 1; });
  const total = PRX.reduce((a, k) => a + (count[k] || 0), 0);
  const show = mine && PRX.includes(mine) ? mine : 'heart';
  const rx = ME
    ? `<div class="rxs${RX_OPEN ? ' open' : ''}" role="group" aria-label="React">${RX_OPEN
        // open: the heart itself is the first choice (tap it = heart, and the row folds back up); the rest roll out after it
        ? PRX.map((k, i) => `<button class="rx${i ? '' : ' rx0'}${mine === k ? ' mine' : ''}" data-rx="${k}" style="--k:${i}" aria-pressed="${mine === k}" aria-label="${esc(RX[k].label)}${count[k] ? ` (${count[k]})` : ''}" title="${esc(RX[k].label)}">${RX[k].svg}${count[k] ? `<b>${count[k]}</b>` : ''}</button>`).join('')
        // closed: one button, your reaction (or the heart) + how many reacted
        : `<button class="rx rx0${mine ? ' mine' : ''}" id="rxT" aria-expanded="false" aria-label="React${total ? ` (${total})` : ''}">${RX[show].svg}${total ? `<b>${total}</b>` : ''}</button>`}
      </div>`
    : (total ? `<div class="rxs"><span class="rx rx0">${RX.heart.svg}<b>${total}</b></span></div>` : '');
  const head = `<button class="cmt-t" id="cmtT" aria-expanded="${TALK_OPEN}">${ICON.talk}<span class="d">Comments</span>${n ? `<b>${n}</b>` : ''}<span class="car" aria-hidden="true"></span></button>`;
  let body = '';
  if (TALK_OPEN) {
    if (!ME) body = `<p class="cmt-none"><a href="${BASE}/login/">Log in</a> to read and leave comments.</p>`;
    else if (!cs) body = '<p class="cmt-none">Loading…</p>';
    else body = `${cs.length ? `<ul class="cmts">${cs.map(comment).join('')}</ul>` : '<p class="cmt-none">No comments yet. Get it started.</p>'}
      <form class="cmt-f" id="cmtF"><span class="avw">${face(ME.key)}</span><textarea name="body" rows="1" maxlength="2000" placeholder="Say something about this one…" aria-label="Your comment"></textarea><button class="btn d" type="submit">Post</button></form>`;
  }
  return `<div class="talk">${rx}${waveBox(' wm')}${head}${TALK_OPEN ? `<div class="cmt-b">${body}</div>` : ''}</div>`;
}
function likeBtn(c) {
  const n = (c.likes || []).length, mine = ME && (c.likes || []).includes(ME.key);
  return `<button class="clk${mine ? ' mine' : ''}${n ? ' has' : ''}" data-clike="${c.id}" aria-pressed="${!!mine}" aria-label="Heart${n ? ` (${n})` : ''}">${RX.heart.svg}${n ? `<b>${n}</b>` : ''}</button>`;
}
async function likeComment(id) {
  const c = (COMMENTS[CUR.id] || []).find((x) => x.id === id); if (!c || !ME) return;
  const had = (c.likes ||= []).includes(ME.key);
  c.likes = had ? c.likes.filter((k) => k !== ME.key) : [...c.likes, ME.key];
  const b = view.querySelector(`[data-clike="${id}"]`); if (b) b.outerHTML = likeBtn(c);
  const { error } = had
    ? await sb.from('podcast_comment_likes').delete().eq('comment_id', id).eq('member_key', ME.key)
    : await sb.from('podcast_comment_likes').insert({ comment_id: id, member_key: ME.key });
  if (error) { c.likes = had ? [...c.likes, ME.key] : c.likes.filter((k) => k !== ME.key); const b2 = view.querySelector(`[data-clike="${id}"]`); if (b2) b2.outerHTML = likeBtn(c); toast('Could not save that.'); }
}
function comment(c) {
  const del = ME && (c.author === ME.key || ME.is_commish);
  return `<li class="cmt" data-c="${c.id}">${pFace(c.author, `<span class="avw">${face(c.author)}</span>`)}<div class="cb">
    <div class="ch">${pName(c.author, `<span class="cn d">${esc(NAMES[c.author] || c.author)}</span>`)}<span class="cw">${ago(c.created_at)}</span>${likeBtn(c)}${del ? `<button class="cdel" data-cdel="${c.id}" aria-label="Delete comment">${ICON.trash}</button>` : ''}</div>
    <p>${atText(esc(c.body))}</p></div></li>`;
}
const ago = (d) => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return day(d);
};

// ---------- call the show (every member; the hosts also get the inbox under it) ----------
function callBox() {
  if (!ME) return '';
  return `<section class="callbox" aria-label="Call the show"><button class="cbx" id="call">
    <span class="cbt"><span class="d">Call the show</span><span class="cbd">Not live. Record a question or make a comment, up to 2 minutes. Only the hosts hear it, and if it’s worth it, it could make the next episode.</span></span>
    <span class="cbi" aria-hidden="true">${ICON.phone}</span></button></section>`;
}
// a title too long for one line on a phone rolls sideways to show the rest, then back (like the mini player's song title)
function rollTitle() {
  const h = $('#ttl'); if (!h || !CUR) return;
  h.classList.remove('run'); h.innerHTML = `<span>${esc(CUR.title)}</span>`;
  if (!matchMedia('(max-width:600px)').matches) return;
  const w = h.firstElementChild.offsetWidth;
  if (w - h.clientWidth > 2) {
    // a continuous loop: two copies side by side slide left by one copy's width, so it never stops or jumps back
    const gap = 48;
    h.innerHTML = `<span class="rl"><span>${esc(CUR.title)}</span><span aria-hidden="true">${esc(CUR.title)}</span></span>`;
    h.style.setProperty('--gap', gap + 'px'); h.style.setProperty('--rd', -(w + gap) + 'px'); h.style.setProperty('--rt', ((w + gap) / 40).toFixed(2) + 's');
    h.classList.add('run');
  }
}
let rsz = 0;
addEventListener('resize', () => { rollTitle(); fitHosts(); clearTimeout(rsz); rsz = setTimeout(() => paint(), 200); });
document.fonts?.ready.then(() => { rollTitle(); fitHosts(); });

// ---------- the hosts' call-in inbox ----------
function inbox() {
  if (!HOST) return '';
  const fresh = QS.filter((q) => !q.used).length;
  return `<section class="inbox" id="inbox" aria-label="Call-in questions">
    <h3 class="d">Call-in inbox<span>${QS.length ? `${fresh} new · ${QS.length} total` : 'Nothing yet'}</span></h3>
    ${QS.length ? `<ul>${QS.map((q) => `<li class="q${q.used ? ' used' : ''}" data-q="${q.id}">
      <span class="avw">${face(q.member_key)}</span>
      <span class="qx"><span class="qn d">${esc(NAMES[q.member_key] || q.member_key)}</span><span class="qm">${ago(q.created_at)}${q.dur ? ` · ${clock(q.dur)}` : ''}${q.used ? ' · Used' : ''}</span>${q.note ? `<span class="qt">${esc(q.note)}</span>` : ''}</span>
      <button class="qb qplay" data-qplay="${q.id}" aria-label="Play the question">${ICON.play}</button>
      <button class="qb" data-qused="${q.id}" aria-pressed="${q.used}" aria-label="${q.used ? 'Mark as new' : 'Mark as used'}" title="${q.used ? 'Mark as new' : 'Mark as used'}">${ICON.check}</button>
      <button class="qb" data-qdel="${q.id}" aria-label="Delete the question" title="Delete">${ICON.trash}</button>
    </li>`).join('')}</ul>` : '<p class="cmt-none">When someone calls in a question, it lands here.</p>'}
  </section>`;
}

function row(e) {
  const l = LISTEN[e.id], on = CUR && e.id === CUR.id, playing = mineOn(e) && now().playing;
  const pct = l && e.dur ? Math.min(100, (l.done ? e.dur : l.pos_s) / e.dur * 100) : 0;
  const n = e.plays || 0, c = (COMMENTS[e.id] ? COMMENTS[e.id].length : TALK[e.id]?.comments) || 0;
  const status = l?.done ? '<span class="st">Played</span>' : left(e) ? `<span class="st">${mins(left(e))} left</span>` : '';
  return `<li class="ep${on ? ' cur' : ''}" id="ep-${e.id}">
    <button class="row" data-pick="${e.id}" aria-label="Play ${esc(e.title)}">
      <span class="no d">${e.number != null ? esc(e.number) : '–'}</span>
      <span class="tx">
        <span class="t">${isNew(e) ? '<span class="new d">New</span>' : ''}${esc(e.title)}</span>
        <span class="m">${day(e.published_at)}${e.dur ? ` · ${mins(e.dur)}` : ''}${n ? ` · ${n.toLocaleString()} play${n > 1 ? 's' : ''}` : ''}${status ? ' · ' : ''}${status}</span>
        ${pct && !l?.done ? `<span class="prog"><i style="width:${pct.toFixed(1)}%"></i></span>` : ''}
      </span>
      <span class="cc${c ? '' : ' none'}" aria-label="${c} comment${c === 1 ? '' : 's'}">${ICON.talk}<b>${c || ''}</b></span>
      <span class="go${playing ? ' on' : ''}">${playing ? ICON.pause : ICON.play}</span>
    </button>
    ${HOST ? `<button class="ed" data-edit="${e.id}" aria-label="Edit ${esc(e.title)}">${ICON.edit}</button>` : ''}
  </li>`;
}

// a row's comment count, in place
function updateCC(e) {
  const b = document.querySelector(`#ep-${e.id} .cc`); if (!b) return;
  const c = (COMMENTS[e.id] ? COMMENTS[e.id].length : TALK[e.id]?.comments) || 0;
  b.classList.toggle('none', !c); b.querySelector('b').textContent = c || '';
}
// hosts stay on one line: when the names don't fit, show faces only
function fitHosts() {
  const h = $('.now .hosts'); if (!h) return;
  h.classList.remove('faces');
  if (h.scrollWidth > h.clientWidth + 1) h.classList.add('faces');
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
  const s = now(), mine = mineOn(e);
  const dur = (mine && s.dur) || e.dur || 0;
  const t = mine ? s.t : (LISTEN[e.id] && !LISTEN[e.id].done ? LISTEN[e.id].pos_s : 0);
  const pct = dur ? Math.min(100, t / dur * 100) : 0;
  $('#fill').style.width = pct + '%'; $('#knob').style.left = pct + '%';
  $('#bar').setAttribute('aria-valuemax', Math.round(dur)); $('#bar').setAttribute('aria-valuenow', Math.round(t));
  $('#tNow').textContent = clock(t); $('#tAll').textContent = dur ? clock(dur) : '';
  const playing = mine && s.playing;
  $('.now')?.classList.toggle('live', !!playing);
  wave(!!playing);
  syncRow(e);
  const pp = $('#pp'); if (pp.dataset.on !== String(playing)) { pp.dataset.on = String(playing); pp.innerHTML = playing ? ICON.pause : ICON.play; pp.setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
}
// keep a list row's progress line (and "N left") with the football: drag it back to the start and the row follows
function syncRow(e) {
  const li = e && document.getElementById('ep-' + e.id); if (!li) return;
  const l = LISTEN[e.id], tx = li.querySelector('.tx'); if (!tx) return;
  const pct = l && !l.done && e.dur ? Math.min(100, l.pos_s / e.dur * 100) : 0;
  let pr = tx.querySelector('.prog');
  if (!pct) { pr?.remove(); }
  else {
    if (!pr) { pr = document.createElement('span'); pr.className = 'prog'; pr.innerHTML = '<i></i>'; tx.appendChild(pr); }
    const w = pct.toFixed(1) + '%'; if (pr.firstChild.style.width !== w) pr.firstChild.style.width = w;
  }
  const st = tx.querySelector('.st'); if (st && !l?.done) { const m = left(e); if (m) st.textContent = `${mins(m)} left`; }
}
const notesFold = () => { const n = $('#notes'), m = $('#more'); if (n && m) { m.hidden = n.scrollHeight <= n.clientHeight + 2; } };


// ---------- the sound lines: the bars follow the episode's loudness ----------
// Each bar is a slice of time around the playhead (the middle bar = now), so the lines move with the voices.
// The loudness is worked out once, in the host's browser at upload (peaksOf), and saved in podcast_peaks.
// No peaks saved yet = the bars just bob while it plays.
async function loadPeaks(e) {
  if (!e || e.id in PEAKS) return;
  PEAKS[e.id] = null;
  const { data } = await sb.from('podcast_peaks').select('peaks').eq('episode_id', e.id).maybeSingle();
  if (data?.peaks) { PEAKS[e.id] = unpack(data.peaks); if (CUR?.id === e.id) paint(); }
}
const unpack = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const pack = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const PRATE = 10, LAG = 0.18;   // readings a second; how far apart (s) the bars sit in time
function wave(on) {
  const box = [...document.querySelectorAll('.now .wave')].find((b) => b.offsetParent), pk = CUR && PEAKS[CUR.id];
  document.querySelectorAll('.now .wave').forEach((b) => b.classList.add('sync'));
  cancelAnimationFrame(waveRaf); waveRaf = 0;
  if (!box) return;
  const bars = [...box.children], mid = (bars.length - 1) / 2, rest = (el) => 0.12 + 0.5 * (+el.style.getPropertyValue('--h') || 0.4);
  const cur = bars.map((el) => { const m = /scaleY\(([\d.]+)\)/.exec(el.style.transform); return m ? +m[1] : rest(el); });
  const at = (t) => { const x = t * PRATE, i = Math.floor(x), f = x - i; const a = pk[i] || 0, b = pk[i + 1] || 0; return (a + (b - a) * f) / 255; };
  // no saved loudness: a made-up voice (syllables ~5 a second, short pauses between phrases)
  let talk = true, until = 0, syl = 0, sylAt = 0, sylLen = 0.2;
  const fake = (t) => {
    if (t > until) { talk = !talk; until = t + (talk ? 0.8 + Math.random() * 2.2 : 0.12 + Math.random() * 0.45); }
    if (!talk) return 0.04;
    if (t > sylAt + sylLen) { sylAt = t; sylLen = 0.12 + Math.random() * 0.16; syl = 0.45 + Math.random() * 0.55; }
    return syl * Math.sin(Math.PI * Math.min(1, (t - sylAt) / sylLen));
  };
  const jit = bars.map(() => 1), jitAt = { t: 0 };
  const step = (ms) => {
    const sec = ms / 1000, t = on && mineOn(CUR) ? now().t : 0;
    if (sec - jitAt.t > 0.06) { jitAt.t = sec; bars.forEach((_, i) => { jit[i] = 0.55 + Math.random() * 0.45; }); }   // every bar flickers on its own, like a meter
    const lvl = on ? (pk ? null : fake(sec)) : 0;
    let still = true;
    bars.forEach((el, i) => {
      const shape = 1 - Math.abs(i - mid) / (mid + 1) * 0.45;   // a little taller in the middle
      const goal = on ? 0.08 + 0.92 * (pk ? at(Math.max(0, t + (i - mid) * 0.04)) : lvl) * jit[i] * shape : rest(el);
      cur[i] += (goal - cur[i]) * (goal > cur[i] ? 0.75 : 0.4);   // snaps up, drops fast
      if (Math.abs(goal - cur[i]) > 0.003) still = false;
      el.style.transform = `scaleY(${Math.max(0.04, cur[i]).toFixed(3)})`;
    });
    if (on || !still) waveRaf = requestAnimationFrame(step);
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (on || cur.some((c, i) => Math.abs(c - rest(bars[i])) > 0.003)) waveRaf = requestAnimationFrame(step);
}
// loudness of an audio file, 10 readings a second, 0-255 (decoded at a low sample rate so a long episode fits in memory)
async function peaksOf(blob) {
  const buf = await blob.arrayBuffer();
  let ab = null;
  for (const sr of [3000, 8000, 22050]) {
    try { ab = await new OfflineAudioContext(1, sr, sr).decodeAudioData(buf.slice(0)); break; } catch (e) { ab = null; }
  }
  if (!ab) throw new Error('Could not read the sound.');
  const n = Math.ceil(ab.duration * PRATE), win = Math.max(1, Math.floor(ab.sampleRate / PRATE)), ch = [];
  for (let c = 0; c < Math.min(2, ab.numberOfChannels); c++) ch.push(ab.getChannelData(c));
  const rms = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0, k = 0;
    for (const d of ch) for (let j = i * win, e = Math.min(d.length, j + win); j < e; j++) { sum += d[j] * d[j]; k++; }
    rms[i] = k ? Math.sqrt(sum / k) : 0;
  }
  const sorted = Float32Array.from(rms).sort(), top = sorted[Math.floor(sorted.length * 0.98)] || 1;
  return Uint8Array.from(rms, (v) => Math.round(255 * Math.min(1, Math.sqrt(v / top))));
}
// hosts: how many episodes still have no sound lines (the "Build sound lines" button shows only then)
async function peaksMissing() {
  const { data, error } = await sb.from('podcast_peaks').select('episode_id');
  if (error || !Array.isArray(data)) return 0;   // table not there yet (migration not run)
  const have = new Set(data.map((r) => r.episode_id));
  return EPS.filter((e) => !have.has(e.id)).length;
}
async function savePeaks(id, u8) {
  const { error } = await sb.from('podcast_peaks').upsert({ episode_id: id, rate: PRATE, peaks: pack(u8) });
  if (!error) PEAKS[id] = u8;
  return !error;
}
// hosts: work out the sound lines for episodes uploaded before they existed (reads each file from R2)
async function buildPeaks() {
  const { data } = await sb.from('podcast_peaks').select('episode_id');
  const have = new Set((data || []).map((r) => r.episode_id)), todo = EPS.filter((e) => !have.has(e.id));
  if (!todo.length) { toast('Every episode has its sound lines.'); return; }
  let done = 0;
  for (const e of todo) {
    toast(`Sound lines: ${done + 1} of ${todo.length}…`, 60000);
    try {
      const r = await fetch(await signedUrl(e)); if (!r.ok) throw new Error(r.status);
      if (await savePeaks(e.id, await peaksOf(await r.blob()))) done++;
    } catch (x) { toast(`Could not read “${e.title}”. The R2 bucket may need to allow the site to read it (CORS).`, 8000); return; }
  }
  toast(`Sound lines done for ${done} episode${done === 1 ? '' : 's'}.`); paint();
}

// ---------- playing ----------
async function signedUrl(e) {
  if (OPEN) { urlFor = e.id; urlAt = Date.now(); return `${PODCAST.audioUrl.replace(/\/$/, '')}/${e.file_key.split('/').map(encodeURIComponent).join('/')}`; }
  if (urlFor === e.id && urlLast && Date.now() - urlAt < 5 * 3600e3) return urlLast;
  const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'play', id: e.id } });
  if (error || !data?.url) throw new Error(data?.error || 'Could not open that episode.');
  urlFor = e.id; urlAt = Date.now(); urlLast = data.url;
  return data.url;
}

const counted = new Set();   // one play per episode per page visit, however often it's paused and resumed
async function play(e, from) {
  const url = await signedUrl(e);
  if (!counted.has(e.id)) {
    counted.add(e.id);
    sb.rpc('podcast_play', { ep: e.id }).then(({ data }) => { if (typeof data === 'number') e.plays = data; }, () => {});   // the row shows it on the next page load (owner: no flash)
    track('podcast', e.id);   // member or guest + rough area, for Settings > Analytics (src/lib/track.js)
  }
  const l = LISTEN[e.id];
  const start = from ?? (l && !l.done ? l.pos_s : 0);
  SP().pod({ id: e.id, title: e.title, num: e.number, season: e.season, url, start, dur: e.dur || 0, rate: speed, member: ME?.key || null });
}

async function toggle() {
  if (!CUR) return;
  try {
    if (mineOn(CUR)) { SP().toggle('pod'); return; }
    await play(CUR);
  } catch (err) { toast(err.message || 'Could not play that episode.'); paint(); }
}

function pick(id) {
  const e = EPS.find((x) => x.id === id); if (!e) return;
  if (CUR?.id === id) { toggle(); return; }
  CUR = e;
  history.replaceState(null, '', `#ep-${id}`);
  redrawPlayer();
  toggle();
  if (TALK_OPEN && ME && !COMMENTS[id]) loadComments(id).then(redrawPlayer);
}

// the player's news: redraw the moving parts, keep your place in the list, flip the row's play / bars
let wasOn = null, wasId = null;
SP()?.on?.((s) => {
  if (s.pod && ME) {
    const id = s.pod.id, done = !!(s.dur && s.t > s.dur - 30);
    LISTEN[id] = { ...(LISTEN[id] || {}), episode_id: id, pos_s: done ? 0 : Math.floor(s.t), done: !!(done || LISTEN[id]?.done) };
  }
  if (!view || !CUR) return;
  paint();
  const on = !!(s.playing && s.pod), id = s.pod?.id || null;
  if (on === wasOn && id === wasId) return;
  wasOn = on; wasId = id;
  document.querySelectorAll('.ep .go').forEach((g) => {
    const me = on && g.closest('.ep')?.id === 'ep-' + id;
    if (g.classList.contains('on') !== me) { g.classList.toggle('on', me); g.innerHTML = me ? ICON.pause : ICON.play; }
  });
  const tag = $('.now .tag'); if (tag && on && id === CUR.id) tag.textContent = 'Now playing';
});

// ---------- seeking ----------
function seekTo(clientX) {
  const bar = $('#bar'); const r = bar.getBoundingClientRect();
  const mine = mineOn(CUR), dur = (mine && now().dur) || CUR.dur || 0; if (!dur) return;
  const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * dur;
  if (mine) SP().seek('pod', t);
  else { LISTEN[CUR.id] = { ...(LISTEN[CUR.id] || {}), pos_s: t, done: false }; paint(); }
}
let drag = false;
// the drag ends on ANY let-go, wherever it happens (it used to stick to the cursor when the button came up somewhere else)
// touch: only the football itself moves it (a thumb scrolling past the line jumped the episode, owner); it moves by how far
// you pull, so grabbing it doesn't jump. A mouse can still click anywhere on the line.
let grab = 0;
view?.addEventListener('pointerdown', (ev) => {
  const bar = ev.target.closest('#bar'); if (!bar || ev.button) return;
  const touch = ev.pointerType !== 'mouse', knob = ev.target.closest('#knob');
  if (touch && !knob) return;
  drag = true; try { bar.setPointerCapture(ev.pointerId); } catch {}
  if (touch) { const r = $('#knob').getBoundingClientRect(); grab = ev.clientX - (r.left + r.width / 2); ev.preventDefault(); }
  else { grab = 0; seekTo(ev.clientX); }
});
addEventListener('pointermove', (ev) => { if (!drag) return; if (ev.pointerType === 'mouse' && !ev.buttons) { drag = false; return; } seekTo(ev.clientX - grab); });
['pointerup', 'pointercancel', 'blur'].forEach((t) => addEventListener(t, () => { drag = false; }));
view?.addEventListener('lostpointercapture', () => { drag = false; });
view?.addEventListener('keydown', (ev) => {
  if (!ev.target.closest('#bar') || !mineOn(CUR)) return;
  if (ev.key === 'ArrowLeft') { SP().skip(-15); ev.preventDefault(); }
  if (ev.key === 'ArrowRight') { SP().skip(30); ev.preventDefault(); }
});

view?.addEventListener('click', (ev) => {
  noteTap(ev);
  const b = ev.target.closest('button'); if (!b) return;
  if (b.id === 'pp') toggle();
  else if (b.id === 'call') callSheet();
  else if (b.dataset.skip) { if (mineOn(CUR)) SP().skip(+b.dataset.skip); }
  else if (b.id === 'rxT') { RX_OPEN = true; redrawPlayer(); }
  else if (b.dataset.rx) { RX_OPEN = false; react(b.dataset.rx); }
  else if (b.id === 'cmtT') { TALK_OPEN = !TALK_OPEN; redrawPlayer(); if (TALK_OPEN && ME && !COMMENTS[CUR.id]) loadComments(CUR.id).then(redrawPlayer); }
  else if (b.dataset.clike) likeComment(b.dataset.clike);
  else if (b.dataset.cdel) delComment(b.dataset.cdel, b);
  else if (b.dataset.qplay) playQ(b.dataset.qplay, b);
  else if (b.dataset.qused) markQ(b.dataset.qused);
  else if (b.dataset.qdel) delQ(b.dataset.qdel, b);
  else if (b.id === 'more') { $('#notes').classList.toggle('open'); b.textContent = $('#notes').classList.contains('open') ? 'Less' : 'More'; }
  else if (b.dataset.pick) pick(b.dataset.pick);
  else if (b.dataset.edit) sheet(EPS.find((e) => e.id === b.dataset.edit));
});

addEventListener('click', (e) => { if (RX_OPEN && e.target.isConnected && !e.target.closest('.rxs')) { RX_OPEN = false; redrawPlayer(); } });

// ---------- reactions + comments ----------
async function react(k) {
  if (!ME || !CUR) return;
  const id = CUR.id, had = RXN.find((r) => r.episode_id === id && r.member_key === ME.key);
  RXN = RXN.filter((r) => r !== had);
  if (!had || had.reaction !== k) RXN.push({ episode_id: id, member_key: ME.key, reaction: k });
  redrawPlayer();
  const q = had && had.reaction === k
    ? sb.from('podcast_reactions').delete().eq('episode_id', id).eq('member_key', ME.key)
    : sb.from('podcast_reactions').upsert({ episode_id: id, member_key: ME.key, reaction: k });
  const { error } = await q;
  if (error) { toast('Could not save that reaction.'); await refresh(); }
}
view?.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'cmtF') return;
  ev.preventDefault();
  const f = ev.target, body = f.body.value.trim(); if (!body || !CUR) return;
  const btn = $('button', f); btn.disabled = true;
  const { data, error } = await sb.from('podcast_comments').insert({ episode_id: CUR.id, author: ME.key, body }).select().single();
  btn.disabled = false;
  if (error) { toast('Could not post that comment.'); return; }
  (COMMENTS[CUR.id] ||= []).push(data);
  TALK[CUR.id] = { ...(TALK[CUR.id] || {}), comments: COMMENTS[CUR.id].length };
  redrawPlayer(); updateCC(CUR);
});
view?.addEventListener('keydown', (ev) => {
  const t = ev.target; if (t.form?.id !== 'cmtF' || t.name !== 'body') return;
  if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); t.form.requestSubmit(); }
});
view?.addEventListener('input', (ev) => { const t = ev.target; if (t.form?.id === 'cmtF') { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } });
async function delComment(id, b) {
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.classList.add('sure'); b.setAttribute('aria-label', 'Tap again to delete'); setTimeout(() => { b.dataset.sure = ''; b.classList.remove('sure'); }, 3000); return; }
  const { error } = await sb.from('podcast_comments').delete().eq('id', id);
  if (error) { toast('Could not delete that comment.'); return; }
  COMMENTS[CUR.id] = (COMMENTS[CUR.id] || []).filter((c) => c.id !== id);
  TALK[CUR.id] = { ...(TALK[CUR.id] || {}), comments: COMMENTS[CUR.id].length };
  redrawPlayer(); updateCC(CUR);
}

// ---------- the call-in inbox (hosts) ----------
const qAud = new Audio(); let qOn = null;
qAud.onended = qAud.onpause = () => { const b = qOn && view.querySelector(`[data-qplay="${qOn}"]`); if (b) b.innerHTML = ICON.play; qOn = null; };
async function playQ(id, b) {
  if (qOn === id) { qAud.pause(); return; }
  try {
    const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'question', action: 'play', id } });
    if (error || !data?.url) throw new Error(data?.error || 'Could not open that question.');
    if (now().playing) SP().toggle(now().who);        // the show pauses while a question plays
    qAud.pause(); qOn = id; qAud.src = data.url; await qAud.play(); b.innerHTML = ICON.pause;
    const q = QS.find((x) => x.id === id);
    if (q && !q.played_at) { q.played_at = new Date().toISOString(); sb.from('podcast_questions').update({ played_at: q.played_at }).eq('id', id).then(() => {}); }
  } catch (x) { toast(x.message || 'Could not play that question.'); }
}
async function markQ(id) {
  const q = QS.find((x) => x.id === id); if (!q) return;
  q.used = !q.used; redraw();
  const { error } = await sb.from('podcast_questions').update({ used: q.used }).eq('id', id);
  if (error) { q.used = !q.used; redraw(); toast('Could not save that.'); }
}
async function delQ(id, b) {
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.classList.add('sure'); b.setAttribute('aria-label', 'Tap again to delete'); setTimeout(() => { b.dataset.sure = ''; b.classList.remove('sure'); }, 3000); return; }
  const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'question', action: 'delete', id } });
  if (error || !data?.ok) { toast(data?.error || 'Could not delete that question.'); return; }
  QS = QS.filter((q) => q.id !== id); redraw();
}

// ---------- call in: record a question in the browser ----------
const pickType = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
const Q_SECS = 120;
function callSheet() {
  if (!ME) { location.href = `${BASE}/login/`; return; }
  sh.innerHTML = `<button class="x" id="shX" aria-label="Close">${ICON.x}</button>
    <h2 class="d">Call the show</h2>
    <p class="lede">Leave a message for the show, up to 2 minutes. Only the hosts hear it, and they may play it on the next episode.</p>
    <div class="rec" id="rec">
      <button class="recb" id="recb" aria-label="Start recording">${ICON.phone}</button>
      <div class="rect"><span class="d" id="rclock">0:00</span><span id="rhint">Tap to start recording</span></div>
    </div>
    <div class="rmeter" id="rmeter" hidden><i id="rlvl"></i></div>
    <audio id="rplay" controls hidden></audio>
    <label class="f" id="rnoteF" hidden><span>A note for the hosts (optional)</span><input id="rnote" maxlength="200" placeholder="Re: the Week 14 trade"></label>
    <p class="err" id="err" role="alert"></p>
    <div class="acts" id="racts" hidden><button class="btn d ghost" type="button" id="again">Record again</button><button class="btn d" type="button" id="send">Send it in</button></div>`;
  ov.classList.add('open'); document.documentElement.classList.add('pc-lock');
  $('#shX', sh).onclick = () => { stopRec(true); close(); };
  let rec = null, chunks = [], stream = null, t0 = 0, tick = 0, blob = null, secs = 0, ctx = null, raf = 0;
  const err = $('#err', sh), btn = $('#recb', sh);
  const stopRec = (drop) => {
    clearInterval(tick); cancelAnimationFrame(raf);
    if (rec && rec.state !== 'inactive') { if (drop) rec.ondataavailable = rec.onstop = null; rec.stop(); }
    stream?.getTracks().forEach((t) => t.stop()); if (stream) micOff(); ctx?.close?.().catch(() => {}); stream = null; ctx = null;
  };
  sheet.stopRec = stopRec;
  btn.onclick = async () => {
    err.textContent = '';
    if (rec && rec.state === 'recording') { stopRec(false); return; }
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { err.textContent = 'This browser can’t record. Try Safari or Chrome.'; return; }
    micOn();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { micOff(); err.textContent = 'Allow the microphone to record a question.'; return; }
    const type = pickType();
    rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); chunks = []; blob = null;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      blob = new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] });
      secs = Math.round((Date.now() - t0) / 1000);
      btn.classList.remove('on'); btn.setAttribute('aria-label', 'Record again'); btn.hidden = true;
      $('#rhint', sh).textContent = 'Have a listen, then send it in.';
      $('#rmeter', sh).hidden = true;
      const a = $('#rplay', sh); a.src = URL.createObjectURL(blob); a.hidden = false;
      $('#rnoteF', sh).hidden = false; $('#racts', sh).hidden = false;
    };
    rec.start(250); t0 = Date.now(); btn.classList.add('on'); btn.setAttribute('aria-label', 'Stop recording');
    $('#rhint', sh).textContent = 'Recording… tap to stop';
    tick = setInterval(() => { const s = (Date.now() - t0) / 1000; $('#rclock', sh).textContent = clock(s); if (s >= Q_SECS) stopRec(false); }, 250);
    // a little level meter so you can see it hears you
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(an.fftSize); $('#rmeter', sh).hidden = false;
      const loop = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); $('#rlvl', sh).style.width = Math.min(100, m / 64 * 100) + '%'; raf = requestAnimationFrame(loop); };
      loop();
    } catch {}
  };
  $('#again', sh).onclick = () => {
    blob = null; $('#rplay', sh).hidden = true; $('#rplay', sh).removeAttribute('src'); $('#racts', sh).hidden = true; $('#rnoteF', sh).hidden = true;
    btn.hidden = false; $('#rclock', sh).textContent = '0:00'; btn.click();
  };
  $('#send', sh).onclick = async (ev) => {
    if (!blob) return; const b = ev.currentTarget; b.disabled = true; err.textContent = '';
    try {
      const { data: up, error: ue } = await sb.functions.invoke('r2-file', { body: { kind: 'question', action: 'upload', type: blob.type, size: blob.size } });
      if (ue || !up?.url) throw new Error(up?.error || (await ue?.context?.json?.().catch(() => null))?.error || 'Could not send it. Try again.');
      b.textContent = 'Sending…';
      await put(up.url, blob, up.type, () => {});
      const { error } = await sb.from('podcast_questions').insert({ member_key: ME.key, file_key: up.key, file_type: up.type, dur: secs, note: $('#rnote', sh).value.trim() || null });
      if (error) throw error;
      close(); toast('Sent. The hosts have it.');
      if (HOST) refresh();
    } catch (x) { err.textContent = x.message || String(x); b.disabled = false; b.textContent = 'Send it in'; }
  };
}
// host tools sit behind one gear button: New episode, Edit episodes (pencils on); "Done editing" shows while editing
const setEditing = (on) => { EDITING = on; const b = $('#edit'); b.textContent = on ? 'Done' : 'Edit'; b.setAttribute('aria-pressed', on); view.classList.toggle('editing', on); };
$('#edit')?.addEventListener('click', () => setEditing(!EDITING));

// ---------- hosts: add / edit / delete ----------
const ov = $('#ov'), sh = $('#sh');
function close() { sheet.stopRec?.(true); sheet.stopRec = null; ov.classList.remove('open'); document.documentElement.classList.remove('pc-lock'); sh.innerHTML = ''; }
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
      if (mineOn(e)) SP().close();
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
        $('#up', sh).hidden = false; $('#utx', sh).textContent = 'Reading the sound…';
        const pk = await peaksOf(f).catch(() => null);
        const { data: up, error: ue } = await sb.functions.invoke('r2-file', { body: { kind: 'podcast', action: 'upload', name: f.name, type: f.type, size: f.size } });
        if (ue || !up?.url) throw new Error(up?.error || (await ue?.context?.json?.().catch(() => null))?.error || 'Could not start the upload.');
        $('#up', sh).hidden = false;
        await put(up.url, f, up.type, (p) => { $('#ubar', sh).style.width = (p * 100).toFixed(1) + '%'; $('#utx', sh).textContent = `Uploading… ${Math.round(p * 100)}%`; });
        const { data: row, error } = await sb.from('podcast_episodes').insert({ ...fields, file_key: up.key, file_type: up.type, file_size: f.size, dur }).select('id').single();
        if (!error && pk) await savePeaks(row.id, pk);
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
$('#peaks')?.addEventListener('click', () => buildPeaks().then(() => peaksMissing().then((n) => { $('#peaks').hidden = !n; })));

// ---------- start ----------
async function refresh() {
  try { await load(); if (TALK_OPEN && ME && CUR) await loadComments(CUR.id); keepPlace(() => { draw(); notesFold(); rollTitle(); }); }
  catch (x) { if (view) view.innerHTML = `<div class="empty">Couldn't load the episodes. ${esc(x.message || '')}</div>`; }
}
async function start() {
  if (!view) return;
  ME = await currentMember().catch(() => null);
  if (!ME && !OPEN) { draw(); return; }
  await refresh();
  if (TALK_OPEN && ME && CUR && !COMMENTS[CUR.id]) { await loadComments(CUR.id); redrawPlayer(); }
  if (TALK_OPEN && location.hash.startsWith('#ep-')) { document.querySelector('.talk .cmts li:last-child, .talk')?.scrollIntoView({ block: 'center' }); return; }
  if (location.hash.startsWith('#ep-') || location.hash === '#inbox') document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: location.hash === '#inbox' ? 'start' : 'center' });
}
addEventListener('s4-auth', async () => { ME = await currentMember({ fresh: true }).catch(() => null); ME || OPEN ? refresh() : draw(); });
addEventListener('resize', notesFold);
mentionsOn('#cmtF textarea');   // @name in a comment bells that member (migration 046)
start();
