// The home page's playoff board (owner, Dec 2026), as plain functions so the build (Playoffs.astro) and the
// browser (src/lib/playoffs.js, live scores every minute) draw the same thing.
//   playoffModel(data) -> which games are the bracket, the title game, 3rd place, consolation
//   playoffHtml(model, opts) -> the markup
// The bracket follows the seeds (440-data seasons.json playoff_seed, or the final regular-season ranks in
// season.json): 1 v 4 on the left, 2 v 3 on the right, the trophy in the middle. In the last playoff week the
// title game is the one between last week's winners (440-data weeks/w<N>.json).
import { pFace, pName } from './profile-link.js';
import { champHome } from './champ-hero.js';
import { fullName } from '../data/members.js';
import RIBBON from '../components/playoffs-art/championship.svg?raw';
import { PLAYOFFS } from '../data/league.js';
import { homePhase } from './home-phase.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const f2 = (v) => num(v).toFixed(2);
const N = PLAYOFFS.names;

// data: { year, week, status, updated, matchups (scoreboard.json), seeds {key: seed}, teamNames {key: name}, records {key: {wl, avg}},
//         regularWeeks, endWeek, teams (playoff teams), prev {key: 'W'|'L'} (last playoff week's results) }
export function playoffModel(d) {
  const teams = d.teams || 4, cons = PLAYOFFS.consolation ?? 4;
  const phase = homePhase({ week: d.week, regularWeeks: d.regularWeeks, endWeek: d.endWeek, teams, on: PLAYOFFS.on });
  const seed = (k) => d.seeds?.[k] ?? 99;
  const prev = d.prev || {};
  const side = (s) => ({ k: s.face, name: s.name || String(s.face || '').toUpperCase(), seed: seed(s.face), team: d.teamNames?.[s.face] || '', rec: d.records?.[s.face],
    score: num(s.score), left: s.left ?? null });
  const games = (d.matchups || []).map((m) => {
    let a = side(m.home), b = side(m.away);
    if (b.seed < a.seed) [a, b] = [b, a];   // higher seed first (left / on top)
    return { a, b, top: Math.min(a.seed, b.seed) };
  }).sort((x, y) => x.top - y.top);
  const st = d.status === 'final' ? 'final' : d.status === 'live' ? 'live' : 'pre';
  for (const g of games) {
    g.st = st;
    const diff = g.a.score - g.b.score;
    g.lead = st === 'pre' || Math.abs(diff) < 0.005 ? '' : diff > 0 ? g.a.k : g.b.k;
  }
  const isPo = (g) => g.a.seed <= teams && g.b.seed <= teams;
  const isCons = (g) => !isPo(g) && g.a.seed <= teams + cons && g.b.seed <= teams + cons;
  const po = games.filter(isPo), co = cons ? games.filter(isCons) : [];
  const won = (g) => prev[g.a.k] === 'W' && prev[g.b.k] === 'W';
  const lost = (g) => prev[g.a.k] === 'L' && prev[g.b.k] === 'L';
  const m = { phase, st, week: d.week, year: d.year, updated: d.updated, teams, games: po, cons: co };
  if (phase === 'final') {
    m.final = po.find(won) || (po.some(won) || po.some(lost) ? po.find((g) => !lost(g)) : po[0]) || null;
    m.third = po.find((g) => g !== m.final) || null;
    for (const g of co) g.label = won(g) ? `${teams + 1}th place` : lost(g) ? `${teams + cons - 1}th place` : N.cons;
  } else {
    // the semifinal with the 1 seed sits on the left
    m.left = po[0] || null; m.right = po[1] || null;
    for (const g of co) g.label = `${g.a.seed} vs ${g.b.seed}`;
  }
  return m;
}

