// "Ask the Football Gods" on the home page (src/components/AskGods.astro): sends the question to the
// Supabase Edge Function ask-league (Claude + the league book) and shows the answer under the box.
import { sb } from './supabase.js';

const form = document.getElementById('agForm'), q = document.getElementById('agQ'), box = document.getElementById('agAns');
const go = form?.querySelector('.ag-go');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const X = '<button type="button" class="ag-x" aria-label="Close the answer"><svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3L3 11"/></svg></button>';
const loginHref = (document.querySelector('a[href*="/login"]')?.getAttribute('href')) || 'login/';
let asking = '', done = ''; // done = the question last answered, while it's still in the box

// sample questions: one picked at random each time the page opens
const SAMPLES = [
  'Who has the most wins ever?', 'Highest score in league history?', 'Best draft pick of all time?',
  'Who has won the most money?', 'Top NFL scorer in our league?', 'Longest losing streak ever?',
  'Biggest No. 1 pick bust?', 'Best playoff record?', 'Who was the top QB in 2019?', 'My record against everyone?',
];
if (q) q.placeholder = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];

// the league's monthly pool (migration 029, ai_pool): a meter in the (i) panel
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
async function drawPool() {
  const box = document.getElementById('agPool'); if (!box) return;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { box.hidden = true; return; }
    const { data, error } = await sb.rpc('ai_pool');
    if (error || !data) { box.hidden = true; return; }
    const left = Math.max(0, data.pool - data.used), pct = data.pool ? left / data.pool : 0;
    const [, m, d] = String(data.resets).split('-').map(Number);
    document.getElementById('agPoolN').textContent = `${left.toLocaleString()} of ${data.pool.toLocaleString()} left`;
    const bar = document.getElementById('agBar');
    bar.setAttribute('aria-valuemax', String(data.pool)); bar.setAttribute('aria-valuenow', String(left));
    document.getElementById('agPoolTxt').textContent = left
      ? `${data.used.toLocaleString()} asked by the league so far. Fills back up ${MONTHS[m - 1]}\u00a0${d}.`
      : `All used up. Fills back up ${MONTHS[m - 1]}\u00a0${d}.`;
    box.hidden = false;
    requestAnimationFrame(() => { document.getElementById('agBarFill').style.width = `${pct * 100}%`; });
  } catch { box.hidden = true; }
}

function show(question, body) {
  box.innerHTML = `${X}<p class="ag-q">${esc(question)}</p>${body}`;
  box.hidden = false;
}
function sync() {
  if (!go) return;
  const clear = !asking && !!done && q.value.trim() === done; // just answered: the arrow is an X that clears it
  go.dataset.mode = clear ? 'clear' : 'ask';
  go.setAttribute('aria-label', clear ? 'Clear the question' : 'Ask');
  go.disabled = !clear && (q.value.trim().length < 2 || !!asking);
}

async function ask(v) {
  asking = v; sync();
  show(v, '<p class="ag-wait" aria-label="Thinking"><i></i><i></i><i></i></p>');
  let body;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) body = `<p class="ag-a ag-err"><a href="${esc(loginHref)}">Log in</a> to ask the football gods.</p>`;
    else {
      const { data, error } = await sb.functions.invoke('ask-league', { body: { q: v } });
      let msg = '';
      if (error) {
        msg = 'Ask isn’t switched on yet.';
        try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* no body */ }
        if (error.context?.status === 401) msg = 'Log in to ask the football gods.';
      } else if (data?.error) msg = data.error;
      body = msg ? `<p class="ag-a ag-err">${esc(msg)}</p>`
        : `<p class="ag-a">${esc(data.answer)}</p><div class="ag-foot">${data.source ? `<p class="ag-src">Source: ${esc(data.source)}</p>` : ''}<p class="ag-fine">The football gods can make mistakes.</p></div>`;
    }
  } catch { body = '<p class="ag-a ag-err">Ask isn’t switched on yet.</p>'; }
  if (asking === v) { show(v, body); asking = ''; done = v; sync(); }
}

