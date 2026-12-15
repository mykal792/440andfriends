// "Ask the Football Gods" on the home page (src/components/AskGods.astro): sends the question to the
// Supabase Edge Function ask-league (Claude + the league book) and shows the answer under the box.
import { sb } from './supabase.js';

const form = document.getElementById('agForm'), q = document.getElementById('agQ'), box = document.getElementById('agAns');
const go = form?.querySelector('.ag-go');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const X = '<button type="button" class="ag-x" aria-label="Close the answer"><svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3L3 11"/></svg></button>';
const loginHref = (document.querySelector('a[href*="/login"]')?.getAttribute('href')) || 'login/';
let asking = '', done = '';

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
  const clear = !asking && !!done && q.value.trim() === done; // the question just answered is still in the box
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
