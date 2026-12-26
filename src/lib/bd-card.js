// One Big Dots player card (owner, Dec 2026), shared by the Dot Pot page's Big Dots race (Live) and the Big Dots tab's
// By season cards, so both stay in step. The look lives in dot-pot.astro's global styles (.bdr-c ...).
//   front  position banner, (dot top right: race only), NFL library drawing or "Not pictured", first name (Laro Soft),
//          LAST NAME (Rotundo), points between position-color rules, manager chip; phones: no points, the manager / pick
//          as plain text, then a Stats button in the position's color so it's clear the card turns over
//   back   the big lively dot top center, name + NFL team + games, big points + per game, 5 stat rows, position pill
// x = {player, pos, pts, g, face, nfl | team, manager, ...nflverse season stats}
import { superDot, esc } from './medals.js';

export const POS_LONG = { QB: 'Quarterback', RB: 'Running back', WR: 'Wide receiver', TE: 'Tight end' };
export const lastName = (n) => { const w = String(n).trim().split(/\s+/); return w.length > 1 ? w.slice(1).join(' ') : w[0]; };
export const firstName = (n) => { const w = String(n).trim().split(/\s+/); return w.length > 1 ? w[0] : ''; };
export const pts1 = (v) => (+v).toFixed(1);
const c0 = (v) => (v == null ? '—' : Math.round(+v).toLocaleString('en-US'));

// the stats that make his case, per position: [label, value] rows for the card's back, and one short line for a list
export const caseRows = (x) => x.g == null ? [] : x.pos === 'QB'
  ? [['Pass yards', c0(x.pass_yds)], ['Pass TD', c0(x.pass_td)], ['Interceptions', c0(x.int)], ['Rush yards', c0(x.rush_yds)], ['Rush TD', c0(x.rush_td)]]
  : x.pos === 'RB'
    ? [['Rush yards', c0(x.rush_yds)], ['Rush TD', c0(x.rush_td)], ['Catches', c0(x.rec)], ['Rec yards', c0(x.rec_yds)], ['Rec TD', c0(x.rec_td)]]
    : [['Catches', c0(x.rec)], ['Targets', c0(x.tgt)], ['Rec yards', c0(x.rec_yds)], ['Rec TD', c0(x.rec_td)], ['Yards a catch', x.rec ? (x.rec_yds / x.rec).toFixed(1) : '—']];
export const caseLine = (x) => x.g == null ? '' : x.pos === 'QB'
  ? `${c0(x.pass_yds)} yds · ${c0(x.pass_td)} TD · ${c0(x.int)} INT · ${c0(x.rush_yds)} rush yds`
  : x.pos === 'RB'
    ? `${c0(x.rush_yds)} rush yds · ${c0(x.rush_td)} TD · ${c0(x.rec)} rec · ${c0(x.rec_yds)} yds · ${c0(x.rec_td)} TD`
    : `${c0(x.rec)} rec · ${c0(x.rec_yds)} yds · ${c0(x.rec_td)} TD · ${c0(x.tgt)} targets`;

// the owner's zigzag arrow on the Stats button
const TREND = '<svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1.5 10.5l4.2-4.2 3 3 5.3-6.3M10.3 3h3.7v3.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// turn a card over (or back): the Live race, the By season cards and the profile drawer on phones
export function flipCard(c) {
  const on = !c.classList.contains('flip');
  c.classList.toggle('flip', on);
  c.setAttribute('aria-pressed', String(on));
  c.querySelector('.bdr-b')?.setAttribute('aria-hidden', String(!on));
}

// opts: art = base url of the NFL player library, year (seeds the dot), mgr = manager's name, mgrFace = his face html,
// frontDot = draw the small calm dot top right of the front (the race; By season leaves it off: owner, too many dots),
// on = lit (shadow), label = the button's aria-label, attrs = extra attributes on the button
export function bdCard(x, { art = '', year = '', mgr = '', mgrFace = '', frontDot = false, on = false, label = '', attrs = '' } = {}) {
  const pos = x.pos, rows = caseRows(x), nfl = x.nfl || x.team || '';
  const ln = lastName(x.player);
  return `<button type="button" class="bdr-c${on ? ' on' : ''}" data-pos="${pos}" aria-pressed="false" ${attrs} aria-label="${esc(label || `${POS_LONG[pos]}: ${x.player}, ${pts1(x.pts)} points. Show his stats`)}">`
    + `<span class="bdr-in"><span class="bdr-f">`
    + `<span class="bdr-ban">${POS_LONG[pos]}</span>`
    + (frontDot ? `<span class="bdr-dot">${superDot({ year, pos, player: x.player }, 'sdot calm')}</span>` : '')
    + (x.face ? `<span class="bdr-art"><img src="${art}${esc(x.face)}" alt="" loading="lazy"></span>` : `<span class="bdr-art none"><b>Not pictured</b></span>`)
    + `<span class="bdr-fn">${esc(firstName(x.player))}</span>`
    + `<span class="bdr-ln" style="--n:${Math.max(6, ln.length)}">${esc(ln)}</span>`
    + `<span class="bdr-pt"><b>${pts1(x.pts)}</b> pts</span>`
    + `<span class="bdr-mg">${mgrFace}<b>${esc(mgr)}</b></span>`
    + `<span class="bdr-st">Stats${TREND}</span>`
    + `</span><span class="bdr-b" aria-hidden="true">`
    + `<span class="bdr-bdot">${superDot({ year, pos, player: x.player + ' back' }, 'sdot')}</span>`
    + `<span class="bdr-bn">${esc(x.player)}<small>${esc([nfl, x.g != null && `${x.g} games`].filter(Boolean).join(' · '))}</small></span>`
    + `<span class="bdr-big"><b>${pts1(x.pts)}</b><small>pts${x.g ? ` · ${(x.pts / x.g).toFixed(1)} a game` : ''}</small></span>`
    + (rows.length ? `<span class="bdr-rows">${rows.map(([l, v]) => `<span><i>${l}</i><b>${v}</b></span>`).join('')}</span>` : `<span class="bdr-nost">Stats come with the next pull</span>`)
    + `<span class="bdr-bpos">${POS_LONG[pos]}</span>`
    + `</span></span></button>`;
}
