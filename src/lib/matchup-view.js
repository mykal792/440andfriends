// The matchup breakdown's markup (numbers from src/lib/matchup-stats.js, look in src/styles/matchup.css).
// The same view fills the drawer (tap a matchup on the home page) and the page /matchups/.
import { pFace, pName } from './profile-link.js';
import { recText, storyLines } from './matchup-stats.js';
import { I_MARK } from './info-mark.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = (n) => (n == null ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const f1 = (n) => (n == null ? '-' : Number(n).toFixed(1));
// a defense's city over its name, like the championship box scores
const CITY = Object.fromEntries('ARI Arizona,ATL Atlanta,BAL Baltimore,BUF Buffalo,CAR Carolina,CHI Chicago,CIN Cincinnati,CLE Cleveland,DAL Dallas,DEN Denver,DET Detroit,GB Green Bay,HOU Houston,IND Indianapolis,JAX Jacksonville,KC Kansas City,LV Las Vegas,LAC Los Angeles,LAR Los Angeles,MIA Miami,MIN Minnesota,NE New England,NO New Orleans,NYG New York,NYJ New York,PHI Philadelphia,PIT Pittsburgh,SF San Francisco,SEA Seattle,TB Tampa Bay,TEN Tennessee,WAS Washington'.split(',').map((x) => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]));
const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
const posName = (p) => (p === 'DEF' ? 'DST' : p);

