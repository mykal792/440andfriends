// The Playroom: which kid is playing, and which kids are on right now (owner, Jan 2027). Every Playroom page puts
// <KidBar /> (src/components/KidBar.astro) on it; a game imports from here:
//   kid()       who's playing on this device: { id, name, member } (member = the dad's key; null = only on this device, not on a log in)
//   kids()      every kid in the league (logged in only): [{ id, name, member }]
//   online()    the other kids who are on right now: [{ id, name, member, page }] (page = 'shelf', 'connect-4', '' = the front page)
//   kidName(id) a kid's name, '' if unknown
//   onKids(fn)  fn() now and whenever any of that changes (another kid picked, somebody comes or goes, the list loads); returns its off switch
//   send(ev, data) / onSend(ev, fn)   a message to every open Playroom page (challenges), over the same channel; send is false while it isn't connected.
//               Ids only, never a name: the channel isn't private. onSend can be called any time, returns its off switch
//   ready       a promise: the log in has been checked and the list is loaded
//   askKid()    opens the "who's playing" pop-up (a game for two needs kid().member)
// Logged in: your kids are in the database (playroom_kids, migration 107: first names, only logged-in members can read them).
// Logged out, or never named: kept on this device only. Naming one while logged in puts him on your log in, and his shelf comes along.
// This device: localStorage 'playroom-kids' = { mine: [{ id, name, member }], dev: [{ id, name }], at }. `mine` stays after a log out, so a kid's
// shelf doesn't disappear with it. Who's on = Realtime presence, channel 'playroom', only the kid's id + page (anybody could read a channel).
import { sb, currentMember } from './supabase.js';

const KEY = 'playroom-kids', MAX = 8, page = (location.pathname.match(/playroom\/([^/]+)/) || [])[1] || '';
const demo = new URLSearchParams(location.search).get('kids') === 'demo';   // made-up kids, nothing saved
const nu = () => 'k' + Math.random().toString(36).slice(2, 9);
const shelf = (id) => 'play-shelf:' + id;
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };
let D; try { D = JSON.parse(ls.get(KEY)); } catch {}
if (!D || !Array.isArray(D.dev) || !Array.isArray(D.mine)) D = { mine: [], dev: [], at: null };
let me = null, acct = false, all = [], on = [];
const fns = new Set();
const keep = () => { if (!demo) ls.set(KEY, JSON.stringify(D)); };
const list = () => [...D.mine, ...D.dev];
// always somebody: a kid who never typed a name still gets a shelf
function fix() { if (!list().length) D.dev.push({ id: nu(), name: '' }); if (!list().some((k) => k.id === D.at)) D.at = list()[0].id; keep(); }
fix();
const fire = () => fns.forEach((f) => f());

export const kid = () => { const k = list().find((o) => o.id === D.at); return { id: k.id, name: k.name, member: k.member || null }; };
export const mine = () => list().map((k) => ({ ...k }));   // the kids on this device's row
export const kids = () => all.slice();
export const kidName = (id) => [...all, ...list()].find((k) => k.id === id)?.name || '';
export const online = () => on.filter((o) => o.id !== D.at).map((o) => { const k = all.find((x) => x.id === o.id); return k && { ...k, page: o.page }; }).filter(Boolean);
export const onKids = (f) => { fns.add(f); f(); return () => fns.delete(f); };
export const label = (k) => k.name || (list().length > 1 ? 'No name yet' : 'My shelf');
export const canOnline = () => acct;
export const signedIn = () => !!me;

export function pick(id) { D.at = id; keep(); track(); fire(); }

