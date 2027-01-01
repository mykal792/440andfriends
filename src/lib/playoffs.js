// The home page's playoff board, live (see src/components/Playoffs.astro). Every PLAYOFFS.refreshS it re-reads
// 440-data scoreboard.json and redraws; when the week turns (the boards flip Tuesday 6:30 AM ET) the page moves
// to the next phase on its own (src/lib/home-phase.js): season -> playoffs -> final.
// In the playoff phases the scoreboard + Dot Pot widgets are hidden (CSS on .s4-home-stack[data-phase]) and
// "Ask the Football Gods" + the notices move under the playoff board; back in season they sit under the
// scoreboard's title again.
// Testing: ?po=16 (semifinals, live), ?po=16p (pregame), ?po=16f (final), ?po=17 (title week, live), ?po=17f, ?po=off.
import { playoffModel, playoffHtml, agoText } from './playoffs-view.js';
import { PLAYOFFS } from '../data/league.js';
import { weekRecords } from './home-phase.js';
import { party } from './champ-party.js';

const po = document.getElementById("pyo");
const stack = po?.closest('.s4-home-stack');
if (po && stack) {
  const D = po.dataset.data;
  const cfg = JSON.parse(po.dataset.cfg || '{}');
  const cup = document.getElementById('pyo-cup3')?.innerHTML || '';
  const banner = document.getElementById('pyo-ban')?.innerHTML || '';
  const force = new URLSearchParams(location.search).get('po');
  const prevCache = {};

  const getJson = (f) => fetch(`${D}${f}?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  // Ask the Football Gods + the notices: under the scoreboard title in season, under the playoff banner in the playoffs (owner)
  const place = (phase) => {
    const td = document.getElementById('td-tracker')?.parentElement, under = phase === 'season' ? document.getElementById('scoreboard') : po;   // the Touchdown Syndicate tracker
    if (td && under && under.nextElementSibling !== td) under.after(td);
    const ag = document.getElementById('ag'), n = document.getElementById('s4n');
    const t = document.querySelector('[data-widget="scoreboard"] .rb__titlewrap');
    if (phase === 'season') { if (t) { if (n) t.after(n); if (ag) t.after(ag); } }
    else { if (ag) po.before(ag); const hd = po.querySelector('.pyo-hd'); if (n) { if (hd) hd.after(n); else po.append(n); } }   // the bar stays out of the playoff board (owner)
  };

  // the champion's celebration: the same hero stays through the redraws, so his confetti and song don't stop every minute
  // (only the score line is refreshed)
  let kept = null;
  function crown(old) {
    const hero = po.querySelector('.ch-hero');
    if (!hero) return;
    old ||= kept;   // back from an earlier week: the same hero, so the confetti doesn't go off again
    kept = old && old.dataset.champ === hero.dataset.champ ? old : hero;
    if (old && old.dataset.on && old.dataset.champ === hero.dataset.champ) {
      old.querySelector('.pyo-beat')?.replaceWith(hero.querySelector('.pyo-beat'));
      hero.replaceWith(old);
    } else party(hero);
  }

  const ago = () => po.querySelectorAll('[data-upd]').forEach((e) => { e.textContent = agoText(e.dataset.upd); });

  // last playoff week's winners: 440-data weeks/w<N>.json (the scoreboard's week archive)
  async function prevResults(week) {
    if (week === cfg.prevWeek && Object.keys(cfg.prev || {}).length) return cfg.prev;
    if (prevCache[week]) return prevCache[week];
    const w = await getJson(`weeks/w${week}.json`);
    if (!w) return {};
    const out = {};   // only ever asked about a week that's over, whatever its file says (week 16 of 2026 was left on "live")
    for (const m of w.matchups || []) {
      const a = m.home, b = m.away;
      if (a.score === b.score) continue;
      out[a.face] = a.score > b.score ? 'W' : 'L'; out[b.face] = a.score > b.score ? 'L' : 'W';
    }
    return (prevCache[week] = out);
  }

  // fresh seeds once the final regular-season week is in season.json
  let seedsDone = false;
  async function seeds() {
    if (seedsDone) return;
    const s = await getJson('season.json');
    const w = s?.weeks?.find((x) => x.week === cfg.regularWeeks);
    if (w) { for (const t of w.teams || []) cfg.seeds[t.key] = t.rank; cfg.records = weekRecords(w); seedsDone = true; }
  }

  const model = (sb, prev) => playoffModel({ year: cfg.year, week: sb.week, status: sb.status, updated: sb.updated, matchups: sb.matchups,
    seeds: cfg.seeds, teamNames: cfg.teamNames, records: cfg.records, regularWeeks: cfg.regularWeeks, endWeek: cfg.endWeek, teams: cfg.teams, prev });
  let live = null, shown = null;   // live = the week on the boards; shown = an earlier playoff week he went back to, { sb, prev }

  function draw(sb, prev) {
    const m = model(sb, prev);
    live = m; curWeek = Number(m.week) || 0;
    stack.dataset.phase = m.phase; po.dataset.phase = m.phase;
    if (m.phase === 'season') { delete stack.dataset.past; shown = null; }
    po.hidden = m.phase === 'season';
    if (m.phase !== 'season' && !shown) paint();
    if (!stack.dataset.past) place(m.phase);
  }

  // the board itself: the live week, or the earlier playoff week in `shown`
  function paint() {
    const m = shown ? model(shown.sb, shown.prev) : live;
    const old = po.querySelector('.ch-hero');
    const keep = [document.getElementById('s4n')].filter((e) => e && e.parentNode === po);
    keep.forEach((e) => e.remove());   // keep them out of the redraw (they go back under the banner)
    po.innerHTML = playoffHtml(m, { site: po.dataset.site, crowned: cfg.crowned || !!force, data: D, cup, banner, past: !!shown });
    po.querySelector('.pyo-hd')?.after(...keep);
    crown(old);
    ago();
  }

  async function load() {
    if (force) { const [sb, prev] = demo(force); if (force !== 'off') window.S4_PO_DEMO = { sb, prev }; return draw(sb, prev); }   // S4_PO_DEMO: the match-up drawer shows the same made-up week
    const sb = await getJson('scoreboard.json');
    if (!sb) return;
    if (Number(sb.week) > Number(cfg.regularWeeks)) await seeds();
    draw(sb, Number(sb.week) > Number(cfg.regularWeeks) + 1 ? await prevResults(sb.week - 1) : {});
  }

  // made-up playoff weeks from the seeds (?po=...)
  function demo(f) {
    const reg = Number(cfg.regularWeeks) || 15;
    if (f === 'off') return [{ week: reg, status: 'live', matchups: [] }, {}];
    const by = Object.entries(cfg.seeds).sort((a, b) => a[1] - b[1]).map((e) => e[0]);
    const st = /p$/.test(f) ? 'pregame' : /f$/.test(f) ? 'final' : 'live';
    const live = st === 'live', pre = st === 'pregame';
    let i = 0;
    const side = (k) => { i++; const sc = pre ? 0 : 88 + ((i * 37) % 61) + (i % 3) * .48;
      return { name: k.toUpperCase(), face: k, score: +sc.toFixed(2), projected: 118 + (i * 7) % 20, live_projected: +(sc + (live ? 14 + i % 9 : 0)).toFixed(2), left: live ? i % 4 : 0 }; };
    const g = (x, y) => ({ home: side(by[x]), away: side(by[y]) });
    const updated = new Date(Date.now() - 3 * 60000).toISOString();
    if (f.startsWith('16')) return [{ week: reg + 1, status: st, updated, matchups: [g(0, 3), g(1, 2), g(4, 7), g(5, 6)] }, {}];
    // title week: 1 and 2 won their semis, 5 and 6 won theirs
    const prev = {}; [0, 1, 4, 5].forEach((x) => { prev[by[x]] = 'W'; }); [3, 2, 7, 6].forEach((x) => { prev[by[x]] = 'L'; });
    return [{ week: reg + 2, status: st, updated, matchups: [g(0, 1), g(2, 3), g(4, 5), g(6, 7)] }, prev];
  }

  // Earlier weeks (owner, Dec 2026): the back arrow steps through the playoff weeks on this same board (week 17 -> the week 16
  // bracket, final); before the first playoff week it swaps in the scoreboard widget (its own week archive: match-ups, bonus
  // board, high score), whose forward arrow from the last regular week brings the bracket back.
  const sbw = () => document.querySelector('[data-widget="scoreboard"]');
  const shownWeek = () => Number((sbw()?.querySelector('#rbWeek')?.textContent || '').replace(/\D+/g, '')) || 0;
  const reg = Number(cfg.regularWeeks) || 0;
  let curWeek = 0, busy = false;

  // the playoff board on week n (the live one when n is the week on the boards)
  async function board(n) {
    if (n >= curWeek) shown = null;
    else if (force) shown = { sb: demo(`${n}f`)[0], prev: {} };
    else {
      const [w, prev] = await Promise.all([getJson(`weeks/w${n}.json`), n > reg + 1 ? prevResults(n - 1) : {}]);
      if (!w) return false;
      shown = { sb: { ...w, status: 'final' }, prev };
    }
    paint();
    return true;
  }
  // the scoreboard widget on week n: its own arrows, a step at a time (each one loads that week's file)
  async function widgetTo(n) {
    for (let i = 0; i < 20 && shownWeek() !== n; i++) {
      const was = shownWeek();
      sbw()?.querySelector(was > n ? '#rbPrev' : '#rbNext')?.click();
      for (let t = 0; t < 60 && shownWeek() === was; t++) await new Promise((ok) => setTimeout(ok, 50));
      if (shownWeek() === was) return false;
    }
    return shownWeek() === n;
  }
  const once = async (f) => { if (busy) return; busy = true; try { await f(); } finally { busy = false; } };

  po.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pyo-back],[data-pyo-next]');
    if (!b) return;
    const next = b.hasAttribute('data-pyo-next'), n = (shown ? Number(shown.sb.week) : curWeek) + (next ? 1 : -1);
    once(async () => {
      if (n > reg) {
        const y = b.getBoundingClientRect().top;
        if (!await board(n)) return;
        const to = po.querySelector(next ? '[data-pyo-next]:not(:disabled)' : '[data-pyo-back]') || po.querySelector('[data-pyo-back]');
        to?.focus({ preventScroll: true });
        if (to) scrollBy(0, to.getBoundingClientRect().top - y);
        return;
      }
      if (!sbw() || !await widgetTo(n)) return;
      stack.dataset.past = '1'; place('season');
      requestAnimationFrame(() => (sbw().querySelector('.rb__nav') || sbw()).scrollIntoView({ block: 'center' }));
    });
  });
  document.addEventListener('click', (e) => {
    if (!stack.dataset.past || !e.target.closest('[data-widget="scoreboard"] #rbNext')) return;
    const n = shownWeek() + 1;
    if (n <= reg) return;   // still in the regular season: the widget steps on its own
    e.preventDefault(); e.stopPropagation();   // the widget stays on the last regular week behind the bracket
    once(async () => {
      if (!await board(n)) return;
      delete stack.dataset.past; place(stack.dataset.phase || 'season');
      requestAnimationFrame(() => po.scrollIntoView({ block: 'start' }));
    });
  }, true);

  // the build may have drawn a phase already; place the notices for it, then go live
  place(po.dataset.phase || 'season');
  load();
  if (!force) setInterval(load, (PLAYOFFS.refreshS || 60) * 1000);
  setInterval(ago, 30000);
}
