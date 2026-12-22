// Edit a weekly update right on its page: words and pictures. Shared by the commish's inbox (Settings > Commissioner >
// Inbox) and the Updates page (the commish update's upload + edit sheets).
//   The update is a full HTML page in a sandboxed frame (no scripts). Words = designMode in the frame.
//   Pictures: Add picture puts one at the cursor (or in the middle of what's on screen); a tap on any picture opens its
//   menu. One added here gets Swap, Size, Side, Up / Down, Remove; one that came with the page (an avatar, the Plate)
//   gets Swap + Remove, since its spot belongs to the page's own layout. Swap + Remove can be undone.
//   Pasting or dropping a picture file onto the page adds it too.
// Files go to the 'uploads' bucket (photos shrunk first, SVGs and GIFs as they are). An added picture carries its own
// inline styles, so it looks the same on Updates, in the Wix copy and in any future template. CSS: src/styles/page-edit.css.

const TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif' };
const ACCEPT = 'image/*,.svg,.heic';
const MAX_SIDE = 1800, MAX_BYTES = 20 * 1048576;
const extOf = (f) => (f.name?.match(/\.(\w{1,8})$/) || [, ''])[1].toLowerCase();
const typeOf = (f) => f.type || TYPES[extOf(f)] || '';
export const isPicture = (f) => /^image\//.test(typeOf(f));

const loads = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
const dataUrl = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });

// a phone photo is 3-10 MB: bring it down to what the page can show. SVGs, GIFs and small files stay as they are.
async function shrink(file) {
  const type = typeOf(file);
  if (/svg|gif/.test(type)) return new File([file], file.name, { type });
  const url = URL.createObjectURL(file);
  try {
    const im = await loads(url).catch(() => { throw new Error(/hei[cf]/.test(type) ? "This browser can't read iPhone HEIC photos. Save it as a JPEG first" : "That file isn't a picture this browser can read"); });
    const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight));
    if (k === 1 && file.size < 900 * 1024 && !/hei[cf]/.test(type)) return new File([file], file.name, { type });
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const out = /png|webp|avif/.test(type) ? 'image/png' : 'image/jpeg';   // a png may be see-through
    const blob = await new Promise((r) => c.toBlob(r, out, 0.86));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + (out === 'image/png' ? '.png' : '.jpg'), { type: out }) : file;
  } finally { URL.revokeObjectURL(url); }
}

