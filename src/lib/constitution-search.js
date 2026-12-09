// Search / ask the Constitution (src/pages/constitution.astro). Everything runs in the browser:
// every clause, rule, bonus week and scoring row on the page is a small "document"; a question is
// matched word by word (plurals and -ing/-ed folded, a few league words widened: "pay" also finds
// dues and payouts), rarer words count more, words in a heading count extra. The best few show
// under the box with the matching words marked; tap one to jump to it on the page.
import { sb } from './supabase.js';

// a question for the football gods = Claude (supabase/functions/ask-constitution): the answer + the article/section chips it used
const AI = { q: '', html: '' };
const looksLikeQuestion = (v) => /\?$/.test(v) || v.split(/\s+/).length >= 4;
function citeEl(a, sec) {
  const art = [...document.querySelectorAll('.cn-art')].find((el) => el.querySelector('.cn-num')?.textContent.trim() === String(a));
  if (!art) return null;
  if (!sec) return art;
  const cl = [...art.querySelectorAll('.cn-cl')].find((c) => c.querySelector('.cn-no')?.textContent.trim() === String(sec));
  if (cl && !cl.id) cl.id = `cn-a${a}s${sec}`;
  return cl || art;
}
const aiRow = (state, body = '') => `<div class="cn-ai" data-ai="${state}">
  <div class="cn-aihd"><span class="cn-aibadge">Ask the Football Gods</span>${state === 'idle' ? '<button type="button" class="cn-aigo" data-ai-go>Get an answer</button>' : ''}</div>${body}</div>`;
async function ask(v, box, redraw) {
  AI.q = v; AI.html = aiRow('busy', '<p class="cn-aip cn-aiwait"><i></i><i></i><i></i></p>'); redraw();
  let out;
  try {
    const { data, error } = await sb.functions.invoke('ask-constitution', { body: { q: v } });
    if (error) {
      let msg = 'Ask isn\u2019t switched on yet.';
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* no body */ }
      if (error.context?.status === 401) msg = 'Log in to ask the football gods.';
      out = aiRow('err', `<p class="cn-aip cn-aierr">${esc(msg)}</p>`);
    } else if (data?.error) out = aiRow('err', `<p class="cn-aip cn-aierr">${esc(data.error)}</p>`);
    else {
      const cites = (data.cites || []).filter((c, i, all) => all.findIndex((d) => d.article === c.article && d.section === c.section) === i);
      const chips = cites.map((c) => { const el = citeEl(c.article, c.section); return el ? `<a href="#${el.id}" data-go="${el.id}" class="cn-aic">Art. ${c.article}${c.section ? ` · Sec. ${c.section}` : ''}</a>` : ''; }).join('');
      out = aiRow('done', `<p class="cn-aip">${esc(data.answer)}</p>${chips ? `<div class="cn-aics">${chips}</div>` : ''}<p class="cn-aifine">The football gods (AI) can make mistakes. The Constitution\u2019s words win.</p>`);
    }
  } catch { out = aiRow('err', '<p class="cn-aip cn-aierr">Ask isn\u2019t switched on yet.</p>'); }
  if (AI.q === v) { AI.html = out; redraw(); }
}

