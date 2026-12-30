// The Press Room page (src/pages/press-room/[...who].astro): plays a posted press conference (press_conferences, migration 075)
// through that member's avatar, with the ones that go with it as tiles over it and older groups under it. The page always opens on all of
// them (all4: the newest group as equal big tiles, older groups under it); nothing plays or counts as opened until one is tapped. The commish can take one down, put it back or delete it.
import { opened } from './notices.js';
import { stage } from './press-stage.js';
import { player, rail } from './press-player.js';
import { unpack } from './press-tape.js';
import { currentMember, sb } from './supabase.js';
import { PRESS } from '../data/league.js';
import { talk, talkOn } from './press-talk.js';
import { heard, watched } from './press-watched.js';
import { recordWraps, wraps } from './press-closer.js';

const $ = (id) => document.getElementById(id), root = $('pm'), BASE = root.dataset.base;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HOME = `${BASE}/press-room/`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const posted = (p) => `<span>Posted </span>${new Date(p.posted_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy">`;
const FRAME = PRESS.frame.on ? PRESS.frame : null, calm = matchMedia('(prefers-reduced-motion: reduce)');
let WRAPS = {}, ALL = [], NAMES = {}, HEARD = new Set(), OPENED = new Set(), boss = false, ME = null, P = null, film = null, starts = [], lead = 0, turn = 0, toTalk = new URLSearchParams(location.search).has('talk');
const called = (p) => `${(NAMES[p.member_key] || p.member_key).toLowerCase().replace(/^./, (c) => c.toUpperCase())} on ${p.topic}`;

const micFor = (id) => root.querySelectorAll('.pr-mk').forEach((g) => g.classList.toggle('on', g.dataset.mic === id));
function part(p) {
  const by = p?.kind === 'a' ? null : p?.by; $('pmTag').hidden = !by; micFor(by?.mic);
  if (by) { $('pmTag').firstElementChild.textContent = by.name; $('pmTag').lastElementChild.textContent = by.from; }
}
function tick(t, dur) {
  $('pmPos').value = Math.round(1000 * t / dur); rail($('pmPos'), t / dur); $('pmTime').textContent = `${clock(t)} / ${clock(dur)}`;
  const at = t > lead && t < lead + P.dur ? starts.findLastIndex((s) => t - lead >= s - .05) : -1; $('pmQs').querySelectorAll('li').forEach((li, i) => li.classList.toggle('now', i === at));
}
// what goes round the recording: the theme, then his sign-off (once it's recorded), the cameras and the theme again
function frame(p) {
  if (!FRAME) return {};
  const w = WRAPS[p.member_key], { name, from, mic } = PRESS.reporters.find((r) => r.id === FRAME.wrap.by);
  return { before: [{ kind: 'open', src: `${BASE}/press/open.mp3`, dur: FRAME.open.dur }],
    after: [...(w ? [{ kind: 'wrap', src: w.url, dur: w.dur, by: { name: w.name || name, from, mic } }] : []), { kind: 'close', src: `${BASE}/press/close.mp3`, dur: FRAME.close.dur }] };
}
const full = (p) => { const { before = [], after = [] } = frame(p); return [...before, ...after].reduce((s, g) => s + g.dur, p.dur); };
// the title card comes and goes with the theme, and a camera flash goes off with every click
let was = { kind: '', t: 0 };
function piece(kind, t) {
  const f = FRAME?.[kind], card = kind === 'open' ? t > .01 && t < f.hit + .1 : kind === 'close' && t > f.card;
  $('pmCard').classList.toggle('up', card);
  if (f?.clicks && !film.paused && !calm.matches) f.clicks.forEach((c, i) => { if (t >= c && t - c < .2 && !(was.kind === kind && was.t >= c)) flash(i); });
  was = { kind, t };
}
const SPOTS = [[14, 70], [84, 62], [38, 88], [92, 86], [62, 76]];
function flash(i) { const el = document.createElement('i'), [x, y] = SPOTS[i % SPOTS.length]; el.style.cssText = `left:${x}%;top:${y}%`; el.onanimationend = () => el.remove(); $('pmFlash').append(el); }
function playing(on) { root.classList.toggle('on', on); $('pmPlay').dataset.k = on ? 'pause' : 'play'; $('pmPlay').setAttribute('aria-label', on ? 'Pause' : 'Play'); }

