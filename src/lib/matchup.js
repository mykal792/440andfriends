// The matchup breakdown in the browser (owner, Dec 2026): tap a matchup on the home page and it opens up from the
// bottom with the box score, the head-to-head and the story of the two teams.
//   window.S4Matchup.open(a, b, week)   open the drawer (week left out = the week on the boards)
//   #matchup-<a>-<b> or #matchup-<a>-<b>-w<N>   the same from a link
//   <div data-mu-page>                  the page /matchups/: the same view on the page, for any two teams
// Data: 440-data weeks/w<N>.json (scores + both lineups, live), history/matchups.json, history/seasons.json. While a live
// game is open it is read again every PLAYOFFS.refreshS and only what changed is redrawn.
import { matchupStats, seasonAverages, positionAverages, topScorers, lineupRows } from './matchup-stats.js';
import { matchupHtml } from './matchup-view.js';
import { playoffModel } from './playoffs-view.js';
import { patchHtml } from './patch.js';
import { DATA_URL as D } from '../data/pages.js';
import { PLAYOFFS } from '../data/league.js';
import '../styles/matchup.css';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const N = PLAYOFFS.names;
const J = (f, live) => fetch(D + f + (live ? '?t=' + Date.now() : ''), live ? { cache: 'no-store' } : {}).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
const NAMES = () => window.S4_PROFILE_NAMES || {};

// ---- data: the history once, every finished week once, the week on the boards fresh each time ----
let core = null;
const loadCore = () => (core ||= Promise.all([J('history/matchups.json'), J('history/seasons.json'), J('weeks/index.json', true)]).then(([m, s, w]) => {
  const seasons = s.seasons, cur = seasons[seasons.length - 1];
  return { games: m.games, seasons, cur, season: cur.season, now: w.current, weeks: w.weeks || [] };
}).catch((e) => { core = null; throw e; }));
const WK = {};
const week = (n, live) => { if (live || !WK[n]) WK[n] = J(`weeks/w${n}.json`, live).catch((e) => { delete WK[n]; throw e; }); return WK[n]; };
const past = (c, n) => Promise.all(c.weeks.filter((w) => w < n).map((w) => week(w).catch(() => null)));

// ?po=17 on the home page (made-up playoff weeks, for testing): the board's own scores, with the last finished week's
// lineups scaled to them
async function demoWeek(c) {
  const sb = window.S4_PO_DEMO.sb, done = (await past(c, c.now)).filter((w) => w?.status === 'final').pop();
  const sum = {};
  for (const p of done.top_players) sum[p.manager] = (sum[p.manager] || 0) + p.points;
  const score = Object.fromEntries(sb.matchups.flatMap((m) => [m.home, m.away]).map((t) => [t.face, t.score]));
  return { ...sb, top_players: done.top_players.map((p) => ({ ...p, points: +(p.points * (score[p.manager] || 0) / sum[p.manager]).toFixed(2), stats: sb.status === 'pregame' ? [] : p.stats })) };
}

// what this game is: { label, round, order } (the playoff board's own reading of the bracket)
async function describe(c, wk, a, b) {
  const plain = { label: `Week ${wk.week}`, round: '' };
  if (wk.week <= c.cur.regular_weeks || !PLAYOFFS.on) return plain;
  const seeds = Object.fromEntries(c.cur.teams.map((t) => [t.manager, t.playoff_seed || t.final_rank]));
  let prev = window.S4_PO_DEMO?.prev || {};
  if (!window.S4_PO_DEMO && wk.week > c.cur.playoff_start_week) {
    const w = await week(wk.week - 1).catch(() => null);
    prev = {};
    for (const m of w?.matchups || []) if (m.home.score !== m.away.score) { const h = m.home.score > m.away.score; prev[m.home.face] = h ? 'W' : 'L'; prev[m.away.face] = h ? 'L' : 'W'; }
  }
  const m = playoffModel({ year: c.season, week: wk.week, status: wk.status, matchups: wk.matchups, seeds, regularWeeks: c.cur.regular_weeks, endWeek: c.cur.end_week, teams: c.cur.num_playoff_teams, prev });
  const is = (g) => g && [g.a.k, g.b.k].includes(a) && [g.a.k, g.b.k].includes(b);
  const tail = ` · Week ${wk.week}`;
  if (is(m.final)) return { label: N.final + tail, round: 'final' };
  if (is(m.third)) return { label: N.third + tail, round: 'third' };
  if (is(m.left) || is(m.right)) return { label: N.semi.replace(/s$/, '') + tail, round: 'semi' };
  if (m.cons.some(is)) return { label: N.cons + tail, round: '' };
  return plain;
}

