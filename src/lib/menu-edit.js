// Move your own menu tiles around, like an iPhone home screen (owner, Dec 2026). Members only: the menu's Edit button, or press and
// hold a tile. Drag to reorder, drop on a folder to put a tile in it, the – on a tile inside a folder takes it out (or drag it up to
// "‹ Menu"). The – on any other tile hides it: it waits in the Hidden row (only there while editing), a tap puts it back where it was.
// Hidden pages keep their footer link. Saved on the account (member_settings.menu_layout, migration 088) and on the device (localStorage s4-menu), so the
// menu is right before the account answers. Nothing saved = the order in pages.js.
import { sb, currentMember } from './supabase.js';
import { MENU_PAGE1 as PAGE1 } from '../data/pages.js';   // tiles on a phone's first page (4 x 5)

const HOLD = 480;          // press and hold = start editing
const LIFT = 140;          // while editing, a finger rests this long before a tile lifts (a quick swipe still changes pages)
const KEY = 's4-menu';

const hdr = document.getElementById('s4-hdr'), drop = document.getElementById('menuPanel'), pages = document.getElementById('s4Pages');
const grids = [...pages.querySelectorAll('.s4-grid')], dots = document.getElementById('s4Dots');
const editBtn = document.getElementById('s4Edit'), doneBtn = document.getElementById('s4EditDone'), resetBtn = document.getElementById('s4EditReset');
const hint = document.getElementById('s4EditHint'), say = document.getElementById('s4EditSay');
const hid = document.getElementById('s4Hid'), hidRow = document.getElementById('s4HidRow'), shed = document.getElementById('s4Shed');
const still = matchMedia('(prefers-reduced-motion:reduce)');
const folds = Object.fromEntries([...drop.querySelectorAll('.s4-fold')].map((f) => [f.dataset.folder, f]));
const TILE = Object.fromEntries([...drop.querySelectorAll('.s4-tile')].map((t) => [t.dataset.slug, t]));
const nameOf = (slug) => TILE[slug].querySelector('.s4-label').textContent;
const gridOf = (f) => folds[f].querySelector('.s4-fgrid');
const slugs = (el) => [...el.querySelectorAll('.s4-tile')].map((t) => t.dataset.slug);

