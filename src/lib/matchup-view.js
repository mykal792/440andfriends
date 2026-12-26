// The matchup breakdown's markup (numbers from src/lib/matchup-stats.js, look in src/styles/matchup.css).
// The same view fills the drawer (tap a matchup on the home page) and the page /matchups/.
import { pFace, pName } from './profile-link.js';
import { recText, storyLines } from './matchup-stats.js';
import { I_MARK } from './info-mark.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f2 = (n) => (n == null ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const f1 = (n) => (n == null ? '-' : Number(n).toFixed(1));
const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
const posName = (p) => (p === 'DEF' ? 'DST' : p);
const TRI = '<svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M7.79 7.18 2.21 2.62Q1.2 1.8 1.2 3.1v9.8q0 1.3 1.01.48l5.58-4.56q1.01-.82 0-1.64Z" fill="currentColor"/></svg>';

// v: { a, b (keys), s (matchupStats), names {key: NAME}, data (440-data url), season, week, game {st, a, b scores, left},
//      label ('Championship'), round, rows (lineupRows), pos (positionAverages), boxUrl (year -> address), all (show every meeting), info }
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

  // ---- the box score ----
  const short = (n) => { const w = String(n).split(' '); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(' ')}` : n; };
  const num = (n) => String(+Number(n).toFixed(1));
  const stat = (p) => (p.stats || []).map((x) => `${num(x.value)} ${esc(x.stat)}`).join(', ');
  const cell = (p, i, won) => {
    const c = i ? 'r' : 'l';
    if (!p) return i ? `<b class="mu-pt r"></b><div class="mu-pl r"><span class="mu-pn">Empty</span></div>` : `<div class="mu-pl l"><span class="mu-pn">Empty</span></div><b class="mu-pt l"></b>`;
    const line = on ? stat(p) : '', idle = !line && !p.points && g.st !== 'final';   // nothing yet: his season average instead of a 0.00
    const sub = line || (p.avg ? `Avg ${f1(p.avg.avg)} in ${p.avg.n} start${p.avg.n === 1 ? '' : 's'}` : idle ? 'First start this season' : '');
    const who = `<div class="mu-pl ${c}"><span class="mu-pn"><span class="f">${esc(p.name)}</span><span class="s">${esc(short(p.name))}</span><em>${esc(String(p.team || '').toUpperCase())}</em></span><small>${sub}</small></div>`;
    const pt = `<b class="mu-pt ${c}${won ? ' up' : ''}${idle ? ' idle' : ''}">${idle ? '-' : f2(p.points)}</b>`;
    return i ? pt + who : who + pt;
  };
  const pill = (r) => { const q = [r.a?.pos, r.b?.pos], flex = r.slot === 'W/R'; return `<span class="mu-pos" style="background:${flex ? '#333' : POS_COLOR[r.slot] || '#989898'}" title="${flex ? q.filter(Boolean).join(' / ') : ''}">${posName(r.slot)}</span>`; };
  const lineups = v.rows?.some((r) => r.a || r.b) ? `<section class="mu-box mu-lu"><h3>${g.st === 'pre' ? 'Starting lineups' : 'Box score'}</h3>
      <div class="mu-lh"><b>${NAME(K[0])}</b><b>${NAME(K[1])}</b></div>
      ${v.rows.map((r) => { const x = r.a?.points || 0, y = r.b?.points || 0; return `<div class="mu-lr">${cell(r.a, 0, on && x > y)}${pill(r)}${cell(r.b, 1, on && y > x)}</div>`; }).join('')}
      ${on ? `<div class="mu-lr mu-tot"><span class="mu-pl l">Total</span><b class="mu-pt l${lead === 0 ? ' up' : ''}">${f2(g.a)}</b><span></span><b class="mu-pt r${lead === 1 ? ' up' : ''}">${f2(g.b)}</b><span class="mu-pl r">Total</span></div>` : ''}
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

  // ---- every meeting, newest first: the scores with a bar toward whoever won, as long as the margin ----
  const maxM = Math.max(1, ...s.h2h.map((x) => Math.abs(x.a - x.b)));
  const kind = (x) => (x.title ? 'Championship' : x.type === 'playoff' ? 'Playoffs' : x.type === 'consolation' ? 'Consolation' : '');
  const meet = s.h2h.slice().reverse().map((x, i) => {
    const m = Math.abs(x.a - x.b), w = (m / maxM * 100).toFixed(1), k = kind(x), here = x.season === v.season;
    const inner = `<span class="mu-wk"><b>${x.season}</b>Week ${x.week}${k ? `<em${x.title ? ' class="t"' : ''}>${k}</em>` : ''}</span>
      <span class="mu-ms${x.win === 'a' ? ' w' : ''}">${f2(x.a)}</span>
      <span class="mu-mb" aria-hidden="true"><i>${x.win === 'a' ? `<u style="width:${w}%"></u>` : ''}</i><i class="r">${x.win === 'b' ? `<u style="width:${w}%"></u>` : ''}</i></span>
      <span class="mu-ms r${x.win === 'b' ? ' w' : ''}">${f2(x.b)}</span>
      <span class="mu-go">${here || x.title ? TRI : ''}</span>`;
    const lab = `${x.season} Week ${x.week}: ${nice(K[0])} ${f2(x.a)}, ${nice(K[1])} ${f2(x.b)}. Open the box score`;
    const hide = i >= 6 && !v.all ? ' hidden' : '';
    return `<li${hide}>${here ? `<button type="button" class="mu-m" data-mu-week="${x.week}" aria-label="${esc(lab)}">${inner}</button>`
      : x.title ? `<a class="mu-m" href="${esc(v.boxUrl(x.season))}" aria-label="${esc(lab)}">${inner}</a>` : `<div class="mu-m">${inner}</div>`}</li>`;
  }).join('');
  const meetings = !n ? '' : `<section class="mu-box mu-meet"><h3>Every meeting</h3>
      <div class="mu-lh m"><span></span><b>${NAME(K[0])}</b><span>Won by</span><b>${NAME(K[1])}</b><span></span></div>
      <ul>${meet}</ul>${n > 6 ? `<button type="button" class="mu-more" data-mu-all aria-expanded="${!!v.all}">${v.all ? 'Show less' : `Show all ${n}`}</button>` : ''}</section>`;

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
      ${tape(['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].filter((q) => P[0][q] != null || P[1][q] != null).map((q) => [`<i class="mu-pos" style="background:${POS_COLOR[q]}">${posName(q)}</i>`, P[0][q] || 0, P[1][q] || 0, { f: f1 }]))}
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

  return `<article class="mu">${hero}${story}${lineups}${h2h}${meetings}<div class="mu-two">${now}${pos}</div>${career}</article>`;
}
