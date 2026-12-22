// A champion's season, drawn as HTML at build time from SEASONS in src/lib/champions.js.
// The Champions page shows the latest one under the hero and opens the others in a drawer
// (tap a banner or a champion in the table). Boxes follow DESIGN.md > Boxes: white, 3px #e4e4e4.
import { ordinal } from './champions.js';
import { POS_COLOR } from './draft-page.js';
import starRaw from '../components/icons/high-score-star.svg?raw';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n, d = 2) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const NAME = (k) => esc(String(k).toUpperCase());
const STAR = starRaw.replace(/<\?xml[^>]*\?>/, '').replace(/\sid="[^"]*"/g, '').replace('<svg', '<svg class="cs-star" aria-hidden="true"');
const posKey = (p) => (p === 'DST' || p === 'D/ST' ? 'DEF' : String(p || '').split(',')[0]);
// the Season Medalist star from the draft pages (the position's color)
const STAR_D = 'M9.03,2.91l.96,2.96c.07.21.27.36.49.36h3.11c.5,0,.71.64.31.94l-2.52,1.83c-.18.13-.26.37-.19.58l.96,2.96c.16.48-.39.88-.8.58l-2.52-1.83c-.18-.13-.43-.13-.61,0l-2.52,1.83c-.41.3-.96-.1-.8-.58l.96-2.96c.07-.21,0-.45-.19-.58l-2.52-1.83c-.41-.3-.2-.94.31-.94h3.11c.23,0,.42-.14.49-.36l.96-2.96c.16-.48.83-.48.99,0Z';
const medal = (p) => `<svg class="cs-med" viewBox="0 0 16.92 16.92" role="img" aria-label="season medalist"><circle cx="8.46" cy="8.46" r="8.46" fill="${POS_COLOR[posKey(p)] || '#333'}"/><path d="${STAR_D}" fill="#fff"/></svg>`;
const pill = (p) => { const k = posKey(p); return `<span class="cs-pos" style="background:${POS_COLOR[k] || '#989898'}">${k === 'DEF' ? 'DST' : esc(k)}</span>`; };
// money colors = the profile's (Standings bank strip): playoffs green, bonuses violet, high score blue, Dot Pot gold, Squid pink, DK orange
const MONEY = [
  ['playoff', 'Playoffs', '#2eb57b'], ['category', 'Weekly bonuses', '#7b6ef6'], ['high', 'High scores', '#0c9bd7'],
  ['dot', 'Dot Pot', '#f6c835'], ['squid', 'Squid Game', '#fb287e'], ['dk', 'DraftKings', '#f4862c'],
];

/**
 * @param s      one entry of SEASONS
 * @param o.face (style, key) -> image url
 * @param o.link (key, html) -> html, a profile link where the member has a profile
 * @param o.box  box score url for the title game
 * @param o.head draw the face + name header (the drawer; the page's hero already shows it)
 * @param o.banner (year) -> that year's banner art url (the drawer header shows it on the right)
 */