// ---- the layout ----
// top = the menu's tiles in order, in = each folder's, hide = [slug, the place it had] for each hidden one
const read = () => ({ top: grids.flatMap(slugs), in: Object.fromEntries(Object.keys(folds).map((f) => [f, slugs(gridOf(f))])), hide: [] });
const DEF = read();
const copy = (l) => ({ top: [...l.top], in: Object.fromEntries(Object.entries(l.in).map(([k, v]) => [k, [...v]])), hide: l.hide.map((h) => [...h]) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let NOW = copy(DEF), EDIT = false, DRAG = null, UNDO = null;

// a saved layout against today's pages: gone pages drop out, a new one goes where pages.js puts it: in its folder, else at the end
function fit(l) {
  if (!l || !Array.isArray(l.top)) return copy(DEF);
  const seen = new Set(), keep = (a, noFold) => (Array.isArray(a) ? a : []).filter((s) => TILE[s] && !(noFold && folds[s]) && !seen.has(s) && seen.add(s));
  const out = { top: keep(l.top), in: {}, hide: [] };
  (Array.isArray(l.hide) ? l.hide : []).forEach((h) => { if (Array.isArray(h) && keep([h[0]]).length) out.hide.push([h[0], Math.max(0, h[1] | 0)]); });
  Object.keys(folds).forEach((f) => { out.in[f] = keep(l.in?.[f], true); });
  Object.keys(folds).forEach((f) => DEF.in[f].forEach((s) => { if (!seen.has(s)) out.in[f].push(s); }));
  DEF.top.forEach((s) => { if (!seen.has(s)) out.top.push(s); });
  return out;
}

const shown = (s) => !TILE[s].hidden;
function minis(f) {
  const box = TILE[f].querySelector('.s4-minis'), want = NOW.in[f].slice(0, 4);
  if (want.join() === [...box.children].map((m) => m.dataset.mini).join()) return;
  box.replaceChildren(...want.map((s) => {
    const m = Object.assign(document.createElement('span'), { className: 's4-mini' }); m.dataset.mini = s;
    m.append(...[...TILE[s].querySelectorAll('.s4-box > svg')].map((v) => v.cloneNode(true)));
    return m;
  }));
}
// put every tile where the layout says. Only moves what's out of place, so nothing reloads.
const fill = (el, list) => list.forEach((s, i) => { if (el.children[i] !== TILE[s]) el.insertBefore(TILE[s], el.children[i] || null); });
function lay() {
  // take the pages in turn: page 1 fills up first, the rest go on page 2
  fill(grids[0], grids[1] ? NOW.top.slice(0, PAGE1) : NOW.top);
  if (grids[1]) fill(grids[1], NOW.top.slice(PAGE1));
  NOW.hide.forEach(([s]) => { if (TILE[s].parentNode !== shed) shed.append(TILE[s]); });
  Object.keys(folds).forEach((f) => {
    fill(gridOf(f), NOW.in[f]); minis(f);
    const n = NOW.in[f].length, c = n > 4 ? 3 : 2, cu = n > 8 ? 3 : 2, s = folds[f].querySelector('.s4-fin').style;
    s.setProperty('--c', c); s.setProperty('--r', Math.max(1, Math.ceil(n / c)));
    s.setProperty('--cw', Math.min(Math.max(n, 3), 4)); s.setProperty('--rw', Math.max(1, Math.ceil(n / 4)));
    s.setProperty('--cu', cu); s.setProperty('--ri', Math.max(1, Math.ceil(n / cu)));
    folds[f].classList.toggle('s4-none', !n);
    TILE[f].classList.toggle('s4-none', !n);   // an empty folder only shows while editing
  });
  const n = NOW.top.filter(shown).length, two = NOW.top.length > PAGE1;
  drop.style.setProperty('--nw', Math.ceil(n / 6)); drop.style.setProperty('--nu', Math.ceil(n / 4));   // rows on iPad / desktop
  drop.style.setProperty('--np', Math.max(1, Math.ceil(NOW.top.slice(0, PAGE1).filter(shown).length / 4))); drop.classList.toggle('s4-one', !two);   // phones
  drop.classList.toggle('s4-ownfoot', n % 4 === 0 || n % 4 === 3);   // upright iPad: no room beside the last tiles for the buttons
  // a tile that left a folder drops what the folder's closing did to it (it shrank into the small icon)
  NOW.top.forEach((s) => TILE[s].querySelector('.s4-box').getAnimations().forEach((a) => a.id === 's4fly' && a.cancel()));
  if (grids[1]) { grids[1].classList.toggle('s4-off', !two); dots.classList.toggle('s4-off', !two); }
  hiddenRow();
  window.s4Badges?.();
}
// the Hidden row: a small pill per hidden tile, only while editing
function hiddenRow() {
  const want = NOW.hide.map((h) => h[0]).filter(shown), on = EDIT && want.length > 0;
  hid.hidden = !on; drop.classList.toggle('s4-hashid', on);
  if (!on || want.join('|') === [...hidRow.children].map((c) => c.dataset.back).join('|')) return;
  hidRow.replaceChildren(...want.map((s) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 's4-hchip' }), art = document.createElement('span'), name = document.createElement('span');
    b.dataset.back = s; b.setAttribute('aria-label', `Put ${nameOf(s)} back in the menu`);
    art.className = 's4-hart'; art.append(...[...TILE[s].querySelectorAll(folds[s] ? '.s4-minis' : '.s4-box > svg')].map((v) => v.cloneNode(true)));
    name.className = 's4-label'; name.textContent = nameOf(s);
    const plus = document.createElement('i'); b.append(art, name, plus);
    return b;
  }));
  fades();
}

// ---- saving ----
const local = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const keep = (v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch {} };
let ME = null, saveT = 0;
const value = () => (same(NOW, DEF) ? null : NOW);
function changed() {
  resetBtn.disabled = same(NOW, DEF) && !UNDO;
  if (!UNDO) resetBtn.textContent = 'Reset';
  tip();
  keep({ key: ME, layout: value(), due: true });
  clearTimeout(saveT); saveT = setTimeout(save, 900);
}
async function save() {
  clearTimeout(saveT);
  const l = local(); if (!l?.due || !l.key || l.key !== ME) return;
  const { error } = await sb.from('member_settings').upsert({ member_key: ME, menu_layout: l.layout }, { onConflict: 'member_key' });
  if (error) { console.warn('menu', error.message); return; }        // kept on this device, tried again on the next page
  const l2 = local(); if (l2?.key === ME && same(l2.layout, l.layout)) keep({ ...l2, due: false });
}
function use(layout) { if (EDIT || DRAG) return; const l = fit(layout); if (!same(l, NOW)) { NOW = l; lay(); } }
async function load() {
  const { data } = await sb.auth.getSession(), me = data.session ? await currentMember() : null;
  if (!me) { if (EDIT) edit(false); ME = null; if (local()) keep(null); use(null); return; }
  ME = me.key;
  const l = local();
  if (l?.key === ME) { use(l.layout); if (l.due) { await save(); return; } } else { keep(null); use(null); }
  const { data: row, error } = await sb.from('member_settings').select('menu_layout').eq('member_key', ME).maybeSingle();
  if (error || EDIT || local()?.due) return;
  keep({ key: ME, layout: row?.menu_layout || null, due: false });
  use(row?.menu_layout);
}

