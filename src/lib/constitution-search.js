// Search / ask the Constitution (src/pages/constitution.astro). Everything runs in the browser:
// every clause, rule, bonus week and scoring row on the page is a small "document"; a question is
// matched word by word (plurals and -ing/-ed folded, a few league words widened: "pay" also finds
// dues and payouts), rarer words count more, words in a heading count extra. The best few show
// under the box with the matching words marked; tap one to jump to it on the page.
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
    const where = `Article ${art.querySelector('.cn-num')?.textContent.trim()} · ${clean(art.querySelector('.cn-ah h2'))}`;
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
  const run = () => {
    const v = q.value.trim(); x.hidden = !v;
    if (v === last) return; last = v;
    if (v.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
    const { terms, hits } = search(v);
    box.hidden = false;
    box.innerHTML = hits.length
      ? `<ol>${hits.map((h, i) => `<li class="${i === 0 ? 'cn-top1' : ''}"><a href="#${h.d.el.id}" data-go="${h.d.el.id}"><small>${esc(h.d.where)}</small><p>${snippet(h.d.text, terms)}</p></a></li>`).join('')}</ol>`
      : `<p class="cn-none">Nothing in the Constitution matches “${esc(v)}”. Try other words, like “trade deadline”, “dues” or “kicker”.</p>`;
  };
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 120); });
  form.addEventListener('submit', (e) => { e.preventDefault(); run(); box.querySelector('a')?.focus(); });
  x.addEventListener('click', () => { q.value = ''; run(); q.focus(); });
  box.addEventListener('click', (e) => {
    const a = e.target.closest('[data-go]'); if (!a) return;
    e.preventDefault();
    const el = document.getElementById(a.dataset.go);
    el.classList.remove('cn-hit'); void el.offsetWidth; el.classList.add('cn-hit');
    const r = el.getBoundingClientRect(), top = parseFloat(getComputedStyle(document.getElementById('cn')).getPropertyValue('--stick')) || 80;
    scrollTo({ top: scrollY + r.top - top - 24, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}
export const resetSearch = () => { DOCS = null; };
// for testing in node
export const _search = search;
