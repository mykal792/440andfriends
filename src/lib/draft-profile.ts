// The DRAFT drawer on a profile: one manager's draft history, built in the browser from
// 440-data docs/history/drafts.json (pull_drafts.py: every pick of every season, with the
// player's season points and the position's top scorer starred) and seasons.json (finish).
//
//   Most Drafted / Medalists Drafted / Favorite Team   (no trophies, no avg slot)
//   Best + Worst Picks   by value: where the player was drafted at his position that year
//                        (RB8 = the 8th RB taken) against where he finished (RB2)
//   Draft Tendencies     a round-by-round dot chart: what you take in each round
//   Draft Selections     every season's picks, a year switch on top
import PILLS from './pos-pills.json';

type Pick = { pick: number; round: number; manager: string | null; player: string; pos: string; nfl: string; pts: number | null; star?: boolean };
type DSeason = { season: number; picks: Pick[] };

export const POS_COLOR: Record<string, string> = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#8aebc1', DEF: '#bababa' };
const STAR_D = 'M9.03,2.91l.96,2.96c.07.21.27.36.49.36h3.11c.5,0,.71.64.31.94l-2.52,1.83c-.18.13-.26.37-.19.58l.96,2.96c.16.48-.39.88-.8.58l-2.52-1.83c-.18-.13-.43-.13-.61,0l-2.52,1.83c-.41.3-.96-.1-.8-.58l.96-2.96c.07-.21,0-.45-.19-.58l-2.52-1.83c-.41-.3-.2-.94.31-.94h3.11c.23,0,.42-.14.49-.36l.96-2.96c.16-.48.83-.48.99,0Z';
// the season's top scorer at QB/RB/WR/TE (the whole-season Dot Pot): its name, in one place
export const STAR_NAME = 'Season Medalist';
// NFL team colors (artwork keeps its own colors): primary, then the letters' color
const NFL: Record<string, [string, string]> = {
  ARI: ['#97233F', '#fff'], ATL: ['#A71930', '#fff'], BAL: ['#241773', '#fff'], BUF: ['#00338D', '#fff'], CAR: ['#0085CA', '#101820'],
  CHI: ['#0B162A', '#fff'], CIN: ['#FB4F14', '#000'], CLE: ['#311D00', '#FF3C00'], DAL: ['#003594', '#fff'], DEN: ['#FB4F14', '#002244'],
  DET: ['#0076B6', '#fff'], GB: ['#203731', '#FFB612'], HOU: ['#03202F', '#fff'], IND: ['#002C5F', '#fff'], JAX: ['#006778', '#D7A22A'],
  KC: ['#E31837', '#fff'], LAC: ['#0080C6', '#FFC20E'], SD: ['#0080C6', '#FFC20E'], LAR: ['#003594', '#FFD100'], STL: ['#002244', '#B3995D'],
  LV: ['#000000', '#A5ACAF'], OAK: ['#000000', '#A5ACAF'], MIA: ['#008E97', '#fff'], MIN: ['#4F2683', '#FFC62F'], NE: ['#002244', '#fff'],
  NO: ['#101820', '#D3BC8D'], NYG: ['#0B2265', '#fff'], NYJ: ['#125740', '#fff'], PHI: ['#004C54', '#fff'], PIT: ['#101820', '#FFB612'],
  SF: ['#AA0000', '#B3995D'], SEA: ['#002244', '#69BE28'], TB: ['#D50A0A', '#fff'], TEN: ['#0C2340', '#4B92DB'], WAS: ['#5A1414', '#FFB612'],
};
const MEDAL: Record<number, string> = { 1: '#f6c835', 2: '#e2e2e2', 3: '#cd905e' };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const posKey = (p: string) => (p === 'DST' || p === 'D/ST' ? 'DEF' : (p || '').split(',')[0]);
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// the owner's pill art for QB/RB/WR/TE; K and DEF get a plain pill in their color, charcoal letters
export function posPill(pos: string) {
  const k = posKey(pos), art = (PILLS as any)[k];
  if (art) return `<svg class="dp-pill" viewBox="${art.vb}" role="img" aria-label="${k}">${art.svg}</svg>`;
  return `<span class="dp-pill dp-pill-t" style="background:${POS_COLOR[k] || '#e4e4e4'}">${esc(k || '-')}</span>`;
}
const star = (pos: string) => `<svg class="dp-star" viewBox="0 0 16.92 16.92" role="img" aria-label="season medalist"><circle cx="8.46" cy="8.46" r="8.46" fill="${POS_COLOR[posKey(pos)] || '#333'}"/><path d="${STAR_D}" fill="#fff"/></svg>`;

