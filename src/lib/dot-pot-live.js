// Dot Pot page, live part (top of /dot-pot/): this week's leader at each position (who holds the
// dot right now) and the top 10 at each position. Drawn in the browser from 440-data
// docs/top-players.json (the same feed as the home Dot Pot box), refreshed every 5 minutes.
import { pName } from './profile-link.js';
import { keepPlace, noteTap } from './keep-place.js';
import { currentMember } from './supabase.js';

const root = document.getElementById('dpl');
const DATA = root.dataset.data;
const POS = JSON.parse(root.dataset.pos);
const TOP = +root.dataset.top || 10;
// the pot's last week (the regular season's): the feed rolls on into the playoffs, this page doesn't
const LAST = +root.dataset.last || Infinity;
const NAMES = JSON.parse(root.dataset.names || '{}');
// the commish's settled winners per week (dots.json): a settled week shows those, ties and rulings included
const SETTLED = JSON.parse(root.dataset.settled || '{}');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// faces don't link here: the dots toy plays over them, and a tap on a face kept opening the profile
const face = (k, cls) => (k ? (`<img class="${cls}" src="${DATA}avatars/${encodeURIComponent(k)}.svg" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`) : `<span class="${cls} blank"></span>`);
const who = (p) => (p.manager ? pName(p.manager, esc(NAMES[p.manager] || p.manager_display || p.manager.toUpperCase())) : '—');
const pts = (p) => (p && p.points != null ? Number(p.points).toFixed(2) : '—');
const stat = (p) => (p.stats || []).map((s) => `${Number.isInteger(s.value) ? s.value : Number(s.value).toFixed(1)} ${esc(s.stat)}`).join(' · ');
const team = (p) => (p.team ? `<span class="tm">${esc(String(p.team).toUpperCase())}</span>` : '');

let feed = null, tab = POS[0];
// the signed-in member: his name gets a mint pill (and his face a mint ring) on the Live tab
let ME = null;
const mine = (p) => !!ME && p?.manager === ME;
// the Week box's names don't link either (the dots toy plays over them); the Top 10 names still do
const plain = (p) => (p.manager ? esc(NAMES[p.manager] || p.manager_display || p.manager.toUpperCase()) : '—');
const whoMe = (p) => (mine(p) ? `<span class="me">${plain(p)}</span>` : plain(p));
// back / forward through past weeks: 440-data weeks/index.json + weeks/w<N>.json (the home box's archive)
let weeks = [], current = null, view = null, liveFeed = null;

function render() {
  // every starter at the position, best first (a starter who hasn't played yet shows 0.00)
  const players = feed?.players || [];
  const by = Object.fromEntries(POS.map((q) => [q, players.filter((p) => p.position === q).sort((a, b) => b.points - a.points)]));
  const status = feed?.status || 'pregame';
  root.querySelector('.dpl-wk').textContent = feed?.week ? `Week ${feed.week}` : 'This week';
  root.querySelector('.dpl-lcap').textContent = status === 'live' ? 'Who holds each dot right now' : status === 'final' ? 'Who won each dot' : 'Who holds each dot';
  paintNav();
  const st = root.querySelector('.dpl-hd .dpl-st');
  st.className = `dpl-st ${status}`;
  st.textContent = status === 'live' ? 'Live' : status === 'final' ? 'Final' : 'Not started';

  // the home box's dot on the leader's face: pulsing while the week is live, still once final
  const dot = status === 'pregame' ? '' : `<i class="dpl-dot${status === 'live' ? ' live' : ''}" title="${status === 'live' ? 'Leading, not final yet' : 'Dot won'}"></i>`;
  // who holds each dot right now (a tie: everyone on the top score)
  root.querySelector('.dpl-lead').innerHTML = POS.map((q) => {
    const list = by[q].filter((p) => p.points > 0);
    const won = SETTLED[feed?.week]?.[q];
    const tied = won?.length ? won.map((k) => list.find((p) => p.manager === k)).filter(Boolean) : list.filter((p) => p.points === list[0]?.points);
    const top = tied[0];
    return `<div class="dpl-row${top ? '' : ' empty'}" data-pos="${q}">
      <span class="dpl-pos">${q}</span>
      <span class="dpl-faces">${top ? tied.map((p) => `<span class="dpl-face${mine(p) ? ' me' : ''}">${face(p.manager, 'dpl-av')}${dot}</span>`).join('') : '<span class="dpl-face"><span class="dpl-av blank"></span></span>'}</span>
      <b class="dpl-mg">${top ? tied.map(whoMe).join(' / ') : ''}</b>
      <span class="dpl-pl">${top ? `<span class="dpl-nl"><span class="nm">${esc(top.name)}</span>${team(top)}</span><small class="tk"><span>${stat(top)}</span></small>` : '<span class="dpl-nl"><span class="nm">No points yet</span></span>'}</span>
      <span class="dpl-pts">${top ? pts(top) : '—'}</span>
    </div>`;
  }).join('');

  fit(root.querySelector('.dpl-lead')); ticker(root.querySelector('.dpl-lead'));
  renderTop(by, dot);
}