const STOP = new Set('a an and are as at be by can do does for from get gets got had has have he his how i if in is it its me my of on or our shall so than that the their them then there these they this to up us was we what when where which who whom why will with would you your yours about any all also after before into out over under until each per rule rules happen happens work works many much get mean means'.split(' '));
const SYN = {
  pay: ['dues', 'payout', 'paid', 'fee', 'prize'], money: ['dues', 'payout', 'prize', 'cash'], cost: ['dues', 'fee', 'tax'], owe: ['dues', 'fee', 'tax'],
  win: ['winner', 'prize', 'champion'], winner: ['champion', 'prize'], last: ['last', 'plate'], loser: ['last', 'plate'], worst: ['last', 'plate'],
  kick: ['kicker'], fg: ['field', 'goal'], defense: ['defense', 'dst'], dst: ['defense'], ppr: ['reception'], catch: ['reception'],
  tie: ['tie', 'tiebreaker'], tiebreak: ['tiebreaker'], playoff: ['playoff', 'postseason'], fire: ['removed', 'removal'], kick_out: ['removal'],
  waiver: ['waiver', 'free'], pickup: ['add', 'drop', 'waiver'], trade: ['trade', 'transaction'], veto: ['vetoed', 'veto'],
  token: ['duel', 'token'], duel: ['duel', 'redemption'], squid: ['squid'], dot: ['dot'], vote: ['vote', 'majority', 'poll'],
  commish: ['commissioner'], boss: ['commissioner'], lineup: ['lineup', 'roster'], ir: ['injured', 'reserve'], bench: ['bench'],
};
const stem = (w) => {
  w = w.toLowerCase().replace(/[’']s$/, '').replace(/[^a-z0-9$.-]/g, '').replace(/^[.-]+|[.-]+$/g, '');
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith('es') && /(ch|sh|x|ss)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1); // remove / removed / removes -> remov
  return w;
};
const words = (t) => String(t).split(/[\s/–—(),:;"“”!?]+/).map(stem).filter((w) => w && !STOP.has(w));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the text a person reads, with a space between blocks (list items, cells), without clause numbers
const clean = (el) => {
  const out = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.cn-no') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  while (w.nextNode()) out.push(w.currentNode.nodeValue);
  return out.join(' ').replace(/\s+/g, ' ').replace(/\s([,.;:])/g, '$1').trim();
};

let DOCS = null, DF = null;
function build() {
  DOCS = []; let n = 0;
  const add = (el, where, head, text) => {
    if (!el.id) el.id = `cn-q${++n}`;
    const toks = words(text), ht = new Set(words(head));
    const tf = {}; for (const t of toks) tf[t] = (tf[t] || 0) + 1;
    DOCS.push({ el, where, head, text, tf, ht, len: toks.length });
  };
  const pre = document.getElementById('preamble');
  if (pre) add(pre, 'Preamble', 'Preamble', clean(pre.querySelector('.cn-pretext')));
  for (const art of document.querySelectorAll('.cn-art')) {
    const where = `Article ${art.querySelector('.cn-num')?.textContent.trim()} · ${clean(art.querySelector('.cn-at'))}`;
    for (const sec of art.querySelectorAll('.cn-sec')) {
      const h = sec.querySelector(':scope > h3'); const head = h ? clean(h) : '';
      const card = sec.closest('.cn-card'); const cardHead = card ? clean(card.querySelector('h3') || card) : '';
      const label = head || (card && cardHead) || '';
      const cls = sec.querySelectorAll('.cn-cl');
      if (cls.length) cls.forEach((c) => add(c, `${where}${label ? ` · ${label}` : ''}`, `${label} ${cardHead}`, clean(c)));
      else if (sec.querySelector('.cn-txt')) add(sec, `${where}${label ? ` · ${label}` : ''}`, `${label} ${cardHead}`, clean(sec.querySelector('.cn-txt')));
    }
    art.querySelectorAll('.cn-weeks li').forEach((li) => add(li, `${where} · Weekly Bonus`, 'weekly bonus category week', clean(li)));
    art.querySelectorAll('.cn-tab').forEach((tb) => {
      const t = clean(tb.querySelector('.cn-tt'));
      tb.querySelectorAll('tbody tr').forEach((tr) => add(tr, `${where} · Scoring · ${t}`, `scoring points ${t}`, `${t}: ${[...tr.cells].map(clean).join(' ')}`));
    });
  }
  DF = {}; for (const d of DOCS) for (const t of new Set([...Object.keys(d.tf), ...d.ht])) DF[t] = (DF[t] || 0) + 1;
}

function search(q) {
  if (!DOCS) build();
  const base = [...new Set(words(q))];
  if (!base.length) return { terms: [], hits: [] };
  // each typed word, and the league words it stands for (worth a bit less)
  const terms = new Map(base.map((t) => [t, 1]));
  for (const t of base) for (const s of SYN[t] || []) for (const x of words(s)) if (!terms.has(x)) terms.set(x, 0.6);
  const N = DOCS.length;
  const idf = (t) => Math.log(1 + N / (DF[t] || 0.5));
  // a typed word also matches longer words it starts (tiebreak -> tiebreaker), at a discount
  const has = (d, t) => d.tf[t] || (t.length >= 4 ? Object.keys(d.tf).filter((k) => k.startsWith(t)).reduce((a, k) => a + d.tf[k] * 0.7, 0) : 0);
  const hits = [];
  for (const d of DOCS) {
    let s = 0, got = 0;
    for (const [t, w] of terms) {
      const c = has(d, t); const inH = d.ht.has(t);
      if (!c && !inH) continue;
      if (w === 1) got++;
      s += w * idf(t) * ((c ? 1 + Math.log(1 + c) : 0) + (inH ? 1.5 : 0));
    }
    if (!s) continue;
    s *= 0.35 + got / base.length;          // more of the question's own words = better
    s /= Math.pow(Math.max(d.len, 12), 0.18); // long clauses don't win just by being long
    hits.push({ d, s });
  }
  hits.sort((a, b) => b.s - a.s);
  return { terms: [...terms.keys()], hits: hits.slice(0, 5) };
}

// a piece of the text around the first matching word, the matching words marked
function snippet(text, terms) {
  const set = new Set(terms);
  const hit = (w) => { const s = stem(w); return s && (set.has(s) || [...set].some((t) => t.length >= 4 && s.startsWith(t))); };
  const parts = text.split(/(\s+)/);
  let first = parts.findIndex((p) => !/^\s+$/.test(p) && hit(p));
  if (first < 0) first = 0;
  let start = 0, chars = 0;
  for (let i = first; i >= 0 && chars < 70; i--) { chars += parts[i].length; start = i; }
  let out = '', len = 0, i = start;
  for (; i < parts.length && len < 230; i++) { const p = parts[i]; len += p.length; out += /^\s+$/.test(p) ? p : hit(p) ? `<mark>${esc(p)}</mark>` : esc(p); }
  return `${start > 0 ? '… ' : ''}${out}${i < parts.length ? ' …' : ''}`;
}

export function startSearch() {
  const form = document.getElementById('cnAsk'), q = document.getElementById('cnQ'), box = document.getElementById('cnAns'), x = form?.querySelector('.cn-qx');
  if (!form) return;
  let t = 0, last = '';
  let lastHits = '';
  const draw = () => { box.innerHTML = AI.html + lastHits; box.hidden = !box.innerHTML; };
  const run = () => {
    const v = q.value.trim(); x.hidden = !v;
    if (v === last) return; last = v;
    if (v.length < 2) { box.hidden = true; box.innerHTML = ''; lastHits = ''; AI.q = ''; AI.html = ''; return; }
    const { terms, hits } = search(v);
    if (AI.q !== v) { AI.q = ''; AI.html = looksLikeQuestion(v) ? aiRow('idle', `<p class="cn-aip cn-aihint">Get a plain answer to \u201c${esc(v)}\u201d, with the sections it comes from.</p>`) : ''; }
    lastHits = hits.length
      ? `<ol>${hits.map((h, i) => `<li class="${i === 0 ? 'cn-top1' : ''}"><a href="#${h.d.el.id}" data-go="${h.d.el.id}"><small>${esc(h.d.where)}</small><p>${snippet(h.d.text, terms)}</p></a></li>`).join('')}</ol>`
      : `<p class="cn-none">Nothing in the Constitution matches \u201c${esc(v)}\u201d. Try other words, like \u201ctrade deadline\u201d, \u201cdues\u201d or \u201ckicker\u201d${looksLikeQuestion(v) ? ', or ask the football gods above' : ''}.</p>`;
    draw();
  };
  box.addEventListener('click', (e) => { if (e.target.closest('[data-ai-go]')) { e.preventDefault(); ask(q.value.trim(), box, draw); } });
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 120); });
  form.addEventListener('submit', (e) => {
    e.preventDefault(); run(); const v = q.value.trim();
    if (looksLikeQuestion(v) && AI.q !== v) ask(v, box, draw); else box.querySelector('a')?.focus();
  });
  x.addEventListener('click', () => { q.value = ''; run(); q.focus(); });
  box.addEventListener('click', (e) => {
    const a = e.target.closest('[data-go]'); if (!a) return;
    e.preventDefault();
    const el = document.getElementById(a.dataset.go);
    el.classList.remove('cn-hit'); void el.offsetWidth; el.classList.add('cn-hit');
    window.cnGoTo(el);
  });
}
export const resetSearch = () => { DOCS = null; };
// for testing in node
export const _search = search;
