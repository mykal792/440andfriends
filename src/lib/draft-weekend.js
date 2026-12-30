// Draft Weekend page (src/pages/draft/weekend.astro): the in-person draft. Three tabs (sliding switch):
// THE DRAFT (big ticking countdown to draft night; the draft order with each team's league dues on the right: Pay on
// PayPal + "I paid", the commish confirms with the date; T-shirt sizes with a Submit), THE WEEKEND (countdown to the house
// opening, the house + map, who's coming, the schedule by day, bring your own, supplies, notes) and MONEY (the trip's cost
// split). Reads the year's plan (Supabase trip_plans.doc), league_dues, trip_shirts and trip_claims (migration 035).
// Members only. Trip editors (is_trip_editor(): Schilling, Coyne, the commish) get an Edit button that turns the open tab
// into a form; Save writes the whole plan back. Editors tick "Up for grabs" on a meal or supply; members take one with a tap.
import './grow-box.js';
import { sb, currentMember } from './supabase.js';
import { I_MARK } from './info-mark.js';
import { clockHtml, parts, setClock } from './flip-clock.js';
import { TRIP } from '../data/league.js';
import { mentionsOn, atText } from './mentions.js';
mentionsOn('[data-hcin]');   // @name in a house comment bells that member (migration 046)

const root = document.getElementById('dw');
const BASE = root.dataset.base;
const HAS_AV = new Set(JSON.parse(root.dataset.avatars || '[]'));
const $ = (s) => root.querySelector(s);
const view = $('#dwView');
const TABS = ['draft', 'weekend', 'money'];
// the commish gets a little crown by his name (he plans the whole thing; nothing on him to bring)
const COMMISH = root.dataset.commish || '';
const CROWN = '<svg class="dw-crown" viewBox="0 0 24 18" role="img" aria-label="Commish"><title>Commish</title><path d="M2.5 5.5 7.5 10 12 2.5 16.5 10l5-4.5-2 10h-15Z" fill="#f6c835" stroke="#333333" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="11.5" r="1.4" fill="#333333"/></svg>';
const crown = (k) => k && k === COMMISH ? CROWN : '';
const S = { houses: [], hvotes: [], hcomm: [], hAdd: false, hEdit: null, hUp: false, hOpen: {}, hPrev: null, shirts: [], dues: [], claims: [], rsvp: [], guests: [], folds: {}, guestAdd: false, bring: [], bringEdit: false, size: '', tab: 'draft', me: null, editor: false, years: [], year: null, doc: null, stamp: null, by: null, edit: false, draft: null, dirty: false, warn: false, busy: false };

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
// the shared supplies cost = only what the buyer buys and splits (his list, status 'packed'); things a guy takes himself aren't split
const supplyTotal = (d) => (d.supplies || []).filter((s) => s.status === 'packed').reduce((a, s) => a + (+s.cost || 0), 0);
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
const draftDate = (d) => at(d.draftAt);
const at = (iso) => { if (!iso) return null; const [a, b = '00:00'] = iso.split('T'); const [y, m, dd] = a.split('-').map(Number); const [h, mi] = b.split(':').map(Number); return y ? new Date(y, m - 1, dd, h || 0, mi || 0) : null; };
const arriveDate = (d) => at(d.arriveAt) || (d.start ? at(d.start + 'T15:00') : null);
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
// members show by their league name (the sheet's nicknames, Panty / Spanier, are Anthony / Graham); guests keep the typed name
const pname = (p) => (p.key && NAMES()[p.key] ? cap(NAMES()[p.key]) : p.name || '');
const nameOf = (d, key) => (NAMES()[key] ? cap(NAMES()[key]) : personFor(d, key)?.name || cap(key));

// ---------- small pieces ----------
const info = (id, text) => `<button class="dw-i" data-info="${id}" aria-label="How it works" aria-expanded="false">${I_MARK}</button><div class="dw-pop" id="pop-${id}" hidden>${text}</div>`;
const h2 = (t, extra = '') => `<div class="dw-h"><h2 class="dw-d">${t}</h2>${extra}</div>`;
// "Up for grabs": one tap takes it (trip_claims, one taker each); the taker or an editor can let it go
const claimOf = (ref) => S.claims.find((c) => c.ref === ref);
function grab(ref, verb, bare) {
  const c = claimOf(ref);
  if (c) {
    const mine = c.member_key === S.me?.key;
    return `<div class="dw-who">${face(c.member_key, nameOf(S.doc, c.member_key), 'xs')}<span>${mine ? 'You’ve got it' : `${esc(nameOf(S.doc, c.member_key))} has it`}</span>${mine || S.editor ? `<button class="dw-lnk" data-unclaim="${esc(ref)}">${mine ? 'Drop it' : 'Clear'}</button>` : ''}</div>`;
  }
  return `<div class="dw-grab">${bare ? '' : '<span class="dw-tag new">Up for grabs</span>'}<button class="dw-btn dw-d sm" data-claim="${esc(ref)}">I’ll ${verb}</button></div>`;
}

// ---------- the big countdown (draft night / the house opening) ----------
// Drawn once; tick() only rewrites the four numbers each second. Stand-alone on purpose: the home page can show it in the
// off-season later (owner's plan: home page stages in-season > playoffs > champion > off-season with the draft countdown).
// kicker ("The draft"), then the date + time big (owner: people forget the date), the flip clock, then a small line
const bigWhen = (t) => t ? t.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ' · ' + t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
// the owner's laptop + cans (the page lockup's art), its draft-board bars filling in one by one like picks coming in
let ART = '';
function laptopArt() {
  if (ART) return ART;
  const t = root.querySelector('#dwArt'); if (!t) return '';
  const svg = t.querySelector('svg')?.cloneNode(true); if (!svg) return '';
  [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('height') === '5.59').forEach((r, i) => { r.classList.add('dw-pick'); r.style.setProperty('--i', i); });
  return (ART = svg.outerHTML);
}
function clock(target, kicker, sub, live, until, art) {
  if (!target) return `<div class="dw-card dw-clock"><div class="dw-cl dw-d">${esc(kicker)}</div><div class="dw-soon dw-d">Date to come</div></div>`;
  const time = esc(target.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
  const date = esc(target.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));
  const top = art ? `<div class="dw-hrow"><div class="dw-hart" aria-hidden="true">${laptopArt()}</div>
      <div class="dw-htx"><span class="dw-kick dw-d">${esc(kicker)}</span><div class="dw-when dw-d"><span class="dw-wd">${esc(target.toLocaleDateString('en-US', { weekday: 'long' }))}<i>,</i> </span><span class="dw-md">${esc(target.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }))}</span></div><div class="dw-hsub">${time}${sub ? ` • ${sub}` : ''}</div></div></div>`
    : `<div class="dw-cl dw-d">${esc(kicker)}</div>
    <div class="dw-when dw-d">${date}<span class="dw-wt"><i> · </i>${time}</span></div>`;
  return `<div class="dw-card dw-clock${art ? ' dw-hero2' : ''}" data-at="${+target}" data-until="${+(until || target) + 6 * 36e5}" data-live="${esc(live)}">
    ${top}
    <div class="dw-units">${clockHtml(parts(+target - Date.now()))}</div>
    <div class="dw-now dw-d" hidden></div>
    ${sub && !art ? `<div class="dw-csub">${sub}</div>` : ''}
  </div>`;
}
// phones: the hero follows the owner's Header.svg in its own units; a line longer than the mock's room
// (a long house name, SEPTEMBER, WEDNESDAY) shrinks to fit instead of running into the cans
const PHONE = matchMedia('(max-width:700px)');
function fitHero() {
  const row = root.querySelector('.dw-hero2 .dw-hrow'); if (!row) return;
  const u = row.clientWidth / 181.19;
  [['.dw-hsub', 82.5, 4.4], ['.dw-md', 94, 9], ['.dw-wd', 98, 9]].forEach(([sel, room, min]) => {
    const el = row.querySelector(sel); if (!el) return;
    el.style.fontSize = '';
    if (!PHONE.matches) return;
    const w = el.scrollWidth, max = room * u;
    if (w > max) el.style.fontSize = Math.max(min * u, parseFloat(getComputedStyle(el).fontSize) * max / w) + 'px';
  });
}
addEventListener('resize', fitHero);
document.fonts?.ready.then(fitHero);
function tick() {
  root.querySelectorAll('.dw-clock[data-at]').forEach((c) => {
    const ms = +c.dataset.at - Date.now();
    const units = c.querySelector('.dw-units'), now = c.querySelector('.dw-now');
    if (ms <= 0) { units.hidden = true; now.hidden = false; now.textContent = Date.now() < +c.dataset.until ? c.dataset.live : 'See you next year'; return; }
    setClock(units.firstElementChild, ms);
  });
}
setInterval(tick, 1000);

