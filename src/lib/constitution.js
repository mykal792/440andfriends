// The Constitution page in the browser (src/pages/constitution.astro):
//   * the article list follows the scroll (the article you're reading is the dark chip)
//   * the scoring tables swap to the Commissioner's saved version (src/lib/scoring.js)
//   * signatures: every member signs once a season with a finger/mouse drawing, kept as SVG path
//     data in a 600 x 240 box (Supabase constitution_signatures, migration 027). Signed-in members
//     see the drawings; logged-out visitors only who signed and when.
import { sb, currentMember } from './supabase.js';
import { loadScoring, scoringHtml } from './scoring.js';
import { startSearch, resetSearch } from './constitution-search.js';
import { loadEdits, textToHtml } from './constitution-text.js';

const root = document.getElementById('cn');
const SEASON = +root.dataset.season;
const COMMISH = root.dataset.commish;
const W = 600, H = 240;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------ the header that stays on top */
function stickH() {
  let b = 0;
  for (const el of $$('#s4-hdr, .s4-pills-stick')) { const r = el.getBoundingClientRect(); if (r.height && r.top < 200) b = Math.max(b, r.bottom); }
  root.style.setProperty('--stick', `${Math.round(b || 80)}px`);
}
stickH(); addEventListener('resize', stickH); addEventListener('scroll', () => { if (!stickH.q) { stickH.q = 1; requestAnimationFrame(() => { stickH.q = 0; stickH(); }); } }, { passive: true });

/* ------------------------------------------------ folding articles */
// every article starts folded (tap its title); a jump, a search hit or a #link opens the one it lands in
const arts = $$('.cn-art');
const allBtn = $('[data-all]');
function setOpen(art, on) {
  art.classList.toggle('open', on);
  $('.cn-fold', art)?.setAttribute('aria-expanded', String(on));
  const body = $('.cn-body', art); if (body) body.inert = !on;
  if (allBtn) allBtn.textContent = arts.every((x) => x.classList.contains('open')) ? 'Collapse all' : 'Open all';
}
// desktops start with every article open; phones + iPads start folded
const wide = matchMedia('(min-width:1100px)').matches;
arts.forEach((art) => setOpen(art, wide));
// open whatever holds this element, without the slide, so it can be scrolled to at once
function reveal(el) {
  const art = el?.closest?.('.cn-art');
  if (art && !art.classList.contains('open')) { root.classList.remove('anim'); setOpen(art, true); void art.offsetHeight; }
}
const stickTop = () => parseFloat(getComputedStyle(root).getPropertyValue('--stick')) || 80;
const tocH = () => (matchMedia('(min-width:1100px)').matches ? 0 : ($('.cn-toc')?.offsetHeight || 0));
function goTo(el, smooth = true) {
  reveal(el);
  const top = scrollY + el.getBoundingClientRect().top - stickTop() - tocH() - 12;
  scrollTo({ top, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}
window.cnGoTo = goTo;
root.addEventListener('click', (e) => {
  const f = e.target.closest('.cn-fold'); if (!f) return;
  const art = f.closest('.cn-art');
  root.classList.add('anim');
  setOpen(art, !art.classList.contains('open'));
});
allBtn?.addEventListener('click', () => {
  const on = !arts.every((x) => x.classList.contains('open'));
  root.classList.add('anim'); arts.forEach((x) => setOpen(x, on));
});
function fromHash() {
  const id = decodeURIComponent(location.hash.slice(1)); const el = id && document.getElementById(id);
  if (el && root.contains(el)) { reveal(el); requestAnimationFrame(() => goTo(el, false)); }
}
addEventListener('hashchange', fromHash); fromHash();

/* ------------------------------------------------ the article list (Jump to) follows the scroll */
const toc = $('.cn-toc'), jbtn = $('.cn-jbtn'), jcur = $('[data-jcur]');
const links = Object.fromEntries($$('[data-toc]').map((a) => [a.dataset.toc, a]));
const spied = $$('#preamble, [data-spy]');
let current = '';
function setMenu(on) { toc.classList.toggle('open', on); jbtn.setAttribute('aria-expanded', String(on)); }
jbtn?.addEventListener('click', () => setMenu(!toc.classList.contains('open')));
document.addEventListener('click', (e) => { if (toc.classList.contains('open') && !toc.contains(e.target)) setMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && toc.classList.contains('open')) { setMenu(false); jbtn.focus(); } });
toc.addEventListener('click', (e) => {
  const a = e.target.closest('[data-toc]'); if (!a) return;
  e.preventDefault(); setMenu(false);
  const el = document.getElementById(a.dataset.toc); if (!el) return;
  if (el.classList.contains('cn-art') && !el.classList.contains('open')) { root.classList.remove('anim'); setOpen(el, true); }
  history.replaceState(null, '', `#${el.id}`);
  goTo(el);
});
function spy() {
  const line = stickTop() + tocH() + 60;
  let id = spied[0]?.id;
  for (const el of spied) if (el.getBoundingClientRect().top <= line) id = el.id;
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) id = 'sign';
  if (id === current) return;
  links[current]?.classList.remove('on'); links[current]?.removeAttribute('aria-current'); current = id;
  const a = links[id]; if (!a) { if (jcur) jcur.textContent = 'An article'; return; }
  a.classList.add('on'); a.setAttribute('aria-current', 'true');
  if (jcur) jcur.textContent = (a.querySelector('b') ? `${a.querySelector('b').textContent}. ` : '') + a.querySelector('span').textContent;
}
let sq = 0;
addEventListener('scroll', () => { if (!sq) { sq = 1; requestAnimationFrame(() => { sq = 0; spy(); }); } }, { passive: true });
spy();

