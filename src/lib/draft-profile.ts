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
    const byPos: Record<string, Pick[]> = {};
    for (const p of s.picks) (byPos[posKey(p.pos)] = byPos[posKey(p.pos)] || []).push(p);
    const teams = new Set(s.picks.filter((p) => p.round === 1).map((p) => p.manager)).size || 10;
    for (const p of s.mine) {
      if (p.dvs == null) continue;
      const list = byPos[posKey(p.pos)];
      const dr = list.indexOf(p) + 1;
      const fr = list.filter((q) => (q.pts ?? -1e9) > (p.pts ?? -1e9)).length + 1;
      vals.push({ p, year: s.season, dr, fr, best: Math.round(p.dvs), worst: Math.round(p.adj ?? p.dvs), ok: (p.g ?? 0) >= 4,
        slot: p.round + '.' + (((p.pick - 1) % teams) + 1) });
    }
  }
  // the score as a 0-100 grade: 50 = exactly what that slot usually brings, 100 = the best pick in
  // league history (DVS), 0 = the worst (injury-adjusted DVS, 4+ games)
  let hi = 1, lo = -1;
  for (const s of drafts.seasons || []) if (finished[s.season]) for (const p of s.picks) {
    if (p.dvs != null) hi = Math.max(hi, p.dvs);
    if ((p.g ?? 0) >= 4 && (p.adj ?? p.dvs) != null) lo = Math.min(lo, (p.adj ?? p.dvs)!);
  }
  const grade = (v: number) => Math.round(Math.max(0, Math.min(100, v >= 0 ? 50 + (50 * v) / hi : 50 - (50 * v) / lo)));
  const best = vals.slice().sort((a, b) => b.best - a.best).slice(0, 5).map((v) => ({ ...v, gain: grade(v.p.dvs!) }));
  const worst = vals.filter((v) => v.ok).sort((a, b) => a.worst - b.worst).slice(0, 5).map((v) => ({ ...v, gain: grade(v.p.adj ?? v.p.dvs!) }));

  // most drafted player, most drafted NFL team, medalists
  const cnt: Record<string, { n: number; pos: string; yrs: number[] }> = {}, teamN: Record<string, number> = {}, teamCity: Record<string, string> = {};
  let stars = 0;
  for (const s of years) for (const p of s.mine) {
    if (posKey(p.pos) !== 'DEF') { const c = (cnt[p.player] = cnt[p.player] || { n: 0, pos: p.pos, yrs: [] }); c.n++; c.yrs.push(s.season); }
    if (p.nfl) { const t = NFL_NAME[p.nfl] || p.nfl; teamN[t] = (teamN[t] || 0) + 1; if (!teamCity[t]) teamCity[t] = NFL_CITY[p.nfl] || ''; }
    if (p.star) stars++;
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
  const tile = (v: V & { gain: number }) => `<li>
      ${posPill(v.p.pos)}
      <div class="dp-who"><b>${esc(v.p.player)}</b><small>${v.year} &middot; PICK ${v.slot}${v.p.nfl ? ` &middot; <span class="dp-tag">${esc(v.p.nfl)}</span>` : ''}</small></div>
      <div class="dp-move"><em class="${v.gain >= 50 ? 'up' : 'dn'}">${v.gain}</em><span>${posKey(v.p.pos)}${v.dr} <i aria-hidden="true">&rarr;</i> ${posKey(v.p.pos)}${v.fr}</span></div>
    </li>`;

  const chip = (y: number) => `<span>${y}</span>${MEDAL[finish[y]] ? `<i style="background:${MEDAL[finish[y]]}"></i>` : ''}`;
  const el = document.createElement('div');
  el.className = 'dp';
  el.innerHTML = `
    <h2 class="dp-sec">DRAFT STATS</h2>
    <div class="dp-stats">
      ${rankCard}
      ${top ? card('MOST DRAFTED', posPill(top[1].pos), `<b class="dp-name">${esc(top[0])}</b>`, `${top[1].n}&times; &middot; ${top[1].yrs.sort().join(' &middot; ')}`, ' dp-most') : card('MOST DRAFTED', '', '-', '', ' dp-most')}
      ${card(STAR_NAME.toUpperCase() + 'S', '', `<div class="dp-num"><span>${stars}</span></div>`, 'Top QB, RB, WR or TE')}
      ${fav ? card('MOST DRAFTED TEAM', `<span class="dp-city">${esc(teamCity[fav[0]] || '')}</span>`, `<div class="dp-num dp-team"><span>${esc(fav[0]).toUpperCase()}</span></div>`, `${fav[1]} players drafted`) : card('MOST DRAFTED TEAM', '', '-', '')}
    </div>
    <div class="dp-two">
      <section class="dp-card"><h3>BEST DRAFT PICKS</h3><p class="dp-sub">Graded 0 to 100, where 50 is what his draft slot usually brings</p><ol class="dp-list">${best.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
      <section class="dp-card"><h3>WORST DRAFT PICKS</h3><p class="dp-sub">Graded 0 to 100, games missed hurt set aside</p><ol class="dp-list">${worst.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
    </div>
    <section class="dp-selwrap">
      <h2 class="dp-sec">DRAFT SELECTIONS</h2>
      <p class="dp-key"><span><i style="background:${MEDAL[1]}"></i>League Champion</span><span><i style="background:${MEDAL[2]}"></i>2nd Place</span><span><i style="background:${MEDAL[3]}"></i>3rd Place</span><span>${star('QB')}${STAR_NAME} (position's top scorer)</span></p>
      <div class="dp-sel">
        <nav class="dp-card dp-years" aria-label="Seasons"><h3>YEARS</h3><div class="dp-ylist"><span class="dp-yknob" aria-hidden="true"></span>${years.map((s, i) => `<button type="button" data-y="${s.season}" aria-pressed="${i === 0}">${chip(s.season)}<span class="dp-yw" aria-hidden="true">${chip(s.season)}</span></button>`).join('')}</div></nav>
        <div class="dp-card dp-year"></div>
      </div>
    </section>`;

  const box = el.querySelector('.dp-year') as HTMLElement;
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
  box.innerHTML = `<div class="dp-yhd"><b></b><span></span><em hidden>IN PROGRESS</em></div>
      <div class="dp-colhd"><span></span><span>PLAYER</span><span>POS</span><span>TEAM</span></div><ol class="dp-picks"></ol>`;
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
    const rows = s.mine.map((p, i) => `<span class="dp-rd">${i + 1}</span><span class="dp-nm">${esc(p.player)}${p.star ? star(p.pos) : ''}</span>${posPill(p.pos)}<span class="dp-tm">${esc(p.nfl)}</span>`);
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
  return el;
}
