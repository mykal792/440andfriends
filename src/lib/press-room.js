// The Press Room page (src/pages/press-room.astro): plays a posted press conference (press_conferences, migration 075)
// through that member's avatar, with every other one listed under it. The commish can take one down, put it back or delete it.
import { opened } from './notices.js';
import { stage } from './press-stage.js';
import { player } from './press-player.js';
import { unpack } from './press-tape.js';
import { currentMember, sb } from './supabase.js';
import { talk, talkOn } from './press-talk.js';

const $ = (id) => document.getElementById(id), root = $('pm'), BASE = root.dataset.base;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy">`;
let ALL = [], NAMES = {}, boss = false, ME = null, P = null, film = null, starts = [], turn = 0, toTalk = new URLSearchParams(location.search).has('talk');
const called = (p) => `${(NAMES[p.member_key] || p.member_key).toLowerCase().replace(/^./, (c) => c.toUpperCase())} on ${p.topic}`;

const micFor = (id) => root.querySelectorAll('.pr-mk').forEach((g) => g.classList.toggle('on', g.dataset.mic === id));
function part(p) {
  const by = p?.kind === 'q' ? p.by : null; $('pmTag').hidden = !by; micFor(by?.mic);
  if (by) { $('pmTag').firstElementChild.textContent = by.name; $('pmTag').lastElementChild.textContent = by.from; }
}
function tick(t, dur) {
  $('pmPos').value = Math.round(1000 * t / dur); $('pmPos').style.setProperty('--at', `${100 * t / dur}%`); $('pmTime').textContent = `${clock(t)} / ${clock(dur)}`;
  const at = t > 0 ? starts.findLastIndex((s) => t >= s - .05) : -1; $('pmQs').querySelectorAll('li').forEach((li, i) => li.classList.toggle('now', i === at));
}
function playing(on) { root.classList.toggle('on', on); $('pmPlay').dataset.k = on ? 'pause' : 'play'; $('pmPlay').setAttribute('aria-label', on ? 'Pause' : 'Play'); }

async function show(p) {
  const mine = ++turn; film?.stop(); film = null; playing(false); P = p; $('pmScene').innerHTML = ''; $('pmTag').hidden = true;
  $('pmName').textContent = called(p); $('pmDate').textContent = `${day(p.posted_at)} · ${clock(p.dur)}`; $('pmQs').innerHTML = ''; $('pmTime').textContent = ''; tools(); list(); const said = talk($('pmTalk'), p, ME, NAMES).catch(() => {});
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
  P = { ...p, audio_url: row.data.audio_url }; starts = qs.map((q) => tape.parts.find((o) => o.i === q.i).at);
  $('pmQs').innerHTML = qs.map((q, n) => `<li><button class="pm-j" data-n="${n}"><span class="pr-d">${n + 1}</span><span><b>${esc(q.by.name)}</b>${esc(q.text)}</span></button></li>`).join('');
  // from a bell notice (?talk=1): straight to the comments, once the questions over them are in
  if (toTalk) { toTalk = false; said.then(() => $('pmTalk').scrollIntoView({ block: 'center' })); }
  film = player(stage(svg), { part, tick, state: playing, end: () => film.seek(0) });
  film.rest(tape.parts[0].rest); film.load(tape, P.audio_url);
}
// a team song, the radio or the podcast steps aside
const hush = () => { try { const s = window.S4Song.state(); if (s.playing) window.S4Song.toggle(s.who); } catch {} };
const play = () => { hush(); film?.play().catch((e) => { if (e.name !== 'AbortError') $('pmDate').textContent = 'The sound didn’t load. Try again in a minute.'; }); };
$('pmStage').onclick = $('pmPlay').onclick = () => (film?.paused ? play() : film?.pause());
$('pmPos').oninput = () => film?.seek($('pmPos').value / 1000);
$('pmQs').onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b || !film) return; film.seek(starts[b.dataset.n] / film.clip.dur); play(); };

function list() {
  const rest = ALL.filter((p) => p.id !== P?.id); $('pmOld').hidden = !rest.length;
  $('pmList').innerHTML = rest.map((p) => `<li><button class="pm-j" data-id="${p.id}">${face(p.member_key)}<span><b>${esc(called(p))}</b><small>${day(p.posted_at)} · ${clock(p.dur)}</small></span>${p.down ? '<span class="pm-down pr-d">Taken down</span>' : ''}</button></li>`).join('');
}
$('pmList').onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b) return; history.replaceState(null, '', `#p-${b.dataset.id}`); fromHash(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
const fromHash = () => { const p = ALL.find((o) => location.hash === `#p-${o.id}`) || ALL.find((o) => !o.down) || ALL[0]; if (p && p.id !== P?.id) show(p); };
addEventListener('hashchange', fromHash);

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
    ALL = ALL.filter((p) => p.id !== it.id); P = null; film?.stop(); history.replaceState(null, '', location.pathname); draw(); return;
  }
  const row = ALL.find((p) => p.id === it.id); row.down = it.down = k === 'down'; tools();
};

talkOn($('pmTalk'));
function draw() { $('pmMain').hidden = !ALL.length; $('pmGate').hidden = !!ALL.length; if (ALL.length) fromHash(); }
(async () => {
  const [me, rows, mem] = await Promise.all([
    currentMember().catch(() => null),
    sb.from('press_conferences').select('id, member_key, topic, dur, down, posted_at').order('posted_at', { ascending: false }).limit(200),
    sb.from('members').select('key, display_name'),
  ]);
  ME = me; boss = !!me?.is_commish;
  // the way to the podium: his own questions waiting, else the commish's set-up
  const up = me && (await sb.from('press_invites').select('id').eq('member_key', me.key).eq('status', 'open').limit(1)).data?.length;
  $('pmUp').hidden = !up && !boss; $('pmUp').textContent = up ? 'You’re up' : 'Set one up'; $('pmUp').href = `${BASE}/podium/${up ? '?up' : ''}`;
  ALL = rows.data || []; (mem.data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
  const top = ALL.find((p) => !p.down);
  if (top) { document.title = 'Press Room | 440 & Friends'; try { localStorage.setItem('press-seen', top.id); } catch {} }
  draw();
})();