// his headline stays on one line: a long one shrinks a bit first, and only wraps when that isn't enough
function oneLine() {
  const h = $('pmName'); h.style.cssText = 'white-space:nowrap'; const w = h.scrollWidth;
  if (w > h.clientWidth) { const px = Math.floor(parseFloat(getComputedStyle(h).fontSize) * h.clientWidth / w * 10) / 10; h.style.cssText = px >= 14 ? `white-space:nowrap;font-size:${px}px` : 'text-wrap:balance'; }
}
document.fonts?.ready.then(oneLine); addEventListener('resize', oneLine);

async function show(p) {
  const mine = ++turn; film?.stop(); film = null; playing(false); P = p; $('pmScene').innerHTML = ''; $('pmTag').hidden = true; $('pmCard').classList.remove('up');
  root.classList.remove('all'); $('pmAll').hidden = true; $('pmAll').innerHTML = ''; root.querySelector('.pm-main').hidden = false; backs(false); OPENED.add(p.id);
  $('pmName').textContent = called(p); $('pmDate').textContent = `${p.event && ALL.filter((o) => o.event === p.event).length < 2 ? `${p.event} · ` : ''}Posted ${day(p.posted_at)}`; $('pmQs').innerHTML = ''; $('pmTime').textContent = ''; tools(); list(); const said = talk($('pmTalk'), p, ME, NAMES).catch(() => {});
  $('pmShare').hidden = !!p.down; $('pmShare').lastElementChild.textContent = ''; oneLine(); $('pmWho').hidden = true; if (ME) watched($('pmWho'), p, NAMES, boss);
  opened({ press: p.id });
  // opened: it comes off the count on the menu tile, on all his devices
  if (ME && ME.key !== p.member_key && !p.down) sb.from('press_seen').upsert({ conference_id: p.id }, { onConflict: 'member_key,conference_id', ignoreDuplicates: true }).then(() => window.dispatchEvent(new CustomEvent('s4-press-seen')));
  const [art, row] = await Promise.all([
    fetch(`${BASE}/press-stage/${encodeURIComponent(p.member_key)}/`).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
    sb.from('press_conferences').select('audio_url, clip').eq('id', p.id).maybeSingle(),
  ]);
  if (mine !== turn) return;
  $('pmScene').innerHTML = art; const svg = $('pmScene').querySelector('svg');
  if (!svg || !row.data) { $('pmDate').textContent = 'This one didn’t load. Try again in a minute.'; return; }
  const tape = unpack(row.data.clip), qs = [...new Map(tape.parts.map((q) => [q.i, q])).values()];
  P = { ...p, audio_url: row.data.audio_url }; starts = qs.map((q) => tape.parts.find((o) => o.i === q.i).at); lead = frame(p).before?.[0].dur || 0;
  $('pmCardN').textContent = NAMES[p.member_key] || p.member_key; $('pmCardT').textContent = p.topic[0].toUpperCase() + p.topic.slice(1);
  $('pmQs').innerHTML = qs.map((q, n) => `<li><button class="pm-j" data-n="${n}"><span class="pr-d">${n + 1}</span><span><b>${esc(q.by.name)}</b>${esc(q.text)}</span></button></li>`).join('');
  // from a bell notice (?talk=1): straight to the comments, once the questions over them are in
  if (toTalk) { toTalk = false; said.then(() => $('pmTalk').scrollIntoView({ block: 'center' })); }
  // who pressed play and how much he heard, for the roll call; never the speaker's own plays
  const ear = ME && ME.key !== p.member_key && !p.down ? heard(p.id, tape.dur) : null;
  film = player(stage(svg), { part, tick, piece, heard: ear?.at, end: () => film.seek(0), state(on) { playing(on); if (on) { ear?.play(); if (ear && !HEARD.has(p.id)) { HEARD.add(p.id); list(); } } else if (ME) watched($('pmWho'), p, NAMES, boss); } });
  film.rest(tape.parts[0].rest); film.load(tape, P.audio_url, frame(p));
}
// a team song, the radio or the podcast steps aside
const hush = () => { try { const s = window.S4Song.state(); if (s.playing) window.S4Song.toggle(s.who); } catch {} };
const play = () => { hush(); film?.play().catch((e) => { if (e.name !== 'AbortError') $('pmDate').textContent = 'The sound didn’t load. Try again in a minute.'; }); };
$('pmStage').onclick = $('pmPlay').onclick = () => (film?.paused ? play() : film?.pause());
$('pmPos').oninput = () => film?.seek($('pmPos').value / 1000);
$('pmQs').onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b || !film) return; film.jump(starts[b.dataset.n]); play(); };