// ---- where things are (offsets: they ignore the animations) ----
function spot(t) {
  let x = 0, y = 0, e = t;
  while (e && e !== drop) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
  const d = drop.getBoundingClientRect(), main = pages.contains(t);
  return { x: x + d.left - (main ? pages.scrollLeft : 0), y: y + d.top - drop.scrollTop, w: t.offsetWidth, h: t.offsetHeight, b: t.firstElementChild.offsetHeight };
}
// redraw with every tile gliding to its new place
function glide(change) {
  const live = Object.values(TILE).filter((t) => t.offsetWidth), was = new Map(live.map((t) => [t, t.getBoundingClientRect()]));
  change(); lay();
  if (still.matches) return;
  live.forEach((t) => {
    if (t === DRAG?.tile || !t.offsetWidth) return;
    t.getAnimations().forEach((a) => a.id === 's4mv' && a.cancel());
    const a = was.get(t), b = spot(t), dx = a.left - b.x, dy = a.top - b.y;
    if (Math.abs(dx) + Math.abs(dy) > 1) t.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { id: 's4mv', duration: 280, easing: 'cubic-bezier(.2,.9,.25,1)' });
  });
}

// ---- edit mode ----
const openFold = () => Object.keys(folds).find((f) => folds[f].classList.contains('s4-fon')) || null;
const tip = () => {
  const f = Object.keys(folds).find((k) => NOW.top.includes(k)), text = `Drag to move${f ? `, or onto ${nameOf(f)} to put it in` : ''}. Tap – to hide.`;
  if (hint.textContent !== text) hint.textContent = text;
  hint.hidden = !EDIT || !!openFold();
};   // inside a folder the – says it
function edit(on) {
  if (on === EDIT || (on && !ME)) return;
  EDIT = on; UNDO = null;
  drop.classList.toggle('s4-edit', on);
  editBtn.hidden = on; doneBtn.hidden = resetBtn.hidden = !on; tip(); hiddenRow();
  resetBtn.textContent = 'Reset'; resetBtn.disabled = same(NOW, DEF);
  if (!on) { if (DRAG) letGo(); save(); }
  say.textContent = on ? 'Editing the menu. Arrow keys move the tile you are on.' : 'Menu saved.';
}
editBtn.addEventListener('click', () => { edit(true); doneBtn.focus({ preventScroll: true }); });
doneBtn.addEventListener('click', () => { edit(false); editBtn.focus({ preventScroll: true }); });
resetBtn.addEventListener('click', () => {
  const back = UNDO, was = copy(NOW);
  glide(() => { NOW = back || copy(DEF); });
  UNDO = back ? null : was; changed();
  resetBtn.textContent = UNDO ? 'Undo' : 'Reset';
});
// closing the menu or pressing Escape: a drag first, then an open folder (Header.astro), then editing, then the menu
new MutationObserver(() => { if (!hdr.classList.contains('s4-open')) edit(false); }).observe(hdr, { attributes: true, attributeFilter: ['class'] });
new MutationObserver(() => { if (EDIT) tip(); }).observe(drop, { attributes: true, attributeFilter: ['class'] });
addEventListener('keydown', (e) => {
  if (!EDIT) return;
  if (e.key === 'Escape' && (DRAG || !openFold())) { e.stopImmediatePropagation(); if (DRAG) letGo(true); else edit(false); return; }
  const t = e.target.closest?.('.s4-tile');
  if (t && drop.contains(t) && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); t.querySelector('.s4-minus').click(); (hidRow.lastElementChild || doneBtn).focus({ preventScroll: true }); return; }
  const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!t || !by || !drop.contains(t)) return;
  e.preventDefault();
  const f = t.closest('.s4-fold')?.dataset.folder, list = f ? NOW.in[f] : NOW.top, i = list.indexOf(t.dataset.slug), j = i + by;
  if (j < 0 || j >= list.length) return;
  UNDO = null; glide(() => { list.splice(j, 0, list.splice(i, 1)[0]); }); changed();
  t.focus({ preventScroll: false }); say.textContent = `${nameOf(t.dataset.slug)}, place ${j + 1} of ${list.length}`;
}, true);

