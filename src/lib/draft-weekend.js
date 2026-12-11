// Draft Weekend page (src/pages/draft-weekend.astro): the in-person draft trip.
// Two sections (switch): THE DRAFT (countdown to the draft, league dues: Pay on PayPal + "I paid", the commish confirms
// with the date; the draft order) and THE WEEKEND (the house with a map, schedule + meals, supplies, who's coming, the
// trip's cost split, ideas). Reads the year's plan (Supabase trip_plans.doc), league_dues and trip_ideas (migration 035).
// Members only. Trip editors (is_trip_editor(): Schilling, Coyne, the commish) get an Edit button that
// turns the open tab into a form; Save writes the whole plan back. Everyone else can send ideas and
// claim open supplies / meals ("I'll bring it"), which an editor takes (fills the plan) or passes on.
import { sb, currentMember } from './supabase.js';
import { I_MARK } from './info-mark.js';

const root = document.getElementById('dw');
const BASE = root.dataset.base;
const HAS_AV = new Set(JSON.parse(root.dataset.avatars || '[]'));
const $ = (s) => root.querySelector(s);
const view = $('#dwView');
const TABS = ['draft', 'weekend'];
// claiming open meals / supplies ("I'll bring it"): built, switched off for now (owner: follow the sheet)
const CLAIMS = false;
const S = { shirts: [], dues: [],  tab: 'draft', me: null, editor: false, years: [], year: null, doc: null, stamp: null, by: null, ideas: [], edit: false, draft: null, dirty: false, warn: false, busy: false };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => { n = +n || 0; const r = Math.round(n * 100) / 100; return '$' + (Number.isInteger(r) ? r.toLocaleString('en-US') : r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); };
const uid = (p) => p + Math.random().toString(36).slice(2, 8);
const NAMES = () => window.S4_PROFILE_NAMES || {};
const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\w/g, (m) => m.toUpperCase());
const day = (iso) => { if (!iso) return null; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const ARROW = '<svg class="dw-arr" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';
const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.3l2.4 2.4 4.6-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- the plan's numbers ----------
const people = (d) => d.people || [];
const supplyTotal = (d) => (d.supplies || []).reduce((a, s) => a + (+s.cost || 0), 0);
const costTotal = (d, c) => c.auto === 'supplies' ? supplyTotal(d) : (+c.total || 0);
// each guy's share of a cost: split evenly, rounded up to the dollar (the sheet's way)
const share = (d, c) => people(d).length ? Math.ceil(costTotal(d, c) / people(d).length) : 0;
const perGuy = (d) => (d.money?.costs || []).reduce((a, c) => a + share(d, c), 0);
const duesAmt = (d) => d.dues?.amount ?? (+root.dataset.dues || 0);
const COST_COLORS = ['#333333', '#8aebc1', '#0c9bd7', '#f4862c', '#bababa', '#2eb57b'];

function datesText(d) {
  const a = day(d.start), b = day(d.end);
  if (!a) return 'Dates to come';
  const mo = (x) => x.toLocaleDateString('en-US', { month: 'short' });
  if (!b) return `${mo(a)} ${a.getDate()}, ${a.getFullYear()}`;
  return mo(a) === mo(b) ? `${mo(a)} ${a.getDate()}–${b.getDate()}, ${b.getFullYear()}` : `${mo(a)} ${a.getDate()} – ${mo(b)} ${b.getDate()}, ${b.getFullYear()}`;
}
function countdown(d) {
  const a = day(d.start), b = day(d.end) || a;
  if (!a) return { n: '', t: 'Dates to come' };
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((a - t) / 864e5);
  if (n > 1) return { n, t: 'days to go' };
  if (n === 1) return { n: 1, t: 'day to go' };
  if (t <= b) return { n: '', t: 'It’s draft weekend' };
  return { n: '', t: 'See you next year' };
}

const draftDate = (d) => { if (!d.draftAt) return null; const [a, b = '20:00'] = d.draftAt.split('T'); const [y, m, dd] = a.split('-').map(Number); const [h, mi] = b.split(':').map(Number); return new Date(y, m - 1, dd, h, mi); };
function draftCount(d) {
  const at = draftDate(d);
  if (!at) return { n: '', t: 'Draft date to come' };
  const ms = at - Date.now();
  if (ms <= 0) return ms > -6 * 36e5 ? { n: '', t: 'Draft night' } : { n: '', t: 'See you next year' };
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()) - t) / 864e5);
  if (days >= 2) return { n: days, t: 'days to the draft' };
  const h = Math.ceil(ms / 36e5);
  return { n: h, t: h === 1 ? 'hour to the draft' : 'hours to the draft' };
}
const draftWhen = (d) => { const at = draftDate(d); return at ? at.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) + ' · ' + at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''; };
const shortDate = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ---------- faces ----------
function face(key, name, cls = '') {
  const k = String(key || '').toLowerCase();
  if (k && HAS_AV.has(k)) return `<span class="dw-av ${cls}"><img src="${BASE}/avatars/${k}.svg" alt="" loading="lazy"></span>`;
  const l = (String(name || '?').trim()[0] || '?').toUpperCase();
  return `<span class="dw-av dw-ini ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#e4e4e4"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="'Rotundo 440',sans-serif" font-size="44" fill="#333333">${esc(l)}</text></svg></span>`;
}
// the trip's people named in a free-text "who" line ("Scottie + Coyne")
function namedIn(d, text) {
  const t = ` ${String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return people(d).filter((p) => p.name && t.includes(` ${p.name.toLowerCase()} `));
}
const personFor = (d, key) => people(d).find((p) => p.key && p.key === key);
const nameOf = (d, key) => personFor(d, key)?.name || cap(NAMES()[key] || key);

// ---------- small pieces ----------
const info = (id, text) => `<button class="dw-i" data-info="${id}" aria-label="How it works" aria-expanded="false">${I_MARK}</button><div class="dw-pop" id="pop-${id}" hidden>${text}</div>`;
const h2 = (t, extra = '') => `<div class="dw-h"><h2 class="dw-d">${t}</h2>${extra}</div>`;
const claimsFor = (ref) => S.ideas.filter((i) => i.ref === ref && i.status === 'new');
function claimBtn(ref, label) {
  if (!CLAIMS) return '';
  const c = claimsFor(ref);
  if (c.length) return `<span class="dw-claimed">${face(c[0].member_key, nameOf(S.doc, c[0].member_key), 'xs')}<span>${esc(nameOf(S.doc, c[0].member_key))} called it</span></span>`;
  return `<button class="dw-claim" data-claim="${esc(ref)}" data-label="${esc(label)}">${PLUS}<span>I’ll ${ref.startsWith('meal') ? 'take it' : 'bring it'}</span></button>`;
}

// ---------- THE DRAFT: countdown, dues, draft order ----------
const countCard = (c, sub, extra = '') => `<div class="dw-card dw-count">
    <div class="dw-cn dw-d">${c.n === '' ? '' : c.n}</div><div class="dw-ct dw-d">${esc(c.t)}</div>
    ${sub ? `<div class="dw-cd">${esc(sub)}</div>` : ''}${extra}
  </div>`;
function payHref(d) {
  const l = String(d.dues?.payLink || '').trim();
  if (!l) return '';
  const u = /^https?:\/\//i.test(l) ? l : 'https://' + l;
  // a bare paypal.me link gets the amount on the end, so PayPal opens with it filled in
  return /paypal\.me\/[^/]+\/?$/i.test(u) && duesAmt(d) ? u.replace(/\/?$/, '/' + duesAmt(d)) : u;
}
function duesCard(d) {
  const keys = Object.keys(NAMES());
  const row = (k) => S.dues.find((r) => r.member_key === k) || {};
  const paidN = keys.filter((k) => row(k).confirmed_at).length;
  const me = S.me?.key, mine = row(me);
  const href = payHref(d);
  let you = '';
  if (me && keys.includes(me)) {
    if (mine.confirmed_at) you = `<div class="dw-you ok"><span class="dw-tag ok">${CHECK}Paid</span><span>You’re paid up. Confirmed ${esc(shortDate(mine.confirmed_at))}.</span></div>`;
    else if (mine.claimed_at) you = `<div class="dw-you"><span class="dw-tag part">Waiting</span><span>You said you paid on ${esc(shortDate(mine.claimed_at))}. The commish will confirm it.</span><button class="dw-lnk" data-dues="unclaim">Undo</button></div>`;
    else you = `<div class="dw-you"><div class="dw-pay2">${href ? `<a class="dw-btn dw-d" href="${esc(href)}" target="_blank" rel="noopener">Pay ${money(duesAmt(d))} on PayPal</a>` : `<span class="dw-btn dw-d off" aria-disabled="true">PayPal link coming</span>`}<button class="dw-btn dw-d ghost" data-dues="claim">I paid</button></div></div>`;
  }
  const list = keys.map((k) => {
    const r = row(k);
    const st = r.confirmed_at ? `<span class="dw-tag ok">${CHECK}Paid ${esc(shortDate(r.confirmed_at))}</span>`
      : r.claimed_at ? `<span class="dw-tag part">Says paid</span>` : `<span class="dw-tag due">Not yet</span>`;
    const act = S.me?.is_commish ? (r.confirmed_at ? `<button class="dw-lnk" data-dues="unconfirm" data-k="${k}">Undo</button>` : (r.claimed_at ? `<button class="dw-btn dw-d sm" data-dues="confirm" data-k="${k}">Confirm</button>` : `<button class="dw-lnk" data-dues="confirm" data-k="${k}">Mark paid</button>`)) : '';
    return `<li class="${r.confirmed_at ? 'paid' : ''}${me === k ? ' me' : ''}">${face(k, NAMES()[k], 's')}<b>${esc(cap(NAMES()[k]))}</b>${st}${act}</li>`;
  }).join('');
  return `<div class="dw-card dw-dues">
    ${h2('League dues', info('dues', `<ul><li>Tap Pay to send ${money(duesAmt(d))} to the commish on PayPal.</li><li>Then tap I paid. The commish gets a notice.</li><li>Once the commish sees the money, it gets confirmed and you show as paid, with the date.</li></ul>`))}
    <div class="dw-dues-top"><b class="dw-d">${money(duesAmt(d))}</b><span>${paidN} of ${keys.length} paid</span><span class="dw-pb big"><i style="width:${keys.length ? paidN / keys.length * 100 : 0}%"></i></span></div>
    ${you}
    <ul class="dw-dl">${list}</ul>
  </div>`;
}
function orderCard(d) {
  const order = d.draftOrder || [], per = Math.ceil(order.length / 3), per2 = Math.ceil(order.length / 2);
  return `<div class="dw-card dw-order">
    ${h2('Draft order')}
    ${order.length ? `<ol class="dw-ol" style="--r3:${per};--r2:${per2}">${order.map((k, i) => `<li class="${i % per === 0 ? 'top3' : ''}${i % per2 === 0 ? ' top2' : ''}${S.me?.key === k ? ' me' : ''}"><span class="rk"><span>${i + 1}</span></span>${face(k, NAMES()[k] || k, 's')}<b>${esc(cap(NAMES()[k] || k))}</b></li>`).join('')}</ol>` : '<p class="dw-mute dw-pad">Not set yet.</p>'}
  </div>`;
}
const SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
function shirtsCard() {
  const keys = Object.keys(NAMES()), me = S.me?.key;
  const sz = (k) => S.shirts.find((r) => r.member_key === k)?.size || '';
  const tally = SIZES.map((z) => [z, keys.filter((k) => sz(k) === z).length]).filter(([, n]) => n);
  const missing = keys.filter((k) => !sz(k)).length;
  const pick = me && keys.includes(me) ? `<div class="dw-you"><span>Your size</span><div class="dw-sizes">${SIZES.map((z) => `<button class="dw-size${sz(me) === z ? ' on' : ''}" data-size="${z}">${z}</button>`).join('')}</div></div>` : '';
  return `<div class="dw-card dw-shirts">
    ${h2('T-shirt sizes')}
    ${pick}
    <div class="dw-tally">${tally.map(([z, n]) => `<span><b class="dw-d">${z}</b>${n}</span>`).join('')}${missing ? `<span class="dw-mute">${missing} not in yet</span>` : ''}</div>
    <div class="dw-sg" data-even="64">${keys.map((k) => `<div class="dw-sm${sz(k) ? '' : ' none'}">${face(k, NAMES()[k])}<span class="dw-sz dw-d">${sz(k) || '?'}</span><small>${esc(cap(NAMES()[k]))}</small></div>`).join('')}</div>
  </div>`;
}
function draftTab(d) {
  const h = d.house || {};
  return countCard(draftCount(d), draftWhen(d) || 'Date to come', h.address || h.name ? `<div class="dw-cm"><span>${esc(h.name || h.address.split(',').slice(-2).join(',').trim())}</span></div>` : '') + duesCard(d) + orderCard(d) + shirtsCard();
}

// ---------- THE WEEKEND: the house + map, schedule + meals, then supplies, people, money, ideas ----------
function houseCard(d) {
  const h = d.house || {};
  const q = encodeURIComponent(h.address || '');
  const g = h.address ? `https://www.google.com/maps/search/?api=1&query=${q}` : '';
  const a = h.address ? `https://maps.apple.com/?q=${q}` : '';
  return `<div class="dw-card dw-house">
    <div class="dw-hi">
      ${h2('The house')}
      ${h.name ? `<p class="dw-hn">${esc(h.name)}</p>` : ''}
      ${h.address ? `<p class="dw-addr">${esc(h.address)}</p>` : `<p class="dw-addr dw-mute">${esc(h.note || 'House not booked yet')}</p>`}
      <div class="dw-io">
        <div><span class="dw-k">Dates</span><b>${esc(datesText(d))}</b></div>
        ${draftDate(d) ? `<div><span class="dw-k">The draft</span><b>${esc(draftWhen(d))}</b></div>` : ''}
        <div><span class="dw-k">Check in</span><b>${esc(h.checkin || 'TBD')}</b></div>
        <div><span class="dw-k">Check out</span><b>${esc(h.checkout || 'TBD')}</b></div>
        ${h.bedrooms ? `<div><span class="dw-k">Beds</span><b>${esc(h.bedrooms)}</b></div>` : ''}
      </div>
      ${(g || h.link) ? `<div class="dw-links">${g ? `<a class="dw-pill" href="${g}" target="_blank" rel="noopener">Google Maps</a><a class="dw-pill" href="${a}" target="_blank" rel="noopener">Apple Maps</a>` : ''}${h.link ? `<a class="dw-pill" href="${esc(h.link)}" target="_blank" rel="noopener">Listing</a>` : ''}</div>` : ''}
      ${h.address && h.note ? `<p class="dw-note">${esc(h.note)}</p>` : ''}
    </div>
    ${h.address ? `<div class="dw-map"><iframe title="Map to the house" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${q}&z=13&output=embed"></iframe></div>` : ''}
  </div>`;
}
function weekendTab(d) {
  const byo = `<div class="dw-card dw-byo">
    ${h2('Bring your own')}
    <ul class="dw-chips">${(d.byo || []).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    ${d.byoNote ? `<p class="dw-note">${esc(d.byoNote)}</p>` : ''}
  </div>`;
  const days = (d.days || []).map((dd) => `<div class="dw-card dw-day">
    ${h2(esc(dd.day))}
    <ol class="dw-slots">${(dd.slots || []).map((s) => {
      const f = namedIn(d, s.who);
      return `<li class="dw-slot">
        <span class="dw-time">${esc(s.time || '')}</span>
        <div class="dw-sb"><b class="dw-st">${esc(s.title)}</b>${s.text ? `<p>${esc(s.text)}</p>` : ''}
          ${s.who ? `<div class="dw-who">${f.length ? `<span class="dw-faces">${f.slice(0, 4).map((p) => face(p.key, p.name, 'xs')).join('')}</span>` : ''}<span>${esc(s.who)}</span></div>`
            : (/^(dinner|breakfast|lunch|snacks|dessert|sides)/i.test(s.title) ? claimBtn('meal:' + s.id, `${dd.day} ${s.title}`) : '')}
        </div></li>`;
    }).join('')}</ol>
  </div>`).join('');
  const crew = `<div class="dw-card dw-crew">
    ${h2(`Who’s coming <span class="dw-n">${people(d).length}</span>`)}
    <div class="dw-ppl">${people(d).map((p) => `<div class="dw-p">${face(p.key, p.name)}<div><b>${esc(p.name)}</b>${p.job ? `<span class="dw-job">${esc(p.job)}</span>` : ''}${p.bed ? `<small>${esc(p.bed)}</small>` : ''}</div></div>`).join('')}</div>
  </div>`;
  const head = (t) => `<h3 class="dw-sh dw-d">${t}</h3>`;
  return houseCard(d) + countCard(countdown(d), datesText(d), `<div class="dw-cm"><span>${people(d).length} guys</span><span>${money(perGuy(d))} a guy</span></div>`)
    + head('Meals') + days + byo
    + head('Supplies') + suppliesTab(d)
    + head('The crew + the money') + crew + moneyTab(d)
    + head('Ideas') + ideasTab(d);
}

// ---------- MONEY ----------
function moneyTab(d) {
  const m = d.money || {}, costs = m.costs || [], per = perGuy(d), n = people(d).length;
  const total = costs.reduce((a, c) => a + costTotal(d, c), 0);
  const paid = people(d).reduce((a, p) => a + (+p.paid || 0), 0);
  const owed = per * n;
  const pct = owed ? Math.min(100, Math.round(paid / owed * 100)) : 0;
  const bar = costs.map((c, i) => { const s = share(d, c); return per ? `<span style="flex:${s};background:${COST_COLORS[i % COST_COLORS.length]}" title="${esc(c.label)}"></span>` : ''; }).join('');
  const top = `<div class="dw-card dw-sum">
    <div class="dw-big"><span class="dw-bn dw-d">${money(per)}</span><span class="dw-bt">a guy · ${n} guys · ${money(total)} all in</span></div>
    <div class="dw-stack">${bar}</div>
    <ul class="dw-key">${costs.map((c, i) => `<li><i style="background:${COST_COLORS[i % COST_COLORS.length]}"></i>${esc(c.label)} <b>${money(share(d, c))}</b></li>`).join('')}</ul>
  </div>`;
  const tiles = costs.map((c, i) => `<div class="dw-card dw-cost">
    <span class="dw-dot" style="background:${COST_COLORS[i % COST_COLORS.length]}"></span>
    <span class="dw-k">${esc(c.label)}</span>
    <b class="dw-d dw-cv">${money(costTotal(d, c))}</b>
    <span class="dw-each">${money(share(d, c))} each</span>
    ${c.note ? `<small>${esc(c.note)}</small>` : ''}
  </div>`).join('');
  const rules = (m.rules || []).length ? info('rules', `<ul>${m.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`) : '';
  const rows = people(d).map((p) => {
    const pd = +p.paid || 0, left = Math.max(0, per - pd), w = per ? Math.min(100, pd / per * 100) : 0;
    const st = pd >= per && per ? `<span class="dw-tag ok">${CHECK}Paid</span>` : pd > 0 ? `<span class="dw-tag part">${money(left)} left</span>` : `<span class="dw-tag due">Owes ${money(per)}</span>`;
    return `<li class="dw-pay${S.me?.key && p.key === S.me.key ? ' me' : ''}">${face(p.key, p.name, 's')}<b>${esc(p.name)}</b>
      <span class="dw-pb"><i style="width:${w}%"></i></span><span class="dw-pd">${money(pd)}</span>${st}</li>`;
  }).join('');
  const who = `<div class="dw-card dw-paid">
    ${h2('Who’s paid', rules)}
    <div class="dw-coll"><span>${money(paid)} of ${money(owed)} in</span><span class="dw-pb big"><i style="width:${pct}%"></i></span>${m.payTo ? `<span class="dw-to">Pay ${esc(m.payTo)}</span>` : ''}</div>
    <ul class="dw-pays">${rows}</ul>
  </div>`;
  return top + tiles + who;
}

// ---------- SUPPLIES ----------
const GROUPS = [['need', 'Still need'], ['bringing', 'Someone’s bringing'], ['packed', 'Packed']];
function suppliesTab(d) {
  const all = d.supplies || [];
  const groups = GROUPS.map(([k, t]) => {
    const list = all.filter((s) => (s.status || 'need') === k);
    if (!list.length) return '';
    return `<div class="dw-card dw-sup dw-sup-${k}">
      ${h2(`${t} <span class="dw-n">${list.length}</span>`)}
      <ul class="dw-rows">${list.map((s) => {
        const f = namedIn(d, s.who);
        return `<li class="dw-row"><div class="dw-ri"><b>${esc(s.item)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}</div>
          <div class="dw-rr">${s.who ? `<span class="dw-who">${f[0] ? face(f[0].key, f[0].name, 'xs') : ''}<span>${esc(s.who)}</span></span>` : k === 'need' ? claimBtn('supply:' + s.id, s.item) : ''}
          ${+s.cost ? `<span class="dw-cost-n">${money(s.cost)}</span>` : ''}</div></li>`;
      }).join('')}</ul></div>`;
  }).join('');
  const need = all.filter((s) => s.status === 'need').length;
  const sum = `<div class="dw-card dw-supsum"><div><b class="dw-d">${all.length}</b><span>items</span></div><div><b class="dw-d">${need}</b><span>still needed</span></div><div><b class="dw-d">${money(supplyTotal(d))}</b><span>supply budget</span></div></div>`;
  return sum + groups;
}

// ---------- IDEAS ----------
const KINDS = [['idea', 'Idea'], ['bring', 'I’ll bring'], ['cook', 'I’ll cook']];
const STATUS = { new: 'New', yes: 'Added', no: 'Passed' };
function ideasTab(d) {
  const compose = `<div class="dw-card dw-compose">
    ${h2('Got an idea?')}
    <div class="dw-seg dw-d dw-kinds" id="dwKinds"><span class="thumb"></span>${KINDS.map(([k, t], i) => `<button data-k="${k}"${i ? '' : ' class="on"'}>${t}</button>`).join('')}</div>
    <textarea id="dwIdea" maxlength="600" rows="3" placeholder="Food, games, supplies, a better house… or something you’ll bring or cook"></textarea>
    <div class="dw-send"><button class="dw-btn dw-d" id="dwSend">Send</button></div>
  </div>`;
  const ord = { new: 0, yes: 1, no: 2 };
  const list = [...S.ideas].sort((a, b) => ord[a.status] - ord[b.status] || new Date(b.created_at) - new Date(a.created_at));
  const items = list.map((i) => {
    const nm = nameOf(d, i.member_key);
    const mine = S.me?.key === i.member_key;
    const acts = S.editor && i.status === 'new'
      ? `<div class="dw-acts"><button class="dw-btn dw-d sm" data-yes="${i.id}">${i.ref ? 'Lock it in' : 'Add it'}</button><button class="dw-btn dw-d sm ghost" data-no="${i.id}">Pass</button></div>` : '';
    const rm = (mine || S.editor) ? `<button class="dw-x sm" data-rm="${i.id}" aria-label="Delete">${X}</button>` : '';
    return `<li class="dw-idea st-${i.status}">${face(i.member_key, nm, 's')}<div class="dw-ib">
      <div class="dw-im"><b>${esc(nm)}</b><span class="dw-kind">${esc(KINDS.find((k) => k[0] === i.kind)?.[1] || 'Idea')}</span><span class="dw-tag ${i.status === 'yes' ? 'ok' : i.status === 'no' ? 'off' : 'new'}">${STATUS[i.status]}</span></div>
      <p>${esc(i.body)}</p>${i.reply ? `<p class="dw-reply">${esc(i.reply)}</p>` : ''}${acts}</div>${rm}</li>`;
  }).join('');
  const box = `<div class="dw-card dw-ideas">${h2(`Ideas <span class="dw-n">${S.ideas.length}</span>`)}${items ? `<ul class="dw-il">${items}</ul>` : '<p class="dw-mute dw-pad">No ideas yet. Be the first.</p>'}</div>`;
  const yr = (d.year || 0) - 1;
  const lists = [['lessons', `From ${yr}`], ['wishlist', `For ${d.year || ''}`], ['foodMath', 'Food math']]
    .filter(([k]) => (d[k] || []).length)
    .map(([k, t]) => `<div class="dw-card dw-list">${h2(t)}<ul class="dw-bul">${d[k].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  return compose + box + lists;
}

// ---------- EDIT MODE: the open tab becomes a form ----------
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
function set(o, path, v) { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; }
const val = (path) => get(S.draft, path) ?? '';
const fld = (path, label, type = 'text', extra = '') => `<label class="dw-f"><span>${label}</span><input type="${type}" data-p="${path}" data-ty="${type}" value="${esc(val(path))}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} ${extra}></label>`;
const sel = (path, label, opts) => `<label class="dw-f"><span>${label}</span><select data-p="${path}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(val(path)) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const rowBtns = (path, i, n) => `<div class="dw-rb"><button class="dw-x" data-up="${path}.${i}" aria-label="Move up"${i ? '' : ' disabled'}>${ARROW}</button><button class="dw-x" data-del="${path}.${i}" aria-label="Remove">${X}</button></div>`;
function rows(path, cols, add) {
  const list = get(S.draft, path) || [];
  return `<div class="dw-er" style="--cols:${cols.map((c) => c.w || '1fr').join(' ')} 64px">
    ${list.map((_, i) => `<div class="dw-erow">${cols.map((c) => c.opts ? sel(`${path}.${i}.${c.k}`, c.label, c.opts) : fld(`${path}.${i}.${c.k}`, c.label, c.type)).join('')}${rowBtns(path, i, list.length)}</div>`).join('')}
    <button class="dw-add" data-add="${path}">${PLUS}<span>${add}</span></button></div>`;
}
function strs(path, add) {
  const list = get(S.draft, path) || [];
  return `<div class="dw-er" style="--cols:1fr 64px">${list.map((_, i) => `<div class="dw-erow">${fld(`${path}.${i}`, '')}${rowBtns(path, i, list.length)}</div>`).join('')}
    <button class="dw-add" data-add="${path}">${PLUS}<span>${add}</span></button></div>`;
}
const memberOpts = () => [['', 'Not a member'], ...Object.entries(NAMES()).map(([k, n]) => [k, cap(n)])];
const TEMPLATES = {
  people: () => ({ id: uid('p'), name: '', key: '', job: '', bed: '', paid: 0 }),
  'money.costs': () => ({ id: uid('c'), label: '', total: 0, note: '' }),
  supplies: () => ({ id: uid('s'), item: '', status: 'need', who: '', cost: 0, note: '' }),
  days: () => ({ id: uid('d'), day: '', slots: [] }),
  slots: () => ({ id: uid('m'), time: '', title: '', text: '', who: '' }),
};
const tmpl = (path) => (TEMPLATES[path] || TEMPLATES[path.split('.').pop()] || (() => ''))();
const sec = (t, body) => `<div class="dw-card dw-esec">${h2(t)}${body}</div>`;
function editForm(d) {
  if (S.tab === 'draft') return [
    sec('The draft', `<div class="dw-fg">${fld('draftAt', 'Draft starts', 'datetime-local')}</div>`),
    sec('League dues', `<div class="dw-fg">${fld('dues.amount', 'Dues $', 'number')}${fld('dues.payLink', 'PayPal link (paypal.me/…)', 'url')}</div><p class="dw-hint">Who paid is set with the Confirm buttons on the dues list, not here.</p>`),
    sec('Draft order', `<div class="dw-er" style="--cols:1fr 64px">${(d.draftOrder || []).map((_, i) => `<div class="dw-erow">${sel(`draftOrder.${i}`, i ? '' : 'Pick 1 first', [['', 'Pick a team'], ...Object.entries(NAMES()).map(([k, n]) => [k, `${cap(n)}`])])}${rowBtns('draftOrder', i)}</div>`).join('')}<button class="dw-add" data-add="draftOrder">${PLUS}<span>Add a pick</span></button>${(d.draftOrder || []).length ? '' : `<button class="dw-add ghost" data-fill="order">Add every team A-Z, then move them</button>`}</div>`),
  ].join('');
  return [
    sec('Trip', `<div class="dw-fg">${fld('year', 'Year', 'number')}${fld('start', 'First day', 'date')}${fld('end', 'Last day', 'date')}${fld('tagline', 'Tagline')}</div>`),
    sec('The house', `<div class="dw-fg">${fld('house.name', 'Name')}${fld('house.address', 'Address (for the map)')}${fld('house.link', 'Listing link', 'url')}${fld('house.bedrooms', 'Bedrooms / beds')}${fld('house.checkin', 'Check in')}${fld('house.checkout', 'Check out')}${fld('house.note', 'Note')}</div>`),
    sec('Schedule + meals', (d.days || []).map((dd, i) => `<div class="dw-eday">${fld(`days.${i}.day`, 'Day')}${rows(`days.${i}.slots`, [{ k: 'time', label: 'Time', w: '.6fr' }, { k: 'title', label: 'What', w: '.9fr' }, { k: 'text', label: 'Details', w: '1.6fr' }, { k: 'who', label: 'Who', w: '1fr' }], 'Add to ' + (dd.day || 'this day'))}<button class="dw-add ghost" data-del="days.${i}">Remove ${esc(dd.day || 'this day')}</button></div>`).join('') + `<button class="dw-add" data-add="days">${PLUS}<span>Add a day</span></button>`),
    sec('Bring your own', strs('byo', 'Add one') + `<div class="dw-fg">${fld('byoNote', 'Note')}</div>`),
    sec('Supplies', rows('supplies', [{ k: 'item', label: 'Item' }, { k: 'status', label: 'Status', w: '.8fr', opts: [['need', 'Still need'], ['bringing', 'Someone’s bringing'], ['packed', 'Packed']] }, { k: 'who', label: 'Who', w: '.8fr' }, { k: 'cost', label: 'Cost $', type: 'number', w: '.5fr' }, { k: 'note', label: 'Note', w: '1.5fr' }], 'Add an item')),
    sec('Who’s coming', rows('people', [{ k: 'name', label: 'Name' }, { k: 'key', label: 'League member', opts: memberOpts() }, { k: 'job', label: 'Job' }, { k: 'bed', label: 'Bed note' }], 'Add a guy')),
    sec('Trip costs', `<p class="dw-hint">Split evenly between everyone coming, rounded up to the dollar. “From the supply list” uses the supplies total.</p>` +
      rows('money.costs', [{ k: 'label', label: 'Cost' }, { k: 'total', label: 'Total $', type: 'number', w: '.7fr' }, { k: 'auto', label: 'Amount', opts: [['', 'Typed in'], ['supplies', 'From the supply list']] }, { k: 'note', label: 'Note', w: '1.4fr' }], 'Add a cost') +
      `<div class="dw-fg">${fld('money.payTo', 'Pay who')}</div>`),
    sec('Trip money paid so far', `<div class="dw-fg dw-paidg">${people(d).map((p, i) => fld(`people.${i}.paid`, esc(p.name || 'Guy ' + (i + 1)), 'number')).join('')}</div>`),
    sec('Trip money rules (behind the i)', strs('money.rules', 'Add a rule')),
    sec('From last year', strs('lessons', 'Add a note')),
    sec('For this year', strs('wishlist', 'Add one')),
    sec('Food math', strs('foodMath', 'Add one')),
  ].join('');
}

// ---------- drawing ----------
function draw() {
  const d = S.edit ? S.draft : S.doc;
  $('#dwTitle').innerHTML = `Draft Weekend <span class="dw-yr">${esc(d.year || S.year)}</span>`;
  $('#dwSub').innerHTML = `${esc(datesText(d))}${d.tagline ? ` · ${esc(d.tagline)}` : ''}${S.years.length > 1 && !S.edit ? ` <select class="dw-ysel" id="dwYear" aria-label="Year">${S.years.map((y) => `<option${y === S.year ? ' selected' : ''}>${y}</option>`).join('')}</select>` : ''}`;
  root.querySelectorAll('#dwTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === S.tab));
  slide($('#dwTabs'));
  $('#dwEdit').hidden = !S.editor || S.edit;
  root.classList.toggle('editing', S.edit);
  if (S.edit) view.innerHTML = `<div class="dw-grid dw-eg">${editForm(d)}</div>`;
  else view.innerHTML = `<div class="dw-grid dw-${S.tab}">${S.tab === 'weekend' ? weekendTab(d) : draftTab(d)}</div>`;
  if (S.tab === 'weekend' && !S.edit) slide($('#dwKinds'), true);
  bar();
}
function bar() {
  const b = $('#dwBar');
  b.hidden = !S.edit;
  if (!S.edit) return;
  b.innerHTML = S.warn
    ? `<span>${esc(S.warn)}</span><button class="dw-btn dw-d ghost" data-bar="reload">Load theirs</button><button class="dw-btn dw-d" data-bar="force">Save mine</button>`
    : `<span>Editing ${S.tab === 'weekend' ? 'the weekend' : 'the draft'}${S.dirty ? ' · not saved' : ''}</span><button class="dw-btn dw-d ghost" data-bar="next">Start ${(+S.draft.year || S.year) + 1}</button><button class="dw-btn dw-d ghost" data-bar="cancel">Cancel</button><button class="dw-btn dw-d" data-bar="save"${S.busy ? ' disabled' : ''}>${S.busy ? 'Saving…' : 'Save'}</button>`;
}
function slide(seg, instant) {
  if (!seg) return;
  const on = seg.querySelector('button.on'), th = seg.querySelector('.thumb');
  if (!on || !th) return;
  if (instant || !th.style.width) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (th.style.transition === 'none') requestAnimationFrame(() => { th.style.transition = ''; });
}
let toastT;
function toast(t) { const el = $('#dwToast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

// ---------- data ----------
async function loadIdeas() {
  const { data } = await sb.from('trip_ideas').select('id, member_key, kind, ref, body, status, reply, created_at').eq('year', S.year).order('created_at', { ascending: false });
  S.ideas = data || [];
}
async function loadDues() {
  const { data } = await sb.from('league_dues').select('member_key, claimed_at, confirmed_at').eq('year', S.year);
  S.dues = data || [];
}
async function loadShirts() {
  const { data } = await sb.from('trip_shirts').select('member_key, size').eq('year', S.year);
  S.shirts = data || [];
}
async function loadYear(y) {
  const { data, error } = await sb.from('trip_plans').select('year, doc, updated_at, updated_by').eq('year', y).maybeSingle();
  if (error) throw error;
  S.year = y; S.doc = data?.doc || { year: y }; S.doc.year = S.doc.year || y; S.stamp = data?.updated_at || null; S.by = data?.updated_by || null;
  await Promise.all([loadIdeas(), loadDues(), loadShirts()]);
}
async function save(force) {
  if (S.busy) return;
  const d = S.draft;
  const y = +d.year || S.year;
  S.busy = true; bar();
  try {
    if (!force && y === S.year) {
      const { data: now } = await sb.from('trip_plans').select('updated_at, updated_by').eq('year', y).maybeSingle();
      if (now && S.stamp && now.updated_at !== S.stamp) {
        S.busy = false; S.warn = `${nameOf(S.doc, now.updated_by)} saved changes since you opened this.`; bar(); return;
      }
    }
    d.year = y;
    const { data, error } = await sb.from('trip_plans').upsert({ year: y, doc: d }).select('updated_at').single();
    if (error) throw error;
    if (!S.years.includes(y)) S.years = [...S.years, y].sort((a, b) => b - a);
    S.year = y; S.doc = structuredClone(d); S.stamp = data.updated_at; S.edit = false; S.dirty = false; S.warn = false;
    toast('Saved');
  } catch (e) { toast('Couldn’t save: ' + (e.message || e)); }
  S.busy = false; draw();
}
function startNext() {
  const d = structuredClone(S.draft);
  const y = (+d.year || S.year) + 1;
  const shift = (iso) => { if (!iso) return ''; const [a, b, c] = iso.split('-'); return `${+a + 1}-${b}-${c}`; };
  d.year = y; d.start = shift(d.start); d.end = shift(d.end);
  d.people = people(d).map((p) => ({ ...p, paid: 0 }));
  d.dues = { ...(d.dues || {}), amount: duesAmt(d) }; d.draftOrder = [];
  if (d.draftAt) { const [a, b] = d.draftAt.split('T'); d.draftAt = shift(a) + (b ? 'T' + b : ''); }
  d.house = { ...(d.house || {}), name: '', address: '', link: '', note: 'House not booked yet' };
  if ((d.wishlist || []).length) d.lessons = [...(d.lessons || [])];
  d.wishlist = [];
  S.draft = d; S.dirty = true; draw();
  toast(`${y} draft ready: check it, then Save`);
}

// a member claims an open supply / meal, or sends an idea
async function sendIdea(kind, body, ref = null) {
  const { data, error } = await sb.from('trip_ideas').insert({ year: S.year, kind, body, ref }).select('id, member_key, kind, ref, body, status, reply, created_at').single();
  if (error) { toast('Couldn’t send: ' + error.message); return false; }
  S.ideas.unshift(data); return true;
}
// an editor takes an idea: a claim fills the plan (who brings / cooks), then it's marked Added
async function answer(id, yes) {
  const i = S.ideas.find((x) => x.id === id);
  if (!i) return;
  if (yes && i.ref) {
    const d = structuredClone(S.doc), nm = nameOf(d, i.member_key), [t, rid] = i.ref.split(':');
    if (t === 'supply') { const s = (d.supplies || []).find((x) => x.id === rid); if (s) { s.who = nm; s.status = 'bringing'; } }
    if (t === 'meal') for (const dd of d.days || []) { const s = (dd.slots || []).find((x) => x.id === rid); if (s) s.who = s.who ? `${s.who}, ${nm}` : nm; }
    const { data, error } = await sb.from('trip_plans').upsert({ year: S.year, doc: d }).select('updated_at').single();
    if (error) { toast('Couldn’t save: ' + error.message); return; }
    S.doc = d; S.stamp = data.updated_at;
  }
  const { error } = await sb.from('trip_ideas').update({ status: yes ? 'yes' : 'no' }).eq('id', id);
  if (error) { toast('Couldn’t save: ' + error.message); return; }
  i.status = yes ? 'yes' : 'no';
  draw(); toast(yes ? (i.ref ? `${nameOf(S.doc, i.member_key)} has it` : 'Added') : 'Passed');
}

// ---------- events ----------
root.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t || !root.contains(t)) {
    if (!e.target.closest('.dw-pop')) root.querySelectorAll('.dw-pop').forEach((p) => { p.hidden = true; p.previousElementSibling?.setAttribute('aria-expanded', 'false'); });
    return;
  }
  if (t.dataset.t) {
    if (S.tab === t.dataset.t) return;
    S.tab = t.dataset.t; history.replaceState(null, '', S.tab === 'draft' ? location.pathname + location.search : '#' + S.tab); draw(); return;
  }
  if (t.id === 'dwEdit') { S.draft = structuredClone(S.doc); S.draft.dues = { amount: duesAmt(S.doc), payLink: '', ...(S.draft.dues || {}) }; S.draft.draftOrder = S.draft.draftOrder || []; S.edit = true; S.dirty = false; S.warn = false; draw(); return; }
  if (t.dataset.info) {
    const p = $('#pop-' + t.dataset.info), open = p.hidden;
    root.querySelectorAll('.dw-pop').forEach((x) => { x.hidden = true; });
    p.hidden = !open; t.setAttribute('aria-expanded', String(open)); return;
  }
  if (t.dataset.k) { t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t)); slide(t.parentElement); return; }
  if (t.id === 'dwSend') {
    const ta = $('#dwIdea'), body = ta.value.trim();
    if (!body) { ta.focus(); return; }
    const kind = root.querySelector('#dwKinds button.on')?.dataset.k || 'idea';
    t.disabled = true;
    if (await sendIdea(kind, body)) { draw(); toast('Sent to Coyne + Schilling'); } else t.disabled = false;
    return;
  }
  if (t.dataset.claim) {
    t.disabled = true;
    const ref = t.dataset.claim, label = t.dataset.label;
    if (await sendIdea(ref.startsWith('meal') ? 'cook' : 'bring', ref.startsWith('meal') ? `I’ll take ${label}` : `I’ll bring the ${label.toLowerCase()}`, ref)) { draw(); toast('Sent. Coyne or Schilling will lock it in'); }
    else t.disabled = false;
    return;
  }
  if (t.dataset.size) {
    const size = t.dataset.size; t.disabled = true;
    const { error } = await sb.from('trip_shirts').upsert({ year: S.year, member_key: S.me.key, size, updated_at: new Date().toISOString() });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.shirts = [...S.shirts.filter((r) => r.member_key !== S.me.key), { member_key: S.me.key, size }]; draw(); toast(`Got it: ${size}`);
    return;
  }
  if (t.dataset.dues) {
    const a = t.dataset.dues; t.disabled = true;
    const { error } = a === 'claim' ? await sb.rpc('dues_claim', { y: S.year }) : a === 'unclaim' ? await sb.rpc('dues_unclaim', { y: S.year })
      : await sb.rpc('dues_confirm', { y: S.year, who: t.dataset.k, paid: a === 'confirm' });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadDues(); draw();
    toast(a === 'claim' ? 'Sent. The commish will confirm it' : a === 'confirm' ? `${cap(NAMES()[t.dataset.k] || '')} is paid` : 'Done');
    return;
  }
  if (t.dataset.yes) { t.disabled = true; await answer(t.dataset.yes, true); return; }
  if (t.dataset.no) { t.disabled = true; await answer(t.dataset.no, false); return; }
  if (t.dataset.rm) {
    const id = t.dataset.rm;
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.classList.add('sure'); t.setAttribute('aria-label', 'Tap again to delete'); setTimeout(() => { t.dataset.sure = ''; t.classList.remove('sure'); }, 2500); return; }
    const { error } = await sb.from('trip_ideas').delete().eq('id', id);
    if (error) { toast('Couldn’t delete: ' + error.message); return; }
    S.ideas = S.ideas.filter((x) => x.id !== id); draw(); return;
  }
  // edit mode
  if (t.dataset.add) { const p = t.dataset.add; const l = get(S.draft, p) || (set(S.draft, p, []), get(S.draft, p)); l.push(tmpl(p)); S.dirty = true; draw(); return; }
  if (t.dataset.del) { const ks = t.dataset.del.split('.'); const i = +ks.pop(); get(S.draft, ks.join('.')).splice(i, 1); S.dirty = true; draw(); return; }
  if (t.dataset.up) { const ks = t.dataset.up.split('.'); const i = +ks.pop(); const l = get(S.draft, ks.join('.')); if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; S.dirty = true; draw(); return; }
  if (t.dataset.fill === 'order') { S.draft.draftOrder = Object.keys(NAMES()).sort(); S.dirty = true; draw(); return; }
  if (t.dataset.bar === 'save') { save(false); return; }
  if (t.dataset.bar === 'force') { S.warn = false; save(true); return; }
  if (t.dataset.bar === 'reload') { S.warn = false; S.edit = false; await loadYear(S.year); draw(); toast('Loaded the latest'); return; }
  if (t.dataset.bar === 'cancel') { S.edit = false; S.dirty = false; S.warn = false; draw(); return; }
  if (t.dataset.bar === 'next') { startNext(); return; }
});
root.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset?.p || !S.edit) return;
  let v = el.value;
  if (el.dataset.ty === 'number') v = v === '' ? 0 : +v;
  if (el.dataset.ty === 'checkbox') v = el.checked;
  set(S.draft, el.dataset.p, v);
  if (!S.dirty) { S.dirty = true; bar(); }
});
root.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'dwYear') { view.innerHTML = '<div class="dw-empty">Loading…</div>'; await loadYear(+el.value); draw(); return; }
  if (el.tagName === 'SELECT' && el.dataset.p && S.edit) { set(S.draft, el.dataset.p, el.value); S.dirty = true; if (/\.auto$/.test(el.dataset.p)) draw(); else bar(); }
});
addEventListener('beforeunload', (e) => { if (S.edit && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('resize', () => { slide($('#dwTabs'), true); slide($('#dwKinds'), true); });

// ---------- start ----------
(async () => {
  const h = location.hash.slice(1);
  if (TABS.includes(h)) S.tab = h;
  try {
    S.me = await currentMember();
    if (!S.me) {
      view.innerHTML = `<div class="dw-card dw-out"><h2 class="dw-d">Members only</h2><p>The house, the meals and the money live here. Log in to see the trip.</p><a class="dw-btn dw-d" href="${BASE}/login/">Log in</a></div>`;
      return;
    }
    const [{ data: ed }, { data: ys }] = await Promise.all([
      sb.rpc('is_trip_editor'),
      sb.from('trip_plans').select('year').order('year', { ascending: false }),
    ]);
    S.editor = !!ed;
    S.years = (ys || []).map((r) => r.year);
    const want = +new URLSearchParams(location.search).get('year');
    const y = S.years.includes(want) ? want : S.years[0];
    $('#dwCtl').hidden = false;
    if (!y) {
      S.year = new Date().getFullYear() + (new Date().getMonth() > 7 ? 1 : 0);
      S.doc = { year: S.year, people: [], days: [], supplies: [], money: { costs: [] } };
      if (!S.editor) { view.innerHTML = '<div class="dw-empty">No trip planned yet.</div>'; $('#dwCtl').hidden = true; return; }
    } else await loadYear(y);
    draw();
  } catch (e) {
    view.innerHTML = `<div class="dw-empty">Couldn’t load the trip. ${esc(e.message || '')}</div>`;
  }
})();
