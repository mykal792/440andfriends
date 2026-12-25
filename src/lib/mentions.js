// @mentions in comment boxes, site-wide. Type @ and a name list pops up under the box; pick one and
// "@Coyne " goes in the text. The database finds @names in a new comment and bells those members
// (migration 046: notify_mentions, kind 'mention'), so all a page has to do is:
//   mentionsOn('.my-comment-box textarea')   the picker on every box matching a selector (boxes drawn later count too)
//   attachMentions(el)                       or on one element (textarea, input or contenteditable)
//   atText(html)                             tint the @names in a comment being shown (escaped text or cleaned HTML)
// The live chat adds two options: mentionsOn(selector, () => keys) offers only those members (null = everyone, [] = no
// picker), and atText(html, { links: false, who: keys }) tints only those and makes no profile links.
// A name matches a member's key or league name, any case (the same rule as the database's mentioned()).
import { sb } from './supabase.js';
import { profileHref } from './profile-link.js';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const squash = (s) => String(s || '').replace(/[^A-Za-z0-9_]/g, '').toLowerCase();
const nice = (s) => String(s || '').replace(/[^A-Za-z0-9_]/g, '').toLowerCase().replace(/^./, (c) => c.toUpperCase());

// ---------------------------------------------------------------- who can be mentioned
// Right away: the build's names (Base.astro) or last visit's list; then the members table (league names).
let PEOPLE = [];
const setPeople = (rows) => { PEOPLE = rows.filter((r) => r.key).sort((a, b) => a.name.localeCompare(b.name)); };
try { const c = JSON.parse(localStorage.getItem('s4-at-people') || 'null'); if (Array.isArray(c)) setPeople(c); } catch (e) {}
if (!PEOPLE.length && typeof window !== 'undefined' && window.S4_PROFILE_NAMES) setPeople(Object.entries(window.S4_PROFILE_NAMES).map(([key, name]) => ({ key, name })));
let loading = null;
const loadPeople = () => loading || (loading = sb.from('members').select('key, display_name, active').then(({ data }) => {
  if (!data?.length) return;
  setPeople(data.filter((m) => m.active !== false).map((m) => ({ key: m.key, name: m.display_name || m.key })));
  try { localStorage.setItem('s4-at-people', JSON.stringify(PEOPLE)); } catch (e) {}
}, () => {}));
let ME = null;
sb.auth.getSession().then(({ data }) => data?.session && sb.rpc('my_key').then(({ data: k }) => { ME = k || null; })).catch(() => {});
const byWord = (w) => { w = squash(w); return PEOPLE.find((p) => p.key.toLowerCase() === w || squash(p.name) === w); };

// ---------------------------------------------------------------- showing @names
// Only text outside tags is touched; an @name that isn't a member stays plain.
export function atText(html, { links = true, who = null } = {}) {
  if (!html || !html.includes('@')) return html || '';
  return String(html).split(/(<[^>]*>)/).map((part) => (part.startsWith('<') ? part
    : part.replace(/(^|[^A-Za-z0-9_@&])@([A-Za-z][A-Za-z0-9_]*)/g, (all, pre, w) => {
      const p = byWord(w);
      if (p) return who && !who.includes(p.key) ? all : pre + tag(p, w, links);
      return pre + `<span class="s4-atq"${links ? '' : ' data-plain'}${who ? ` data-who="${esc(who.join(' '))}"` : ''}>@${esc(w)}</span>`;   // not known yet: looked at again once the list loads
    }))).join('');
}
const tag = (p, w, links = true) => {
  const keys = (typeof window !== 'undefined' && window.S4_PROFILE_KEYS) || [];
  return links && keys.includes(p.key) ? `<a class="s4-at" href="${profileHref(p.key)}">@${esc(w)}</a>` : `<span class="s4-at">@${esc(w)}</span>`;
};
// league names that differ from the build's (@Panty) are known once the members table answers
if (typeof document !== 'undefined') loadPeople().then(() => {
  const settle = () => document.querySelectorAll('.s4-atq').forEach((el) => {
    const w = el.textContent.slice(1), p = byWord(w), who = el.dataset.who;
    if (p && (who == null || who.split(' ').includes(p.key))) el.outerHTML = tag(p, w, !('plain' in el.dataset)); else el.removeAttribute('class');
  });
  settle();
  new MutationObserver(settle).observe(document.body, { childList: true, subtree: true });
});