// the –: inside a folder it takes the tile out, right after the folder; anywhere else it hides the tile
Object.values(TILE).forEach((t) => {
  // a folder's tile is a button itself, so its – is a plain span (keyboard: Delete on the tile)
  const f = folds[t.dataset.slug], b = document.createElement(f ? 'span' : 'button');
  if (!f) { b.type = 'button'; b.setAttribute('aria-label', `Take ${nameOf(t.dataset.slug)} out`); }
  b.className = 's4-minus'; t.firstElementChild.append(b);
});
drop.addEventListener('click', (e) => {
  const b = e.target.closest('.s4-minus'); if (!b || !EDIT) return;
  e.preventDefault(); e.stopPropagation();
  const s = b.closest('.s4-tile').dataset.slug, el = b.closest('.s4-fold'), f = el?.dataset.folder; UNDO = null;
  if (f) glide(() => { takeOut(s); NOW.top.splice(NOW.top.indexOf(f) + 1, 0, s); });
  else glide(() => { NOW.hide.push([s, NOW.top.indexOf(s)]); takeOut(s); });
  changed();
  say.textContent = f ? `${nameOf(s)} is out of ${nameOf(f)}` : `${nameOf(s)} is hidden`;
  if (f) { if (!NOW.in[f].length) el.querySelector('.s4-fback').click(); } else hidRow.scrollTo({ left: 1e5, behavior: still.matches ? 'auto' : 'smooth' });
}, true);
// a tap in the Hidden row: back where it was, and a phone turns to that page
hidRow.addEventListener('click', (e) => {
  const s = e.target.closest('.s4-hchip')?.dataset.back; if (s === undefined) return;
  // its place was counted before the ones hidden after it left, so step it past those (and them past it)
  const k = NOW.hide.findIndex((h) => h[0] === s); let at = NOW.hide[k][1]; UNDO = null;
  NOW.hide.slice(k + 1).forEach((h) => { if (h[1] < at) at--; else h[1]++; });
  glide(() => { NOW.hide.splice(k, 1); NOW.top.splice(Math.min(at, NOW.top.length), 0, s); }); changed();
  if (pages.scrollWidth > pages.clientWidth + 4) pages.scrollTo({ left: (grids[1].contains(TILE[s]) ? 1 : 0) * pages.clientWidth, behavior: still.matches ? 'auto' : 'smooth' });
  if (!still.matches) TILE[s].animate([{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  say.textContent = `${nameOf(s)} is back in the menu`;
});
const fades = () => { hidRow.classList.toggle('s4-hl', hidRow.scrollLeft > 4); hidRow.classList.toggle('s4-hr', hidRow.scrollLeft < hidRow.scrollWidth - hidRow.clientWidth - 4); };
hidRow.addEventListener('scroll', fades, { passive: true });
new ResizeObserver(fades).observe(hidRow);
hidRow.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && hidRow.scrollWidth > hidRow.clientWidth) { e.preventDefault(); hidRow.scrollLeft += e.deltaY; } }, { passive: false });
const takeOut = (s) => { NOW.top = NOW.top.filter((x) => x !== s); Object.keys(NOW.in).forEach((f) => { NOW.in[f] = NOW.in[f].filter((x) => x !== s); }); };

