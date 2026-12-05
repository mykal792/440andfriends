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
const ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const STAR_D = 'M9.03,2.91l.96,2.96c.07.21.27.36.49.36h3.11c.5,0,.71.64.31.94l-2.52,1.83c-.18.13-.26.37-.19.58l.96,2.96c.16.48-.39.88-.8.58l-2.52-1.83c-.18-.13-.43-.13-.61,0l-2.52,1.83c-.41.3-.96-.1-.8-.58l.96-2.96c.07-.21,0-.45-.19-.58l-2.52-1.83c-.41-.3-.2-.94.31-.94h3.11c.23,0,.42-.14.49-.36l.96-2.96c.16-.48.83-.48.99,0Z';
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

  // tendencies: picks per position per round, across every season
  const rounds = Math.max(...years.map((s) => Math.max(...s.mine.map((p) => p.round))));
  const grid: Record<string, number[]> = {};
  ORDER.forEach((k) => (grid[k] = Array(rounds).fill(0)));
  for (const s of years) for (const p of s.mine) { const k = posKey(p.pos); if (grid[k] && p.round <= rounds) grid[k][p.round - 1]++; }
  const rows = ORDER.filter((k) => grid[k].some((n) => n));
  const firstPos = Object.entries(rows.reduce((o: Record<string, number>, k) => ((o[k] = grid[k][0]), o), {})).sort((a, b) => b[1] - a[1])[0];

  const N = years.length;
  const tile = (v: V) => `<li>
      ${posPill(v.p.pos)}
      <div class="dp-who"><b>${esc(v.p.player)}</b><small>${v.year} &middot; PICK ${v.slot}</small></div>
      <div class="dp-move"><span>${posKey(v.p.pos)}${v.dr} <i aria-hidden="true">&rarr;</i> ${posKey(v.p.pos)}${v.fr}</span><em class="${v.gain >= 0 ? 'up' : 'dn'}">${v.gain > 0 ? '+' : ''}${v.gain}</em></div>
    </li>`;

  // the dot chart, as SVG: rows = positions, columns = rounds, dot area = how often
  const cw = 26, rh = 26, lw = 40, th = 20, W = lw + rounds * cw, H = th + rows.length * rh;
  let dots = '';
  rounds && Array.from({ length: rounds }, (_, r) => (dots += `<text x="${lw + r * cw + cw / 2}" y="12" class="dp-rn">${r + 1}</text>`));
  rows.forEach((k, i) => {
    const cy = th + i * rh + rh / 2;
    dots += `<line x1="${lw}" x2="${W - 4}" y1="${cy}" y2="${cy}" class="dp-gl"/><text x="0" y="${cy + 4}" class="dp-pl">${k}</text>`;
    grid[k].forEach((n, r) => {
      if (!n) return;
      const rad = 3 + 8.5 * Math.sqrt(n / N);
      dots += `<circle cx="${lw + r * cw + cw / 2}" cy="${cy}" r="${rad.toFixed(1)}" fill="${POS_COLOR[k]}"><title>${k} in round ${r + 1}: ${n} of ${N} drafts</title></circle>`;
    });
  });

  const el = document.createElement('div');
  el.className = 'dp';
  el.innerHTML = `
    <div class="dp-stats">
      <section class="dp-card dp-most">
        <h3>MOST DRAFTED</h3>
        ${top ? `<div class="dp-big">${posPill(top[1].pos)}<b>${esc(top[0])}</b></div><p>${top[1].n}&times; &middot; ${top[1].yrs.sort().join(' &middot; ')}</p>` : '<p>-</p>'}
      </section>
      <section class="dp-card">
        <h3>MEDALISTS DRAFTED</h3>
        <div class="dp-num">${stars}</div><p>A position's top scorer that season</p>
      </section>
      <section class="dp-card">
        <h3>FAVORITE NFL TEAM</h3>
        <div class="dp-num">${fav ? esc(fav[0]) : '-'}</div><p>${fav ? fav[1] + ' players drafted' : ''}</p>
      </section>
    </div>
    <div class="dp-two">
      <section class="dp-card"><h3>BEST DRAFT PICKS</h3><p class="dp-sub">Drafted at his position &rarr; where he finished</p><ol class="dp-list">${best.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
      <section class="dp-card"><h3>WORST DRAFT PICKS</h3><p class="dp-sub">Rounds 1&ndash;5, the biggest drops</p><ol class="dp-list">${worst.map(tile).join('') || '<li class="dp-none">Not enough seasons yet</li>'}</ol></section>
    </div>
    <section class="dp-card dp-tend">
      <h3>DRAFT TENDENCIES</h3>
      <p class="dp-sub">What you take, round by round, over ${N} draft${N === 1 ? '' : 's'}. The bigger the dot, the more often.${firstPos && firstPos[1] ? ` First pick: ${firstPos[0]} ${firstPos[1]} of ${N}.` : ''}</p>
      <div class="dp-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Positions drafted by round">${dots}</svg></div>
    </section>
    <section class="dp-card dp-sel">
      <div class="dp-selhd"><h3>DRAFT SELECTIONS</h3>
        <p class="dp-key"><span><i style="background:${MEDAL[1]}"></i>Champion</span><span><i class="s2" style="background:${MEDAL[2]}"></i>2nd</span><span><i style="background:${MEDAL[3]}"></i>3rd</span><span>${star('QB')}Season medalist</span></p></div>
      <div class="dp-years" role="tablist">${years.map((s, i) => `<button type="button" role="tab" data-y="${s.season}" aria-selected="${i === 0}">${s.season}${MEDAL[finish[s.season]] ? `<i${finish[s.season] === 2 ? ' class="s2"' : ''} style="background:${MEDAL[finish[s.season]]}"></i>` : ''}</button>`).join('')}</div>
      <div class="dp-year"></div>
    </section>`;

  const box = el.querySelector('.dp-year') as HTMLElement;
  const show = (y: number) => {
    const s = years.find((x) => x.season === y)!;
    const f = finish[y];
    box.innerHTML = `<div class="dp-yhd"><b>${y}</b><span>${ord(s.mine[0].pick)} PICK</span>${f ? `<em>${f === 1 ? 'CHAMPION' : 'FINISHED ' + ord(f).toUpperCase()}${MEDAL[f] ? `<i${f === 2 ? ' class="s2"' : ''} style="background:${MEDAL[f]}"></i>` : ''}</em>` : finished[y] ? '' : '<em>IN PROGRESS</em>'}</div>
      <ol class="dp-picks">${s.mine.map((p) => `<li><span class="dp-rd">${p.round}</span><span class="dp-nm">${esc(p.player)}${p.star ? star(p.pos) : ''}</span>${posPill(p.pos)}<span class="dp-tm">${esc(p.nfl)}</span><span class="dp-pt">${p.pts != null && finished[y] ? p.pts.toFixed(1) : ''}</span></li>`).join('')}</ol>`;
    el.querySelectorAll<HTMLElement>('.dp-years button').forEach((b) => {
      const on = +b.dataset.y! === y; b.setAttribute('aria-selected', String(on));
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  };
  el.querySelectorAll<HTMLElement>('.dp-years button').forEach((b) => b.addEventListener('click', () => show(+b.dataset.y!)));
  show(years[0].season);
  return el;
}
