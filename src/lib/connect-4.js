// Connect 4 on its page (src/pages/playroom/connect-4.astro). Rules + the computer: connect-4-core.js. Everything stays on the device (localStorage
// 'pr-connect4'): who's playing, the picks, the wins and the game going on, so a closed tab comes back to the same board.
// Online (mode 'net') = a kid in another house, through playroom-match.js: N is that game, drawn from my side (0 = me, 1 = the other kid).
import { COLS, ROWS, LEVELS, empty, land, won, full, think } from './connect-4-core.js';
import { liveDots, poke, laugh } from './super-dots.js';
import { confetti } from './confetti.js';
import * as snd from './washers-sound.js';
import * as net from './playroom-match.js';
import { online, kidName, onKids, askKid, signedIn, ready } from './playroom-kids.js';
import { RX } from './updates/reactions.js';
const $ = (id) => document.getElementById(id), root = $('c4');
const DOTS = ['qb', 'rb', 'wr', 'te'], NAME = { qb: 'Red', rb: 'Blue', wr: 'Green', te: 'Orange' }, KEY = 'pr-connect4';
const RX_ON = ['laugh', 'heart', 'up', 'fire', 'bang', 'haha'], RM = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

if ($('c4Setup')) start();
function start() {
  const stage = $('c4Stage'), well = $('c4Well'), hold = $('c4Hold'), cards = [...document.querySelectorAll('.c4-who')], picks = [...$('c4Pick').children];
  const moving = Object.fromEntries(DOTS.map((k) => [k, picks[0].querySelector(`[data-dot=${k}]`).innerHTML]));   // before liveDots marks them
  // S: mode, level, dots = [player 1's, player 2's], first = who starts this game (0/1), moves = columns so far, wins
  let S = { mode: 'cpu', level: 'easy', dots: ['qb', 'rb'], first: 0, moves: [], wins: [0, 0], playing: false };
  try {
    const o = JSON.parse(localStorage.getItem(KEY)) || {};
    if (['cpu', 'two', 'net'].includes(o.mode)) S.mode = o.mode; if (LEVELS[o.level]) S.level = o.level;
    if (Array.isArray(o.dots) && o.dots.length === 2 && o.dots.every((d) => DOTS.includes(d)) && o.dots[0] !== o.dots[1]) S.dots = o.dots;
    if (Array.isArray(o.wins) && o.wins.length === 2) S.wins = o.wins.map((n) => +n || 0);
    S.first = o.first ? 1 : 0; S.playing = !!o.playing;
    const b = empty(); for (const c of Array.isArray(o.moves) ? o.moves : []) { const i = Number.isInteger(c) && c >= 0 && c < COLS ? land(b, c) : -1; if (i < 0) break; S.moves.push(c); b[i] = 1; }
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  let board = empty(), col = 3, busy = false, over = false, run = 0, boom = null, held = null, N = null;   // run goes up when a game is left, so a late move from it does nothing
  const G = () => N || S;                       // the game on the board
  const turn = () => (G().first + G().moves.length) % 2, cpu = () => G().mode === 'cpu' && turn() === 1, mine = () => !busy && !over && !(G().mode !== 'two' && turn() === 1);
  const name = (w) => (G().mode === 'cpu' ? ['You', 'Computer'][w] : N ? ['You', N.name][w] : NAME[S.dots[w]]), face = (k) => `<svg aria-hidden="true"><use href="#c4-${k}"/></svg>`;

  // ---- setting up
  function setup() {
    root.dataset.mode = S.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b !== root && b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
    const lv = Object.keys(LEVELS); $('c4Lv').style.setProperty('--i', lv.indexOf(S.level));
    $('c4Lv').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lv === S.level));
    picks.forEach((p, w) => { p.querySelector('h2').textContent = S.mode !== 'two' ? 'Pick your dot' : `Player ${w + 1}`; p.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.dot === S.dots[w])); });
    friends();
  }
  function change(f) { f(); S.wins = [0, 0]; S.moves = []; S.first = 0; save(); setup(); snd.cheer('pick'); }
  $('c4Setup').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) { if (b.dataset.mode !== S.mode) change(() => { S.mode = b.dataset.mode; }); }
    else if (b.dataset.lv) { if (b.dataset.lv !== S.level) change(() => { S.level = b.dataset.lv; }); }
    else if (b.dataset.dot) {
      const w = +b.closest('[data-who]').dataset.who, k = b.dataset.dot;
      // the other one has it: they trade
      if (k !== S.dots[w]) change(() => { if (S.dots[1 - w] === k) S.dots[1 - w] = S.dots[w]; S.dots[w] = k; });
      if (!RM) poke(b.querySelector('svg'), 1);
    } else if (b.dataset.net) netTap(b.dataset.net, b.dataset.v);
    else if (b.id === 'c4Go') { S.playing = true; S.moves = []; save(); show(); }
  });
  $('c4Info').addEventListener('click', () => { const h = $('c4How'); h.hidden = !h.hidden; $('c4Info').setAttribute('aria-expanded', !h.hidden); });

  // ---- the board
  const at = (i) => [i % COLS, Math.floor(i / COLS)];
  function put(i, who) {
    const [c, r] = at(i), p = document.createElement('div'); p.className = 'c4-p'; p.innerHTML = face(G().dots[who]); p.dataset.i = i;
    p.style.left = `${c * 100 / COLS}%`; p.style.top = `${r * 100 / ROWS}%`; well.append(p); return p;
  }
  // falls like the real thing: faster the farther it goes, two small bounces, a knock each time it lands
  async function fall(p, rows) {
    if (RM) { snd.play('boom', 0.8); return; }
    const t = 165 * Math.sqrt(rows), up = [Math.min(0.42, rows * 0.075), 0.07], b = up.map((h) => 165 * Math.sqrt(h)), all = t + 2 * b[0] + 2 * b[1], y = (n) => `translateY(${-n * 100}%)`;
    const ks = [{ transform: y(rows), offset: 0, easing: 'cubic-bezier(.45,0,.9,.6)' }, { transform: y(0), offset: t / all, easing: 'cubic-bezier(.1,.5,.5,1)' }, { transform: y(up[0]), offset: (t + b[0]) / all, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: y(0), offset: (t + 2 * b[0]) / all, easing: 'cubic-bezier(.1,.5,.5,1)' }, { transform: y(up[1]), offset: (t + 2 * b[0] + b[1]) / all, easing: 'cubic-bezier(.5,0,.9,.5)' }, { transform: y(0), offset: 1 }];
    setTimeout(() => snd.play('boom', 1), t); setTimeout(() => snd.play('boom', 0.35), t + 2 * b[0]);
    const a = p.animate(ks, { duration: all }); await Promise.race([a.finished.catch(() => {}), wait(all + 200)]);
  }
  function aim(c) {
    col = Math.max(0, Math.min(COLS - 1, c)); hold.style.transform = `translateX(${col * 100}%)`;
    const i = mine() ? land(board, col) : -1, [x, y] = i < 0 ? [-2, -2] : at(i); $('c4Land').setAttribute('cx', 50 + 100 * x); $('c4Land').setAttribute('cy', 50 + 100 * y);
  }
  function draw() {
    const w = turn();
    cards.forEach((el, k) => {
      el.classList.toggle('up', !over && k === w); el.querySelector('b').textContent = name(k); el.querySelector('em').textContent = G().wins[k];
      el.querySelector('.t span').textContent = over || k !== w ? '' : cpu() ? 'Thinking...' : N && k ? (here(N.opp) ? 'Thinking...' : 'Not here now') : G().mode === 'two' ? 'Go!' : 'Your turn';
    });
    hold.innerHTML = face(G().dots[w]); hold.classList.toggle('off', busy || over);
    $('c4Undo').disabled = busy || over || cpu() || !G().moves.length || (G().mode === 'cpu' && G().first === 1 && G().moves.length < 2);
    aim(col);
  }
  const say = (t) => { $('c4Say').textContent = t; };
  function show() {
    run++; busy = over = false; held = null; root.toggleAttribute('data-net', !!N); board = empty(); well.textContent = ''; $('c4Stars').textContent = ''; $('c4Done').hidden = true; $('c4Again').hidden = false; stage.classList.remove('over');
    root.dataset.view = S.playing || N ? 'play' : 'setup'; setup(); if (!S.playing && !N) return;
    stage.style.setProperty('--sw', `${stage.clientWidth}px`);
    cards.forEach((el, k) => { el.querySelector('.f').innerHTML = moving[G().dots[k]].replace('<svg', '<svg class="calm"'); }); liveDots($('c4Play'));
    let last = -1; G().moves.forEach((c, n) => { const who = (G().first + n) % 2, i = land(board, c); board[i] = who + 1; put(i, who); last = i; });
    // left right after the last piece: start the next one instead of showing a finished board
    const line = last >= 0 && won(board, last), full4 = full(board);
    if (N && (line || full4)) { aim(3); return end(line, (N.first + N.moves.length - 1) % 2); }
    if (line || full4) { G().moves = []; G().first = 1 - G().first; save(); return show(); }
    col = 3; draw(); next();
  }
  async function next() {
    if (N) return pull();
    if (over || !cpu()) return;
    const me = run; await wait(RM ? 300 : 650); if (me !== run) return;
    const c = think(board, 2, S.level); aim(c); await wait(RM ? 200 : 380); if (me === run) drop(c);
  }
  async function drop(c) {
    const i = land(board, c), me = run, who = turn();
    if (i < 0) { hold.classList.remove('no'); void hold.offsetWidth; hold.classList.add('no'); snd.cheer('no'); say('That column is full.'); return; }
    aim(c); busy = true; board[i] = who + 1; G().moves.push(c); save();
    const n = G().moves.length - 1, line = won(board, i), p = put(i, who); hold.classList.add('off'); $('c4Undo').disabled = true; $('c4Land').setAttribute('cx', -99);
    if (N && who === 0) send(n, c, line ? 'win' : full(board) ? 'tie' : null);
    await fall(p, at(i)[1] + 1); if (me !== run) return;
    busy = false; if (line || full(board)) return end(line, who);
    draw(); say(`${name(who)}: column ${c + 1}. ${cpu() ? 'The computer is thinking.' : G().mode !== 'two' && turn() === 0 ? 'Your turn.' : `${name(turn())}'s turn.`}`); next();
  }
  function end(line, who) {
    over = true; if (line) G().wins[who]++; if (!N) { S.moves = []; S.first = 1 - S.first; } save(); draw();
    const lost = G().mode !== 'two' && who === 1, text = !line ? "It's a tie!" : G().mode === 'two' || lost ? `${name(who)} wins!` : 'You win!';
    const box = $('c4Done'); box.querySelector('strong').textContent = text; box.hidden = false; say(text); $('c4Again').disabled = false; $('c4Again').textContent = 'Play again';
    if (!line) { snd.cheer('yes'); return; }
    stage.classList.add('over'); snd.cheer(lost ? 'no' : 'td');
    // the four come forward, out of the board, alive
    const stars = $('c4Stars'); stars.innerHTML = line.map(() => moving[G().dots[who]]).join('');
    [...stars.children].forEach((s, n) => { const [x, y] = at(line[n]); s.classList.add('live', 'calm'); s.style.left = `${(x + 0.5) * 100 / COLS}%`; s.style.top = `${(y + 0.5) * 100 / ROWS}%`; });
    if (RM) return;
    const me = run; (async () => { for (let k = 0; k < 4 && me === run; k++) { for (const s of [...stars.children]) { if (me !== run) return; poke(s, 1); if (!k) s.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 650, easing: 'cubic-bezier(.3,0,.3,1)' }); laugh(s, 4); await wait(130); } await wait(1500); } })();
    if (lost) return;
    boom ??= confetti($('c4Fx'), { colors: ['#ed402e', '#0c9bd7', '#2eb57b', '#f4862c', '#f6c835', '#8aebc1'], count: 70 });
    const r = $('c4Fx').getBoundingClientRect(), s = stage.getBoundingClientRect(); boom(s.left - r.left, s.bottom - r.top, 1); boom(s.right - r.left, s.bottom - r.top, -1);
  }
  // the next game: everything pours out of the bottom, like pulling the bar on a real one
  async function again() {
    if (!over) return; if (N) return rematch(); const me = ++run; $('c4Done').hidden = true; $('c4Stars').textContent = ''; stage.classList.remove('over'); snd.cheer('run');
    if (!RM) { [...well.children].forEach((p) => { const [c, r] = at(+p.dataset.i); p.animate([{ transform: 'none' }, { transform: `translateY(${(ROWS - r) * 100 + 20}%)` }], { duration: 260 + 60 * (ROWS - r), delay: c * 30, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }); }); await wait(800); }
    if (me === run) show();
  }
  $('c4Again').addEventListener('click', again);
  $('c4Back').addEventListener('click', () => { if (N) N = null; else S.moves = []; S.playing = false; save(); show(); scrollTo(0, 0); });
  $('c4Undo').addEventListener('click', () => {
    if (N || !mine() || !S.moves.length) return;
    // against the computer: its move and yours
    for (let n = G().mode === 'cpu' ? 2 : 1; n && G().moves.length; n--) { const c = G().moves.pop(); let i = c; while (!board[i]) i += COLS; board[i] = 0; well.querySelector(`[data-i="${i}"]`)?.remove(); }
    save(); snd.cheer('pick'); draw();
  });

  // ---- a kid in another house
  let ROWS_ = [], ASKED = 0, ready4 = false; ready.then(() => { ready4 = true; friends(); }); const opened = new Set(), here = (id) => online().some((k) => k.id === id);
  net.looks.pick = () => S.dots[0];
  // both screens work out the same two pieces: the one asked gives way when they picked the same one
  const dotsOf = (m) => { const a = DOTS.includes(m.a_look) ? m.a_look : 'qb', b = DOTS.includes(m.b_look) && m.b_look !== a ? m.b_look : DOTS.find((d) => d !== a); return { a, b }; };
  function openNet(m) {
    const me = net.side(m), him = me === 'a' ? 'b' : 'a', d = dotsOf(m), w = [0, 0]; opened.add(m.id); ASKED = 0;
    for (const x of ROWS_) if (x.id !== m.id && x.game === m.game && x.status === 'done' && net.other(x) === net.other(m) && x.winner !== 'tie') w[x.winner === net.side(x) ? 0 : 1]++;
    N = { m, mode: 'net', opp: net.other(m), name: kidName(net.other(m)) || 'Friend', dots: [d[me], d[him]], first: m.first === me ? 0 : 1, moves: m.moves.slice(), wins: w, said: m.said?.n || 0 };
    S.mode = 'net'; S.playing = false; show(); scrollTo(0, 0);
  }
  // what the other kid did, one move at a time
  function pull() {
    if (!N || busy) return; const ms = N.m.moves, k = N.moves.length;
    if (ms.slice(0, k).some((c, n) => c !== N.moves[n])) { N.moves = ms.slice(); return show(); }
    if (!over && ms.length > k) { const c = ms[k]; if (Number.isInteger(c) && c >= 0 && c < COLS && land(board, c) >= 0) { const me = run; busy = true; aim(c); setTimeout(() => { if (me === run) { busy = false; drop(c); } }, RM ? 0 : 320); } return; }
    if (!over && N.m.status === 'off') { over = true; draw(); $('c4Done').querySelector('strong').textContent = `${N.name} left`; $('c4Done').hidden = false; $('c4Again').hidden = true; }
  }
  async function send(n, c, won4) {
    const g = N; try { await net.move(g.m, n, c, won4); }
    catch (e) { if (N !== g) return; N.moves = N.m.moves.slice(); show(); toast(e.message); }
  }
  async function rematch() {
    const b = $('c4Again'), g = N; b.disabled = true; b.textContent = 'Asking...';
    try { const m = await net.ask('connect-4', g.opp, S.dots[0]); if (m.status === 'ask') { ASKED = m.id; if (N === g) $('c4Done').querySelector('strong').textContent = `Asking ${g.name}`; } }
    catch (e) { b.disabled = false; b.textContent = 'Play again'; toast(e.message); }
  }
  let tt = 0; const toast = (t) => { const el = $('c4Toast'); el.textContent = t; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, 4000); };
  async function netTap(what, v) {
    const m = ROWS_.find((x) => x.id === +v);
    try {
      if (what === 'who') askKid();
      else if (what === 'ask') { const r = await net.ask('connect-4', v, S.dots[0]); if (r.status === 'ask') ASKED = r.id; friends(); }
      else if (what === 'open' && m) openNet(m);
      else if (what === 'end' && m) { ASKED = 0; await net.end(m); }
    } catch (e) { toast(e.message); }
  }
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const line = (k, sub, acts) => `<li><i>${esc((kidName(k) || '?').charAt(0))}</i><div><b>${esc(kidName(k) || 'Friend')}</b>${sub ? `<span>${sub}</span>` : ''}</div>${acts}</li>`, btn = (w, v, t, c = '') => `<button type="button" data-net="${w}" data-v="${esc(v)}"${c ? ` class="${c}"` : ''}>${t}</button>`;
  function friends() {
    const box = $('c4Net'); box.hidden = S.mode !== 'net'; if (box.hidden) return;
    let h;
    if (!ready4) h = '<p>One second...</p>';
    else if (!net.canPlay() && signedIn()) h = `<p>First, say who's playing.</p>${btn('who', '', 'Add a name', 'big')}`;
    else if (!net.canPlay()) h = `<p>To play a kid in another house, a grown-up has to log in first.</p><a class="big" href="${root.dataset.base}/login/?next=${encodeURIComponent(location.pathname)}">Log in</a>`;
    else {
      const on = online(), mine_ = ROWS_.filter((m) => m.game === 'connect-4'), live = mine_.filter((m) => m.status === 'live'), out = mine_.find((m) => m.status === 'ask' && net.side(m) === 'a');
      const no = mine_.find((m) => m.status === 'no' && net.side(m) === 'a' && Date.now() - Date.parse(m.last_at) < 6e4), busyWith = new Set([...live.map(net.other), out && net.other(out)]);
      const rows = [...(out ? [line(net.other(out), 'Waiting for an answer...', btn('end', out.id, 'Never mind'))] : []),
        ...live.map((m) => line(net.other(m), here(net.other(m)) ? 'You have a game going' : 'Not here right now', btn('end', m.id, 'End') + btn('open', m.id, 'Keep playing', 'go'))),
        ...on.filter((k) => !busyWith.has(k.id)).map((k) => line(k.id, no && net.other(no) === k.id ? 'Said not now' : 'Here now', btn('ask', k.id, 'Ask to play', 'go')))];
      h = `<h2>Who do you want to play?</h2>${rows.length ? `<ul>${rows.join('')}</ul>` : "<p>No other kids are in the Playroom right now. They show up here when they come in.</p>"}`;
    }
    if (box.h !== h) { box.h = h; box.innerHTML = h; }
  }
  // the reactions, next to the face of whoever sent one
  $('c4Rx').innerHTML = RX_ON.map((k) => `<button type="button" data-rx="${k}" aria-label="${RX[k].label}">${RX[k].svg}</button>`).join('');
  function bubble(w, k) { if (!RX[k]) return; const el = document.createElement('div'); el.className = 'c4-bub'; el.innerHTML = RX[k].svg; cards[w].querySelector('.c4-bub')?.remove(); cards[w].append(el); setTimeout(() => el.remove(), 3200); snd.cheer('pick'); }
  let lastRx = 0;
  $('c4Rx').addEventListener('click', (e) => { const k = e.target.closest('[data-rx]')?.dataset.rx; if (!k || !N || Date.now() - lastRx < 900) return; lastRx = Date.now(); bubble(0, k); net.say(N.m, k).catch((x) => toast(x.message)); });
  net.demo.move = (m) => { const b = empty(); let n = m.first === 'a' ? 1 : 2; for (const c of m.moves) { b[land(b, c)] = n; n = 3 - n; } if (n !== 2) return null; const c = think(b, 2, 'easy'), i = land(b, c); b[i] = 2; return { move: c, over: won(b, i) ? 'win' : full(b) ? 'tie' : null }; };
  function heard(rows) {
    ROWS_ = rows;
    if (N) {
      const m = rows.find((x) => x.id === N.m.id);
      if (m) { N.m = m; if ((m.said?.n || 0) > N.said) { N.said = m.said.n; if (m.said.by !== net.side(m)) bubble(1, m.said.what); } pull(); }
      const a = ASKED && rows.find((x) => x.id === ASKED); if (over && a?.status === 'no') { ASKED = 0; $('c4Done').querySelector('strong').textContent = 'Not now'; $('c4Again').disabled = false; $('c4Again').textContent = 'Ask again'; }
    }
    const want = +(/^#m-(\d+)$/.exec(location.hash)?.[1] || 0), m = rows.find((x) => x.game === 'connect-4' && x.status === 'live' && !opened.has(x.id) && (x.id === want || (!x.moves.length && Date.now() - Date.parse(x.last_at) < 18e4)));
    if (m && (!N || over) && !busy) { if (want) history.replaceState(null, '', location.pathname + location.search); return openNet(m); }
    friends();
  }

  // ---- fingers, mouse, keys. Press anywhere over the board: the dot goes to that column, slides along with the finger, drops when you let go
  const colAt = (e) => { const r = stage.getBoundingClientRect(); return Math.floor((e.clientX - r.left) / r.width * COLS); };
  stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || e.button || held != null || !mine()) return; held = e.pointerId; try { stage.setPointerCapture(held); } catch {} aim(colAt(e)); });
  stage.addEventListener('pointermove', (e) => { if (mine() && (held === e.pointerId || (held == null && e.pointerType === 'mouse'))) aim(colAt(e)); });
  stage.addEventListener('pointerup', (e) => { if (held !== e.pointerId) return; held = null; if (mine()) drop(colAt(e) < 0 ? 0 : Math.min(COLS - 1, colAt(e))); });
  stage.addEventListener('pointercancel', (e) => { if (held === e.pointerId) held = null; });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage) return; const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) { e.preventDefault(); if (mine()) aim(col + k); } else if (['Enter', ' ', 'ArrowDown'].includes(e.key)) { e.preventDefault(); if (!e.repeat && mine()) drop(col); }
  });
  const mute = () => { const b = $('c4Snd'); b.setAttribute('aria-label', snd.on ? 'Sound is on' : 'Sound is off'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/>${snd.on ? '<path d="M15.500 9q2 3 0 6M18.300 6.500q3.700 5.500 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`; };
  $('c4Snd').addEventListener('click', () => { snd.setOn(!snd.on); mute(); });
  new ResizeObserver(() => { if (stage.clientWidth) stage.style.setProperty('--sw', `${stage.clientWidth}px`); }).observe(stage);
  snd.listen(); mute(); liveDots($('c4Setup')); show(); net.onMatches(heard); onKids(() => { friends(); if (N && !over && !busy) draw(); });
}
