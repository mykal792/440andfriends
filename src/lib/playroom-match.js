// Kid against kid from two houses (owner, Jan 2027), for any game where two take turns. Who's playing and who's on: playroom-kids.js. Saved in playroom_matches
// (migration 108): a row is an ask, then the game with every move in it, so either side can close the page and come back to the same board.
//   ask(game, kidId, look)            ask a kid who's on (good for ASK_S); asking back the one who asked you starts the game
//   answer(m, yes, look)   move(m, n, move, over)   say(m, what)   end(m)
//   onMatches(fn)                     my kid's asks + games, newest first, now and on every change; returns an off function
//   side(m) = 'a' | 'b' | null, which one my kid is;  other(m) = the other kid's id
// On every Playroom page this file also shows "Luca wants to play Connect 4" (Play | Not now). A new game = a line in GAMES.
// ?kids=demo = a made-up friend who says yes and plays back (the game hands over demo.move), nothing saved.
import { sb } from './supabase.js';
import { kid, kidName, online, onKids } from './playroom-kids.js';

export const GAMES = { 'connect-4': 'Connect 4' };
export const ASK_S = 120;
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, ''), DEMO = new URLSearchParams(location.search).get('kids') === 'demo';
const HERE = location.pathname.replace(/\/+$/, '').split('/').pop(), t = (d) => Date.parse(d) || 0;
export const demo = { on: DEMO, move: null };
export const side = (m) => (m.a === kid()?.id ? 'a' : m.b === kid()?.id ? 'b' : null), other = (m) => (side(m) === 'a' ? m.b : m.a);
export const canPlay = () => !!kid() && (DEMO || !!kid().member);

let rows = [], ch = null, who = null, was = '', poll = 0;
const fns = new Set();
const fresh = (m) => m.status === 'live' || Date.now() - t(m.status === 'ask' ? m.created_at : m.last_at) < (m.status === 'ask' ? ASK_S * 1000 : 864e5);
function tell() {
  rows = rows.filter(fresh).sort((a, b) => b.id - a.id);
  const is = who + JSON.stringify(rows); if (is === was) return; was = is; fns.forEach((f) => f(rows)); pop();
}
// an older copy of a row never lands on top of a newer one (the reply to a move and the live feed race each other)
const age = (m) => (m.moves?.length || 0) * 1000 + (m.said?.n || 0) * 10 + ['ask', 'live', 'done', 'no', 'off'].indexOf(m.status);
function got(m) { if (!m?.id || !side(m)) return m; const o = rows.find((x) => x.id === m.id); if (o && age(o) > age(m)) return o; rows = rows.filter((x) => x.id !== m.id); rows.push(m); tell(); return m; }
async function load() {
  if (!who || DEMO) return; const me = who;
  const { data } = await sb.from('playroom_matches').select('*').or(`a.eq.${me},b.eq.${me}`).order('id', { ascending: false }).limit(30);
  if (data && me === who) { const old = rows; rows = data.map((m) => { const o = old.find((x) => x.id === m.id); return o && age(o) > age(m) ? o : m; }); tell(); }
}
// listens for the kid who's playing now; asks again now and then in case the live feed dropped
function follow() {
  const k = canPlay() ? kid().id : null; if (k === who) return;
  who = k; rows = []; if (ch) { sb.removeChannel(ch); ch = null; } clearInterval(poll); tell(); if (!k || DEMO) return;
  const hear = ({ new: n }) => (n?.id && n.moves ? got(n) : load());
  ch = sb.channel(`playroom-match-${k}-${Math.random().toString(36).slice(2, 8)}`);
  for (const s of ['a', 'b']) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'playroom_matches', filter: `${s}=eq.${k}` }, hear);
  ch.subscribe((s) => { if (s === 'SUBSCRIBED') load(); }); load();
  poll = setInterval(() => { if (!document.hidden) { tell(); if (online().length || rows.some((m) => m.status === 'ask' || (m.status === 'live' && Date.now() - t(m.last_at) < 36e5))) load(); } }, 7000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(/fetch|network/i.test(error.message) ? 'No signal. Try again.' : error.message); return data; }
