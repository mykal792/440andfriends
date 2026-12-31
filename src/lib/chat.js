// Live chat: the corner button + panel on every page, members only.
// Messages: public.chat_messages (room 'league'), live through Supabase Realtime.
// Who's online: a Realtime presence channel; incognito members (member_settings.incognito)
// don't announce themselves, so they look offline. Typing dots: broadcast on the same channel.
// Double-click / double-tap / long-press a message: react, reply, edit, copy, delete.
// Reactions: public.chat_reactions; replies + edits: chat_messages.reply_to / edited_at (migration 011).
// Group chats: rooms 'g:<uuid>' in chat_rooms, people in chat_room_members (migration 012).
import { sb, currentMember } from './supabase.js';
import { RX } from './updates/reactions.js';
import { mentionsOn, atText } from './mentions.js';

const root = document.getElementById('lc');
const base = root.dataset.base;
const LEAGUE_ROOM = 'league';
// the Card Table's own chat (owner, Dec 2026), a third tab only on the card pages, with a Poker | Blackjack switch inside:
// one room each. Poker keeps the first room, 'cardroom' (migration 058); blackjack's came later (073).
// The Stoop, washers and beer pong work the same way (owner, Dec 2026; migration 104): their third tab is The Stoop, with Yard | Washers | Beer Pong inside.
const YARD = JSON.parse(root.dataset.yard || 'null');      // { name, sides: { page: its name } }, games that are switched off left out
const PLACE = location.pathname.match(/\/(poker|blackjack|stoop|washers|pong)\/?$/)?.[1] || '';   // the table (or yard) this page is
const IN_YARD = !!YARD?.sides[PLACE], CARD_ON = IN_YARD || PLACE === 'poker' || PLACE === 'blackjack';
const CARD_ALL = { poker: 'cardroom', blackjack: 'cardroom:blackjack', stoop: 'stoop', washers: 'stoop:washers', pong: 'stoop:pong' };
const CARD_NAME = IN_YARD ? YARD.sides : { poker: 'Poker', blackjack: 'Blackjack' };
const CARD_ROOMS = Object.fromEntries(Object.keys(CARD_NAME).map((k) => [k, CARD_ALL[k]]));      // the ones this page's tab holds
const CARD_TAB = IN_YARD ? YARD.name : 'Card Table';
const isCard = (v) => Object.values(CARD_ROOMS).includes(v);
let cardSide = PLACE;           // the side of the switch Card Table opens on: this page's table, then the last one looked at
let cardSeg = null;             // the side its pill was on (its place in the row), so it can slide from there
const SEEN_KEY = 'lc-seen2';  // { room: last seen message id }
const I = {
  chat: '<svg viewBox="-1 -1 52.8 45.7" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linejoin="round"><path d="M25.41 1.22c-13.36 0-24.19 8.81-24.19 19.68 0 4.29 1.69 8.25 4.55 11.48l-3.94 7.88c-.6 1.37.83 2.75 2.18 2.1l8.77-4.67c3.68 1.84 8 2.9 12.63 2.9 13.36 0 24.19-8.81 24.19-19.68S38.77 1.22 25.41 1.22Z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.2 14.2a4.6 4.6 0 0 0 7.6 0"/><circle cx="9" cy="9.8" r=".6" fill="currentColor"/><circle cx="15" cy="9.8" r=".6" fill="currentColor"/></svg>',
  ghost: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a8 8 0 0 0-8 8v11.5l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2 2.7 2V10a8 8 0 0 0-8-8zm-3 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>',
  reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6 4 11.5 9.5 17"/><path d="M4.5 11.5H14a6 6 0 0 1 6 6v1"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5.5 18.5 9.5M4 20l1-4.5L15.8 4.7a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19 4 20z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>',
  dm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5 8 12l7 7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17.5 19 7"/></svg>',
  addp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.5" cy="8" r="3.6"/><path d="M3 20c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6M19 8v6M16 11h6"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H14M10 12h10M16.5 8.5 20 12l-3.5 3.5"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>',
};
const EMOJI = '😂 🤣 😅 😭 😤 😡 🤬 😱 🙄 😬 🤔 🫡 😎 🥳 🤡 💀 👀 🙌 👏 👍 👎 🖕 💪 🙏 🔥 💯 🚨 🏈 🏆 🥇 🍺 🍻 🦃 💸 💰 📉 📈 🗑️ 🧻 🐐 🤝 ❤️ 💔 ✅ ❌'.split(' ');

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// links in a message become clickable (text is escaped first, so only plain URLs are touched)
const linkify = (t) => esc(t).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,!?)"'\]]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
// a face; members without an avatar yet (e.g. Dean) get their initial on a gray circle
const face = (k, cls = '') => `<span class="lc-av ${cls}" data-i="${esc((NAMES[k] || k || '?')[0].toUpperCase())}"><img src="${base}/avatars/${esc(k)}.svg" alt="" loading="lazy" onerror="this.remove()"></span>`;
const nm = (k) => NAMES[k] || k;
const tm = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const dayLabel = (ts) => {
  const d = new Date(ts), t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
};

/* the site's one reaction set (same on posts, polls, comments and chat) */
const CRX = RX;
const CRX_KEYS = Object.keys(CRX);

let ME = null, NAMES = {}, MEMBERS = [], ALL = [], MSGS = [], RXS = {}, ONLINE = [], TYPING = {}, INCOG = false, IS_COMMISH = false, EXTRAS = true;
let open = false, whoOpen = false, menuOpen = false, pop = false, msgChan = null, presChan = null, typingSent = 0;
let VIEW = LEAGUE_ROOM;         // 'league' | 'dms' (your DM list) | 'pick' (new message / add people) | 'dm:<a>:<b>' | 'g:<uuid>'
let GROUPS = {};                // my group chats: id -> { id, name, created_by, created_at, members: [{ k, by, at }] }
let GROUPS_OK = true;           // false until migration 012 is run
let PICKED = null, PICK_FOR = null;  // the picker: who's ticked, and the room we're adding to (null = new message)
let INFO = false;               // a group's info page (members, add, rename, leave)
let segR = null;                // which side the League | DMs switch was on last time it was drawn
let ACT = null;                 // the message whose action sheet is open
let MODE = null;                // { kind: 'reply' | 'edit', id }
let SELECT = null;              // Set of message ids picked in "Delete messages"
let SEEN = {};
const loadSeen = () => { try { SEEN = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; if (!SEEN.league) SEEN.league = +localStorage.getItem('lc-seen') || 0; } catch { SEEN = {}; } };
const saveSeen = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(SEEN)); } catch {} };
const isRoom = (v) => v === LEAGUE_ROOM || isCard(v) || v.startsWith('dm:') || v.startsWith('g:');
const isGroup = (v) => String(v).startsWith('g:');
const gKeys = (r) => (GROUPS[r]?.members || []).map((x) => x.k);
const gOthers = (r) => gKeys(r).filter((k) => k !== ME.key).sort((a, b) => nm(a).localeCompare(nm(b)));
const andList = (ks, max = 3) => { const n = ks.map(nm); if (n.length <= 1) return n[0] || ''; if (n.length <= max) return n.slice(0, -1).join(', ') + ' & ' + n[n.length - 1]; return n.slice(0, max).join(', ') + ` & ${n.length - max} more`; };
const gName = (r) => GROUPS[r]?.name || andList(gOthers(r)) || 'Just you';
const gFaces = (r) => { const o = gOthers(r); return `<span class="lc-gf">${(o.length ? o : [ME.key]).slice(0, 2).map((k) => face(k)).join('')}</span>`; };
const dmRoom = (k) => 'dm:' + [ME.key, k].sort().join(':');
const dmWith = (room) => room.slice(3).split(':').find((k) => k !== ME.key) || ME.key;
const inRoom = (room) => ALL.filter((m) => m.room === room);
const unreadIn = (room) => ALL.filter((m) => m.room === room && +m.id > (SEEN[room] || 0) && m.author !== ME.key).length;
// your conversations: DMs with messages + every group you're in (even before anyone talks)
const dmRooms = () => [...new Set([...ALL.filter((m) => m.room.startsWith('dm:') || GROUPS[m.room]).map((m) => m.room), ...Object.keys(GROUPS)])];
const dmUnread = () => dmRooms().reduce((n, r) => n + unreadIn(r), 0);
const cardUnread = () => (CARD_ON ? Object.values(CARD_ROOMS).reduce((n, r) => n + unreadIn(r), 0) : 0);
const unread = () => unreadIn(LEAGUE_ROOM) + cardUnread() + dmUnread();
const syncView = () => { MSGS = isRoom(VIEW) ? inRoom(VIEW) : []; if (CARD_ON) dispatchEvent(new Event('s4-card-log')); };
const others = () => ONLINE.filter((k) => k !== ME.key);
// Idle: online, but nothing done on the site for 5 minutes (or the tab put away that long).
// Shown as a gold dot + "Idle"; they still count as online in the header.
let IDLE = new Set(), PRES = [], GONE = {}, presAt = 0, lastAct = Date.now(), myIdle = false;
const IDLE_MS = 5 * 60e3;
const isIdle = (k) => IDLE.has(k);
const dot = (k) => ONLINE.includes(k) ? `<i class="lc-dot ${isIdle(k) ? 'idle' : ''}"></i>` : '';
const onText = (k) => isIdle(k) ? 'Idle · online, not active' : 'Online now';
// at = the table he's in the room of (not its lobby), so that table's chat box knows someone is there (table-talk.js)
const cardRoot = CARD_ON ? document.querySelector('#pk,#bj') : null;
const tableAt = () => (IN_YARD ? PLACE : cardRoot?.dataset.view === 'room' ? ({ '': 'practice', solo: 'solo' }[new URLSearchParams(location.search).get('practice') ?? '-'] || PLACE) : '');
let wasAt = '', AT = {};         // AT = key -> the tables his open tabs are at
const track = () => { wasAt = tableAt(); if (presChan && !INCOG) presChan.track({ at: Date.now(), idle: myIdle, table: wasAt }); };
if (cardRoot) new MutationObserver(() => { if (tableAt() !== wasAt) { track(); dispatchEvent(new Event('s4-card-log')); } }).observe(cardRoot, { attributes: true, attributeFilter: ['data-view'] });
const setIdle = (v) => { if (myIdle === v) return; myIdle = v; track(); };
['pointerdown', 'keydown', 'touchstart', 'scroll', 'mousemove', 'wheel'].forEach((ev) =>
  addEventListener(ev, () => { lastAct = Date.now(); if (myIdle) setIdle(false); }, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastAct = Date.now(); setIdle(false); } });