// ---- dragging ----
let PRESS = null, hushed = 0;
const buzz = () => { try { navigator.vibrate?.(8); } catch {} };
drop.addEventListener('dragstart', (e) => { if (ME) e.preventDefault(); });
drop.addEventListener('contextmenu', (e) => { if (e.target.closest('.s4-tile') && (EDIT || PRESS?.touch)) e.preventDefault(); });
drop.addEventListener('click', (e) => {
  const t = e.target.closest('.s4-tile'); if (!t) return;
  // editing: a tap doesn't leave the page. A folder still opens, unless the tap was the end of a drag.
  if (performance.now() - hushed < 400 || (EDIT && !folds[t.dataset.slug] && !e.target.closest('.s4-minus'))) { e.preventDefault(); e.stopPropagation(); }
}, true);
drop.addEventListener('pointerdown', (e) => {
  const tile = e.target.closest('.s4-tile');
  if (!tile || !ME || e.button || !e.isPrimary || DRAG || e.target.closest('.s4-minus')) return;
  const p = PRESS = { tile, id: e.pointerId, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY };
  p.t = setTimeout(() => { if (PRESS !== p) return; if (!EDIT) { edit(true); buzz(); } lift(p); }, EDIT ? (p.touch ? LIFT : 1e6) : HOLD);
});
const forget = () => { clearTimeout(PRESS?.t); PRESS = null; };
addEventListener('pointermove', (e) => {
  if (DRAG) { if (e.pointerId === DRAG.id) { DRAG.x = e.clientX; DRAG.y = e.clientY; } return; }
  if (!PRESS || e.pointerId !== PRESS.id) return;
  if (Math.hypot(e.clientX - PRESS.x, e.clientY - PRESS.y) < (PRESS.touch ? 9 : 5)) return;
  if (EDIT && !PRESS.touch) lift(PRESS, e); else forget();
});
addEventListener('pointerup', (e) => { if (DRAG?.id === e.pointerId) letGo(); forget(); });
addEventListener('pointercancel', (e) => { if (DRAG?.id === e.pointerId) letGo(true); forget(); });
// a lifted tile holds the page still (iPhone needs this on the touch itself)
document.addEventListener('touchmove', (e) => { if (DRAG) e.preventDefault(); }, { passive: false });