// The owner's banner art for the year (src/components/playoffs-art/<year>.svg, opts.banner) wins; with none,
// the "<year> PLAYOFFS" lettering is drawn like the owner's "2026 FANTASY SEASON" art on the scoreboard: white letters with a
// charcoal outline, riding an arch, over a charcoal 3D depth (copies stepped down). Rotundo.
function titleArt(year) {
  const y = esc(year);
  const depth = [14, 12, 10, 8, 6, 4, 2].map((d) => `<use href="#pyo-tt" y="${d}"/>`).join('');
  return `<svg class="pyo-art" viewBox="0 0 640 140" role="img" aria-label="${y} Playoffs">
    <defs><path id="pyo-arc" d="M20 120 Q320 40 620 120"/>
    <text id="pyo-tt" text-anchor="middle" font-size="66" style="font-family:var(--display);font-size:66px;letter-spacing:0"><textPath href="#pyo-arc" startOffset="50%">${y} PLAYOFFS</textPath></text></defs>
    <g fill="#333" stroke="#333" stroke-width="13" stroke-linejoin="round">${depth}</g>
    <use href="#pyo-tt" fill="#fff" stroke="#333" stroke-width="13" stroke-linejoin="round" paint-order="stroke"/>
  </svg>`;
}

// Title week's art, the owner's layout (Championship layout.svg, Dec 2026) in its own units, everything centered on x 213.1: his gray
// ribbon + CHAMPIONSHIP lettering, his trophy with its shadow standing over it (public/playoffs/championship-trophy.svg), the year slanted
// on top. The two faces, seeds and names are laid over it (.pyo-big), so the same art serves every year.
function champArt(year, site) {
  return `<svg class="pyo-chart" viewBox="7 18 412.2 211" role="img" aria-label="${esc(year)} ${esc(N.final)}">
    <text transform="translate(213.1 34) skewX(-13)" text-anchor="middle" fill="#2d2d2d" style="font-family:var(--display);font-size:16.9px;letter-spacing:.02em">${esc(year)}</text>
    ${RIBBON}<image href="${site}playoffs/championship-trophy.svg" x="168.4" y="80" width="89.4" height="148.2"/>
  </svg>`;
}

