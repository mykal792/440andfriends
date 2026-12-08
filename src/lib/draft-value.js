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