// tiles: the group being watched sits over the player (only when it has more than one), the older groups at the bottom
const tile = (p) => `<li><button class="pm-t" data-id="${p.id}"${p.id === P?.id ? ' aria-current="true"' : ''}>${face(p.member_key)}<span><b class="pr-d">${esc(NAMES[p.member_key] || p.member_key)}</b><small>${esc(p.topic[0].toUpperCase() + p.topic.slice(1))}</small><small class="pm-when">${posted(p)}</small></span>${mark(p)}</button></li>`;
const tiles = (g) => `<ul class="pm-tiles">${g.map(tile).join('')}</ul>`;
// New = he hasn't opened it yet (press_seen), for its first PRESS.newDays days
const isNew = (p) => !!ME && ME.key !== p.member_key && !HEARD.has(p.id) && !OPENED.has(p.id) && Date.now() - Date.parse(p.posted_at) < PRESS.newDays * 864e5;
const mark = (p) => (p.down ? '<i class="pr-d off">Taken down</i>' : isNew(p) ? '<i class="pr-d">New</i>' : '');
const newest = (a, b) => Date.parse(b.posted_at) - Date.parse(a.posted_at);
const groupOf = (p) => (p?.event ? ALL.filter((o) => o.event === p.event).sort(newest) : p ? [p] : []);
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// the newest group's front page: the same size for everybody, newest first
const big = (p) => `<li><button class="pm-b" data-id="${p.id}"><span class="pm-pic"><img src="${BASE}/press/${esc(p.member_key)}.webp" alt="">${mark(p)}<span class="pm-go">${PLAY}</span></span>
  <span class="pm-w"><b class="pr-d">${esc(NAMES[p.member_key] || p.member_key)}</b><span>${esc(p.topic[0].toUpperCase() + p.topic.slice(1))}</span><small>${clock(full(p))}${HEARD.has(p.id) ? `<em>${OK}Watched</em>` : ''}</small><small class="pm-day">${posted(p)}</small></span></button></li>`;
