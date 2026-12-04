// Live chat: the corner button + panel on every page, members only.
// Messages: public.chat_messages (room 'league'), live through Supabase Realtime.
// Who's online: a Realtime presence channel; incognito members (member_settings.incognito)
// don't announce themselves, so they look offline. Typing dots: broadcast on the same channel.
import { sb, currentMember } from './supabase.js';

const root = document.getElementById('lc');
const base = root.dataset.base;
const ROOM = 'league';
const SEEN_KEY = 'lc-seen';
const I = {
  chat: '<svg viewBox="-1 -1 52.8 45.7" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linejoin="round"><path d="M25.41 1.22c-13.36 0-24.19 8.81-24.19 19.68 0 4.29 1.69 8.25 4.55 11.48l-3.94 7.88c-.6 1.37.83 2.75 2.18 2.1l8.77-4.67c3.68 1.84 8 2.9 12.63 2.9 13.36 0 24.19-8.81 24.19-19.68S38.77 1.22 25.41 1.22Z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.2 14.2a4.6 4.6 0 0 0 7.6 0"/><circle cx="9" cy="9.8" r=".6" fill="currentColor"/><circle cx="15" cy="9.8" r=".6" fill="currentColor"/></svg>',
  ghost: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a8 8 0 0 0-8 8v11.5l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2 2.7 2V10a8 8 0 0 0-8-8zm-3 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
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

let ME = null, NAMES = {}, MEMBERS = [], MSGS = [], ONLINE = [], TYPING = {}, INCOG = false, IS_COMMISH = false;
let open = false, whoOpen = false, pop = false, msgChan = null, presChan = null, typingSent = 0;
const seen = () => { try { return +localStorage.getItem(SEEN_KEY) || 0; } catch { return 0; } };
const setSeen = (id) => { try { localStorage.setItem(SEEN_KEY, String(id)); } catch {} };
const unread = () => { const s = seen(); return MSGS.filter((m) => m.id > s && m.author !== ME.key).length; };
const others = () => ONLINE.filter((k) => k !== ME.key);

/* ---------- drawing ---------- */
function fab() {
  const o = others(), n = unread();
  return `<button class="lc-fab ${open ? 'open' : ''}" data-lc="toggle" aria-label="${open ? 'Close live chat' : `Open live chat${o.length ? `, ${o.length} online` : ''}${n ? `, ${n} unread` : ''}`}">${I.chat}
    ${!open && n ? `<b>${n > 99 ? '99+' : n}</b>` : ''}${!open && o.length ? `<i class="lc-on"></i><em class="lc-tip">${o.length} online</em>` : ''}</button>`;
}
function msgHtml(m, prev) {
  const mine = m.author === ME.key, same = prev && prev.author === m.author && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3 && dayLabel(prev.created_at) === dayLabel(m.created_at);
  const day = !prev || dayLabel(prev.created_at) !== dayLabel(m.created_at) ? `<div class="lc-day">${dayLabel(m.created_at)}</div>` : '';
  const del = mine || IS_COMMISH ? `<button class="lc-del" data-lc="del" data-id="${m.id}" aria-label="Delete message" title="Delete">${I.x}</button>` : '';
  const body = `<p>${linkify(m.body || '')}</p>`;
  if (mine) return `${day}<div class="lc-me ${same ? 'same' : ''}" data-mid="${m.id}">${del}${body}<small>${tm(m.created_at)}</small></div>`;
  return `${day}<div class="lc-o ${same ? 'same' : ''}" data-mid="${m.id}">${same ? '<span class="lc-sp"></span>' : face(m.author)}<div>${same ? '' : `<span class="lc-n">${esc(nm(m.author))} <small>${tm(m.created_at)}</small></span>`}<div class="lc-row">${body}${del}</div></div></div>`;
}
function logHtml() {
  if (!MSGS.length) return '<div class="lc-empty">No messages yet. Say something to the league.</div>';
  return MSGS.map((m, i) => msgHtml(m, MSGS[i - 1])).join('');
}
function typingHtml() {
  const t = Object.keys(TYPING).filter((k) => k !== ME.key);
  return t.length ? `<div class="lc-typing">${face(t[0])}<span><i></i><i></i><i></i></span><small>${t.length === 1 ? esc(nm(t[0])) : t.length + ' guys'} typing</small></div>` : '';
}
function hereHtml() {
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
  return `<div class="lc-who ${whoOpen ? 'open' : ''}"><div>${on.map((k) => `<span class="live">${face(k)}<small>${k === ME.key ? 'You' : esc(nm(k))}</small></span>`).join('')}</div>
    <p class="lc-off">${on.length <= 1 && !others().length ? "Nobody else is on right now." : `${off} other${off === 1 ? '' : 's'} offline.`}</p>
    <p class="lc-inc">${I.ghost}<span>${INCOG ? "You're incognito, so you look offline." : 'Incognito hides you from the online list.'}</span><button data-lc="incog">${INCOG ? 'Go visible' : 'Go incognito'}</button></p></div>`;
}
function headHtml() {
  const on = [...(INCOG ? [] : [ME.key]), ...others()];
  return `<span class="lc-t">Live chat</span><button class="lc-onl" data-lc="who" aria-expanded="${whoOpen}">${on.slice(0, 4).map((k) => `<span class="lc-f">${face(k)}</span>`).join('')}<em>${on.length} online</em></button>
    ${INCOG ? `<span class="lc-ghost" title="You're incognito">${I.ghost}</span>` : ''}<button class="lc-x" data-lc="toggle" aria-label="Close live chat">${I.x}</button>`;
}
function render() {
  if (!ME) { root.innerHTML = ''; root.hidden = true; return; }
  root.hidden = false;
  if (!open) { root.innerHTML = fab(); return; }
  const keep = document.getElementById('lcIn')?.value || '';
  root.innerHTML = `<div class="lc-p" role="dialog" aria-label="Live chat">
    <div class="lc-h" id="lcH">${headHtml()}</div><div id="lcWho">${whoHtml()}</div>
    <div class="lc-log" id="lcLog">${logHtml()}</div><div id="lcTyping">${typingHtml()}</div>
    <div class="lc-pop" id="lcPop" ${pop ? '' : 'hidden'}><div class="lc-emo">${EMOJI.map((e) => `<button data-lc="emo" data-e="${e}">${e}</button>`).join('')}</div></div>
    <div id="lcHere">${hereHtml()}</div>
    <form class="lc-in" id="lcForm"><button type="button" class="lc-ib ${pop ? 'open' : ''}" data-lc="pop" aria-label="Emoji">${I.smile}</button>
      <input id="lcIn" placeholder="Message the league…" autocomplete="off" maxlength="1000" enterkeyhint="send"><button class="lc-send" aria-label="Send">${I.send}</button></form></div>${fab()}`;
  const i = document.getElementById('lcIn'); i.value = keep;
  scrollDown(true);
}
// small redraws that don't touch the message box (so typing isn't interrupted)
function redrawBits() {
  if (!ME) return;
  if (!open) { root.innerHTML = fab(); return; }
  const set = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; };
  set('lcH', headHtml()); set('lcWho', whoHtml()); set('lcHere', hereHtml()); set('lcTyping', typingHtml());
  root.querySelector('.lc-fab')?.replaceWith(Object.assign(document.createElement('div'), { innerHTML: fab() }).firstElementChild);
}
function redrawLog() {
  const log = document.getElementById('lcLog'); if (!log) return redrawBits();
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  log.innerHTML = logHtml(); if (atBottom) scrollDown(true);
}
function scrollDown(force) { const l = document.getElementById('lcLog'); if (l && force) l.scrollTop = l.scrollHeight; }
function markSeen() { if (MSGS.length) setSeen(Math.max(seen(), MSGS[MSGS.length - 1].id)); }