// one view in one element: show(a, b, week), kept live while it's on screen
function view(el, { anyPair = false } = {}) {
  let at = null, run = 0, all = false, info = false, draw = null;
  async function show(a, b, wn) {
    const id = ++run, fresh = !at || at.a !== a || at.b !== b || at.w !== wn;
    if (fresh) { all = false; info = false; draw = null; el.innerHTML = '<div class="mu-wait" role="status"><i></i><span>Pulling the history</span></div>'; }
    at = { a, b, w: wn };
    try {
      const c = await loadCore();
      const demo = !!window.S4_PO_DEMO && !wn;
      const n = wn || (demo ? window.S4_PO_DEMO.sb.week : c.now);
      const [wk, before] = await Promise.all([demo ? demoWeek(c) : week(n, n === c.now).catch(() => null), past(c, n)]);
      if (id !== run) return;
      const m = wk?.matchups?.find((x) => [x.home.face, x.away.face].includes(a) && [x.home.face, x.away.face].includes(b));
      const hs = m && (m.home.face === a ? m.home : m.away), as = m && (m.home.face === a ? m.away : m.home);
      const d = m ? await describe(c, wk, a, b) : { label: 'All time', round: '' };
      if (id !== run) return;
      const s = matchupStats({ games: c.games, seasons: c.seasons, a, b, season: c.season, before: m ? { season: c.season, week: n } : null });
      const st = wk?.status === 'final' ? 'final' : wk?.status === 'live' ? 'live' : 'pre';
      const v = { a, b, s, names: NAMES(), data: D, season: c.season, week: n, ...d, poTeams: c.cur.num_playoff_teams,
        game: m ? { st, a: +hs.score || 0, b: +as.score || 0, leftA: hs.left, leftB: as.left } : null,
        rows: m ? lineupRows(wk.top_players || [], a, b, seasonAverages(before, n)) : null, pos: positionAverages(before, n), top: [a, b].map((k) => topScorers(before, n, k)),
        boxUrl: (y) => `${BASE}/boxscores/?year=${y}` };
      draw = () => { const html = matchupHtml({ ...v, all, info }); if (el.querySelector('.mu')) patchHtml(el, html); else el.innerHTML = html; };
      draw();
      at.live = !!m && st !== 'final' && !demo && n === c.now;
    } catch (e) {
      if (id === run && fresh) el.innerHTML = '<div class="mu-wait"><span>Couldn\'t load this match-up.</span><button type="button" class="mu-more" data-mu-again>Try again</button></div>';
    }
  }
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-mu-all]')) { all = !all; draw?.(); if (!all) el.querySelector('.mu-meet')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.target.closest('[data-mu-info]')) { info = !info; draw?.(); }
    else if (e.target.closest('[data-mu-again]')) { const x = at; at = null; show(x.a, x.b, x.w); }
  });
  setInterval(() => { if (at?.live && !document.hidden && el.offsetParent !== null) show(at.a, at.b, at.w); }, (PLAYOFFS.refreshS || 60) * 1000);
  return { show, stop: () => { run++; at = null; draw = null; el.innerHTML = ''; }, at: () => at };
}

