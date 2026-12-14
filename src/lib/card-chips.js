// Casino chips for the Card Room tables (owner, Dec 2026): a striped chip in each member's color (league.js CHIPS,
// saved per member by card_chip(), migration 054). chipFace() = one chip seen from above (buttons, the picker);
// chipStack() = a stack seen from the side, one chip per denomination step, so a bigger bet stands taller.
export const DENOMS = [500, 100, 25, 10, 5, 1];
const STACK = [25, 10, 5, 1];   // a stack counts in small chips so a bigger bet stands taller
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function chipOf(list, key) { return list.find((c) => c.key === key) || list[0] || { key: 'charcoal', base: '#333333', edge: '#ffffff' }; }

// how many chips a bet takes (greedy over the denominations), capped so a stack stays on the table
export function chipCount(amt, cap = 10) {
  let n = 0, a = Math.max(0, Math.round(amt));
  for (const d of STACK) { n += Math.floor(a / d); a %= d; }
  return Math.max(amt > 0 ? 1 : 0, Math.min(cap, n));
}

// a chip from above: base disc, six edge stripes, a dashed inner ring, the white middle with the value
export function chipFace(c, label = '') {
  const stripes = Array.from({ length: 6 }, (_, i) => `<rect x="45" y="1" width="10" height="15" rx="2" transform="rotate(${i * 60} 50 50)"/>`).join('');
  return `<svg class="cc-face" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="${c.base}"/>
    <g fill="${c.edge}">${stripes}</g>
    <circle cx="50" cy="50" r="33" fill="none" stroke="${c.edge}" stroke-width="3" stroke-dasharray="6 5" opacity=".9"/>
    <circle cx="50" cy="50" r="26" fill="#fff"/>
    ${label ? `<text x="50" y="${label.length > 3 ? 56 : label.length > 2 ? 57.5 : 59}" text-anchor="middle" font-size="${label.length > 3 ? 18 : label.length > 2 ? 21 : 25}" fill="#333" font-family="'Rotundo 440','Rotundo',ui-rounded,system-ui,sans-serif">${esc(label)}</text>` : ''}</svg>`;
}

// a stack from the side, drawn in SVG (one chip = edge band with stripes + the top with its dashed ring);
// `fresh` = how many of the top chips just landed (they drop in)
export function chipStack(c, amt, fresh = 0, cap = 10) { return chipStackN(c, chipCount(amt, cap), fresh); }
// a stack of exactly n chips (poker sizes its stacks in big blinds)
export function chipStackN(c, n, fresh = 0) {
  if (!n) return '';
  const W = 40, RY = 11, T = 5.5, H = RY * 2 + T + (n - 1) * T + 1;
  const g = Array.from({ length: n }, (_, i) => {
    const cy = H - RY - T - 1 - i * T, drop = i >= n - fresh;
    return `<g class="cc${drop ? ' drop' : ''}" style="--d:${Math.max(0, i - (n - fresh)) * 70}ms">
      <path d="M0 ${cy}v${T}a${W / 2} ${RY} 0 0 0 ${W} 0v${-T}z" fill="${c.base}"/>
      <path d="M.6 ${cy + T / 2}a${W / 2 - .6} ${RY} 0 0 0 ${W - 1.2} 0" fill="none" stroke="${c.edge}" stroke-width="${T - 1.6}" stroke-dasharray="4.2 6.4"/>
      <path d="M0 ${cy}v${T}a${W / 2} ${RY} 0 0 0 ${W} 0v${-T}z" fill="#000" opacity=".14"/>
      <ellipse cx="${W / 2}" cy="${cy}" rx="${W / 2}" ry="${RY}" fill="${c.base}"/>
      <ellipse cx="${W / 2}" cy="${cy}" rx="${W / 2 - 1.5}" ry="${RY - 1}" fill="none" stroke="${c.edge}" stroke-width="2.4" stroke-dasharray="3.4 6"/>
      <ellipse cx="${W / 2}" cy="${cy}" rx="${W * .26}" ry="${RY * .52}" fill="#fff"/></g>`;
  }).join('');
  return `<svg class="cc-stack" viewBox="0 0 ${W} ${H}" style="--n:${n}" aria-hidden="true">${g}</svg>`;
}
