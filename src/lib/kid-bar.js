// The "Who's playing?" row (src/components/KidBar.astro) on top of src/lib/playroom-kids.js. sure() = the site's "are you sure" for the Playroom.
import { kid, online, onKids, pick, saveKid, dropKid, label, signedIn, canOnline, setOpener, mine } from './playroom-kids.js';
import { PLAYROOM } from '../data/league.js';
const $ = (id) => document.getElementById(id);
const row = $('kdList'), onEl = $('kdOn'), box = $('kdName'), sureBox = $('kdSure');
const PEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l.7-3.3L13.4 4a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3l-8.7 8.7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const dad = (k) => String((window.S4_PROFILE_NAMES || {})[k.member] || '').toLowerCase().replace(/^./, (c) => c.toUpperCase());
export const owns = (n) => n + (/s$/i.test(n) ? "'" : "'s");
const where = (p) => PLAYROOM.things.find((t) => t.slug === p)?.name || '';

function draw() {
  if (!row) return;
  const c = kid(), L = mine();
  row.replaceChildren(...L.map((k) => {
    const is = k.id === c.id, b = Object.assign(document.createElement('button'), { type: 'button', className: 'kd-k' + (is ? ' on' : '') });
    const t = document.createElement('span'); t.textContent = is && !k.name ? 'Add your name' : label(k); b.append(t);
    b.setAttribute('aria-pressed', String(is));
    if (is) { b.insertAdjacentHTML('beforeend', PEN); b.title = 'Change the name'; }
    b.onclick = () => (is ? ask(k) : pick(k.id));
    return b;
  }));
  if (L.length < 8) { const b = Object.assign(document.createElement('button'), { type: 'button', className: 'kd-k new', textContent: '+ Add a kid' }); b.onclick = () => ask(null); row.append(b); }
  if (!onEl) return;
  const o = online(); onEl.hidden = !canOnline(); onEl.classList.toggle('none', !o.length);
  onEl.replaceChildren(document.createTextNode(o.length ? 'On now: ' : 'No other kids on right now'));
  o.forEach((k, i) => { const s = document.createElement('span'), b = document.createElement('b'), w = where(k.page); b.textContent = k.name; s.append(b, ` (${owns(dad(k))} kid${w ? ', ' + w : ''})${i < o.length - 1 ? ', ' : ''}`); onEl.append(s); });
}

let cur = null;
const msg = box?.querySelector('.cc-msg'), input = box?.querySelector('input'), del = box?.querySelector('[data-kd-del]'), go = box?.querySelector('.cc-send');
function ask(k) {
  cur = k; input.value = k?.name || ''; msg.textContent = ''; go.disabled = false;
  box.querySelector('[data-kd-t]').textContent = signedIn() ? 'First name only. Other league members see it when they\'re logged in, so the kids can find each other.' : 'The name stays on this device. A grown-up can log in to let kids play each other.';
  del.hidden = !k || mine().length < 2; del.textContent = k?.name ? `Take ${k.name} off` : 'Delete this one';
  box.showModal(); input.focus();
}
export function sure(head, text, yes, f) {
  sureBox.querySelector('.cc-h').textContent = head; sureBox.querySelector('[data-kd-t]').textContent = text;
  const b = sureBox.querySelector('[data-kd-yes]'); b.textContent = yes; b.onclick = () => { sureBox.close(); f(); };
  sureBox.showModal(); sureBox.querySelector('.ps-keep').focus();
}
if (box) {
  box.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); go.disabled = true; msg.textContent = '';
    const bad = await saveKid(cur, input.value); go.disabled = false;
    if (bad) msg.textContent = bad; else box.close();
  };
  del.onclick = () => { const k = cur; box.close(); sure(k.name ? `Take ${k.name} off?` : 'Delete it?', `${k.name ? owns(k.name) + ' shelf' : 'This shelf'} on this device goes too.`, 'Yes', async () => { const bad = await dropKid(k); if (bad) { ask(k); msg.textContent = bad; } }); };
  [box, sureBox].forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest?.('[data-kd-x]')) d.close(); }));
  setOpener(() => ask(signedIn() && !kid().member ? kid() : null));
  onKids(draw);
}