// file -> a link that shows as a picture
export async function uploadPicture(sb, who, file) {
  if (file.size > MAX_BYTES) throw new Error('Pictures must be under 20 MB');
  const f = await shrink(file), ext = Object.keys(TYPES).find((k) => TYPES[k] === f.type) || 'bin';
  const path = `${who}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('uploads').upload(path, f, { contentType: f.type, upsert: false });
  if (error) throw error;
  const url = sb.storage.from('uploads').getPublicUrl(path).data.publicUrl;
  try { await loads(url); return url; } catch {
    // stored, but the link doesn't draw: a small one can ride inside the page instead
    if (f.size < 300 * 1024) return dataUrl(f);
    throw new Error("It uploaded but won't show. Try it as a PNG or JPEG");
  }
}

const SIZE = { s: 240, m: 420, l: 0 };
const styleFor = (w, side) => {
  if (w === 'l') return 'clear:both;margin:18px 0;width:100%';
  const px = SIZE[w];
  if (side === 'c') return `clear:both;margin:18px auto;width:min(${px}px,100%)`;
  return `float:${side === 'l' ? 'left' : 'right'};margin:4px ${side === 'l' ? '16px 10px 0' : '0 10px 16px'};width:min(${px}px,46%)`;
};
const restyle = (fig, w, side) => { fig.dataset.w = w; fig.dataset.side = w === 'l' ? 'c' : side; fig.setAttribute('style', styleFor(w, fig.dataset.side)); };

// ---- where a picture may go: between blocks that simply stack, never inside a grid, a row, a link or a sentence
const shown = (el) => el.nodeType === 1 && !/^(STYLE|SCRIPT|LINK|META|TEMPLATE|BR)$/.test(el.tagName);
const stacks = (el) => {
  if (/^(P|H[1-6]|A|BUTTON|FIGURE|UL|OL|LI|TABLE|DETAILS|SUMMARY)$/.test(el.tagName) || el.closest('svg') || el.hasAttribute('data-poll')) return false;
  const cs = el.ownerDocument.defaultView.getComputedStyle(el);
  if (!/^(block|flow-root)$/.test(cs.display)) return false;
  const kids = [...el.children].filter(shown);
  return kids.length > 0 && kids.every((k) => !/^inline/.test(el.ownerDocument.defaultView.getComputedStyle(k).display))
    && ![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
};
// every spot on the page, top to bottom, as [parent, the element after it]
function spots(doc, fig) {
  let root = doc.body, only;
  while ((only = [...root.children].filter((k) => shown(k) && k !== fig)).length === 1 && stacks(only[0])) root = only[0];
  const out = [];
  (function walk(box) {
    for (const k of [...box.children].filter((x) => shown(x) && x !== fig)) { out.push([box, k]); if (stacks(k)) walk(k); }
    out.push([box, null]);
  })(root);
  return out;
}
const after = (el, fig) => { let n = el.nextElementSibling; while (n && (n === fig || !shown(n))) n = n.nextElementSibling; return n; };
// the closest spot right after whatever holds this node
function spotAfter(doc, node) {
  const all = spots(doc, null);
  for (let el = node?.nodeType === 1 ? node : node?.parentElement; el && el !== doc.body; el = el.parentElement) {
    const next = after(el, null), hit = all.find(([p, b]) => p === el.parentElement && b === next);
    if (hit) return hit;
  }
  return null;
}

// a picture on the left / right wraps with the paragraphs after it and must not squeeze what comes next (a grid, a card,
// a heading): that next thing starts below it. Worked out again after every change, so nothing stale is left behind.
const isText = (el) => /^(P|UL|OL)$/.test(el.tagName);
function tidy(doc) {
  doc.querySelectorAll('[data-s4c]').forEach((el) => { el.style[el.dataset.s4c === 'c' ? 'clear' : 'display'] = ''; el.removeAttribute('data-s4c'); if (!el.getAttribute('style')) el.removeAttribute('style'); });
  doc.querySelectorAll('figure.s4-pic').forEach((fig) => {
    if (fig.dataset.side === 'c') return;
    let n = after(fig, fig); while (n && isText(n)) n = after(n, fig);
    if (n?.classList.contains('s4-pic')) return;
    if (n) { n.style.clear = 'both'; n.dataset.s4c = 'c'; } else if (fig.parentElement !== doc.body) { fig.parentElement.style.display = 'flow-root'; fig.parentElement.dataset.s4c = 'd'; }
  });
}

const ic = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const UP = ic('<path d="M8 13V3M3.5 7.5L8 3l4.5 4.5"/>'), DOWN = ic('<path d="M8 3v10M3.5 8.5L8 13l4.5-4.5"/>');
export const PIC_ICON = ic('<rect x="1.5" y="2.5" width="13" height="11" rx="2.5"/><path d="M2 11.5l3.5-3.5 3 3 2-2 3.5 3"/><circle cx="10.6" cy="6" r=".8" fill="currentColor"/>');

// box: an empty element to draw in. upload(file) -> url. onChange() = something changed. onError(text).
export function pageEditor({ box, html, upload, onChange = () => {}, onError = () => {} }) {
  let edit = false, sel = null, last = null, busy = 0, undo = null, saved = html, dead = false;
  box.classList.add('pe');
  const frame = document.createElement('iframe');
  frame.title = 'Update page';
  frame.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  const ring = document.createElement('div'); ring.className = 'pe-ring'; ring.hidden = true;
  const menu = document.createElement('div'); menu.className = 'pe-menu'; menu.hidden = true; menu.setAttribute('role', 'toolbar'); menu.setAttribute('aria-label', 'Picture');
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = ACCEPT; pick.hidden = true;
  const doc = () => { try { return frame.contentDocument; } catch { return null; } };

  const fit = () => { const d = doc(), b = d?.body; if (!b) return; const cs = getComputedStyle(b);
    const h = Math.ceil(Math.max(b.scrollHeight, b.getBoundingClientRect().height) + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
    if (Math.abs(h - frame.offsetHeight) > 2) frame.style.height = h + 'px';
    place(); };
  const changed = () => { const d = doc(); if (d?.body) tidy(d); fit(); onChange(); };

  // ---- the picked picture: a ring round it and its menu
  const figOf = (img) => img?.closest('figure.s4-pic');
  function place() {
    const at = sel?.isConnected ? sel : null;
    ring.hidden = !at; if (!at && !undo) { menu.hidden = true; return; }
    const r = at ? at.getBoundingClientRect() : undo.at;
    if (at) Object.assign(ring.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
    menu.hidden = false;
    const w = menu.offsetWidth, h = menu.offsetHeight, W = box.clientWidth, H = frame.offsetHeight;
    let y = r.top + r.height + 12; if (y + h > H - 8) y = Math.max(8, r.top - h - 12);
    Object.assign(menu.style, { left: Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2)) + 'px', top: y + 'px' });
  }
  const seg = (name, now, list, label) => `<div class="pe-seg" role="group" aria-label="${label}" style="--n:${list.length};--i:${list.findIndex(([k]) => k === now)}">${list.map(([k, l]) => `<button type="button" data-pe="${name}" data-v="${k}" aria-pressed="${k === now}">${l}</button>`).join('')}</div>`;
  function drawMenu() {
    const fig = figOf(sel), wait = sel?.hasAttribute('data-uploading');
    if (!sel) { menu.innerHTML = undo ? `<div class="pe-row"><span class="pe-say">${undo.text}</span><button type="button" class="pe-b" data-pe="undo">Undo</button></div>` : ''; place(); return; }
    menu.innerHTML = wait ? '<span class="pe-say">Uploading…</span>' : `
      ${fig ? `<div class="pe-segs">${seg('size', fig.dataset.w, [['s', 'Small'], ['m', 'Medium'], ['l', 'Full']], 'Size')}
      ${fig.dataset.w === 'l' ? '' : seg('side', fig.dataset.side, [['l', 'Left'], ['c', 'Center'], ['r', 'Right']], 'Side')}</div>` : ''}
      <div class="pe-row"><button type="button" class="pe-b" data-pe="swap">Swap</button>
      ${fig ? `<button type="button" class="pe-b ic" data-pe="up" aria-label="Move up" title="Move up">${UP}</button><button type="button" class="pe-b ic" data-pe="down" aria-label="Move down" title="Move down">${DOWN}</button>` : ''}
      <button type="button" class="pe-b" data-pe="remove">Remove</button>${undo ? '<button type="button" class="pe-b" data-pe="undo">Undo</button>' : ''}</div>`;
    place();
  }
  const select = (img, keepUndo) => { sel = img; if (!keepUndo) undo = null; drawMenu(); };
  const bring = () => { fit(); menu.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

  // ---- putting pictures in
  async function fill(img, file) {
    const was = img.getAttribute('src'), round = img.style.borderRadius, tmp = URL.createObjectURL(file), fig = figOf(img);
    busy++; img.setAttribute('data-uploading', '1'); img.removeAttribute('srcset'); img.src = tmp;
    if (fig) img.style.borderRadius = /jpe?g|hei[cf]/.test(typeOf(file)) ? '14px' : '0';
    img.addEventListener('load', () => { fit(); if (!was) bring(); }, { once: true });
    if (sel === img) drawMenu();
    try {
      img.src = await upload(file);
      undo = !was ? null : { text: 'Picture swapped', run() { if (was) img.setAttribute('src', was); img.style.borderRadius = round; if (!img.getAttribute('style')) img.removeAttribute('style'); select(img); } };
      img.addEventListener('load', fit, { once: true });
    } catch (err) {
      if (was) { img.setAttribute('src', was); img.style.borderRadius = round; } else { (fig || img).remove(); if (sel === img) sel = null; }
      onError(`Couldn't add ${file.name}: ${err.message || 'try again'}`);
    } finally {
      busy--; img.removeAttribute('data-uploading'); URL.revokeObjectURL(tmp);
      if (!dead) { drawMenu(); changed(); }
    }
  }
  function add(files, where) {
    const d = doc(); if (!d) return;
    const pics = [...files].filter(isPicture);
    if (!pics.length) { onError('Pick a picture: a photo, PNG, GIF or SVG.'); return; }
    setEdit(true);
    let spot = where || (last && d.contains(last) && spotAfter(d, last)) || middle(d) || [d.body, null];
    for (const file of pics) {
      const fig = d.createElement('figure'), img = d.createElement('img');
      fig.className = 's4-pic'; fig.contentEditable = 'false';
      img.alt = file.name.replace(/\.\w+$/, '').replace(/^(img|dsc|image)?[\s_\-\d]*$/i, '').replace(/[_-]+/g, ' ').trim();
      img.setAttribute('style', 'display:block;width:100%;height:auto');
      restyle(fig, 'm', 'c'); fig.append(img);
      spot[0].insertBefore(fig, spot[1]);
      select(img); fill(img, file);
    }
    requestAnimationFrame(bring);
  }
  // nothing tapped yet: the spot nearest the middle of what's on screen
  function middle(d) {
    const y = innerHeight / 2 - frame.getBoundingClientRect().top; let best = null, gap = Infinity;
    // not inside a colored or bordered box (the title card, a game card): that takes a tap in it first
    const plain = (el) => { const cs = d.defaultView.getComputedStyle(el); return el === d.body || (/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor) && !parseFloat(cs.borderTopWidth)); };
    for (const s of spots(d, null)) {
      if (!plain(s[0])) continue;
      const prev = s[1] ? s[1].previousElementSibling : s[0].lastElementChild;
      const at = s[1] ? s[1].getBoundingClientRect().top : prev ? prev.getBoundingClientRect().bottom : null;
      if (at != null && Math.abs(at - y) < gap) { gap = Math.abs(at - y); best = s; }
    }
    return best;
  }
  function move(dir) {
    const fig = figOf(sel), d = doc(), all = spots(d, fig), next = after(fig, fig);
    const i = all.findIndex(([p, b]) => p === fig.parentElement && b === next), to = all[(i < 0 ? 0 : i) + dir];
    if (!to) return;
    to[0].insertBefore(fig, to[1]); undo = null; drawMenu(); changed(); bring();
  }

  let forSwap = null;
  pick.addEventListener('change', () => { const f = [...pick.files]; pick.value = ''; if (!f.length) return;
    if (forSwap?.isConnected) { if (!isPicture(f[0])) { onError('Pick a picture: a photo, PNG, GIF or SVG.'); return; } fill(forSwap, f[0]); } else add(f); });
  menu.addEventListener('mousedown', (e) => e.preventDefault());   // keep the cursor where it is
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pe]'); if (!b) return; e.stopPropagation();
    const k = b.dataset.pe, fig = figOf(sel);
    if (k === 'swap') { forSwap = sel; pick.multiple = false; pick.click(); return; }
    if (k === 'undo') { const u = undo; undo = null; u?.run(); drawMenu(); changed(); return; }
    if (k === 'up' || k === 'down') { move(k === 'up' ? -1 : 1); return; }
    if (k === 'remove') {
      const el = fig || sel, p = el.parentNode, n = el.nextSibling, img = sel, at = el.getBoundingClientRect();
      undo = { text: 'Picture removed', at: { left: at.left, top: at.top, width: at.width, height: 0 }, run() { p.insertBefore(el, n?.parentNode === p ? n : null); select(img); } };
      el.remove(); sel = null; drawMenu(); changed(); requestAnimationFrame(() => menu.scrollIntoView({ block: 'nearest' })); return;
    }
    if (k === 'size' || k === 'side') {
      restyle(fig, k === 'size' ? b.dataset.v : fig.dataset.w, k === 'side' ? b.dataset.v : fig.dataset.side);
      // to the side with no words after it: go up beside the paragraph above
      const next = after(fig, fig), prev = fig.previousElementSibling;
      if (k === 'side' && b.dataset.v !== 'c' && !(next && isText(next)) && prev && isText(prev)) prev.before(fig);
      const s = b.closest('.pe-seg'), both = !!menu.querySelectorAll('.pe-seg')[1];
      s.style.setProperty('--i', [...s.children].indexOf(b)); [...s.children].forEach((x) => x.setAttribute('aria-pressed', x === b));
      if ((fig.dataset.w !== 'l') !== both) drawMenu(); else place();   // redraw only when the Side row comes or goes, so the pill slides
      changed();
    }
  });

  frame.addEventListener('load', () => {
    const d = doc(); if (!d) return;
    sel = null; last = null; undo = null; drawMenu();
    fit(); setTimeout(fit, 400); setTimeout(fit, 1500);
    try { new ResizeObserver(fit).observe(d.body); } catch {}
    d.designMode = edit ? 'on' : 'off';
    d.addEventListener('selectionchange', () => { const s = d.getSelection(); if (edit && s?.rangeCount) last = s.focusNode; });
    d.addEventListener('input', () => { if (sel || undo) { sel = null; undo = null; drawMenu(); } onChange(); });
    d.addEventListener('click', (e) => {
      if (!edit) return;
      if (e.target.closest?.('a')) e.preventDefault();   // a tap is for the cursor, not the link
      const img = e.target.closest?.('img') || e.target.closest?.('figure.s4-pic')?.querySelector('img');
      if (img) { last = img; if (img !== sel) { select(img); menu.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } } else if (sel || undo) { sel = null; undo = null; drawMenu(); }
    }, true);
    const files = (t) => [...(t?.files || [])].filter(isPicture);
    d.addEventListener('paste', (e) => { const f = files(e.clipboardData); if (edit && f.length) { e.preventDefault(); add(f); } });
    d.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
    d.addEventListener('drop', (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); add(e.dataTransfer.files, spotAfter(d, e.target)); });
  });
  frame.srcdoc = html.replace(/<head([^>]*)>/i, '<head$1><base target="_blank" data-s4>');
  box.replaceChildren(frame, ring, menu, pick);

  function setEdit(on) {
    edit = !!on; box.classList.toggle('editing', edit);
    const d = doc(); if (d) d.designMode = edit ? 'on' : 'off';
    if (!edit) { sel = null; undo = null; drawMenu(); }
    api.onEdit?.(edit);
  }
  const api = {
    frame, onEdit: null, setEdit,
    get busy() { return busy > 0; },
    addPicture() { forSwap = null; pick.multiple = true; pick.click(); },
    // the whole page as it stands now
    html() {
      const d = doc(); if (!d?.documentElement || !d.body) return saved;
      const root = d.documentElement.cloneNode(true);
      root.querySelectorAll('base[data-s4]').forEach((b) => b.remove());
      const dt = /^\s*<!doctype[^>]*>/i.exec(html);
      return (saved = (dt ? dt[0] : '<!doctype html>') + root.outerHTML);
    },
    close() { dead = true; },
  };
  return api;
}
