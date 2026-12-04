// Live chat: the corner button + panel on every page, members only.
// Messages: public.chat_messages (room 'league'), live through Supabase Realtime.
// Who's online: a Realtime presence channel; incognito members (member_settings.incognito)
// don't announce themselves, so they look offline. Typing dots: broadcast on the same channel.
// Double-click / double-tap / long-press a message: react, reply, edit, copy, delete.
// Reactions: public.chat_reactions; replies + edits: chat_messages.reply_to / edited_at (migration 011).
import { sb, currentMember } from './supabase.js';
import { RX } from './updates/reactions.js';

const root = document.getElementById('lc');
const base = root.dataset.base;
const LEAGUE_ROOM = 'league';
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

/* the chat's reaction set: the posts' drawings minus the skull, plus HA HA (Rotundo) and a "!" */
const C = '#2d2d2d', MN = '#8aebc1';
const CRX = {
  heart: RX.heart, laugh: RX.laugh, up: RX.up, down: RX.down, fire: RX.fire,
  haha: { label: 'HA HA', svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><g font-family="'Rotundo 440','Arial Rounded MT Bold',sans-serif" text-anchor="middle" fill="${C}"><text x="12" y="12.6" font-size="12.4">HA</text><text x="12" y="21.6" font-size="8.2">HA</text></g></svg>` },
  bang: { label: '!', svg: `<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linejoin="round"><path d="M12 2.6c1.6 0 2.8 1.3 2.6 2.9l-1 9.2a1.6 1.6 0 0 1-3.2 0l-1-9.2C9.2 3.9 10.4 2.6 12 2.6z" fill="${MN}" stroke="${C}" stroke-width="2"/><circle cx="12" cy="19.6" r="2.1" fill="${MN}" stroke="${C}" stroke-width="2"/></svg>` },
};
const CRX_KEYS = Object.keys(CRX);

let ME = null, NAMES = {}, MEMBERS = [], ALL = [], MSGS = [], RXS = {}, ONLINE = [], TYPING = {}, INCOG = false, IS_COMMISH = false, EXTRAS = true;
let open = false, whoOpen = false, menuOpen = false, pop = false, msgChan = null, presChan = null, typingSent = 0;
let VIEW = LEAGUE_ROOM;         // 'league' | 'dms' (your DM list) | 'pick' (start a DM) | 'dm:<a>:<b>'
let ACT = null;                 // the message whose action sheet is open
let MODE = null;                // { kind: 'reply' | 'edit', id }
let SELECT = null;              // Set of message ids picked in "Delete messages"
let SEEN = {};
const loadSeen = () => { try { SEEN = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; if (!SEEN.league) SEEN.league = +localStorage.getItem('lc-seen') || 0; } catch { SEEN = {}; } };
const saveSeen = () => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(SEEN)); } catch {} };
const isRoom = (v) => v === LEAGUE_ROOM || v.startsWith('dm:');
const dmRoom = (k) => 'dm:' + [ME.key, k].sort().join(':');
const dmWith = (room) => room.slice(3).split(':').find((k) => k !== ME.key) || ME.key;
const inRoom = (room) => ALL.filter((m) => m.room === room);
const unreadIn = (room) => ALL.filter((m) => m.room === room && +m.id > (SEEN[room] || 0) && m.author !== ME.key).length;
const dmRooms = () => [...new Set(ALL.filter((m) => m.room.startsWith('dm:')).map((m) => m.room))];
const dmUnread = () => dmRooms().reduce((n, r) => n + unreadIn(r), 0);
const unread = () => unreadIn(LEAGUE_ROOM) + dmUnread();
const syncView = () => { MSGS = isRoom(VIEW) ? inRoom(VIEW) : []; };
const others = () => ONLINE.filter((k) => k !== ME.key);
const byId = (id) => ALL.find((x) => String(x.id) === String(id));
const canDelete = (m) => m && (m.author === ME.key || (IS_COMMISH && m.room === LEAGUE_ROOM));
const snip = (t, n = 70) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/* ---------- drawing ---------- */
function fab() {
  const o = others(), n = unread();
  return `<button class="lc-fab ${open ? 'open' : ''}" data-lc="toggle" aria-label="${open ? 'Close live chat' : `Open live chat${o.length ? `, ${o.length} online` : ''}${n ? `, ${n} unread` : ''}`}">${I.chat}
    ${!open && n ? `<b>${n > 99 ? '99+' : n}</b>` : ''}${!open && o.length ? `<i class="lc-on"></i><em class="lc-tip">${o.length} online</em>` : ''}</button>`;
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
  const bubble = `${quoteHtml(m)}<p class="lc-b" data-mid="${m.id}">${linkify(m.body || '')}</p>${rxHtml(m)}`;
  if (mine) return `${day}<div class="lc-me ${same ? 'same' : ''} ${SELECT && canDelete(m) ? 'sel' : ''}" data-row="${m.id}">${pick}<div class="lc-stack">${bubble}<small>${tm(m.created_at)}${ed}</small></div></div>`;
  return `${day}<div class="lc-o ${same ? 'same' : ''} ${SELECT && canDelete(m) ? 'sel' : ''}" data-row="${m.id}">${pick}${same ? '<span class="lc-sp"></span>' : face(m.author)}<div class="lc-stack">${same ? '' : `<span class="lc-n">${esc(nm(m.author))} <small>${tm(m.created_at)}${ed}</small></span>`}${bubble}${same && m.edited_at ? '<small class="lc-ed">edited</small>' : ''}</div></div>`;
}
function logHtml() {
  if (!MSGS.length) return `<div class="lc-empty">${VIEW === LEAGUE_ROOM ? 'No messages yet. Say something to the league.' : `No messages yet. Say something to ${esc(nm(dmWith(VIEW)))}.`}</div>`;
  return MSGS.map((m, i) => msgHtml(m, MSGS[i - 1])).join('');
}
function typingHtml() {
  const t = Object.keys(TYPING).filter((k) => k !== ME.key && TYPING[k].room === VIEW);
  return t.length ? `<div class="lc-typing">${face(t[0])}<span><i></i><i></i><i></i></span><small>${t.length === 1 ? esc(nm(t[0])) : t.length + ' guys'} typing</small></div>` : '';
}
function hereHtml() {
  if (!isRoom(VIEW)) return '';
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
  return `<div class="lc-who ${whoOpen ? 'open' : ''}"><div>${on.map((k) => k === ME.key ? `<span class="live">${face(k)}<small>You</small></span>` : `<button class="live" data-lc="dmto" data-k="${esc(k)}" title="Send ${esc(nm(k))} a DM">${face(k)}<small>${esc(nm(k))}</small></button>`).join('')}</div>
    <p class="lc-off">${!others().length ? 'Nobody else is on right now.' : `${off} other${off === 1 ? '' : 's'} offline.`}${INCOG ? " You're incognito, so you look offline." : ''}</p></div>`;
}
function menuHtml() {
  if (!menuOpen) return '';
  return `<div class="lc-menu" role="menu">
    <button role="menuitem" data-lc="pick">${I.dm}<span><b>Send a DM</b><small>A private message to anyone in the league.</small></span></button>
    <button role="menuitem" data-lc="incog">${I.ghost}<span><b>${INCOG ? 'Go visible' : 'Go incognito'}</b><small>${INCOG ? "You look offline right now." : 'Look offline to everyone in chat.'}</small></span></button>
    ${isRoom(VIEW) ? `<button role="menuitem" data-lc="selstart">${I.trash}<span><b>Delete messages</b><small>${IS_COMMISH && VIEW === LEAGUE_ROOM ? 'Pick any messages to remove for everyone.' : 'Pick your messages to remove for everyone.'}</small></span></button>` : ''}
    <p class="lc-tipline">Double-tap or press and hold a message to react, reply or edit.</p></div>`;
}
function headHtml() {
  const on = [...(INCOG ? [] : [ME.key]), ...others()];
  return `<span class="lc-t">Live chat</span><button class="lc-onl" data-lc="who" aria-expanded="${whoOpen}">${on.slice(0, 4).map((k) => `<span class="lc-f">${face(k)}</span>`).join('')}<em>${on.length} online</em></button>
    ${INCOG ? `<span class="lc-ghost" title="You're incognito">${I.ghost}</span>` : ''}<button class="lc-dots ${menuOpen ? 'on' : ''}" data-lc="menu" aria-label="Chat options" aria-expanded="${menuOpen}">${I.dots}</button><button class="lc-x" data-lc="toggle" aria-label="Close live chat">${I.x}</button>${menuHtml()}`;
}
const when = (ts) => { const d = new Date(ts); return d.toDateString() === new Date().toDateString() ? tm(ts) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
function tabsHtml() {
  if (VIEW.startsWith('dm:') || VIEW === 'pick') {
    const k = VIEW === 'pick' ? null : dmWith(VIEW);
    return `<div class="lc-tabs dm"><button class="lc-back" data-lc="view" data-v="dms" aria-label="Back to your DMs">${I.back}<span>DMs</span></button>
      ${k ? `<span class="lc-with">${face(k)}${ONLINE.includes(k) ? '<i class="lc-dot"></i>' : ''}<span><b>${esc(nm(k))}</b><small>${ONLINE.includes(k) ? 'Online now' : 'Private message'}</small></span></span>` : '<span class="lc-with"><span><b>Send a DM</b><small>Pick anyone in the league</small></span></span>'}</div>`;
  }
  const lu = unreadIn(LEAGUE_ROOM), du = dmUnread();
  return `<div class="lc-tabs"><div class="lc-seg"><button class="${VIEW === LEAGUE_ROOM ? 'on' : ''}" data-lc="view" data-v="league">League${VIEW !== LEAGUE_ROOM && lu ? '<i class="lc-nd"></i>' : ''}</button><button class="${VIEW === 'dms' ? 'on' : ''}" data-lc="view" data-v="dms">DMs${du ? `<b>${du}</b>` : ''}</button></div></div>`;
}
function dmListHtml() {
  const rooms = dmRooms().map((r) => { const ms = inRoom(r); return { r, last: ms[ms.length - 1], n: unreadIn(r) }; }).sort((a, b) => b.last.id - a.last.id);
  return `<div class="lc-list"><button class="lc-new" data-lc="pick">${I.dm}<span>New message</span></button>
    ${rooms.length ? rooms.map(({ r, last, n }) => { const k = dmWith(r);
      return `<button class="lc-conv ${n ? 'unread' : ''}" data-lc="view" data-v="${esc(r)}"><span class="lc-cf">${face(k)}${ONLINE.includes(k) ? '<i class="lc-dot"></i>' : ''}</span>
        <span class="lc-cm"><b>${esc(nm(k))}</b><small>${last.author === ME.key ? 'You: ' : ''}${esc(snip(last.body, 60))}</small></span><span class="lc-ct">${when(last.created_at)}${n ? `<b>${n}</b>` : ''}</span></button>`; }).join('')
    : '<p class="lc-empty2">No DMs yet. Tap <b>New message</b> to send one. Only the two of you can read it.</p>'}</div>`;
}
function pickHtml() {
  const list = MEMBERS.filter((k) => k !== ME.key).sort((a, b) => (ONLINE.includes(b) - ONLINE.includes(a)) || nm(a).localeCompare(nm(b)));
  return `<div class="lc-list">${list.map((k) => `<button class="lc-conv" data-lc="dmto" data-k="${esc(k)}"><span class="lc-cf">${face(k)}${ONLINE.includes(k) ? '<i class="lc-dot"></i>' : ''}</span><span class="lc-cm"><b>${esc(nm(k))}</b><small>${ONLINE.includes(k) ? 'Online now' : 'Offline · gets it next time he’s on'}</small></span></button>`).join('')}</div>`;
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
      <input id="lcIn" placeholder="${MODE?.kind === 'edit' ? 'Edit your message…' : VIEW === LEAGUE_ROOM ? 'Message the league…' : `Message ${esc(nm(dmWith(VIEW)))}…`}" autocomplete="off" maxlength="1000" enterkeyhint="send"><button class="lc-send" aria-label="${MODE?.kind === 'edit' ? 'Save' : 'Send'}">${MODE?.kind === 'edit' ? I.check : I.send}</button></form>`;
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
function render() {
  if (!ME) { root.innerHTML = ''; root.hidden = true; return; }
  root.hidden = false;
  if (!open) { root.innerHTML = fab(); return; }
  const keep = document.getElementById('lcIn')?.value || '';
  root.innerHTML = `<div class="lc-p ${SELECT ? 'selecting' : ''}" role="dialog" aria-label="Live chat">
    <div class="lc-h" id="lcH">${headHtml()}</div><div id="lcWho">${whoHtml()}</div><div id="lcTabs">${tabsHtml()}</div>
    ${isRoom(VIEW) ? `<div class="lc-log" id="lcLog">${logHtml()}</div><div id="lcTyping">${typingHtml()}</div>
    <div class="lc-pop" id="lcPop" ${pop ? '' : 'hidden'}><div class="lc-emo">${EMOJI.map((e) => `<button data-lc="emo" data-e="${e}">${e}</button>`).join('')}</div></div>
    <div id="lcFoot">${footHtml()}</div>` : VIEW === 'pick' ? pickHtml() : dmListHtml()}<div id="lcSheet">${sheetHtml()}</div></div>${fab()}`;
  const i = document.getElementById('lcIn'); if (i) i.value = keep;
  scrollDown(true);
}
// small redraws that don't touch the message box (so typing isn't interrupted)
function redrawBits() {
  if (!ME) return;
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
const redrawFoot = () => { const f = document.getElementById('lcFoot'); if (f) { const keep = document.getElementById('lcIn')?.value || ''; f.innerHTML = footHtml(); const i = document.getElementById('lcIn'); if (i) i.value = keep; } };
const redrawSheet = () => { const s = document.getElementById('lcSheet'); if (s) s.innerHTML = sheetHtml(); };
function scrollDown(force) { const l = document.getElementById('lcLog'); if (l && force) l.scrollTop = l.scrollHeight; }
function markSeen() { if (!isRoom(VIEW) || !MSGS.length) return; SEEN[VIEW] = Math.max(SEEN[VIEW] || 0, +MSGS[MSGS.length - 1].id); saveSeen(); }

/* ---------- data ---------- */
const COLS = 'id, author, body, created_at, reply_to, edited_at';
async function load() {
  let [msg, mem, st, dms] = await Promise.all([
    sb.from('chat_messages').select(COLS + ', room').eq('room', LEAGUE_ROOM).order('id', { ascending: false }).limit(150),
    sb.from('members').select('key, display_name, active').order('display_name'),
    sb.from('member_settings').select('incognito').eq('member_key', ME.key).maybeSingle(),
    sb.from('chat_messages').select(COLS + ', room').like('room', 'dm:%').order('id', { ascending: false }).limit(400),
  ]);
  EXTRAS = !msg.error;
  if (msg.error) msg = await sb.from('chat_messages').select('id, room, author, body, created_at').eq('room', LEAGUE_ROOM).order('id', { ascending: false }).limit(150);
  ALL = [...(msg.data || []), ...(EXTRAS ? dms.data || [] : [])].sort((a, b) => a.id - b.id); syncView();
  const act = (mem.data || []).filter((m) => m.active);
  NAMES = Object.fromEntries((mem.data || []).map((m) => [m.key, m.display_name]));
  MEMBERS = [ME.key, ...act.map((m) => m.key).filter((k) => k !== ME.key)];
  INCOG = !!st.data?.incognito;
  RXS = {};
  if (EXTRAS && ALL.length) {
    const r = await sb.from('chat_reactions').select('message_id, member_key, reaction').gte('message_id', ALL[0].id);
    if (r.error) EXTRAS = false;
    (r.data || []).forEach((x) => { (RXS[x.message_id] ??= {})[x.member_key] = x.reaction; });
  }
}
function setRx(mid, who, r) { if (r) (RXS[mid] ??= {})[who] = r; else if (RXS[mid]) { delete RXS[mid][who]; if (!Object.keys(RXS[mid]).length) delete RXS[mid]; } }
function listen() {
  msgChan = sb.channel('lc-msgs')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, ({ new: m }) => {
      if (byId(m.id) || !(m.room === LEAGUE_ROOM || m.room.startsWith('dm:'))) return;
      ALL.push(m); if (TYPING[m.author]) { clearTimeout(TYPING[m.author].timer); delete TYPING[m.author]; } syncView();
      if (open && m.room === VIEW && document.visibilityState === 'visible') markSeen();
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
  msgChan.subscribe();
  presChan = sb.channel('lc-online', { config: { presence: { key: ME.key } } })
    .on('presence', { event: 'sync' }, () => {
      ONLINE = Object.keys(presChan.presenceState()); redrawBits();
    })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const k = payload?.k; if (!k || k === ME.key) return;
      const room = payload.room || LEAGUE_ROOM;
      if (room !== LEAGUE_ROOM && room !== dmRoom(k)) return;  // someone else's DM: not ours to show
      clearTimeout(TYPING[k]?.timer); TYPING[k] = { room, timer: setTimeout(() => { delete TYPING[k]; redrawBits(); }, 4000) }; redrawBits();
    })
    .subscribe((s) => { if (s === 'SUBSCRIBED' && !INCOG) presChan.track({ at: Date.now() }); });
}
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
  ME = me; ONLINE = []; ALL = []; MSGS = []; RXS = {}; open = false; VIEW = LEAGUE_ROOM; loadSeen(); ACT = null; MODE = null; SELECT = null;
  if (!me) return render();
  IS_COMMISH = !!me.is_commish;
  await load(); render(); listen();
}

async function send() {
  const i = document.getElementById('lcIn'), v = i.value.trim(); if (!v) return;
  pop = false; document.getElementById('lcPop').hidden = true; root.querySelector('.lc-ib')?.classList.remove('open');
  if (MODE?.kind === 'edit') {
    const m = byId(MODE.id); i.value = '';
    if (!m || v === m.body) { MODE = null; redrawFoot(); return; }
    const was = { body: m.body, edited_at: m.edited_at };
    Object.assign(m, { body: v.slice(0, 1000), edited_at: new Date().toISOString() }); MODE = null; redrawLog(); redrawFoot();
    const { error } = await sb.from('chat_messages').update({ body: m.body, edited_at: m.edited_at }).eq('id', m.id);
    if (error) { Object.assign(m, was); redrawLog(); alert("That edit didn't save. Try again."); }
    return;
  }
  i.value = '';
  if (!isRoom(VIEW)) return;
  const row = { room: VIEW, body: v.slice(0, 1000) };
  if (MODE?.kind === 'reply' && byId(MODE.id)) row.reply_to = MODE.id;
  MODE = null; redrawFoot();
  const { data, error } = await sb.from('chat_messages').insert(row).select(EXTRAS ? COLS + ', room' : 'id, room, author, body, created_at').single();
  if (error) { const j = document.getElementById('lcIn'); if (j) j.value = v; alert("That message didn't send. Check your connection and try again."); return; }
  if (!byId(data.id)) { ALL.push({ room: row.room, ...data }); syncView(); }
  markSeen(); redrawLog(); scrollDown(true); document.getElementById('lcIn')?.focus();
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
let press = null, lastTap = { id: null, t: 0 };
root.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.lc-b'); if (!b || e.target.closest('a') || SELECT) return;
  const id = b.dataset.mid, x = e.clientX, y = e.clientY;
  press = { id, x, y, timer: setTimeout(() => { press.fired = true; openSheet(id); }, 480) };
});
const endPress = () => { if (press) clearTimeout(press.timer); };
root.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; } });
root.addEventListener('pointercancel', () => { endPress(); press = null; });
root.addEventListener('pointerup', (e) => {
  if (!press) return; endPress();
  const p = press; press = null; if (p.fired) return;
  if (e.pointerType === 'mouse') return; // mouse uses dblclick
  const now = Date.now();
  if (lastTap.id === p.id && now - lastTap.t < 320) { lastTap = { id: null, t: 0 }; openSheet(p.id); }
  else lastTap = { id: p.id, t: now };
});
root.addEventListener('dblclick', (e) => { const b = e.target.closest('.lc-b'); if (!b || e.target.closest('a')) return; e.preventDefault(); window.getSelection()?.removeAllRanges(); openSheet(b.dataset.mid); });
root.addEventListener('contextmenu', (e) => { const b = e.target.closest('.lc-b'); if (!b) return; e.preventDefault(); if (!ACT) openSheet(b.dataset.mid); });

