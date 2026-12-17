// Shelf lab "Request an item" (owner, Dec 2026): any [data-shelf-req] opens the form (item name, optional description,
// optional link to a picture). Sent through shelf_request() (migration 068) to the commish's inbox, where it shows as a
// "Shelf request" with the picture; it rings his bell. Members only (the lab needs a log-in anyway).
import { sb } from './supabase.js';

const dlg = document.getElementById('srDlg');
const form = document.getElementById('srForm');
if (dlg && form) {
  const done = dlg.querySelector('.cc-done'), msg = form.querySelector('.cc-msg'), btn = form.querySelector('.cc-send');
  const f = { item: form.querySelector('[name=item]'), desc: form.querySelector('[name=desc]'), image: form.querySelector('[name=image]') };
  const open = () => {
    form.hidden = false; done.hidden = true; msg.textContent = ''; btn.disabled = false; btn.textContent = 'Submit';
    document.documentElement.classList.add('cc-open');
    dlg.showModal(); f.item.focus();
  };
  dlg.addEventListener('close', () => document.documentElement.classList.remove('cc-open'));
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('[data-shelf-req]')) { e.preventDefault(); open(); return; }
    if (t.closest('[data-sr-close]') || t === dlg) dlg.close();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const item = f.item.value.trim(), desc = f.desc.value.trim();
    let image = f.image.value.trim();
    if (!item) { msg.textContent = 'Name the item first.'; f.item.focus(); return; }
    if (image && !/^https?:\/\//i.test(image)) image = 'https://' + image;
    if (image && !/^https?:\/\/\S+$/i.test(image)) { msg.textContent = "That link doesn't look right."; f.image.focus(); return; }
    btn.disabled = true; btn.textContent = 'Sending…'; msg.textContent = '';
    const { error } = await sb.rpc('shelf_request', { p_item: item, p_desc: desc || null, p_image: image || null, p_page: location.pathname });
    btn.textContent = 'Submit';
    if (error) { btn.disabled = false; msg.textContent = error.message || "Didn't send. Try again."; return; }
    form.reset();
    form.hidden = true; done.hidden = false;
    done.querySelector('.cc-send').focus();
  });
}