setInterval(() => { if (!myIdle && Date.now() - lastAct > IDLE_MS) setIdle(true); }, 20e3);
// "Garrett is online" / "Garrett went offline": little gray lines in the league room, this
// visit only (not saved). A quick page change (leave + come back within 20s) says nothing.
function presNote(k, on) {
  PRES.push({ _ev: true, created_at: new Date().toISOString(), text: `${esc(nm(k))} ${on ? 'is online' : 'went offline'}` });
  if (PRES.length > 40) PRES.shift();
  if (open && VIEW === LEAGUE_ROOM) redrawLog();
}
const byId = (id) => ALL.find((x) => String(x.id) === String(id));
// @mentions (migration 080): a member named in the league chat, a table's chat or a group gets a bell notice.
// null = anyone in the league; a group = the people in it; a DM = nobody (he already gets the message).
const canMention = (room) => (room === LEAGUE_ROOM || isCard(room) ? null : GROUPS[room] ? gKeys(room) : []);
mentionsOn('#lcIn', () => canMention(VIEW));
const canDelete = (m) => m && (m.author === ME.key || (IS_COMMISH && (m.room === LEAGUE_ROOM || isCard(m.room))));
const snip = (t, n = 70) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/* ---------- drawing ---------- */
// "the chat is going": someone else is typing, or posted in the last 10 minutes (in a room you can see)
const ACTIVE_MS = 10 * 60e3;
const chatty = () => Object.keys(TYPING).some((k) => k !== ME.key) || ALL.some((m) => m.author !== ME.key && Date.now() - new Date(m.created_at) < ACTIVE_MS);
// the corner button glows green while anyone else is online (or chatting); no dot, so the
// only mark on it is the mint unread count
const glow = () => others().length > 0 || chatty();
setInterval(() => { if (ME && !open) root.querySelector('.lc-fab')?.classList.toggle('busy', glow()); }, 30e3);
function fab() {
  const o = others(), n = unread();
  return `<button class="lc-fab ${open ? 'open' : ''} ${!open && glow() ? 'busy' : ''}" data-lc="toggle" aria-label="${open ? 'Close live chat' : `Open live chat${o.length ? `, ${o.length} online` : ''}${n ? `, ${n} unread` : ''}`}">${I.chat}
    ${!open && n ? `<b>${n > 99 ? '99+' : n}</b>` : ''}${!open && o.length ? `<em class="lc-tip">${o.length} online</em>` : ''}</button>`;
}
function rxHtml(m) {
  const r = RXS[m.id]; if (!r) return '';
  const counts = {}; Object.values(r).forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  const mine = r[ME.key];
  return `<div class="lc-rxs">${CRX_KEYS.filter((k) => counts[k]).map((k) => `<button class="lc-rx ${mine === k ? 'mine' : ''}" data-lc="rx" data-id="${m.id}" data-r="${k}" title="${esc(Object.entries(r).filter(([, v]) => v === k).map(([who]) => nm(who)).join(', '))}" aria-label="${CRX[k].label}, ${counts[k]}">${CRX[k].svg}${counts[k] > 1 ? `<span>${counts[k]}</span>` : ''}</button>`).join('')}</div>`;
}
function quoteHtml(m) {
  if (!m.reply_to && !m._replyGone) return '';
  const q = byId(m.reply_to);
  return `<button class="lc-q" data-lc="goto" data-id="${m.reply_to || ''}">${I.reply}<span>${q ? `<b>${esc(q.author === ME.key ? 'You' : nm(q.author))}</b> ${esc(snip(q.body, 60))}` : '<i>Earlier message</i>'}</span></button>`;
}
function msgHtml(m, prev) {
  const mine = m.author === ME.key, same = prev && prev.author === m.author && !m.reply_to && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3 && dayLabel(prev.created_at) === dayLabel(m.created_at);
  const day = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at) ? `<div class="lc-day">${dayLabel(m.created_at)}</div>` : '';
  const pick = SELECT && canDelete(m) ? `<span class="lc-pick ${SELECT.has(String(m.id)) ? 'on' : ''}">${I.check}</span>` : '';
  const ed = m.edited_at ? ' · edited' : '';
  const bubble = `${quoteHtml(m)}<p class="lc-b" data-mid="${m.id}">${atText(linkify(m.body || ''), { links: false, who: canMention(m.room) })}</p>${rxHtml(m)}`;
  if (mine) return `${day}<div class="lc-me ${same ? 'same' : ''} ${SELECT && canDelete(m) ? 'sel' : ''}" data-row="${m.id}">${pick}<div class="lc-stack">${bubble}<small>${tm(m.created_at)}${ed}</small></div></div>`;
  return `${day}<div class="lc-o ${same ? 'same' : ''} ${SELECT && canDelete(m) ? 'sel' : ''}" data-row="${m.id}">${pick}${same ? '<span class="lc-sp"></span>' : face(m.author)}<div class="lc-stack">${same ? '' : `<span class="lc-n">${esc(nm(m.author))} <small>${tm(m.created_at)}${ed}</small></span>`}${bubble}${same && m.edited_at ? '<small class="lc-ed">edited</small>' : ''}</div></div>`;
}
// a group's little "who started it / who added who" lines, mixed in with the messages
function groupEvents(r) {
  const g = GROUPS[r]; if (!g) return [];
  const t0 = new Date(g.created_at) - 0, ev = [];
  const first = g.members.filter((x) => new Date(x.at) - t0 < 60e3 && x.k !== g.created_by);
  ev.push({ _ev: true, created_at: g.created_at, text: `${g.created_by === ME.key ? 'You' : esc(nm(g.created_by))} started the group${first.length ? ' with ' + esc(andList(first.map((x) => x.k), 99)) : ''}` });
  const later = {};
  g.members.filter((x) => new Date(x.at) - t0 >= 60e3).forEach((x) => { const key = x.by + '|' + Math.floor(new Date(x.at) / 60e3); (later[key] ??= { by: x.by, at: x.at, ks: [] }).ks.push(x.k); });
  Object.values(later).forEach((x) => ev.push({ _ev: true, created_at: x.at, text: `${x.by === ME.key ? 'You' : esc(nm(x.by))} added ${esc(x.ks.map((k) => k === ME.key ? 'you' : nm(k)).join(', ').replace(/, ([^,]*)$/, ' & $1'))}` }));
  return ev;
}
function logHtml() {
  const items = isGroup(VIEW) || (VIEW === LEAGUE_ROOM && PRES.length) ? [...(isGroup(VIEW) ? groupEvents(VIEW) : PRES), ...MSGS].sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || (a._ev ? -1 : 1)) : MSGS;
  if (!MSGS.length && !isGroup(VIEW)) return `<div class="lc-empty">${VIEW === LEAGUE_ROOM ? 'No messages yet. Say something to the league.' : isCard(VIEW) ? `No messages yet. Talk to whoever's ${{ stoop: 'out here', pong: 'playing beer pong' }[cardSide] || `playing ${cardSide}`}.` : `No messages yet. Say something to ${esc(nm(dmWith(VIEW)))}.`}</div>`;
  return items.map((m, i) => {
    const prev = items[i - 1];
    if (m._ev) return `${!prev || dayLabel(prev.created_at) !== dayLabel(m.created_at) ? `<div class="lc-day">${dayLabel(m.created_at)}</div>` : ''}<div class="lc-sys">${m.text}</div>`;
    return msgHtml(m, prev?._ev ? { author: null, created_at: prev.created_at } : prev);
  }).join('') + (isGroup(VIEW) && !MSGS.length ? '<div class="lc-empty">No messages yet. Say something to the group.</div>' : '');
}
function typingHtml() {
  const t = Object.keys(TYPING).filter((k) => k !== ME.key && TYPING[k].room === VIEW);
  return t.length ? `<div class="lc-typing">${face(t[0])}<span><i></i><i></i><i></i></span><small>${t.length === 1 ? esc(nm(t[0])) : t.length + ' guys'} typing</small></div>` : '';
}
function hereHtml() {
  if (!isRoom(VIEW)) return '';
  if (isGroup(VIEW)) {
    const on = gOthers(VIEW).filter((k) => ONLINE.includes(k));
    return on.length ? `<div class="lc-here"><span class="lc-hf">${on.slice(0, 3).map((k) => face(k)).join('')}</span><span>${esc(andList(on, 2))} ${on.length === 1 ? 'is' : 'are'} on the site now</span></div>`
      : '<div class="lc-here quiet">Nobody else in this group is on right now. It\'ll be waiting for them.</div>';
  }
  if (isCard(VIEW)) return '';
  if (VIEW !== LEAGUE_ROOM) {
    const k = dmWith(VIEW), on = ONLINE.includes(k);
    return on ? `<div class="lc-here"><span class="lc-hf">${face(k)}</span><span>${esc(nm(k))} is on the site now</span></div>`
      : `<div class="lc-here quiet">${esc(nm(k))} isn't on right now. It'll be waiting for him next time he's on.</div>`;
  }
  const o = others();
  if (!o.length) return '<div class="lc-here quiet">Nobody else is on right now. Your message will be waiting for them.</div>';
  const n = o.map(nm);
  const txt = o.length === 1 ? `${esc(n[0])} is here now` : o.length === 2 ? `${esc(n[0])} and ${esc(n[1])} are here now` : `${esc(n[0])}, ${esc(n[1])} and ${o.length - 2} more are here now`;
  return `<div class="lc-here"><span class="lc-hf">${o.slice(0, 3).map((k) => face(k)).join('')}</span><span>${txt}</span></div>`;
}
function whoHtml() {
  // only the guys who are here right now (you first, unless you're incognito)
  const on = [...(INCOG ? [] : [ME.key]), ...MEMBERS.filter((k) => k !== ME.key && ONLINE.includes(k))];
  const off = MEMBERS.length - on.length - (INCOG ? 1 : 0);
  return `<div class="lc-who ${whoOpen ? 'open' : ''}"><div data-even="52">${on.map((k) => k === ME.key ? `<span class="live">${face(k)}<small>You</small></span>` : `<button class="live ${isIdle(k) ? 'idle' : ''}" data-lc="dmto" data-k="${esc(k)}" title="Send ${esc(nm(k))} a DM${isIdle(k) ? ' (idle: online, not active)' : ''}">${face(k)}<small>${esc(nm(k))}</small>${isIdle(k) ? '<em class="lc-idl">Idle</em>' : ''}</button>`).join('')}</div>
    <p class="lc-off">${!others().length ? 'Nobody else is on right now.' : `${off} other${off === 1 ? '' : 's'} offline.`}${INCOG ? " You're incognito, so you look offline." : ''}</p></div>`;
}
function menuHtml() {
  if (!menuOpen) return '';
  return `<div class="lc-menu" role="menu">
    <button role="menuitem" data-lc="pick">${I.dm}<span><b>Send a DM</b><small>A private message to one guy, or a group chat.</small></span></button>
    <button role="menuitem" data-lc="incog">${I.ghost}<span><b>${INCOG ? 'Go visible' : 'Go incognito'}</b><small>${INCOG ? "You look offline right now." : 'Look offline to everyone in chat.'}</small></span></button>
    ${isRoom(VIEW) ? `<button role="menuitem" data-lc="selstart">${I.trash}<span><b>Delete messages</b><small>${IS_COMMISH && (VIEW === LEAGUE_ROOM || isCard(VIEW)) ? 'Pick any messages to remove for everyone.' : 'Pick your messages to remove for everyone.'}</small></span></button>` : ''}
    <p class="lc-tipline">Double-tap or press and hold a message to react, reply or edit.</p></div>`;
}
function headHtml() {
  const on = [...(INCOG ? [] : [ME.key]), ...others()];
  return `<span class="lc-t">Live chat</span><button class="lc-onl" data-lc="who" aria-expanded="${whoOpen}">${on.slice(0, 4).map((k) => `<span class="lc-f">${face(k)}</span>`).join('')}<em>${on.length} online</em></button>
    ${INCOG ? `<span class="lc-ghost" title="You're incognito">${I.ghost}</span>` : ''}<button class="lc-dots ${menuOpen ? 'on' : ''}" data-lc="menu" aria-label="Chat options" aria-expanded="${menuOpen}">${I.dots}</button><button class="lc-x" data-lc="toggle" aria-label="Close live chat">${CARD_ON ? `<span>Back to ${PLACE === 'stoop' ? 'yard' : IN_YARD ? 'game' : 'table'}</span>` : ''}${I.x}</button>${menuHtml()}`;
}
const when = (ts) => { const d = new Date(ts); return d.toDateString() === new Date().toDateString() ? tm(ts) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
function tabsHtml() {
  const back = (v, label) => `<button class="lc-back" data-lc="view" data-v="${esc(v)}" aria-label="Back">${I.back}<span>${label}</span></button>`;
  if (VIEW === 'pick') {
    return `<div class="lc-tabs dm">${PICK_FOR ? back(PICK_FOR, 'Back') : back('dms', 'DMs')}
      <span class="lc-with"><span><b>${PICK_FOR ? 'Add people' : 'New message'}</b><small>${PICK_FOR ? (isGroup(PICK_FOR) ? `to ${esc(snip(gName(PICK_FOR), 34))}` : `Starts a new group with ${esc(nm(dmWith(PICK_FOR)))}`) : GROUPS_OK ? 'Pick one guy for a DM, or more for a group' : 'Pick anyone in the league'}</small></span></span></div>`;
  }
  if (isGroup(VIEW)) {
    const n = gKeys(VIEW).length;
    return `<div class="lc-tabs dm">${INFO ? back(VIEW, 'Chat') : back('dms', 'DMs')}
      <button class="lc-with lc-gbtn" data-lc="info" aria-label="Group info">${gFaces(VIEW)}<span><b>${esc(gName(VIEW))}</b><small>${n} ${n === 1 ? 'person' : 'people'}${INFO ? '' : ' · tap for info'}</small></span></button>
      ${INFO ? '' : `<button class="lc-addp" data-lc="addp" aria-label="Add people" title="Add people">${I.addp}</button>`}</div>`;
  }
  if (VIEW.startsWith('dm:')) {
    const k = dmWith(VIEW);
    return `<div class="lc-tabs dm">${back('dms', 'DMs')}
      <span class="lc-with">${face(k)}${dot(k)}<span><b>${esc(nm(k))}</b><small>${ONLINE.includes(k) ? onText(k) : 'Private message'}</small></span></span>
      ${GROUPS_OK && k !== ME.key ? `<button class="lc-addp" data-lc="addp" aria-label="Add people (starts a group)" title="Add people (starts a new group)">${I.addp}</button>` : ''}</div>`;
  }
  if (CARD_ON) {   // League | Card Table | DMs: the pill slides from the side it was on (--f) to this one (--i)
    const i = isCard(VIEW) ? 1 : VIEW === 'dms' ? 2 : 0, f = segR === null || segR === true || segR === false ? i : segR; segR = i;
    const lu = unreadIn(LEAGUE_ROOM), cu = cardUnread(), du = dmUnread();
    return `<div class="lc-tabs"><div class="lc-seg n3 ${f !== i ? 'go' : ''}" style="--i:${i};--f:${f}">
      <button class="${i === 0 ? 'on' : ''}" data-lc="view" data-v="league">League${i !== 0 && lu ? '<i class="lc-nd"></i>' : ''}</button>
      <button class="${i === 1 ? 'on' : ''}" data-lc="view" data-v="${CARD_ROOMS[cardSide]}">${esc(CARD_TAB)}${i !== 1 && cu ? '<i class="lc-nd"></i>' : ''}</button>
      <button class="${i === 2 ? 'on' : ''}" data-lc="view" data-v="dms">DMs${du ? `<b>${du}</b>` : ''}</button></div>${i === 1 ? sidesHtml() : ''}</div>`;
  }
  const lu = unreadIn(LEAGUE_ROOM), du = dmUnread(), r = VIEW === 'dms';
  // the whole switch is redrawn on a change, so the slide plays as an animation from the old side
  const go = segR === null || segR === r ? '' : r ? 'go-r' : 'go-l'; segR = r;
  return `<div class="lc-tabs"><div class="lc-seg ${r ? 'r' : ''} ${go}"><button class="${VIEW === LEAGUE_ROOM ? 'on' : ''}" data-lc="view" data-v="league">League${VIEW !== LEAGUE_ROOM && lu ? '<i class="lc-nd"></i>' : ''}</button><button class="${VIEW === 'dms' ? 'on' : ''}" data-lc="view" data-v="dms">DMs${du ? `<b>${du}</b>` : ''}</button></div></div>`;
}
// inside Card Table: Poker | Blackjack (The Stoop: Yard | Washers | Beer Pong), each its own conversation (the pill slides like the switch above it)
function sidesHtml() {
  const all = Object.values(CARD_ROOMS), i = all.indexOf(VIEW), f = cardSeg ?? i, two = all.length < 3; cardSeg = i;
  if (all.length < 2) return '';
  return `<div class="lc-seg side ${two ? `${i ? 'r' : ''} ${f === i ? '' : i ? 'go-r' : 'go-l'}` : `n3 ${f === i ? '' : 'go'}`}" style="--i:${i};--f:${f}">${Object.entries(CARD_ROOMS).map(([k, room]) =>
    `<button class="${VIEW === room ? 'on' : ''}" data-lc="view" data-v="${room}">${CARD_NAME[k]}${VIEW !== room && unreadIn(room) ? '<i class="lc-nd"></i>' : ''}</button>`).join('')}</div>`;
}
function dmListHtml() {
  const rooms = dmRooms().map((r) => { const ms = inRoom(r), last = ms[ms.length - 1]; return { r, last, n: unreadIn(r), at: new Date(last ? last.created_at : GROUPS[r]?.created_at || 0) }; }).sort((a, b) => b.at - a.at);
  return `<div class="lc-list"><button class="lc-new" data-lc="pick">${I.dm}<span>New message</span></button>
    ${rooms.length ? rooms.map(({ r, last, n, at }) => {
      const g = isGroup(r), k = g ? null : dmWith(r);
      const who = !last ? 'New group. Say something.' : `${last.author === ME.key ? 'You: ' : g ? esc(nm(last.author)) + ': ' : ''}${esc(snip(last.body, 60))}`;
      return `<button class="lc-conv ${n ? 'unread' : ''}" data-lc="view" data-v="${esc(r)}"><span class="lc-cf">${g ? gFaces(r) : face(k) + dot(k)}</span>
        <span class="lc-cm"><b>${esc(g ? gName(r) : nm(k))}</b><small>${who}</small></span><span class="lc-ct">${when(last ? last.created_at : at)}${n ? `<b>${n}</b>` : ''}</span></button>`; }).join('')
    : `<p class="lc-empty2">No DMs yet. Tap <b>New message</b> to send one.${GROUPS_OK ? ' Pick one guy for a DM, or a few for a group chat.' : ''} Only the people in it can read it.</p>`}</div>`;
}
function pickHtml() {
  // who's already in it (when adding people) doesn't show up again
  const have = PICK_FOR ? (isGroup(PICK_FOR) ? gKeys(PICK_FOR) : [ME.key, dmWith(PICK_FOR)]) : [ME.key];
  const list = MEMBERS.filter((k) => !have.includes(k)).sort((a, b) => (ONLINE.includes(b) - ONLINE.includes(a)) || nm(a).localeCompare(nm(b)));
  // without migration 012 there are no groups: one tap opens the DM like before
  if (!GROUPS_OK) return `<div class="lc-list">${list.map((k) => `<button class="lc-conv" data-lc="dmto" data-k="${esc(k)}"><span class="lc-cf">${face(k)}${dot(k)}</span><span class="lc-cm"><b>${esc(nm(k))}</b><small>${ONLINE.includes(k) ? onText(k) : 'Offline · gets it next time he’s on'}</small></span></button>`).join('')}</div>`;
  return `<div class="lc-list lc-picker">${list.length ? list.map((k) => `<button class="lc-conv ${PICKED.has(k) ? 'picked' : ''}" data-lc="pk" data-k="${esc(k)}" aria-pressed="${PICKED.has(k)}"><span class="lc-cf">${face(k)}${dot(k)}</span><span class="lc-cm"><b>${esc(nm(k))}</b><small>${ONLINE.includes(k) ? onText(k) : 'Offline · gets it next time he’s on'}</small></span><span class="lc-tick">${I.check}</span></button>`).join('')
    : '<p class="lc-empty2">Everybody in the league is already in here.</p>'}</div>${pickGoHtml()}`;
}
function pickGoHtml() {
  const n = PICKED.size, ks = [...PICKED];
  const go = PICK_FOR ? (isGroup(PICK_FOR) ? `Add ${n ? esc(andList(ks, 2)) : 'people'}` : `Start a group${n ? ` with ${esc(nm(dmWith(PICK_FOR)))} & ${n === 1 ? esc(nm(ks[0])) : n + ' more'}` : ''}`)
    : !n ? 'Pick someone' : n === 1 ? `Message ${esc(nm(ks[0]))}` : `Start a group with ${n} guys`;
  return `<div class="lc-pickgo"><button data-lc="pickgo" ${n ? '' : 'disabled'}>${go}</button></div>`;
}
function infoHtml() {
  const g = GROUPS[VIEW]; if (!g) return '';
  const ms = [...g.members].sort((a, b) => (b.k === ME.key) - (a.k === ME.key) || nm(a.k).localeCompare(nm(b.k)));
  return `<div class="lc-list lc-info">
    <form class="lc-rename" id="lcName"><label for="lcNameIn">Group name</label><div><input id="lcNameIn" maxlength="40" placeholder="${esc(andList(gOthers(VIEW)) || 'Name this group')}" value="${esc(g.name || '')}"><button>Save</button></div></form>
    <p class="lc-ih">${ms.length} ${ms.length === 1 ? 'person' : 'people'}</p>
    ${ms.map((x) => `<div class="lc-conv"><span class="lc-cf">${face(x.k)}${x.k !== ME.key ? dot(x.k) : ''}</span><span class="lc-cm"><b>${x.k === ME.key ? 'You' : esc(nm(x.k))}</b><small>${x.k === g.created_by ? 'Started the group' : `Added by ${x.by === ME.key ? 'you' : esc(nm(x.by))}`}</small></span></div>`).join('')}
    <button class="lc-new" data-lc="addp">${I.addp}<span>Add people</span></button>
    <button class="lc-new lc-danger" data-lc="leave">${I.out}<span>Leave group</span></button>
    <p class="lc-empty2">Only the people in this group can read it. Anyone in it can add people or change the name. People you add can see the messages from before they joined.</p></div>`;
}
function barHtml() {
  if (SELECT) return '';
  if (!MODE) return '';
  const m = byId(MODE.id); if (!m) return '';
  return `<div class="lc-bar">${MODE.kind === 'reply' ? I.reply : I.edit}<span><b>${MODE.kind === 'reply' ? `Replying to ${esc(m.author === ME.key ? 'yourself' : nm(m.author))}` : 'Editing your message'}</b>${esc(snip(m.body, 80))}</span><button data-lc="unmode" aria-label="Cancel">${I.x}</button></div>`;
}
function footHtml() {
  if (SELECT) return `<div class="lc-selbar"><button data-lc="selcancel">Cancel</button><span>${SELECT.size ? SELECT.size + ' selected' : 'Tap messages to pick them'}</span><button class="lc-danger" data-lc="seldel" ${SELECT.size ? '' : 'disabled'}>Delete for everyone</button></div>`;
  return `<div id="lcHere">${hereHtml()}</div><div id="lcBar">${barHtml()}</div>
    <form class="lc-in" id="lcForm"><button type="button" class="lc-ib ${pop ? 'open' : ''}" data-lc="pop" aria-label="Emoji">${I.smile}</button>
      <textarea id="lcIn" rows="1" placeholder="${MODE?.kind === 'edit' ? 'Edit your message…' : VIEW === LEAGUE_ROOM ? 'Message the league…' : isCard(VIEW) ? `Message the ${IN_YARD ? (cardSide === 'stoop' ? 'yard' : `${CARD_NAME[cardSide].toLowerCase()} chat`) : `${cardSide} table`}…` : isGroup(VIEW) ? 'Message the group…' : `Message ${esc(nm(dmWith(VIEW)))}…`}" autocomplete="off" maxlength="1000" enterkeyhint="send"></textarea><button class="lc-send" aria-label="${MODE?.kind === 'edit' ? 'Save' : 'Send'}">${MODE?.kind === 'edit' ? I.check : I.send}</button></form>`;
}
function sheetHtml() {
  const m = ACT && byId(ACT); if (!m) return '';
  const mine = m.author === ME.key, cur = RXS[m.id]?.[ME.key];
  return `<div class="lc-scrim" data-lc="unsheet"></div><div class="lc-sheet" role="dialog" aria-label="Message options">
    <div class="lc-prev"><b>${esc(mine ? 'You' : nm(m.author))}</b> ${esc(snip(m.body, 120))}</div>
    ${EXTRAS ? `<div class="lc-rxpick">${CRX_KEYS.map((k) => `<button class="${cur === k ? 'on' : ''}" data-lc="rxset" data-r="${k}" aria-label="${CRX[k].label}" title="${CRX[k].label}">${CRX[k].svg}</button>`).join('')}</div>` : ''}
    <div class="lc-acts">
      ${EXTRAS ? `<button data-lc="reply">${I.reply}<span>Reply</span></button>` : ''}
      ${EXTRAS && mine ? `<button data-lc="edit">${I.edit}<span>Edit</span></button>` : ''}
      <button data-lc="copy">${I.copy}<span>Copy</span></button>
      ${canDelete(m) ? `<button class="lc-danger" data-lc="delone">${I.trash}<span>Delete for everyone</span></button>` : ''}
    </div></div>`;
}
// phones: the chat fills exactly the space above the keyboard, and the page behind it can't scroll
const vv = window.visualViewport;
// Keyboard down: the panel is simply the whole screen (top 0, full height). Keyboard up:
// it follows the visible area above the keyboard. iPhone can leave a stale scroll offset
// after the keyboard closes, which pushed the panel half off the screen and froze it, so
// only trust the offset while the keyboard is really up, and put the page back at the top.
function fitPanel() {
  if (!vv) return;
  const full = window.innerHeight, kb = vv.height < full - 80 && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  const h = Math.round(kb ? vv.height : full), t = Math.round(kb ? Math.max(0, vv.offsetTop) : 0), key = h + ':' + t;
  if (!kb && lockedY !== null && (window.scrollY || document.documentElement.scrollTop)) window.scrollTo(0, 0);
  if (key === root.style.getPropertyValue('--lc-vh').replace('px', '') + ':' + root.style.getPropertyValue('--lc-vt').replace('px', '')) return;
  const l = document.getElementById('lcLog'), atBottom = l && l.scrollHeight - l.scrollTop - l.clientHeight < 80;
  root.style.setProperty('--lc-vh', h + 'px');
  root.style.setProperty('--lc-vt', t + 'px');
  growIn();
  if (atBottom) scrollDown(true);
}
// The message box grows with what you type, so the whole message shows (owner, Dec 2026). It stops at 40% of the panel and
// scrolls inside from there. The chat above stays at its newest message and the emoji box rides up with it (--lc-grow).
function growIn() {
  const i = document.getElementById('lcIn'), p = i?.closest('.lc-p'); if (!i) return;
  const l = document.getElementById('lcLog'), atBottom = l && l.scrollHeight - l.scrollTop - l.clientHeight < 80, top = i.scrollTop, was = l?.scrollTop;
  i.style.height = 'auto';   // measured small first; that can shift the chat above, so it's always put back below
  const one = i.offsetHeight, edge = one - i.clientHeight, h = Math.max(one, Math.min(i.scrollHeight + edge, Math.round(p.clientHeight * .4)));
  i.style.height = h + 'px'; i.style.overflowY = i.scrollHeight + edge > h ? 'auto' : 'hidden'; i.scrollTop = top;
  root.style.setProperty('--lc-grow', h - one + 'px');
  if (atBottom) scrollDown(true); else if (l) l.scrollTop = was;
}
// put text in the box from code (nothing fires 'input' then), the cursor at its end
function setIn(v) { const i = document.getElementById('lcIn'); if (!i) return; i.value = v; growIn(); i.scrollTop = i.scrollHeight; }
// safety net: while the chat is open on a phone, check a few times a second
setInterval(() => { if (open && lockedY !== null) fitPanel(); }, 300);
vv?.addEventListener('resize', fitPanel); vv?.addEventListener('scroll', fitPanel);
// iPhone sometimes misses the "keyboard closed" resize, leaving the panel half height:
// measure again a moment after the keyboard opens or closes, and on any window resize
const refit = () => [120, 400, 800].forEach((ms) => setTimeout(() => { if (open) fitPanel(); }, ms));
root.addEventListener('focusin', refit); root.addEventListener('focusout', refit); addEventListener('resize', refit);
// tapping Send (or the emoji button) mustn't take the focus off the text box, so the
// keyboard stays up like in Messages instead of closing and reopening
['pointerdown', 'mousedown'].forEach((ev) => root.addEventListener(ev, (e) => {
  if (e.target.closest('.lc-send, [data-lc=pop], [data-lc=emo]') && document.activeElement?.id === 'lcIn') e.preventDefault();
}));
let lockedY = null;
function lockPage() {
  const on = !!(ME && open) && matchMedia('(max-width:600px)').matches, b = document.body.style;
  if (on && lockedY === null) { lockedY = scrollY; Object.assign(b, { position: 'fixed', top: -lockedY + 'px', left: '0', right: '0' }); }
  if (!on && lockedY !== null) { Object.assign(b, { position: '', top: '', left: '', right: '' }); scrollTo(0, lockedY); lockedY = null; }
  document.documentElement.classList.toggle('lc-lock', on);
  if (on) fitPanel();
}
function render() {
  if (!ME) { root.innerHTML = ''; root.hidden = true; lockPage(); return; }
  root.hidden = false;
  if (CARD_ON) dispatchEvent(new Event('s4-card-log'));
  lockPage();
  if (!open) { root.innerHTML = fab(); return; }
  const keep = document.getElementById('lcIn')?.value || '';
  root.innerHTML = `<div class="lc-bd"></div><div class="lc-p ${SELECT ? 'selecting' : ''}" role="dialog" aria-label="Live chat">
    <div class="lc-h" id="lcH">${headHtml()}</div><div id="lcWho">${whoHtml()}</div><div id="lcTabs">${tabsHtml()}</div>
    ${isRoom(VIEW) && INFO ? infoHtml() : isRoom(VIEW) ? `<div class="lc-log" id="lcLog">${logHtml()}</div><div id="lcTyping">${typingHtml()}</div>
    <div class="lc-pop" id="lcPop" ${pop ? '' : 'hidden'}><div class="lc-emo">${EMOJI.map((e) => `<button data-lc="emo" data-e="${e}">${e}</button>`).join('')}</div></div>
    <div id="lcFoot">${footHtml()}</div>` : VIEW === 'pick' ? pickHtml() : dmListHtml()}<div id="lcSheet">${sheetHtml()}</div></div>${fab()}`;
  setIn(keep);
  scrollDown(true);
}
// small redraws that don't touch the message box (so typing isn't interrupted)
function redrawBits() {
  if (!ME) return;
  if (CARD_ON) dispatchEvent(new Event('s4-card-log'));
  if (!open) { root.innerHTML = fab(); return; }
  const set = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; };
  set('lcH', headHtml()); set('lcWho', whoHtml()); set('lcTabs', tabsHtml()); set('lcHere', hereHtml()); set('lcTyping', typingHtml());
  root.querySelector('.lc-fab')?.replaceWith(Object.assign(document.createElement('div'), { innerHTML: fab() }).firstElementChild);
}
function redrawLog() {
  const log = document.getElementById('lcLog'); if (!log) return redrawBits();
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80, top = log.scrollTop;
  log.innerHTML = logHtml(); if (atBottom) scrollDown(true); else log.scrollTop = top;
}
// Redraw the bottom bar. If the text box is already there, update what's around it and
// keep the box itself: replacing a focused box closes the phone keyboard (and on iPhone
// left the chat squeezed to half the screen after every send).
const redrawFoot = () => {
  const f = document.getElementById('lcFoot'); if (!f) return;
  const i = document.getElementById('lcIn'), t = document.createElement('div'); t.innerHTML = footHtml();
  const ni = t.querySelector('#lcIn');
  if (i && ni) {
    ['lcHere', 'lcBar'].forEach((id) => { const a = document.getElementById(id), b = t.querySelector('#' + id); if (a && b) a.innerHTML = b.innerHTML; });
    i.placeholder = ni.placeholder;
    const s = f.querySelector('.lc-send'), ns = t.querySelector('.lc-send'); if (s && ns) { s.innerHTML = ns.innerHTML; s.setAttribute('aria-label', ns.getAttribute('aria-label')); }
    f.querySelector('.lc-ib')?.classList.toggle('open', !!pop);
    return;
  }
  const keep = i?.value || ''; f.innerHTML = t.innerHTML; setIn(keep);
};
const redrawSheet = () => { const s = document.getElementById('lcSheet'); if (s) s.innerHTML = sheetHtml(); };
function scrollDown(force) { const l = document.getElementById('lcLog'); if (l && force) l.scrollTop = l.scrollHeight; }
function markSeen() { if (!isRoom(VIEW) || !MSGS.length) return; const was = SEEN[VIEW] || 0; SEEN[VIEW] = Math.max(was, +MSGS[MSGS.length - 1].id); saveSeen(); if (SEEN[VIEW] !== was) pushSeen(); tellRead(); }
// What you've read is also saved on your account (migration 022), so reading on
// the phone clears the count on the laptop and iPad too. Each room only moves
// forward: the higher of this device and the account wins.
// the bell (Header.astro) marks a chat @mention read once you've read that message here
const tellRead = () => dispatchEvent(new CustomEvent('s4-chat-read'));
let seenChan = null, seenTimer = null;
function mergeSeen(o) { let ch = false; Object.entries(o || {}).forEach(([r, v]) => { if (+v > (SEEN[r] || 0)) { SEEN[r] = +v; ch = true; } }); if (ch) { saveSeen(); tellRead(); } return ch; }
const afterSeen = () => { if (open && VIEW === 'dms') render(); else redrawBits(); };
async function syncSeen() { if (!ME) return; const { data, error } = await sb.rpc('chat_mark_seen', { seen: SEEN }); if (!error && mergeSeen(data)) afterSeen(); }
function pushSeen() { clearTimeout(seenTimer); seenTimer = setTimeout(syncSeen, 600); }
function listenSeen() {
  seenChan = sb.channel('lc-seen-' + ME.key).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'member_settings', filter: `member_key=eq.${ME.key}` },
    ({ new: r }) => { if (mergeSeen(r?.chat_seen)) afterSeen(); }).subscribe();
}

