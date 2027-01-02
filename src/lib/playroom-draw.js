// Drawing (/playroom/draw/; owner, Jan 2027): the kid's pictures, the drawing screen's buttons, Done. The paper itself = playroom-paint.js.
// The drawing screen covers the whole page (little hands hit everything) and saves by itself. Hanging one on the Fridge = a grown-up holds the button.
import { kid, mine, onKids, ready, askKid, signedIn } from './playroom-kids.js';
import { Paper } from './playroom-paint.js';
import { allPics, keepPic, dropPic } from './playroom-pics.js';
import { hang, whoami } from './playroom-fridge.js';
const $ = (id) => document.getElementById(id);
const B = $('pd').dataset.base, lineOf = (id) => `${B}/playroom/color/${id}.webp`, PAGES = new Set(JSON.parse($('pdArt').textContent));
const LONG = 1500, SHORT = 1200;      // the paper, sideways or up, whichever fits the screen
// a crayon box: the league's colors first, then what a kid needs for skin, hair, sky and grass
const COLORS = [['#ed402e', 'Red'], ['#f4862c', 'Orange'], ['#f6c835', 'Yellow'], ['#8aebc1', 'Mint'], ['#2eb57b', 'Green'], ['#1b6b4a', 'Dark green'], ['#7cc9ee', 'Light blue'],
  ['#0c9bd7', 'Blue'], ['#1f3a6e', 'Dark blue'], ['#a55cec', 'Purple'], ['#fb287e', 'Hot pink'], ['#ffb3cf', 'Pink'], ['#f8d3b5', 'Light skin'], ['#e89b7c', 'Skin'],
  ['#8d5a3b', 'Dark skin'], ['#b5773f', 'Tan'], ['#6b3f22', 'Brown'], ['#333333', 'Black'], ['#8a8a87', 'Gray'], ['#d5d5d2', 'Light gray'], ['#ffffff', 'White']];
const SIZES = { crayon: [16, 34, 64], marker: [24, 48, 90], eraser: [40, 80, 150], sticker: [170, 280, 430] };
const T = { k: 'crayon', c: '#ed402e', size: 1, sticker: 'star', inside: true };
let pic = null, pics = [], urls = [], dirty = false, saving = null, timer = 0, opening = 0;
const paper = new Paper($('pdPaper'), (id) => `${B}/playroom/stickers/${id}.webp`, () => { dirty = true; bar(); clearTimeout(timer); timer = setTimeout(save, 1200); });

// ---------- the front: this kid's pictures ----------
// a kid who's no longer on this device's row (he got named on a log in) leaves his pictures to whoever is here
const his = (p) => p.kid === kid().id || !mine().some((k) => k.id === p.kid);
async function list() {
  pics = (await allPics()).filter(his); urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  $('pdMine').hidden = !pics.length;
  $('pdPics').replaceChildren(...pics.map((p) => {
    const d = document.createElement('div'), b = document.createElement('button'), i = new Image(), u = URL.createObjectURL(p.thumb), t = document.createElement('button');
    urls.push(u); i.src = u; i.alt = ''; i.width = p.w; i.height = p.h; d.className = 'pd-p'; b.type = t.type = 'button'; b.className = 'pd-po'; b.setAttribute('aria-label', 'Open this picture'); b.append(i); b.onclick = () => go(p);
    t.className = 'pd-rm'; t.setAttribute('aria-label', 'Throw it out'); t.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>'; t.onclick = () => toss(p, u);
    d.append(b, t); return d;
  }));
}
function toss(p, u) { const d = $('pdPic'); d.querySelector('.pd-show').src = u; $('pdToss').onclick = async () => { await dropPic(p.id); d.close(); list(); }; d.showModal(); }
document.querySelectorAll('[data-new]').forEach((b) => { b.onclick = () => go(null, b.dataset.new || null); });

