// League scoring (Constitution Article 3, Section 4): the tables as agreed live in
// src/data/constitution.js (SCORING); the Commissioner can change them on the site
// (Settings > Commissioner > Scoring), saved in Supabase league_settings under 'scoring'
// (migration 027). Pages draw the agreed tables at build time, then swap in the saved ones.
import { SCORING } from '../data/constitution.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// position pills in each table's title
const PILLS = { offense: [['QB', '#ed402e'], ['RB', '#0c9bd7'], ['WR', '#2eb57b'], ['TE', '#f4862c']], kickers: [['K', '#a55cec']], defense: [['DST', '#989898']] };

// "6 points" -> { n: '6', u: 'points' }; "-2 points" is negative; "25 yards per point" is a rate
export function scoringValue(v) {
  const m = String(v).trim().match(/^([+-]?[\d.]+)\s*(.*)$/);
  return m ? { n: m[1], u: m[2], neg: m[1].startsWith('-'), per: /\bper\b/i.test(m[2]) } : { n: String(v), u: '' };
}

// short units for the value column ("6 pts", "25 yds per pt")
const short = (u) => u.replace(/\byards\b/gi, 'yds').replace(/\bpoints\b/gi, 'pts').replace(/\bpoint\b/gi, 'pt');

const tableHtml = (t) => `<table class="cn-tab cn-tab-${esc(t.k)}">
    <thead><tr><th scope="col"><span class="cn-tt">${esc(t.title)}</span><span class="cn-pp">${(PILLS[t.k] || []).map(([p, c]) => `<i style="background:${c}">${p}</i>`).join('')}</span></th><th scope="col">Value</th></tr></thead>
    <tbody>${(t.rows || []).map(([what, v]) => { const x = scoringValue(v); return `<tr><td>${esc(what)}</td><td><span class="cn-v"><b class="${x.neg ? 'neg' : x.per ? 'per' : ''}">${esc(x.n.replace(/^-/, '−'))}</b><small>${esc(short(x.u))}</small></span></td></tr>`; }).join('')}</tbody>
  </table>`;

// two columns (one on phones), the tables kept in order and dealt so the columns come out even
export function scoringHtml(tables = SCORING) {
  const size = (t) => (t.rows?.length || 0) + 2;
  let best = 0, gap = Infinity;
  for (let m = 0; m < 1 << tables.length; m += 2) { // first table always left
    const d = Math.abs(tables.reduce((a, t, i) => a + (m >> i & 1 ? -size(t) : size(t)), 0));
    if (d < gap) { gap = d; best = m; }
  }
  const cols = [tables.filter((_, i) => !(best >> i & 1)), tables.filter((_, i) => best >> i & 1)];
  return cols.map((c) => `<div class="cn-scol">${c.map(tableHtml).join('')}</div>`).join('');
}

// the Commissioner's saved tables, or null (none saved / can't reach the database)
export async function loadScoring(sb) {
  try {
    const { data, error } = await sb.from('league_settings').select('value, updated_at').eq('key', 'scoring').maybeSingle();
    if (error || !Array.isArray(data?.value) || !data.value.length) return null;
    return data.value;
  } catch { return null; }
}

export { SCORING };