/* ---------- data ---------- */
const COLS = 'id, author, body, created_at, reply_to, edited_at';
async function load() {
  let [msg, mem, st, dms, ...cards] = await Promise.all([
    sb.from('chat_messages').select(COLS + ', room').eq('room', LEAGUE_ROOM).order('id', { ascending: false }).limit(150),
    sb.from('members').select('key, display_name, active').order('display_name'),
    sb.from('member_settings').select('incognito').eq('member_key', ME.key).maybeSingle(),
    sb.from('chat_messages').select(COLS + ', room').like('room', 'dm:%').order('id', { ascending: false }).limit(400),
    ...Object.values(CARD_ROOMS).map((r) => CARD_ON ? sb.from('chat_messages').select(COLS + ', room').eq('room', r).order('id', { ascending: false }).limit(150) : { data: [] }),
  ]);
  EXTRAS = !msg.error;
  if (msg.error) msg = await sb.from('chat_messages').select('id, room, author, body, created_at').eq('room', LEAGUE_ROOM).order('id', { ascending: false }).limit(150);
  ALL = [...new Map([...(msg.data || []), ...(EXTRAS ? dms.data || [] : []), ...cards.flatMap((c) => c.data || [])].map((m) => [String(m.id), m])).values()].sort((a, b) => a.id - b.id); syncView();
  const act = (mem.data || []).filter((m) => m.active);
  NAMES = Object.fromEntries((mem.data || []).map((m) => [m.key, m.display_name]));
  MEMBERS = [ME.key, ...act.map((m) => m.key).filter((k) => k !== ME.key)];
  INCOG = !!st.data?.incognito;
  if (EXTRAS) await loadGroups(); else GROUPS_OK = false;
  RXS = {};
  if (EXTRAS && ALL.length) {
    const r = await sb.from('chat_reactions').select('message_id, member_key, reaction').gte('message_id', ALL[0].id);
    if (r.error) EXTRAS = false;
    (r.data || []).forEach((x) => { (RXS[x.message_id] ??= {})[x.member_key] = x.reaction; });
  }
}
// my group chats, who's in them, and their messages (new groups' messages are added to ALL)
async function loadGroups() {
  const [gr, gm] = await Promise.all([
    sb.from('chat_rooms').select('id, name, created_by, created_at'),
    sb.from('chat_room_members').select('room, member_key, added_by, added_at').order('added_at'),
  ]);
  if (gr.error || gm.error) { GROUPS_OK = false; GROUPS = {}; return; }
  GROUPS_OK = true;
  const next = {};
  (gr.data || []).forEach((g) => { next[g.id] = { ...g, members: [] }; });
  (gm.data || []).forEach((x) => next[x.room]?.members.push({ k: x.member_key, by: x.added_by, at: x.added_at }));
  Object.keys(next).forEach((r) => { if (!next[r].members.some((x) => x.k === ME.key)) delete next[r]; });  // groups you started and left
  const fresh = Object.keys(next).filter((r) => !GROUPS[r]);
  GROUPS = next;
  if (fresh.length) {
    const { data } = await sb.from('chat_messages').select(COLS + ', room').in('room', fresh).order('id', { ascending: false }).limit(400);
    const have = new Set(ALL.map((m) => String(m.id)));
    ALL = [...ALL, ...(data || []).filter((m) => !have.has(String(m.id)))].sort((a, b) => a.id - b.id);
  }
  ALL = ALL.filter((m) => !isGroup(m.room) || GROUPS[m.room]);
  syncView();
}
let groupTimer = null;
const reloadGroups = () => { clearTimeout(groupTimer); groupTimer = setTimeout(async () => { await loadGroups(); if (isGroup(VIEW) && !GROUPS[VIEW]) { VIEW = 'dms'; INFO = false; } if (open) render(); else redrawBits(); }, 250); };
function setRx(mid, who, r) { if (r) (RXS[mid] ??= {})[who] = r; else if (RXS[mid]) { delete RXS[mid][who]; if (!Object.keys(RXS[mid]).length) delete RXS[mid]; } }
function listen() {
  msgChan = sb.channel('lc-msgs')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, ({ new: m }) => {
      const popped = CARD_ON && m.room === CARD_ROOMS[PLACE] && tellTable(m);
      if (byId(m.id) || !isRoom(m.room)) return;
      if (isGroup(m.room) && !GROUPS[m.room]) reloadGroups();  // a group you were just added to
      ALL.push(m); if (TYPING[m.author]) { clearTimeout(TYPING[m.author].timer); delete TYPING[m.author]; } syncView();
      if (open && m.room === VIEW && document.visibilityState === 'visible') markSeen();
      // it just popped up at the table in front of him: not unread (unless older ones are still waiting)
      else if (popped && !open && unreadIn(m.room) === 1) { SEEN[m.room] = +m.id; saveSeen(); pushSeen(); }
      if (open && m.room === VIEW) { redrawLog(); redrawBits(); } else if (open && VIEW === 'dms') render(); else redrawBits();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, ({ new: m }) => {
      const x = byId(m.id); if (!x) return; Object.assign(x, m); if (open) redrawLog();
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, ({ old }) => {
      if (!byId(old.id)) return; dropMsgs([old.id]);
    });
  if (EXTRAS) msgChan.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, ({ eventType, new: n, old: o }) => {
    if (eventType === 'DELETE') setRx(o.message_id, o.member_key, null); else setRx(n.message_id, n.member_key, n.reaction);
    if (open) { redrawLog(); if (ACT) redrawSheet(); }
  });
  if (GROUPS_OK) msgChan
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_room_members' }, () => reloadGroups())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_rooms' }, ({ new: g }) => {
      if (!GROUPS[g.id]) return; GROUPS[g.id].name = g.name; if (open) { redrawBits(); if (VIEW === 'dms') render(); }
    });
  msgChan.subscribe();
  presChan = sb.channel('lc-online', { config: { presence: { key: ME.key } } })
    .on('presence', { event: 'sync' }, () => {
      const st = presChan.presenceState();
      ONLINE = Object.keys(st);
      IDLE = new Set(ONLINE.filter((k) => st[k].every((m) => m.idle)));   // any active tab = active
      if (CARD_ON) { AT = Object.fromEntries(ONLINE.map((k) => [k, st[k].map((m) => m.table)])); dispatchEvent(new Event('s4-card-log')); }
      redrawBits();
    })
    .on('presence', { event: 'join' }, ({ key, currentPresences }) => {
      if (key === ME.key || currentPresences?.length || Date.now() - presAt < 4000) return;  // already here / first load
      if (GONE[key]) { clearTimeout(GONE[key]); delete GONE[key]; return; }               // back within 20s: say nothing
      presNote(key, true);
    })
    .on('presence', { event: 'leave' }, ({ key, currentPresences }) => {
      if (key === ME.key || currentPresences?.length || GONE[key]) return;                // another tab is still on
      GONE[key] = setTimeout(() => { delete GONE[key]; if (!presChan.presenceState()[key]) presNote(key, false); }, 20000);
    })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const k = payload?.k; if (!k || k === ME.key) return;
      const room = payload.room || LEAGUE_ROOM;
      if (room !== LEAGUE_ROOM && !isCard(room) && room !== dmRoom(k) && !(isGroup(room) && gKeys(room).includes(k))) return;  // someone else's DM: not ours to show
      clearTimeout(TYPING[k]?.timer); TYPING[k] = { room, timer: setTimeout(() => { delete TYPING[k]; redrawBits(); }, 4000) }; redrawBits();
    })
    .subscribe((s) => { if (s === 'SUBSCRIBED') { presAt = Date.now(); track(); } });
}
// Table talk (table-talk.js): the poker, blackjack, Stoop, washers + beer pong pages hear every new comment made at their own table and say if
// they showed it, and send what's typed there through S4CardSay: it goes in that table's side of the Card Table chat,
// the same as a message typed in the chat panel on that side. Both pop up (owner, Dec 2026).
function tellTable(m) { const e = new CustomEvent('s4-card-msg', { detail: { m, shown: false } }); dispatchEvent(e); return e.detail.shown; }
// the last few messages over the Say something box, and the way into the chat from there
if (CARD_ON) window.S4CardLog = { room: () => { const t = tableAt(); return ME && t ? Object.keys(AT).filter((k) => k !== ME.key && !isIdle(k) && AT[k].includes(t)) : []; }, list: () => (ME ? inRoom(CARD_ROOMS[PLACE]) : []), unread: () => (ME && !open ? unread() : 0), full: () => root.querySelector('.lc-fab')?.click(), open: () => openAt(CARD_ROOMS[PLACE]) };
if (CARD_ON) window.S4CardSay = async (text) => {
  const { data, error } = await sb.from('chat_messages').insert({ room: CARD_ROOMS[PLACE], body: String(text).slice(0, 1000) }).select('id, room, author, body, created_at').single();
  if (error) throw error;
  if (!byId(data.id)) { ALL.push(data); syncView(); if (open && VIEW === data.room) redrawLog(); }
  return data;
};
function dropMsgs(ids) {
  const gone = new Set(ids.map(String));
  ALL.forEach((m) => { if (m.reply_to && gone.has(String(m.reply_to))) { m.reply_to = null; m._replyGone = true; } });
  ALL = ALL.filter((x) => !gone.has(String(x.id))); syncView();
  if (ACT && gone.has(String(ACT))) ACT = null;
  if (MODE && gone.has(String(MODE.id))) MODE = null;
  if (open) { redrawLog(); redrawSheet(); redrawFoot(); } else redrawBits();
}
async function start() {
  const { data } = await sb.auth.getSession();
  const me = data.session ? await currentMember() : null;
  if (msgChan) { sb.removeChannel(msgChan); msgChan = null; }
  if (presChan) { sb.removeChannel(presChan); presChan = null; }
  if (seenChan) { sb.removeChannel(seenChan); seenChan = null; }
  ME = me; ONLINE = []; ALL = []; MSGS = []; RXS = {}; GROUPS = {}; open = false; VIEW = CARD_ON ? CARD_ROOMS[PLACE] : LEAGUE_ROOM; loadSeen(); ACT = null; MODE = null; SELECT = null; INFO = false; PICKED = null; PICK_FOR = null;
  if (!me) return render();
  IS_COMMISH = !!me.is_commish;
  await load(); render(); listen(); listenSeen(); syncSeen(); openFromAddress(); tellRead();
}

