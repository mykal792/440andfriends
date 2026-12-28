// Settings > Commissioner > Inbox (owner, Dec 2026; migration 066). Two kinds of mail:
//   Updates   the weekly update Claude drafts on Tuesday morning. Read it, fix words and pictures right on the page
//             (Edit page + Add picture, updates/page-edit.js), then Send back to Claude with notes (it redoes it and drops the new version here) or Publish (it
//             goes on Updates as the week's update and the league is notified, like the .html upload).
//   Press     Claude's picks for the week's press conference (press_plans, migration 085): who, why, and a button to /podium/ Setup,
//             where he changes and sends them.
//   Messages  from the footer's mail icon (ContactCommish.astro): name, return email, message. Answer by email.
// Claude's key: Claude reaches the inbox with a key made here (only its hash is saved). Paste the key into the Claude
// environment's secrets as INBOX_BOT_KEY. The key can drop drafts and read the ones sent back, nothing else.
import { sb, currentMember } from './supabase.js';
import { I_MARK } from './info-mark.js';
import { slotsOf, savePolls } from './updates/inline-polls.js';
import { pageEditor, uploadPicture, isPicture, PIC_ICON } from './updates/page-edit.js';
import { DATA_URL } from '../data/pages.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
const firstImg = (html) => (html.match(/<img[^>]+src="(https?:[^"]+)"/i) || [])[1] || null;
const base = () => document.getElementById('st')?.dataset.base || '';
const BACK = '<svg viewBox="0 0 9.3 15.6" aria-hidden="true"><path d="M 2.21,7.18 L 7.79,2.62 Q 8.80,1.80 8.80,3.10 L 8.80,12.90 Q 8.80,14.20 7.79,13.38 L 2.21,8.82 Q 1.20,8.00 2.21,7.18 Z" fill="currentColor"/></svg>';
const STATUS = { review: ['Ready to read', 'm'], changes: ['With Claude', 'g'], published: ['Published', 'k'] };

const X = { card: null, fold: null, body: null, drafts: [], msgs: [], plans: [], plan: null, open: null, openMsg: null, cfg: false, box: 'all', edit: false, dirty: false, ask: null, key: null, keyAt: null, err: '', att: [] };

// a Shelf lab request (migration 068): the item, what he wrote, and the picture he linked
const okUrl = (u) => /^https?:\/\/\S+$/i.test(u || '');
function shelfBody(m) {
  return `<p class="ib-item"><small>Item</small>${esc(m.item || '')}</p>
    ${m.body ? `<p class="ib-body">${esc(m.body)}</p>` : ''}
    ${okUrl(m.image_url) ? `<a class="ib-pic" href="${esc(m.image_url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(m.image_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"><span>${esc(m.image_url)}</span></a>` : ''}
    ${doneBox(m)}`;
}
// "Added it" (migration 069): once the piece is in the kit, pick it and the member gets a bell notice + the pop-up on his shelf
let KITS = null;
const kitItems = () => KITS || (KITS = fetch(DATA_URL + 'shelf-kit/kit.json', { cache: 'no-cache' }).then((r) => r.json())
  .then((k) => (k.items || []).filter((it) => !it.of && it.cat !== 'trophy' && it.cat !== 'medal' && !it.who).map((it) => ({ id: it.id, name: it.name || it.id }))).catch(() => { KITS = null; return []; }));
function doneBox(m) {
  if (!m.member_key) return '';
  if (m.done_item) return `<div class="ib-note k ib-done"><b>Added to the kit</b><p>${esc(m.done_name || m.done_item)} · ${esc(m.name)} was told ${when(m.done_at)}${m.seen_at ? ' and has seen it' : ''}.</p>
    <div class="cm-btns"><button type="button" class="cm-btn sm" data-sundo="${m.id}">${X.ask === 'u' + m.id ? 'Tap again to take it back' : 'Take it back'}</button></div></div>`;
  kitItems().then((list) => { const dl = document.getElementById('ibKitL'); if (dl && !dl.children.length) dl.innerHTML = list.map((it) => `<option value="${esc(it.name)}"></option>`).join(''); });
  return `<form class="ib-note g ib-done" id="ibDoneF" data-id="${m.id}"><b>Made it?</b><p>Once the piece is in the kit, pick it here. ${esc(m.name)} gets a bell notice and a pop-up on his shelf to put it up.</p>
    <input name="item" list="ibKitL" autocomplete="off" placeholder="Start typing the piece's name" required><datalist id="ibKitL"></datalist>
    <p class="cm-msg"></p><div class="cm-btns"><button type="submit" class="cm-btn dark sm">Added it · tell ${esc(m.name.split(' ')[0])}</button></div></form>`;
}