/* ------------------------------------------------ search / ask */
startSearch();

/* ------------------------------------------------ the Commissioner's edits to the words */
// the page was built with the edits saved at the time; lay newer ones over it right away
loadEdits(sb).then((edits) => {
  let n = 0;
  for (const [k, e] of Object.entries(edits)) {
    const box = document.querySelector(`[data-ed="${CSS.escape(k)}"]`);
    if (box && typeof e.text === 'string' && e.text.trim()) { const h = textToHtml(e.text); if (box.innerHTML !== h) { box.innerHTML = h; n++; } }
    const h3 = document.querySelector(`[data-edh="${CSS.escape(k)}"]`);
    const tn = h3 && [...h3.childNodes].reverse().find((x) => x.nodeType === 3 && x.textContent.trim());
    if (tn && typeof e.h === 'string' && e.h.trim() && tn.textContent !== e.h.trim()) { tn.textContent = e.h.trim(); n++; }
  }
  if (n) resetSearch();
});

/* ------------------------------------------------ scoring */
loadScoring(sb).then((t) => { if (t) { $$('[data-scoring]').forEach((el) => { el.innerHTML = scoringHtml(t); }); resetSearch(); } });

/* ------------------------------------------------ signatures */
const lines = Object.fromEntries($$('.cn-line').map((li) => [li.dataset.k, li]));
const total = Object.keys(lines).length;
let ME = null, SIGS = {}, LOCKED = false;
const LOCK_KEY = `constitution-lock-${SEASON}`;
const canSign = () => ME && lines[ME.key] && (!LOCKED || ME.is_commish);

const when = (iso) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
const FONTS = JSON.parse(root.dataset.fonts || '[]');
const FULL = JSON.parse(root.dataset.full || '{}');
const fontOf = (k) => FONTS.find((x) => x.key === k) || FONTS[0];
const fam = (k) => `'Sig ${k}'`;
// shrink a typed name until it fits its box
function fitText(el, max) {
  let size = max; el.style.fontSize = `${size}px`;
  while (size > 12 && el.scrollWidth > el.clientWidth + 1) { size -= 2; el.style.fontSize = `${size}px`; }
}
const sigTyped = (s) => `<span class="cn-tsig" style="font-family:${fam(s.font)}">${esc(s.typed)}</span>`;
const sigSvg = (path) => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMax meet" aria-hidden="true"><path d="${esc(path)}" stroke-width="5"/></svg>`;