const backs = (off) => root.querySelectorAll('.pm-back').forEach((b) => { b.hidden = off; });
function all4(g) {
  turn++; film?.stop(); film = null; playing(false); P = null; $('pmScene').innerHTML = ''; root.classList.add('all');
  root.querySelector('.pm-main').hidden = true; backs(true); $('pmSet').hidden = true; $('pmAll').hidden = false;
  $('pmAll').innerHTML = `<h2 class="pr-d">${esc(g[0].event || 'Latest')}</h2><ul data-n="${g.length}">${g.map(big).join('')}</ul>`; older(g[0].event, g[0].id);
}
function list() {
  const mine = groupOf(P);
  $('pmSet').hidden = mine.length < 2; $('pmSet').innerHTML = mine.length < 2 ? '' : `<div class="pm-sh"><h2 class="pr-d">${esc(P.event)}</h2></div>${tiles(mine)}`;
  older(P?.event);
}
function older(ev, id = P?.id) {
  const groups = new Map(); ALL.forEach((p) => { if ((ev && p.event === ev) || p.id === id) return; const k = p.event || ''; groups.set(k, [...(groups.get(k) || []), p]); });
  const rest = [...groups].filter(([, g]) => g.length); $('pmOld').hidden = !rest.length;
  $('pmList').innerHTML = rest.map(([k, g]) => `${k ? `<h3 class="pr-d">${esc(k)}</h3>` : ''}${tiles(g.sort(newest))}`).join('');
}
$('pmSet').onclick = $('pmList').onclick = $('pmAll').onclick = (e) => {
  const b = e.target.closest('[data-id]'); if (!b || b.dataset.id === P?.id) return; const up = !!b.closest('#pmSet');
  history[P ? 'replaceState' : 'pushState'](null, '', `#p-${b.dataset.id}`); fromHash();
  if (up) $('pmSet').querySelector('[aria-current]')?.focus({ preventScroll: true }); else scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
root.querySelectorAll('.pm-back').forEach((b) => { b.onclick = () => { history.pushState(null, '', HOME); fromHash(); scrollTo(0, 0); }; });
const fromHash = () => {
  const at = ALL.find((o) => location.hash === `#p-${o.id}`), p = at || ALL.find((o) => !o.down) || ALL[0], g = groupOf(p);
  if (!at && p) all4(g); else if (p && p.id !== P?.id) show(p);
};
addEventListener('popstate', fromHash);
// Share: /press-room/<key>/ so the text shows his picture (src/lib/share.js); the # says which one. A phone opens its share sheet, a computer copies the link.
$('pmShare').onclick = async () => {
  const url = `${location.origin}${HOME}${P.member_key}/#p-${P.id}`, text = `${called(P).split(' on ')[0]} is in the Press Room: ${P.topic[0].toUpperCase()}${P.topic.slice(1)}`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { navigator.share({ text, url }).catch(() => {}); return; }
  const say = $('pmShare').lastElementChild; say.textContent = await navigator.clipboard.writeText(url).then(() => 'Link copied', () => 'Didn’t copy');
  setTimeout(() => { say.textContent = ''; }, 2200);
};

// ---------- the commish ----------
const TOOLS = { down: 'Take it down', back: 'Put it back', gone: 'Delete it' };
function tools(sure, words) {
  $('pmTools').hidden = !boss; if (!boss) return;
  const b = (k, t) => `<button class="pr-lnk" data-do="${k}">${t}</button>`;
  $('pmTools').innerHTML = (words ? `<span role="alert">${words}</span>` : '')
    + (sure === 'gone' ? `<span>Gone for good, recording and all?</span>${b('gone!', 'Yes, delete it')}${b('', 'Keep it')}`
      : P.down ? `<span>Taken down. Only you can see it.</span>${b('back', TOOLS.back)}${b('gone', TOOLS.gone)}` : b('down', TOOLS.down));
}
$('pmTools').onclick = async (e) => {
  const k = e.target.dataset?.do; if (k === undefined) return;
  if (!k || k === 'gone') { tools(k); return; }
  const it = P, t = sb.from('press_conferences'); e.target.disabled = true;
  const { data, error } = await (k === 'gone!' ? t.delete() : t.update({ down: k === 'down' })).eq('id', it.id).select('id');
  if (error || !data.length) { tools('', 'That didn’t save. Try again.'); return; }
  if (k === 'gone!') {
    const path = it.audio_url?.split('/uploads/')[1]; if (path) await sb.storage.from('uploads').remove([decodeURIComponent(path)]);
    ALL = ALL.filter((p) => p.id !== it.id); P = null; film?.stop(); history.replaceState(null, '', HOME); draw(); return;
  }
  const row = ALL.find((p) => p.id === it.id); row.down = it.down = k === 'down'; tools();
};

talkOn($('pmTalk'));
function draw() { $('pmMain').hidden = !ALL.length; $('pmGate').hidden = !!ALL.length;
  // came in on a shared link: that one (else his newest), at the page's own address from here on
  const who = root.dataset.who;
  if (who && location.pathname !== HOME) { const p = ALL.find((o) => location.hash === `#p-${o.id}`) || ALL.find((o) => o.member_key === who && !o.down); history.replaceState(null, '', `${HOME}${p ? `#p-${p.id}` : ''}`); }
  if (ALL.length) fromHash(); }
(async () => {
  const [me, rows, mem, wr] = await Promise.all([
    currentMember().catch(() => null),
    sb.from('press_conferences').select('id, member_key, topic, dur, down, posted_at, event').order('posted_at', { ascending: false }).limit(200),
    sb.from('members').select('key, display_name'),
    FRAME ? wraps().catch(() => ({})) : {},
  ]);
  WRAPS = wr; ME = me; boss = !!me?.is_commish;
  // the way to the podium: his own questions waiting, else the commish's set-up
  const up = me && (await sb.from('press_invites').select('id').eq('member_key', me.key).eq('status', 'open').limit(1)).data?.length;
  $('pmUp').hidden = !up && !boss; $('pmUp').textContent = up ? 'You’re up' : 'Set one up'; $('pmUp').href = `${BASE}/podium/${up ? '?up' : ''}`;
  // what he has played; opening one before plays were counted (Dec 29, 2026) is as good as watched
  if (me) {
    const [w, s] = await Promise.all([sb.from('press_watches').select('conference_id').eq('member_key', me.key), sb.from('press_seen').select('conference_id, seen_at').eq('member_key', me.key)]);
    OPENED = new Set((s.data || []).map((o) => o.conference_id));
    HEARD = new Set([...(w.data || []), ...(s.data || []).filter((o) => Date.parse(o.seen_at) < Date.parse('2026-12-29T23:02:30Z'))].map((o) => o.conference_id));
  }
  ALL = rows.data || []; (mem.data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
  const top = ALL.find((p) => !p.down);
  if (top) { document.title = 'Press Room | 440 & Friends'; try { localStorage.setItem('press-seen', top.id); } catch {} }
  draw();
  // sign-offs nobody has recorded yet (heard from the next one opened)
  if (!boss || !FRAME) return;
  const { data: due } = await sb.from('press_invites').select('member_key').eq('status', 'open'); // and the ones still to come
  WRAPS = await recordWraps(me.key, [...new Set([...ALL, ...(due || [])].map((p) => p.member_key))].map((key) => ({ key, name: called({ member_key: key, topic: '' }).split(' on ')[0] }))).catch(() => null) || WRAPS;
})();
