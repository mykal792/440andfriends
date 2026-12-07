// Bonus page helpers, shared by the build (src/pages/bonus.astro) and the browser (live refresh).
// Faces are drawn once per page as <symbol>s (#bn-f-<key>) and used by reference, so the page
// doesn't carry the same avatar 50 times.

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// face: <use> of the page's symbol, or the initials when there's no art (or no one yet: TBD)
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

// One race box (this week's category or the high score), top 3.
// race: bonus.json live.category / live.high; art: the category's icon (or the high score star)
export function raceBox(race, art, { have = null, link = (k, h) => h } = {}) {
  if (!race) return '';
  const rows = (race.leaders || []).slice(0, 3).map((l) => {
    const tbd = !l.face || l.manager === 'TBD';
    const name = tbd ? 'TBD' : esc(l.manager);
    return `<li class="bn-lr${l.rank === 1 && !tbd ? ' first' : ''}${tbd ? ' tbd' : ''}">
      <span class="bn-rk">${tbd ? '' : l.rank}</span>
      ${faceUse(tbd ? '' : l.face, 'bn-av', have)}
      <span class="bn-who"><b>${tbd ? name : link(l.face, name)}</b>${l.detail ? `<small>${esc(tidy(l.detail))}</small>` : ''}</span>
      <span class="bn-val">${tbd ? '–' : esc(l.value)}</span>
    </li>`;
  }).join('');
  return `<article class="bn-race">
    <header class="bn-rh">
      <span class="bn-ic">${art || ''}</span>
      <span class="bn-rt"><span class="bn-rl"><b>${esc(race.label)}</b><i class="bn-amt">$${esc(race.amount)}</i></span><small>${esc(race.description)}</small></span>
    </header>
    <ol class="bn-lb">${rows}</ol>
  </article>`;
}

// the state pill next to "Week 13"
export const stateText = (s) => (s === 'live' ? 'Live' : s === 'final' ? 'Final' : 'Kicks off soon');