function drawLines(animateKey) {
  let n = 0;
  for (const [k, li] of Object.entries(lines)) {
    const s = SIGS[k];
    li.classList.toggle('signed', !!s); li.classList.toggle('me', k === ME?.key);
    if (s) n++;
    const ink = $('[data-ink]', li), t = $('[data-when]', li);
    ink.classList.remove('draw');
    ink.innerHTML = s?.path ? sigSvg(s.path) : s?.typed ? sigTyped(s) : '';
    if (s && !s.path && !s.typed) ink.innerHTML = '<span class="cn-signedtxt">Signed</span>';
    const ts = $('.cn-tsig', ink); if (ts) { const f = fontOf(s.font); fitText(ts, Math.round(ink.clientHeight * 0.62 * (f?.size || 1))); }
    t.textContent = s ? when(s.signed_at) : '';
    if (s) t.dateTime = s.signed_at; else t.removeAttribute('datetime');
    $('.cn-here', li)?.remove(); $('.cn-lnk', li)?.remove();
    const sig = $('.cn-sig', li), who = $('.cn-who', li);
    if (!s && k === ME?.key && canSign()) sig.insertAdjacentHTML('beforeend', '<button type="button" class="cn-go mint cn-here" data-sign>Sign here</button>');
    else if (!s) t.textContent = 'Not signed yet';
    if (s && k === ME?.key && canSign()) who.insertAdjacentHTML('beforeend', '<button type="button" class="cn-lnk" data-sign>Redo</button>');
    else if (s && ME?.is_commish) who.insertAdjacentHTML('beforeend', `<button type="button" class="cn-lnk other" data-unsign="${k}">Clear</button>`);
    if (k === animateKey && s?.path) {
      const p = $('path', ink); const len = Math.ceil(p.getTotalLength?.() || 3000);
      ink.style.setProperty('--len', len); ink.classList.add('draw');
    }
  }
  document.querySelectorAll('[data-cn-count]').forEach((el) => { el.textContent = `${n} of ${total} signed`; });
  $('[data-cn-status]').textContent = n === total ? `Signed by all ${total} for the ${SEASON} season` : `${n} of ${total} signed for the ${SEASON} season`;
  const me = $('[data-cn-me]');
  const lockBtn = ME?.is_commish ? `<button type="button" class="cn-lnk cn-lock" data-lock>${LOCKED ? 'Unlock signing' : 'Lock signing'}</button>` : '';
  const lockNote = LOCKED ? '<span class="cn-locked"><svg viewBox="0 0 16 18" aria-hidden="true"><rect x="1.5" y="8" width="13" height="9" rx="2.5" fill="currentColor"/><path d="M4.5 8V5.5a3.5 3.5 0 0 1 7 0V8" fill="none" stroke="currentColor" stroke-width="2"/></svg>Signing is locked by the Commissioner.</span>' : '';
  let html = '';
  if (!ME) html = LOCKED ? lockNote : `<span>Members sign once a season.</span><a class="cn-lnk" href="${root.dataset.base || ''}/login/">Log in to sign</a>`;
  else if (!lines[ME.key]) html = lockNote;
  else if (!SIGS[ME.key]) html = canSign() ? `<button type="button" class="cn-go" data-sign>Sign the ${SEASON} Constitution</button>` : lockNote;
  else html = `<span>You signed on ${esc(when(SIGS[ME.key].signed_at))}.</span>${canSign() ? '<button type="button" class="cn-lnk" data-sign>Redo my signature</button>' : ''}${LOCKED && !ME.is_commish ? lockNote : ''}`;
  if (ME?.is_commish) html += (LOCKED ? lockNote : '') + lockBtn;
  me.hidden = !html; me.innerHTML = html;
}

async function loadSigs() {
  ME = await currentMember().catch(() => null);
  SIGS = {};
  let lk = null; try { lk = await sb.from('league_settings').select('value').eq('key', LOCK_KEY).maybeSingle(); } catch {}
  LOCKED = lk?.data?.value === true;
  if (ME) {
    const { data } = await sb.from('constitution_signatures').select('member_key, path, typed, font, signed_at').eq('season', SEASON);
    (data || []).forEach((r) => { SIGS[r.member_key] = r; });
  } else {
    const { data } = await sb.rpc('constitution_signed', { yr: SEASON });
    (data || []).forEach((r) => { SIGS[r.member_key] = { ...r, path: '' }; });
  }
  drawLines();
}
loadSigs();

/* ------------------------------------------------ the signing pad */
const pad = $('#cnPad'), cv = $('#cnCanvas'), box = $('.cn-canvas'), ctx = cv.getContext('2d');
const btnSign = $('[data-pad-submit]', pad), err = $('[data-pad-err]', pad);
let strokes = [], cur = null;

function sizeCanvas() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  redraw();
}
const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function strokePath(c, s) {
  if (!s.length) return;
  c.moveTo(...s[0]);
  if (s.length === 1) { c.lineTo(s[0][0] + 0.1, s[0][1]); return; }
  for (let i = 1; i < s.length - 1; i++) { const m = mid(s[i], s[i + 1]); c.quadraticCurveTo(s[i][0], s[i][1], m[0], m[1]); }
  c.lineTo(...s.at(-1));
}
function redraw() {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore();
  ctx.strokeStyle = '#333'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) { ctx.beginPath(); strokePath(ctx, s); ctx.stroke(); }
  const inked = strokes.some((s) => s.length);
  box.classList.toggle('inked', inked); if (MODE === 'draw') btnSign.disabled = !inked;
}
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  cur = [pt(e)]; strokes.push(cur); redraw();
});
cv.addEventListener('pointermove', (e) => {
  if (!cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs) { const p = pt(ev), l = cur.at(-1); if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2) cur.push(p); }
  redraw();
});
const end = () => { cur = null; };
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

