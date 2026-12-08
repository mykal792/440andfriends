// Touch screens only (phones, iPads): tapping a member's face or name (the profile links from
// profile-link.js) first opens a small bubble - face, name, a View profile button and an X - so a
// stray tap doesn't throw you onto someone's profile. Tap the button to go; tap the X or anywhere
// else to close. With a mouse the links go straight through (the hover already shows them).
import { DATA_URL } from '../data/pages.js';

const touch = matchMedia('(hover: none)');
const NAMES = () => window.S4_PROFILE_NAMES || {};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
let pop = null, from = null;

function close() {
  if (!pop) return;
  const p = pop; pop = null; from = null;
  p.classList.remove('on');
  setTimeout(() => p.remove(), 160);
}

function open(a) {
  close();
  const key = (a.getAttribute('href').match(/\/profiles\/([^/]+)\/?$/) || [])[1];
  if (!key) return false;
  const name = NAMES()[key] || key;
  const el = document.createElement('div');
  el.className = 's4-pp';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${name} profile`);
  el.innerHTML = `<div class="s4-pp-top"><img class="s4-pp-av" src="${DATA_URL}avatars/${encodeURIComponent(key)}.svg" alt=""><b class="s4-pp-nm">${esc(name)}</b><button type="button" class="s4-pp-x" aria-label="Close">${X}</button></div><a class="s4-pp-go" href="${a.getAttribute('href')}">View profile</a><i class="s4-pp-tip"></i>`;
  document.body.append(el);
  // above the tapped face/name, or below it when there's no room; kept inside the screen
  const t = (a.querySelector('img,svg') || a).getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, m = 12;
  const below = t.top - h - 14 < m;
  const left = Math.min(Math.max(m, t.left + t.width / 2 - w / 2), innerWidth - w - m);
  el.style.left = `${left + scrollX}px`;
  el.style.top = `${(below ? t.bottom + 12 : t.top - h - 12) + scrollY}px`;
  el.classList.toggle('below', below);
  el.style.setProperty('--tip', `${Math.min(Math.max(18, t.left + t.width / 2 - left), w - 18)}px`);
  el.querySelector('.s4-pp-x').addEventListener('click', close);
  requestAnimationFrame(() => el.classList.add('on'));
  pop = el; from = a;
  return true;
}

document.addEventListener('click', (e) => {
  if (!touch.matches) return;
  if (pop && pop.contains(e.target)) return;                 // the bubble's own button / X
  const a = e.target.closest('a.s4-plf, a.s4-pln');
  if (a && a === from) { e.preventDefault(); close(); return; }   // same face again: just close
  if (a && open(a)) { e.preventDefault(); return; }
  if (pop) close();
}, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
addEventListener('resize', close);
