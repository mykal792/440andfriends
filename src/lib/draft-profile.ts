// The DRAFT drawer on a profile: one manager's draft history, built in the browser from
// 440-data docs/history/drafts.json (pull_drafts.py: every pick of every season, with the
// player's season points and the position's top scorer starred) and seasons.json (finish).
//
//   Draft Rank / Most Drafted / Medalists Drafted / Favorite Team
//   Draft Rank: each season, a manager's draft = the sum of his picks' injury-adjusted DVS;
//   the season's drafts are ranked, and the career rank orders managers by their average
//   season draft value. Only `ranked` managers (the members with a profile) are ranked.
//   Best + Worst Picks   Draft Value Score (VORP over what the pick usually brings), see below
//   Draft Selections     every season's picks, years down the left (chips on phones)

type Pick = { pick: number; round: number; manager: string | null; player: string; pos: string; nfl: string; pts: number | null; star?: boolean;
  g?: number; vorp?: number; exp?: number; dvs?: number; adj?: number };
type DSeason = { season: number; picks: Pick[] };

import { pickGrade, posRanks, gradeTone, seasonGrades, GRADE_KEY } from './draft-value.js';
import { I_PATH } from './info-mark.js';
import './pill-snap.js';
export const POS_COLOR: Record<string, string> = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
const STAR_D = 'M9.03,2.91l.96,2.96c.07.21.27.36.49.36h3.11c.5,0,.71.64.31.94l-2.52,1.83c-.18.13-.26.37-.19.58l.96,2.96c.16.48-.39.88-.8.58l-2.52-1.83c-.18-.13-.43-.13-.61,0l-2.52,1.83c-.41.3-.96-.1-.8-.58l.96-2.96c.07-.21,0-.45-.19-.58l-2.52-1.83c-.41-.3-.2-.94.31-.94h3.11c.23,0,.42-.14.49-.36l.96-2.96c.16-.48.83-.48.99,0Z';
// the season's top scorer at QB/RB/WR/TE (the whole-season Dot Pot): its name, in one place
export const STAR_NAME = 'Season Medalist';
// team code -> the name to write ("49ERS")
const NFL_NAME: Record<string, string> = {
  ARI: 'Cardinals', ATL: 'Falcons', BAL: 'Ravens', BUF: 'Bills', CAR: 'Panthers', CHI: 'Bears', CIN: 'Bengals', CLE: 'Browns',
  DAL: 'Cowboys', DEN: 'Broncos', DET: 'Lions', GB: 'Packers', HOU: 'Texans', IND: 'Colts', JAX: 'Jaguars', KC: 'Chiefs',
  LAC: 'Chargers', SD: 'Chargers', LAR: 'Rams', STL: 'Rams', LV: 'Raiders', OAK: 'Raiders', MIA: 'Dolphins', MIN: 'Vikings',
  NE: 'Patriots', NO: 'Saints', NYG: 'Giants', NYJ: 'Jets', PHI: 'Eagles', PIT: 'Steelers', SF: '49ers', SEA: 'Seahawks',
  TB: 'Buccaneers', TEN: 'Titans', WAS: 'Commanders',
};
// team code -> its city, written small over the nickname
const NFL_CITY: Record<string, string> = {
  ARI: 'Arizona', ATL: 'Atlanta', BAL: 'Baltimore', BUF: 'Buffalo', CAR: 'Carolina', CHI: 'Chicago', CIN: 'Cincinnati', CLE: 'Cleveland',
  DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GB: 'Green Bay', HOU: 'Houston', IND: 'Indianapolis', JAX: 'Jacksonville', KC: 'Kansas City',
  LAC: 'Los Angeles', SD: 'San Diego', LAR: 'Los Angeles', STL: 'St. Louis', LV: 'Las Vegas', OAK: 'Oakland', MIA: 'Miami', MIN: 'Minnesota',
  NE: 'New England', NO: 'New Orleans', NYG: 'New York', NYJ: 'New York', PHI: 'Philadelphia', PIT: 'Pittsburgh', SF: 'San Francisco', SEA: 'Seattle',
  TB: 'Tampa Bay', TEN: 'Tennessee', WAS: 'Washington',
};
const MEDAL: Record<number, string> = { 1: '#f6c835', 2: '#e2e2e2', 3: '#cd905e' };
// a long name that won't fit beside the grade: first initial + last name ("C. McCaffrey")
const shortName = (n: string) => { const w = n.trim().split(/\s+/); return w.length > 1 ? w[0][0] + '. ' + w.slice(1).join(' ') : n; };
// the (i) note on Best / Worst Draft Picks
const INFO_BEST = `<b>How picks are graded</b><p>How much he outscored a replacement player at his position, compared with what that draft slot usually brings in this league.</p><p><b>50</b> = what the slot usually brings. <b>100</b> = the best pick in league history.</p><p>RB9 &rarr; RB1 = drafted as the 9th RB, finished 1st.</p>${GRADE_KEY}`;
const INFO_WORST = `<b>How picks are graded</b><p>Same 0 to 100 grade. <b>50</b> = what the slot usually brings. <b>0</b> = the worst pick in league history.</p><p>Games missed hurt don't count against him. Players with 4+ games only.</p><p>WR9 &rarr; WR27 = drafted as the 9th WR, finished 27th.</p>${GRADE_KEY}`;
const info = (k: string, html: string) => `<button type="button" class="dp-info" aria-label="What this means" aria-expanded="false" aria-controls="dp-tip-${k}"><svg viewBox="0 0 10 10" aria-hidden="true">${I_PATH}</svg></button><div class="dp-tip" id="dp-tip-${k}" role="note" hidden>${html}</div>`;

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const posKey = (p: string) => (p === 'DST' || p === 'D/ST' ? 'DEF' : (p || '').split(',')[0]);
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// a position pill: Rotundo letters, white, on the position's color (sized by the page's CSS)
export function posPill(pos: string) {
  const k = posKey(pos);
  return `<span class="dp-pill" style="background:${POS_COLOR[k] || '#989898'}">${esc(k === 'DEF' ? 'DST' : k || '-')}</span>`;
}
const star = (pos: string) => `<svg class="dp-star" viewBox="0 0 16.92 16.92" role="img" aria-label="season medalist"><circle cx="8.46" cy="8.46" r="8.46" fill="${POS_COLOR[posKey(pos)] || '#333'}"/><path d="${STAR_D}" fill="#fff"/></svg>`;

