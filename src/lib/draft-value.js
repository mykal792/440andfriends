// The draft grade, shared by the profile's DRAFT drawer and The Draft page, so a pick has one
// number everywhere. Every pick in 440-data history/drafts.json carries its Draft Value Score
// (dvs) and the injury-adjusted one (adj), written by 440-data draft_value.py
// (method: 440-data docs/history/DRAFT-VALUE.md).
//
// The 0-100 grade: 50 = exactly what that draft slot usually brings, 100 = the best pick in league
// history (DVS), 0 = the worst (injury-adjusted DVS, players with 4+ games). Finished seasons only.

export const posKey = (p) => (p === 'DST' || p === 'D/ST' ? 'DEF' : String(p || '').split(',')[0]);

// a scale from the best/worst value seen: v >= 0 -> 50..100, v < 0 -> 0..50
export const scale = (hi, lo) => (v) => Math.round(Math.max(0, Math.min(100, v >= 0 ? 50 + (50 * v) / hi : 50 - (50 * v) / lo)));

export function pickGrade(drafts, isFinished) {
  let hi = 1, lo = -1;
  for (const s of drafts.seasons || []) if (isFinished(s.season)) for (const p of s.picks) {
    if (p.dvs != null) hi = Math.max(hi, p.dvs);
    if ((p.g ?? 0) >= 4 && (p.adj ?? p.dvs) != null) lo = Math.min(lo, p.adj ?? p.dvs);
  }
  return scale(hi, lo);
}

// where each pick was drafted and where he finished at his position that season ("RB4 -> RB1"):
// dr = his place among that position's picks in draft order, fr = his place by points over the fantasy weeks (never week 18).
// One helper for the profile's DRAFT drawer and The Draft page, so the note reads the same on both.
// his league points over the fantasy weeks only (never week 18): ppg x games from draft_value.py (440-data weekly/),
// else the season total (a season still going, before its weekly pull)
export const fantasyPts = (p) => (p.ppg != null && p.g != null ? p.ppg * p.g : (p.pts ?? -1e9));
export function posRanks(season) {
  const byPos = {}, out = new Map();
  for (const p of season.picks) (byPos[posKey(p.pos)] = byPos[posKey(p.pos)] || []).push(p);
  for (const list of Object.values(byPos)) list.forEach((p, i) => {
    out.set(p, { dr: i + 1, fr: list.filter((q) => fantasyPts(q) > fantasyPts(p)).length + 1 });
  });
  return out;
}

// a grade's color: red = bad (under 40), yellow = okay (40-59, around the 50 a slot usually brings), green = good (60+).
// One place for the bands, used by every grade pill (Draft page, profile drawer, team pages).
export const GRADE_BANDS = { low: 40, high: 60 };
// one line for every (i) that shows grades: what the pill colors mean (owner)
const dot = (c) => `<i style="display:inline-block;width:.75em;height:.75em;border-radius:50%;background:${c};vertical-align:-.05em;margin:0 .3em 0 0"></i>`;
export const GRADE_KEY = `<p><b>Pill colors:</b> ${dot('#8aebc1')}green = ${GRADE_BANDS.high} and up, ${dot('#f6c835')}yellow = ${GRADE_BANDS.low}&ndash;${GRADE_BANDS.high - 1}, ${dot('#ff697b')}red = under ${GRADE_BANDS.low}.</p>`;
export const gradeTone = (g) => (g >= GRADE_BANDS.high ? 'up' : g >= GRADE_BANDS.low ? 'mid' : 'dn');

// a whole draft's grade (one manager, one season): the sum of his picks' injury-adjusted DVS, on a 0-100 scale
// from the best (100) to the worst (0) season draft in league history; 50 = a draft that got what its slots usually
// bring. Overall Drafts (Draft Home), the profile's Draft Score box and each year's "Draft score" pill all use it.
// Returns { grade(year, who) -> 0-100 | null, totals: [{ who, year, v }] }. Finished seasons only.
export function seasonGrades(drafts, isFinished) {
  const totals = [];
  for (const s of drafts.seasons || []) {
    if (!isFinished(s.season)) continue;
    const t = {};
    for (const p of s.picks) { const v = p.adj ?? p.dvs; if (v != null && p.manager) t[p.manager] = (t[p.manager] || 0) + v; }
    for (const [who, v] of Object.entries(t)) totals.push({ who, year: s.season, v });
  }
  const g = scale(Math.max(1, ...totals.map((x) => x.v)), Math.min(-1, ...totals.map((x) => x.v)));
  const by = new Map(totals.map((x) => [x.year + ':' + x.who, g(x.v)]));
  return { grade: (year, who) => by.get(year + ':' + who) ?? null, totals: totals.map((x) => ({ ...x, grade: g(x.v) })) };
}