const clean = (n) => n.trim().replace(/\s+/g, ' ').slice(0, 14);
// k = null: a new kid. Returns what went wrong, or '' when it's done.
export async function saveKid(k, n) {
  n = clean(n);
  if (!acct) {
    if (k) { const o = list().find((x) => x.id === k.id); if (!n && o.name) return 'Type a name first.'; o.name = n; } else { if (list().length >= MAX) return "That's as many as fit."; const o = { id: nu(), name: n }; D.dev.push(o); D.at = o.id; }
    keep(); fire(); return '';
  }
  if (!n) return 'Type a name first.';
  const { data, error } = await sb.rpc('kid_save', { n, i: k?.member ? k.id : null }).then((r) => r, (e) => ({ error: e }));
  if (error) return error.code === 'P0001' ? error.message : "That didn't save. Try again.";
  const row = { id: data.id, name: data.name, member: data.member_key };
  if (k?.member) Object.assign(D.mine.find((x) => x.id === k.id) || {}, row); else D.mine.push(row);
  // an unnamed shelf on this device becomes this kid's: the one being named, or the blank one nobody claimed
  const old = k && !k.member ? k : !k ? D.dev.find((x) => !x.name) : null;
  if (old) { const s = ls.get(shelf(old.id)); if (s && !ls.get(shelf(row.id))) ls.set(shelf(row.id), s); ls.del(shelf(old.id)); D.dev = D.dev.filter((x) => x.id !== old.id); }
  all = [...all.filter((x) => x.id !== row.id), row]; pick(row.id); return '';
}
export async function dropKid(k) {
  if (k.member) {
    if (!acct) return 'Log in to take a kid off your list.';
    const { error } = await sb.rpc('kid_remove', { i: k.id }).then((r) => r, (e) => ({ error: e })); if (error) return "That didn't work. Try again.";
  }
  D.mine = D.mine.filter((x) => x.id !== k.id); D.dev = D.dev.filter((x) => x.id !== k.id); all = all.filter((x) => x.id !== k.id); ls.del(shelf(k.id));
  fix(); track(); fire(); return '';
}

// ---------- who's on ----------
let ch = null, up = false;
const ears = new Set();
export const onSend = (ev, fn) => { const e = { ev, fn }; ears.add(e); return () => ears.delete(e); };
export const send = (ev, data) => { if (!ch || !up) return false; ch.send({ type: 'broadcast', event: 'msg', payload: { ev, data } }).catch(() => {}); return true; };
function track() { if (!ch || !up) return; const k = kid(); if (k.member) ch.track({ kid: k.id, page }).catch(() => {}); else ch.untrack().catch(() => {}); }
function join() {
  ch = sb.channel('playroom', { config: { presence: { key: nu() } } });
  ch.on('presence', { event: 'sync' }, () => {
    const m = new Map(); Object.values(ch.presenceState()).flat().forEach((o) => { if (o.kid && (!m.get(o.kid) || o.page)) m.set(o.kid, o.page || ''); });
    on = [...m].map(([id, pg]) => ({ id, page: pg }));
    // a kid added since this page opened
    if (on.some((o) => !all.some((k) => k.id === o.id)) && Date.now() - loadedAt > 5000) load().then(fire); else fire();
  }).on('broadcast', { event: 'msg' }, ({ payload: p }) => { if (p?.ev) ears.forEach((e) => { if (e.ev === p.ev) e.fn(p.data); }); }).subscribe((s) => { up = s === 'SUBSCRIBED'; track(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(track, 800); });
}
let loadedAt = 0;
async function load() {
  loadedAt = Date.now();
  const { data, error } = await sb.from('playroom_kids').select('id, name, member_key, active').order('created_at'); if (error) return false;
  all = data.filter((k) => k.active).map((k) => ({ id: k.id, name: k.name, member: k.member_key }));
  D.mine = all.filter((k) => k.member === me.key).map((k) => ({ ...k }));
  // the blank shelf nobody touched goes once he has kids of his own on here
  if (D.mine.length) D.dev = D.dev.filter((k) => k.name || ls.get(shelf(k.id)));
  fix(); return true;
}
export const ready = (async () => {
  if (demo) {
    me = { key: 'schilling' }; acct = true; D = { mine: [{ id: 'd1', name: 'Izzy', member: 'schilling' }], dev: [], at: 'd1' };
    all = [...D.mine, { id: 'd2', name: 'Luca', member: 'scarpitti' }, { id: 'd3', name: 'Mia', member: 'scarpitti' }, { id: 'd4', name: 'Jack', member: 'coyne' }]; on = [{ id: 'd1', page }, { id: 'd2', page: 'connect-4' }, { id: 'd3', page: 'shelf' }];
    fire(); return;
  }
  try { me = await currentMember(); } catch {}
  if (me) acct = await load().catch(() => false);
  if (acct) join();
  fire();
})();
let opener = null;
export const setOpener = (f) => { opener = f; };
export const askKid = () => opener?.();