// top 10 at the chosen position. A switch tap redraws only this list: the dot holders above stay put
// (redrawing them reloaded the faces and restarted the pulse, so they flashed)
let last = null;
function renderTop(by = last?.by, dot = last?.dot) {
  last = { by, dot };
  root.querySelectorAll('.dpl-seg button').forEach((b) => b.classList.toggle('on', b.dataset.pos === tab));
  place();
  const list = by[tab].slice(0, TOP);
  const won = SETTLED[feed?.week]?.[tab];
  const rows = list.map((p, i) => { const lead = p.points > 0 && (won?.length ? won.includes(p.manager) : p.points === list[0].points); return `<li class="${lead ? 'lead' : ''}${mine(p) ? ' me' : ''}">
      <span class="rk">${i + 1}</span>
      <span class="mg"><b${mine(p) ? ' class="me"' : ''}>${who(p)}</b>${lead ? dot : ''}</span>
      <span class="pl"><span class="nm">${esc(p.name)}</span>${team(p)}<small class="tk"><span>${stat(p)}</span></small></span>
      <span class="pt">${pts(p)}</span>
    </li>`; });
  for (let i = list.length; i < TOP; i++) rows.push(`<li class="empty"><span class="rk">${i + 1}</span><span class="mg"></span><span class="pl"><span class="nm">—</span></span><span class="pt">—</span></li>`);
  const box = root.querySelector('.dpl-list');
  box.dataset.pos = tab;
  box.innerHTML = rows.join('');
  fit(box); ticker(box);
  const t = feed?.updated ? new Date(feed.updated) : null;
  root.querySelector('.dpl-upd').innerHTML = t && view === null ? `<span class="w">Updated </span>${t.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : '';
}

// a player name that doesn't fit drops to "C. McCaffrey"
function fit(scope = root) {
  scope.querySelectorAll('.nm').forEach((el) => {
    el.textContent = el.dataset.full ??= el.textContent;
    const w = el.dataset.full.split(' ');
    if (el.scrollWidth > el.clientWidth + 1 && w.length > 1) el.textContent = `${w[0][0]}. ${w.slice(1).join(' ')}`;
  });
}

// a stat line too long for its row scrolls sideways (a loop, like the home Dot Pot box) instead of wrapping
function ticker(scope = root) {
  scope.querySelectorAll('.tk').forEach((el) => {
    const t = el.firstElementChild;
    el.classList.remove('run'); t.querySelector('.cp')?.remove();
    if (!el.clientWidth || t.scrollWidth <= el.clientWidth + 1) return;
    const w = t.scrollWidth;
    t.insertAdjacentHTML('beforeend', `<span class="cp" aria-hidden="true">${t.innerHTML}</span>`);
    t.style.setProperty('--d', `${Math.max(6, (w + 40) / 30)}s`);
    el.classList.add('run');
  });
}

// the switch's dark thumb slides to the chosen position
function place() {
  const on = root.querySelector('.dpl-seg button.on'), th = root.querySelector('.dpl-seg .thumb');
  if (on && th) { th.style.left = `${on.offsetLeft}px`; th.style.width = `${on.offsetWidth}px`; th.style.setProperty('--c', getComputedStyle(on).getPropertyValue('--c')); }
}

root.addEventListener('click', noteTap, true);
root.addEventListener('click', (e) => {
  const b = e.target.closest('.dpl-seg button');
  if (!b || b.dataset.pos === tab) return;
  tab = b.dataset.pos;
  // the Top 10 box stays gray until a position is picked, then takes that position's color
  root.querySelector('.dpl-t10box').dataset.pos = tab;
  keepPlace(() => renderTop());
});
addEventListener('dp-tab', () => { place(); fit(); ticker(); });
let rw = innerWidth;
addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; place(); fit(); ticker(); } });

function shown() { return view ?? feed?.week ?? current; }
function paintNav() {
  const n = shown();
  root.querySelector('.dpl-go[data-d="-1"]').disabled = !weeks.some((w) => w < n);
  root.querySelector('.dpl-go[data-d="1"]').disabled = !weeks.some((w) => w > n);
}
async function step(d) {
  const n = shown();
  const pool = weeks.filter((w) => (d < 0 ? w < n : w > n));
  if (!pool.length) return;
  const to = d < 0 ? Math.max(...pool) : Math.min(...pool);
  if (to === current || to === liveFeed?.week) { view = null; feed = liveFeed; render(); return; }
  try {
    const r = await fetch(`${DATA}weeks/w${to}.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const w = await r.json();
    view = to;
    feed = { week: w.week, status: w.status, updated: w.updated, players: w.top_players || [] };
    render();
  } catch { /* that week isn't there: stay put */ }
}
root.addEventListener('click', (e) => { const b = e.target.closest('.dpl-go'); if (b && !b.disabled) step(+b.dataset.d); });
fetch(`${DATA}weeks/index.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).then((idx) => {
  weeks = (idx.weeks || []).filter((w) => w <= LAST).sort((a, b) => a - b); current = idx.current == null ? null : Math.min(idx.current, LAST); paintNav();
}).catch(() => {});

async function load() {
  try {
    const r = await fetch(`${DATA}top-players.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    let next = await r.json();
    if (+next.week > LAST) {   // playoffs: the Dot Pot is over, so its last week stays up, final
      if (liveFeed?.closed) return;
      const a = await fetch(`${DATA}weeks/w${LAST}.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!a.ok) throw new Error(a.status);
      const w = await a.json();
      next = { week: w.week, status: 'final', players: w.top_players || [], closed: true };
    }
    if (liveFeed && next.updated && next.updated === liveFeed.updated) return;   // nothing new: leave the page alone
    liveFeed = next;
  } catch { if (liveFeed) return; liveFeed = { players: [] }; }
  if (view !== null) return;   // looking at a past week: the live refresh waits
  feed = liveFeed;
  render();
}
load();
currentMember().then((m) => { if (m?.key) { ME = m.key; if (feed) render(); } }).catch(() => {});
document.fonts?.ready.then(() => { place(); fit(); ticker(); });
setInterval(load, 5 * 60000);
