// Alma Mater without the page: finding a school from what was typed, the four choices, picking ten players, and the score.
// Rounds are kept as the ten player ids + the answers ('T:Ohio State' typed, 'C:Ohio State' from the four choices), and every
// score is worked out from them here, so a fix to a player's schools or the points re-scores everything already played.
import { ALMA_MATER as SET } from '../data/league.js';
import DATA from '../data/alma-mater.json';
import { dayOf } from './run-or-pass-score.js';

export const TEAMS = DATA.teams;
export const PLAYER = Object.fromEntries(DATA.players.map((p) => [p.i, p]));
// schools: name, conference, other names, 1 = four-year (0 = junior college); the ones with the most NFL players first
export const SCHOOLS = DATA.schools.map(([name, conf, also, uni], i) => ({ name, conf, uni, i, keys: [name, ...also.split('|').filter(Boolean)].map(norm) }));
// names that changed after the game opened (Dec 2026): answers saved under the old one still count
const OLD = { "Hawai'i": 'Hawaii', 'Univ of California-San Diego': 'UC San Diego', 'Independence Comm. College': 'Independence CC', 'Fort Valley State College': 'Fort Valley State', 'Langston University': 'Langston', 'Norwich University': 'Norwich', 'Carson Newman': 'Carson-Newman', 'Southern Utah State': 'Southern Utah' };
export const said = (answer) => OLD[answer.slice(2)] || answer.slice(2);
export const schoolsOf = (p) => p.s.map((i) => SCHOOLS[i].name);

/* ---------- finding a school as he types ---------- */
export function norm(t) {
  return String(t).toLowerCase().replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/\ba and m\b/g, 'a m').replace(/ st$/, ' state').replace(/^n c /, 'nc ').replace(/^(u c|u s|l s|t c|b y|s m|u n|u t|u a|u m) /, (x) => x.replace(/ /g, ''));
}
const short = (k) => { const w = k.split(' ').filter((x) => x !== 'of'); return w.length > 1 ? w.map((x) => x[0]).join('') : ''; };   // Ohio State = os, osu
const rank = (s, q) => {
  let best = 9;
  for (const k of s.keys) {
    const words = k.split(' '), i = short(k);
    if (k === q) best = Math.min(best, 0); else if (i && (q === i + 'u' || (q.length > 2 && q === i))) best = Math.min(best, 1); else if (k.startsWith(q)) best = Math.min(best, 2);
    else if (q.split(' ').every((t) => words.some((w) => w.startsWith(t)))) best = Math.min(best, 3);
  }
  return best;
};
export function find(text, max = 5) {
  const q = norm(text); if (!q) return [];
  if (q.length === 1) return SCHOOLS.filter((s) => s.keys[0].startsWith(q)).slice(0, max);   // the first letter already helps (owner): O = Ohio State, Oklahoma, ...
  return SCHOOLS.map((s) => [rank(s, q), s]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].i - b[1].i).slice(0, max).map((x) => x[1]);
}
export const exact = (text) => { const q = norm(text), hit = SCHOOLS.filter((s) => s.keys.includes(q)); return hit.length === 1 ? hit[0] : null; };
const apart = (a, b) => { let d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); d = n; } return d[b.length]; };
// nothing starts with what he typed: the closest names, so a misspelling ("clemsen", "Tennesee") still finds his school
export function guess(text, max = 5) {
  const t = norm(text).replace(/^(the )?((university|college) of )/, '').replace(/ university$/, ''), by = find(t, max); if (by.length) return by;
  return SCHOOLS.map((s) => [Math.min(...s.keys.map((k) => apart(t.replace(/ /g, ''), k.replace(/ /g, '')) / Math.max(4, k.length))), s])
    .filter((x) => x[0] <= 0.34).sort((a, b) => a[0] - b[0] || a[1].i - b[1].i).slice(0, max).map((x) => x[1]);
}

/* ---------- dice that always roll the same for the same words ---------- */
const dice = (seed) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = (list, rnd) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// four choices: his school + three just like it (owner: comparable schools, no giveaways): all from its own conference, picked from the ones with
// the closest number of NFL players. A conference too small for that is filled from the same level (big conferences / the rest of the top
// division / the division below / small colleges), never from a lower one. Never a school he also went to. The same four for everybody in a weekly ten.
const NEAR = 8;                 // how many of the closest schools the three are drawn from
const confOf = (n) => SCHOOLS.find((s) => s.name === n)?.conf;
// one school per conference names it (the numbers in the file can change)
const LEVELS = [['Ohio State', 'Alabama', 'Miami', 'Oklahoma', 'USC'], ['Memphis', 'Marshall', 'Toledo', 'Boise State', 'Troy'],
  ['Montana', 'Delaware', 'North Dakota State', 'Harvard', 'Hampton', 'Grambling State', 'Eastern Illinois', 'Furman', 'McNeese State', 'Holy Cross']].map((l) => new Set(l.map(confOf)));