export function draftProfile(who: string, drafts: { seasons: DSeason[] }, seasons: any) {
  const finish: Record<number, number> = {};
  const finished: Record<number, boolean> = {};
  for (const s of seasons?.seasons || []) {
    finished[s.season] = !!s.finished;
    const t = (s.teams || []).find((x: any) => x.manager === who);
    if (t && s.finished) finish[s.season] = t.final_rank;
  }
  const years = (drafts.seasons || []).map((s) => ({ ...s, mine: s.picks.filter((p) => p.manager === who) })).filter((s) => s.mine.length).sort((a, b) => b.season - a.season);
  if (!years.length) return null;

  // value: drafted as the Nth at his position that year vs. where his points finished
  type V = { p: Pick; year: number; dr: number; fr: number; gain: number; slot: string };
  const vals: V[] = [];
  for (const s of years) {
    if (!finished[s.season]) continue;
    const byPos: Record<string, Pick[]> = {};
    for (const p of s.picks) (byPos[posKey(p.pos)] = byPos[posKey(p.pos)] || []).push(p);
    const teams = new Set(s.picks.filter((p) => p.round === 1).map((p) => p.manager)).size || 10;
    for (const p of s.mine) {
      const k = posKey(p.pos);
      if (k === 'K' || k === 'DEF' || p.pts == null) continue;
      const list = byPos[k];
      const dr = list.indexOf(p) + 1;
      const fr = list.filter((q) => (q.pts ?? -1e9) > (p.pts as number)).length + 1;
      vals.push({ p, year: s.season, dr, fr, gain: dr - fr, slot: p.round + '.' + (((p.pick - 1) % teams) + 1) });
    }
  }
  const best = vals.slice().sort((a, b) => b.gain - a.gain || b.dr - a.dr).slice(0, 3);
  const worst = vals.filter((v) => v.p.round <= 5).sort((a, b) => a.gain - b.gain || a.dr - b.dr).slice(0, 3);

  // most drafted player, most drafted NFL team, medalists
  const cnt: Record<string, { n: number; pos: string; yrs: number[] }> = {}, teamN: Record<string, number> = {};
  let stars = 0;
  for (const s of years) for (const p of s.mine) {
    if (posKey(p.pos) !== 'DEF') { const c = (cnt[p.player] = cnt[p.player] || { n: 0, pos: p.pos, yrs: [] }); c.n++; c.yrs.push(s.season); }
    if (p.nfl) teamN[p.nfl] = (teamN[p.nfl] || 0) + 1;
    if (p.star) stars++;
  }
  const top = Object.entries(cnt).sort((a, b) => b[1].n - a[1].n || Math.max(...b[1].yrs) - Math.max(...a[1].yrs))[0];
  const fav = Object.entries(teamN).sort((a, b) => b[1] - a[1])[0];

  // draft value by season: the points your drafted players scored that season against the
  // league's average draft (every team's picks, same season)
  const dv = years.filter((s) => finished[s.season]).map((s) => {
    const teams = new Set(s.picks.map((p) => p.manager)).size || 10;
    const all = s.picks.reduce((t, p) => t + (p.pts || 0), 0) / teams;
    const me = s.mine.reduce((t, p) => t + (p.pts || 0), 0);
    return { y: s.season, d: Math.round(me - all), f: finish[s.season] };
  }).sort((a, b) => a.y - b.y);
  const N = years.length;
  const tile = (v: V) => `<li>
      ${posPill(v.p.pos)}
      <div class="dp-who"><b>${esc(v.p.player)}</b><small>${v.year} &middot; PICK ${v.slot}</small></div>
      <div class="dp-move"><span>${posKey(v.p.pos)}${v.dr} <i aria-hidden="true">&rarr;</i> ${posKey(v.p.pos)}${v.fr}</span><em class="${v.gain >= 0 ? 'up' : 'dn'}">${v.gain > 0 ? '+' : ''}${v.gain}</em></div>
    </li>`;

  // the bar chart: one bar a season, up = better than the league's average draft
  const bw = 30, gap = 10, bTop = 22, mid = 92, bot = 162, W = Math.max(1, dv.length) * (bw + gap) - gap, H = bot + 30;
  const mx = Math.max(1, ...dv.map((v) => Math.abs(v.d)));
  let bars = `<line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="dp-zero"/>`;
  dv.forEach((v, i) => {
    const x = i * (bw + gap), h = Math.max(2, (Math.abs(v.d) / mx) * (mid - bTop)), up = v.d >= 0, y = up ? mid - h : mid;
    bars += `<rect x="${x}" y="${y.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="6" fill="${up ? '#2eb57b' : '#ff697b'}"><title>${v.y}: ${up ? '+' : ''}${v.d} points vs. the average draft</title></rect>`;
    bars += `<text x="${x + bw / 2}" y="${(up ? y - 5 : y + h + 11).toFixed(1)}" class="dp-bv">${up ? '+' : ''}${v.d}</text>`;
    bars += `<text x="${x + bw / 2}" y="${bot + 12}" class="dp-by">'${String(v.y).slice(2)}</text>`;
    if (MEDAL[v.f]) bars += `<circle cx="${x + bw / 2}" cy="${bot + 23}" r="4" fill="${MEDAL[v.f]}"${v.f === 2 ? ' stroke="#bababa" stroke-width="1"' : ''}/>`;
  });
  const bestYr = dv.slice().sort((a, b) => b.d - a.d)[0];

  const el = document.createElement('div');
  el.className = 'dp';
  el.innerHTML = `
    <div class="dp-stats">
      <section class="dp-card dp-most">
        <h3>MOST DRAFTED</h3>
        ${top ? `<div class="dp-big">${posPill(top[1].pos)}<b>${esc(top[0])}</b></div><p>${top[1].n}&times; &middot; ${top[1].yrs.sort().join(' &middot; ')}</p>` : '<p>-</p>'}
      </section>
      <section class="dp-card">
        <h3>${STAR_NAME.toUpperCase()}S</h3>
        <div class="dp-num">${stars}</div><p>Drafted the season's top QB, RB, WR or TE</p>
      </section>
      <section class="dp-card">
        <h3>MOST DRAFTED TEAM</h3>
        ${fav ? `<div class="dp-team" style="background:${(NFL[fav[0]] || ['#333', '#fff'])[0]};color:${(NFL[fav[0]] || ['#333', '#fff'])[1]}">${esc(fav[0])}</div><p>${fav[1]} players drafted</p>` : '<p>-</p>'}
      </section>
    </div>
    <div class="dp-two">
      <section class="dp-card"><h3>BEST DRAFT PICKS</h3><p class="dp-sub">Drafted at his position &rarr; where he finished</p><ol class="dp-list">${best.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
      <section class="dp-card"><h3>WORST DRAFT PICKS</h3><p class="dp-sub">Rounds 1&ndash;5, the biggest drops</p><ol class="dp-list">${worst.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
    </div>
    ${dv.length ? `<section class="dp-card dp-tend">
      <h3>DRAFT VALUE BY SEASON</h3>
      <p class="dp-sub">Points your drafted players scored that season, against the league's average draft.${bestYr ? ` Best draft: ${bestYr.y} (${bestYr.d >= 0 ? '+' : ''}${bestYr.d}).` : ''} Dots mark medal finishes.</p>
      <div class="dp-chart"><svg viewBox="-4 0 ${W + 8} ${H}" role="img" aria-label="Draft value by season">${bars}</svg></div>
    </section>` : ''}
    <section class="dp-selwrap">
      <div class="dp-card dp-selhd"><h3>DRAFT SELECTIONS</h3>
        <p class="dp-key"><span><i style="background:${MEDAL[1]}"></i>Champion</span><span><i class="s2" style="background:${MEDAL[2]}"></i>2nd place</span><span><i style="background:${MEDAL[3]}"></i>3rd place</span><span>${star('QB')}${STAR_NAME}</span></p></div>
      <div class="dp-sel">
        <nav class="dp-card dp-years" aria-label="Seasons"><h3>YEARS</h3><div class="dp-ylist">${years.map((s, i) => `<button type="button" data-y="${s.season}" aria-pressed="${i === 0}"><span>${s.season}</span>${MEDAL[finish[s.season]] ? `<i${finish[s.season] === 2 ? ' class="s2"' : ''} style="background:${MEDAL[finish[s.season]]}"></i>` : ''}</button>`).join('')}</div></nav>
        <div class="dp-card dp-year"></div>
      </div>
    </section>`;

  const box = el.querySelector('.dp-year') as HTMLElement;
  const show = (y: number) => {
    const s = years.find((x) => x.season === y)!;
    const f = finish[y];
    box.innerHTML = `<div class="dp-yhd"><b>${y}</b><span>${ord(s.mine[0].pick)} PICK</span>${f ? `<em>${f === 1 ? 'CHAMPION' : 'FINISHED ' + ord(f).toUpperCase()}${MEDAL[f] ? `<i${f === 2 ? ' class="s2"' : ''} style="background:${MEDAL[f]}"></i>` : ''}</em>` : finished[y] ? '' : '<em>IN PROGRESS</em>'}</div>
      <ol class="dp-picks">${s.mine.map((p) => `<li><span class="dp-rd">${p.round}</span><span class="dp-nm">${esc(p.player)}${p.star ? star(p.pos) : ''}</span>${posPill(p.pos)}<span class="dp-tm">${esc(p.nfl)}</span><span class="dp-pt">${p.pts != null && finished[y] ? p.pts.toFixed(1) : ''}</span></li>`).join('')}</ol>`;
    el.querySelectorAll<HTMLElement>('.dp-years button').forEach((b) => {
      const on = +b.dataset.y! === y; b.setAttribute('aria-pressed', String(on));
      const list = b.parentElement!;                                  // phones: keep the chip in view
      if (on && list.scrollWidth > list.clientWidth) list.scrollTo({ left: b.offsetLeft - list.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
    });
  };
  el.querySelectorAll<HTMLElement>('.dp-years button').forEach((b) => b.addEventListener('click', () => show(+b.dataset.y!)));
  show(years[0].season);
  return el;
}