function lift(p, e) {
  forget();
  const t = p.tile, r = spot(t), g = t.cloneNode(true);
  g.removeAttribute('data-slug'); g.removeAttribute('href'); g.setAttribute('aria-hidden', 'true'); g.inert = true;
  g.className = 's4-tile s4-ghost'; g.querySelector('.s4-label').remove(); g.querySelector('.s4-minus')?.remove();
  g.style.width = r.w + 'px'; document.body.append(g);
  DRAG = { tile: t, slug: t.dataset.slug, id: p.id, g, dx: p.x - r.x, dy: p.y - r.y, b: r.b, x: e?.clientX ?? p.x, y: e?.clientY ?? p.y, was: copy(NOW), over: '', t: 0, into: null, w: r.w };
  try { drop.setPointerCapture(p.id); } catch {}
  t.classList.add('s4-gone'); t.classList.remove('s4-down'); drop.classList.add('s4-lifting'); buzz();
  g.querySelector('.s4-box').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }], { duration: still.matches ? 0 : 160, fill: 'forwards', easing: 'ease-out' });
  frame();
}
const inside = (x, y, r, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
// what's under the middle of the tile being dragged
function under(d) {
  const x = d.x - d.dx + d.w / 2, y = d.y - d.dy + d.b / 2, f = openFold();
  if (f) {
    const b = folds[f].querySelector('.s4-fhd').getBoundingClientRect();
    if (Math.min(y, d.y) < b.bottom - 8) return { id: 'out', wait: 320, go: () => leave(f) };
    const at = NOW.in[f].findIndex((s) => inside(x, y, spot(TILE[s]), 6));
    return at < 0 || NOW.in[f][at] === d.slug ? null : { id: f + at, wait: 70, go: () => put(NOW.in[f], at) };
  }
  if (pages.scrollWidth > pages.clientWidth + 4) {   // phones: hold at the side = the other page
    const p = Math.round(pages.scrollLeft / pages.clientWidth), to = d.x > innerWidth - 26 ? p + 1 : d.x < 26 ? p - 1 : p;
    if (to !== p && to >= 0 && to < 2) return { id: 'page' + to, wait: 420, go: () => pages.scrollTo({ left: to * pages.clientWidth, behavior: still.matches ? 'auto' : 'smooth' }) };
  }
  let last = null;
  for (let i = 0; i < NOW.top.length; i++) {
    const s = NOW.top[i]; if (!shown(s)) continue;
    const r = spot(TILE[s]);
    if (r.x < -r.w / 2 || r.x > innerWidth) continue;          // on the other page
    last = { i, r };
    if (!inside(x, y, r, 6)) continue;
    if (s === d.slug) return null;
    if (folds[s] && !folds[d.slug]) {                          // a folder: the middle drops in, the edges move past it
      if (Math.abs(x - r.x - r.w / 2) < r.w * .36 && Math.abs(y - r.y - r.b / 2) < r.b * .42) return { id: 'in' + s, wait: 0, into: s };
      return { id: 'by' + i, wait: 420, go: () => put(NOW.top, i) };
    }
    return { id: 'at' + i, wait: 90, go: () => put(NOW.top, i) };
  }
  // the empty room after the last tile
  if (last && NOW.top[last.i] !== d.slug && (y > last.r.y + last.r.h || (x > last.r.x + last.r.w && y > last.r.y)) && y < document.getElementById('menuHandle').getBoundingClientRect().top)
    return { id: 'end', wait: 120, go: () => put(NOW.top, NOW.top.length) };
  return null;
}
const put = (list, at) => { const s = DRAG.slug; glide(() => { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); list.splice(Math.min(at, list.length), 0, s); }); };
// dragged up to "‹ Menu": the folder shuts and the tile carries on in the menu
function leave(f) {
  const s = DRAG.slug;
  folds[f].querySelector('.s4-fback').click();
  glide(() => { takeOut(s); NOW.top.splice(NOW.top.indexOf(f) + 1, 0, s); });
  const w = TILE[s].offsetWidth, k = w / DRAG.w; if (!w) return;
  DRAG.dx *= k; DRAG.dy *= k; DRAG.b *= k; DRAG.w = w; DRAG.g.style.width = w + 'px';
}
function frame() {
  const d = DRAG; if (!d) return;
  d.g.style.transform = `translate(${d.x - d.dx}px,${d.y - d.dy}px)`;
  const u = under(d), id = u?.id || '';
  if (id !== d.over) {
    d.over = id; d.t = performance.now();
    if (d.into) TILE[d.into].classList.remove('s4-into');
    d.into = u?.into || null; if (d.into) { TILE[d.into].classList.add('s4-into'); buzz(); }
    folds[openFold()]?.classList.toggle('s4-toout', id === 'out');
  } else if (u?.go && performance.now() - d.t > u.wait) { d.over = ''; d.t = performance.now(); u.go(); }
  // a short screen: the drawer scrolls when you hold near its top or bottom
  if (!openFold() && drop.scrollHeight > drop.clientHeight + 2) {
    const r = drop.getBoundingClientRect(); if (d.y > r.bottom - 44) drop.scrollTop += 6; else if (d.y < r.top + 44) drop.scrollTop -= 6;
  }
  requestAnimationFrame(frame);
}
function letGo(cancel) {
  const d = DRAG; if (!d) return;
  hushed = performance.now();
  if (d.into) TILE[d.into].classList.remove('s4-into');
  Object.values(folds).forEach((f) => f.classList.remove('s4-toout'));
  drop.classList.remove('s4-lifting');
  DRAG = null;
  const into = !cancel && d.into;
  if (cancel) glide(() => { NOW = copy(d.was); });
  else if (into) glide(() => { takeOut(d.slug); NOW.in[into].push(d.slug); });
  if (!same(NOW, d.was)) { UNDO = null; changed(); say.textContent = into ? `${nameOf(d.slug)} is in ${nameOf(into)}` : `${nameOf(d.slug)} moved`; }
  const land = spot(into ? TILE[into] : d.tile), end = () => { d.g.remove(); d.tile.classList.remove('s4-gone'); };
  if (still.matches || !land.w) return end();
  const k = into ? .25 : land.w / d.w, off = into ? (land.w - d.w * k) / 2 : 0;
  d.g.style.transformOrigin = '0 0';
  d.g.querySelector('.s4-box').animate([{ transform: 'scale(1.1)' }, { transform: 'none' }], { duration: 200, fill: 'forwards' });
  const a = d.g.animate([{ transform: d.g.style.transform + ' scale(1)' }, { transform: `translate(${land.x + off}px,${land.y + off}px) scale(${k})`, opacity: into ? .3 : 1 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
  a.onfinish = a.oncancel = end; setTimeout(end, 400);
}

const l0 = local(); if (l0?.key) { NOW = fit(l0.layout); if (!same(NOW, DEF)) lay(); }
if (window.__S4_FAKE_ME) ME = window.__S4_FAKE_ME; else load().catch(() => {});   // the fake one: screenshots only
addEventListener('s4-auth', () => load().catch(() => {}));
addEventListener('pagehide', () => { if (local()?.due) save(); });
addEventListener('storage', (e) => { if (e.key === KEY && ME && local()?.key === ME) use(local().layout); });   // edited in another tab
window.s4MenuLay = lay;   // Header.astro: a waiting tile just showed up