const level = (s) => { const i = LEVELS.findIndex((l) => l.has(s.conf)); return i < 0 ? LEVELS.length : i; };
// no conference of their own (or a tiny one here): the schools they get mixed up with
const PEERS = {
  'Notre Dame': ['USC', 'Michigan', 'Penn State', 'Ohio State', 'Stanford', 'Michigan State', 'Boston College', 'Pitt'],
  BYU: ['Utah', 'Boise State', 'Colorado State', 'San Diego State', 'Utah State', 'Arizona State', 'TCU'],
  Liberty: ['Old Dominion', 'Marshall', 'Appalachian State', 'James Madison', 'Coastal Carolina', 'East Carolina'],
  'Minnesota State': ['Northwest Missouri State', 'Omaha', 'Ferris State', 'Grand Valley State', 'Saginaw Valley State'],
  'Western State': ['Chadron State', 'Kearney State', 'West Texas A&M', 'Pittsburg State (KS)', 'Abilene Christian'],
  'Chadron State': ['Western State', 'Kearney State', 'Omaha', 'Northwest Missouri State', 'Missouri Western', 'Washburn'],
  'Coe College': ['Mount Union', 'Minnesota State', 'Northwest Missouri State', 'Omaha', 'Washburn'],
  'Mount Union': ['Tiffin', 'Grand Valley State', 'Ferris State', 'Saginaw Valley State', 'Indiana (Pa.)', 'Shepherd'],
};
export function choices(p, seed) {
  const rnd = dice(seed + p.i), it = SCHOOLS[p.s[0]], ok = SCHOOLS.filter((s) => s.uni && !p.s.includes(s.i));
  const close = (list) => shuffle([...list].sort((a, b) => Math.abs(a.i - it.i) - Math.abs(b.i - it.i)).slice(0, NEAR), rnd), peers = PEERS[it.name];
  const out = close(ok.filter((s) => (peers ? peers.includes(s.name) : s.conf === it.conf))).slice(0, 3);
  for (const s of close(ok.filter((x) => !out.includes(x) && level(x) === level(it)))) { if (out.length === 3) break; out.push(s); }
  return shuffle([it, ...out], rnd).map((s) => s.name);
}

/* ---------- the ten ---------- */
const DAY = 864e5, first = () => Date.parse(SET.first + 'T00:00Z');
export const weekStart = (i) => new Date(first() + i * 7 * DAY).toISOString().slice(0, 10);
export const weekNow = (t) => Math.max(0, Math.floor((dayOf(t) - first()) / (7 * DAY)));
// 3 easy, 4 in the middle, 3 hard, in that order (d = 1, 2, 3)
const ten = (list, rnd) => [[1, 3], [2, 4], [3, 3]].flatMap(([d, n]) => shuffle(list.filter((p) => p.d === d), rnd).slice(0, n)).map((p) => p.i);
// the lists written ahead of time; once they run out, a ten drawn from everybody
export const weekTen = (i) => DATA.weekly[i] || ten(DATA.players, dice('week' + i));
// a random ten: nobody he has had already (until he has had them all), nobody from this week's ten or one still to come
export function randomTen(seen, week, rnd = Math.random) {
  const wait = new Set([...DATA.weekly.slice(week).flat(), ...weekTen(week)]), had = new Set(seen), open = DATA.players.filter((p) => !wait.has(p.i));
  const out = [];
  for (const [d, n] of [[1, 3], [2, 4], [3, 3]]) {
    const L = open.filter((p) => p.d === d); out.push(...[...shuffle(L.filter((p) => !had.has(p.i)), rnd), ...shuffle(L.filter((p) => had.has(p.i)), rnd)].slice(0, n).map((p) => p.i));
  }
  return out;
}

/* ---------- the score ---------- */
export const points = (id, answer) => { const p = PLAYER[id]; return p && answer && schoolsOf(p).includes(said(answer)) ? (answer[0] === 'T' ? SET.named : SET.choice) : 0; };
export function score(r) {
  const each = r.players.map((id, i) => points(id, r.answers[i]));
  return { each, total: each.reduce((a, b) => a + b, 0), right: each.filter(Boolean).length, named: each.filter((x) => x === SET.named).length };
}
export const MOST = 10 * SET.named;
// random rounds: ranked by average once he has SET.freeMin of them
export function randomBoard(rows) {
  const by = {};
  for (const r of rows) { const b = (by[r.who] ??= { who: r.who, n: 0, sum: 0, best: 0 }); b.n++; b.sum += r.total; b.best = Math.max(b.best, r.total); }
  return Object.values(by).map((b) => ({ ...b, avg: b.sum / b.n, in: b.n >= SET.freeMin })).sort((a, b) => b.in - a.in || b.avg - a.avg || b.n - a.n);
}
