// Beer pong: how often throws go in, how far the cups move, and thousands of made-up games through the rules.  node scripts/pong-check.mjs
import * as P from '../src/lib/pong-core.js';
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const shot = (cups, e) => { const c = pick(cups); return P.at(gauss() * 0.1, c.x + gauss() * e, c.z + gauss() * e * 1.25); };
for (const e of [0, 0.05, 0.1, 0.15, 0.2, 0.3]) { const o = [`off by ${e} ft`]; for (const n of [10, 6, 3, 1]) { const cups = n === 1 ? P.reracked(P.full(3).slice(0, 1)) : P.full(n); let m = 0, rim = 0, mv = 0; for (let i = 0; i < 400; i++) { const r = P.fly(shot(cups, e), cups); m += r.made >= 0; rim += r.hits.some((h) => h[0] === 'rim'); mv += Math.max(...r.cups.map((c, j) => Math.hypot(c.x - cups[j].x, c.z - cups[j].z))) > 0.02; } o.push(`${n} cups: ${(m / 4).toFixed(0)}% in, rim ${(rim / 4).toFixed(0)}%, a cup slid ${(mv / 4).toFixed(0)}%`); } console.log(o.join(' | ')); }
{ const c = P.full(10); let mx = 0, lean = 0, T = 0; const t0 = performance.now(); for (let i = 0; i < 500; i++) { const r = P.fly(shot(c, 0.2), c); T += r.path.length / 60; for (const [j, q] of r.cups.entries()) mx = Math.max(mx, Math.hypot(q.x - c[j].x, q.z - c[j].z)); for (const f of r.racks) for (const q of f) lean = Math.max(lean, Math.hypot(q[2], q[3])); } console.log('farthest slide in', (mx * 12).toFixed(2), 'most lean deg', (lean * 57.3).toFixed(1), 'flight s', (T / 500).toFixed(2), 'ms each', ((performance.now() - t0) / 500).toFixed(2)); }
let ot = 0, len = 0, bad = 0, red = 0, w = 0; const N = 300, SIZE = +(process.argv[2] ?? 6);
for (let g = 0; g < N; g++) { let m = [], q = P.play([], SIZE); while (!q.s.winner && m.length < 600) { if (P.canRerack(q.s) && Math.random() < 0.3) m.push(Math.random() < 0.2 ? [0, 0, 0, 0, -2] : P.rerack(Math.random() < 0.5)); else { const cups = q.racks[P.other(q.s.up)]; const t = shot(cups, 0.13); m.push([...t, P.fly(t, cups, P.gone(q, P.other(q.s.up))).made]); } q = P.play(m, SIZE, q); red += q.s.red && !q.wasRed; for (const k of 'ab') if (q.racks[k].length !== q.s.n[k]) bad++; } len += m.length; ot += q.s.ot > 0; w += q.s.winner === 'a'; if (!q.s.winner) bad++; const z = P.play(m, SIZE); if (JSON.stringify(z.racks) !== JSON.stringify(q.racks)) bad++; }
console.log(`${N} games: ${(len / N).toFixed(0)} throws each, overtime ${(ot / N * 100).toFixed(0)}%, first man won ${(w / N * 100).toFixed(0)}%, broken ${bad}`);
// the last-cup rules, one by one. h = hit, m = miss
const at = (n, seq) => { let s = { ...P.begin(10), n: { a: 5, b: n } }; for (const c of seq) s = P.step(s, c === 'h' ? 0 : -1); return s; };
const say = (t, ok) => { console.log(ok ? 'ok  ' : 'BAD ', t); if (!ok) process.exitCode = 1; };
say('one left, both balls in it: over, no redemption', at(1, 'hh').winner === 'a');
say('one left, first in, second misses: redemption', (() => { const s = at(1, 'hm'); return s.red && s.up === 'b' && !s.winner; })());
say('one left, first misses, second in: redemption', at(1, 'mh').red);
say('two left, both in: balls back, once more needed', (() => { const s = at(2, 'hh'); return s.again && s.up === 'a' && !s.red && !s.winner; })());
say('... then one more hit: over', at(2, 'hhh').winner === 'a' && at(2, 'hhmh').winner === 'a');
say('... then two misses: redemption', at(2, 'hhmm').red);
say('three left, both in, both in the last one: over', at(3, 'hhhh').winner === 'a');
say('redemption: a miss ends it', at(1, 'hmhhhm').winner === 'a');
say('redemption clears all 5: overtime, first side there shoots first', (() => { const s = at(1, 'hmhhhhh'); return s.ot === 1 && s.up === 'a' && s.n.a === 3 && s.n.b === 3; })());
// the re-racks
const c3 = P.full(3), spots = (l) => l.map((c) => [c.x, c.z].join()).join(' ');
say('3 cups: a straight line, one behind the other, on the table', (() => { const l = P.reracked(c3, P.rerack(1)); return l.every((c) => c.x === 0 && c.z < P.LEN - 0.15) && l[0].z > l[1].z && l[1].z > l[2].z; })());
say('3 cups: the triangle is the other pick', P.reracked(c3, P.rerack(0))[1].x > 0);
say('1 cup: farther back than the middle', P.reracked(c3.slice(0, 1), P.rerack(0))[0].z > P.middle(P.LEN) + 0.3);
say('a re-rack saved before Jan 2027 keeps its old spot', P.reracked(c3.slice(0, 1), [0, 0, 0, 0, -2])[0].z === Math.round(P.middle(P.LEN) * 1e4) / 1e4 && spots(P.reracked(c3, [0, 0, 0, 0, -2])) === spots(P.reracked(c3, P.rerack(0))));
// the 10 cup table: longer, and at 6 left they go back in a triangle by themselves
say('10 cups: down to 6 = a fresh triangle, the one re-rack still his', (() => { let w = P.play([], 10, null, P.LONG); for (let i = 0; w.s.n.b > 6 && i < 400; i++) { const l = w.racks[P.other(w.s.up)], c = w.s.up === 'a' ? l[0] : null, t = c ? P.at(0, c.x, c.z) : P.at(0, 1.9, 3); w = P.next(w, [...t, P.fly(t, l, 0, P.LONG).made]).w; } return w.s.n.b === 6 && w.s.rr.a === 1 && spots(w.racks.b) === spots(P.full(6, P.LONG)); })());
say('10 cups saved before: the short table, nothing moves at 6', (() => { let w = P.play([], 10); for (let i = 0; w.s.n.b > 6 && i < 400; i++) { const l = w.racks[P.other(w.s.up)], c = w.s.up === 'a' ? l[0] : null, t = c ? P.at(0, c.x, c.z) : P.at(0, 1.9, 3); w = P.next(w, [...t, P.fly(t, l).made]).w; } return w.s.n.b === 6 && spots(w.racks.b) !== spots(P.full(6)); })());