// ---------- the drawing screen ----------
async function go(p, page = null) {
  const st = $('pdSt'), n = ++opening; st.hidden = false; document.documentElement.classList.add('pd-open'); st.classList.add('wait');
  if (!history.state?.pd) history.pushState({ pd: 1 }, '');
  const r = $('pdStage').getBoundingClientRect(), up = r.height > r.width;
  pic = p ? { ...p } : { id: crypto.randomUUID(), kid: kid().id, page, w: up ? SHORT : LONG, h: up ? LONG : SHORT, hung: null };
  dirty = false; clearTimeout(timer);
  // a coloring page that's gone from the site still opens, without its lines (guy- = the first ones, head + shirt; files kept for pictures already started)
  try { await paper.open({ ...pic, line: pic.page && (PAGES.has(pic.page) || pic.page.startsWith('guy-')) ? lineOf(pic.page) : null }); } catch { if (n === opening) { out(); } return; }
  if (n !== opening) return;
  $('pdIn').hidden = !paper.line; st.classList.remove('wait'); fit(); bar();
}
function fit() { if (!pic) return; const s = $('pdStage'), q = getComputedStyle(s), W = s.clientWidth - parseFloat(q.paddingLeft) * 2, H = s.clientHeight - parseFloat(q.paddingTop) * 2, k = Math.min(W / pic.w, H / pic.h), p = $('pdPaper'); p.style.width = pic.w * k + 'px'; p.style.height = pic.h * k + 'px'; }
new ResizeObserver(fit).observe($('pdStage'));
async function save() {
  clearTimeout(timer); while (saving) await saving;
  if (!dirty || !pic) return; if (paper.live.size) { timer = setTimeout(save, 800); return; }
  dirty = false; const p = pic;
  saving = (async () => { Object.assign(p, await paper.save(), { at: Date.now() }); await keepPic(p); })().catch(() => { dirty = true; });
  await saving; saving = null;
}
async function out() { opening++; const p = pic; await save(); if (p !== pic) return; pic = null; $('pdSt').hidden = true; document.documentElement.classList.remove('pd-open'); await list(); }
const leave = () => { if (history.state?.pd) history.back(); else out(); };   // the browser's own Back does the same
addEventListener('popstate', () => { if (pic && !history.state?.pd) { $('pdEnd').close(); out(); } });
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
$('pdOut').onclick = leave;