// the drawing as SVG path data (M/L/Q, one decimal), the same curve the canvas drew
const r1 = (n) => Math.round(Math.min(Math.max(n, 0), W) * 10) / 10;
function toPath() {
  const f = (p) => `${r1(p[0])} ${Math.round(Math.min(Math.max(p[1], 0), H) * 10) / 10}`;
  return strokes.filter((s) => s.length).map((s) => {
    if (s.length === 1) return `M${f(s[0])}L${f([s[0][0] + 0.2, s[0][1]])}`;
    let d = `M${f(s[0])}`;
    for (let i = 1; i < s.length - 1; i++) d += `Q${f(s[i])} ${f(mid(s[i], s[i + 1]))}`;
    return `${d}L${f(s.at(-1))}`;
  }).join('');
}

// Draw | Type
const modeBox = $('.cn-mode', pad), typedIn = $('#cnTyped'), tprev = $('[data-tprev]', pad);
let MODE = 'draw', FONT = FONTS[0]?.key;
const typedOk = () => typedIn.value.trim().length > 0;
function setMode(m) {
  MODE = m; modeBox.classList.toggle('type', m === 'type');
  $$('[data-mode]', pad).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  $$('[data-panel]', pad).forEach((p) => { p.hidden = p.dataset.panel !== m; });
  $('[data-pad-clear]', pad).hidden = m === 'type';
  if (m === 'draw') requestAnimationFrame(sizeCanvas); else drawTyped();
  btnSign.disabled = m === 'draw' ? !strokes.some((x) => x.length) : !typedOk();
}
function drawTyped() {
  const name = typedIn.value.trim() || 'Your Name';
  tprev.textContent = name; tprev.style.fontFamily = fam(FONT); tprev.style.opacity = typedOk() ? 1 : 0.3;
  $$('[data-fname]', pad).forEach((x) => { x.textContent = name; });
  $$('[data-font]', pad).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.font === FONT)));
  const box = tprev.parentElement;
  requestAnimationFrame(() => fitText(tprev, Math.round(box.clientHeight * 0.42 * (fontOf(FONT)?.size || 1))));
  if (MODE === 'type') btnSign.disabled = !typedOk();
}
$$('[data-mode]', pad).forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$$('[data-font]', pad).forEach((b) => b.addEventListener('click', () => { FONT = b.dataset.font; drawTyped(); }));
typedIn.addEventListener('input', drawTyped);
typedIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && typedOk()) btnSign.click(); });

function openPad() {
  strokes = []; err.hidden = true;
  const mine = ME && SIGS[ME.key];
  if (!typedIn.value) typedIn.value = mine?.typed || FULL[ME?.key] || [ME?.first_name, ME?.last_name].filter(Boolean).join(' ') || '';
  if (mine?.font) FONT = mine.font;
  pad.showModal();
  setMode(mine?.typed ? 'type' : MODE);
  document.fonts?.ready.then(() => { if (MODE === 'type') drawTyped(); });
}
addEventListener('resize', () => { if (pad.open) sizeCanvas(); });
pad.addEventListener('click', (e) => { if (e.target === pad) pad.close(); });
$('[data-pad-close]', pad).addEventListener('click', () => pad.close());
$('[data-pad-clear]', pad).addEventListener('click', () => { strokes = []; redraw(); });
btnSign.addEventListener('click', async () => {
  let args;
  if (MODE === 'type') {
    if (!typedOk()) return;
    args = { yr: SEASON, sig: null, typed: typedIn.value.trim().slice(0, 40), font: FONT };
  } else {
    const path = toPath();
    if (path.length > 40000) { err.textContent = 'That signature is too long. Clear it and try a shorter one.'; err.hidden = false; return; }
    args = { yr: SEASON, sig: path, typed: null, font: null };
  }
  btnSign.disabled = true; btnSign.textContent = 'Signing…';
  const { data, error } = await sb.rpc('sign_constitution', args);
  btnSign.textContent = 'Sign';
  if (error) { err.textContent = error.message || 'Could not save. Try again.'; err.hidden = false; btnSign.disabled = false; return; }
  SIGS[data.member_key] = data; pad.close(); drawLines(data.member_key);
  lines[data.member_key]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
});

root.addEventListener('click', async (e) => {
  const line = e.target.closest('.cn-line');
  if (line && ME?.is_commish) { $$('.cn-line.pick').forEach((l) => l !== line && l.classList.remove('pick')); line.classList.toggle('pick'); }
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-sign')) { if (canSign()) openPad(); return; }
  if (b.hasAttribute('data-lock')) {
    b.disabled = true;
    const { error } = await sb.rpc('set_league_setting', { k: LOCK_KEY, val: LOCKED ? null : true });
    if (error) { b.disabled = false; b.textContent = "Didn't save"; return; }
    LOCKED = !LOCKED; drawLines(); return;
  }
  if (b.dataset.unsign) {
    const k = b.dataset.unsign;
    b.disabled = true;
    const { error } = await sb.rpc('unsign_constitution', { yr: SEASON, who: k });
    if (!error) { delete SIGS[k]; drawLines(); } else b.disabled = false;
  }
});
