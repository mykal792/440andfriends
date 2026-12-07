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