if (form) {
  sync();
  q.addEventListener('input', sync);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (go.dataset.mode === 'clear') { q.value = ''; done = ''; box.hidden = true; box.innerHTML = ''; sync(); q.focus(); return; }
    const v = q.value.trim();
    if (v.length < 2 || asking) return;
    q.blur();
    ask(v);
  });
  const ib = document.getElementById('agI'), info = document.getElementById('agInfo');
  const setInfo = (on) => { info.hidden = !on; ib.setAttribute('aria-expanded', String(on)); };
  ib?.addEventListener('click', (e) => { e.preventDefault(); if (info.hidden) drawPool(); setInfo(info.hidden); });
  info?.addEventListener('click', (e) => { if (e.target.closest('[data-close-info]')) { setInfo(false); ib.focus(); } });
  box.addEventListener('click', (e) => {
    if (e.target.closest('.ag-x')) { box.hidden = true; box.innerHTML = ''; q.focus(); }
  });
}


// The bar stays hidden until the header's eye button (Header.astro, home only) opens it: the eye blinks, drops
// straight down onto the arrow button's spot (shrinking to its size), blinks shut into the arrow while the gray
// stroke draws round it, then the bar stretches out to the LEFT from that circle (under a second). A second tap
// runs it backwards: the bar folds into the arrow, the arrow opens back into the eye and it rises to the button.
const ag = document.getElementById('ag'), eyeBtn = document.querySelector('[data-gods]'), dock = document.getElementById('agDock');
// Every page has the eye. Off the home page the bar lives in the header's drop-down (#agDock); on home it opens in its
// spot under the season title while that spot is on screen, else it borrows the drop-down and goes back after closing.
let docked = false, spot = null;
const barBottom = () => Math.max(...[eyeBtn, document.getElementById('menuBtn')].filter(Boolean).map((el) => el.getBoundingClientRect().bottom));
function spotOnScreen() { // the bar's spot = just above whatever follows it on the page
  let ref = ag.nextElementSibling;
  while (ref && !ref.getClientRects().length) ref = ref.nextElementSibling;
  const y = ref ? ref.getBoundingClientRect().top : ag.parentElement.getBoundingClientRect().bottom;
  return y > barBottom() + 40 && y < innerHeight - 120;
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done2 = (a) => a.finished.catch(() => {});
const INK = '#333', GRAY = '#e4e4e4';
let barOpen = false, moving = false;

const lid = (root) => [...root.querySelectorAll('.e-lid, .e-lash')];
function blink(root, to) { // to: 'shut' | 'open' | 'both' (shut and open again)
  const k = to === 'shut' ? [1, 0.06] : to === 'open' ? [0.06, 1] : [1, 0.06, 1];
  return Promise.all(lid(root).map((el, i) => done2(el.animate(k.map((v) => ({ transform: `scaleY(${v})`, opacity: i && v < 0.5 ? 0 : 1 })), { duration: to === 'both' ? 220 : 130, easing: 'ease-in-out', fill: 'forwards' }))));
}
function orbAt(r) { // a fixed circle laid exactly over the header button: the eye on top, the arrow under it
  const o = document.createElement('div');
  o.className = 'ag-orb';
  o.innerHTML = `<span class="eye">${eyeBtn.querySelector('svg').outerHTML}</span><span class="arw">${go.querySelector('svg').outerHTML}</span>`;
  Object.assign(o.style, { width: `${r.width}px`, height: `${r.height}px`, transform: `translate(${r.left}px,${r.top}px)` });
  document.body.append(o); return o;
}
const ringOn = (o, gr, fr) => { // the bar's own stroke, as a circle at its right end (round the arrow)
  const D = fr.height, z = D / form.offsetHeight, w = 3 * z, r = D / 2 - w / 2, C = 2 * Math.PI * r;
  o.insertAdjacentHTML('beforeend', `<svg class="ring" viewBox="0 0 ${D} ${D}" style="width:${D}px;height:${D}px;left:${fr.right - D - gr.left}px;top:${fr.top - gr.top}px"><circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="${GRAY}" stroke-width="${w}" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 ${D / 2} ${D / 2})"/></svg>`);
  return { c: o.querySelector('.ring circle'), C };
};
const parts = () => [...form.children].filter((el) => !el.classList.contains('ag-go'));
const goOp = () => (go.disabled ? 0.35 : 1);
const pad = () => getComputedStyle(form).paddingLeft;

async function openBar() {
  moving = true; barOpen = true;
  docked = !!dock && (dock.contains(ag) || !spotOnScreen());
  if (docked) {
    if (!dock.contains(ag)) { spot = { p: ag.parentNode, n: ag.nextSibling }; dock.append(ag); }
    dock.style.setProperty('--gd-top', `${Math.round(barBottom() + 8)}px`);
    dock.hidden = false;
  }
  ag.hidden = false;
  const cs = getComputedStyle(ag), H = ag.offsetHeight;
  if (docked && !calm()) dock.animate([{ clipPath: 'inset(0 0 100% 0 round 0 0 26px 26px)' }, { clipPath: 'inset(0 0 0 0 round 0 0 26px 26px)' }], { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)' });
  if (calm()) { eyeBtn.setAttribute('aria-expanded', 'true'); await done2(ag.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 })); moving = false; q.focus({ preventScroll: true }); return; }
  // keep it on screen: if the bar's spot is below the fold, bring it up first
  let fr = form.getBoundingClientRect();
  if (!docked && (fr.bottom > innerHeight - 20 || fr.top < 60)) { scrollBy({ top: fr.top - innerHeight * 0.3, behavior: 'smooth' }); await wait(380); fr = form.getBoundingClientRect(); }
  const gr = go.getBoundingClientRect(), W = form.offsetWidth, Dl = form.offsetHeight, P = pad();
  ag.style.visibility = 'hidden';
  await blink(eyeBtn, 'both');
  const br = eyeBtn.getBoundingClientRect(), o = orbAt(br);
  eyeBtn.setAttribute('aria-expanded', 'true');
  // the room opens under the title while the eye drops
  if (!docked) ag.animate([{ height: '0px', marginTop: '0px', marginBottom: '0px' }, { height: `${H}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom }], { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)' });
  Object.assign(o.style, { width: `${gr.width}px`, height: `${gr.height}px` });
  const s = br.width / gr.width;
  await done2(o.animate([
    { transform: `translate(${br.left}px,${br.top}px) scale(${s})` },
    { transform: `translate(${gr.left}px,${gr.top}px) scale(1)` },
  ], { duration: 360, easing: 'cubic-bezier(.5,0,.25,1)', fill: 'forwards' }));
  // landed: it blinks shut into the arrow, the circle goes charcoal and the bar's stroke draws round it
  const eye = o.querySelector('.eye'), arw = o.querySelector('.arw'), ring = ringOn(o, gr, fr);
  await blink(eye, 'shut');
  eye.style.opacity = '0';
  o.animate([{ background: GRAY }, { background: INK }], { duration: 140, fill: 'forwards' });
  arw.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
  await done2(ring.c.animate([{ strokeDashoffset: ring.C }, { strokeDashoffset: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }));
  // the circle stretches out to the left into the bar
  ag.style.visibility = '';
  parts().forEach((el) => { el.style.opacity = '0'; });
  const goA = go.animate([{ opacity: 1 }, { opacity: goOp() }], { duration: 200, delay: 150, fill: 'backwards' });
  o.remove();
  form.animate([{ width: `${Dl}px`, marginLeft: `${W - Dl}px`, paddingLeft: '0px' }, { width: `${W}px`, marginLeft: '0px', paddingLeft: P }], { duration: 280, easing: 'cubic-bezier(.3,.8,.3,1)' });
  await wait(200); // the words come in as it finishes stretching
  parts().forEach((el) => { el.style.opacity = ''; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); });
  await done2(goA);
  moving = false;
  q.focus({ preventScroll: true });
}

async function closeBar() {
  moving = true; barOpen = false;
  q.blur();
  if (calm()) { eyeBtn.setAttribute('aria-expanded', 'false'); await done2((docked ? dock : ag).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 })); ag.hidden = true; undock(); moving = false; return; }
  const cs = getComputedStyle(ag), H = ag.offsetHeight, fr = form.getBoundingClientRect(), W = form.offsetWidth, Dl = form.offsetHeight, P = pad();
  parts().forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }));
  [document.getElementById('agInfo'), box].forEach((el) => el && !el.hidden && el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }));
  go.animate([{ opacity: goOp() }, { opacity: 1 }], { duration: 200, fill: 'forwards' });
  // the bar folds back into the circle round the arrow
  await done2(form.animate([{ width: `${W}px`, marginLeft: '0px', paddingLeft: P }, { width: `${Dl}px`, marginLeft: `${W - Dl}px`, paddingLeft: '0px' }], { duration: 240, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' }));
  const gr = go.getBoundingClientRect(), o = orbAt(gr), ring = ringOn(o, gr, form.getBoundingClientRect());
  ring.c.style.strokeDashoffset = '0';
  o.style.background = INK;
  const eye = o.querySelector('.eye'), arw = o.querySelector('.arw');
  eye.style.opacity = '0'; lid(eye).forEach((el) => { el.style.transform = 'scaleY(.06)'; });
  ag.style.visibility = 'hidden';
  // the stroke unwinds, the arrow shrinks away and the eye opens in its place
  ring.c.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: ring.C }], { duration: 180, fill: 'forwards', easing: 'ease-in' });
  arw.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.2)', opacity: 0 }], { duration: 130, fill: 'forwards' });
  o.animate([{ background: INK }, { background: GRAY }], { duration: 140, fill: 'forwards' });
  await wait(110);
  eye.style.opacity = '';
  await blink(eye, 'open');
  // it rises straight back up into the button while the room closes
  if (docked) dock.animate([{ clipPath: 'inset(0 0 0 0 round 0 0 26px 26px)' }, { clipPath: 'inset(0 0 100% 0 round 0 0 26px 26px)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  else ag.animate([{ height: `${H}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom }, { height: '0px', marginTop: '0px', marginBottom: '0px' }], { duration: 340, easing: 'cubic-bezier(.4,0,.2,1)' });
  const br = eyeBtn.getBoundingClientRect(), s = br.width / gr.width;
  eyeBtn.setAttribute('aria-expanded', 'false');
  eyeBtn.style.visibility = 'hidden';
  await done2(o.animate([
    { transform: `translate(${gr.left}px,${gr.top}px) scale(1)` },
    { transform: `translate(${br.left}px,${br.top}px) scale(${s})` },
  ], { duration: 340, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }));
  eyeBtn.style.visibility = '';
  o.remove();
  ag.hidden = true; ag.style.visibility = '';
  undock();
  form.getAnimations().forEach((a) => a.cancel());
  [...form.children, document.getElementById('agInfo'), box].forEach((el) => el?.getAnimations().forEach((a) => a.cancel()));
  lid(eyeBtn).forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  moving = false;
}

function undock() { // the drop-down folds away; on home the bar goes back to its spot on the page
  if (!docked) return;
  docked = false;
  dock.hidden = true; dock.getAnimations().forEach((a) => a.cancel());
  if (spot) { spot.p.insertBefore(ag, spot.n); spot = null; }
}

if (ag && form) {
  if (!eyeBtn) ag.hidden = false; // no button on this page: just show the bar
  else {
    eyeBtn.addEventListener('click', () => { if (moving) return; (barOpen ? closeBar : openBar)(); });
    // the drop-down also closes with Escape or a tap outside it (not on the page's own bar)
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && barOpen && docked && !moving) closeBar(); });
    addEventListener('pointerdown', (e) => {
      if (!barOpen || !docked || moving || dock.contains(e.target) || eyeBtn.contains(e.target)) return;
      closeBar();
    });
  }
}