// ---------- THE DRAFT: countdown, then the draft order with each team's dues on the right, then T-shirt sizes ----------
function payHref(d) {
  const l = String(d.dues?.payLink || '').trim();
  if (!l) return '';
  const u = /^https?:\/\//i.test(l) ? l : 'https://' + l;
  // a bare paypal.me link gets the amount on the end, so PayPal opens with it filled in
  return /paypal\.me\/[^/]+\/?$/i.test(u) && duesAmt(d) ? u.replace(/\/?$/, '/' + duesAmt(d)) : u;
}
const duesRow = (k) => S.dues.find((r) => r.member_key === k) || {};
function dueCell(d, k) {
  const r = duesRow(k), me = S.me?.key === k, boss = S.me?.is_commish;
  if (r.confirmed_at) return `<span class="dw-tag ok">${CHECK}Paid ${esc(shortDate(r.confirmed_at))}</span>${boss ? `<button class="dw-lnk" data-dues="unconfirm" data-k="${k}">Undo</button>` : ''}`;
  if (r.claimed_at) return `<span class="dw-tag part">${me ? 'Waiting on commish' : 'Says paid'}</span>${me ? `<button class="dw-lnk" data-dues="unclaim">Undo</button>` : ''}${boss ? `<button class="dw-btn dw-d sm" data-dues="confirm" data-k="${k}">Confirm</button>` : ''}`;
  if (me) {
    const href = payHref(d);
    return `${href ? `<a class="dw-btn dw-d sm" href="${esc(href)}" target="_blank" rel="noopener">Pay ${money(duesAmt(d))}</a>` : `<span class="dw-btn dw-d sm off" aria-disabled="true" title="PayPal link coming">Pay ${money(duesAmt(d))}</span>`}<button class="dw-btn dw-d sm ghost" data-dues="claim">I paid</button>${boss ? `<button class="dw-lnk" data-dues="confirm" data-k="${k}">Mark paid</button>` : ''}`;
  }
  return `<span class="dw-tag due">Not yet</span>${boss ? `<button class="dw-lnk" data-dues="confirm" data-k="${k}">Mark paid</button>` : ''}`;
}
function orderCard(d) {
  // the order + dues wait until an editor opens them (Edit > The draft), e.g. in March once the order is set
  if (!d.orderOpen) return `<div class="dw-card dw-order dw-later">
    <div class="dw-h"><h2 class="dw-d">${I_ORDER}Draft order</h2><span class="dw-tag part">Set in March</span></div>
    <p>The ${esc(d.year || '')} order and dues show up here once the order is set.</p>
  </div>`;
  const keys = Object.keys(NAMES());
  const order = (d.draftOrder || []).filter((k) => keys.includes(k));
  const list = order.length ? [...order, ...keys.filter((k) => !order.includes(k))] : [...keys].sort((a, b) => cap(NAMES()[a]).localeCompare(cap(NAMES()[b])));
  const paidN = keys.filter((k) => duesRow(k).confirmed_at).length;
  const half = Math.ceil(list.length / 2);
  return `<div class="dw-card dw-order">
    <div class="dw-h"><h2 class="dw-d">${I_ORDER}Draft order</h2>${info('dues', `<ul><li>Dues are ${money(duesAmt(d))}. Tap Pay to send it to the commish on PayPal.</li><li>Then tap I paid. The commish gets a notice.</li><li>Once the commish sees the money, you show as paid, with the date.</li></ul>`)}
      <span class="dw-dsum"><span>Dues ${money(duesAmt(d))}</span><b>${paidN} of ${keys.length} paid</b></span></div>
    ${order.length ? '' : '<p class="dw-hint dw-ohint">Order to come. A to Z for now.</p>'}
    <ol class="dw-ol" style="--half:${half}">${list.map((k, i) => `<li class="${S.me?.key === k ? 'me' : ''}${duesRow(k).confirmed_at ? ' paid' : ''}">
      <span class="rk dw-d">${order.length && i < order.length ? i + 1 : '–'}</span>${face(k, NAMES()[k] || k, 's')}<b class="dw-on">${esc(cap(NAMES()[k] || k))}${crown(k)}</b>
      <span class="dw-due">${dueCell(d, k)}</span></li>`).join('')}</ol>
  </div>`;
}
const SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
function shirtsCard() {
  const keys = Object.keys(NAMES()), me = S.me?.key;
  const sz = (k) => S.shirts.find((r) => r.member_key === k)?.size || '';
  const saved = sz(me), cur = S.size || saved;
  const nm = (k) => esc(cap(NAMES()[k]));
  const pick = me && keys.includes(me) ? `<div class="dw-you dw-shirtme"><span class="dw-k">Your size</span>
    <div class="dw-sizes">${SIZES.map((z) => `<button class="dw-size${cur === z ? ' on' : ''}" data-size="${z}">${z}</button>`).join('')}</div>
    ${cur && cur === saved ? `<span class="dw-saved">${CHECK}Saved</span>` : `<button class="dw-btn dw-d" data-shirt="save"${cur ? '' : ' disabled'}>Submit</button>`}</div>` : '';
  const by = SIZES.map((z) => [z, keys.filter((k) => sz(k) === z)]).filter(([, l]) => l.length);
  const missing = keys.filter((k) => !sz(k));
  return `<div class="dw-card dw-shirts">
    ${h2(I_SHIRT + 'T-shirt sizes', `<span class="dw-n">${keys.length - missing.length} of ${keys.length}</span>`)}
    ${pick}
    <div class="dw-szl">${by.map(([z, l]) => `<div class="dw-szb"><b class="dw-d">${z}</b><span class="dw-szn">${l.map(nm).join(', ')}</span></div>`).join('')}
      ${missing.length ? `<div class="dw-szb none"><b class="dw-d">?</b><span class="dw-szn">${missing.map(nm).join(', ')}</span></div>` : ''}</div>
  </div>`;
}
// quick hits under the countdown: WHERE (taps through to The Weekend) and YOU (coming? your list, your share)
const go = (tab, label, hash = '') => `<button class="dw-go dw-d" data-t="${tab}"${hash ? ` data-jump="${hash}"` : ''}>${label}${ARROW}</button>`;
function whereCard(d) {
  const h = d.house || {};
  const g = h.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.address)}` : '';
  const arrive = arriveDate(d);
  return `<div class="dw-card dw-qh dw-where">
    ${h2(HOUSE + 'Where')}
    <p class="dw-qbig dw-d">${esc(h.name || 'House to come')}</p>
    ${h.address ? `<p class="dw-addr">${esc(h.address)}</p>` : `<p class="dw-addr dw-mute">${esc(h.note || 'Not booked yet')}</p>`}
    <div class="dw-qio"><span><b>${esc(datesText(d))}</b></span>${arrive ? `<span>Doors open ${esc(arrive.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))}</span>` : ''}</div>
    <div class="dw-qact">${g ? `<a class="dw-btn dw-d sm ghost" href="${g}" target="_blank" rel="noopener">Directions</a>` : ''}${go('weekend', 'The weekend')}</div>
  </div>`;
}
function youCard(d) {
  const me = S.me?.key, keys = Object.keys(NAMES());
  if (!me || !keys.includes(me)) return '';
  const r = rsvpOf(me);
  const { folks, items } = bringCtx(d);
  const f = folks.find((x) => x.id === me);
  const list = f ? items(f) : [];
  const plain = (t) => t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const p = personFor(d, me), per = perGuy(d), pd = +p?.paid || 0;
  const coming = r ? `<span class="dw-tag ${r.going ? 'ok' : 'due'}">${r.going ? CHECK + 'You’re in' : 'You’re out'}</span><button class="dw-lnk" data-rsvp="${me}" data-go="${r.going ? 0 : 1}">${r.going ? 'Can’t make it?' : 'I’m in after all'}</button>`
    : `<button class="dw-btn dw-d sm" data-rsvp="${me}" data-go="1">I’m in</button><button class="dw-btn dw-d sm ghost" data-rsvp="${me}" data-go="0">Can’t make it</button>`;
  const share = !per ? '<span class="dw-mute">Not set yet</span>' : pd >= per ? `<span class="dw-tag ok">${CHECK}Paid</span>` : `<b>${money(per - pd)}</b><span class="dw-mute">${pd ? 'left' : 'to ' + esc(d.money?.payTo || 'Coyne')}</span>`;
  return `<div class="dw-card dw-qh dw-you2">
    ${h2(face(me, NAMES()[me], 'xs') + 'You')}
    <div class="dw-ql"><span class="dw-k">Coming?</span><div class="dw-qv">${coming}</div></div>
    <div class="dw-ql"><span class="dw-k">Bringing</span><div class="dw-qv">${list.length ? `<span class="dw-qtx">${esc(list.slice(0, 2).map((i) => plain(i.t)).join(', '))}${list.length > 2 ? ` + ${list.length - 2} more` : ''}</span>` : '<span class="dw-mute">Nothing yet</span>'}${go('weekend', list.length ? 'Your list' : 'Grab something', 'bring')}</div></div>
    <div class="dw-ql"><span class="dw-k">Your share</span><div class="dw-qv">${share}${go('money', 'Money')}</div></div>
  </div>`;
}
function draftTab(d) {
  const h = d.house || {};
  const where = h.name || (h.address ? h.address.split(',').slice(-2).join(',').trim() : '');
  return clock(draftDate(d), `The ${d.year || ''} draft`, where ? esc(where) : '', 'It’s draft night', draftDate(d), true)
    + `<div class="dw-qrow">${whereCard(d)}${youCard(d)}</div>`
    + orderCard(d) + shirtsCard();
}

// ---------- THE WEEKEND: countdown, the house + map, who's coming, the schedule, bring your own, supplies, notes ----------
function houseCard(d) {
  const h = d.house || {};
  const q = encodeURIComponent(h.address || '');
  const g = h.address ? `https://www.google.com/maps/search/?api=1&query=${q}` : '';
  const a = h.address ? `https://maps.apple.com/?q=${q}` : '';
  return `<div class="dw-card dw-house">
    <div class="dw-hi">
      ${h2(HOUSE + 'The house')}
      ${h.name ? `<p class="dw-hn">${esc(h.name)}</p>` : ''}
      ${h.address ? `<p class="dw-addr">${esc(h.address)}</p>` : `<p class="dw-addr dw-mute">${esc(h.note || 'House not booked yet')}</p>`}
      ${(g || h.link) ? `<div class="dw-links">${g ? `<a class="dw-pill" href="${g}" target="_blank" rel="noopener">Google Maps</a><a class="dw-pill" href="${a}" target="_blank" rel="noopener">Apple Maps</a>` : ''}${h.link ? `<a class="dw-pill" href="${esc(h.link)}" target="_blank" rel="noopener">Listing</a>` : ''}</div>` : ''}
      <div class="dw-io">
        <div><span class="dw-k">Dates</span><b>${esc(datesText(d))}</b></div>
        ${draftDate(d) ? `<div><span class="dw-k">The draft</span><b>${esc(draftWhen(d))}</b></div>` : ''}
        <div><span class="dw-k">Check in</span><b>${esc(h.checkin || 'TBD')}</b></div>
        <div><span class="dw-k">Check out</span><b>${esc(h.checkout || 'TBD')}</b></div>
        ${h.bedrooms ? `<div><span class="dw-k">Beds</span><b>${esc(h.bedrooms)}</b></div>` : ''}
      </div>
      ${h.address && h.note ? `<p class="dw-note">${esc(h.note)}</p>` : ''}
    </div>
    ${h.address ? `<div class="dw-map"><iframe title="Map to the house" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${q}&z=13&output=embed"></iframe></div>` : ''}
  </div>`;
}
const HOUSE = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 21v-5.5h4V21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="11" r="1.5" fill="#8aebc1"/></svg>';
const I_PEOPLE = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="17" cy="9" r="2.6" fill="#8aebc1"/><path d="M16.5 14.2c2.7.2 4.5 2.4 4.5 5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const I_SHIRT = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3.5 3 6.5l2 4.5 2.5-1V20.5h9V10l2.5 1 2-4.5-5.5-3c-.6 1.7-1.9 2.6-3.5 2.6S9.1 5.2 8.5 3.5Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="13" r="1.6" fill="#8aebc1"/></svg>';
const I_ORDER = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="6" r="1.8" fill="#8aebc1"/><path d="M10 6h10M10 12h10M10 18h10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="5" cy="18" r="1.5" fill="currentColor"/></svg>';
const I_TAG = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.3" cy="8.3" r="1.8" fill="#8aebc1"/></svg>';
const I_LIST = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7.8 9l1.4 1.4 2.4-2.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke="#2eb57b"/><path d="M13.5 9.2H17M8 15h9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const I_COOLER = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 12.5h18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 8V5.5h6V8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="10" y="14.5" width="4" height="2.4" rx="1.2" fill="#8aebc1"/></svg>';
const I_NOTE = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5h10l4 4v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 11h8M8 15h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15" cy="7" r="1.5" fill="#8aebc1"/></svg>';
const I_CASH = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" fill="#8aebc1"/><path d="M6 9.5v5M18 9.5v5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const I_CART = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.5l2.2 11h10.6l2-8H7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="19" r="1.6" fill="currentColor"/><circle cx="17" cy="19" r="1.6" fill="#8aebc1"/></svg>';
const CAL = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3 10h18" stroke="currentColor" stroke-width="2.2"/><path d="M8 3v4M16 3v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="8.5" cy="14.5" r="1.4" fill="#8aebc1"/><circle cx="12" cy="14.5" r="1.4" fill="currentColor"/><circle cx="15.5" cy="14.5" r="1.4" fill="currentColor"/></svg>';
const BOX = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M3.5 8 12 12.5 20.5 8M12 12.5v8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
const BAG = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="14.5" r="1.6" fill="#8aebc1"/></svg>';
function weekendTab(d) {
  const arrive = arriveDate(d);
  const crew = crewCard(d);
  const days = (d.days || []).map((dd) => `<div class="dw-card dw-day">
    ${h2(esc(dd.day))}
    <ol class="dw-slots">${(dd.slots || []).map((s) => {
      const f = namedIn(d, s.who);
      const ref = 'meal:' + s.id, taken = s.open && claimOf(ref);
      return `<li class="dw-slot${s.open && !s.who && !taken ? ' open' : ''}">
        <span class="dw-time">${esc(s.time || '')}</span>
        <div class="dw-sb"><b class="dw-st">${esc(s.title)}</b>${s.text ? `<p>${esc(s.text)}</p>` : ''}
          ${s.who ? `<div class="dw-who">${f.length ? `<span class="dw-faces">${f.slice(0, 4).map((p) => face(p.key, pname(p), 'xs')).join('')}</span>` : ''}<span>${esc(s.who)}</span></div>`
            : s.open ? grab(ref, 'take it') : ''}
        </div></li>`;
    }).join('')}</ol>
  </div>`).join('');
  const yr = (d.year || 0) - 1;
  const notes = [['lessons', `From ${yr}`], ['wishlist', `For ${d.year || ''}`], ['foodMath', 'Food math']].filter(([k]) => (d[k] || []).length);
  const notesCard = notes.length ? `<div class="dw-card dw-notes"><div class="dw-ng">${notes.map(([k, t]) => `<div>${h2(t)}<ul class="dw-bul">${d[k].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div></div>` : '';
  const head = (t, ico = '') => `<h3 class="dw-sh dw-d">${ico}${t}</h3>`;
  // one countdown everywhere (owner): the draft itself, not the house opening
  return clock(draftDate(d), `The ${d.year || ''} draft`, esc(datesText(d)), 'It’s draft night', draftDate(d))
    + houseCard(d) + housesSection(d) + crew
    + `<span id="dw-bring" class="dw-anchor"></span>` + head('Who’s bringing what', BAG) + bringSection(d)
    + head('Schedule', CAL) + days
    + (notesCard ? head('Notes', I_NOTE) + notesCard : '');
}

// ---------- HOUSES TO CONSIDER (owner): members post Airbnb / VRBO links for next year's house (trip_houses, migration 045),
// each card says where it's from + who posted it; ONE vote per member a year (trip_house_votes; tap another house to move
// it, tap yours again to take it back) and a short comment thread per house (trip_house_comments). Editors close the vote
// and mark the pick (plan doc: houses = { closed, pick }). Previews (photo, title) come from the Edge Function link-card
// when it's deployed; without it the card shows what the poster typed.
const I_KEY = '<svg class="dw-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="2.6" fill="#8aebc1"/></svg>';
const I_TALK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.5h10a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 13 11.5H8l-3.5 2.5v-2.5H3A1.5 1.5 0 0 1 1.5 10V5A1.5 1.5 0 0 1 3 3.5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const I_UP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 7.5h2.5V14H2Z" fill="currentColor"/><path d="M6 14h5.6a1.6 1.6 0 0 0 1.55-1.2l1.1-4.3A1.5 1.5 0 0 0 12.8 6.6H9.6l.5-2.6A1.5 1.5 0 0 0 7.5 3L6 7.2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const SRC = { airbnb: 'Airbnb', vrbo: 'Vrbo', link: 'Link' };
const srcOf = (url) => { try { const h = new URL(url).hostname; return /airbnb|abnb/i.test(h) ? 'airbnb' : /vrbo|homeaway/i.test(h) ? 'vrbo' : 'link'; } catch (_) { return 'link'; } };
// a price typed as a number ("3751", "3751.5", "$3,751 for 3 nights") always shows as dollars with commas
function fmtPrice(v) {
  const t = String(v || '').trim(); if (!t) return '';
  const m = t.match(/^\$?\s*(\d[\d,]*(?:\.\d+)?)(.*)$/); if (!m) return t;
  const n = +m[1].replace(/,/g, ''); if (!Number.isFinite(n)) return t;
  return money(n) + m[2].replace(/^\s*/, m[2].trim() ? ' ' : '');
}
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
const hVotes = (id) => S.hvotes.filter((v) => v.house_id === id);
const myVote = () => S.hvotes.find((v) => v.member_key === S.me?.key);
const hTalk = (id) => S.hcomm.filter((c) => c.house_id === id);
const ago = (ts) => { const m = (Date.now() - new Date(ts)) / 6e4; return m < 1 ? 'now' : m < 60 ? Math.round(m) + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : shortDate(ts); };
function housesSection(d) {
  const hs = d.houses || {}, closed = !!hs.closed, list = S.houses;
  const top = Math.max(0, ...list.map((h) => hVotes(h.id).length));
  const leaders = list.filter((h) => top && hVotes(h.id).length === top);
  const mine = myVote();
  const sub = closed ? (hs.pick ? 'Voting’s closed. The pick is marked.' : 'Voting’s closed.')
    : list.length ? `Everyone gets one vote. ${mine ? 'Tap another house to move yours.' : 'Tap Vote on the one you want.'}` : 'Found a place? Paste the Airbnb or Vrbo link here so it doesn’t get lost in the group chat.';
  const ctl = S.editor && list.length ? `<button class="dw-lnk" data-hclose>${closed ? 'Reopen voting' : 'Close voting'}</button>` : '';
  const cards = list.map((h) => S.hEdit === h.id ? `<div class="dw-hedit">${houseForm()}</div>` : houseOption(h, { closed, pick: hs.pick === h.id, lead: !closed && leaders.length === 1 && leaders[0].id === h.id, mine: mine?.house_id === h.id })).join('');
  return `<span id="dw-houses" class="dw-anchor"></span><div class="dw-card dw-houses${closed ? ' closed' : ''}">
    ${h2(I_KEY + 'Houses to consider', ctl)}
    <p class="dw-hint dw-gh">${esc(sub)}</p>
    ${list.length ? `<div class="dw-hl">${cards}</div>` : ''}
    ${S.hAdd && !S.hEdit ? houseForm() : `<button class="dw-btn dw-d sm dw-hadd" data-hadd>${PLUS}Post a house</button>`}
  </div>`;
}
function houseOption(h, o) {
  const vs = hVotes(h.id), talk = hTalk(h.id), open = !!S.hOpen[h.id];
  const canEdit = S.editor || h.added_by === S.me?.key;
  const facts = [h.place, h.sleeps, fmtPrice(h.price)].filter(Boolean).map(esc).join('<i>·</i>');
  const tag = o.pick ? '<span class="dw-tag dw-hpick">The pick</span>' : o.lead ? '<span class="dw-tag ok">Leading</span>' : '';
  const vote = o.closed ? `<span class="dw-hv-n">${vs.length} vote${vs.length === 1 ? '' : 's'}</span>`
    : `<button class="dw-hvote${o.mine ? ' on' : ''}" data-hvote="${h.id}" aria-pressed="${o.mine}">${I_UP}<span>${o.mine ? 'Your vote' : 'Vote'}</span>${vs.length ? `<b>${vs.length}</b>` : ''}</button>`;
  return `<article id="house-${h.id}" class="dw-ho${o.pick ? ' pick' : ''}${o.closed && !o.pick ? ' dim' : ''}">
    <a class="dw-hph${h.image ? '' : ' none'}" href="${esc(h.url)}" target="_blank" rel="noopener">
      ${h.image ? `<img src="${esc(h.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : HOUSE}
      <span class="dw-hsrc ${h.source}">${SRC[h.source] || 'Link'}</span>${h.region ? `<span class="dw-hreg">${esc(h.region)}</span>` : ''}${tag ? `<span class="dw-htag">${tag}</span>` : ''}
    </a>
    <div class="dw-hb">
      <a class="dw-ht" href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.title || `${SRC[h.source] === 'Link' ? hostOf(h.url) : SRC[h.source] + ' listing'}`)}</a>
      ${facts ? `<p class="dw-hf">${facts}</p>` : ''}
      ${h.note ? `<p class="dw-hn2">${esc(h.note)}</p>` : ''}
      <div class="dw-hby">${face(h.added_by, nameOf(S.doc, h.added_by), 'xs')}<span>${esc(nameOf(S.doc, h.added_by))} · ${esc(shortDate(h.created_at))}</span>
        ${canEdit ? `<span class="dw-hed"><button class="dw-lnk" data-hedit="${h.id}">Edit</button><button class="dw-lnk" data-hdel="${h.id}">Remove</button></span>` : ''}</div>
      <div class="dw-hact">${vote}
        ${vs.length ? `<span class="dw-faces">${vs.slice(0, 6).map((v) => face(v.member_key, nameOf(S.doc, v.member_key), 'xs')).join('')}</span>` : ''}
        <button class="dw-htalk${open ? ' on' : ''}" data-htalk="${h.id}" aria-expanded="${open}">${I_TALK}<span>${talk.length || ''}</span></button>
      </div>
      ${S.editor && o.closed ? `<button class="dw-lnk dw-hmark" data-hpick="${h.id}">${o.pick ? 'Unmark the pick' : 'Make it the pick'}</button>` : ''}
      ${open ? `<div class="dw-hc">${talk.map((c) => `<div class="dw-hcm">${face(c.member_key, nameOf(S.doc, c.member_key), 'xs')}<p><b>${esc(nameOf(S.doc, c.member_key))}</b> ${atText(esc(c.body))} <span>${esc(ago(c.created_at))}</span></p>${c.member_key === S.me?.key || S.editor ? `<button class="dw-bx" data-hcdel="${c.id}" aria-label="Delete">${X}</button>` : ''}</div>`).join('')}
        <div class="dw-addgrab dw-hcin"><textarea rows="1" data-grow data-hcin="${h.id}" maxlength="500" placeholder="Say something about it"></textarea><button class="dw-btn dw-d sm" data-hcsend="${h.id}">Send</button></div></div>` : ''}
    </div>
  </article>`;
}
function houseForm() {
  const p = S.hPrev || {};
  return `<div class="dw-hform">
    <div class="dw-addgrab"><input id="dwHUrl" type="url" inputmode="url" placeholder="Paste the Airbnb or Vrbo link" value="${esc(p.url || '')}"></div>
    ${p.busy ? '<p class="dw-hint">Reading the listing…</p>' : ''}
    <div class="dw-hpic">${p.image ? `<img class="dw-hpv" src="${esc(p.image)}" alt="" referrerpolicy="no-referrer">` : ''}
      <label class="dw-btn dw-d ghost sm dw-hfile">${S.hUp ? 'Uploading…' : p.image ? 'Change photo' : 'Add a photo'}<input type="file" id="dwHFile" accept="image/*" hidden${S.hUp ? ' disabled' : ''}></label>
      ${p.image ? '<button class="dw-lnk" data-hnopic>Remove photo</button>' : ''}</div>
    <div class="dw-hrg" role="radiogroup" aria-label="Where is it?">${[...TRIP.regions, 'Another state'].map((r) => {
      const other = r === 'Another state', on = other ? p.regOther : p.region === r;
      return `<button type="button" role="radio" aria-checked="${!!on}" class="dw-hr${on ? ' on' : ''}" data-hreg="${esc(r)}">${esc(r)}</button>`;
    }).join('')}${p.regOther ? `<input id="dwHState" maxlength="40" placeholder="Which state?" value="${esc(p.region || '')}">` : ''}</div>
    <div class="dw-hfs">
      <input id="dwHTitle" maxlength="120" placeholder="Name (optional)" value="${esc(p.title || '')}">
      <input id="dwHPlace" maxlength="80" placeholder="Where" value="${esc(p.place || '')}">
      <input id="dwHSleeps" maxlength="40" placeholder="Sleeps / bedrooms" value="${esc(p.sleeps || '')}">
      <input id="dwHPrice" maxlength="60" inputmode="decimal" placeholder="Price (whole trip)" value="${esc(p.price || '')}">
      <input id="dwHNote" class="w" maxlength="300" placeholder="Why this one? (optional)" value="${esc(p.note || '')}">
    </div>
    <div class="dw-hfb"><button class="dw-btn dw-d ghost sm" data-hcancel>Cancel</button><button class="dw-btn dw-d sm" data-hpost${S.hUp ? ' disabled' : ''}>${S.hEdit ? 'Save' : 'Post it'}</button></div>
  </div>`;
}
// keep what's typed in the form across a redraw
function readForm() {
  const v = (id) => root.querySelector('#' + id)?.value.trim() || '';
  if (!root.querySelector('#dwHUrl')) return;
  S.hPrev = { ...(S.hPrev || {}), url: v('dwHUrl'), title: v('dwHTitle'), place: v('dwHPlace'), sleeps: v('dwHSleeps'), price: v('dwHPrice'), note: v('dwHNote') };
  if (S.hPrev.regOther && root.querySelector('#dwHState')) S.hPrev.region = v('dwHState');
}
// Airbnb's preview title reads "Home in Lake George · ★4.92 · 4 bedrooms · 7 beds · 3 baths" (the listing's name is the
// description); Vrbo's ends in " | Vrbo"
function fromPreview(r) {
  const o = {}; let t = String(r.title || '').replace(/\s*[|\-–]\s*(Vrbo|Airbnb)\s*$/i, '').trim();
  if (t.includes('·')) {
    const bits = t.split('·').map((x) => x.trim());
    const m = bits[0].match(/ in (.+)$/i); if (m) o.place = m[1];
    const rooms = bits.filter((b) => /bedroom|bed\b|beds\b|guests?/i.test(b)); if (rooms.length) o.sleeps = rooms.slice(0, 2).join(', ');
    o.title = r.description && r.description.length <= 120 && !/·/.test(r.description) ? r.description : bits[0];
  } else if (t) o.title = t.slice(0, 120);
  if (r.image) o.image = r.image;
  return o;
}
async function preview(url) {
  if (!/^https?:\/\//i.test(url)) return;
  readForm(); S.hPrev = { ...S.hPrev, url, busy: true }; draw();
  let got = {};
  try { const { data } = await sb.functions.invoke('link-card', { body: { url } }); if (data) got = fromPreview(data); } catch (_) { /* not deployed */ }
  readForm(); const p = S.hPrev || {};
  if (p.url !== url) return;
  S.hPrev = { ...p, busy: false, image: got.image || p.image, title: p.title || got.title || '', place: p.place || got.place || '', sleeps: p.sleeps || got.sleeps || '' };
  draw();
}

// ---------- WHO'S COMING: every member says in / out (trip_rsvp); the editors can set anyone ----------
const rsvpOf = (k) => S.rsvp.find((r) => r.member_key === k);
// guests: the plan's (Coyne's sheet, no league key) + any a member added (trip_guests, migration 043); a sheet guest's in/out
// lives in a trip_guests row with his name, made the first time someone sets him. No row / going null = hasn't said.
const gkey = (n) => String(n || '').trim().toLowerCase();
function guestList(d) {
  const rows = S.guests.slice(), out = [];
  for (const p of people(d).filter((p) => !p.key && p.name)) {
    const i = rows.findIndex((r) => gkey(r.name) === gkey(p.name)), row = i >= 0 ? rows.splice(i, 1)[0] : null;
    out.push({ name: p.name, sheet: true, row, going: row ? row.going : null });
  }
  for (const r of rows) out.push({ name: r.name, row: r, going: r.going });
  return out;
}
const guestGoing = (d, name) => guestList(d).find((g) => gkey(g.name) === gkey(name))?.going;
function crewCard(d) {
  const keys = Object.keys(NAMES()), me = S.me?.key;
  const nm = (k) => esc(cap(NAMES()[k]));
  const set = (k, cls = '') => S.editor && S.rsvpEdit && k !== me ? `<span class="dw-set ${cls}">${[['1', 'In'], ['0', 'Out'], ['', '?']].map(([v, t]) => `<button class="dw-lnk" data-rsvp="${k}" data-go="${v}">${t}</button>`).join('')}</span>` : '';
  const ins = keys.filter((k) => rsvpOf(k)?.going === true), outs = keys.filter((k) => rsvpOf(k)?.going === false);
  const unsure = keys.filter((k) => !rsvpOf(k));
  const gs = guestList(d), gIn = gs.filter((g) => g.going === true), gOut = gs.filter((g) => g.going === false), gUn = gs.filter((g) => g.going == null);
  const canG = (g) => S.editor || (g.row && g.row.added_by === me);
  const gset = (g) => S.rsvpEdit && canG(g) ? `<span class="dw-set">${[['1', 'In'], ['0', 'Out'], ['', '?']].map(([v, t]) => `<button class="dw-lnk" data-gname="${esc(g.name)}" data-ggo="${v}">${t}</button>`).join('')}${g.row && !g.sheet ? `<button class="dw-lnk" data-gdel="${g.row.id}">Remove</button>` : ''}</span>` : '';
  const gpill = (g) => `<span class="dw-rn">${esc(g.name)}<small class="dw-gt">Guest</small>${gset(g)}</span>`;
  const mine = me && keys.includes(me) ? rsvpOf(me) : undefined;
  const ask = me && keys.includes(me) ? `<div class="dw-you dw-rsvp"><span class="dw-k">${mine ? (mine.going ? 'You’re in' : 'You’re out') : 'Are you coming?'}</span>
    <div class="dw-rb2"><button class="dw-btn dw-d sm${mine?.going === true ? ' on' : ' ghost'}" data-rsvp="${me}" data-go="1">${mine?.going === true ? CHECK : ''}I’m in</button><button class="dw-btn dw-d sm${mine?.going === false ? ' on' : ' ghost'}" data-rsvp="${me}" data-go="0">Can’t make it</button></div></div>` : '';
  return `<div class="dw-card dw-crew">
    ${h2(`${I_PEOPLE}Who’s coming <span class="dw-n">${ins.length + gIn.length}</span>`, S.editor || gs.some((g) => g.row && g.row.added_by === me) ? `<button class="dw-lnk" data-rsvpedit>${S.rsvpEdit ? 'Done' : 'Set for others'}</button>` : '')}
    ${ask}
    <div class="dw-ppl">${ins.map((k) => `<div class="dw-p${k === me ? ' me' : ''}">${face(k, NAMES()[k])}<div><b>${nm(k)}${crown(k)}</b>${set(k)}</div></div>`).join('')}
      ${gIn.map((g) => `<div class="dw-p">${face('', g.name)}<div><b>${esc(g.name)}</b><span class="dw-job">Guest</span>${g.row && !g.sheet && NAMES()[g.row.added_by] ? `<span class="dw-gof">with ${esc(cap(NAMES()[g.row.added_by]))}</span>` : ''}${gset(g)}</div></div>`).join('')}</div>
    ${!ins.length && !gIn.length ? '<p class="dw-mute dw-pad">Nobody yet. Be the first.</p>' : ''}
    ${unsure.length || gUn.length ? `<div class="dw-rl"><span class="dw-k">Haven’t said</span><div>${unsure.map((k) => `<span class="dw-rn">${nm(k)}${set(k)}</span>`).join('')}${gUn.map(gpill).join('')}</div></div>` : ''}
    ${outs.length || gOut.length ? `<div class="dw-rl out"><span class="dw-k">Can’t make it</span><div>${outs.map((k) => `<span class="dw-rn">${nm(k)}${set(k)}</span>`).join('')}${gOut.map(gpill).join('')}</div></div>` : ''}
    ${me ? (S.guestAdd ? `<div class="dw-addgrab dw-gadd"><input data-guestin maxlength="40" placeholder="Guest’s name"><button class="dw-btn dw-d sm" data-guestsave>Add</button><button class="dw-lnk" data-guestadd>Cancel</button></div>`
      : `<button class="dw-gplus" data-guestadd><span aria-hidden="true">+</span>Add a guest</button>`) : ''}
  </div>`;
}

// ---------- WHO'S BRINGING WHAT: a card per person with everything that's on him ----------
// gathered from the plan (his job, supplies / meals whose "who" names him, "Cam (burgers)" = just burgers), what he took from
// Up for grabs (trip_claims) and his own "I'm bringing ..." lines (trip_bring, migration 042). Up for grabs sits on top.
const bringOf = (id) => S.bring.filter((b) => b.who === id);
function bringCtx(d) {
  const me = S.me?.key, keys = Object.keys(NAMES());
  // everyone who could have something: the plan's people + every member (league name)
  const folks = [...people(d).map((p) => ({ id: p.key || 'g:' + p.id, key: p.key, guest: !p.key, job: p.job, names: [p.name, p.key && NAMES()[p.key]] })),
    ...keys.filter((k) => !personFor(d, k)).map((k) => ({ id: k, key: k, names: [NAMES()[k]] }))].filter((f) => f.names.some(Boolean));
  const norm = (t) => ` ${String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const hits = (f, text) => f.names.some((n) => n && norm(text).includes(norm(n)));
  const part = (f, text) => { for (const n of f.names) { const m = n && String(text).match(new RegExp(n.replace(/[^a-z0-9 ]/gi, '') + '\\s*\\(([^)]+)\\)', 'i')); if (m) return m[1]; } return ''; };
  const meals = (d.days || []).flatMap((dd) => (dd.slots || []).map((sl) => ({ ...sl, day: dd.day })));
  const mealName = (m) => `${m.day ? esc(m.day) + ' ' : ''}${esc(String(m.title || '').toLowerCase())}`;
  const items = (f) => {
    const out = [];
    if (f.job && !/^commish(ioner)?$/i.test(f.job.trim())) out.push({ t: esc(f.job) });
    for (const sp of d.supplies || []) if (sp.status !== 'packed' && sp.who && hits(f, sp.who)) out.push({ t: esc(sp.item) + (part(f, sp.who) ? ` <small>${esc(part(f, sp.who))}</small>` : '') });
    for (const m of meals) if (m.who && hits(f, m.who)) out.push({ t: `Cooking ${mealName(m)}` + (part(f, m.who) ? ` <small>${esc(part(f, m.who))}</small>` : '') });
    for (const c of S.claims) if (f.key && c.member_key === f.key) {
      const [kind, id] = c.ref.split(':');
      const it = kind === 'supply' ? (d.supplies || []).find((x) => x.id === id) : meals.find((x) => x.id === id);
      if (it) out.push({ t: kind === 'supply' ? esc(it.item) : `Cooking ${mealName(it)}`, x: f.key === me || S.editor ? `data-unclaim="${esc(c.ref)}"` : '' });
    }
    for (const b of bringOf(f.id)) out.push({ t: esc(b.item), x: f.id === me || b.added_by === me || S.editor ? `data-unbring="${b.id}"` : '' });
    // the sheet often has the same thing twice (his job + a supply with his name on it): show it once, keep the removable one
    const key = (i) => i.t.replace(/<[^>]+>/g, '').trim().toLowerCase();
    return out.filter((i, n) => !out.some((j, m) => m !== n && key(j) === key(i) && (j.x && !i.x || m < n && !!j.x === !!i.x)));
  };
  return { folks, items, meals, mealName };
}
function bringSection(d) {
  const me = S.me?.key, keys = Object.keys(NAMES());
  const { folks, items, meals, mealName } = bringCtx(d);
  const going = (f) => (f.guest ? guestGoing(d, f.names[0]) : rsvpOf(f.key)?.going) === true;
  const out = (f) => (f.guest ? guestGoing(d, f.names[0]) : rsvpOf(f.key)?.going) === false;
  const list = folks.map((f) => ({ f, it: items(f) }))
    .filter(({ f, it }) => f.id === me ? keys.includes(me) && !out(f) || it.length : going(f) || it.length)
    .sort((a, b) => (b.f.id === me) - (a.f.id === me) || String(a.f.names.find(Boolean)).localeCompare(String(b.f.names.find(Boolean))));
  const nm = (f) => esc(f.key && NAMES()[f.key] ? cap(NAMES()[f.key]) : f.names.find(Boolean));
  const input = (f) => f.id === me || (S.editor && S.bringEdit) ? `<div class="dw-addgrab dw-bin"><input data-bringin="${esc(f.id)}" maxlength="80" placeholder="${f.id === me ? 'I’m bringing…' : `Add for ${nm(f)}`}"><button class="dw-btn dw-d sm" data-bring="${esc(f.id)}">Add</button></div>` : '';
  const cards = list.map(({ f, it }) => `<div class="dw-bp${f.id === me ? ' me' : ''}">
      <div class="dw-bph">${face(f.key, f.names.find(Boolean), 's')}<b>${nm(f)}${crown(f.key)}</b>${f.id === me ? '<span class="dw-tag">You</span>' : ''}${out(f) ? '<span class="dw-tag due">Can’t make it</span>' : ''}</div>
      ${it.length ? `<ul class="dw-bl">${it.map((i) => `<li><span>${i.t}</span>${i.x ? `<button class="dw-bx" ${i.x} aria-label="Remove">${X}</button>` : ''}</li>`).join('')}</ul>` : `<p class="dw-mute dw-bnone">${f.key && f.key === COMMISH ? 'The commish. Nothing he has to bring.' : f.id === me ? 'Nothing yet. Grab something above or add your own.' : 'Nothing yet'}</p>`}
      ${input(f)}
    </div>`).join('');
  // up for grabs: open supplies + open meals nobody has taken yet
  const grabs = [...(d.supplies || []).filter((x) => x.open && x.status !== 'packed' && !x.who && !claimOf('supply:' + x.id)).map((x) => ({ ref: 'supply:' + x.id, t: esc(x.item), note: x.note, cost: x.cost, verb: 'bring it' })),
    ...meals.filter((m) => m.open && !m.who && !claimOf('meal:' + m.id)).map((m) => ({ ref: 'meal:' + m.id, t: `Cook ${mealName(m)}`, note: m.text, verb: 'take it' }))];
  const add = me ? `<div class="dw-addgrab"><input id="dwGrab" maxlength="80" placeholder="Something we need brought"><button class="dw-btn dw-d sm" data-addgrab>Add</button></div>` : '';
  const grabCard = `<div class="dw-card dw-sup dw-sup-grab${foldCls('grab')}">
      ${h2(`${I_TAG}Up for grabs <span class="dw-n">${grabs.length}</span>`, foldBtn('grab'))}
      <div class="dw-fb"><p class="dw-hint dw-gh">${grabs.length ? 'Nobody has these yet. Take one and it lands on your list below.' : 'Everything’s taken.'}</p>${add}
      ${grabs.length ? `<ul class="dw-rows">${grabs.map((g) => `<li class="dw-row"><div class="dw-ri"><b>${g.t}</b>${g.note ? `<small>${esc(g.note)}</small>` : ''}</div>
        <div class="dw-rr"><span class="dw-ra">${grab(g.ref, g.verb, true)}</span><span class="dw-cost-n">${+g.cost ? money(g.cost) : ''}</span></div></li>`).join('')}</ul>` : ''}</div></div>`;
  return byoCard(d) + grabCard + suppliesTab(d) + `<div class="dw-card dw-bring">
      ${h2(I_LIST + 'Each guy’s list', S.editor ? `<button class="dw-lnk" data-bringedit>${S.bringEdit ? 'Done' : 'Add for others'}</button>` : '')}
      <div class="dw-bps">${cards}</div></div>`;
}

