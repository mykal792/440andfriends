// Reactions + comments under a press conference (migration 084), like Updates: a heart, the smile that opens the site's one
// reaction set, who reacted, and the same small bar on every comment. Members only. Used by press-room.js: talk(box, conference).
import './grow-box.js';
import { sb } from './supabase.js';
import { RX, RX_KEYS } from './updates/reactions.js';
import { I } from './updates/icons.js';
import { pFace, pName } from './profile-link.js';
import { atText, mentionsOn } from './mentions.js';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const face = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy">`;
const ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20.4 12.6A8.5 8.5 0 1 1 11.4 3.5"/><path d="M8.3 14.6a4.3 4.3 0 0 0 7.4 0"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M19 2.6v5.2M16.4 5.2h5.2"/></svg>';
const ago = (d) => {
  const m = (Date.now() - Date.parse(d)) / 6e4;
  return m < 1 ? 'Just now' : m < 60 ? `${Math.floor(m)}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 10080 ? `${Math.floor(m / 1440)}d` : new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

let box, conf = null, ME = null, NAMES = {}, notes = [], rx = {}; // rx: '' (the press conference) or a comment's id -> { member: reaction }
const name = (k) => esc(NAMES[k] || k);
const bar = (id) => {
  const m = rx[id] || {}, mine = m[ME.key], n = Object.keys(m).length, kinds = RX_KEYS.filter((k) => Object.values(m).includes(k));
  return `<div class="pt-rx" data-rx="${id}"><button class="pt-main${mine ? ' on' : ''}" data-t="main" aria-label="${mine ? 'Remove your reaction' : 'Love it'}">${mine ? RX[mine].svg : I.heart}</button>
    <button class="pt-add" data-t="add" aria-label="Pick a reaction" aria-expanded="false">${ADD}</button>${n ? `<button class="pt-sum" data-t="who" aria-label="Who reacted">${kinds.map((k) => `<i>${RX[k].svg}</i>`).join('')}<b>${n}</b></button>` : ''}</div>`;
};
const row = (c) => `<li data-c="${c.id}">${pFace(c.author, face(c.author))}<div><p class="pt-by">${pName(c.author, `<b class="pr-d">${name(c.author)}</b>`)}<span>${ago(c.created_at)}</span>
  ${c.author === ME.key || ME.is_commish ? `<button class="pt-del" data-t="del" aria-label="Delete comment">${I.trash}</button>` : ''}</p><p class="pt-tx">${atText(esc(c.body))}</p>${bar(c.id)}</div></li>`;
const count = () => { box.querySelector('h2 span').textContent = notes.length || ''; box.querySelector('.pt-none').hidden = !!notes.length; };
const say = (t) => { const p = box.querySelector('.pt-msg'); p.textContent = t; p.hidden = !t; };

export async function talk(el, c, me, names) {
  box = el; conf = c.id; ME = me; NAMES = names;
  if (!ME) { box.innerHTML = `<h2 class="pr-d">Comments</h2><p class="pt-none"><a href="${BASE}/login/?next=${encodeURIComponent(`/press-room/`)}">Log in</a> to read and leave comments.</p>`; return; }
  box.innerHTML = '';
  const [cs, rs] = await Promise.all([
    sb.from('press_comments').select('id, author, body, created_at').eq('conference_id', c.id).order('created_at'),
    sb.from('press_reactions').select('comment_id, member_key, reaction').eq('conference_id', c.id),
  ]);
  if (conf !== c.id || cs.error || rs.error) return;
  notes = cs.data; rx = {}; rs.data.forEach((r) => { if (RX[r.reaction]) (rx[r.comment_id || ''] ||= {})[r.member_key] = r.reaction; });
  box.innerHTML = `<div class="pt-top">${bar('')}</div><h2 class="pr-d">Comments<span></span></h2><p class="pt-none">No comments yet. Get it started.</p><ul class="pt-list">${notes.map(row).join('')}</ul>
    <form class="pt-form">${face(ME.key)}<textarea rows="1" data-grow="200" maxlength="2000" placeholder="Add a comment…" aria-label="Your comment"></textarea><button class="pr-btn pr-d">Post</button></form><p class="pt-msg" role="alert" hidden></p>`;
  count();
}

const shut = () => box.querySelectorAll('.pt-pick,.pt-who').forEach((p) => { p.parentElement.querySelector('[data-t=add]')?.setAttribute('aria-expanded', 'false'); p.remove(); });
async function react(id, kind) {
  const m = rx[id] ||= {}, had = m[ME.key], it = conf;
  const put = (k) => { if (k) m[ME.key] = k; else delete m[ME.key]; const b = box.querySelector(`[data-rx="${id}"]`); if (b && conf === it) b.outerHTML = bar(id); };
  put(kind);
  const t = sb.from('press_reactions'), one = (q) => (id ? q.eq('comment_id', id) : q.is('comment_id', null));
  const { error } = await (kind ? t.upsert({ conference_id: it, comment_id: id || null, member_key: ME.key, reaction: kind }, { onConflict: 'conference_id,comment_id,member_key' })
    : one(t.delete().eq('conference_id', it)).eq('member_key', ME.key));
  if (error) { put(had); say('That reaction didn’t save. Try again.'); }
}

export function talkOn(el) {
  box = el; mentionsOn('.pt-form textarea'); // @name bells that member
  document.addEventListener('click', (e) => { if (box.querySelector('.pt-pick,.pt-who') && !e.target.closest('.pt-rx')) shut(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !ME) return;
    const k = b.dataset.t, r = b.closest('.pt-rx'), id = r?.dataset.rx; if (k || b.dataset.pick) say('');
    if (b.dataset.pick) { shut(); react(id, rx[id]?.[ME.key] === b.dataset.pick ? null : b.dataset.pick); return; }
    if (k === 'main') { shut(); react(id, rx[id]?.[ME.key] ? null : 'heart'); return; }
    if (k === 'add' || k === 'who') {
      const same = r.querySelector(k === 'add' ? '.pt-pick' : '.pt-who'); shut(); if (same) return;
      const m = rx[id] || {};
      r.insertAdjacentHTML('beforeend', k === 'add'
        ? `<div class="pt-pick">${RX_KEYS.map((x) => `<button data-pick="${x}"${m[ME.key] === x ? ' class="on"' : ''} aria-label="${RX[x].label}">${RX[x].svg}</button>`).join('')}</div>`
        : `<div class="pt-who">${Object.entries(m).map(([u, x]) => `<span>${RX[x].svg}${name(u)}</span>`).join('')}</div>`);
      if (k === 'add') b.setAttribute('aria-expanded', 'true');
      return;
    }
    if (k !== 'del') return;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.classList.add('sure'); b.textContent = 'Delete?'; setTimeout(() => { b.dataset.sure = ''; b.classList.remove('sure'); b.innerHTML = I.trash; }, 3500); return; }
    const li = b.closest('li'), { error } = await sb.from('press_comments').delete().eq('id', li.dataset.c);
    if (error) { say('That didn’t delete. Try again.'); return; }
    notes = notes.filter((c) => c.id !== li.dataset.c); li.remove(); count();
  });
  box.addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, t = f.querySelector('textarea'), go = f.querySelector('.pr-btn'), body = t.value.trim(), it = conf; if (!body) { t.focus(); return; }
    go.disabled = true; say('');
    const { data, error } = await sb.from('press_comments').insert({ conference_id: it, body }).select('id, author, body, created_at').single();
    go.disabled = false; if (error) { say('Your comment didn’t post. Try again.'); return; }
    t.value = ''; if (conf !== it) return;
    notes.push(data); box.querySelector('.pt-list').insertAdjacentHTML('beforeend', row(data)); count();
  });
}