async function send() {
  const i = document.getElementById('lcIn'), v = i.value.trim(); if (!v) return;
  pop = false; document.getElementById('lcPop').hidden = true; root.querySelector('.lc-ib')?.classList.remove('open');
  if (MODE?.kind === 'edit') {
    const m = byId(MODE.id); setIn('');
    if (!m || v === m.body) { MODE = null; redrawFoot(); return; }
    const was = { body: m.body, edited_at: m.edited_at };
    Object.assign(m, { body: v.slice(0, 1000), edited_at: new Date().toISOString() }); MODE = null; redrawLog(); redrawFoot();
    const { error } = await sb.from('chat_messages').update({ body: m.body, edited_at: m.edited_at }).eq('id', m.id);
    if (error) { Object.assign(m, was); redrawLog(); alert("That edit didn't save. Try again."); }
    return;
  }
  setIn('');
  if (!isRoom(VIEW)) return;
  const row = { room: VIEW, body: v.slice(0, 1000) };
  if (MODE?.kind === 'reply' && byId(MODE.id)) row.reply_to = MODE.id;
  MODE = null; redrawFoot();
  const { data, error } = await sb.from('chat_messages').insert(row).select(EXTRAS ? COLS + ', room' : 'id, room, author, body, created_at').single();
  if (error) { setIn(v); alert("That message didn't send. Check your connection and try again."); return; }
  if (!byId(data.id)) { ALL.push({ room: row.room, ...data }); syncView(); }
  if (CARD_ON && row.room === CARD_ROOMS[PLACE]) tellTable(data);   // over my own head right away
  markSeen(); redrawLog(); scrollDown(true);
  if (matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus();   // phones: focus never left, so no refocus
}
async function react(mid, r) {
  const cur = RXS[mid]?.[ME.key], next = cur === r ? null : r;
  setRx(mid, ME.key, next); redrawLog();
  const q = next
    ? sb.from('chat_reactions').upsert({ message_id: mid, member_key: ME.key, reaction: next }, { onConflict: 'message_id,member_key' })
    : sb.from('chat_reactions').delete().eq('message_id', mid).eq('member_key', ME.key);
  const { error } = await q;
  if (error) { setRx(mid, ME.key, cur); redrawLog(); }
}
/* ---------- group chats ---------- */
async function makeGroup(keys) {
  const { data: id, error } = await sb.rpc('start_chat_group', { people: keys });
  if (error || !id) { alert("Couldn't start the group. Try again."); return null; }
  const at = new Date().toISOString();
  GROUPS[id] = { id, name: null, created_by: ME.key, created_at: at, members: [ME.key, ...keys].map((k) => ({ k, by: ME.key, at })) };
  return id;
}
async function addPeople(room, keys) {
  const { error } = await sb.from('chat_room_members').insert(keys.map((k) => ({ room, member_key: k })));
  if (error) { alert("Couldn't add them. Try again."); return false; }
  const at = new Date().toISOString();
  keys.forEach((k) => { if (!gKeys(room).includes(k)) GROUPS[room].members.push({ k, by: ME.key, at }); });
  return true;
}
function goView(v) {
  if (isCard(v)) cardSide = Object.keys(CARD_ROOMS).find((k) => CARD_ROOMS[k] === v); else cardSeg = null;
  VIEW = v; INFO = false; menuOpen = false; whoOpen = false; MODE = null; SELECT = null; ACT = null; pop = false;
  if (v !== 'pick') { PICKED = null; PICK_FOR = null; }
  syncView(); markSeen(); render();
  if (isRoom(VIEW) && matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus();
}
// a chat @mention's notice opens the chat at that message, on the page you're on when that room is here (the bell calls
// this), else through the page's address (?chat=<room>&m=<id>). false = can't be opened here.
function openAt(room, id) {
  if (!ME || !isRoom(room) || (isCard(room) && !CARD_ON) || (isGroup(room) && !GROUPS[room])) return false;
  open = true; goView(room);
  requestAnimationFrame(() => showMsg(id));
  return true;
}
function showMsg(id, behavior = 'auto') {
  const el = root.querySelector(`.lc-b[data-mid="${CSS.escape(String(id))}"]`);
  if (el) { el.scrollIntoView({ block: 'center', behavior }); el.classList.remove('flash'); el.offsetWidth; el.classList.add('flash'); }
}
window.S4Chat = { open: openAt, seen: (room) => (ME && SEEN[room]) || 0 };
function openFromAddress() {
  const u = new URL(location.href), room = u.searchParams.get('chat'); if (!room) return;
  openAt(room, u.searchParams.get('m'));
  u.searchParams.delete('chat'); u.searchParams.delete('m'); history.replaceState(history.state, '', u);
}
async function deleteIds(ids) {
  if (!ids.length) return;
  const { error } = await sb.from('chat_messages').delete().in('id', ids);
  if (error) { alert("Couldn't delete. Try again."); return false; }
  dropMsgs(ids); return true;
}

/* ---------- picking a message: double-click, double-tap, press and hold, right-click ---------- */
function openSheet(id) {
  if (SELECT) return;
  ACT = id; pop = false; document.getElementById('lcPop')?.setAttribute('hidden', '');
  redrawSheet(); navigator.vibrate?.(8);
  root.querySelectorAll('.lc-b.hl').forEach((b) => b.classList.remove('hl'));
  root.querySelector(`.lc-b[data-mid="${id}"]`)?.classList.add('hl');
}
function closeSheet() { ACT = null; redrawSheet(); root.querySelectorAll('.lc-b.hl').forEach((b) => b.classList.remove('hl')); }
// Phones use touch events (iPhone Safari is unreliable with pointer events for this):
// double-tap a bubble, or press and hold it. Mouse: double-click or right-click.
let press = null, lastTap = { id: null, t: 0, x: 0, y: 0 }, sheetAt = 0;
root.addEventListener('touchstart', (e) => {
  const b = e.target.closest('.lc-b'); if (!b || e.target.closest('a') || SELECT || e.touches.length > 1) { press = null; return; }
  const id = b.dataset.mid, { clientX: x, clientY: y } = e.touches[0];
  press = { id, x, y, timer: setTimeout(() => { press.fired = true; sheetAt = Date.now(); openSheet(id); }, 450) };
}, { passive: true });
root.addEventListener('touchmove', (e) => {
  if (!press) return; const t = e.touches[0];
  if (Math.hypot(t.clientX - press.x, t.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; }
}, { passive: true });
root.addEventListener('touchcancel', () => { if (press) clearTimeout(press.timer); press = null; });
root.addEventListener('touchend', (e) => {
  if (!press) return; clearTimeout(press.timer);
  const p = press; press = null;
  if (p.fired) { e.preventDefault(); return; }  // the hold already opened the sheet: no tap, no text selection
  const now = Date.now();
  if (lastTap.id === p.id && now - lastTap.t < 450 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40) {
    e.preventDefault(); lastTap = { id: null, t: 0 }; openSheet(p.id);
  } else lastTap = { id: p.id, t: now, x: p.x, y: p.y };
});
root.addEventListener('dblclick', (e) => { const b = e.target.closest('.lc-b'); if (!b || e.target.closest('a')) return; e.preventDefault(); window.getSelection()?.removeAllRanges(); openSheet(b.dataset.mid); });
root.addEventListener('contextmenu', (e) => { const b = e.target.closest('.lc-b'); if (!b) return; e.preventDefault(); if (!ACT) openSheet(b.dataset.mid); });

/* ---------- events ---------- */
root.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id !== 'lcName') return send();
  const g = GROUPS[VIEW]; if (!g) return;
  const v = document.getElementById('lcNameIn').value.trim().slice(0, 40) || null, was = g.name;
  if (v === was) return;
  g.name = v; redrawBits();
  const { error } = await sb.from('chat_rooms').update({ name: v }).eq('id', g.id);
  if (error) { g.name = was; redrawBits(); alert("Couldn't rename the group. Try again."); return; }
  INFO = false; render();
});
// Enter sends, Shift + Enter starts a new line (an @name list that's open takes Enter first, mentions.js)
root.addEventListener('keydown', (e) => {
  if (e.target.id !== 'lcIn' || e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
  e.preventDefault(); send();
});
root.addEventListener('input', (e) => {
  if (e.target.id === 'lcIn') growIn();
  if (e.target.id !== 'lcIn' || INCOG || !presChan || MODE?.kind === 'edit') return;
  if (Date.now() - typingSent > 2500) { typingSent = Date.now(); presChan.send({ type: 'broadcast', event: 'typing', payload: { k: ME.key, room: VIEW } }); }
});
root.addEventListener('click', async (e) => {
  // picking messages to delete
  if (SELECT) { const row = e.target.closest('[data-row]'); if (row && canDelete(byId(row.dataset.row))) { const id = row.dataset.row; SELECT.has(id) ? SELECT.delete(id) : SELECT.add(id); redrawLog(); redrawFoot(); return; } }
  if (menuOpen && !e.target.closest('.lc-menu, [data-lc=menu]')) { menuOpen = false; redrawBits(); }
  const t = e.target.closest('[data-lc]'); if (!t) return;
  const a = t.dataset.lc, cur = ACT && byId(ACT);
  if (ACT && t.closest('.lc-sheet, .lc-scrim') && Date.now() - sheetAt < 400) return;  // finger still lifting from the hold
  if (a === 'toggle') { open = !open; whoOpen = false; menuOpen = false; pop = false; ACT = null; SELECT = null; if (open) markSeen(); render(); if (open && matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus(); }
  else if (a === 'who') { whoOpen = !whoOpen; menuOpen = false; redrawBits(); }
  else if (a === 'menu') { menuOpen = !menuOpen; redrawBits(); }
  else if (a === 'view') goView(t.dataset.v);
  else if (a === 'dmto') goView(dmRoom(t.dataset.k));
  else if (a === 'pick' || a === 'addp') { PICK_FOR = a === 'addp' && isRoom(VIEW) ? VIEW : null; PICKED = new Set(); goView('pick'); }
  else if (a === 'pk') { const k = t.dataset.k, on = !PICKED.has(k); on ? PICKED.add(k) : PICKED.delete(k); t.classList.toggle('picked', on); t.setAttribute('aria-pressed', on); root.querySelector('.lc-pickgo').outerHTML = pickGoHtml(); }
  else if (a === 'pickgo' && PICKED?.size) {
    const ks = [...PICKED]; t.disabled = true;
    if (!PICK_FOR && ks.length === 1) return goView(dmRoom(ks[0]));
    if (PICK_FOR && isGroup(PICK_FOR)) { if (await addPeople(PICK_FOR, ks)) goView(PICK_FOR); else t.disabled = false; return; }
    const id = await makeGroup(PICK_FOR ? [dmWith(PICK_FOR), ...ks] : ks);
    if (id) goView(id); else t.disabled = false;
  }
  else if (a === 'info') { INFO = !INFO; render(); }
  else if (a === 'leave' && GROUPS[VIEW]) {
    if (!confirm(`Leave ${gName(VIEW)}? You won't see its messages anymore unless someone adds you back.`)) return;
    const r = VIEW, { error } = await sb.from('chat_room_members').delete().eq('room', r).eq('member_key', ME.key);
    if (error) { alert("Couldn't leave. Try again."); return; }
    delete GROUPS[r]; ALL = ALL.filter((m) => m.room !== r); goView('dms');
  }
  else if (a === 'pop') { pop = !pop; document.getElementById('lcPop').hidden = !pop; t.classList.toggle('open', pop); }
  else if (a === 'emo') { const i = document.getElementById('lcIn'); setIn(i.value + t.dataset.e); i.focus(); }
  else if (a === 'incog') {
    INCOG = !INCOG; menuOpen = false; redrawBits();
    await sb.from('member_settings').update({ incognito: INCOG }).eq('member_key', ME.key);
    if (presChan) { if (INCOG) presChan.untrack(); else track(); }
  }
  else if (a === 'selstart') { menuOpen = false; SELECT = new Set(); MODE = null; ACT = null; render(); }
  else if (a === 'selcancel') { SELECT = null; render(); }
  else if (a === 'seldel') {
    const ids = [...SELECT]; if (!ids.length) return;
    if (!confirm(`Delete ${ids.length === 1 ? 'this message' : ids.length + ' messages'} for everyone? This can't be undone.`)) return;
    if (await deleteIds(ids)) { SELECT = null; render(); }
  }
  else if (a === 'unsheet') closeSheet();
  else if (a === 'rxset' && cur) { await react(cur.id, t.dataset.r); closeSheet(); }
  else if (a === 'rx') react(t.dataset.id, t.dataset.r);
  else if (a === 'reply' && cur) { MODE = { kind: 'reply', id: cur.id }; closeSheet(); redrawFoot(); document.getElementById('lcIn')?.focus(); }
  else if (a === 'edit' && cur) { MODE = { kind: 'edit', id: cur.id }; closeSheet(); redrawFoot(); setIn(cur.body || ''); const i = document.getElementById('lcIn'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  else if (a === 'unmode') { const wasEdit = MODE?.kind === 'edit'; MODE = null; redrawFoot(); if (wasEdit) setIn(''); }
  else if (a === 'copy' && cur) { try { await navigator.clipboard.writeText(cur.body || ''); } catch {} closeSheet(); }
  else if (a === 'delone' && cur) { if (confirm("Delete this message for everyone? This can't be undone.")) { await deleteIds([cur.id]); } closeSheet(); }
  else if (a === 'goto') showMsg(t.dataset.id, 'smooth');
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !open) return;
  if (ACT) closeSheet(); else if (INFO) { INFO = false; render(); } else if (menuOpen) { menuOpen = false; redrawBits(); } else if (SELECT) { SELECT = null; render(); } else if (MODE) { MODE = null; redrawFoot(); } else { open = false; render(); }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (open) { markSeen(); redrawBits(); } pushSeen(); });
addEventListener('focus', () => pushSeen());
// the site menu panel covers the corner button while it's open
new MutationObserver(() => root.classList.toggle('lc-hide', !!document.getElementById('s4-hdr')?.classList.contains('s4-open')))
  .observe(document.getElementById('s4-hdr') || document.body, { attributes: true, attributeFilter: ['class'] });
addEventListener('s4-auth', () => start().catch(() => {}));
start().catch(() => {});
