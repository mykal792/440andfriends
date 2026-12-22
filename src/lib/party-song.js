// The Champions page's "Let's party" song (owner, Dec 2026): the button fires the confetti cannons and
// plays it. The commish picks it in Settings > Commissioner > Party Song; nothing picked = the champion's
// own team song. Saved in Supabase league_settings 'party-song' = { url, title, artist, start } (start =
// seconds to skip). The file goes to the public R2 song bucket through r2-file (kind 'song', team 'party',
// which only the commish may use for a key that isn't his own).
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

export const PARTY_KEY = 'party-song';
const ok = (v) => (v && typeof v.url === 'string' && /^https:\/\//.test(v.url) ? v : null);

// anyone (the Champions page): straight from Supabase's REST API, read-only; any trouble = null
export async function loadPartySong() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/league_settings?key=eq.${PARTY_KEY}&select=value`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` },
    });
    return r.ok ? ok((await r.json())[0]?.value) : null;
  } catch { return null; }
}

// ---- the commish's section (commish.js passes its fold / body helpers) ----
const TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function drawPartySong(box, sb, fold, body) {
  if (!box) return;
  let cur = null;
  try { const { data } = await sb.from('league_settings').select('value').eq('key', PARTY_KEY).maybeSingle(); cur = ok(data?.value); } catch {}
  const name = cur ? (cur.title || 'Your song') + (cur.artist ? ' · ' + cur.artist : '') : '';
  box.innerHTML = fold('party', 'Party Song', cur ? esc(name) : "The champion's team song") + body('party', `
    <p class="cm-sub">The Champions page's Let's party button fires the confetti cannons and plays this. With no song here it plays the champion's own team song.</p>
    ${cur ? `<div class="cm-party-now"><b>Now:</b> ${esc(name)}${cur.start ? ` <span class="cm-note">from ${Math.floor(cur.start / 60)}:${String(Math.round(cur.start % 60)).padStart(2, '0')}</span>` : ''}
      <audio controls preload="none" src="${esc(cur.url)}"></audio>
      <button type="button" class="cm-btn sm" data-party-reset>Use the champion's team song</button></div>` : ''}
    <form class="cm-party" id="cmPartyF">
      <label class="cm-party-file"><span class="cm-lbl">${cur ? 'A different song' : 'Song file'} (MP3 or M4A, 30 MB max)</span><input name="file" type="file" accept=".mp3,.m4a,.mp4,.aac,audio/mpeg,audio/mp4"></label>
      <label><span class="cm-lbl">Title</span><input name="title" type="text" maxlength="80" value="${esc(cur?.title || '')}"></label>
      <label><span class="cm-lbl">Artist</span><input name="artist" type="text" maxlength="80" value="${esc(cur?.artist || '')}"></label>
      <label><span class="cm-lbl">Start at (seconds)</span><input name="start" type="number" min="0" max="600" step="1" inputmode="numeric" value="${cur?.start || 0}"></label>
      <button class="cm-btn dark">Save</button>
      <span class="cm-msg" aria-live="polite"></span>
    </form>`);
  const f = box.querySelector('#cmPartyF'), msg = f.querySelector('.cm-msg');
  const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); };
  box.querySelector('[data-party-reset]')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const { error } = await sb.rpc('set_league_setting', { k: PARTY_KEY, val: null });
    if (error) { e.target.disabled = false; e.target.textContent = "Didn't save"; return; }
    drawPartySong(box, sb, fold, body);
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); e.stopPropagation();
    const file = f.file.files[0], btn = f.querySelector('.cm-btn');
    let url = cur?.url;
    if (file) {
      const ext = file.name.split('.').pop().toLowerCase();
      if (!TYPES[ext]) return say('Use an MP3 or M4A file.', true);
      if (file.size > 30 * 1048576) return say('That file is over 30 MB.', true);
      btn.disabled = true; say('Uploading…');
      try {
        const { data, error } = await sb.functions.invoke('r2-file', { body: { kind: 'song', team: 'party', action: 'upload', name: file.name, type: TYPES[ext], size: file.size } });
        if (error || !data?.url) throw new Error(data?.error || error?.message || 'upload');
        const put = await fetch(data.url, { method: 'PUT', headers: { 'Content-Type': data.type || TYPES[ext] }, body: file });
        if (!put.ok) throw new Error('put ' + put.status);
        url = data.public_url;
      } catch (x) { btn.disabled = false; return say("Couldn't upload it: " + x.message, true); }
    }
    if (!url) return say('Pick a song file first.', true);
    const val = { url, title: f.title.value.trim() || (file ? file.name.replace(/\.[^.]+$/, '') : ''), artist: f.artist.value.trim(), start: Math.max(0, Math.round(+f.start.value || 0)) };
    const { error } = await sb.rpc('set_league_setting', { k: PARTY_KEY, val });
    btn.disabled = false;
    if (error) return say("Didn't save: " + error.message, true);
    drawPartySong(box, sb, fold, body);
  });
}