export function seasonCard(s, o) {
  const face = (k, cls = 'cs-face') => `<img class="${cls}" src="${o.face('avatars', k)}" alt="" loading="lazy" width="28" height="28">`;
  const tile = (label, val, cap, extra = '') => `<div class="cs-tile${extra}"><small>${label}</small><b>${val}</b><em>${cap}</em></div>`;
  const fin = s.run[s.run.length - 1];

  const head = !o.head ? '' : `
    <header class="cs-hd${o.banner ? ' ban' : ''}">
      <div class="cs-hstk"><div class="cs-hface"><img src="${o.face('avatars-won', s.key)}" onerror="this.onerror=null;this.src='${o.face('avatars-motion', s.key)}'" alt="" width="98" height="105" loading="lazy"></div>
      <div class="cs-htxt">
        <span class="cs-yr">${s.year} Champion</span>
        <h3>${esc(s.last)}</h3>
        <p><b class="cs-team">${esc(s.team)}</b><span>No. ${s.seed} seed</span><span>${s.titles.length === 1 ? 'First title' : ordinal(s.titles.length) + ' title'}</span></p>
      </div></div>
      ${o.banner ? `<div class="cs-hban"><img src="${o.banner(s.year)}" alt="${s.year} champion banner: ${esc(s.team)}" width="252" height="380" loading="lazy" onerror="if(!this.dataset.f&&/\.svg$/.test(this.src)){this.dataset.f='1';this.src=this.src.replace(/\.svg$/,'.webp')}else{this.parentNode.classList.add('none')}"></div>` : ''}
    </header>`;

  const tiles = `
    <div class="cs-tiles">
      ${tile('Record', esc(s.record), `${ordinal(s.regRank)} in the league`)}
      ${tile('Points', num(s.pf), `${ordinal(s.pfRank)} of ${s.teams}`)}
      ${tile('Per game', num(s.avg, 1), `League ${num(s.lgAvg, 1)}`)}
      ${tile('All-play', esc(s.allPlay), `${ordinal(s.apRank)} best`)}
      ${tile('Best week', num(s.top.pts), `Week ${s.top.w} vs ${NAME(s.top.opp)}`)}
      ${tile('Top score', `${s.highs}<span class="cs-x">×</span>`, s.highs === 1 ? 'week on top' : 'weeks on top', ' cs-tstar')}
      ${tile('Win streak', s.streak, s.streak === s.weeks.length + s.run.length ? 'never lost' : 'in a row')}
      ${tile('Against', num(s.pa), `${ordinal(s.paRank)} most`)}
    </div>`;

  const story = !s.story.length ? '' : `
    <section class="cs-box cs-story"><h4>The highlights</h4><ul>${s.story.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`;

  // week by week: a bar per game, the playoff games after a gap
  const all = [...s.weeks.map((w) => ({ ...w, po: false })), ...s.run.map((g) => ({ w: g.w, pts: g.pts, opp: g.opp, oppPts: g.oppPts, res: 'W', rank: 0, po: g.round }))];
  const max = Math.max(...all.map((x) => Math.max(x.pts, x.avg || 0)));
  const bar = (x, i) => {
    const line = `${x.po ? x.po : 'Week ' + x.w} · ${x.res === 'W' ? 'Won' : x.res === 'L' ? 'Lost' : 'Tied'} ${num(x.pts)} to ${num(x.oppPts)} vs ${NAME(x.opp)}${x.rank === 1 ? ' · top score of the week' : x.rank ? ` · ${ordinal(x.rank)} best score that week` : ''}`;
    const cls = x.po ? (x === all[all.length - 1] ? 'fin' : 'po') : x.res === 'W' ? 'w' : 'l';
    return `${x.po && !all[i - 1]?.po ? '<span class="cs-gap" aria-hidden="true"></span>' : ''}<button type="button" class="cs-bar ${cls}${x.rank === 1 ? ' hi' : ''}" style="--h:${(x.pts / max * 100).toFixed(1)}%${x.avg ? `;--a:${(x.avg / max * 100).toFixed(1)}` : ''}" data-line="${esc(line)}" aria-label="${esc(line)}">${x.rank === 1 ? STAR : ''}<i></i><span>${x.po ? (x.po === 'Championship' ? 'F' : x.po[0]) : x.w}</span></button>`;
  };
  const best = all.find((x) => x === s.top) || all.find((x) => !x.po && x.w === s.top.w);
  const chart = `
    <section class="cs-box cs-chart">
      <div class="cs-bh"><h4>Week by week</h4><ul class="cs-key"><li><i class="w"></i>Win</li><li><i class="l"></i>Loss</li><li><i class="po"></i>Playoff win</li><li><i class="avg"></i>League avg</li></ul></div>
      <div class="cs-bars" style="--n:${all.length}">${all.map(bar).join('')}</div>
      <p class="cs-read" aria-live="polite">${esc(`Week ${best.w} · Won ${num(best.pts)} to ${num(best.oppPts)} vs ${String(best.opp).toUpperCase()}`)}${best.rank === 1 ? ' · top score of the week' : ''}</p>
    </section>`;

  const run = `
    <section class="cs-box cs-run"><h4>Playoff run</h4>
      ${s.run.map((g) => `
        <div class="cs-game${g === fin ? ' fin' : ''}">
          <span class="cs-rnd">${esc(g.round)}<small>Week ${g.w}</small></span>
          <span class="cs-opp">${face(g.opp)}<span>${o.link(g.opp, NAME(g.opp))}${g.oppSeed ? `<small>No. ${g.oppSeed} seed</small>` : ''}</span></span>
          <span class="cs-sc"><b>${num(g.pts)}</b><span>${num(g.oppPts)}</span></span>
          <span class="cs-mg">+${num(g.margin)}</span>
        </div>`).join('')}
      ${fin ? `<div class="cs-mvp" data-box="${esc(fin.box)}" data-me="${esc(s.key)}" hidden></div>
      <a class="cs-boxlink" href="${o.box}">Title game box score</a>` : ''}
    </section>`;

  const d = s.draft;
  const draft = !d.top.length ? '' : `
    <section class="cs-box cs-draft">
      <div class="cs-bh"><h4>The draft</h4>${d.score != null ? `<span class="cs-grade ${d.tone}" title="Draft score, 0-100 (see The Draft page)">${d.score}</span>` : ''}</div>
      ${d.rank ? `<p class="cs-sub">${d.rank === 1 ? 'The best' : ordinal(d.rank) + ' best'} draft of ${d.of} that year</p>` : ''}
      <ul class="cs-picks">${d.top.map((p) => `
        <li>${pill(p.pos)}<span class="cs-pn">${esc(p.player)}${p.star ? medal(p.pos) : ''}</span><span class="cs-pm">Rd ${p.round}${p.dr && p.fr ? ` · ${posKey(p.pos) === 'DEF' ? 'DST' : posKey(p.pos)}${p.dr} → ${posKey(p.pos) === 'DEF' ? 'DST' : posKey(p.pos)}${p.fr}` : ''}</span><b>${num(p.pts, 1)}</b></li>`).join('')}
      </ul>
      <p class="cs-note">His top three scorers that season.</p>
    </section>`;

  const b = s.bank;
  const money = !b || !b.total ? '' : `
    <section class="cs-box cs-money">
      <div class="cs-bh"><h4>The money</h4><b class="cs-total">$${num(b.total, 0)}</b></div>
      <div class="cs-mbar">${MONEY.filter(([k]) => b[k] > 0).map(([k, , c]) => `<i style="flex:${b[k]};background:${c}"></i>`).join('')}</div>
      <ul class="cs-mlist">${MONEY.filter(([k]) => b[k] > 0).map(([k, label, c]) => {
        const n = b.list.filter((x) => x.t === k).length;
        const what = k === 'playoff' ? b.list.find((x) => x.t === 'playoff')?.l || 'Playoffs' : k === 'category' || k === 'high' ? `${label} · ${n}` : label;
        return `<li><i style="background:${c}"></i><span>${esc(what)}</span><b>$${num(b[k], 0)}</b></li>`;
      }).join('')}</ul>
    </section>`;

  return `<article class="cs" data-year="${s.year}">${head}${tiles}${story}${chart}${run}<div class="cs-two">${draft}${money}</div></article>`;
}
