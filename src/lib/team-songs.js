// Settings > Team songs: a member keeps up to SONGS.max songs for their team (the commish: for any team).
// The starred one plays on their profile, or a random one each time with Shuffle on.
// Data: Supabase team_songs + team_song_prefs (migrations 030, 032). Files go to Cloudflare R2 (public
// bucket 440-songs) through the Edge Function r2-file: it hands back a presigned PUT url + the public url,
// and team_songs.path keeps that public url. Older rows hold a path in the Supabase 'team-songs' bucket;
// if r2-file isn't deployed yet, uploads still go there.
// A song goes live as soon as it's saved: the site player (src/lib/song.js) re-reads the list.
import { sb } from './supabase.js';
import { DATA_URL } from '../data/pages.js';
import { SUPABASE_URL } from './supabase-config.js';
import { SONGS } from '../data/league.js';

const MAX = SONGS.max, MAX_MB = SONGS.maxMb, OLD_MB = 20;   // OLD_MB: the Supabase bucket's limit (fallback only)
const TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mm = (t) => { t = Math.max(0, Math.round(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const isUrl = (p) => /^https?:\/\//.test(p);
const urlOf = (r) => r.path.startsWith('site:') ? DATA_URL + 'songs/fast/' + r.member_key + '.m4a'
  : isUrl(r.path) ? r.path : SUPABASE_URL + '/storage/v1/object/public/team-songs/' + r.path.split('/').map(encodeURIComponent).join('/');
const I = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8c0 .8.9 1.3 1.6.9l10-6.4c.6-.4.6-1.4 0-1.8l-10-6.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/><rect x="13.5" y="5.5" width="4" height="13" rx="1.6" fill="currentColor"/></svg>',
  // the site's check mark (updates/icons.js mcheck): picked = mint circle + charcoal check (stands apart from the
  // charcoal play button), else an empty ring
  on: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="8.4" fill="#8aebc1"/><path d="M6.29 9.64l1.57 1.57s.11.03.14-.02l2.98-4.97" fill="none" stroke="#333333" stroke-linecap="round" stroke-width="2"/></svg>',
  off: '<svg viewBox="-.4 -.4 17.6 17.6" aria-hidden="true"><circle cx="8.4" cy="8.4" r="7.4" fill="none" stroke="#bababa" stroke-width="2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7M6.5 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8l.9-12.2M10.2 10.5v6M13.8 10.5v6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export function startTeamSongs(root, me) {
  const $ = (s) => root.querySelector(s);
  const who = $('#tsWho'), list = $('#tsList'), seg = $('#tsSeg'), add = $('#tsAdd'), file = $('#tsFile'), form = $('#tsForm'), msg = $('#tsMsg');
  let key = me.key, rows = [], shuffle = false, editing = null, newFile = null, removing = null;
  const audio = new Audio(); audio.preload = 'metadata';
  let previewing = null;                                 // row id (or 'form') being previewed

  if (me.is_commish) { who.hidden = false; who.value = me.key; who.addEventListener('change', () => { key = who.value; closeForm(); load(); }); }
  const say = (t, bad) => { msg.textContent = t || ''; msg.classList.toggle('bad', !!bad); };

  async function load() {
    say('');
    const [{ data, error }, { data: pr }] = await Promise.all([
      sb.from('team_songs').select('*').eq('member_key', key).order('created_at'),
      sb.from('team_song_prefs').select('shuffle').eq('member_key', key).maybeSingle(),
    ]);
    if (error) { list.innerHTML = '<p class="ts-empty">Team songs aren\'t switched on yet.</p>'; add.hidden = true; seg.hidden = true; return; }
    rows = data || []; shuffle = !!pr?.shuffle;
    draw();
  }
  const live = () => window.S4Song?.refresh?.();

  function draw() {
    list.innerHTML = rows.length ? rows.map((r) => {
      const on = previewing === r.id, rm = removing === r.id;
      return `<div class="ts-row${r.starred ? ' star' : ''}${rm ? ' warn' : ''}" data-id="${r.id}">
        <button type="button" class="ts-star" data-act="star" aria-pressed="${r.starred}" aria-label="${r.starred ? 'Picked: plays on your profile' : 'Pick this song'}">${r.starred ? I.on : I.off}</button>
        <button type="button" class="ts-pp" data-act="play" aria-label="${on ? 'Stop' : 'Listen'}">${on ? I.pause : I.play}</button>
        <span class="ts-tx"><b>${esc(r.title || 'Untitled')}</b><small>${esc(r.artist || '')}${r.artist && r.start_s > 0 ? ' · ' : ''}${r.start_s > 0 ? 'starts at ' + mm(r.start_s) : ''}</small></span>
        <button type="button" class="ts-ed s4-label" data-act="edit">Edit</button>
        <button type="button" class="ts-x" data-act="rm" aria-label="Delete ${esc(r.title)}" aria-expanded="${rm}">${I.trash}</button>
        ${rm ? `<div class="ts-warn" role="alert"><p>Are you sure you want to delete this from your profile?</p><span><button type="button" class="ts-no s4-label" data-act="rmno">Cancel</button><button type="button" class="ts-rm s4-label" data-act="rm2">Delete</button></span></div>` : ''}
      </div>`;
    }).join('') : '<p class="ts-empty">No songs yet. Your profile plays the league\'s pick until you add one.</p>';
    add.hidden = rows.length >= MAX || !!editing;
    $('#tsFull').hidden = rows.length < MAX || !!editing;
    $('#tsFull').textContent = `That's the ${MAX}-song max. Delete one to add more.`;
    seg.hidden = false;
    seg.classList.toggle('r', shuffle);
    seg.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-checked', String((b.dataset.v === 'shuffle') === shuffle)); b.disabled = rows.length < 2 && b.dataset.v === 'shuffle'; });
  }

  // ---- listening ----
  function stopPreview() { audio.pause(); previewing = null; }
  function preview(id, src, at) {
    if (previewing === id) { stopPreview(); draw(); drawForm(); return; }
    if (window.S4Song?.state().playing) window.S4Song.toggle(window.S4Song.state().who);   // one song at a time
    previewing = id;
    if (audio.src !== src) audio.src = src;
    const go = () => { try { audio.currentTime = at || 0; } catch (e) {} audio.play().catch(() => {}); };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
    draw(); drawForm();
  }
  audio.addEventListener('ended', () => { previewing = null; draw(); drawForm(); });
  audio.addEventListener('timeupdate', () => { if (previewing === 'form') $('#tsNow').textContent = mm(audio.currentTime); });

  // ---- the add / edit form ----
  function openForm(r, f) {
    editing = r || { id: null, title: '', artist: '', start_s: 0, dur: 0, path: '' };
    newFile = f || null;
    form.hidden = false;
    $('#tsT').value = editing.title || ''; $('#tsA').value = editing.artist || '';
    const site = editing.path?.startsWith('site:');
    $('#tsStartRow').hidden = site;
    const src = newFile ? URL.createObjectURL(newFile) : urlOf(editing);
    form.dataset.src = src;
    const setDur = (d) => { editing.dur = d; const s = $('#tsS'); s.max = Math.max(1, Math.floor(d - 5)); s.value = editing.start_s || 0; $('#tsSv').textContent = mm(s.value); $('#tsLen').textContent = mm(d); };
    if (editing.dur) setDur(editing.dur);
    else { const a = new Audio(); a.preload = 'metadata'; a.src = src; a.addEventListener('loadedmetadata', () => setDur(a.duration), { once: true }); }
    $('#tsFormT').textContent = r ? 'Edit song' : 'New song';
    draw(); drawForm();
    $('#tsT').focus({ preventScroll: true });
    form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function closeForm() { if (previewing === 'form') stopPreview(); editing = null; newFile = null; form.hidden = true; file.value = ''; draw(); }
  function drawForm() {
    const b = $('#tsHear'); if (!b) return;
    const on = previewing === 'form';
    b.innerHTML = (on ? I.pause : I.play) + `<span>${on ? 'Stop' : 'Listen from here'}</span>`;
    $('#tsNow').hidden = !on;
  }

  async function save() {
    const title = $('#tsT').value.trim(), artist = $('#tsA').value.trim(), start_s = +$('#tsS').value || 0;
    if (!title) { say('Give the song a name.', true); $('#tsT').focus(); return; }
    const btn = $('#tsSave'); btn.disabled = true; say(newFile ? 'Uploading…' : 'Saving…');
    try {
      if (editing.id) {
        const { error } = await sb.from('team_songs').update({ title, artist, start_s }).eq('id', editing.id);
        if (error) throw error;
      } else {
        const path = await upload(newFile);
        const { error } = await sb.from('team_songs').insert({ member_key: key, path, title, artist, start_s, dur: editing.dur || null, starred: !rows.some((r) => r.starred) });
        if (error) { await dropFile(path); throw error; }
      }
      closeForm(); await load(); live(); say('Saved. It plays on the profile now.');
    } catch (e) {
      const m = e?.message || '';
      say(m.includes('songs. Remove one') ? `You're at the ${MAX}-song max. Delete one first.`
        : m === 'big' ? `That file is over ${OLD_MB} MB. Try a smaller copy.` : "Couldn't save. Try again.", true);
    }
    btn.disabled = false;
  }

  // ---- files: R2 through r2-file, the old Supabase bucket as a fallback ----
  async function r2(body) {
    const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'song', team: key, ...body } });
    if (error) { const e = new Error(error.message || 'r2'); e.missing = error.name === 'FunctionsFetchError' || error.context?.status === 404; throw e; }
    return data;
  }
  async function upload(f) {
    const ext = f.name.split('.').pop().toLowerCase(), type = TYPES[ext];
    try {
      const d = await r2({ action: 'upload', name: f.name, type, size: f.size });
      const put = await fetch(d.url, { method: 'PUT', headers: { 'Content-Type': d.type || type }, body: f });
      if (!put.ok) throw new Error('put ' + put.status);
      return d.public_url;
    } catch (e) {
      if (!e.missing) throw e;                    // r2-file not deployed yet: use the Supabase bucket
      if (f.size > OLD_MB * 1048576) throw new Error('big');
      const path = `${key}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const up = await sb.storage.from('team-songs').upload(path, f, { contentType: type, cacheControl: '31536000', upsert: false });
      if (up.error) throw up.error;
      return path;
    }
  }
  async function dropFile(path) {
    try {
      if (path.startsWith('site:')) return;
      if (isUrl(path)) await r2({ action: 'delete', key: decodeURIComponent(new URL(path).pathname.slice(1)) });
      else await sb.storage.from('team-songs').remove([path]);
    } catch (e) {}                                 // the row is gone either way; a stray file is harmless
  }

  async function remove(r) {
    say('Deleting…');
    const { error } = await sb.from('team_songs').delete().eq('id', r.id);
    if (error) { say("Couldn't delete it. Try again.", true); return; }
    await dropFile(r.path);
    removing = null;
    const left = rows.filter((x) => x.id !== r.id);
    if (r.starred && left.length) await sb.rpc('star_team_song', { song: left[0].id });
    if (left.length < 2 && shuffle) await setShuffle(false, true);
    await load(); live(); say('Deleted.');
  }
  async function setShuffle(v, quiet) {
    shuffle = v; draw();
    const { error } = await sb.from('team_song_prefs').upsert({ member_key: key, shuffle: v, updated_at: new Date().toISOString() }, { onConflict: 'member_key' });
    if (!quiet) say(error ? "Couldn't save. Try again." : v ? 'Saved. Your profile shuffles your songs.' : 'Saved. Your profile plays the checked song.', !!error);
    live();
  }

  // ---- taps ----
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b === add) { file.click(); return; }
    if (b.id === 'tsCancel') { closeForm(); say(''); return; }
    if (b.id === 'tsSave') { save(); return; }
    if (b.id === 'tsHear') { preview('form', form.dataset.src, +$('#tsS').value || 0); return; }
    if (b.closest('#tsSeg')) { if (!b.disabled) { seg.classList.add('anim'); setShuffle(b.dataset.v === 'shuffle'); } return; }
    const row = b.closest('.ts-row'); if (!row) return;
    const r = rows.find((x) => x.id === row.dataset.id); if (!r) return;
    const act = b.dataset.act;
    if (act === 'rmno') { removing = null; draw(); return; }
    if (act !== 'rm' && act !== 'rm2') removing = null;
    if (act === 'play') preview(r.id, urlOf(r), r.path.startsWith('site:') ? 0 : r.start_s);
    else if (act === 'star' && !r.starred) {
      const { error } = await sb.rpc('star_team_song', { song: r.id });
      if (error) { say("Couldn't save. Try again.", true); return; }
      rows.forEach((x) => { x.starred = x.id === r.id; }); draw(); live();
      say(shuffle ? 'Picked. (Shuffle is on, so your profile still mixes them.)' : 'Picked. It plays on your profile now.');
    }
    else if (act === 'edit') { if (previewing && previewing !== 'form') stopPreview(); openForm({ ...r }); }
    else if (act === 'rm') { removing = removing === r.id ? null : r.id; draw(); }
    else if (act === 'rm2') remove(r);
  });
  file.addEventListener('change', () => {
    const f = file.files[0]; if (!f) return;
    const ext = f.name.split('.').pop().toLowerCase();
    if (!TYPES[ext]) { say('Use an MP3 or M4A file.', true); file.value = ''; return; }
    if (f.size > MAX_MB * 1048576) { say(`That file is over ${MAX_MB} MB. Try a smaller copy.`, true); file.value = ''; return; }
    say('');
    // "Artist - Title.mp3" fills both boxes
    const base = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    const [a, t] = base.includes(' - ') ? base.split(' - ', 2) : ['', base];
    openForm(null, f);
    $('#tsT').value = t.trim(); $('#tsA').value = a.trim();
  });
  $('#tsS').addEventListener('input', (e) => {
    $('#tsSv').textContent = mm(e.target.value);
    if (previewing === 'form') { try { audio.currentTime = +e.target.value; } catch (x) {} }
  });
  load();
}
