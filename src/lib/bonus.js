// Bonus page helpers, shared by the build (src/pages/bonus.astro) and the browser (live refresh).
// Faces are drawn once per page as <symbol>s (#bn-f-<key>) and used by reference, so the page
// doesn't carry the same avatar dozens of times.

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// face: <use> of the page's symbol, or the initials when there's no art
export const faceUse = (key, cls = 'bn-av', have = null) => {
  const k = String(key || '').toLowerCase();
  if (!k || (have && !have.has(k))) return `<span class="${cls} bn-ini" aria-hidden="true">${k ? esc(k.slice(0, 2).toUpperCase()) : ''}</span>`;
  return `<svg class="${cls}" aria-hidden="true"><use href="#bn-f-${k}"/></svg>`;
};

// "beat SCOTTY" -> "beat Scotty" (manager names come in caps from Yahoo)
export const tidy = (d) => String(d || '').replace(/\b[A-Z]{3,}\b/g, (w) => w[0] + w.slice(1).toLowerCase());

// categories whose number is a margin, not points
const MARGIN = new Set(['photo-finish', 'blow-out', 'bad-beat']);
export const valueText = (key, v) => (v == null || v === '' || v === '--' ? '' : MARGIN.has(key) ? `by ${v}` : `${v} pts`);

// what won a settled week, in one line: "Jahmyr Gibbs · 37.90 pts", "Beat Scotty by 1.66"
export const wonWith = (key, c) => {
  const v = valueText(key, c?.value), d = tidy(c?.detail).replace(/^beating\b/i, 'beat')
    .replace(/^(\S)\S* (.+) \+ (\S)\S* (.+)$/, '$1. $2 + $3. $4');   // two players: "C. Hubbard + K. Williams", so it stays on one line
  const t = !d ? v : MARGIN.has(key) && v ? `${d} ${v}` : [d, v].filter(Boolean).join(' · ');
  return t && t[0].toUpperCase() + t.slice(1);
};

// rank with ties (1, 1, 3 ...)
const ranked = (rows) => rows.map((r, i, a) => ({ ...r, rank: i && a[i - 1].value === r.value ? null : i + 1 }))
  .map((r, i, a) => ({ ...r, rank: r.rank ?? a.slice(0, i).reverse().find((x) => x.rank)?.rank }));

// the week's category race: every team when bonus.json carries the full list ("all"), else its top 3
export const categoryRows = (cat) => ((cat?.all?.length ? cat.all : cat?.leaders) || [])
  .filter((l) => l.face && l.manager !== 'TBD')
  .map((l) => ({ rank: l.rank, key: l.face, name: l.manager, detail: tidy(l.detail), value: l.value }));

// the high score race: every team's score from scoreboard.json
export const highRows = (sb) => {
  if (!sb?.matchups?.length || sb.status === 'pregame') return [];
  const teams = sb.matchups.flatMap((m) => [m.home, m.away]).filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map((t) => ({ key: t.face, name: t.name, detail: t.left > 0 ? `${t.left} to play` : sb.status === 'final' ? '' : 'All played', value: Number(t.score).toFixed(2) }));
  return teams.every((t) => +t.value === 0) ? [] : ranked(teams);
};

// the site's drop-down arrow (solid rounded triangle)
export const DROP = '<svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';

// one race board: header (art, name, what it's for, what it pays), the first `cut` rows, the rest behind "Show all"
export function board(race, rows, art, { id = '', have = null, link = (k, h) => h, cut = 5, open = false } = {}) {
  if (!race) return '';
  const list = rows.map((r, i) => `<li class="bn-lr${r.rank === 1 ? ' first' : ''}${i >= cut ? ' more' : ''}" data-k="${esc(r.key)}">
      <span class="bn-rk">${r.rank ?? ''}</span>
      ${faceUse(r.key, 'bn-av', have)}
      <span class="bn-who"><b>${link(r.key, esc(r.name))}</b>${r.detail ? `<small>${esc(r.detail)}</small>` : ''}</span>
      <span class="bn-val">${esc(r.value)}</span>
    </li>`).join('');
  const more = rows.length > cut ? `<button type="button" class="bn-more" aria-expanded="${open}"><span>${open ? `Top ${cut}` : `Show all ${rows.length}`}</span>${DROP}</button>` : '';
  return `<article class="bn-board${open ? ' open' : ''}"${id ? ` data-board="${id}"` : ''} data-n="${rows.length}" data-cut="${cut}">
    <header class="bn-bh">
      <span class="bn-ic">${art || ''}</span>
      <span class="bn-bt"><b>${esc(race.label)}</b><small>${esc(race.description)}</small></span>
      <span class="bn-pay">$${esc(race.amount)}</span>
    </header>
    ${list ? `<ol class="bn-lb">${list}</ol>${more}` : '<p class="bn-empty">Starts at kickoff.</p>'}
  </article>`;
}

export const stateText = (s) => (s === 'live' ? 'Live' : s === 'final' ? 'Final' : 'Up next');