// every ranked manager's draft, season by season, and the career order (average season value)
function draftRanks(drafts: { seasons: DSeason[] }, finished: Record<number, boolean>, ranked: Set<string>) {
  const byYear: Record<number, Record<string, number>> = {};   // season -> manager -> his rank that season
  const sum: Record<string, { v: number; n: number }> = {};
  for (const s of drafts.seasons || []) {
    if (!finished[s.season]) continue;
    const tot: Record<string, number> = {};
    for (const p of s.picks) {
      const v = p.adj ?? p.dvs;
      if (v == null || !p.manager || !ranked.has(p.manager)) continue;
      tot[p.manager] = (tot[p.manager] || 0) + v;
    }
    const order = Object.entries(tot).sort((a, b) => b[1] - a[1]);
    if (!order.length) continue;
    byYear[s.season] = Object.fromEntries(order.map(([m], i) => [m, i + 1]));
    for (const [m, v] of order) { const c = (sum[m] = sum[m] || { v: 0, n: 0 }); c.v += v; c.n++; }
  }
  const career = Object.entries(sum).sort((a, b) => b[1].v / b[1].n - a[1].v / a[1].n).map(([m]) => m);
  return { byYear, career };
}

export function draftProfile(who: string, drafts: { seasons: DSeason[] }, seasons: any, rankedKeys?: string[]) {
  const finish: Record<number, number> = {};
  const finished: Record<number, boolean> = {};
  for (const s of seasons?.seasons || []) {
    finished[s.season] = !!s.finished;
    const t = (s.teams || []).find((x: any) => x.manager === who);
    if (t && s.finished) finish[s.season] = t.final_rank;
  }
  const years = (drafts.seasons || []).map((s) => ({ ...s, mine: s.picks.filter((p) => p.manager === who) })).filter((s) => s.mine.length).sort((a, b) => b.season - a.season);
  if (!years.length) return null;

  // Draft Value Score (the commish's method; 440-data draft_value.py writes it on every pick):
  //   VORP = (points per game - replacement points per game) x games, replacement = the 12th
  //   QB/TE/K/DST, the 30th RB/WR by points per game that season; DVS = VORP - what that overall
  //   pick usually brings (the other seasons, +/-7 picks). Best = highest DVS. Worst = lowest
  //   injury-adjusted DVS (games missed hurt don't count against him), 4+ games played.
  // dr/fr (RB8 drafted -> RB2 finish) stay as the caption.
  type V = { p: Pick; year: number; dr: number; fr: number; best: number; worst: number; ok: boolean; slot: string };
  const vals: V[] = [];
  for (const s of years) {
    if (!finished[s.season]) continue;
    const rk = posRanks(s);
    const teams = new Set(s.picks.filter((p) => p.round === 1).map((p) => p.manager)).size || 10;
    for (const p of s.mine) {
      if (p.dvs == null) continue;
      const { dr, fr } = rk.get(p)!;
      vals.push({ p, year: s.season, dr, fr, best: Math.round(p.dvs), worst: Math.round(p.adj ?? p.dvs), ok: (p.g ?? 0) >= 4,
        slot: p.round + '.' + (((p.pick - 1) % teams) + 1) });
    }
  }
  // the score as a 0-100 grade: 50 = exactly what that slot usually brings, 100 = the best pick in
  // league history (DVS), 0 = the worst (injury-adjusted DVS, 4+ games)
  // (src/lib/draft-value.js, shared with The Draft page)
  const grade: (v: number) => number = pickGrade(drafts, (y: number) => !!finished[y]);
  // top 5 each, over every pick (ALL) and at each position (owner: both, the switch picks one)
  const POS_TABS = ['ALL', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  const lists = POS_TABS.map((pos) => {
    const mine = pos === 'ALL' ? vals : vals.filter((v) => posKey(v.p.pos) === pos);
    return { pos,
      best: mine.slice().sort((a, b) => b.best - a.best).slice(0, 10).map((v) => ({ ...v, gain: grade(v.p.dvs!) })),
      worst: mine.filter((v) => v.ok).sort((a, b) => a.worst - b.worst).slice(0, 10).map((v) => ({ ...v, gain: grade(v.p.adj ?? v.p.dvs!) })) };
  }).filter((l) => l.pos === 'ALL' || l.best.length);
  // his draft score each season (0-100, the whole draft) and the average over his finished drafts
  const SG = seasonGrades(drafts, (y: number) => !!finished[y]);
  const myScores = years.map((s) => ({ y: s.season, g: SG.grade(s.season, who) })).filter((x): x is { y: number; g: number } => x.g != null);
  const avgScore = myScores.length ? Math.round(myScores.reduce((a, x) => a + x.g, 0) / myScores.length) : null;
  // where each of his drafts ranked in the league that season (#1 = the best draft that year)
  const seasonRank = (y: number) => { const t = SG.totals.filter((x: { year: number }) => x.year === y).sort((a: { grade: number }, b: { grade: number }) => b.grade - a.grade);
    return { r: t.findIndex((x: { who: string }) => x.who === who) + 1, n: t.length }; };
  // the seasons his draft was the league's best (#1 of the year), for the Draft Scores callout
  const no1Years = myScores.filter((x) => seasonRank(x.y).r === 1).map((x) => x.y).sort((a, b) => a - b);
  const bestRank = myScores.reduce<{ r: number; y: number } | null>((a, x) => { const r = seasonRank(x.y).r; return !a || r < a.r || (r === a.r && x.y > a.y) ? { r, y: x.y } : a; }, null);
  const bestScore = myScores.length ? myScores.reduce((a, x) => (x.g > a.g || (x.g === a.g && x.y > a.y) ? x : a)) : null;

  // most drafted player, most drafted NFL team, medalists
  const cnt: Record<string, { n: number; pos: string; yrs: number[] }> = {}, teamN: Record<string, number> = {}, teamCity: Record<string, string> = {};
  for (const s of years) for (const p of s.mine) {
    if (posKey(p.pos) !== 'DEF') { const c = (cnt[p.player] = cnt[p.player] || { n: 0, pos: p.pos, yrs: [] }); c.n++; c.yrs.push(s.season); }
    if (p.nfl) { const t = NFL_NAME[p.nfl] || p.nfl; teamN[t] = (teamN[t] || 0) + 1; if (!teamCity[t]) teamCity[t] = NFL_CITY[p.nfl] || ''; }
  }
  const top = Object.entries(cnt).sort((a, b) => b[1].n - a[1].n || Math.max(...b[1].yrs) - Math.max(...a[1].yrs))[0];
  const fav = Object.entries(teamN).sort((a, b) => b[1] - a[1])[0];

  // Draft Rank: his place among the ranked managers, and his best season(s)
  const ranked = new Set(rankedKeys && rankedKeys.length ? rankedKeys : drafts.seasons.flatMap((x) => x.picks.map((p) => p.manager || '')).filter(Boolean));
  const { byYear, career } = draftRanks(drafts, finished, ranked);
  const myRank = career.indexOf(who) + 1;
  const myYears = Object.entries(byYear).filter(([, r]) => r[who]).map(([y, r]) => ({ y: +y, r: r[who] }));
  const topR = myYears.length ? Math.min(...myYears.map((x) => x.r)) : 0;
  const topYears = myYears.filter((x) => x.r === topR).map((x) => x.y).sort((a, b) => a - b);
  // the four top boxes share four lines (title / small line over the big one / big / caption) so
  // their big numbers and captions line up across the row
  const card = (title: string, pre: string, big: string, cap: string, cls = '') =>
    `<section class="dp-card dp-c dp-top${cls}"><h3>${title}</h3><div class="dp-mid${pre ? '' : ' solo'}">${pre ? `<div class="dp-pre">${pre}</div>` : ''}${big}</div><p class="dp-cap">${cap}</p></section>`;
  const rankCard = myRank
    ? card('DRAFT RANK', '', `<div class="dp-num"><span>#${myRank}</span></div>`, `Best draft: #${topR}<br>${topYears.length}&times; &middot; ${topYears.join(' &middot; ')}`, ' dp-rankc')
    : card('DRAFT RANK', '', '<div class="dp-num"><span>-</span></div>', 'Not ranked yet', ' dp-rankc');

  const N = years.length;
  // Show more / less: the site's one drop-down arrow (DESIGN.md > Drop-down arrows)
  const ARROW = '<svg class="dp-moreA" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';
  const more = (what: string, closed: string, open: string) => `<button type="button" class="dp-more" data-more="${what}" aria-expanded="false" data-closed="${closed}" data-open="${open}"><span>${closed}</span>${ARROW}</button>`;
  const anyX = lists.some((l) => l.best.length > 5 || l.worst.length > 5);
  const tile = (v: V & { gain: number }, i = 0) => `<li${i >= 5 ? ' data-x' : ''}>
      ${posPill(v.p.pos)}
      <div class="dp-who"><b data-full="${esc(v.p.player)}" data-short="${esc(shortName(v.p.player))}">${esc(v.p.player)}</b><small>${v.year} &middot; PICK ${v.slot}${v.p.nfl ? ` &middot; <span class="dp-tag">${esc(v.p.nfl)}</span>` : ''}</small></div>
      <span class="dp-mv">${posKey(v.p.pos)}${v.dr} <i aria-hidden="true">&rarr;</i> ${posKey(v.p.pos)}${v.fr}</span>
      <em class="dp-grade ${gradeTone(v.gain)}">${v.gain}</em>
    </li>`;

  const chip = (y: number) => `<span>${y}</span>${MEDAL[finish[y]] ? `<i style="background:${MEDAL[finish[y]]}"></i>` : ''}`;
  const el = document.createElement('div');
  el.className = 'dp';
  el.innerHTML = `
    <h2 class="dp-sec">DRAFT STATS</h2>
    <div class="dp-stats">
      ${avgScore != null
        ? card('DRAFT SCORE', '', `<div class="dp-num"><span class="dp-gbig ${gradeTone(avgScore)}">${avgScore}</span></div><p class="dp-scap">Best: ${bestScore!.y} &middot; ${bestScore!.g}</p>`, '', ' dp-scorec')
        : card('DRAFT SCORE', '', '<div class="dp-num"><span>-</span></div><p class="dp-scap">After his first season</p>', '', ' dp-scorec')}
      ${rankCard}
      ${top ? card('MOST DRAFTED', posPill(top[1].pos), `<b class="dp-name">${esc(top[0])}</b>`, `${top[1].n}&times; &middot; ${top[1].yrs.sort().join(' &middot; ')}`, ' dp-most') : card('MOST DRAFTED', '', '-', '', ' dp-most')}
      ${fav ? card('MOST DRAFTED TEAM', `<span class="dp-city">${esc(teamCity[fav[0]] || '')}</span>`, `<div class="dp-num dp-team"><span>${esc(fav[0]).toUpperCase()}</span></div>`, `${fav[1]} players drafted`, ' dp-teamc') : card('MOST DRAFTED TEAM', '', '-', '', ' dp-teamc')}
    </div>
    ${lists.length > 1 ? `<div class="dp-pos" role="group" aria-label="Best and worst picks at"><span class="dp-posk" aria-hidden="true"></span>${lists.map((l, i) =>
      `<button type="button" data-pos="${l.pos}" aria-pressed="${i === 0}" style="--pc:${l.pos === 'ALL' ? '#333' : POS_COLOR[l.pos]}">${l.pos === 'DEF' ? 'DST' : l.pos}</button>`).join('')}</div>` : ''}
    <div class="dp-two">
      <section class="dp-card"><h3>BEST PICKS</h3>${info('best', INFO_BEST)}${lists.map((l, i) => `<ol class="dp-list" data-pos="${l.pos}"${i ? ' hidden' : ''}>${l.best.map((v, i) => tile(v, i)).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol>`).join('')}${anyX ? more('picks', 'Top 10', 'Top 5') : ''}</section>
      <section class="dp-card"><h3>WORST PICKS</h3>${info('worst', INFO_WORST)}${lists.map((l, i) => `<ol class="dp-list" data-pos="${l.pos}"${i ? ' hidden' : ''}>${l.worst.map((v, i) => tile(v, i)).join('') || '<li class="dp-none">None with 4+ games yet</li>'}</ol>`).join('')}${anyX ? more('picks', 'Top 10', 'Top 5') : ''}</section>
    </div>
    ${myScores.length ? `<section class="dp-scwrap">
      <h2 class="dp-sec">DRAFT SCORES</h2>
      <div class="dp-card dp-scores">
        <div class="dp-schd"><h3>BY SEASON</h3><span class="dp-tsw dp-sort" role="group" aria-label="Sort by"><i class="dp-tswk" aria-hidden="true"></i><button type="button" data-v="year" aria-pressed="true">YEAR</button><button type="button" data-v="score" aria-pressed="false">SCORE</button></span></div>
        <div class="dp-sc1${no1Years.length ? '' : ' none'}"><span class="dp-sc1n">#1</span><p>${no1Years.length
          ? `<b>Best draft in the league ${no1Years.length === 1 ? 'once' : `${no1Years.length} times`}</b><span class="dp-sc1y">${no1Years.map((y) => `<i>${y}</i>`).join('')}</span>`
          : `<b>Never the league's best draft yet</b><span class="dp-sc1t">Closest: #${bestRank!.r} in ${bestRank!.y}</span>`}</p></div>
        <ol class="dp-sclist" style="--rows:${Math.ceil(myScores.length / 2)}">${myScores.map((x) => { const k = seasonRank(x.y);
          return `<li data-y="${x.y}" data-g="${x.g}"><b class="dp-scy">${x.y}</b>${MEDAL[finish[x.y]] ? `<i class="dp-scm" style="background:${MEDAL[finish[x.y]]}"></i>` : '<i class="dp-scm"></i>'}<span class="dp-scbar"><span class="${gradeTone(x.g)}" style="width:${Math.max(3, x.g)}%"></span></span><small class="dp-scr${k.r === 1 ? ' top' : ''}">#${k.r} of ${k.n}</small><em class="dp-grade ${gradeTone(x.g)}">${x.g}</em></li>`; }).join('')}</ol>
        ${myScores.length > 5 ? more('scores', `All ${myScores.length} seasons`, 'Last 5') : ''}
      </div>
    </section>` : ''}
    <section class="dp-selwrap">
      <h2 class="dp-sec">DRAFT SELECTIONS</h2>
      <p class="dp-key"><span><i style="background:${MEDAL[1]}"></i>League Champion</span><span><i style="background:${MEDAL[2]}"></i>2nd Place</span><span><i style="background:${MEDAL[3]}"></i>3rd Place</span><span>${star('QB')}${STAR_NAME} (position's top scorer)</span><span class="dp-tsw" role="group" aria-label="Last column shows"><i class="dp-tswk" aria-hidden="true"></i><button type="button" data-v="team" aria-pressed="true">TEAM</button><button type="button" data-v="score" aria-pressed="false">SCORE</button></span></p>
      <div class="dp-sel">
        <nav class="dp-card dp-years" aria-label="Seasons"><h3>YEARS</h3><div class="dp-ylist"><span class="dp-yknob" aria-hidden="true"></span>${years.map((s, i) => `<button type="button" data-y="${s.season}" aria-pressed="${i === 0}">${chip(s.season)}<span class="dp-yw" aria-hidden="true">${chip(s.season)}</span></button>`).join('')}</div></nav>
        <div class="dp-card dp-year"></div>
      </div>
    </section>`;

  const box = el.querySelector('.dp-year') as HTMLElement;
  // Top 10 / All seasons: both Best + Worst open together; the score list's button label follows the sort
  el.querySelectorAll<HTMLButtonElement>('.dp-more').forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    const host = (b.dataset.more === 'picks' ? el.querySelector('.dp-two') : b.closest('.dp-scores')) as HTMLElement;
    host.classList.toggle('more', open);
    host.querySelectorAll<HTMLButtonElement>(`.dp-more[data-more="${b.dataset.more}"]`).forEach((x) => {
      x.setAttribute('aria-expanded', String(open)); x.querySelector('span')!.textContent = open ? x.dataset.open! : x.dataset.closed!; });
    if (!open) { const r = host.getBoundingClientRect(); if (r.top < 0) host.scrollIntoView({ block: 'start' }); }
  }));
  // Draft scores: Year | Score sorts the season rows (newest first / best first), the pill slides
  const srt = el.querySelector<HTMLElement>('.dp-sort');
  if (srt) {
    const k = srt.querySelector<HTMLElement>('.dp-tswk')!, bs = Array.from(srt.querySelectorAll<HTMLElement>('button')), list = el.querySelector<HTMLElement>('.dp-sclist')!;
    const put = (v: string, slide: boolean) => {
      bs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
      const b = bs.find((x) => x.dataset.v === v)!;
      if (!slide) k.style.transition = 'none';
      k.style.width = b.offsetWidth + 'px'; k.style.transform = `translateX(${b.offsetLeft}px)`;
      if (!slide) { void k.offsetWidth; k.style.transition = ''; }
      const rows = Array.from(list.children) as HTMLElement[];
      const mb = el.querySelector<HTMLButtonElement>('.dp-more[data-more="scores"]');
      if (mb) { mb.dataset.open = v === 'score' ? 'Top 5' : 'Last 5'; if (mb.getAttribute('aria-expanded') === 'true') mb.querySelector('span')!.textContent = mb.dataset.open; }
      rows.sort((a, c) => v === 'score' ? (+c.dataset.g! - +a.dataset.g!) || (+c.dataset.y! - +a.dataset.y!) : +c.dataset.y! - +a.dataset.y!).forEach((r) => list.appendChild(r));
    };
    bs.forEach((b) => b.addEventListener('click', () => put(b.dataset.v!, true)));
    new ResizeObserver(() => put(bs.find((b) => b.getAttribute('aria-pressed') === 'true')!.dataset.v!, false)).observe(srt);
  }
  // move only the chip row sideways (element.scrollTo smooth can scroll the drawer too on iPhone)
  let slideRaf = 0;
  const slideTo = (list: HTMLElement, to: number) => {
    cancelAnimationFrame(slideRaf);
    to = Math.max(0, Math.min(to, list.scrollWidth - list.clientWidth));
    const from = list.scrollLeft, t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 300), e = 1 - Math.pow(1 - k, 3);
      list.scrollLeft = from + (to - from) * e;
      if (k < 1) slideRaf = requestAnimationFrame(step);
    };
    slideRaf = requestAnimationFrame(step);
  };
  // the year's picks: the rows are filled in place (same elements), and the drawer's scroll is held
  // where it was, so switching years never moves the page
  box.innerHTML = `<div class="dp-yhd"><b></b><span></span><div class="dp-sg" hidden><small>DRAFT SCORE</small><strong class="dp-grade"></strong></div><em hidden>IN PROGRESS</em></div>
      <div class="dp-colhd"><span></span><span>PLAYER</span><span class="dp-ymv"></span><span>POS</span><span><span class="tm">TEAM</span><span class="sc">SCORE</span></span></div><ol class="dp-picks"></ol>`;
  // Team | Score: the last column shows the NFL team or each pick's 0-100 grade (the same switch as the year pages, kept per device)
  const tsw = el.querySelector<HTMLElement>('.dp-key .dp-tsw')!, tknob = tsw.querySelector<HTMLElement>('.dp-tswk')!, tbs = Array.from(tsw.querySelectorAll<HTMLElement>('button'));
  const setShow = (v: string, slide: boolean) => {
    box.dataset.show = v;
    tbs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    const b = tbs.find((x) => x.dataset.v === v)!;
    if (!slide) tknob.style.transition = 'none';
    tknob.style.width = b.offsetWidth + 'px'; tknob.style.transform = `translateX(${b.offsetLeft}px)`;
    if (!slide) { void tknob.offsetWidth; tknob.style.transition = ''; }
    try { localStorage.setItem('dr-show', v); } catch {}
  };
  let show0 = 'team'; try { show0 = localStorage.getItem('dr-show') === 'score' ? 'score' : 'team'; } catch {}
  box.dataset.show = show0;
  tbs.forEach((b) => b.addEventListener('click', () => setShow(b.dataset.v!, true)));
  new ResizeObserver(() => setShow(box.dataset.show || 'team', false)).observe(tsw);
  const ol = box.querySelector('.dp-picks') as HTMLElement;
  const scroller = () => { let n: HTMLElement | null = el.parentElement; while (n && !/(auto|scroll)/.test(getComputedStyle(n).overflowY)) n = n.parentElement; return n; };
  let userMoved = false;
  ['touchmove', 'wheel', 'keydown'].forEach((e) => el.addEventListener(e, () => { userMoved = true; }, { passive: true }));
  const hold = (sc: HTMLElement | null) => {
    if (!sc) return;
    const top = sc.scrollTop, until = performance.now() + 700;
    userMoved = false;
    const keep = () => { if (userMoved) return; if (sc.scrollTop !== top) sc.scrollTop = top; if (performance.now() < until) requestAnimationFrame(keep); };
    keep();
  };
  const show = (y: number) => {
    const sc = scroller();
    hold(sc);
    const s = years.find((x) => x.season === y)!;
    (box.querySelector('.dp-yhd b') as HTMLElement).textContent = String(y);
    (box.querySelector('.dp-yhd span') as HTMLElement).textContent = ord(s.mine[0].pick).toUpperCase() + ' PICK';
    (box.querySelector('.dp-yhd em') as HTMLElement).hidden = !!finished[y];
    const sg = SG.grade(y, who), sgw = box.querySelector('.dp-sg') as HTMLElement, sgb = sgw.querySelector('strong') as HTMLElement;
    sgw.hidden = sg == null;
    if (sg != null) { sgb.textContent = String(sg); sgb.className = 'dp-grade ' + gradeTone(sg); }
    const rk = finished[y] ? posRanks(s) : null;   // "RB2 -> RB7" (iPad/desktop only; phones hide it)
    const pg = (p: Pick) => (finished[y] && p.dvs != null ? grade(p.dvs) : null);
    const rows = s.mine.map((p, i) => { const g = pg(p);
      return `<span class="dp-rd">${i + 1}</span><span class="dp-nm">${esc(p.player)}${p.star ? star(p.pos) : ''}</span><span class="dp-ymv">${(() => { const r = rk?.get(p); return r && r.fr ? `${posKey(p.pos)}${r.dr} <i aria-hidden="true">&rarr;</i> ${posKey(p.pos)}${r.fr}` : ''; })()}</span>${posPill(p.pos)}<span class="dp-tm"><span class="tm">${esc(p.nfl)}</span>${g == null ? '<span class="sc dp-nog">&ndash;</span>' : `<em class="dp-grade sc ${gradeTone(g)}">${g}</em>`}</span>`; });
    while (ol.children.length > rows.length) ol.lastElementChild!.remove();
    while (ol.children.length < rows.length) ol.appendChild(document.createElement('li'));
    rows.forEach((h, i) => { const li = ol.children[i] as HTMLElement; if (li.innerHTML !== h) li.innerHTML = h; });
    if (sc) hold(sc);
    el.querySelectorAll<HTMLElement>('.dp-years button').forEach((b) => {
      const on = +b.dataset.y! === y; b.setAttribute('aria-pressed', String(on));
      const list = b.parentElement!;                                  // phones: keep the chip in view
      if (on && list.scrollWidth > list.clientWidth) slideTo(list, b.offsetLeft - list.clientWidth / 2 + b.offsetWidth / 2);
    });
  };
  // the charcoal pill slides to the picked year (down the column on desktop, across the chips on phones);
  // each chip's white copy is clipped to wherever the pill is, every frame
  const knob = el.querySelector<HTMLElement>('.dp-yknob')!;
  const btns = Array.from(el.querySelectorAll<HTMLElement>('.dp-years button'));
  let k = { x: 0, y: 0, w: 0, h: 0 }, knobRaf = 0;
  const draw = () => {
    knob.style.transform = `translate(${k.x}px,${k.y}px)`; knob.style.width = k.w + 'px'; knob.style.height = k.h + 'px';
    for (const b of btns) {
      const w = b.querySelector('.dp-yw') as HTMLElement, bx = b.offsetLeft, by = b.offsetTop, bw = b.offsetWidth, bh = b.offsetHeight;
      const l = Math.max(0, k.x - bx), r = Math.max(0, bx + bw - k.x - k.w), t = Math.max(0, k.y - by), btm = Math.max(0, by + bh - k.y - k.h);
      w.style.clipPath = l + r >= bw || t + btm >= bh ? 'inset(50%)' : `inset(${t}px ${r}px ${btm}px ${l}px round ${k.h / 2}px)`;
    }
  };
  const place = (anim: boolean) => {
    const b = el.querySelector<HTMLElement>('.dp-years button[aria-pressed=true]');
    if (!b) return;
    const to = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
    cancelAnimationFrame(knobRaf);
    if (!anim || !k.w || matchMedia('(prefers-reduced-motion: reduce)').matches) { k = to; draw(); return; }
    const from = { ...k }, t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 300), e = 1 - Math.pow(1 - p, 3);
      k = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: from.w + (to.w - from.w) * e, h: from.h + (to.h - from.h) * e };
      draw();
      if (p < 1) knobRaf = requestAnimationFrame(step);
    };
    knobRaf = requestAnimationFrame(step);
  };
  btns.forEach((b) => b.addEventListener('click', () => { show(+b.dataset.y!); place(true); }));
  new ResizeObserver(() => place(false)).observe(knob.parentElement!);
  // a big word too wide for its box (STEELERS on a narrow box) shrinks to fit
  // Most Drafted's name stays on one line, shrinking as far as 8 units; past that it wraps
  const fitName = () => el.querySelectorAll<HTMLElement>('.dp-name').forEach((n) => {
    n.style.fontSize = ''; n.style.whiteSpace = '';
    const card = n.closest('.dp-top') as HTMLElement, cs = getComputedStyle(card);
    const room = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const f = parseFloat(getComputedStyle(n).fontSize), w = n.scrollWidth, min = (f / 11) * 8;
    if (room > 0 && w > room) { const to = (f * room) / w * 0.97; n.style.fontSize = Math.max(min, to) + 'px'; if (to < min) n.style.whiteSpace = 'normal'; }
  });
  const fit = () => el.querySelectorAll<HTMLElement>('.dp-top .dp-num').forEach((n) => {
    n.style.fontSize = '';
    const card = n.closest('.dp-top') as HTMLElement, cs = getComputedStyle(card);
    const room = card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const w = (n.firstElementChild as HTMLElement).getBoundingClientRect().width;
    if (room > 0 && w > room) n.style.fontSize = (parseFloat(getComputedStyle(n).fontSize) * room) / w * 0.97 + 'px';
  });
  new ResizeObserver(() => { fit(); fitName(); }).observe(el.querySelector('.dp-stats')!);
  // YEARS: a manager with every season gets the full-height column (years spread to the draft box);
  // one with fewer seasons gets that same spacing, so his box is just shorter
  const allSeasons = (drafts.seasons || []).length;
  const sel = el.querySelector('.dp-sel') as HTMLElement, ylist = el.querySelector('.dp-ylist') as HTMLElement;
  let spacing = false;
  const space = () => {
    if (spacing) return; spacing = true;
    sel.classList.remove('short'); ylist.style.gap = '';
    if (years.length < allSeasons && getComputedStyle(ylist).flexDirection === 'column' && btns.length) {
      const h = btns[0].offsetHeight, H = ylist.clientHeight;          // the full column's height
      const gap = (H - allSeasons * h) / Math.max(1, allSeasons - 1);
      if (gap > 0) { sel.classList.add('short'); ylist.style.gap = gap + 'px'; }
    }
    place(false);
    requestAnimationFrame(() => { spacing = false; });
  };
  new ResizeObserver(space).observe(box);
  show(years[0].season);
  // Best / Worst: a name that would run into the "RB9 -> RB1" note drops to its first initial
  const fitPicks = () => el.querySelectorAll<HTMLElement>('.dp-who b[data-full]').forEach((b) => {
    b.textContent = b.dataset.full!; b.classList.remove('wrap');
    if (b.scrollWidth > b.clientWidth + 1) b.textContent = b.dataset.short!;
    if (b.scrollWidth > b.clientWidth + 1) b.classList.add('wrap');      // still too long (tiny screens): two lines, never cut
  });
  new ResizeObserver(fitPicks).observe(el);
  document.fonts?.ready.then(fitPicks);
  // Best / Worst at one position: the pill slides to it (in the position's color), both lists follow
  const pw = el.querySelector<HTMLElement>('.dp-pos');
  if (pw) {
    const pk = pw.querySelector<HTMLElement>('.dp-posk')!, pbs = Array.from(pw.querySelectorAll<HTMLElement>('button'));
    const pick = (b: HTMLElement, slide: boolean) => {
      pbs.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      el.querySelectorAll<HTMLElement>('.dp-two .dp-list').forEach((l) => { l.hidden = l.dataset.pos !== b.dataset.pos; });
      if (!slide) pk.style.transition = 'none';
      pk.style.background = b.style.getPropertyValue('--pc'); pk.style.width = b.offsetWidth + 'px'; pk.style.transform = `translateX(${b.offsetLeft}px)`;
      if (!slide) { void pk.offsetWidth; pk.style.transition = ''; }
      if (slide) fitPicks();
    };
    pbs.forEach((b) => b.addEventListener('click', () => pick(b, true)));
    new ResizeObserver(() => pick(pbs.find((x) => x.getAttribute('aria-pressed') === 'true') || pbs[0], false)).observe(pw);
  }
  // the (i) notes: one open at a time; a tap anywhere else or Escape closes it
  const tips = () => el.querySelectorAll<HTMLElement>('.dp-info');
  const shut = () => tips().forEach((b) => { b.setAttribute('aria-expanded', 'false'); (b.nextElementSibling as HTMLElement).hidden = true; });
  tips().forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = b.getAttribute('aria-expanded') === 'true';
    shut();
    if (!open) { b.setAttribute('aria-expanded', 'true'); (b.nextElementSibling as HTMLElement).hidden = false; }
  }));
  el.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.dp-tip')) shut(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.querySelector('.dp-tip:not([hidden])')) { e.stopPropagation(); shut(); } });
  return el;
}
