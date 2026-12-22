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


// The bar stays hidden until the header's eye button (Header.astro, home only) opens it: the eye flips to a
// football, flies down to where the bar sits, lands as a circle, its gray stroke draws round, the circle stretches
// into the bar and the arrow pops in at the end (under a second). A second tap tucks it back up into the button.
const ag = document.getElementById('ag'), eyeBtn = document.querySelector('[data-gods]');
const BALL = '<svg class="ball" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-35 12 12)"><ellipse cx="12" cy="12" rx="10.5" ry="6.4" fill="#333"/><path d="M8.4 12h7.2M9.9 10.5v3M12 10.5v3M14.1 10.5v3" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></g></svg>';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done2 = (a) => a.finished.catch(() => {});
let barOpen = false, moving = false;

function orbAt(r) { // a fixed circle sitting exactly on the header button
  const o = document.createElement('div');
  o.className = 'ag-orb'; o.innerHTML = BALL;
  Object.assign(o.style, { width: `${r.width}px`, height: `${r.height}px`, transform: `translate(${r.left}px,${r.top}px)` });
  document.body.append(o); return o;
}
const parts = () => [...form.children].filter((el) => !el.classList.contains('ag-go'));

async function openBar() {
  moving = true; barOpen = true;
  eyeBtn.setAttribute('aria-expanded', 'true');
  ag.hidden = false;
  const cs = getComputedStyle(ag), H = ag.offsetHeight;
  if (calm()) { await done2(ag.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 })); moving = false; q.focus({ preventScroll: true }); return; }
  // keep it on screen: if the bar's spot is below the fold, bring it up first
  let fr = form.getBoundingClientRect();
  if (fr.bottom > innerHeight - 20 || fr.top < 60) { scrollBy({ top: fr.top - innerHeight * 0.3, behavior: 'smooth' }); await wait(380); fr = form.getBoundingClientRect(); }
  const br = eyeBtn.getBoundingClientRect(), D = fr.height;
  // the room opens under the title while the ball is in the air; everything in the bar waits
  ag.style.visibility = 'hidden';
  ag.animate([{ height: '0px', marginTop: '0px', marginBottom: '0px' }, { height: `${H}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)' });
  eyeBtn.classList.add('flip');
  await wait(120);
  const o = orbAt(br);
  eyeBtn.classList.remove('flip');
  const s = br.width / D, tx = fr.left, ty = fr.top;
  Object.assign(o.style, { width: `${D}px`, height: `${D}px` });
  const fly = o.animate([
    { transform: `translate(${br.left}px,${br.top}px) scale(${s})`, transformOrigin: '0 0' },
    { transform: `translate(${(br.left + tx) / 2}px,${Math.min(br.top, ty) - 18}px) scale(${(s + 1) / 2})`, transformOrigin: '0 0', offset: 0.45 },
    { transform: `translate(${tx}px,${ty}px) scale(1)`, transformOrigin: '0 0' },
  ], { duration: 320, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
  o.firstChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-540deg)' }], { duration: 320, easing: 'ease-out' });
  await done2(fly);
  // landed: the ball sinks away, the circle turns white and its gray stroke draws round
  const r = D / 2 - 1.5, C = 2 * Math.PI * r;
  o.insertAdjacentHTML('beforeend', `<svg class="ring" viewBox="0 0 ${D} ${D}"><circle cx="${D / 2}" cy="${D / 2}" r="${r}" fill="none" stroke="#e4e4e4" stroke-width="3" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 ${D / 2} ${D / 2})"/></svg>`);
  o.firstChild.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], { duration: 140, fill: 'forwards', easing: 'ease-in' });
  o.animate([{ background: '#e4e4e4' }, { background: '#fff' }], { duration: 150, fill: 'forwards' });
  await done2(o.querySelector('circle').animate([{ strokeDashoffset: C }, { strokeDashoffset: 0 }], { duration: 140, fill: 'forwards', easing: 'ease-out' }));
  // the circle stretches out to the right into the bar
  ag.style.visibility = '';
  parts().forEach((el) => { el.style.opacity = '0'; });
  go.style.transform = 'scale(0)';
  o.remove();
  form.animate([{ width: `${D}px` }, { width: `${fr.width}px` }], { duration: 250, easing: 'cubic-bezier(.3,.8,.3,1)' });
  await wait(190); // the words + arrow come in as it finishes stretching
  parts().forEach((el) => { el.style.opacity = ''; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); });
  go.style.transform = '';
  go.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.18)', offset: 0.65 }, { transform: 'scale(1)' }], { duration: 230, easing: 'ease-out' });
  moving = false;
  q.focus({ preventScroll: true });
}

async function closeBar() {
  moving = true; barOpen = false;
  eyeBtn.setAttribute('aria-expanded', 'false');
  q.blur();
  if (calm()) { await done2(ag.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 })); ag.hidden = true; moving = false; return; }
  const cs = getComputedStyle(ag), H = ag.offsetHeight, fr = form.getBoundingClientRect(), D = fr.height;
  parts().concat(go).forEach((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }));
  [document.getElementById('agInfo'), box].forEach((el) => el && !el.hidden && el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }));
  await done2(form.animate([{ width: `${fr.width}px` }, { width: `${D}px` }], { duration: 220, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' }));
  const o = orbAt({ left: fr.left, top: fr.top, width: D, height: D });
  o.style.background = '#fff'; o.style.boxShadow = 'inset 0 0 0 3px #e4e4e4';
  ag.style.visibility = 'hidden';
  ag.animate([{ height: `${H}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom }, { height: '0px', marginTop: '0px', marginBottom: '0px' }], { duration: 360, easing: 'cubic-bezier(.4,0,.2,1)' });
  const br = eyeBtn.getBoundingClientRect(), s = br.width / D;
  o.animate([{ background: '#fff' }, { background: '#e4e4e4' }], { duration: 160, fill: 'forwards' });
  await done2(o.animate([
    { transform: `translate(${fr.left}px,${fr.top}px) scale(1)`, transformOrigin: '0 0' },
    { transform: `translate(${br.left}px,${br.top}px) scale(${s})`, transformOrigin: '0 0' },
  ], { duration: 320, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }));
  o.remove();
  ag.hidden = true; ag.style.visibility = '';
  form.getAnimations().forEach((a) => a.cancel());
  [...form.children, document.getElementById('agInfo'), box].forEach((el) => el?.getAnimations().forEach((a) => a.cancel()));
  eyeBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.88)' }, { transform: 'scale(1)' }], { duration: 220 });
  moving = false;
}

if (ag && form) {
  if (!eyeBtn) ag.hidden = false; // no button on this page: just show the bar
  else eyeBtn.addEventListener('click', () => { if (moving) return; (barOpen ? closeBar : openBar)(); });
}