// opts: { site: this site's base path, crowned: the Champions page already has this year, data: 440-data base url, banner (that year's banner svg markup), past: an earlier week he stepped back to (forward arrow, match-ups open that week), trophy (3rd place cup svg markup) }
export function playoffHtml(m, opts = {}) {
  const D = opts.data || '', site = opts.site || '/';
  const stTag = { pre: 'Pregame', live: 'Live', final: 'Final' }[m.st];
  // the week line is the scoreboard's (big, centered, an arrow each side), so every week reads the same; the title week has no round name, its
  // banner already says Championship (owner)
  const round = m.phase === 'final' ? '' : N.semi;
  const arrow = (d, label, off) => `<button type="button" class="pyo-back${d === 'data-pyo-next' ? ' nx' : ''}" ${d} aria-label="${label}"${off ? ' disabled' : ''}><svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M2.21 7.18 7.79 2.62Q8.8 1.8 8.8 3.1v9.8q0 1.3-1.01.48L2.21 8.82Q1.2 8 2.21 7.18Z"/></svg></button>`;
  const head = `<header class="pyo-hd">
    <h2 class="pyo-title">${opts.banner ? `<span class="pyo-ban" role="img" aria-label="${esc(m.year)} Playoffs">${opts.banner}</span>` : titleArt(m.year)}</h2>
    <div class="pyo-nav">${arrow('data-pyo-back', 'Previous week')}<span class="pyo-wk">Week ${esc(m.week)}</span>${arrow('data-pyo-next', 'Next week', !opts.past)}</div>
    <div class="pyo-sub"><span class="pyo-st s-${m.st}"><i></i>${stTag}</span>${round ? `<span class="pyo-rd">${round}</span>` : ''}${opts.past ? '' : `<span class="pyo-upd" data-upd="${esc(m.updated || '')}"></span>`}</div>
  </header>`;

  // a team's picture: the avatar with jersey (moves on its own); once a game is final the winner's happy face, the loser's sad one
  const av = (t, g, cls) => {
    const out = g.st === 'final' && g.lead;
    const style = out ? (g.lead === t.k ? 'avatars-won' : 'avatars-lost') : 'avatars-motion';
    const img = `<img class="${cls}" src="${D}${style}/${esc(t.k)}.svg" alt="" loading="lazy" onerror="this.onerror=null;this.src='${D}avatars-motion/${esc(t.k)}.svg'">`;
    return pFace(t.k, img);
  };
  // straight numbers only (owner, Dec 2026: no projections, they're never right): the score, and how many still to play
  const note = (t, g) => g.st !== 'live' ? '' : t.left ? `${t.left} to play` : t.left === 0 ? 'Final' : '';   // nobody left = his score is final
  const scoreHtml = (t, g) => `<b>${f2(t.score)}</b>`;
  const cls = (t, g) => !g.lead ? '' : g.lead === t.k ? 'lead' : g.st === 'final' ? 'trail out' : 'trail';
  const tag = (t, g, word) => g.st === 'final' && g.lead === t.k ? `<span class="pyo-tag">${word}</span>` : '';

  // one team in the bracket: seed, avatar, name + team name, score
  const slot = (t, g, side, word = 'Advances') => `<div class="pyo-tm ${side} ${cls(t, g)}" data-k="${esc(t.k)}">
      <span class="pyo-avw"><span class="pyo-sd" aria-label="Seed ${t.seed}">${t.seed}</span>${av(t, g, 'pyo-av')}</span>
      <span class="pyo-nm"><b>${pName(t.k, esc(t.name))}</b>${t.team ? `<small class="pyo-team">${esc(t.team)}</small>` : ''}<small class="pyo-n2">${note(t, g)}</small>${tag(t, g, word)}</span>
      <span class="pyo-sc">${scoreHtml(t, g)}<small>${note(t, g)}</small></span>
    </div>`;
  // each semifinal in its own box with VS between the two teams, so 1 v 4 and 2 v 3 read as games (owner: rows across looked like 1 v 2)
  const vs = '<div class="pyo-vs2" aria-hidden="true"><span>VS</span></div>';
  const semi = (g, side) => g ? `<div class="pyo-semi ${side}" role="group" aria-label="${esc(g.a.seed)} vs ${esc(g.b.seed)}" ${mu(g)}>${slot(g.a, g, side)}${vs}${slot(g.b, g, side)}${more(g)}</div>`
    : `<div class="pyo-semi ${side} pyo-tbd"><div class="pyo-tm"></div>${vs}<div class="pyo-tm"></div></div>`;
  const arm = (g, side) => `<div class="pyo-arm ${side}" aria-hidden="true"><i class="t${g && g.lead && g.lead === g.a.k ? ' on' : ''}"></i><i class="b${g && g.lead && g.lead === g.b.k ? ' on' : ''}"></i><i class="h"></i></div>`;
  const trophy = () => `<div class="pyo-mid sm"><img class="pyo-cup" src="${D}champions/hero-trophy.svg" alt="The 440 &amp; Friends championship trophy" onerror="this.remove()"></div>`;   // the bracket's cup has no label (owner: it says CHAMPION on it)

  // every game opens its breakdown (src/lib/matchup.js): a tap anywhere on it but a face or name, or this button
  const mu = (g) => `data-mu="${esc(g.a.k)},${esc(g.b.k)}"${opts.past ? ` data-mu-week="${esc(m.week)}"` : ''}`;
  const TRI = '<svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M7.79 7.18 2.21 2.62Q1.2 1.8 1.2 3.1v9.8q0 1.3 1.01.48l5.58-4.56q1.01-.82 0-1.64Z" fill="currentColor"/></svg>';
  const more = (g, word = 'Match-up') => `<button type="button" class="pyo-more" aria-label="${esc(g.a.name)} vs ${esc(g.b.name)}: open the match-up">${word}${TRI}</button>`;

  // a small two-row game card (consolation; 3rd place on phones)
  const face = (t) => pFace(t.k, `<img class="pyo-fc" src="${D}avatars/${esc(t.k)}.svg" alt="" loading="lazy">`);
  const row = (t, g) => `<div class="pyo-row ${cls(t, g)}"><span class="pyo-sd">${t.seed}</span>${face(t)}<b class="pyo-rn">${pName(t.k, esc(t.name))}</b><span class="pyo-rs">${f2(t.score)}</span></div>`;
  const mini = (g) => `<div class="pyo-mini" ${mu(g)}><div class="pyo-mh">${esc(g.label || '')}${more(g)}</div>${row(g.a, g)}${row(g.b, g)}</div>`;
  const consBox = m.cons.length ? `<section class="pyo-cons" aria-label="${N.cons}"><h3 class="pyo-h3">${N.cons}</h3><div class="pyo-cgrid n${m.cons.length}">${m.cons.map(mini).join('')}</div></section>` : '';

  if (m.phase === 'final') {
    // the title game's faces: the same moving avatars on the layout's plain gray box (src/pages/faces/)
    const bigFace = (t, g) => {
      const mood = g.st === 'final' && g.lead ? (g.lead === t.k ? 'won' : 'lost') : 'motion';
      return pFace(t.k, `<img class="pyo-bav" src="${site}faces/${mood}/${esc(t.k)}.svg" alt="" onerror="this.onerror=null;this.src='${D}avatars-motion/${esc(t.k)}.svg'">`);
    };
    const seedDot = (t) => t.seed > 90 ? '' : `<svg class="pyo-bsd" viewBox="0 0 23.1 23.1" role="img" aria-label="Seed ${t.seed}"><circle cx="11.55" cy="11.55" r="11.55" fill="#2d2d2d"/><text x="11.55" y="16.3" text-anchor="middle" fill="#fff" style="font-family:var(--display);font-size:13.4px;letter-spacing:0">${t.seed}</text></svg>`;
    const big = (t, g, side) => `<div class="pyo-big ${side} ${cls(t, g)}" data-k="${esc(t.k)}">
        <span class="pyo-bf">${bigFace(t, g)}${seedDot(t)}</span>
        <span class="pyo-bn"><b>${pName(t.k, esc(t.name))}</b></span>
      </div>`;
    const f = m.final;
    // under the names: the two scores with the match-up button between them (owner)
    const pts = (t, g) => `<span class="pyo-bs ${cls(t, g)}">${scoreHtml(t, g)}<small class="pyo-bnote">${note(t, g)}</small></span>`;
    // the title game is over (owner, Dec 2026): the champion takes the whole spot, under the CHAMPION ribbon (champ-hero.js champHome) with
    // the final score and who he beat. playoffs.js wires it (party) and keeps the same one through the minute's redraws.
    const won = f && f.st === 'final' && f.lead ? (f.lead === f.a.k ? f.a : f.b) : null, lost = won && (won === f.a ? f.b : f.a);
    const beat = won && `<div class="pyo-beat" ${mu(f)}><b class="w">${f2(won.score)}</b><span>beat ${esc(lost.name)}</span><b>${f2(lost.score)}</b></div>`;
    // the button goes to the Champions page once that page has this year (opts.crowned, the history pull); until then it opens the match-up
    const story = won && (opts.crowned ? `<a class="pyo-more" href="${site}champions/">See the championship${TRI}</a>` : `<span ${mu(f)}>${more(f, 'Full match-up')}</span>`);
    const finalBox = won
      ? `<div class="pyo-crown"><div class="pyo-champ">${champHome({ site, year: m.year, key: won.k, ...fullName(won.k), art: D + 'champions/', record: won.rec?.wl, avg: won.rec?.avg,
        faces: ['dance', 'won', 'motion'].map((s) => `${site}faces/${s}/${won.k}.svg`), href: `${site}profiles/${won.k}/`, beat, more: `<div class="chm-more">${story}</div>` })}</div></div>`
      : f ? `<section class="pyo-fin" aria-label="${N.final}" ${mu(f)}><div class="pyo-ch">${champArt(m.year, site)}${big(f.a, f, 'l')}${big(f.b, f, 'r')}</div><div class="pyo-bsr">${pts(f.a, f)}${more(f, '<span><i>Full </i>match-up</span>')}${pts(f.b, f)}</div></section>` : '';
    const t3 = m.third;
    const thirdBox = t3 ? `<section class="pyo-third" aria-label="${N.third}" ${mu(t3)}>
        <div class="pyo-3h">${opts.cup ? `<span class="pyo-3cup" aria-hidden="true">${opts.cup}</span>` : ''}<h3 class="pyo-h3">${N.third}</h3></div>
        <div class="pyo-3g">${slot(t3.a, t3, 'l', '3rd place')}<span class="pyo-vs">VS</span>${slot(t3.b, t3, 'r', '3rd place')}</div>${more(t3)}
      </section>` : '';
    return `${head}${finalBox}${thirdBox}${consBox}`;
  }
  return `${head}<section class="pyo-br" aria-label="${N.semi}">${semi(m.left, 'l')}${arm(m.left, 'l')}${trophy()}${arm(m.right, 'r')}${semi(m.right, 'r')}</section>${consBox}`;
}

// "Upd 3 min ago" (filled in the browser)
export function agoText(iso) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  return min < 1 ? 'Upd just now' : min < 60 ? `Upd ${min} min ago` : min < 1440 ? `Upd ${Math.round(min / 60)} hr ago` : '';
}
