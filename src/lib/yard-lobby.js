// The front page of both yard games, washers + beer pong (owner, Jan 2027: "the setup should be the same"). One file, so they can't drift apart:
//   the page = Play the computer | Challenge a league mate (washers also has Toss 10), a small link to pass one phone around, a game he left, his matches, matches to watch, the records, Finished.
//   the box  = tap one of those and it pops up right there: 1 on 1 | 2 on 2, the line-up (you vs them), everybody's face to pick from, one big button. No pages to tap through.
// Each game hands over its own bits (washers.js / pong.js, `yardLobby({...})`): how a match reads in one line, its two extra record tiles, cups, and what Play / Challenge do.
// Addresses: #cpu, #challenge (+ ?vs=2 = 2 on 2), #phone open the box; the Stoop's buttons use them. OLD = the ones from before.
import { patchHtml } from './patch.js';
import { keepPlace } from './keep-place.js';
import { pFace, pName } from './profile-link.js';
import { sum, wl, run as streak } from './washers-records.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ARR = '<svg class="ws-arr" viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z"/></svg>';
const PC = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="8" width="36" height="25" rx="4" fill="#fff"/><path d="M20 33v6M28 33v6M14 40h20"/><path d="M17 17v3M31 17v3M17 25q7 4 14 0"/></svg>';
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const TITLE = { cpu: 'Play the computer', challenge: 'Challenge a league mate', phone: 'Pass one phone around' }, OLD = { here: 'cpu', online: 'challenge' };
const KINDS = [['all', 'All'], ['1', '1 on 1'], ['2', '2 on 2'], ['cpu', 'CPU']];
export const place = (l, i, f) => l.findIndex((x) => f(x) === f(l[i])) + 1;
export const box = (h, note, body) => `<div class="ws-box"><div class="ws-bh"><h2>${h}</h2><span>${note}</span></div>${body}</div>`;
const seg = (l, on, attr) => `<div class="ws-seg sm" style="--n:${l.length};--i:${Math.max(0, l.findIndex((x) => x[0] === on))}">${l.map(([v, t]) => `<button type="button" ${attr}="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;

/* g = { root, el, base, path, guys, name, face, store, me(), levels, cups: [6, 10] or null, cup0, matches(), sideOf(m), team(m, side), line(m), games(key, kind), tiles(key, matches, cpu games),
         old() = words for a game he left or null, solo() = the extra card or null, extra() = more records, rule(mode, men) = one line over the button, play({ a, b, cpu, level, cups }), challenge(opp, opp2, mate, cups) } */
