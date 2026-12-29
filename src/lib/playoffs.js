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
  function crown(old) {
    const hero = po.querySelector('.ch-hero');
    if (!hero) return;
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
    const out = {};
    if (w && w.status === 'final') for (const m of w.matchups || []) {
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

  function draw(sb, prev) {
    const m = playoffModel({ year: cfg.year, week: sb.week, status: sb.status, updated: sb.updated, matchups: sb.matchups,
      seeds: cfg.seeds, teamNames: cfg.teamNames, records: cfg.records, regularWeeks: cfg.regularWeeks, endWeek: cfg.endWeek, teams: cfg.teams, prev });
    stack.dataset.phase = m.phase; po.dataset.phase = m.phase; curWeek = Number(m.week) || 0;
    if (m.phase === 'season') delete stack.dataset.past;
    po.hidden = m.phase === 'season';
    if (m.phase !== 'season') {
      const old = po.querySelector('.ch-hero');
      const keep = [document.getElementById('s4n')].filter((e) => e && e.parentNode === po);
      keep.forEach((e) => e.remove());   // keep them out of the redraw (place() puts them back under the banner)
      po.innerHTML = playoffHtml(m, { site: po.dataset.site, crowned: cfg.crowned || !!force, data: D, cup, banner });
      po.querySelector('.pyo-hd')?.after(...keep);
      crown(old);
      ago();
    }
    if (!stack.dataset.past) place(m.phase);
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

  // Earlier weeks (owner, Dec 2026): the bracket's back arrow swaps in the scoreboard widget one week back (its own week
  // archive: match-ups, bonus board, high score); its forward arrow from the week before the playoff week brings the bracket back.
  const sbw = () => document.querySelector('[data-widget="scoreboard"]');
  const shownWeek = () => Number((sbw()?.querySelector('#rbWeek')?.textContent || '').replace(/\D+/g, '')) || 0;
  let curWeek = 0;
  po.addEventListener('click', (e) => {
    if (!e.target.closest('[data-pyo-back]')) return;
    const w = sbw(), prev = w?.querySelector('#rbPrev');
    if (!w || !prev) return;
    stack.dataset.past = '1'; place('season');
    prev.click();
    requestAnimationFrame(() => (w.querySelector('.rb__nav') || w).scrollIntoView({ block: 'center' }));
  });
  document.addEventListener('click', (e) => {
    if (!stack.dataset.past || !e.target.closest('[data-widget="scoreboard"] #rbNext')) return;
    if (shownWeek() + 1 < curWeek) return;   // still in the past: the widget steps on its own
    delete stack.dataset.past; place(stack.dataset.phase || 'season');   // the widget goes back to the live week behind the bracket
    requestAnimationFrame(() => po.scrollIntoView({ block: 'start' }));
  }, true);

  // the build may have drawn a phase already; place the notices for it, then go live
  place(po.dataset.phase || 'season');
  load();
  if (!force) setInterval(load, (PLAYOFFS.refreshS || 60) * 1000);
  setInterval(ago, 30000);
}