// ---------- MONEY (its own tab) ----------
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
    return `<li class="dw-pay${S.me?.key && p.key === S.me.key ? ' me' : ''}">${face(p.key, pname(p), 's')}<b>${esc(pname(p))}</b>
      <span class="dw-pb"><i style="width:${w}%"></i></span><span class="dw-pd">${money(pd)}</span>${st}</li>`;
  }).join('');
  const who = `<div class="dw-card dw-paid">
    ${h2(I_CASH + 'Who’s paid', rules)}
    <div class="dw-coll"><span>${money(paid)} of ${money(owed)} in</span><span class="dw-pb big"><i style="width:${pct}%"></i></span>${m.payTo ? `<span class="dw-to">Pay ${esc(m.payTo)}</span>` : ''}</div>
    <ul class="dw-pays">${rows}</ul>
  </div>`;
  return `<p class="dw-hint dw-mhint">The house, food and supplies, split between everyone coming. League dues are on The Draft.</p>` + top + tiles + who;
}

// phones: long cards fold (owner: too much scroll); closed by default, the header opens them. iPad/desktop always open.
const foldBtn = (k) => `<button class="dw-ftg" data-fold="${k}" aria-expanded="${!!S.folds[k]}" aria-label="Show or hide">${ARROW}</button>`;
const foldCls = (k) => ` dw-fold${S.folds[k] ? ' open' : ''}`;
// ---------- SUPPLIES (owner): three kinds, in this order on the Weekend tab:
// 1. Bring your own = everyone brings his own (beer, chips...): d.byo, editors add / remove right here (saves the plan)
// 2. Up for grabs (in bringSection) = pick one if nobody has it
// 3. Coyne's list = he buys these and splits the cost (status 'packed'); Still need = nobody on it yet
function byoCard(d) {
  const list = d.byo || [];
  const add = S.me?.key ? `<div class="dw-addgrab dw-byoadd"><input id="dwByo" maxlength="60" placeholder="Something everyone brings"><button class="dw-btn dw-d sm" data-addbyo>Add</button></div>` : '';
  return `<div class="dw-card dw-byo">
    ${h2(I_COOLER + 'Bring your own')}
    <p class="dw-hint dw-gh">Everyone brings his own.</p>
    ${list.length ? `<ul class="dw-chips">${list.map((b, i) => `<li>${esc(b)}${S.editor ? `<button class="dw-bx" data-delbyo="${i}" aria-label="Remove ${esc(b)}">${X}</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${d.byoNote ? `<p class="dw-note">${esc(d.byoNote)}</p>` : ''}
    ${add}
  </div>`;
}
function suppliesTab(d) {
  const all = d.supplies || [];
  const packed = (s) => s.status === 'packed';
  const buyer = d.money?.payTo || 'Coyne';
  const bkey = Object.keys(NAMES()).find((k) => gkey(NAMES()[k]) === gkey(buyer)) || people(d).find((p) => gkey(p.name) === gkey(buyer))?.key || '';
  const row = (s) => `<li class="dw-row"><div class="dw-ri"><b>${esc(s.item)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}</div>
      <div class="dw-rr"><span class="dw-ra"></span><span class="dw-cost-n">${+s.cost ? money(s.cost) : ''}</span></div></li>`;
  // things with a name on them live on that guy's list; open ones are in Up for grabs
  const need = all.filter((s) => !packed(s) && !s.open && !s.who);
  const have = all.filter(packed);
  // a checklist for the buyer (owner): the trip editors tick what he has and type each price (he hunts for sales);
  // everyone else sees the ticks + prices. Saved on the plan (supply.got, supply.cost).
  const total = have.reduce((a, s) => a + (+s.cost || 0), 0), got = have.filter((s) => s.got).length;
  const ed = S.editor;
  const check = (s) => ed ? `<button class="dw-ck${s.got ? ' on' : ''}" data-got="${esc(s.id)}" aria-pressed="${!!s.got}" aria-label="${s.got ? 'Got it' : 'Not yet'}: ${esc(s.item)}">${CHECK}</button>`
    : `<span class="dw-ck${s.got ? ' on' : ''}" aria-label="${s.got ? 'Got it' : 'Not yet'}">${CHECK}</span>`;
  const price = (s) => ed ? `<label class="dw-pr"><span>$</span><input type="number" inputmode="decimal" min="0" step="0.01" data-cost="${esc(s.id)}" value="${+s.cost ? +s.cost : ''}" placeholder="0" aria-label="Price of ${esc(s.item)}"></label>`
    : `<span class="dw-cost-n">${+s.cost ? money(s.cost) : ''}</span>`;
  const crow = (s) => `<li class="dw-row dw-crow${s.got ? ' got' : ''}">${check(s)}<div class="dw-ri"><b>${esc(s.item)}</b>${s.note ? `<small>${esc(s.note)}</small>` : ''}</div>${price(s)}</li>`;
  return (have.length ? `<div class="dw-card dw-sup dw-sup-packed${foldCls('packed')}">
      <div class="dw-coyne">${face(bkey, buyer, 's')}<div><h2 class="dw-d">${esc(buyer)}’s list <span class="dw-n">${got}/${have.length}</span></h2>
        <p class="dw-hint">${esc(buyer)} buys them (<span data-ctotal>${money(total)}</span>) and splits the cost. Nothing for you to bring.</p></div>${foldBtn('packed')}</div>
      <div class="dw-fb"><ul class="dw-rows">${have.map(crow).join('')}</ul>
      ${ed ? `<div class="dw-addgrab dw-cadd"><input id="dwCItem" maxlength="80" placeholder="Add an item"><label class="dw-pr"><span>$</span><input type="number" inputmode="decimal" min="0" step="0.01" id="dwCCost" placeholder="0" aria-label="Price"></label><button class="dw-btn dw-d sm" data-addpacked>Add</button></div>` : ''}</div></div>` : '')
    + (need.length ? `<div class="dw-card dw-sup dw-sup-need">${h2(`${I_CART}Still need <span class="dw-n">${need.length}</span>`, info('need', '<ul><li>Nobody’s on these yet. The trip editors can put one up for grabs or give it to someone in Edit.</li></ul>'))}
      <ul class="dw-rows">${need.map(row).join('')}</ul></div>` : '');
}

// a small change from the page itself (a tick, a price): write the whole plan, keep the page as it is
async function saveDoc(d) {
  const { data, error } = await sb.from('trip_plans').upsert({ year: S.year, doc: d }).select('updated_at').single();
  if (error) { toast('Couldn’t save: ' + error.message); return false; }
  S.doc = d; S.stamp = data.updated_at; return true;
}
// ---------- EDIT MODE: the open tab becomes a form ----------
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
function set(o, path, v) { const ks = path.split('.'); const last = ks.pop(); const t = ks.reduce((a, k) => a[k], o); t[last] = v; }
const val = (path) => get(S.draft, path) ?? '';
const fld = (path, label, type = 'text', extra = '') => `<label class="dw-f"><span>${label}</span><input type="${type}" data-p="${path}" data-ty="${type}" value="${esc(val(path))}" ${type === 'number' ? 'step="any" inputmode="decimal"' : ''} ${extra}></label>`;
const cb = (path, label) => `<label class="dw-f dw-fc"><span>${label}</span><input type="checkbox" data-p="${path}" data-ty="checkbox"${val(path) ? ' checked' : ''}></label>`;
const sel = (path, label, opts) => `<label class="dw-f"><span>${label}</span><select data-p="${path}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(val(path)) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const rowBtns = (path, i, n) => `<div class="dw-rb"><button class="dw-x" data-up="${path}.${i}" aria-label="Move up"${i ? '' : ' disabled'}>${ARROW}</button><button class="dw-x" data-del="${path}.${i}" aria-label="Remove">${X}</button></div>`;
function rows(path, cols, add) {
  const list = get(S.draft, path) || [];
  return `<div class="dw-er" style="--cols:${cols.map((c) => c.w || '1fr').join(' ')} 64px">
    ${list.map((_, i) => `<div class="dw-erow">${cols.map((c) => c.opts ? sel(`${path}.${i}.${c.k}`, c.label, c.opts) : c.type === 'checkbox' ? cb(`${path}.${i}.${c.k}`, c.label) : fld(`${path}.${i}.${c.k}`, c.label, c.type)).join('')}${rowBtns(path, i, list.length)}</div>`).join('')}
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
  supplies: () => ({ id: uid('s'), item: '', status: 'need', who: '', cost: 0, note: '', open: false }),
  days: () => ({ id: uid('d'), day: '', slots: [] }),
  slots: () => ({ id: uid('m'), time: '', title: '', text: '', who: '', open: false }),
};
const tmpl = (path) => (TEMPLATES[path] || TEMPLATES[path.split('.').pop()] || (() => ''))();
const sec = (t, body) => `<div class="dw-card dw-esec">${h2(t)}${body}</div>`;
function editForm(d) {
  if (S.tab === 'draft') return [
    sec('The draft', `<div class="dw-fg">${fld('draftAt', 'Draft starts', 'datetime-local')}${cb('orderOpen', 'Show the draft order + dues')}</div><p class="dw-hint">Leave it off until the order is set (March). Off shows “Set in March”.</p>`),
    sec('League dues', `<div class="dw-fg">${fld('dues.amount', 'Dues $', 'number')}${fld('dues.payLink', 'PayPal link (paypal.me/…)', 'url')}</div><p class="dw-hint">Who paid is set with the Confirm buttons on the dues list, not here.</p>`),
    sec('Draft order', `<div class="dw-er" style="--cols:1fr 64px">${(d.draftOrder || []).map((_, i) => `<div class="dw-erow">${sel(`draftOrder.${i}`, i ? '' : 'Pick 1 first', [['', 'Pick a team'], ...Object.entries(NAMES()).map(([k, n]) => [k, `${cap(n)}`])])}${rowBtns('draftOrder', i)}</div>`).join('')}<button class="dw-add" data-add="draftOrder">${PLUS}<span>Add a pick</span></button>${(d.draftOrder || []).length ? '' : `<button class="dw-add ghost" data-fill="order">Add every team A-Z, then move them</button>`}</div>`),
  ].join('');
  if (S.tab === 'money') return [
    sec('Trip costs', `<p class="dw-hint">Split evenly between everyone coming, rounded up to the dollar. “From the supply list” uses the total of the buyer’s list (the supplies marked Packed).</p>` +
      rows('money.costs', [{ k: 'label', label: 'Cost' }, { k: 'total', label: 'Total $', type: 'number', w: '.7fr' }, { k: 'auto', label: 'Amount', opts: [['', 'Typed in'], ['supplies', 'From the supply list']] }, { k: 'note', label: 'Note', w: '1.4fr' }], 'Add a cost') +
      `<div class="dw-fg">${fld('money.payTo', 'Pay who')}</div>`),
    sec('Paid so far', `<div class="dw-fg dw-paidg">${people(d).map((p, i) => fld(`people.${i}.paid`, esc(pname(p) || 'Guy ' + (i + 1)), 'number')).join('')}</div>`),
    sec('Money rules (behind the i)', strs('money.rules', 'Add a rule')),
  ].join('');
  return [
    sec('Trip', `<div class="dw-fg">${fld('year', 'Year', 'number')}${fld('start', 'First day', 'date')}${fld('end', 'Last day', 'date')}${fld('arriveAt', 'House opens', 'datetime-local')}${fld('tagline', 'Tagline')}</div>`),
    sec('The house', `<div class="dw-fg">${fld('house.name', 'Name')}${fld('house.address', 'Address (for the map)')}${fld('house.link', 'Listing link', 'url')}${fld('house.bedrooms', 'Bedrooms / beds')}${fld('house.checkin', 'Check in')}${fld('house.checkout', 'Check out')}${fld('house.note', 'Note')}</div>`),
    sec('Who’s coming', `<p class="dw-hint">Pick the league member and the site shows their league name and face. Name is for guests.</p>` + rows('people', [{ k: 'name', label: 'Name' }, { k: 'key', label: 'League member', opts: memberOpts() }, { k: 'job', label: 'Job' }, { k: 'bed', label: 'Bed note' }], 'Add a guy')),
    sec('Schedule', `<p class="dw-hint">Tick Up for grabs and leave Who empty: anyone can take it with one tap.</p>` + (d.days || []).map((dd, i) => `<div class="dw-eday">${fld(`days.${i}.day`, 'Day')}${rows(`days.${i}.slots`, [{ k: 'time', label: 'Time', w: '.6fr' }, { k: 'title', label: 'What', w: '.9fr' }, { k: 'text', label: 'Details', w: '1.6fr' }, { k: 'who', label: 'Who', w: '1fr' }, { k: 'open', label: 'Up for grabs', type: 'checkbox', w: '.55fr' }], 'Add to ' + (dd.day || 'this day'))}<button class="dw-add ghost" data-del="days.${i}">Remove ${esc(dd.day || 'this day')}</button></div>`).join('') + `<button class="dw-add" data-add="days">${PLUS}<span>Add a day</span></button>`),
    sec('Bring your own', strs('byo', 'Add one') + `<div class="dw-fg">${fld('byoNote', 'Note')}</div>`),
    sec('Supplies', `<p class="dw-hint">Packed = Coyne has it. Up for grabs = anyone can take it.</p>` + rows('supplies', [{ k: 'item', label: 'Item' }, { k: 'status', label: 'Status', w: '.75fr', opts: [['need', 'Still need'], ['packed', 'Packed']] }, { k: 'who', label: 'Who', w: '.75fr' }, { k: 'cost', label: 'Cost $', type: 'number', w: '.5fr' }, { k: 'open', label: 'Up for grabs', type: 'checkbox', w: '.55fr' }, { k: 'note', label: 'Note', w: '1.4fr' }], 'Add an item')),
    sec('From last year', strs('lessons', 'Add a note')),
    sec('For this year', strs('wishlist', 'Add one')),
    sec('Food math', strs('foodMath', 'Add one')),
  ].join('');
}

// ---------- drawing ----------
function draw() {
  if (S.hAdd) readForm();
  const d = S.edit ? S.draft : S.doc;
  $('#dwTitle').innerHTML = `Draft Weekend <span class="dw-yr">${esc(d.year || S.year)}</span>`;
  $('#dwSub').innerHTML = `${esc(datesText(d))}${d.tagline ? ` · ${esc(d.tagline)}` : ''}${S.years.length > 1 && !S.edit ? ` <select class="dw-ysel" id="dwYear" aria-label="Year">${S.years.map((y) => `<option${y === S.year ? ' selected' : ''}>${y}</option>`).join('')}</select>` : ''}`;
  root.querySelectorAll('#dwTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === S.tab));
  slide($('#dwTabs'));
  $('#dwEdit').hidden = !S.editor || S.edit;
  root.classList.toggle('editing', S.edit);
  if (S.edit) view.innerHTML = `<div class="dw-grid dw-eg">${editForm(d)}</div>`;
  else view.innerHTML = `<div class="dw-grid dw-${S.tab}">${S.tab === 'weekend' ? weekendTab(d) : S.tab === 'money' ? moneyTab(d) : draftTab(d)}</div>`;
  tick();
  fitHero();
  bar();
}
function bar() {
  const b = $('#dwBar');
  b.hidden = !S.edit;
  if (!S.edit) return;
  b.innerHTML = S.warn
    ? `<span>${esc(S.warn)}</span><button class="dw-btn dw-d ghost" data-bar="reload">Load theirs</button><button class="dw-btn dw-d" data-bar="force">Save mine</button>`
    : `<span>Editing ${{ draft: 'the draft', weekend: 'the weekend', money: 'the money' }[S.tab]}${S.dirty ? ' · not saved' : ''}</span><button class="dw-btn dw-d ghost" data-bar="next">Start ${(+S.draft.year || S.year) + 1}</button><button class="dw-btn dw-d ghost" data-bar="cancel">Cancel</button><button class="dw-btn dw-d" data-bar="save"${S.busy ? ' disabled' : ''}>${S.busy ? 'Saving…' : 'Save'}</button>`;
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
async function loadRsvp() {
  const { data } = await sb.from('trip_rsvp').select('member_key, going').eq('year', S.year);
  S.rsvp = data || [];
}
async function loadGuests() {
  const { data } = await sb.from('trip_guests').select('id, name, going, added_by').eq('year', S.year).order('id');
  S.guests = data || [];
}
async function loadBring() {
  const { data } = await sb.from('trip_bring').select('id, who, item, added_by').eq('year', S.year).order('id');
  S.bring = data || [];
}
async function loadClaims() {
  const { data } = await sb.from('trip_claims').select('ref, member_key').eq('year', S.year);
  S.claims = data || [];
}
async function loadDues() {
  const { data } = await sb.from('league_dues').select('member_key, claimed_at, confirmed_at').eq('year', S.year);
  S.dues = data || [];
}
async function loadShirts() {
  const { data } = await sb.from('trip_shirts').select('member_key, size').eq('year', S.year);
  S.shirts = data || [];
}
async function loadHouses() {
  const [h, v] = await Promise.all([
    sb.from('trip_houses').select('*').eq('year', S.year).order('id'),
    sb.from('trip_house_votes').select('member_key, house_id').eq('year', S.year),
  ]);
  S.houses = h.data || []; S.hvotes = v.data || [];
  const ids = S.houses.map((x) => x.id);
  const { data: c } = ids.length ? await sb.from('trip_house_comments').select('id, house_id, member_key, body, created_at').in('house_id', ids).order('id') : { data: [] };
  S.hcomm = c || [];
}
async function loadYear(y) {
  const { data, error } = await sb.from('trip_plans').select('year, doc, updated_at, updated_by').eq('year', y).maybeSingle();
  if (error) throw error;
  S.year = y; S.doc = data?.doc || { year: y }; S.doc.year = S.doc.year || y; S.stamp = data?.updated_at || null; S.by = data?.updated_by || null;
  S.size = ''; await Promise.all([loadClaims(), loadDues(), loadShirts(), loadRsvp(), loadGuests(), loadBring(), loadHouses().catch(() => {})]);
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
  for (const k of ['draftAt', 'arriveAt']) if (d[k]) { const [a, b] = d[k].split('T'); d[k] = shift(a) + (b ? 'T' + b : ''); }
  d.house = { ...(d.house || {}), name: '', address: '', link: '', note: 'House not booked yet' };
  if ((d.wishlist || []).length) d.lessons = [...(d.lessons || [])];
  d.wishlist = [];
  S.draft = d; S.dirty = true; draw();
  toast(`${y} draft ready: check it, then Save`);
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
    S.tab = t.dataset.t; history.replaceState(null, '', S.tab === 'draft' ? location.pathname + location.search : '#' + S.tab); draw();
    // from the quick hits: land on the tab (or the part named in data-jump), not wherever the old scroll was
    if (!t.closest('#dwTabs')) { const el = (t.dataset.jump && root.querySelector('#dw-' + t.dataset.jump)) || $('#dwCtl'); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 140, behavior: 'smooth' }); }
    return;
  }
  if (t.id === 'dwEdit') { S.draft = structuredClone(S.doc); S.draft.dues = { amount: duesAmt(S.doc), payLink: '', ...(S.draft.dues || {}) }; S.draft.draftOrder = S.draft.draftOrder || []; S.edit = true; S.dirty = false; S.warn = false; draw(); return; }
  if (t.dataset.info) {
    const p = $('#pop-' + t.dataset.info), open = p.hidden;
    root.querySelectorAll('.dw-pop').forEach((x) => { x.hidden = true; });
    p.hidden = !open; t.setAttribute('aria-expanded', String(open)); return;
  }
  if (t.dataset.rsvpedit !== undefined) { S.rsvpEdit = !S.rsvpEdit; draw(); return; }
  if (t.dataset.rsvp) {
    const k = t.dataset.rsvp, go = t.dataset.go; t.disabled = true;
    const q = go === '' ? sb.from('trip_rsvp').delete().eq('year', S.year).eq('member_key', k)
      : sb.from('trip_rsvp').upsert({ year: S.year, member_key: k, going: go === '1', updated_at: new Date().toISOString() });
    const { error } = await q;
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadRsvp(); draw();
    toast(k === S.me?.key ? (go === '1' ? 'See you there' : 'Got it, you’re out') : 'Saved');
    return;
  }
  if (t.dataset.hedit) {
    const h = S.houses.find((x) => x.id === +t.dataset.hedit); if (!h) return;
    S.hAdd = true; S.hEdit = h.id; S.hPrev = { url: h.url, title: h.title || '', place: h.place || '', sleeps: h.sleeps || '', price: fmtPrice(h.price), note: h.note || '', image: h.image || '', region: h.region || '', regOther: !!h.region && !TRIP.regions.includes(h.region) };
    draw(); root.querySelector('#dwHTitle')?.focus({ preventScroll: true }); return;
  }
  if (t.dataset.hreg) {
    readForm(); const r = t.dataset.hreg, p = S.hPrev || {};
    if (TRIP.regions.includes(r)) S.hPrev = { ...p, region: p.region === r && !p.regOther ? '' : r, regOther: false };
    else S.hPrev = { ...p, regOther: !p.regOther, region: '' };
    draw(); if (S.hPrev.regOther) root.querySelector('#dwHState')?.focus({ preventScroll: true }); return;
  }
  if (t.dataset.hnopic !== undefined) { readForm(); S.hPrev = { ...S.hPrev, image: '' }; draw(); return; }
  if (t.dataset.hadd !== undefined) { S.hEdit = null; S.hAdd = true; S.hPrev = null; draw(); root.querySelector('#dwHUrl')?.focus(); return; }
  if (t.dataset.hcancel !== undefined) { S.hAdd = false; S.hEdit = null; S.hPrev = null; draw(); return; }
  if (t.dataset.hpost !== undefined) {
    readForm(); const p = S.hPrev || {};
    let url = (p.url || '').trim(); if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch (_) { toast('Paste the listing’s link first'); root.querySelector('#dwHUrl')?.focus(); return; }
    t.disabled = true;
    const row = { url, source: srcOf(url), title: p.title || null, place: p.place || null, sleeps: p.sleeps || null, price: fmtPrice(p.price) || null, note: p.note || null, image: p.image || null, region: p.region || null };
    const ed = S.hEdit;
    const { error } = ed ? await sb.from('trip_houses').update(row).eq('id', ed) : await sb.from('trip_houses').insert({ ...row, year: S.year });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.hAdd = false; S.hEdit = null; S.hPrev = null; await loadHouses(); draw(); toast(ed ? 'Saved' : 'Posted');
    return;
  }
  if (t.dataset.hdel) {
    t.disabled = true;
    const { error } = await sb.from('trip_houses').delete().eq('id', +t.dataset.hdel);
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadHouses(); draw(); toast('Removed');
    return;
  }
  if (t.dataset.hvote) {
    const id = +t.dataset.hvote, mine = myVote(); t.disabled = true;
    const { error } = mine?.house_id === id ? await sb.from('trip_house_votes').delete().eq('year', S.year).eq('member_key', S.me.key)
      : await sb.from('trip_house_votes').upsert({ year: S.year, member_key: S.me.key, house_id: id, voted_at: new Date().toISOString() });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadHouses(); draw(); toast(mine?.house_id === id ? 'Vote taken back' : mine ? 'Vote moved' : 'Voted');
    return;
  }
  if (t.dataset.htalk) { S.hOpen[t.dataset.htalk] = !S.hOpen[t.dataset.htalk]; readForm(); draw(); if (S.hOpen[t.dataset.htalk]) root.querySelector(`[data-hcin="${t.dataset.htalk}"]`)?.focus({ preventScroll: true }); return; }
  if (t.dataset.hcsend) {
    const id = t.dataset.hcsend, inp = root.querySelector(`[data-hcin="${id}"]`), body = inp?.value.trim();
    if (!body) { inp?.focus(); return; }
    t.disabled = true;
    const { error } = await sb.from('trip_house_comments').insert({ house_id: +id, body });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    readForm(); await loadHouses(); draw(); root.querySelector(`[data-hcin="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (t.dataset.hcdel) {
    t.disabled = true;
    const { error } = await sb.from('trip_house_comments').delete().eq('id', +t.dataset.hcdel);
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    readForm(); await loadHouses(); draw();
    return;
  }
  if (t.dataset.hclose !== undefined || t.dataset.hpick) {
    const d = structuredClone(S.doc), hs = d.houses = { ...(d.houses || {}) };
    if (t.dataset.hpick) hs.pick = hs.pick === +t.dataset.hpick ? null : +t.dataset.hpick; else hs.closed = !hs.closed;
    t.disabled = true; readForm();
    if (await saveDoc(d)) { draw(); toast(t.dataset.hpick ? (hs.pick ? 'Marked as the pick' : 'Unmarked') : hs.closed ? 'Voting closed' : 'Voting’s open again'); } else t.disabled = false;
    return;
  }
  if (t.dataset.guestadd !== undefined) { S.guestAdd = !S.guestAdd; draw(); if (S.guestAdd) root.querySelector('[data-guestin]')?.focus(); return; }
  if (t.dataset.guestsave !== undefined) {
    const inp = root.querySelector('[data-guestin]'), name = inp?.value.trim().replace(/\s+/g, ' ');
    if (!name) { inp?.focus(); return; }
    if (guestList(S.doc).some((g) => gkey(g.name) === gkey(name)) || Object.values(NAMES()).some((n) => gkey(n) === gkey(name))) { toast(`${name} is already on the list`); return; }
    t.disabled = true;
    const { error } = await sb.from('trip_guests').insert({ year: S.year, name, going: true });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.guestAdd = false; await loadGuests(); draw(); toast(`${name} added`);
    return;
  }
  if (t.dataset.gname !== undefined) {
    const name = t.dataset.gname, v = t.dataset.ggo, going = v === '' ? null : v === '1';
    const row = guestList(S.doc).find((g) => gkey(g.name) === gkey(name))?.row; t.disabled = true;
    const { error } = row ? await sb.from('trip_guests').update({ going }).eq('id', row.id)
      : await sb.from('trip_guests').insert({ year: S.year, name, going });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadGuests(); draw(); toast('Saved');
    return;
  }
  if (t.dataset.gdel) {
    t.disabled = true;
    const { error } = await sb.from('trip_guests').delete().eq('id', t.dataset.gdel);
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadGuests(); draw(); toast('Removed');
    return;
  }
  if (t.dataset.bringedit !== undefined) { S.bringEdit = !S.bringEdit; draw(); return; }
  if (t.dataset.bring) {
    const who = t.dataset.bring, inp = [...root.querySelectorAll('[data-bringin]')].find((x) => x.dataset.bringin === who), item = inp?.value.trim();
    if (!item) { inp?.focus(); return; }
    t.disabled = true;
    const { error } = await sb.from('trip_bring').insert({ year: S.year, who, item });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadBring(); draw(); toast('Added');
    root.querySelector(`[data-bringin="${CSS.escape(who)}"]`)?.focus();
    return;
  }
  if (t.dataset.unbring) {
    t.disabled = true;
    const { error } = await sb.from('trip_bring').delete().eq('id', +t.dataset.unbring);
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadBring(); draw(); toast('Taken off');
    return;
  }
  if (t.dataset.addpacked !== undefined) {
    const inp = root.querySelector('#dwCItem'), item = inp?.value.trim().replace(/\s+/g, ' ');
    if (!item) { inp?.focus(); return; }
    const cost = Math.max(0, Math.round((+root.querySelector('#dwCCost')?.value || 0) * 100) / 100);
    const d = structuredClone(S.doc);
    d.supplies = [...(d.supplies || []), { id: uid('s'), item, status: 'packed', who: '', cost, note: '', open: false }];
    t.disabled = true;
    if (await saveDoc(d)) { S.folds.packed = true; draw(); toast(`${item} added`); root.querySelector('#dwCItem')?.focus(); } else t.disabled = false;
    return;
  }
  if (t.dataset.got) {
    const d = structuredClone(S.doc), it = (d.supplies || []).find((x) => x.id === t.dataset.got); if (!it) return;
    it.got = !it.got; t.disabled = true;
    const ok = await saveDoc(d); t.disabled = false; if (ok) draw();
    return;
  }
  if (t.dataset.fold) { S.folds[t.dataset.fold] = !S.folds[t.dataset.fold]; draw(); return; }
  // adding to Bring your own / Up for grabs: any member, through trip_add() (migration 044); editors fall back to a
  // plain save if that function isn't in the database yet. Removing a Bring your own line stays with the editors.
  if (t.dataset.addbyo !== undefined || t.dataset.addgrab !== undefined) {
    const kind = t.dataset.addbyo !== undefined ? 'byo' : 'grab', inp = root.querySelector(kind === 'byo' ? '#dwByo' : '#dwGrab');
    const item = inp?.value.trim().replace(/\s+/g, ' ');
    if (!item) { inp?.focus(); return; }
    if (kind === 'byo' && (S.doc.byo || []).some((x) => gkey(x) === gkey(item))) { toast(`${item} is already on the list`); return; }
    t.disabled = true;
    let { data, error } = await sb.rpc('trip_add', { p_year: S.year, p_kind: kind, p_item: item });
    if (error && S.editor && /trip_add|function/i.test(error.message)) {
      const d = structuredClone(S.doc);
      if (kind === 'byo') d.byo = [...(d.byo || []), item];
      else d.supplies = [...(d.supplies || []), { id: uid('s'), item, status: 'need', who: '', cost: 0, note: '', open: true }];
      const r = await sb.from('trip_plans').upsert({ year: S.year, doc: d }).select('updated_at').single();
      error = r.error; data = r.data && { doc: d, at: r.data.updated_at };
    }
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.doc = data.doc; S.stamp = data.at; if (kind === 'grab') S.folds.grab = true; draw();
    toast(kind === 'byo' ? `${item} added` : `${item} is up for grabs`);
    root.querySelector(kind === 'byo' ? '#dwByo' : '#dwGrab')?.focus();
    return;
  }
  if (t.dataset.delbyo !== undefined) {
    const d = structuredClone(S.doc); d.byo = (d.byo || []).filter((_, i) => i !== +t.dataset.delbyo);
    t.disabled = true;
    const { data, error } = await sb.from('trip_plans').upsert({ year: S.year, doc: d }).select('updated_at').single();
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.doc = d; S.stamp = data.updated_at; draw(); toast('Removed');
    return;
  }
  if (t.dataset.claim) {
    t.disabled = true;
    const { error } = await sb.from('trip_claims').insert({ year: S.year, ref: t.dataset.claim });
    if (error && error.code !== '23505') { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadClaims(); draw(); toast(error ? 'Someone just took it' : 'It’s yours');
    return;
  }
  if (t.dataset.unclaim) {
    t.disabled = true;
    const { error } = await sb.from('trip_claims').delete().eq('year', S.year).eq('ref', t.dataset.unclaim);
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    await loadClaims(); draw(); toast('It’s up for grabs again');
    return;
  }
  if (t.dataset.size) { S.size = t.dataset.size; draw(); return; }
  if (t.dataset.shirt === 'save') {
    const size = S.size; if (!size) return; t.disabled = true;
    const { error } = await sb.from('trip_shirts').upsert({ year: S.year, member_key: S.me.key, size, updated_at: new Date().toISOString() });
    if (error) { t.disabled = false; toast('Couldn’t save: ' + error.message); return; }
    S.shirts = [...S.shirts.filter((r) => r.member_key !== S.me.key), { member_key: S.me.key, size }]; S.size = ''; draw(); toast(`Saved: ${size}`);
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
  if (el.dataset?.cost) {
    const d = structuredClone(S.doc), it = (d.supplies || []).find((x) => x.id === el.dataset.cost); if (!it) return;
    const v = Math.max(0, Math.round((+el.value || 0) * 100) / 100); if (v === (+it.cost || 0)) return;
    it.cost = v;
    if (await saveDoc(d)) {
      const tot = (S.doc.supplies || []).filter((x) => x.status === 'packed').reduce((a, x) => a + (+x.cost || 0), 0);
      const tEl = root.querySelector('[data-ctotal]'); if (tEl) tEl.textContent = money(tot);
      toast('Price saved');
    }
    return;
  }
  if (el.id === 'dwHUrl') { preview(el.value.trim()); return; }
  if (el.id === 'dwHPrice') { el.value = fmtPrice(el.value); return; }
  if (el.id === 'dwHFile') {
    const f = el.files?.[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { toast('Pick a photo'); return; }
    if (f.size > 20 * 1048576) { toast('Photos must be under 20 MB'); return; }
    readForm(); S.hUp = true; draw();
    const ext = (f.name.match(/\.(\w{1,8})$/) || [, 'jpg'])[1].toLowerCase();
    const path = `${S.me.key}/house-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await sb.storage.from('uploads').upload(path, f, { contentType: f.type, upsert: false });
    readForm(); S.hUp = false;
    if (error) { draw(); toast('Couldn’t upload: ' + error.message); return; }
    S.hPrev = { ...S.hPrev, image: sb.storage.from('uploads').getPublicUrl(path).data.publicUrl }; draw();
    return;
  }
  if (el.id === 'dwYear') { view.innerHTML = '<div class="dw-empty">Loading…</div>'; await loadYear(+el.value); draw(); return; }
  if (el.tagName === 'SELECT' && el.dataset.p && S.edit) { set(S.draft, el.dataset.p, el.value); S.dirty = true; if (/\.auto$/.test(el.dataset.p)) draw(); else bar(); }
});
root.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'dwCItem' || e.target.id === 'dwCCost') { e.preventDefault(); root.querySelector('[data-addpacked]')?.click(); }
  if (e.target.dataset?.hcin && !e.shiftKey) { e.preventDefault(); root.querySelector(`[data-hcsend="${e.target.dataset.hcin}"]`)?.click(); }
  if (e.target.id === 'dwHUrl') { e.preventDefault(); e.target.blur(); }
  if (e.target.id === 'dwByo') { e.preventDefault(); root.querySelector('[data-addbyo]')?.click(); }
  if (e.target.id === 'dwGrab') { e.preventDefault(); root.querySelector('[data-addgrab]')?.click(); }
  if (e.target.dataset?.guestin !== undefined) { e.preventDefault(); root.querySelector('[data-guestsave]')?.click(); }
  if (e.target.dataset?.bringin) { e.preventDefault(); e.target.nextElementSibling?.click(); }
});
addEventListener('beforeunload', (e) => { if (S.edit && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
addEventListener('resize', () => slide($('#dwTabs'), true));

// ---------- start ----------
(async () => {
  const h = location.hash.slice(1);
  if (TABS.includes(h)) S.tab = h;
  // a bell link to a house (#house-<id>, e.g. an @mention in its comments) opens the Weekend tab with that house's talk open
  const hm = h.match(/^house-(\d+)$/); if (hm) { S.tab = 'weekend'; S.hOpen[hm[1]] = true; }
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
    if (hm) requestAnimationFrame(() => { const el = root.querySelector('#house-' + hm[1]); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 140 }); });
  } catch (e) {
    view.innerHTML = `<div class="dw-empty">Couldn’t load the trip. ${esc(e.message || '')}</div>`;
  }
})();