// ---- the drawer ----
let D1 = null;
const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function drawer() {
  if (D1) return D1;
  const pop = document.createElement('div');
  pop.className = 'mu-pop'; pop.hidden = true;
  pop.innerHTML = `<div class="mu-sh" role="dialog" aria-modal="true" aria-label="Match-up" tabindex="-1">
    <div class="mu-top"><i class="mu-grab"></i><button type="button" class="mu-back" hidden><svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M2.21 7.18 7.79 2.62Q8.8 1.8 8.8 3.1v9.8q0 1.3-1.01.48L2.21 8.82Q1.2 8 2.21 7.18Z" fill="currentColor"/></svg><span></span></button><button type="button" class="mu-x" aria-label="Close">${X}</button></div>
    <div class="mu-body"><div class="mu-in"></div><a class="mu-any" href="${BASE}/matchups/">Compare any two teams</a></div></div>`;
  document.body.append(pop);   // out of the home page's phone zoom
  const sh = pop.querySelector('.mu-sh'), body = pop.querySelector('.mu-body'), back = pop.querySelector('.mu-back');
  const V = view(pop.querySelector('.mu-in'));
  let trail = [], last = null, t = 0;
  const go = (a, b, w) => {
    V.show(a, b, w); body.scrollTop = 0;
    history.replaceState(history.state, '', `#matchup-${a}-${b}${w ? '-w' + w : ''}`);
    const p = trail[trail.length - 1]; back.hidden = !p; if (p) back.querySelector('span').textContent = p.w ? `Week ${p.w}` : 'This game';
  };
  const open = (a, b, w) => {
    trail = []; go(a, b, w);
    if (!pop.hidden && pop.classList.contains('on')) return;
    last = document.activeElement; clearTimeout(t); pop.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add('on')));
    document.documentElement.style.overflow = 'hidden'; sh.focus({ preventScroll: true });
  };
  const close = () => {
    pop.classList.remove('on'); sh.style.transform = ''; document.documentElement.style.overflow = '';
    if (location.hash.startsWith('#matchup-')) history.replaceState(history.state, '', location.pathname + location.search);
    t = setTimeout(() => { pop.hidden = true; V.stop(); }, 380);
    last?.focus?.({ preventScroll: true });
  };
  pop.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mu-week]');
    if (m) { const c = V.at(); trail.push({ ...c, y: body.scrollTop }); go(c.a, c.b, +m.dataset.muWeek); }
    else if (e.target.closest('.mu-back')) { const p = trail.pop(); if (p) go(p.a, p.b, p.w); }
    else if (e.target === pop || e.target.closest('.mu-x')) close();
  });
  addEventListener('keydown', (e) => {
    if (pop.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'Tab') {   // keep the keyboard in the drawer
      const f = [...sh.querySelectorAll('button,a[href]')].filter((x) => x.offsetParent !== null && x.tabIndex >= 0), i = f.indexOf(document.activeElement);
      if (f.length && (e.shiftKey ? i <= 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  });
  // pull it down by the top bar to close it
  const top = pop.querySelector('.mu-top'); let y0 = null, dy = 0;
  top.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; top.setPointerCapture(e.pointerId); sh.style.transition = 'none'; });
  top.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
  const drop = () => { if (y0 === null) return; y0 = null; sh.style.transition = ''; if (dy > 90) close(); else sh.style.transform = ''; };
  top.addEventListener('pointerup', drop); top.addEventListener('pointercancel', drop);
  return (D1 = { open, close, isOpen: () => !pop.hidden });
}
const open = (a, b, w) => a && b && a !== b && drawer().open(a, b, w || null);
window.S4Matchup = { open };