/* ---------- data ---------- */
async function load() {
  const [msg, mem, st] = await Promise.all([
    sb.from('chat_messages').select('id, author, body, created_at').eq('room', ROOM).order('id', { ascending: false }).limit(150),
    sb.from('members').select('key, display_name, active').order('display_name'),
    sb.from('member_settings').select('incognito').eq('member_key', ME.key).maybeSingle(),
  ]);
  MSGS = (msg.data || []).reverse();
  const act = (mem.data || []).filter((m) => m.active);
  NAMES = Object.fromEntries((mem.data || []).map((m) => [m.key, m.display_name]));
  MEMBERS = [ME.key, ...act.map((m) => m.key).filter((k) => k !== ME.key)];
  INCOG = !!st.data?.incognito;
}
function listen() {
  msgChan = sb.channel('lc-msgs')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room=eq.${ROOM}` }, ({ new: m }) => {
      if (MSGS.some((x) => String(x.id) === String(m.id))) return;
      MSGS.push(m); MSGS = MSGS.slice(-300); delete TYPING[m.author];
      if (open && document.visibilityState === 'visible') markSeen();
      if (open) { redrawLog(); redrawBits(); } else redrawBits();
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, ({ old }) => {
      if (!MSGS.some((x) => String(x.id) === String(old.id))) return;
      MSGS = MSGS.filter((x) => String(x.id) !== String(old.id)); if (open) redrawLog(); else redrawBits();
    })
    .subscribe();
  presChan = sb.channel('lc-online', { config: { presence: { key: ME.key } } })
    .on('presence', { event: 'sync' }, () => {
      ONLINE = Object.keys(presChan.presenceState()); redrawBits();
    })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      const k = payload?.k; if (!k || k === ME.key) return;
      clearTimeout(TYPING[k]); TYPING[k] = setTimeout(() => { delete TYPING[k]; redrawBits(); }, 4000); redrawBits();
    })
    .subscribe((s) => { if (s === 'SUBSCRIBED' && !INCOG) presChan.track({ at: Date.now() }); });
}
async function start() {
  const { data } = await sb.auth.getSession();
  const me = data.session ? await currentMember() : null;
  if (msgChan) { sb.removeChannel(msgChan); msgChan = null; }
  if (presChan) { sb.removeChannel(presChan); presChan = null; }
  ME = me; ONLINE = []; MSGS = []; open = false;
  if (!me) return render();
  IS_COMMISH = !!me.is_commish;
  await load(); render(); listen();
}

async function send() {
  const i = document.getElementById('lcIn'), v = i.value.trim(); if (!v) return;
  i.value = ''; pop = false; document.getElementById('lcPop').hidden = true; root.querySelector('.lc-ib')?.classList.remove('open');
  const { data, error } = await sb.from('chat_messages').insert({ room: ROOM, body: v.slice(0, 1000) }).select('id, author, body, created_at').single();
  if (error) { i.value = v; alert("That message didn't send. Check your connection and try again."); return; }
  if (!MSGS.some((x) => String(x.id) === String(data.id))) MSGS.push(data);
  markSeen(); redrawLog(); scrollDown(true); i.focus();
}

/* ---------- events ---------- */
root.addEventListener('submit', (e) => { e.preventDefault(); send(); });
root.addEventListener('input', (e) => {
  if (e.target.id !== 'lcIn' || INCOG || !presChan) return;
  if (Date.now() - typingSent > 2500) { typingSent = Date.now(); presChan.send({ type: 'broadcast', event: 'typing', payload: { k: ME.key } }); }
});
root.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-lc]'); if (!t) return;
  const a = t.dataset.lc;
  if (a === 'toggle') { open = !open; whoOpen = false; pop = false; if (open) markSeen(); render(); if (open && matchMedia('(hover:hover)').matches) document.getElementById('lcIn')?.focus(); }
  else if (a === 'who') { whoOpen = !whoOpen; redrawBits(); }
  else if (a === 'pop') { pop = !pop; document.getElementById('lcPop').hidden = !pop; t.classList.toggle('open', pop); }
  else if (a === 'emo') { const i = document.getElementById('lcIn'); i.value += t.dataset.e; i.focus(); }
  else if (a === 'del') {
    if (!confirm('Delete this message?')) return;
    const id = t.dataset.id; const { error } = await sb.from('chat_messages').delete().eq('id', id);
    if (error) { alert("Couldn't delete that message. Try again."); return; }
    MSGS = MSGS.filter((x) => String(x.id) !== String(id)); redrawLog();
  } else if (a === 'incog') {
    INCOG = !INCOG; redrawBits();
    await sb.from('member_settings').update({ incognito: INCOG }).eq('member_key', ME.key);
    if (presChan) { if (INCOG) presChan.untrack(); else presChan.track({ at: Date.now() }); }
  }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; render(); } });
document.addEventListener('visibilitychange', () => { if (open && document.visibilityState === 'visible') { markSeen(); redrawBits(); } });
// the site menu panel covers the corner button while it's open
new MutationObserver(() => root.classList.toggle('lc-hide', !!document.getElementById('s4-hdr')?.classList.contains('s4-open')))
  .observe(document.getElementById('s4-hdr') || document.body, { attributes: true, attributeFilter: ['class'] });
addEventListener('s4-auth', () => start().catch(() => {}));
start().catch(() => {});