export function yardLobby(g) {
  const { root, el, base, name, face, store } = g, KEYS = g.guys.map((x) => x.key), me = () => g.me()?.key, any = (l) => l[Math.floor(Math.random() * l.length)];
  const who = (k) => `<span class="ws-who">${pFace(k, face(k))}${pName(k, `<b>${esc(name(k))}</b>`)}</span>`;
  const login = `<a class="ws-go" href="${base}/login/?next=${encodeURIComponent(base + g.path)}">Log in</a>`;
  let size = store.get('men', 1), cups = store.get('cups', g.cup0), kind = 'all', opened = null, all = false;
  if (g.cups && !g.cups.includes(cups)) cups = g.cup0;

  /* ---------- records ---------- */
  const tile = ([h, v, n = '']) => `<div><small>${h}</small><b>${v}</b><small>${n}</small></div>`, won = (x) => (x.n ? `${x.pct}% won` : 'None yet');
  function numbers(k, mine) {
    const c = g.games(k, 'cpu'); if (kind === 'cpu' && !mine) return `<div class="ws-nums cpu">${g.levels.map((l) => { const x = sum(c.filter((y) => y.level === l)); return tile([l, wl(x), won(x)]); }).join('')}</div>`;
    const l = g.games(k, 'all'), s = sum(l), one = sum(l.filter((x) => x.size === 1)), two = sum(l.filter((x) => x.size === 2)), pc = sum(c), vs = {};
    for (const x of l) for (const o of x.vs) (vs[o] ??= []).push(x);
    const him = Object.entries(vs).map(([o, y]) => [o, sum(y)]).sort((a, b) => b[1].n - a[1].n || b[1].w - a[1].w || name(a[0]).localeCompare(name(b[0])));
    return `<div class="ws-nums">${[['1 on 1', wl(one), won(one)], ['2 on 2', wl(two), won(two)], ['Vs CPU', wl(pc), won(pc)], ['Best streak', s.best, s.best === 1 ? 'win' : 'wins in a row'], ...g.tiles(k, l, c)].map(tile).join('')}</div>
      ${him.length ? `<h3>Head to head</h3><div class="ws-h2h">${him.map(([o, x]) => `<span>${who(o)}<b>${wl(x)}</b></span>`).join('')}</div>` : ''}`;
  }
  function records() {
    const k = me(), pc = kind === 'cpu'; if (!k) return `<div class="ws-pre ws-box"><div><h2>Records</h2><p>Log in to see who’s winning and to have yours kept.</p></div>${login}</div>`;
    const s = sum(g.games(k, 'all')), l = g.guys.map((x) => ({ who: x.key, ...sum(g.games(x.key, kind)) })).filter((x) => x.n).sort((a, b) => b.w - a.w || a.l - b.l || name(a.who).localeCompare(name(b.who)));
    return `<div class="ws-box"><div class="ws-mine">${face(k)}<div><h2>Your record</h2><p>${s.n ? streak(s.run) : 'No matches finished yet.'}</p></div><strong>${wl(s)}</strong></div>${numbers(k, true)}</div>
      <div class="ws-box ws-stand"><div class="ws-bh"><h2>League records</h2><span>${pc ? 'Against the computer' : 'Matches won'}</span></div>${seg(KINDS, kind, 'data-kind')}
      ${l.length ? `<div class="ws-rh"><i></i><i>W-L</i><i>Win %</i><i>Streak</i></div>${l.map((x, i) => `<div class="ws-rr${x.who === k ? ' me' : ''}"><button type="button" data-rec="${x.who}" aria-expanded="${opened === x.who}"><em>${place(l, i, wl)}</em><span class="ws-who">${face(x.who)}<b>${esc(name(x.who))}</b></span><b>${wl(x)}</b><i>${x.pct}</i><i>${x.run > 0 ? 'W' : 'L'}${Math.abs(x.run)}</i>${ARR}</button>${opened === x.who ? `<div class="ws-in">${numbers(x.who)}</div>` : ''}</div>`).join('')}` : `<p class="ws-note">${pc ? 'Nobody has finished a game against the computer yet.' : 'No matches finished yet. Somebody has to go first.'}</p>`}</div>`;
  }

  /* ---------- the page ---------- */
  const way = (attr, pic, h, p) => `<button class="ws-way" type="button" ${attr}><u>${pic}</u><span><b>${h}</b><small>${p}</small></span>${ARR}</button>`;
  function draw() {
    const k = me(), M = g.matches(), mine = k ? M.filter(g.sideOf) : [], live = mine.filter((m) => m.status === 'live').sort((a, b) => (b.due === k) - (a.due === k)), rest = M.filter((m) => m.status === 'live' && !mine.includes(m)), done = M.filter((m) => m.status !== 'live');
    const old = g.old(), solo = g.solo?.(), pals = KEYS.filter((x) => x !== k).slice(3, 5), ms = (l) => `<div class="ws-ms">${l.map(g.line).join('')}</div>`;
    el.innerHTML = `<div class="ws-ways${solo ? ' three' : ''}">${way('data-box="cpu"', PC, TITLE.cpu, 'Right now, 1&nbsp;on&nbsp;1 or 2&nbsp;on&nbsp;2.')}${way('data-box="challenge"', pals.map(face).join(''), TITLE.challenge, 'A real match. He gets a notice and plays now or later.')}${solo ? way('data-solo', solo.pic, solo.h, solo.p) : ''}<button class="ws-one" type="button" data-box="phone">Everybody here? <b>${TITLE.phone}</b></button></div>
      ${old ? `<div class="ws-pre ws-box"><div><h2>Game going</h2><p>${old}</p></div><button class="ws-go" type="button" data-old>Pick it back up</button></div>` : ''}
      ${live.length ? box('Your matches', '', ms(live)) : ''}${rest.length ? box('Going on now', 'Tap to watch', ms(rest)) : ''}${records()}${g.extra?.() ?? ''}
      ${done.length ? box('Finished', '', `<div class="ws-ms two">${done.slice(0, all ? 40 : 4).map(g.line).join('')}</div>${done.length > 4 ? `<button class="ws-sm ws-all" type="button" data-all>${all ? 'Show less' : 'Show more'}</button>` : ''}`) : ''}`;
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
    if (d.box) open(d.box); else if (d.kind) { kind = d.kind; opened = null; keepPlace(draw); } else if (d.rec) { opened = opened === d.rec ? null : d.rec; keepPlace(draw); } else if ('all' in d) { all = !all; keepPlace(draw); }
  });

  /* ---------- the box. S = who's in it: 0 + 1 one side, 2 + 3 the other (1 on 1 = 0 and 2); at = the spot the next face goes in ---------- */
  const dlg = document.createElement('dialog'); dlg.className = 'yl'; dlg.innerHTML = '<div class="yl-in"></div>'; root.append(dlg); const inn = dlg.firstChild;
  let mode = 'cpu', S = [], at = 2, bots = store.get('bots', [false, false, false, false]), level = store.get('level', 'Good'), bad = '', busy = false;
  if (!g.levels.includes(level)) level = 'Good';
  const seats = () => (size === 2 ? [0, 1, 2, 3] : [0, 2]), fixed = (i) => !i && mode !== 'phone' && !!me(), empty = () => seats().find((i) => !S[i]), bot = (i) => (mode === 'cpu' ? i > 0 : mode === 'phone' && bots[i]);
  function fill() {        // the computer's box opens ready to play: the same guys as last time, or anybody
    S = mode === 'challenge' ? [] : [...store.get('with-' + mode, [])]; if (me() && (mode !== 'phone' || !S[0])) { const j = S.indexOf(me()); if (j > 0) S[j] = null; S[0] = me(); }
    S = [0, 1, 2, 3].map((i) => (KEYS.includes(S[i]) && S.indexOf(S[i]) === i ? S[i] : null));
    if (mode === 'cpu') for (const i of [0, 2, 1, 3]) S[i] ??= any(KEYS.filter((k) => !S.includes(k)));
    at = empty() ?? seats().at(-1);
  }
  function paint() {
    const k = me(), l = seats(), out = mode === 'challenge' && !k, hole = empty(), nb = l.filter(bot).length, men = l.length - nb, L = (i) => (fixed(i) ? 'You' : S[i] ? esc(name(S[i])) : !i || i === 1 ? 'Partner' : 'Against');
    const spot = (i) => `<div class="yl-s"><button type="button" data-spot="${i}"${fixed(i) ? ' disabled' : ` aria-pressed="${at === i}"`} class="${S[i] ? '' : 'no'}"><u>${S[i] ? face(S[i]) : '?'}</u><b>${L(i)}</b></button>${mode === 'phone' ? seg([['0', 'Guy'], ['1', 'CPU']], bots[i] ? '1' : '0', `data-bot="${i}" data-v`) : ''}</div>`;
    const side = (a) => `<div class="yl-side${a ? '' : ' b'}">${l.filter((i) => (i < 2) === a).map(spot).join('')}</div>`;
    const open1 = mode === 'challenge' && size === 1 && S[2] && g.matches().some((m) => m.status === 'live' && !m.a2 && g.sideOf(m) && g.team(m, g.sideOf(m) === 'a' ? 'b' : 'a')[0] === S[2]);
    const go = hole != null ? (hole === 1 ? 'Pick a partner' : size === 2 && !S[2] !== !S[3] ? 'Pick one more' : 'Pick an opponent') : !men ? 'Somebody has to play' : mode !== 'challenge' ? 'Play' : open1 ? 'Open your match' : size === 1 ? `Challenge ${esc(name(S[2]))}` : 'Send the challenge';
    const html = `<header><h2>${TITLE[mode]}</h2><button class="yl-x" type="button" data-shut aria-label="Close">${X}</button></header>${out ? `<p class="yl-note">Log in to take on anyone in the league, each on his own phone.</p><footer>${login}</footer>` : `<div class="yl-sc">${seg([['1', '1 on 1'], ['2', '2 on 2']], String(size), 'data-size')}
      <div class="yl-vs">${side(true)}<i>vs</i>${side(false)}</div>
      <div class="yl-guys">${KEYS.map((x) => { const i = l.find((j) => S[j] === x); return `<button type="button" data-g="${x}" class="${i == null ? '' : i < 2 ? 'a' : 'b'}"${i != null && fixed(i) ? ' disabled' : ` aria-pressed="${i != null}"`}>${face(x)}<b>${esc(name(x))}</b></button>`; }).join('')}</div>
      ${g.cups ? `<div class="yl-set"><span>Cups a side</span>${seg(g.cups.map((n) => [String(n), String(n)]), String(cups), 'data-cups')}</div>` : ''}${nb ? `<div class="yl-set"><span>The computer is</span>${seg(g.levels.map((x) => [x, x]), level, 'data-lvl')}</div>` : ''}</div>
      <footer><p class="${bad ? 'bad' : ''}"${bad ? ' role="alert"' : ''}>${bad ? esc(bad) : g.rule(mode, men)}</p><button class="ws-go" type="button" data-go${hole != null || !men || busy ? ' disabled' : ''}>${go}</button></footer>`}`;
    patchHtml(inn, html);
  }
  function open(m, men) { mode = m; if (men) size = men; bad = ''; busy = false; inn.innerHTML = ''; fill(); paint(); if (!dlg.open) dlg.showModal(); dlg.focus?.(); }
  const close = () => { if (dlg.open) dlg.close(); };
  // over the Stoop its "Back to the Stoop" pill would sit on the big button, so the pages underneath hear when the box opens + closes (song-player.js `boxUp`)
  new MutationObserver(() => { for (let w = window; w !== w.parent;) { w = w.parent; try { w.dispatchEvent(new Event('s4-box')); } catch (e) { break; } } }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg) return close(); const b = e.target.closest('button'), d = b?.dataset; if (!b) return; bad = '';
    if ('shut' in d) return close();
    if (d.size) { size = +d.size; store.set('men', size); at = empty() ?? seats().at(-1); }
    else if (d.cups) { cups = +d.cups; store.set('cups', cups); } else if (d.lvl) { level = d.lvl; store.set('level', level); }
    else if (d.bot) { bots[+d.bot] = d.v === '1'; store.set('bots', bots); }
    else if (d.spot) at = +d.spot;
    else if (d.g) {
      const i = seats().find((j) => S[j] === d.g);
      if (i != null) { S[i] = null; at = i; }
      else { S.forEach((x, j) => { if (x === d.g) S[j] = null; }); if (S[at] && empty() != null) at = empty(); S[at] = d.g; const l = seats().filter((j) => !fixed(j)); at = empty() ?? l[(l.indexOf(at) + 1) % l.length]; }
    } else if ('go' in d) {
      if (mode !== 'challenge') { store.set('with-' + mode, S); const l = seats(), s = [...S]; close(); return g.play({ a: l.filter((i) => i < 2).map((i) => s[i]), b: l.filter((i) => i > 1).map((i) => s[i]), cpu: l.filter(bot).map((i) => s[i]), level, cups }); }
      busy = true; paint(); await (size === 2 ? g.challenge(S[2], S[3], S[1], cups) : g.challenge(S[2], null, null, cups)); busy = false; if (!dlg.open) return;
    }
    paint();
  });
  return { draw, open, close, error: (t) => { bad = t; if (dlg.open) paint(); },
    // what the address asks for: read it before the page tidies it away
    want: () => { const t = location.hash.slice(1), v = new URLSearchParams(location.search).get('vs'), m = TITLE[t] ? t : OLD[t] ?? (v === 'cpu' ? 'cpu' : v === '2' ? 'challenge' : null); return m ? () => open(m, v === '2' ? 2 : v === 'cpu' ? 1 : 0) : null; } };
}