/* ---------- events ---------- */
root.addEventListener('submit', (e) => { e.preventDefault(); send(); });
root.addEventListener('input', (e) => {
  if (e.target.id !== 'lcIn' || INCOG || !presChan || MODE?.kind === 'edit') return;
  if (Date.now() - typingSent > 2500) { typingSent = Date.now(); presChan.send({ type: 'broadcast', event: 'typing', payload: { k: ME.key, room: VIEW } }); }
});
root.addEventListener('click', async (e) => {
  // picking messages to delete
  if (SELECT) { const row = e.target.closest('[data-row]'); if (row && canDelete(byId(row.dataset.row))) { const id = row.dataset.row; SELECT.has(id) ? SELECT.delete(id) : SELECT.add(id); redrawLog(); redrawFoot(); return; } }
  if (menuOpen && !e.target.closest('.lc-menu, [data-lc=menu]')) { menuOpen = false; redrawBits(); }
  const t = e.target.closest('[data-lc]'); if (!t) return;
  const a = t.dataset.lc, cur = ACT && byId(ACT);
  if (a === 'toggle') { open = !open; whoOpen = false; menuOpen = false; pop = false; ACT = null; SELECT = null; if (open) markSeen(); render(); if (open && matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus(); }
  else if (a === 'who') { whoOpen = !whoOpen; menuOpen = false; redrawBits(); }
  else if (a === 'menu') { menuOpen = !menuOpen; redrawBits(); }
  else if (a === 'view' || a === 'pick' || a === 'dmto') {
    VIEW = a === 'pick' ? 'pick' : a === 'dmto' ? dmRoom(t.dataset.k) : t.dataset.v;
    menuOpen = false; whoOpen = false; MODE = null; SELECT = null; ACT = null; pop = false; syncView(); markSeen(); render();
    if (isRoom(VIEW) && matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus();
  }
  else if (a === 'pop') { pop = !pop; document.getElementById('lcPop').hidden = !pop; t.classList.toggle('open', pop); }
  else if (a === 'emo') { const i = document.getElementById('lcIn'); i.value += t.dataset.e; i.focus(); }
  else if (a === 'incog') {
    INCOG = !INCOG; menuOpen = false; redrawBits();
    await sb.from('member_settings').update({ incognito: INCOG }).eq('member_key', ME.key);
    if (presChan) { if (INCOG) presChan.untrack(); else presChan.track({ at: Date.now() }); }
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
  else if (a === 'edit' && cur) { MODE = { kind: 'edit', id: cur.id }; closeSheet(); redrawFoot(); const i = document.getElementById('lcIn'); i.value = cur.body || ''; i.focus(); }
  else if (a === 'unmode') { const wasEdit = MODE?.kind === 'edit'; MODE = null; redrawFoot(); if (wasEdit) document.getElementById('lcIn').value = ''; }
  else if (a === 'copy' && cur) { try { await navigator.clipboard.writeText(cur.body || ''); } catch {} closeSheet(); }
  else if (a === 'delone' && cur) { if (confirm("Delete this message for everyone? This can't be undone.")) { await deleteIds([cur.id]); } closeSheet(); }
  else if (a === 'goto') {
    const el = root.querySelector(`.lc-b[data-mid="${t.dataset.id}"]`);
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash'); el.offsetWidth; el.classList.add('flash'); }
  }
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !open) return;
  if (ACT) closeSheet(); else if (menuOpen) { menuOpen = false; redrawBits(); } else if (SELECT) { SELECT = null; render(); } else if (MODE) { MODE = null; redrawFoot(); } else { open = false; render(); }
});
document.addEventListener('visibilitychange', () => { if (open && document.visibilityState === 'visible') { markSeen(); redrawBits(); } });
// the site menu panel covers the corner button while it's open
new MutationObserver(() => root.classList.toggle('lc-hide', !!document.getElementById('s4-hdr')?.classList.contains('s4-open')))
  .observe(document.getElementById('s4-hdr') || document.body, { attributes: true, attributeFilter: ['class'] });
addEventListener('s4-auth', () => start().catch(() => {}));
start().catch(() => {});