// how far down the pinned site header reaches, so the edit bar sticks right under it (Add picture + Save stay in reach)
function setPin() {
  let y = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0);
  const pr = document.querySelector('.s4-pills-stick');
  if (pr?.offsetParent) y = Math.max(y, (parseFloat(getComputedStyle(pr).top) || 0) + pr.offsetHeight);
  X.card.style.setProperty('--ib-pin', Math.round(y) + 'px');
}

export function drawInbox(card, fold, body) {
  X.card = card; X.fold = fold; X.body = body;
  if (!card.dataset.wired) {
    card.dataset.wired = '1';
    card.addEventListener('click', onClick);
    card.addEventListener('submit', onSubmit);
    // pictures for the notes: the Attach button, or paste / drop one on the notes box
    card.addEventListener('change', (e) => { if (e.target.id === 'ibAttF') { const f = [...e.target.files]; e.target.value = ''; attach(f); } });
    card.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (e.target.id === 'ibNotes' && f.some(isPicture)) { e.preventDefault(); attach(f); } });
    card.addEventListener('dragover', (e) => { if (e.target.closest('#ibBackF') && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    card.addEventListener('drop', (e) => { if (e.target.closest('#ibBackF') && e.dataTransfer.files.length) { e.preventDefault(); attach(e.dataTransfer.files); } });
    addEventListener('resize', setPin); addEventListener('scroll', setPin, { passive: true });
  }
  return loadInbox();
}

export async function loadInbox() {
  const [d, m, k, st, pp] = await Promise.all([
    sb.from('update_drafts').select('id,created_at,updated_at,season,week,title,status,notes,reply,version,read_at,post_id,published_at').order('updated_at', { ascending: false }).limit(30),
    sb.from('inbox_messages').select('*').order('created_at', { ascending: false }).limit(100),
    sb.rpc('inbox_bot_info'),
    sb.from('update_style').select('notes,updated_at,updated_by').maybeSingle(),
    sb.from('press_plans').select('id,updated_at,week,picks,reply,status,notes,version,read_at,pair,sent').order('updated_at', { ascending: false }).limit(12),
  ]);
  X.style = st.error ? null : (st.data || { notes: '', updated_at: null, updated_by: null });
  X.err = d.error || m.error ? (/relation|does not exist|schema cache/i.test((d.error || m.error).message) ? 'Run database update #66 first.' : (d.error || m.error).message) : '';
  HTML_ID = null;
  X.drafts = d.data || []; X.msgs = m.data || []; X.plans = pp.data || []; X.keyAt = k.data || null;
  draw();
}

const short = (ts) => { const d = new Date(ts), now = new Date(), o = { timeZone: 'America/New_York' };
  return d.toLocaleDateString('en-US', o) === now.toLocaleDateString('en-US', o) ? d.toLocaleTimeString('en-US', { ...o, hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { ...o, month: 'short', day: 'numeric' }); };
const wide = () => (X.card?.clientWidth || 0) >= 820;
const unread = () => X.drafts.filter((d) => d.status === 'review' && !d.read_at).length + X.msgs.filter((m) => !m.read_at).length + X.plans.filter(planNew).length;
const planNew = (p) => p.status === 'review' && !p.read_at;

function draw() {
  const n = unread();
  X.card.dataset.n = n;
  if (X.open && !X.drafts.some((d) => d.id === X.open)) X.open = null;
  const sel = X.open ? 'd' : X.openMsg ? 'm' : X.plan ? 'p' : X.cfg ? 'c' : '';
  const pane = X.open ? draftView(X.drafts.find((d) => d.id === X.open)) : X.openMsg ? msgView(X.msgs.find((m) => m.id === X.openMsg)) : X.plan ? planView(X.plans.find((p) => p.id === X.plan)) : X.cfg ? cfgView() : emptyView();
  const inner = X.err ? `<p class="cm-no">${esc(X.err)}</p>` : `<div class="ib-mail${sel ? ' sel' : ''}"><div class="ib-side">${listView()}</div><div class="ib-pane">${pane}</div></div>`;
  X.card.innerHTML = X.fold('inbox', 'Inbox', `<span>${n ? `${n} new` : 'Updates + messages'}</span>`) + X.body('inbox', inner);
  setPin();
  if (X.open) mountFrame();
}

// one list like an email inbox: newest first, weekly updates (from Claude) and messages mixed; All | Updates | Messages
function listView() {
  const rows = [
    ...X.drafts.map((d) => ({ t: 'd', at: d.updated_at, d })),
    ...X.plans.map((p) => ({ t: 'p', at: p.updated_at, p })),
    ...X.msgs.map((m) => ({ t: 'm', at: m.created_at, m })),
  ].filter((r) => X.box === 'all' || (X.box === 'up') === (r.t !== 'm')).sort((a, b) => (a.at < b.at ? 1 : -1));
  const nU = X.drafts.filter((d) => d.status === 'review' && !d.read_at).length + X.plans.filter(planNew).length, nM = X.msgs.filter((m) => !m.read_at).length;
  const seg = [['all', 'All', nU + nM], ['up', 'Updates', nU], ['msg', 'Messages', nM]];
  const i = seg.findIndex((x) => x[0] === X.box);
  const list = rows.map((r) => {
    if (r.t === 'd') {
      const d = r.d, [label, tone] = STATUS[d.status] || STATUS.review, fresh = d.status === 'review' && !d.read_at;
      return `<button type="button" class="ib-r${fresh ? ' new' : ''}${X.open === d.id ? ' on' : ''}" data-draft="${d.id}">
        <span class="ib-dot" aria-hidden="true"></span><span class="ib-fr">Claude</span><span class="ib-wh">${short(d.updated_at)}</span>
        <span class="ib-sj">${esc(d.title)}${d.version > 1 ? ` <i>v${d.version}</i>` : ''}</span><span class="ib-st ${tone}">${label}</span>
        <span class="ib-pv">${esc(d.reply || 'The week\'s update, ready for you to read.')}</span></button>`;
    }
    if (r.t === 'p') {
      const p = r.p, [label, tone] = p.status === 'sent' ? ['Sent', 'k'] : STATUS[p.status];
      return `<button type="button" class="ib-r${planNew(p) ? ' new' : ''}${X.plan === p.id ? ' on' : ''}" data-plan="${p.id}">
        <span class="ib-dot" aria-hidden="true"></span><span class="ib-fr">Claude</span><span class="ib-wh">${short(p.updated_at)}</span>
        <span class="ib-sj">Who's up in the Press Room${p.version > 1 ? ` <i>v${p.version}</i>` : ''}</span><span class="ib-st ${tone}">${label}</span>
        <span class="ib-pv">${esc(p.picks.map((c) => manName(c.key)).join(', '))}</span></button>`;
    }
    const m = r.m;
    return `<button type="button" class="ib-r${m.read_at ? '' : ' new'}${X.openMsg === m.id ? ' on' : ''}" data-msg="${m.id}">
      <span class="ib-dot" aria-hidden="true"></span><span class="ib-fr">${esc(m.name)}</span><span class="ib-wh">${short(m.created_at)}</span>
      <span class="ib-sj">${m.kind === 'shelf' ? 'Shelf request: ' + esc(m.item || '') : 'Message'}</span><span class="ib-st ${m.kind === 'shelf' && m.done_item ? 'k' : 'w'}">${m.kind === 'shelf' ? (m.done_item ? 'Added' : 'Shelf') : m.member_key ? 'Member' : 'Visitor'}</span>
      <span class="ib-pv">${esc((m.kind === 'shelf' ? m.body || m.image_url || '' : m.body).slice(0, 160))}</span></button>`;
  }).join('');
  const none = X.box === 'msg' ? 'No messages. The mail icon at the bottom of every page sends them here.'
    : X.box === 'up' ? "No updates yet. Claude drops the week's update here on Tuesday morning." : 'Nothing here yet.';
  return `<div class="ib-seg" style="--i:${i}" role="tablist" aria-label="Show">${seg.map(([k, l, c]) =>
      `<button type="button" role="tab" data-box="${k}" aria-selected="${k === X.box}">${l}${c ? ` <b>${c}</b>` : ''}</button>`).join('')}</div>
    <div class="ib-rows">${list || `<p class="ib-none">${none}</p>`}</div>
    <button type="button" class="ib-cfg${X.cfg ? ' on' : ''}" data-cfg><span>Claude's notes + key</span>${X.keyAt ? '' : '<b>Set up</b>'}</button>`;
}

const backBtn = () => `<button type="button" class="ib-back" data-back>${BACK}<span>Inbox</span></button>`;
function emptyView() {
  const n = unread();
  return `<div class="ib-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="12" width="36" height="26" rx="5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8 15l16 12 16-12" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>
    <p>${n ? `${n} new. Pick one on the left to read it.` : 'Pick something on the left to read it.'}</p></div>`;
}
function msgView(m) {
  if (!m) { X.openMsg = null; return emptyView(); }
  return `<div class="ib-mv"><div class="ib-dh">${backBtn()}</div>
    <h3 class="ib-title">${esc(m.name)}</h3>
    <p class="ib-meta">${esc(m.email)} · ${when(m.created_at)}</p>
    ${m.kind === 'shelf' ? shelfBody(m) : `<p class="ib-body">${esc(m.body)}</p>`}
    <p class="ib-from">${m.kind === 'shelf' ? 'Sent from the Shelf lab' : m.member_key ? 'Sent by a league member, signed in' : 'Sent from outside the league'}${m.page ? ` · from ${esc(m.page)}` : ''}</p>
    <div class="cm-btns"><a class="cm-btn dark" href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(m.kind === 'shelf' ? 'Re: your shelf request (' + m.item + ')' : 'Re: your message to 440 & Friends')}">Reply by email</a>
    <button type="button" class="cm-btn" data-unread="${m.id}">Mark unread</button>
    <button type="button" class="cm-btn" data-mdel="${m.id}">${X.ask === 'm' + m.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`;
}
const manName = (k) => (window.S4_PROFILE_NAMES?.[k] || k).toLowerCase().replace(/^./, (c) => c.toUpperCase());
function planView(p) {
  if (!p) { X.plan = null; return emptyView(); }
  return `<div class="ib-mv"><div class="ib-dh">${backBtn()}</div>
    <h3 class="ib-title">Who's up in the Press Room</h3><p class="ib-meta">From Claude · After Week ${p.week} · ${when(p.updated_at)}</p>
    ${p.reply ? `<div class="ib-note"><b>From Claude</b><p>${esc(p.reply)}</p></div>` : ''}
    <ol class="ib-men">${p.picks.map((c) => `<li><b>${esc(manName(c.key))}</b><p>${esc(c.why)}</p><p class="ib-sm">${c.questions.length} question${c.questions.length === 1 ? '' : 's'} on ${esc(c.topic)}</p></li>`).join('')}</ol>
    ${p.status === 'changes' ? `<div class="ib-note g"><b>Your notes</b><p>${esc(p.notes)}</p><p class="ib-sm">Claude has these. The new questions land here.</p></div>` : ''}
    ${p.sent.length ? `<div class="ib-note k"><b>Sent</b><p>${esc(p.sent.map((x) => manName(x.to)).join(' and '))} ${p.sent.length > 1 ? 'have their' : 'has his'} questions.</p></div>` : ''}
    <div class="cm-btns"><a class="cm-btn dark" href="${base()}/podium/?setup">${p.status === 'review' ? p.pair ? 'See the questions for both' : 'Pick one and see the questions' : 'Open Setup'}</a></div></div>`;
}
function cfgView() {
  return `<div class="ib-cv"><div class="ib-dh">${backBtn()}</div>${styleBox()}${keyBox()}</div>`;
}

// what Claude has learned about his style (migration 067): Claude adds to it after each published update; he can edit it
function styleBox() {
  if (!X.style) return '';
  const st = X.style;
  return `<form class="ib-style" id="ibStyleF"><div class="ib-kh"><h3 class="ib-h">What Claude has learned</h3>
    <button type="button" class="ib" aria-expanded="false" aria-controls="ibStyleI" aria-label="About what Claude has learned">${I_MARK}</button></div>
    <div class="ib-box" id="ibStyleI" hidden><p>Claude reads these notes before every update. After you publish one, it compares its draft with what you published and your notes, and writes down what it learned: words you cut, jokes that landed, sections you moved.</p>
    <p>Change or delete anything here. Claude goes by what you leave.</p></div>
    <textarea name="notes" rows="6" placeholder="Nothing yet. Claude starts adding notes after your first published update.">${esc(st.notes || '')}</textarea>
    <p class="ib-kn">${st.updated_at ? `Last changed ${when(st.updated_at)} by ${st.updated_by === 'claude' ? 'Claude' : 'you'}.` : ''}</p>
    <p class="cm-msg"></p>
    <div class="cm-btns"><button type="submit" class="cm-btn sm">Save notes</button></div></form>`;
}

function keyBox() {
  return `<div class="ib-key"><div class="ib-kh"><h3 class="ib-h">Claude's key</h3>
    <button type="button" class="ib" aria-expanded="false" aria-controls="ibKeyI" aria-label="About Claude's key">${I_MARK}</button></div>
    <div class="ib-box" id="ibKeyI" hidden><p>Claude uses this key to drop the weekly update here and to pick up the ones you send back. It can't publish anything or read your messages.</p>
    <p>Make a key, copy it, and paste it into your Claude environment's secrets as <b>INBOX_BOT_KEY</b>. It only shows once. Making a new one turns the old one off.</p></div>
    ${X.key ? `<div class="ib-kv"><code>${esc(X.key)}</code><button type="button" class="cm-btn dark sm" data-kcopy>Copy</button></div><p class="ib-kn">Paste it into your environment's secrets as INBOX_BOT_KEY. It won't show again.</p>`
      : `<p class="ib-kn">${X.keyAt ? `Key made ${when(X.keyAt)}.` : 'No key yet, so Claude can\'t reach the inbox.'}</p>`}
    <div class="cm-btns"><button type="button" class="cm-btn sm" data-knew>${X.ask === 'key' ? 'Tap again: the old key stops working' : X.keyAt ? 'Make a new key' : 'Make a key'}</button></div></div>`;
}

// Pictures attached to the notes ("swap the plate for this one"): uploaded, then listed under his words as name + link,
// inside the notes text itself, so Claude gets them with the notes and can put the link straight on the page.
const ATT_HEAD = 'Attached pictures (Claude: use these links on the page):';
function splitNotes(notes) {
  const [text, list] = String(notes || '').split(ATT_HEAD);
  return { text: text.trim(), att: (list || '').split('\n').map((l) => l.match(/^- (.*): (https:\/\/\S+)$/)).filter(Boolean).map((m) => ({ name: m[1], url: m[2] })) };
}
const joinNotes = (text, att) => text + (att.length ? `\n\n${ATT_HEAD}\n${att.map((a) => `- ${a.name}: ${a.url}`).join('\n')}` : '');
const chip = (a, i) => `<span class="ib-att${a.url ? '' : ' wait'}"><img src="${esc(a.url || a.src)}" alt=""><span>${a.url ? esc(a.name) : 'Uploading…'}</span>${i === undefined ? '' : `<button type="button" data-unatt="${i}" aria-label="Take ${esc(a.name)} off"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`}</span>`;
const drawAtts = () => { const b = document.getElementById('ibAtts'); if (b) b.innerHTML = X.att.map((a, i) => chip(a, i)).join(''); };
const noteMsg = (t) => { const m = X.card.querySelector('#ibBackF .cm-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!t); } };
async function attach(files) {
  const pics = [...files].filter(isPicture), list = X.att; noteMsg(pics.length ? '' : 'Pick a picture: a photo, PNG, GIF or SVG.');
  await Promise.all(pics.map(async (f) => {
    const a = { name: f.name.replace(/\s+/g, ' ').trim() || 'picture', src: URL.createObjectURL(f), url: null };
    list.push(a); drawAtts();
    try { const url = await uploadPicture(sb, (await currentMember())?.key, f); if (!/^https:/.test(url)) throw new Error('try again'); a.url = url; }
    catch (err) { if (list.includes(a)) { list.splice(list.indexOf(a), 1); if (list === X.att) noteMsg(`Couldn't attach ${a.name}: ${err.message || 'try again'}`); } }
    URL.revokeObjectURL(a.src); if (list === X.att) drawAtts();
  }));
}

const HINT = (on) => (on ? 'Tap text to type. Tap a picture to swap, size or remove it.' : 'Turn on to change words and pictures right on the page.');
function draftView(d) {
  if (!d) { X.open = null; return listView(); }
  const [label, tone] = STATUS[d.status] || STATUS.review;
  const pub = d.status === 'published';
  return `<div class="ib-dv">
    <div class="ib-dh">${backBtn()}</div>
    <div class="ib-th"><h3 class="ib-title">${esc(d.title)}</h3><span class="ib-st ${tone}">${label}</span></div>
    <p class="ib-meta">From Claude · ${d.version > 1 ? `Version ${d.version} · ` : ''}${when(d.updated_at)}</p>
    ${d.reply ? `<div class="ib-note"><b>From Claude</b><p>${esc(d.reply)}</p></div>` : ''}
    ${d.status === 'changes' ? `<div class="ib-note g"><b>Your notes</b>${splitNotes(d.notes).text ? `<p>${esc(splitNotes(d.notes).text)}</p>` : ''}${splitNotes(d.notes).att.length ? `<div class="ib-atts">${splitNotes(d.notes).att.map((a) => chip(a)).join('')}</div>` : ''}<p class="ib-sm">Claude has these and is redoing it. The new version lands here.</p></div>` : ''}
    ${pub ? `<div class="ib-note k"><b>On Updates</b><p>Published ${when(d.published_at)}.</p>
      <div class="cm-btns">${d.post_id ? `<a class="cm-btn dark sm" href="${base()}/updates/#post-${d.post_id}">Open on Updates</a>` : ''}</div></div>` : ''}
    <div class="ib-read">
    ${pub ? '' : `<div class="ib-bar">
      <label class="ib-sw"><input type="checkbox" data-edit ${X.edit ? 'checked' : ''}><span class="ib-knob" aria-hidden="true"></span><span>Edit page</span></label>
      <span class="ib-hint">${HINT(X.edit)}</span>
      <span class="ib-bts"><button type="button" class="cm-btn sm" data-addpic>${PIC_ICON}Add picture</button>
      <button type="button" class="cm-btn dark sm" data-save ${X.dirty ? '' : 'disabled'}>Save edits</button></span></div>`}
    <div class="ib-doc" id="ibDoc"></div></div>
    ${pub ? '' : `<form class="ib-send" id="ibBackF"><label class="ib-h" for="ibNotes">Send it back to Claude</label>
      <textarea id="ibNotes" name="notes" rows="4" placeholder="What should change? e.g. Shorter Gateway Classic write-up, lose the Huggins joke, add Coyne's Plate odds.">${esc(d.status === 'changes' ? splitNotes(d.notes).text : '')}</textarea>
      <div class="ib-atts" id="ibAtts">${X.att.map((a, i) => chip(a, i)).join('')}</div>
      <input type="file" id="ibAttF" accept="image/*,.svg,.heic" multiple hidden>
      <p class="cm-msg"></p>
      <div class="cm-btns"><button type="button" class="cm-btn" data-attach>${PIC_ICON}Attach a picture</button><button type="submit" class="cm-btn dark">Send back with notes</button></div></form>
    <div class="ib-pub"><h3 class="ib-h">Happy with it?</h3>
      ${X.ask === 'pub' ? `<p class="ib-sm">This posts it on Updates as the week's update and notifies the league.</p>
        <div class="cm-btns"><button type="button" class="cm-btn dark" data-pub>Publish it</button><button type="button" class="cm-btn" data-nopub>Not yet</button></div>`
      : `<div class="cm-btns"><button type="button" class="cm-btn dark" data-pubask>Publish to Updates</button></div>`}
      <p class="cm-msg" id="ibPubMsg"></p></div>`}
  </div>`;
}

// the page itself, in a sandboxed frame (updates/page-edit.js does the editing)
let ED = null, HTML = '', HTML_ID = null;
const say = (text) => { const h = X.card.querySelector('.ib-hint'); if (h) { h.textContent = text; h.classList.toggle('bad', !!text && text !== HINT(X.edit)); } };
async function mountFrame() {
  const box = document.getElementById('ibDoc'); if (!box) return;
  const id = X.open;
  if (HTML_ID !== id) {
    box.innerHTML = '<p class="cm-no">Loading the page…</p>';
    const { data, error } = await sb.from('update_drafts').select('html').eq('id', id).single();
    if (error) { box.innerHTML = `<p class="cm-no">${esc(error.message)}</p>`; return; }
    if (X.open !== id) return;
    HTML = data.html; HTML_ID = id;
  }
  // a frame reloads whenever it's put back in the page, so each draw makes a fresh one from the saved page
  ED?.close();
  ED = pageEditor({ box, html: HTML,
    upload: async (f) => uploadPicture(sb, (await currentMember())?.key, f),
    onChange: () => { X.dirty = true; const s = X.card.querySelector('[data-save]'); if (s) s.disabled = false; },
    onError: say });
  ED.onEdit = (on) => { X.edit = on; const c = X.card.querySelector('[data-edit]'); if (c) c.checked = on; say(HINT(on)); };
  ED.setEdit(X.edit);
}
const BUSY = { message: 'A picture is still uploading. Give it a second.' };

async function openDraft(id) {
  X.open = id; X.openMsg = null; X.plan = null; X.cfg = false; X.edit = false; X.dirty = false; X.ask = null; ED = null; HTML_ID = null;
  const d = X.drafts.find((x) => x.id === id);
  X.att = d?.status === 'changes' ? splitNotes(d.notes).att : [];
  if (d && !d.read_at) { d.read_at = new Date().toISOString(); sb.from('update_drafts').update({ read_at: d.read_at }).eq('id', id).then(() => {}); }
  draw();
  top();
}
// a narrow box shows one pane at a time: bring the top of it into view
const top = () => { if (!wide()) X.card.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
// unsaved word edits: don't drop them by opening something else
function guard() {
  if (!(X.dirty && X.open)) return false;
  const s = X.card.querySelector('[data-save]'); if (s) { s.textContent = 'Save your edits first'; setTimeout(() => { if (s.isConnected) s.textContent = 'Save edits'; }, 2200); s.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  return true;
}
function leave() { X.open = null; X.openMsg = null; X.plan = null; X.cfg = false; ED = null; X.ask = null; X.dirty = false; X.edit = false; }
async function saveEdits() {
  if (!ED) return null;
  if (ED.busy) return BUSY;
  const html = ED.html();
  const { error } = await sb.from('update_drafts').update({ html, updated_at: new Date().toISOString() }).eq('id', X.open);
  if (error) return error;
  HTML = html; X.dirty = false;
  return null;
}

async function onClick(e) {
  const ib = e.target.closest('.ib');
  if (ib) { const box = document.getElementById(ib.getAttribute('aria-controls')); const o = box.hidden; box.hidden = !o; ib.setAttribute('aria-expanded', o); return; }
  const sw = e.target.closest('[data-edit]');
  if (sw) {
    ED?.setEdit(sw.checked);
    return;
  }
  const b = e.target.closest('button'); if (!b || b.dataset.fold) return;
  if (b.dataset.draft) { if (+b.dataset.draft !== X.open && guard()) return; return openDraft(+b.dataset.draft); }
  if (b.hasAttribute('data-back')) {
    if (X.dirty && X.ask !== 'leave') { X.ask = 'leave'; b.querySelector('span').textContent = 'Unsaved edits. Tap again to leave'; return; }
    leave(); draw(); top(); return;
  }
  if (b.dataset.box) { X.box = b.dataset.box; draw(); return; }
  if (b.hasAttribute('data-cfg')) { if (guard()) return; leave(); X.cfg = true; draw(); top(); return; }
  if (b.hasAttribute('data-attach')) { document.getElementById('ibAttF').click(); return; }
  if (b.dataset.unatt) { X.att.splice(+b.dataset.unatt, 1); drawAtts(); return; }
  if (b.hasAttribute('data-addpic')) { ED?.addPicture(); return; }
  if (b.hasAttribute('data-save')) {
    b.disabled = true; b.textContent = 'Saving…';
    const err = await saveEdits();
    b.textContent = err ? "Didn't save" : 'Saved';
    if (err) { say(err.message); b.disabled = false; return; }
    setTimeout(() => { if (b.isConnected) b.textContent = 'Save edits'; }, 1800);
    return;
  }
  if (b.dataset.sundo) {
    const id = +b.dataset.sundo;
    if (X.ask !== 'u' + id) { X.ask = 'u' + id; draw(); return; }
    X.ask = null;
    const { error } = await sb.rpc('shelf_request_done', { p_id: id, p_item: null });
    if (!error) { const m = X.msgs.find((x) => x.id === id); if (m) Object.assign(m, { done_item: null, done_name: null, done_at: null, seen_at: null }); }
    draw(); return;
  }
  if (b.dataset.plan) {
    const p = X.plans.find((x) => x.id === +b.dataset.plan); if (guard()) return;
    leave(); X.plan = p.id;
    if (!p.read_at) { p.read_at = new Date().toISOString(); sb.from('press_plans').update({ read_at: p.read_at }).eq('id', p.id).then(() => {}); }
    draw(); top(); return;
  }
  if (b.dataset.msg) {
    const id = +b.dataset.msg, m = X.msgs.find((x) => x.id === id);
    if (guard()) return;
    leave(); X.openMsg = id;
    if (m && !m.read_at) { m.read_at = new Date().toISOString(); sb.from('inbox_messages').update({ read_at: m.read_at }).eq('id', id).then(() => {}); }
    draw(); top(); return;
  }
  if (b.dataset.unread) { const id = +b.dataset.unread; const m = X.msgs.find((x) => x.id === id); m.read_at = null; X.openMsg = null; await sb.from('inbox_messages').update({ read_at: null }).eq('id', id); draw(); return; }
  if (b.dataset.mdel) {
    const id = +b.dataset.mdel;
    if (X.ask !== 'm' + id) { X.ask = 'm' + id; draw(); return; }
    const { error } = await sb.from('inbox_messages').delete().eq('id', id);
    if (error) { b.textContent = "Didn't delete"; return; }
    X.msgs = X.msgs.filter((x) => x.id !== id); X.ask = null; X.openMsg = null; draw(); return;
  }
  if (b.hasAttribute('data-pubask')) { X.ask = 'pub'; redrawKeep(); return; }
  if (b.hasAttribute('data-nopub')) { X.ask = null; redrawKeep(); return; }
  if (b.hasAttribute('data-pub')) return publish(b);
  if (b.hasAttribute('data-knew')) {
    if (X.keyAt && X.ask !== 'key') { X.ask = 'key'; draw(); return; }
    return makeKey(b);
  }
  if (b.hasAttribute('data-kcopy')) { navigator.clipboard?.writeText(X.key); b.textContent = 'Copied'; }
}
// redraw the draft view's buttons without reloading the frame
function redrawKeep() {
  const d = X.drafts.find((x) => x.id === X.open);
  const tmp = document.createElement('div'); tmp.innerHTML = draftView(d);
  const now = X.card.querySelector('.ib-pub'), next = tmp.querySelector('.ib-pub');
  if (now && next) now.replaceWith(next);
}

async function publish(b) {
  const d = X.drafts.find((x) => x.id === X.open), msg = document.getElementById('ibPubMsg');
  b.disabled = true; b.textContent = 'Publishing…';
  if (X.dirty) { const err = await saveEdits(); if (err) { b.disabled = false; b.textContent = 'Publish it'; msg.textContent = "Couldn't save your edits: " + err.message; msg.classList.add('bad'); return; } }
  if (ED?.busy) { b.disabled = false; b.textContent = 'Publish it'; msg.textContent = BUSY.message; msg.classList.add('bad'); return; }
  const html = ED ? ED.html() : HTML;
  const { data, error } = await sb.from('posts').insert({ kind: 'update', title: d.title, week: d.week, body_html: html, cover_url: firstImg(html), notify: true }).select('id').single();
  if (error) { b.disabled = false; b.textContent = 'Publish it'; msg.textContent = "Didn't publish: " + error.message; msg.classList.add('bad'); return; }
  // picks built into the update (data-poll slots) become its polls, as when posted from Updates
  let pollErr = null;
  if (slotsOf(html).length) {
    try { const mem = await sb.from('members').select('key').eq('active', true); await savePolls(sb, data.id, html, (mem.data || []).map((m) => m.key)); }
    catch (err) { pollErr = err; }
  }
  const at = new Date().toISOString();
  await sb.from('update_drafts').update({ status: 'published', post_id: data.id, published_at: at, updated_at: at }).eq('id', d.id);
  Object.assign(d, { status: 'published', post_id: data.id, published_at: at, updated_at: at });
  X.ask = null; X.edit = false; draw();
  if (pollErr) alert("It's on Updates, but its pick didn't get made: " + pollErr.message);
}

async function onSubmit(e) {
  if (e.target.id === 'ibDoneF') {
    e.preventDefault();
    const form = e.target, msg = form.querySelector('.cm-msg'), btn = form.querySelector('[type=submit]'), id = +form.dataset.id;
    const typed = form.item.value.trim().toLowerCase(), list = await kitItems();
    const it = list.find((x) => x.name.toLowerCase() === typed) || list.find((x) => x.id === typed);
    if (!it) { msg.textContent = "That's not in the kit yet. Pick a name from the list."; msg.classList.add('bad'); return; }
    btn.disabled = true;
    const { error } = await sb.rpc('shelf_request_done', { p_id: id, p_item: it.id, p_name: it.name });
    btn.disabled = false;
    if (error) { msg.textContent = /function|schema cache/i.test(error.message) ? 'Run database update #69 first.' : error.message; msg.classList.add('bad'); return; }
    const m = X.msgs.find((x) => x.id === id); if (m) Object.assign(m, { done_item: it.id, done_name: it.name, done_at: new Date().toISOString(), seen_at: null, read_at: m.read_at || new Date().toISOString() });
    draw(); return;
  }
  if (e.target.id === 'ibStyleF') {
    e.preventDefault();
    const form = e.target, msg = form.querySelector('.cm-msg'), btn = form.querySelector('[type=submit]');
    const who = (await currentMember())?.key || null, at = new Date().toISOString(), notes = form.notes.value.trim();
    btn.disabled = true;
    const { error } = await sb.from('update_style').upsert({ id: 1, notes, updated_at: at, updated_by: who });
    btn.disabled = false;
    if (error) { msg.textContent = "Didn't save: " + error.message; msg.classList.add('bad'); return; }
    X.style = { notes, updated_at: at, updated_by: who };
    msg.classList.remove('bad'); msg.textContent = 'Saved. Claude goes by these from the next update.';
    return;
  }
  if (e.target.id !== 'ibBackF') return;
  e.preventDefault();
  const form = e.target, msg = form.querySelector('.cm-msg'), words = form.notes.value.trim(), btn = form.querySelector('[type=submit]');
  if (X.att.some((a) => !a.url)) { msg.textContent = 'A picture is still uploading. Give it a second.'; msg.classList.add('bad'); return; }
  if (X.att.length && !words) { msg.textContent = 'Say what to do with the picture, like "swap the plate for this one".'; msg.classList.add('bad'); return; }
  const notes = joinNotes(words, X.att);
  if (!notes && !X.dirty) { msg.textContent = 'Write what should change first.'; msg.classList.add('bad'); return; }
  btn.disabled = true; btn.textContent = 'Sending…';
  if (X.dirty) { const err = await saveEdits(); if (err) { btn.disabled = false; btn.textContent = 'Send back with notes'; msg.textContent = "Couldn't save your edits: " + err.message; msg.classList.add('bad'); return; } }
  const at = new Date().toISOString();
  const { error } = await sb.from('update_drafts').update({ status: 'changes', notes: notes || 'I fixed some words on the page. Keep my edits.', updated_at: at }).eq('id', X.open);
  if (error) { btn.disabled = false; btn.textContent = 'Send back with notes'; msg.textContent = "Didn't send: " + error.message; msg.classList.add('bad'); return; }
  const d = X.drafts.find((x) => x.id === X.open);
  Object.assign(d, { status: 'changes', notes: notes || 'I fixed some words on the page. Keep my edits.', updated_at: at });
  X.edit = false; draw();
}

async function makeKey(b) {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = 'inbox_' + [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  b.disabled = true;
  const { error } = await sb.rpc('inbox_bot_set', { p_hash: hash });
  if (error) { b.disabled = false; b.textContent = "Didn't save: " + error.message; return; }
  X.key = key; X.keyAt = new Date().toISOString(); X.ask = null; draw();
}