const mine = () => kid().id;
export const ask = async (game, opp, look) => (DEMO ? fake(game, opp, look) : got(await rpc('playroom_ask', { kid: mine(), g: game, opp, look })));
export const answer = async (m, yes, look = null) => (DEMO ? got({ ...m, status: yes ? 'live' : 'no', b_look: look }) : got(await rpc('playroom_answer', { mid: m.id, kid: mine(), yes, look })));
export const say = async (m, what) => { if (!DEMO) await rpc('playroom_say', { mid: m.id, kid: mine(), what }); else if (Math.random() < 0.7) setTimeout(() => up(m.id, (x) => ({ said: { by: 'b', what, n: (x.said?.n || 0) + 1 } })), 1400); };
export const end = async (m) => { if (DEMO) return up(m.id, () => ({ status: 'off' })); await rpc('playroom_end', { mid: m.id, kid: mine() }); got({ ...m, status: 'off' }); };
// a move is tried a few times before giving up: sent twice is saved once
export async function move(m, n, mv, over = null) {
  if (DEMO) { up(m.id, (x) => ({ moves: [...x.moves, mv], status: over ? 'done' : 'live', winner: over === 'win' ? side(x) : over })); if (!over) reply(m.id); return; }
  for (let i = 0; ; i++) try { return got(await rpc('playroom_move', { mid: m.id, kid: mine(), n, move: mv, over })); } catch (e) { if (i > 2 || !/signal/i.test(e.message)) throw e; await new Promise((ok) => setTimeout(ok, 900 * (i + 1))); }
}
export function onMatches(fn) { fns.add(fn); fn(rows); return () => fns.delete(fn); }

// ---- the made-up friend
let made = 0;
const up = (id, f) => { const m = rows.find((x) => x.id === id); if (m) got({ ...m, ...f(m), last_at: new Date().toISOString() }); };
function fake(game, opp, look) {
  const now = new Date().toISOString(), m = got({ id: ++made, game, a: kid().id, b: opp, a_look: look, b_look: null, first: made % 2 ? 'a' : 'b', moves: [], status: 'ask', winner: null, said: null, created_at: now, last_at: now });
  setTimeout(() => { up(m.id, (x) => (x.status === 'ask' ? { status: 'live', b_look: 'rb' } : {})); if (m.first === 'b') reply(m.id); }, 1600); return m;
}
function reply(id) { setTimeout(() => { const m = rows.find((x) => x.id === id), r = m?.status === 'live' && demo.move?.(m); if (r) up(id, (x) => ({ moves: [...x.moves, r.move], status: r.over ? 'done' : 'live', winner: r.over === 'win' ? 'b' : r.over || null })); }, 1500); }

// ---- somebody's asking: a card at the bottom of whatever Playroom page you're on
let box = null, shown = 0;
function pop() {
  const m = rows.find((x) => x.status === 'ask' && side(x) === 'b' && GAMES[x.game]);
  if (!m) { box?.remove(); box = null; shown = 0; return; }
  if (m.id === shown && box) return; shown = m.id; box?.remove();
  box = document.createElement('div'); box.className = 'pm-ask'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', 'Somebody wants to play');
  box.innerHTML = '<style>.pm-ask{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:90;width:min(440px,calc(100vw - 32px));box-sizing:border-box;padding:20px;border:3px solid #8aebc1;border-radius:22px;background:#fff;box-shadow:0 12px 34px #0003;text-align:center;color:#333;animation:pmIn .4s cubic-bezier(.3,1.5,.5,1)}'
    + "@keyframes pmIn{from{transform:translate(-50%,60px);opacity:0}}.pm-ask p{margin:0 0 16px;font:400 21px/1.2 'Rotundo 440',system-ui,sans-serif;letter-spacing:.02em;text-transform:uppercase;overflow-wrap:anywhere;text-wrap:balance}.pm-ask div{display:grid;grid-template-columns:1fr 1fr;gap:12px}"
    + ".pm-ask button{height:56px;border:0;border-radius:99px;background:#e4e4e4;color:#333;font:400 18px/1 'Rotundo 440',system-ui,sans-serif;letter-spacing:.03em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}.pm-ask .y{background:#8aebc1}.pm-ask button:disabled{opacity:.5}.pm-ask small{display:block;margin-top:10px;font:14px/1.3 'Madefor 440',system-ui,sans-serif;color:#6f6f6c}@media (prefers-reduced-motion:reduce){.pm-ask{animation:none}}</style>"
    + '<p></p><div><button type="button">Not now</button><button type="button" class="y">Play</button></div>';
  box.querySelector('p').textContent = `${kidName(m.a) || 'Somebody'} wants to play ${GAMES[m.game]}!`;
  const el = box, [no, yes] = el.querySelectorAll('button');
  const go = async (ok) => {
    no.disabled = yes.disabled = true;
    try { const r = await answer(m, ok, look(m)); if (ok && r.status === 'live' && HERE !== m.game) location.href = `${BASE}/playroom/${m.game}/#m-${m.id}`; }
    catch (e) { no.disabled = yes.disabled = false; let s = el.querySelector('small'); if (!s) el.append(s = document.createElement('small')); s.textContent = e.message; }
  };
  no.onclick = () => go(false); yes.onclick = () => go(true);
  document.body.append(box);
}
// the piece this kid plays with: the game on the page says (looks.pick), else left empty and the game sorts it out
export const looks = { pick: null };
const look = (m) => looks.pick?.(m) ?? null;
onKids(follow);