// ---- the ways in on the home page ----
// anything carrying data-mu="a,b": the playoff board's games (links to the profiles inside keep working)
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-mu]');
  if (!g || e.target.closest('a')) return;
  const [a, b] = g.dataset.mu.split(','); open(a, b);
});
// the scoreboard widget's matchup cards (the widget is shared with Wix, so they're made tappable from here)
const board = document.querySelector('[data-widget="scoreboard"] #rbMatchups');
if (board) {
  const wk = document.querySelector('[data-widget="scoreboard"] #rbWeek');
  const keys = (card) => [...card.querySelectorAll('use')].map((u) => (u.getAttribute('href') || u.getAttribute('xlink:href') || '').replace(/^.*face-/, '')).filter(Boolean);
  const dress = () => board.querySelectorAll('.rb__card:not([data-mu-card])').forEach((c) => {
    const [a, b] = keys(c); if (!a || !b) return;
    c.dataset.muCard = `${a},${b}`; c.setAttribute('role', 'button'); c.tabIndex = 0;
    c.setAttribute('aria-label', `${[...c.querySelectorAll('.rb__row')].map((r) => `${r.querySelector('.rb__name')?.textContent} ${r.querySelector('.rb__pts')?.textContent}`).join(', ')}. Open the match-up`);
  });
  const tap = (c) => { const [a, b] = c.dataset.muCard.split(','), n = parseInt((wk?.textContent || '').replace(/\D/g, ''), 10); loadCore().then((x) => open(a, b, n && n !== x.now ? n : null)).catch(() => open(a, b)); };
  board.addEventListener('click', (e) => { const c = e.target.closest('[data-mu-card]'); if (c) tap(c); });
  board.addEventListener('keydown', (e) => { const c = e.target.closest('[data-mu-card]'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(c); } });
  board.parentElement.insertAdjacentHTML('afterend', '<p class="mu-hint">Tap a match-up for the full breakdown</p>');
  dress(); new MutationObserver(dress).observe(board, { childList: true });
}

// ---- the page /matchups/: this week's games on top, any two teams under them ----
const page = document.querySelector('[data-mu-page]');
if (page) {
  const V = view(page.querySelector('.mu-in')), strip = page.querySelector('.mup-wk'), [sa, sb] = page.querySelectorAll('select');
  const pick = (a, b, w, push = true) => {
    sa.value = a; sb.value = b;
    for (const o of sa.options) o.disabled = o.value === b;
    for (const o of sb.options) o.disabled = o.value === a;
    strip.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(!w && x.dataset.p.split(',').includes(a) && x.dataset.p.split(',').includes(b))));
    if (push) history.replaceState(history.state, '', `?teams=${a},${b}${w ? '&week=' + w : ''}`);
    V.show(a, b, w || null);
  };
  page.addEventListener('change', (e) => { if (e.target.matches('select')) pick(sa.value, sb.value); });
  strip.addEventListener('click', (e) => { const x = e.target.closest('button'); if (x) pick(...x.dataset.p.split(',')); });
  page.addEventListener('click', (e) => { const m = e.target.closest('[data-mu-week]'); if (m) { pick(sa.value, sb.value, +m.dataset.muWeek); page.querySelector('.mu-in').scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  const q = new URLSearchParams(location.search), want = (q.get('teams') || '').split(','), ok = (k) => [...sa.options].some((o) => o.value === k);
  loadCore().then((c) => week(c.now, true)).then((wk) => {
    const seen = wk.matchups || [];
    strip.innerHTML = seen.map((m) => `<button type="button" data-p="${m.home.face},${m.away.face}" aria-pressed="false" aria-label="${m.home.name} vs ${m.away.name}"><img src="${D}avatars/${m.home.face}.svg" alt="" width="34" height="34"><span>VS</span><img src="${D}avatars/${m.away.face}.svg" alt="" width="34" height="34"></button>`).join('');
    page.querySelector('.mup-t').textContent = `Week ${wk.week}`;
    if (want.length === 2 && want.every(ok) && want[0] !== want[1]) pick(want[0], want[1], +q.get('week') || null, false);
    else if (seen[0]) pick(seen[0].home.face, seen[0].away.face, null, false);
  }).catch(() => pick(sa.options[0].value, sa.options[1].value, null, false));
}

// ---- a link straight to one: #matchup-garrett-graham ----
const fromHash = () => { const m = location.hash.match(/^#matchup-([a-z]+)-([a-z]+)(?:-w(\d+))?$/); if (m) open(m[1], m[2], +m[3] || null); };
if (!page) { addEventListener('hashchange', fromHash); if (document.readyState === 'complete') fromHash(); else addEventListener('load', fromHash, { once: true }); }