// v: { a, b (keys), s (matchupStats), names {key: NAME}, data (440-data url), season, week, game {st, a, b scores, left},
//      label ('Championship'), round, rows (lineupRows), pos (positionAverages), info,
//      opt (optimalRows: the best lineup each could have started, null without the bench), best (show it instead of who started) }
export function matchupHtml(v) {
  const { s, game: g } = v, K = [v.a, v.b], D = v.data;
  const NAME = (k) => esc(v.names[k] || String(k).toUpperCase());
  const nice = (k) => { const n = String(v.names[k] || k); return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
  const T = [s.a, s.b];
  const on = g && g.st !== 'pre';   // there are points on the board
  const lead = !on || Math.abs(g.a - g.b) < 0.005 ? -1 : g.a > g.b ? 0 : 1;

  // ---- the two teams + the score ----
  const face = (i) => {
    const style = g?.st === 'final' && lead >= 0 ? (lead === i ? 'avatars-won' : 'avatars-lost') : 'avatars-motion';
    return pFace(K[i], `<img class="mu-av" src="${D}${style}/${esc(K[i])}.svg" alt="" width="98" height="105" onerror="this.onerror=null;this.src='${D}avatars-motion/${esc(K[i])}.svg'">`);
  };
  const team = (i) => `<div class="mu-tm ${i ? 'r' : 'l'}${lead === i ? ' lead' : ''}">${face(i)}
      <h3>${pName(K[i], NAME(K[i]))}</h3>
      <p>${T[i].team ? `<span>${esc(T[i].team)}</span>` : ''}${T[i].now.games ? `<span class="mu-rc">${recText(T[i].now.rec)}${T[i].seed && v.round ? ` · No. ${T[i].seed} seed` : ''}</span>` : ''}</p>
    </div>`;
  const note = (i) => { const n = i ? g.leftB : g.leftA; return g.st === 'live' && n != null ? (n ? `${n} to play` : 'Final') : ''; };
  const mid = on ? `<div class="mu-score"><b class="${lead === 0 ? 'up' : ''}">${f2(g.a)}<small>${note(0)}</small></b><i>VS</i><b class="${lead === 1 ? 'up' : ''}">${f2(g.b)}<small>${note(1)}</small></b></div>` : '<i class="mu-vs">VS</i>';
  const st = g ? `<span class="mu-st s-${g.st}"><i></i>${{ pre: 'Pregame', live: 'Live', final: 'Final' }[g.st]}</span>` : '';
  const hero = `<section class="mu-hero${on ? ' on' : ''}${v.round === 'final' ? ' final' : ''}">
      <div class="mu-tag"><h2>${esc(v.label)}</h2>${st}</div>
      <div class="mu-vsrow">${team(0)}<div class="mu-mid">${v.round === 'final' ? `<img class="mu-cup" src="${D}champions/hero-trophy.svg" alt="The 440 &amp; Friends championship trophy" onerror="this.remove()">` : ''}${mid}</div>${team(1)}</div>
    </section>`;

  // ---- the story ----
  const lines = storyLines(s, { nm: nice, round: v.round, done: g?.st === 'final' ? { win: ['', 'a', 'b'][lead + 1], hi: Math.max(g.a, g.b), lo: Math.min(g.a, g.b) } : null });
  const story = lines.length ? `<section class="mu-box mu-story"><h3>The story</h3><ul>${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '';

  // ---- the box score, laid out like the championship box scores (/boxscores/): name | stats | points | spot | points | name | stats ----
  const pre = g?.st === 'pre';
  const short = (n) => { const w = String(n).split(' '); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : n; };
  const num = (n) => String(+Number(n).toFixed(1));
  const word = (x) => String(x).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bTd\b/, 'TD').replace(/\bInt\b/, 'INT').replace(/\bFg\b/, 'FG').replace(/\bXp\b/, 'XP').replace(/\bYd\b/, 'Yds');
  const stat = (p) => (p.stats || []).map((x) => `${num(x.value)} ${esc(word(x.stat))}`.replace(/ /g, '&nbsp;')).join(', ');
  const starts = (p) => `${p.avg.n} start${p.avg.n === 1 ? '' : 's'}`;
  const who = (p) => {   // first name small over the last name; a long double name is cut to "S. Njigba"
    if (!p) return { first: '', last: 'Empty' };
    if (p.pos === 'DEF') return { first: CITY[String(p.team || '').toUpperCase()] || '', last: p.name };
    const w = String(p.name).split(' '), last = w.slice(1).join(' ') || w[0];
    return { first: w.length > 1 ? w[0] : '', last: last.length > 11 && last.includes('-') ? `${last[0]}. ${last.split('-').pop()}` : last };
  };
  const nameCell = (p, c) => { const n = who(p); return `<div class="mu-pn ${c}${n.last.length > 8 ? ' lg' : ''}${p?.up ? ' in' : ''}"${p ? ` title="${esc(p.name)}"` : ''}>${n.first ? `<small>${esc(n.first)}</small>` : ''}<span>${esc(n.last)}</span></div>`; };
  const statCell = (p, c) => `<div class="mu-ln ${c}">${!p ? '' : pre ? (p.avg ? `Avg in ${starts(p)}` : 'First start') : stat(p) || (p.up && !p.avg ? '' : p.avg ? `Avg ${f1(p.avg.avg)} in ${starts(p)}` : 'First start')}</div>`;
  const cells = (p, i, up) => {
    const c = i ? 'r' : 'l', idle = p && !pre && g.st === 'live' && !p.points && !stat(p);   // hasn't scored yet
    const pt = `<div class="mu-pt ${c}${up ? ' up' : ''}">${!p ? '' : pre ? (p.avg ? f1(p.avg.avg) : '-') : idle ? '-' : f2(p.points)}</div>`;
    return i ? pt + nameCell(p, c) + statCell(p, c) : nameCell(p, c) + statCell(p, c) + pt;
  };
  const pill = (q) => `<span class="mu-pos" style="background:${q === 'W/R' ? '#333' : POS_COLOR[q] || '#989898'}">${posName(q)}</span>`;
  const O = v.opt, best = !!(O && v.best), rows = best ? O.rows : v.rows;
  // a team's optimal can't be under what it scored (a late stat correction can leave the players a hair short)
  const opt = O && [Math.max(O.a, g.a), Math.max(O.b, g.b)], foot = (label, x, y, w) => `<div class="mu-tot"><b class="${w === 0 ? 'up' : ''}">${f2(x)}</b><span>${label}</span><b class="${w === 1 ? 'up' : ''}">${f2(y)}</b></div>`;
  // the line on top adds up to the table over it
  const tGot = on ? foot(best ? 'Scored' : 'Total', g.a, g.b, lead) : '', tOpt = O ? foot(best ? 'Total' : 'Optimal', opt[0], opt[1], opt[0] === opt[1] ? -1 : opt[0] > opt[1] ? 0 : 1) : '';
  const seg = O ? `<button type="button" class="mu-seg" data-mu-best role="switch" aria-checked="${best}" aria-label="Show the optimal lineups"><i></i><span>Started</span><span>Optimal</span></button>` : '';
  const lineups = v.rows?.some((r) => r.a || r.b) ? `<section class="mu-box mu-lu"><h3>${pre ? 'Starting lineups' : 'Box score'}${seg}</h3>
      <div class="mu-bars"><b>${NAME(K[0])}</b><i>VS</i><b>${NAME(K[1])}</b></div>
      <div class="mu-tbl">${rows.map((r) => { const val = (p) => (pre ? p?.avg?.avg : p?.points) || 0, x = val(r.a), y = val(r.b); return `<div class="mu-lr">${cells(r.a, 0, x > y)}<div class="mu-sp">${pill(r.slot)}</div>${cells(r.b, 1, y > x)}</div>`; }).join('')}</div>
      ${on ? (O ? (best ? [tOpt, tGot] : [tGot, tOpt]).join('') + foot('Missed', opt[0] - g.a, opt[1] - g.b, -1) : tGot) + (best ? `<p class="mu-cap mu-key"><i></i>Was on the bench</p>` : '') : '<p class="mu-cap">Season averages as a starter. The real points take over at kickoff.</p>'}
    </section>` : g ? '<section class="mu-box mu-lu"><h3>Starting lineups</h3><p class="mu-none">Not in yet. They show up here once Yahoo has them.</p></section>' : '';

  // ---- tale of the tape: his number | what it is | the other guy's; the better one in mint ----
  const tape = (rows) => `<div class="mu-tape">${rows.filter(Boolean).map(([label, x, y, o = {}]) => {
    const [p, q] = o.by || [x, y], fm = o.f || ((n) => n);
    const d = o.none || p == null || q == null || p === q ? 0 : (p > q) === !o.low ? 1 : 2;
    return `<div class="mu-tr"><b class="${d === 1 ? 'up' : ''}">${fm(x)}</b><span>${label}</span><b class="${d === 2 ? 'up' : ''}">${fm(y)}</b></div>`;
  }).join('')}</div>`;
  const pct = (r) => { const n = r.W + r.L + r.T; return n ? (r.W + r.T / 2) / n : null; };
  const recRow = (label, x, y) => [label, recText(x), recText(y), { by: [pct(x), pct(y)] }];
  const two = `<div class="mu-lh in"><b>${NAME(K[0])}</b><b>${NAME(K[1])}</b></div>`;
  const [A, B] = T, n = s.h2h.length, W = A.vs.rec.W, L = A.vs.rec.L;

  const h2h = !n ? '' : `<section class="mu-box mu-h2h"><h3>Head to head</h3>
      <div class="mu-bar" role="img" aria-label="${esc(nice(K[0]))} ${W}, ${esc(nice(K[1]))} ${L}">${W ? `<i style="flex:${W}"><b>${W}</b></i>` : ''}${L ? `<i class="r" style="flex:${L}"><b>${L}</b></i>` : ''}</div>
      <div class="mu-keys"><span>${NAME(K[0])}</span><span>${n} game${n === 1 ? '' : 's'} since ${s.h2h[0].season}</span><span>${NAME(K[1])}</span></div>
      ${tape([
        ['Average score', A.vs.avg, B.vs.avg, { f: f2 }],
        ['Total points', A.vs.total, B.vs.total, { f: f2 }],
        ['Highest score', A.vs.high, B.vs.high, { f: f2 }],
        ['Lowest score', A.vs.low, B.vs.low, { f: f2 }],
        ['Biggest win', A.vs.big, B.vs.big, { f: (x) => (x ? '+' + f2(x) : '-') }],
        ['Longest win streak', A.vs.run, B.vs.run],
        A.vs.playoffs.W + A.vs.playoffs.L + A.vs.playoffs.T ? ['Playoff wins', A.vs.playoffs.W, B.vs.playoffs.W] : null,
        ['Average vs everyone else', A.vs.rest, B.vs.rest, { f: f2 }],
      ])}
    </section>`;

  // ---- this season + where the points come from ----
  const dots = (l) => `<span class="mu-l5" aria-label="Last ${l.length}: ${l.join(' ')}">${l.map((r) => `<i class="${r}">${r}</i>`).join('')}</span>`;
  const e = s.every, now = !A.now.games || !B.now.games ? '' : `<section class="mu-box mu-now"><h3>This season<button type="button" class="mu-i" data-mu-info aria-expanded="${!!v.info}" aria-label="What these numbers mean">${I_MARK}</button></h3>
      <div class="mu-ht"${v.info ? '' : ' hidden'}><p><b>All-play</b>: the record against every team's score, every week. <b>Same week, head to head</b>: just these two scores, every week this season, whoever they really played.</p><p>Everything on this page counts the games before this one, back to 2013.</p></div>${two}
      ${tape([
        recRow('Record', A.now.rec, B.now.rec),
        ['Points a week', A.now.avg, B.now.avg, { f: f2 }],
        ['Last 3 weeks', A.now.avg3, B.now.avg3, { f: f2 }],
        ['Best week', A.now.high, B.now.high, { f: f2 }],
        ['Worst week', A.now.low, B.now.low, { f: f2 }],
        ['Points faced', A.now.faced, B.now.faced, { f: f2, none: true }],
        ['Weekly high scores', A.now.highs, B.now.highs],
        recRow('All-play', A.now.ap, B.now.ap),
        ['Same week, head to head', e.W, e.L, { f: (x) => `${x} win${x === 1 ? '' : 's'}` }],
        ['Last 5', A.now.last5, B.now.last5, { f: dots, none: true }],
      ])}
    </section>`;
  const P = [v.pos?.[K[0]], v.pos?.[K[1]]];
  const pos = !P[0] || !P[1] ? '' : `<section class="mu-box mu-posb"><h3>Points a week by position</h3>${two}
      ${tape(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].filter((q) => P[0][q] != null || P[1][q] != null).map((q) => [pill(q), P[0][q] || 0, P[1][q] || 0, { f: f1 }]))}
      <p class="mu-cap">Starters only, the flex included.</p>
      ${v.top?.every((l) => l.length) ? `<h4>Top scorers</h4><div class="mu-ts">${v.top.map((l, i) => `<ol class="${i ? 'r' : ''}">${l.map((p) => `<li><span>${esc(short(p.name))}</span><b>${f1(p.pts)}</b></li>`).join('')}</ol>`).join('')}</div>` : ''}
    </section>`;

  // ---- all-time, everyone they've played ----
  const yrs = (l) => (l.length ? `${l.length}<small>${l.map((y) => `'${String(y).slice(2)}`).join(' ')}</small>` : '0');
  const career = `<section class="mu-box mu-car"><h3>All time</h3>${two}
      ${tape([
        ['Titles', A.career.titles, B.career.titles, { f: yrs, by: [A.career.titles.length, B.career.titles.length] }],
        ['Title games', A.career.finals, B.career.finals, { f: yrs, by: [A.career.finals.length, B.career.finals.length] }],
        ['Playoff trips', A.career.made, B.career.made],
        recRow('Playoff record', A.career.po, B.career.po),
        recRow('Regular season', A.career.rec, B.career.rec),
        ['Average score', A.career.avg, B.career.avg, { f: f2 }],
      ])}
    </section>`;

  return `<article class="mu">${hero}${story}${lineups}${h2h}<div class="mu-two">${now}${pos}</div>${career}</article>`;
}