// ---------------------------------------------------------------- the picker
const CSS = `
.s4-at{color:#333;background:#d0f7e6;border-radius:5px;padding:0 3px;font-weight:600;text-decoration:none;box-decoration-break:clone;-webkit-box-decoration-break:clone}
@media (hover:hover){a.s4-at:hover{background:#8aebc1}}
.s4-atl{position:fixed;z-index:2147483000;min-width:200px;max-width:min(280px,calc(100vw - 24px));max-height:min(264px,45vh);overflow:auto;margin:0;padding:6px;list-style:none;background:#fff;border:3px solid #e4e4e4;border-radius:16px;box-shadow:0 10px 28px rgba(0,0,0,.14);font:600 14px/1.2 'MadeforV',system-ui,sans-serif;color:#333;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.s4-atl[hidden]{display:none}
.s4-atl li{display:flex;align-items:center;gap:10px;padding:6px 10px 6px 6px;border-radius:11px;cursor:pointer;-webkit-user-select:none;user-select:none}
.s4-atl li.on{background:#d0f7e6}
.s4-atl img{width:30px;height:30px;border-radius:50%;background:#e4e4e4;flex:none;object-fit:cover}
.s4-atl b{font:400 15px/1 'Rotundo 440','Arial Black',sans-serif;letter-spacing:.03em;text-transform:uppercase;padding-top:2px}
.s4-atl small{display:block;padding:2px 4px 6px;font:600 11px/1.2 'MadeforV',system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#6f6f6c}
`;
let list = null, field = null, hits = [], pick = 0, span = null;   // span = where the @word sits, to replace it on pick
const ensure = () => {
  if (list) return;
  list = document.createElement('ul'); list.className = 's4-atl'; list.hidden = true; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Mention someone');
  document.body.append(list);
  // mousedown/touch: keep the focus (and the caret) in the box
  list.addEventListener('pointerdown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) choose(+li.dataset.i); });
};
if (typeof document !== 'undefined') {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
}
const close = () => { if (list) list.hidden = true; hits = []; span = null; };
const isText = (el) => el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');

// the "@wor" right before the caret, or null
function before(el) {
  if (isText(el)) {
    if (el.selectionStart !== el.selectionEnd) return null;
    const t = el.value.slice(0, el.selectionStart), m = t.match(/(?:^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{0,20})$/);
    return m ? { word: m[1], start: el.selectionStart - m[1].length - 1, end: el.selectionStart } : null;
  }
  const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return null;
  const n = s.anchorNode; if (!n || n.nodeType !== 3 || !el.contains(n)) return null;
  const t = n.data.slice(0, s.anchorOffset), m = t.match(/(?:^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{0,20})$/);
  return m ? { word: m[1], node: n, start: s.anchorOffset - m[1].length - 1, end: s.anchorOffset } : null;
}
// screen spot to hang the list from: the caret in a rich editor, the box itself in a textarea
function spot(el, at) {
  if (!isText(el) && at?.node) { const r = document.createRange(); r.setStart(at.node, at.start); r.setEnd(at.node, at.end); const b = r.getBoundingClientRect(); if (b.width || b.height) return b; }
  return el.getBoundingClientRect();
}
function update(el) {
  const at = before(el);
  if (!at) { close(); return; }
  loadPeople();
  const w = squash(at.word);
  const only = [...ONLY].find(([s]) => el.matches(s))?.[1]() ?? null, can = (p) => p.key !== ME && (!only || only.includes(p.key));
  hits = PEOPLE.filter((p) => can(p) && (!w || squash(p.name).startsWith(w) || p.key.startsWith(w)));
  if (w) hits = hits.concat(PEOPLE.filter((p) => can(p) && !hits.includes(p) && squash(p.name).includes(w)));
  if (!hits.length) { close(); return; }
  ensure(); field = el; span = at; pick = Math.min(pick, hits.length - 1);
  list.innerHTML = `<small>Mention someone</small>` + hits.map((p, i) => `<li role="option" data-i="${i}" class="${i === pick ? 'on' : ''}" aria-selected="${i === pick}"><img src="${BASE}/avatars/${esc(p.key)}.svg" alt="" onerror="this.style.visibility='hidden'"><b>${esc(p.name)}</b></li>`).join('');
  list.hidden = false;
  list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  const b = spot(el, at), vv = window.visualViewport, vh = vv ? vv.height + vv.offsetTop : innerHeight;
  const h = list.offsetHeight, wdt = list.offsetWidth;
  const below = b.bottom + 6, above = b.top - 6 - h;
  list.style.top = `${below + h <= vh - 8 || above < 8 ? below : above}px`;
  list.style.left = `${Math.max(12, Math.min(b.left, innerWidth - wdt - 12))}px`;
}
function choose(i) {
  const p = hits[i], el = field, at = span; if (!p || !el || !at) return;
  const tag = '@' + nice(p.name) + ' ';
  el.focus();
  if (isText(el)) {
    el.setSelectionRange(at.start, at.end);
    if (!document.execCommand('insertText', false, tag)) { el.setRangeText(tag, at.start, at.end, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); }
  } else {
    const r = document.createRange(); r.setStart(at.node, at.start); r.setEnd(at.node, at.end);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand('insertText', false, tag);
  }
  close();
}

const SEL = new Set(['[data-mentions]']), ONLY = new Map();   // ONLY: selector -> who that box can mention
const ours = (t) => { const el = t?.nodeType === 1 ? t : t?.parentElement; if (!el) return null; for (const s of SEL) { const x = el.closest(s); if (x) return x; } return null; };
let wired = false;
function wire() {
  if (wired || typeof document === 'undefined') return; wired = true;
  document.addEventListener('input', (e) => { const el = ours(e.target); if (el) update(el); else if (list && !list.hidden) close(); }, true);
  document.addEventListener('selectionchange', () => { if (field && list && !list.hidden && document.activeElement && ours(document.activeElement) === field) update(field); });
  // keys go to the list first (before a box's own Enter-to-send)
  document.addEventListener('keydown', (e) => {
    if (!list || list.hidden || !hits.length || ours(e.target) !== field) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { pick = (pick + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; update(field); }
    else if (e.key === 'Enter' || e.key === 'Tab') choose(pick);
    else if (e.key === 'Escape') close();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  document.addEventListener('focusout', (e) => { if (ours(e.target) === field) setTimeout(() => { if (document.activeElement !== field) close(); }, 150); }, true);
  addEventListener('resize', () => { if (field && list && !list.hidden) update(field); });
  addEventListener('scroll', (e) => { if (e.target === list) return; if (field && list && !list.hidden) update(field); }, true);
}
export function mentionsOn(selector, who) { SEL.add(selector); if (who) ONLY.set(selector, who); wire(); }
export function attachMentions(el) { if (el) { el.setAttribute('data-mentions', ''); wire(); } return el; }