function bar() {
  const st = $('pdSt'); st.style.setProperty('--c', T.c); st.dataset.k = T.k;
  st.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === T.k)));
  st.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.s === T.size)));
  st.querySelectorAll('[data-c]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === T.c)));
  st.querySelectorAll('[data-id]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === T.sticker)));
  $('pdSz').classList.toggle('off', T.k === 'fill'); $('pdIn').setAttribute('aria-pressed', String(T.inside));
  $('pdCols').hidden = T.k === 'sticker'; $('pdStk').hidden = T.k !== 'sticker';
  $('pdUndo').disabled = !paper.ops?.length; $('pdRedo').disabled = !paper.gone?.length;
}
$('pdCols').replaceChildren(...COLORS.map(([c, n]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.style.setProperty('--k', c); b.setAttribute('aria-label', n); return b; }));
$('pdCols').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { T.c = b.dataset.c; if (T.k === 'eraser') T.k = T.last || 'crayon'; bar(); } };
$('pdStk').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) { T.sticker = b.dataset.id; bar(); } };
$('pdTools').onclick = (e) => {
  const k = e.target.closest('[data-k]')?.dataset.k, s = e.target.closest('[data-s]');
  if (k) { if (k !== 'eraser' && k !== 'sticker') T.last = k; T.k = k; if (k === 'sticker') $('pdStk').querySelectorAll('img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); }); }
  // phones show one dot: a tap makes it the next size
  if (s) T.size = +s.dataset.s === T.size ? (T.size + 1) % 3 : +s.dataset.s;
  bar();
};
$('pdUndo').onclick = () => paper.undo(); $('pdRedo').onclick = () => paper.redo(); $('pdWipe').onclick = () => { if (paper.ops) paper.clear(); };
$('pdIn').onclick = () => { T.inside = !T.inside; bar(); };

// fingers, pens, mouse
const P = $('pdPaper'), S = $('pdStage');
const at = (e) => { const r = P.getBoundingClientRect(); return [(e.clientX - r.left) * pic.w / r.width, (e.clientY - r.top) * pic.h / r.height]; };
let pen = 0;
S.addEventListener('pointerdown', (e) => {
  if (!pic || $('pdSt').classList.contains('wait') || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault();
  if (e.pointerType === 'pen') pen = Date.now(); else if (e.pointerType === 'touch' && (Date.now() - pen < 4000 || Math.max(e.width, e.height) > 90)) return;   // the hand resting beside the pen, or a whole palm
  try { S.setPointerCapture(e.pointerId); } catch {}
  const [x, y] = at(e); paper.down(e.pointerId, x, y, { k: T.k, c: T.c, w: SIZES[T.k]?.[T.size], size: SIZES.sticker[T.size], sticker: T.sticker, inside: T.inside });
});
S.addEventListener('pointermove', (e) => { if (!pic) return; if (e.pointerType === 'pen' && e.pressure) pen = Date.now(); const l = e.getCoalescedEvents?.() || []; paper.move(e.pointerId, (l.length ? l : [e]).map(at)); });
for (const ev of ['pointerup', 'pointercancel']) S.addEventListener(ev, (e) => paper.up(e.pointerId));
// no scrolling, pinching or double-tap zoom while drawing (the sticker tray still scrolls). Never on a button: stopping the tiny slide a tap makes
// throws the tap away, and an Apple Pencil always slides a little, so it couldn't press anything (owner, Jan 2027)
$('pdSt').addEventListener('touchmove', (e) => { if (!e.target.closest('button,.pd-stk')) e.preventDefault(); }, { passive: false });
// a pen or finger that lets go on the button it went down on = a tap, however it slid in between; the browser's own click for it is then skipped
let tap = null, did = null;
const btn = (x, y) => document.elementFromPoint(x, y)?.closest('#pdSt button');
$('pdSt').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); tap = b && e.pointerType !== 'mouse' ? { b, id: e.pointerId } : null; });
$('pdSt').addEventListener('pointerup', (e) => {
  const t = tap; if (!t || t.id !== e.pointerId) return; tap = null;
  if (t.b.disabled || btn(e.clientX, e.clientY) !== t.b) return; t.b.click(); did = { b: t.b, at: Date.now() };
});
$('pdSt').addEventListener('pointercancel', () => { tap = null; });     // the sticker tray was scrolled
$('pdSt').addEventListener('click', (e) => { if (e.isTrusted && e.detail && did && Date.now() - did.at < 700 && did.b.contains(e.target)) { did = null; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
for (const ev of ['gesturestart', 'dblclick', 'contextmenu']) $('pdSt').addEventListener(ev, (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (pic && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) paper.redo(); else paper.undo(); } });

// ---------- Done ----------
let show = '';
const say = (t) => { $('pdMsg').textContent = t; };
function words() {
  const b = $('pdHang').firstElementChild, k = kid(); $('pdHang').classList.remove('ok'); $('pdHang').disabled = false;
  b.textContent = pic.hung ? 'Hang the new one up' : 'Hang it on the Fridge';
  $('pdGu').textContent = !signedIn() ? 'Grown-ups: log in and the whole league can see it.' : k.member ? 'Grown-ups: press and hold. Everyone in the league sees it.' : 'Grown-ups: press and hold. You\'ll add a first name first.';
}
$('pdDone').onclick = async () => {
  if (!pic || $('pdSt').classList.contains('wait')) return; say(''); await ready; if (!pic) return;
  URL.revokeObjectURL(show); show = URL.createObjectURL(await paper.jpeg(900)); $('pdShow').src = show; words(); $('pdEnd').showModal(); save();
};
document.querySelectorAll('.pd-dl').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }));
$('pdAll').onclick = () => { $('pdEnd').close(); leave(); };
$('pdSave').onclick = async () => {
  const b = await paper.jpeg(1500, .92), f = new File([b], `${(kid().name || 'my').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-picture.jpg`, { type: 'image/jpeg' });
  // phones + iPads: the share sheet (Save Image goes to Photos)
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
};
// press and hold = a grown-up (keyboard: Enter)
const H = $('pdHang'); let held = 0;
const stop = () => { clearTimeout(held); held = 0; H.classList.remove('dn'); };
H.addEventListener('pointerdown', (e) => { if (H.disabled || !signedIn()) return; e.preventDefault(); H.classList.add('dn'); held = setTimeout(() => { stop(); up(); }, 1300); });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) H.addEventListener(ev, () => { if (held) say('Keep holding it.'); stop(); });
H.addEventListener('contextmenu', (e) => e.preventDefault());
H.addEventListener('click', async (e) => { if (!signedIn()) { await save(); location.href = `${B}/login/?next=${encodeURIComponent(location.pathname)}`; } else if (e.detail === 0) up(); });
async function up() {
  if (H.disabled || !pic) return; const k = kid(), p = pic;
  if (!k.member) { askKid(); return; }
  H.disabled = true; say(''); H.firstElementChild.textContent = 'Hanging it up…';
  try {
    if (!await whoami()) throw new Error('Log in first.');
    const blob = await paper.jpeg(1400, .86);
    p.hung = await hang({ blob, w: p.w, h: p.h, kid: k, old: p.hung }); dirty = true; await save();
    H.classList.add('ok'); H.firstElementChild.textContent = "It's on the Fridge!"; $('pdGu').innerHTML = `<a href="${B}/playroom/fridge/">See the Fridge</a>`;
  } catch (e) { words(); say(e?.code === 'P0001' ? e.message : "That didn't work. Try again in a minute."); }
}
onKids(() => { if (!pic) list(); else if ($('pdEnd').open && !H.disabled) words(); });
bar();
if (history.state?.pd) history.replaceState(null, '');
