// Run or Pass: how a set of calls is scored. No page, no database: calls are kept as plain text ('RPPR...', one letter a call, and
// 'TFNNT' for how he said each drive would end), and every score on the site is worked out from them here with the answer key
// (public/run-or-pass/key.json, written by scripts/run-or-pass-games.py). So a scoring change re-scores everything already played.
import { RUN_OR_PASS as SET } from '../data/league.js';

// which part of the game he plays: d = the five picked drives, f = all of it. h (second half) and l (last five minutes) can't be picked any more
// (owner, Dec 2026: three ways to play); the ones already saved count with the full games
// (and p = Perfect 10, one 10-play touchdown drive on its own: public/run-or-pass/drives/. Just how many calls he got right; drives = who he
// said scores it, A to D, key.t = who did)
export const PARTS = [['f', 'Full Game'], ['d', '5 Drives'], ['h', '2nd half'], ['l', 'Last 5 minutes'], ['p', SET.perfect.name]];

// the calls in that part, in order: c the play, m the computer's call, d the down (0 = 4th down or a two-point try), v drive, s a surprise
export function callsOf(key, part) {
  const o = [];
  for (let i = part === 'h' ? key.h : part === 'l' ? key.l : 0; i < key.c.length; i++) {
    if (part === 'd' && key.v[i] === '.') continue;
    o.push({ c: key.c[i], m: key.m[i], d: +key.d[i], v: key.v?.[i], s: key.s[i] === '1' });
  }
  return o;
}

// % right on passes and % right on runs, averaged, so each counts the same and calling only one tops out at 50. On top: the drive
// bonus, and +1 for every right call on a roll (SET.hot in a row with at least one run and one pass in it, SET.rollMax at most).
export function score(calls, L, key, part, drives = '') {
  const o = { n: calls.length, right: 0, p: 0, P: [0, 0], R: [0, 0], downs: [[0, 0], [0, 0], [0, 0], [0, 0]], streak: 0, best: 0, roll: false, rollPts: 0, saw: 0, drives: 0, drivePts: 0 };
  let kinds = '';
  for (let i = 0; i < calls.length; i++) {
    const p = L[i], dn = o.downs[p.d ? p.d - 1 : 3];
    dn[0]++; o[p.c][0]++; if (calls[i] === 'P') o.p++;
    if (calls[i] === p.c) {
      o.right++; dn[1]++; o[p.c][1]++; if (p.s) o.saw++;
      if (o.roll && o.rollPts < SET.rollMax) o.rollPts++;
      o.best = Math.max(o.best, ++o.streak); kinds += p.c;
    } else { o.streak = 0; kinds = ''; }
    o.roll = o.streak >= SET.hot && kinds.includes('R') && kinds.includes('P');
  }
  if (part === 'd') [...key.w].forEach((w, j) => {      // a drive counts once its last call is in
    if (L.findLastIndex((p) => +p.v === j) < calls.length && drives[j] === w) { o.drives++; o.drivePts += SET.drive[w]; }
  });
  const h = [o.P, o.R].filter((q) => q[0]).map((q) => (100 * q[1]) / q[0]);
  o.base = h.length ? Math.round(h.reduce((a, b) => a + b) / h.length) : 0;
  o.total = o.base + o.drivePts + o.rollPts;
  return o;
}

// the Game of the Week changes Tuesday at 6:30 AM Eastern, with the rest of the site. Weeks go by their Tuesday ('2026-12-29').
const DAY = 864e5;
export const dayOf = (t = Date.now()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - 6.5 * 36e5;
};
const first = () => Date.parse(SET.first + 'T00:00Z');
export const weekStart = (i) => new Date(first() + i * 7 * DAY).toISOString().slice(0, 10);
export const weekNow = (t) => Math.max(0, Math.floor((dayOf(t) - first()) / (7 * DAY)));

// season standings: every weekly score added up; ties go to the better average, then fewer weeks needed
export function seasonBoard(rows) {
  const by = {}, top = {};
  for (const r of rows) top[r.week] = Math.max(top[r.week] ?? 0, r.total);
  for (const r of rows) { const b = (by[r.who] ??= { who: r.who, n: 0, sum: 0, wins: 0 }); b.n++; b.sum += r.total; if (r.total === top[r.week] && r.closed) b.wins++; }
  return Object.values(by).map((b) => ({ ...b, avg: b.sum / b.n })).sort((a, b) => b.sum - a.sum || b.avg - a.avg);
}
// Old games, 5 Drives or Full Game: games played, average score, % right on passes and runs. Ranked by average once he has SET.freeMin games.
export function freeBoard(rows) {
  const by = {};
  for (const r of rows) { const b = (by[r.who] ??= { who: r.who, n: 0, sum: 0, P: [0, 0], R: [0, 0] }); b.n++; b.sum += r.total; for (const k of ['P', 'R']) { b[k][0] += r.s[k][0]; b[k][1] += r.s[k][1]; } }
  return Object.values(by).map((b) => ({ ...b, avg: b.sum / b.n, in: b.n >= SET.freeMin })).sort((a, b) => b.in - a.in || b.avg - a.avg);
}
// Perfect 10: drives played, calls right a drive, his best, touchdown scorers named, and perfect ones. Most perfect 10s first, then the best
// drive, then scorers (the bonus), then the average.
export function driveBoard(rows) {
  const by = {};
  for (const r of rows) { const b = (by[r.who] ??= { who: r.who, n: 0, right: 0, best: 0, scorers: 0, perfect: 0 }); b.n++; b.right += r.s.right; b.best = Math.max(b.best, r.s.right); if (r.scorer) b.scorers++; if (r.s.right === r.s.n) b.perfect++; }
  return Object.values(by).map((b) => ({ ...b, avg: b.right / b.n })).sort((a, b) => b.perfect - a.perfect || b.best - a.best || b.scorers - a.scorers || b.avg - a.avg);
}
