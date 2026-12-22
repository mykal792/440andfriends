// The Updates section: posts, polls, comments, likes and Roll Call, on top of
// the Supabase database (supabase/migrations). Screens and styles follow the
// signed-off mockup in design/updates-mockup/.
//
// Pages (in the address after #):
//   (empty) / polls       the season list (Posts or Polls tab)
//   2026 / polls-2026     one season's posts / polls
//   post-<id>             one post with its polls, Roll Call and comments
//   poll-<id>             one poll on its own (links from notifications)
import DOMPurify from 'dompurify';
import { sb, currentMember } from '../supabase.js';
import { I } from './icons.js';
import { RX, RX_KEYS } from './reactions.js';
import { initDrag } from './drag.js';
import { pageEditor, uploadPicture, PIC_ICON } from './page-edit.js';
import { rte, initEditor, closePops, resetEditor, syncTools, uploading, isEmpty } from './editor.js';
import { pFace, pName } from '../profile-link.js';
import { mentionsOn, atText } from '../mentions.js';
import { slotsOf, savePolls as saveSlotPolls } from './inline-polls.js';
mentionsOn('.cbox .edit');   // @name in a comment bells that member (migration 046)

const root = document.getElementById('upd');
const BASE = root.dataset.base;
const HAS_AV = new Set(JSON.parse(root.dataset.avatars));
const UPD = document.getElementById('updIcon').innerHTML;
const $ = (s) => document.querySelector(s);
const app = $('#app');

// ------------------------------------------------------------------ helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : '';
let M = {}, LEAGUE = [], ME = null, SEASONS = [], CUR = '';
const NO_ROLL_CALL = ['dean'];
const name = (k) => M[k]?.display_name || cap(k);
const face = (k) => HAS_AV.has(k) ? `<img src="${BASE}/avatars/${k}.svg" alt="" loading="lazy">` : `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#cfcfcc"/><text x="50" y="64" text-anchor="middle" font-family="Rotundo,sans-serif" font-size="42" fill="#333333">${esc((name(k) || '?')[0].toUpperCase())}</text></svg>`;
const av = (k) => `<span class="av">${face(k)}</span>`;
const isCommish = () => !!ME?.is_commish;
const fmtDay = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fmtDate = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const ago = (ts) => { const s = (Date.now() - new Date(ts)) / 1000; if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h'; if (s < 7 * 86400) return Math.floor(s / 86400) + 'd'; return fmtDate(ts); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const loginLink = () => `${BASE}/login/`;
const S = { tab: 'posts', view: 'list', plikes: new Set(), pcOpen: new Set() };
try { S.view = localStorage.getItem('upd-view') || 'list'; } catch (e) {}
const isPhone = () => innerWidth <= 600;
const V = () => 'list'; // the list is the only view (the tiles view was dropped)

const toast = (msg) => { document.querySelectorAll('.toast').forEach((x) => x.remove()); const t = document.createElement('div'); t.className = 'toast upd-layer'; t.innerHTML = msg; document.body.append(t); setTimeout(() => t.classList.add('in'), 10); setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, 3200); };
const fail = (what, err) => { console.error(what, err); toast(`${esc(what)}: ${esc(err?.message || 'something went wrong')}`); };

// ------------------------------------------------------- shared UI pieces
const seg = (nm, opts, cur, cls = '') => `<div class="seg d ${cls}" data-seg="${nm}"><span class="thumb"></span>${opts.map(([v, label]) => `<button data-${nm}="${v}" class="${v === cur ? 'on' : ''}" aria-label="${v}">${label}</button>`).join('')}</div>`;
const viewSeg = () => seg('view', [['list', I.list], ['tiles', I.grid]], S.view, 'views');
const tabSeg = () => seg('tab', [['posts', `<span class="tx">Posts</span><span class="ix">${I.feed}</span>`], ['polls', `<span class="tx">Polls</span><span class="ix">${I.bars}</span>`]], S.tab, 'tabs2');
const placeThumbs = (animate) => document.querySelectorAll('.seg').forEach((sg) => {
  const on = sg.querySelector('button.on'), th = sg.querySelector('.thumb');
  if (!on || !th) return;
  if (!animate) th.style.transition = 'none';
  th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px';
  if (!animate) { th.offsetWidth; th.style.transition = ''; }
});
const slide = (btn) => { btn.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn)); placeThumbs(true); };
const pop = (b) => { b.classList.remove('pop'); b.offsetWidth; b.classList.add('pop'); };
const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([label, go], i) => i === items.length - 1 ? `<span class="cur">${esc(label)}</span>` : `<a href="#${go}" data-crumb="${go}">${esc(label)}</a>${I.chev}`).join('')}</nav>`;
const updHead = (views) => `<div class="head"><div class="l">${tabSeg()}</div><a class="ttl home" href="#" data-crumb="" title="Back to Updates"><h1>UPDATES</h1><span class="ic">${UPD}</span></a><div class="r">${isCommish() ? `<div class="hmore"><button class="hdots" data-hdots aria-label="Updates settings" aria-expanded="false"><i></i><i></i><i></i></button><div class="hmenu" hidden><p class="hm-h d">Updates settings</p><button data-newseason><span class="hm-plus">+</span>New season</button></div></div>` : ''}</div></div>`;
const npBar = () => { const poll = S.tab === 'polls';
  if (!ME) return `<div class="npbar"><a class="np-prompt" href="${loginLink()}"><span class="np-t">Log in to ${poll ? 'ask the league something' : 'post'}</span><span class="np-go">Log in</span></a></div>`;
  return `<div class="npbar"><button class="np-prompt" ${poll ? 'data-newpoll' : 'data-new'}>${av(ME.key)}<span class="np-t">${poll ? 'Ask the league something…' : 'Share something with the league…'}</span><span class="np-go"><span class="bi">${poll ? I.bars : I.feed}</span>${poll ? 'New poll' : 'New post'}</span></button></div>`; };
const loading = () => `<div class="empty"><p>Loading…</p></div>`;

// ------------------------------------------------------------- data loads
async function loadBasics() {
  const [mem, sea, me] = await Promise.all([
    sb.from('members').select('key, display_name, title, is_commish, active').order('display_name'),
    sb.from('seasons').select('year, is_current').order('year', { ascending: false }),
    currentMember(),
  ]);
  if (mem.error) throw mem.error; if (sea.error) throw sea.error;
  M = Object.fromEntries(mem.data.map((m) => [m.key, m]));
  // Roll Call faces: active members except those who share a team (Dean shares Coyne's)
  LEAGUE = mem.data.filter((m) => m.active && !NO_ROLL_CALL.includes(m.key)).map((m) => m.key);
  SEASONS = sea.data;
  CUR = String((SEASONS.find((s) => s.is_current) || SEASONS[0]).year);
  ME = me;
}

async function loadSeasonStats() {
  const { data, error } = await sb.rpc('season_stats');
  if (!error) return data;
  // counters not installed yet (migration 002): fall back to plain counts
  const [p, q] = await Promise.all([sb.from('posts').select('season, created_at'), sb.from('polls').select('season, created_at')]);
  return SEASONS.map(({ year }) => {
    const ps = (p.data || []).filter((x) => x.season === year), qs = (q.data || []).filter((x) => x.season === year);
    const last = (l) => l.reduce((a, x) => (x.created_at > (a || '') ? x.created_at : a), null);
    return { season: year, posts: ps.length, last_post: last(ps), views: null, polls: qs.length, last_poll: last(qs), votes: null };
  });
}

// ------------------------------------------------- read / unread (inbox)
// A post is new to you until you open it; a poll until you vote or it closes.
// Only the last NEW_DAYS count, so the archive doesn't light up, and you're never
// "behind" on your own posts. Logged out: nothing is marked.
const NEW_DAYS = 30;
const newCutoff = () => new Date(Date.now() - NEW_DAYS * 864e5).toISOString();
const isFresh = (ts) => ts >= newCutoff();
const newPill = (txt = 'New') => `<span class="newpill d">${txt}</span>`;
let UNREAD = { posts: {}, polls: {} }; // season -> count
async function loadUnread() {
  UNREAD = { posts: {}, polls: {} };
  if (!ME) return UNREAD;
  const now = new Date().toISOString();
  const openPolls = (inl) => { let q = sb.from('polls').select('id, season, author').eq('legacy', false).is('closed_at', null).or(`closes_at.is.null,closes_at.gt.${now}`); return inl ? q.eq('in_update', false) : q; };
  const [ps, pv, qv] = await Promise.all([
    sb.from('posts').select('id, season, author').eq('legacy', false).gte('created_at', newCutoff()),
    sb.from('post_views').select('post_id').eq('member_key', ME.key),
    sb.from('votes').select('poll_id').eq('member_key', ME.key),
  ]);
  let pl = await openPolls(true); if (pl.error) pl = await openPolls(false);
  const seen = new Set((pv.data || []).map((x) => x.post_id)), voted = new Set((qv.data || []).map((x) => x.poll_id));
  (ps.data || []).forEach((p) => { if (p.author !== ME.key && !seen.has(p.id)) UNREAD.posts[p.season] = (UNREAD.posts[p.season] || 0) + 1; });
  (pl.data || []).forEach((p) => { if (!voted.has(p.id)) UNREAD.polls[p.season] = (UNREAD.polls[p.season] || 0) + 1; });
  return UNREAD;
}
// mint dot on the Posts / Polls switch when something in it is new
function markTabs() {
  const sum = (o) => Object.values(o).reduce((a, n) => a + n, 0);
  [['posts', sum(UNREAD.posts)], ['polls', sum(UNREAD.polls)]].forEach(([t, n]) => document.querySelectorAll(`[data-tab="${t}"]`).forEach((b) => {
    b.querySelector('.ndot')?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<i class="ndot" title="${n} new"></i>`); }));
}

// Posts of a season, with comment / view counts and whether they hold polls.
async function loadPosts(year) {
  const { data: posts, error } = await sb.from('posts').select('*').eq('season', year).order('pinned', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw error;
  const ids = posts.map((p) => p.id);
  if (!ids.length) return [];
  const [cm, vw, pl] = await Promise.all([
    sb.from('comments').select('post_id').in('post_id', ids),
    sb.from('post_views').select('post_id, member_key').in('post_id', ids),
    sb.from('polls').select('post_id').in('post_id', ids),
  ]);
  const count = (rows, k) => (rows || []).reduce((m, r) => (m[r[k]] = (m[r[k]] || 0) + 1, m), {});
  const c = count(cm.data, 'post_id'), v = count(vw.data, 'post_id'), q = count(pl.data, 'post_id');
  const mine = new Set((vw.data || []).filter((r) => ME && r.member_key === ME.key).map((r) => r.post_id));
  return posts.map((p) => ({ ...p, comments: c[p.id] || 0, views: v[p.id] || 0, hasPoll: !!q[p.id],
    unread: !!ME && !p.legacy && p.author !== ME.key && isFresh(p.created_at) && !mine.has(p.id) }));
}

// Polls (by filter) with answers, the votes you're allowed to see, counts, likes and comments.
async function loadPolls(filter) {
  let qy = sb.from('polls').select('*, poll_options(*)');
  if (filter.ids) qy = qy.in('id', filter.ids);
  if (filter.post) qy = qy.eq('post_id', filter.post).order('position');
  if (filter.season) qy = qy.eq('season', filter.season).order('created_at', { ascending: false }).order('position');
  let { data: polls, error } = await (filter.season ? qy.eq('in_update', false) : qy);
  if (error && filter.season && /in_update/.test(error.message || '')) ({ data: polls, error } = await sb.from('polls').select('*, poll_options(*)').eq('season', filter.season).order('created_at', { ascending: false }).order('position'));
  if (error) throw error;
  if (!polls.length) return [];
  const ids = polls.map((p) => p.id), postIds = [...new Set(polls.map((p) => p.post_id).filter(Boolean))];
  const [vt, cnt, lk, cm, ps] = await Promise.all([
    sb.from('votes').select('poll_id, option_id, member_key').in('poll_id', ids),
    sb.rpc('poll_voter_counts', { ids }),
    sb.from('likes').select('*').eq('target_type', 'poll').in('target_id', ids),
    sb.from('comments').select('id, poll_id, parent_id, author, body_html, created_at').in('poll_id', ids).order('created_at'),
    postIds.length ? sb.from('posts').select('id, title').in('id', postIds) : { data: [] },
  ]);
  rxLoad('poll', ids, lk.data); await loadCmLikes(cm.data || []);
  const titles = Object.fromEntries((ps.data || []).map((p) => [p.id, p.title]));
  const voters = Object.fromEntries((cnt.data || []).map((r) => [r.poll_id, r.voters]));
  return polls.map((p) => {
    const opts = p.poll_options.sort((a, b) => a.position - b.position).map((o) => ({ ...o, who: (vt.data || []).filter((v) => v.option_id === o.id).map((v) => v.member_key) }));
    const closes = p.closes_at ? Date.parse(p.closes_at) : null;
    const seenVoters = new Set(opts.flatMap((o) => o.who)).size;
    return { ...p, opts, closes, closed: !!p.closed_at || (closes !== null && closes <= Date.now()),
      voters: (voters[p.id] ?? seenVoters) + opts.reduce((a, o) => a + (o.extra_votes || 0), 0), from: p.post_id ? titles[p.post_id] || 'a post' : null,
      comments: (cm.data || []).filter((c) => c.poll_id === p.id) };
  });
}

// ------------------------------------------------------------------ polls
let POLLS = {}; // id -> poll on screen
const faces = (ks, max = 7) => `<span class="faces">${ks.slice(0, max).map((k) => av(k)).join('')}${ks.length > max ? `<span class="more">+${ks.length - max}</span>` : ''}</span>`;
const closeText = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const optImg = (o) => o.image_url ? `<img src="${esc(o.image_url)}" alt="">` : o.member_key ? face(o.member_key) : '';

// extra_votes: old-site votes with no name attached (secret ballots, logged-out visitors)
const nv = (o) => o.who.length + (o.extra_votes || 0);
function pollCard(p, inGroup = false, linkFrom = true) {
  POLLS[p.id] = p;
  const open = !p.closed, me = ME?.key;
  const mine = p.opts.map((o, j) => o.who.includes(me) ? j : -1).filter((j) => j >= 0);
  const hideAnon = p.anon && open; // anonymous votes: no numbers at all until it closes
  const showRes = !p.legacy && !hideAnon && (p.results === 'everyone' || (p.results === 'voters' && mine.length) || (p.closed && p.results !== 'me') || (p.results === 'me' && p.author === me));
  const tot = p.opts.reduce((a, o) => a + nv(o), 0) || 1;
  const showWho = p.show_who && (!p.anon || p.closed);
  // closed polls: the top answer (or tied answers) lights up as the winner
  const top = Math.max(0, ...p.opts.map(nv)), win = (o) => p.closed && showRes && top > 0 && nv(o) === top;
  // grid = a big picture per answer; a list keeps a member's face small, inside the bar
  const imgs = p.layout === 'grid' || p.opts.some((o) => o.image_url);
  const meta = p.legacy ? [`From the old site · results weren't saved`] : [`${p.voters} ${p.voters === 1 ? 'person' : 'people'} voted`];
  if (p.closed && !p.legacy) meta.push(`Closed ${fmtDate(p.closed_at || p.closes)}`);
  if (p.multi) meta.push('Pick as many as you like');
  if (hideAnon) { if (!inGroup) meta.push('Anonymous · results revealed when voting closes'); }
  else if (!showRes && open) meta.push(p.results === 'me' ? `Only ${esc(name(p.author))} sees the results` : 'Results show after you vote');
  if (open && p.closes) meta.push(`Closes ${closeText(p.closes)}`);
  if (open && !ME) meta.push(`<a href="${loginLink()}">Log in to vote</a>`);
  else if (open && !mine.length) meta.push('Tap an answer to vote');
  const canDel = ME && (p.author === me || isCommish());
  // Ranked by votes (ties keep the written order), but only once you've voted or it's closed:
  // before that the order would leak results and nudge people toward the leader.
  const order = p.opts.map((_, j) => j);
  if (showRes && (mine.length || p.closed)) order.sort((a, b) => nv(p.opts[b]) - nv(p.opts[a]) || a - b);
  return `<article class="poll ${p.closed ? 'is-closed' : ''}" data-pid="${p.id}" data-g="${inGroup ? 1 : ''}" data-nl="${linkFrom ? '' : 1}">${p.closed ? `<span class="plock" title="Voting closed">${I.lock}</span>` : ''}
    <div class="from">${pFace(p.author, av(p.author))}<span>${pName(p.author, esc(name(p.author)))}</span>${me && open && !mine.length && !p.legacy && !p.in_update ? newPill() : ''}${p.from && linkFrom ? `<i>•</i><a href="#post-${p.post_id}">in ${esc(p.from)}</a>` : ''}${canDel ? `<span class="pown"><button class="pdel" data-editpoll="${p.id}" title="Edit this poll" aria-label="Edit this poll">${I.edit}</button><button class="pdel" data-delpoll="${p.id}" title="Delete this poll" aria-label="Delete this poll">${I.trash}</button></span>` : ''}</div>
    ${p.image_url ? `<img class="pqimg" src="${esc(p.image_url)}" alt="">` : ''}
    <h3>${esc(p.question)}</h3>
    <div class="opts ${p.layout}">${order.map((j) => { const o = p.opts[j];
      const pct = Math.round(nv(o) / tot * 100), mn = mine.includes(j);
      return `<div class="oc"><button class="opt ${mn ? 'mine' : ''} ${showRes ? 'res' : ''} ${win(o) ? 'win' : ''}" data-vote="${p.id}:${j}" ${p.closed ? 'disabled' : ''}>
        ${imgs ? `<span class="oimg">${optImg(o)}${showRes && p.layout === 'grid' ? `<span class="opct d">${pct}%</span>` : ''}</span>` : ''}
        <span class="bar"><span class="fill" style="width:${showRes ? pct : mn ? 100 : 0}%"></span><span class="ck">${I.dcheck}</span>${!imgs && o.member_key ? `<span class="av ofc">${face(o.member_key)}</span>` : ''}<span class="lab">${esc(o.label)}</span>${win(o) ? `<span class="wtag d">Winner</span>` : ''}${showRes && p.layout !== 'grid' ? `<span class="pct d">${pct}%</span>` : ''}</span></button>
        ${showRes && p.show_count ? `<div class="under"><button class="vc" data-who="${p.id}:${j}">${plural(nv(o), 'vote')}</button>${showWho && o.who.length ? faces(o.who) : ''}</div>` : ''}</div>`;
    }).join('')}</div>
    <div class="pfoot"><p class="pmeta">${meta.join('<i>•</i>')}</p></div>${pollActs(p)}</article>`;
}
const pollList = (list, linkFrom = true) => list.map((p) => pollCard(p, false, linkFrom)).join('');

// redraw a poll card in place, sliding the bars from where they were
function redrawPoll(p, justIdx) {
  redrawFramePolls(p, justIdx);
  document.querySelectorAll(`.poll[data-pid="${p.id}"]`).forEach((c) => {
    // remember each answer's bar width and spot (by answer, since the order can change)
    const old = {}, top = {};
    c.querySelectorAll('.oc').forEach((oc) => { const k = oc.querySelector('.opt').dataset.vote; old[k] = oc.querySelector('.fill').style.width; top[k] = oc.getBoundingClientRect().top; });
    const tmp = document.createElement('div'); tmp.innerHTML = pollCard(p, !!c.dataset.g, !c.dataset.nl); const nc = tmp.firstElementChild;
    const fills = [...nc.querySelectorAll('.fill')], target = fills.map((f) => f.style.width);
    fills.forEach((f) => { f.style.transition = 'none'; f.style.width = old[f.closest('.opt').dataset.vote] || '0%'; });
    if (justIdx !== undefined) { const b = nc.querySelector(`[data-vote="${p.id}:${justIdx}"]`); if (b && b.classList.contains('mine')) b.classList.add('just'); }
    const th = c.querySelector('.pthread'); if (th) nc.querySelector('.pthread').replaceWith(th);
    c.replaceWith(nc);
    // slide answers that changed places (FLIP)
    const moved = [];
    nc.querySelectorAll('.oc').forEach((oc) => { const k = oc.querySelector('.opt').dataset.vote, dy = top[k] - oc.getBoundingClientRect().top;
      if (top[k] !== undefined && Math.abs(dy) > 1) { oc.style.transition = 'none'; oc.style.transform = `translateY(${dy}px)`; moved.push(oc); } });
    nc.offsetWidth;
    moved.forEach((oc) => { oc.style.transition = 'transform .55s cubic-bezier(.25,1,.35,1)'; oc.style.transform = ''; oc.addEventListener('transitionend', () => { oc.style.transition = ''; }, { once: true }); });
    fills.forEach((f, k) => { f.style.transition = ''; f.style.width = target[k]; });
  });
}
// --------------------------------------- polls placed inside an update
// The commish's update can mark spots with <div data-poll="N">; the post's Nth poll
// (by position) is drawn there as a small pick-the-winner card. The frame can't run
// scripts, so this page draws into it and listens for the taps itself.
const FP_CSS = `.fp{background:#f3f3f2;border-radius:20px;padding:14px 14px 12px;font-family:"Madefor",system-ui,sans-serif;color:#333333}
.fp-q{text-align:center;font:400 13px/1.2 "Rotundo","Arial Rounded MT Bold",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#6f6f6c;margin:0 0 10px}
.fp-b{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.fp-o{position:relative;appearance:none;border:0;margin:0;cursor:pointer;background:#fff;color:#333333;border-radius:14px;padding:12px 8px 11px;font:400 clamp(14px,2.6vw,17px)/1 "Rotundo","Arial Rounded MT Bold",system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;box-shadow:inset 0 0 0 2px #e4e4e4;transition:background .2s,color .2s,box-shadow .2s,transform .12s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fp-o:hover:not(:disabled){box-shadow:inset 0 0 0 2px #333333}
.fp-o:active:not(:disabled){transform:scale(.97)}
.fp-o.mine{background:#333333;color:#fff;box-shadow:none}
.fp-o.mine::after{content:"";position:absolute;top:50%;right:10px;width:9px;height:9px;margin-top:-5px;border-radius:50%;background:#8aebc1}
.fp-o.win{box-shadow:inset 0 0 0 2px #2eb57b}
.fp-o:disabled{cursor:default}
.fp-o.just{animation:fpPop .35s ease}
@keyframes fpPop{40%{transform:scale(1.05)}}
.fp-bar{display:flex;height:10px;border-radius:99px;overflow:hidden;background:#e4e4e4;margin:12px 0 0;gap:3px}
.fp-bar i{display:block;height:100%;transition:width .6s cubic-bezier(.25,1,.35,1)}
.fp-bar i:first-child{background:#333333;border-radius:99px 0 0 99px}
.fp-bar i:last-child{background:#8aebc1;border-radius:0 99px 99px 0}
.fp-r{display:flex;justify-content:space-between;gap:10px;margin-top:7px;font-size:12.5px;color:#6f6f6c}
.fp-r span{display:flex;align-items:center;gap:6px;min-width:0}
.fp-r b{font-weight:700;color:#333333}
.fp-f{display:inline-flex}
.fp-f img{width:20px;height:20px;border-radius:50%;margin-left:-5px;box-shadow:0 0 0 2px #f3f3f2;background:#e4e4e4}
.fp-f img:first-child{margin-left:0}
.fp-m{text-align:center;font-size:12px;color:#6f6f6c;margin:9px 0 0}
.fp-m a{color:#333333;font-weight:700}
@media (max-width:480px){.fp{padding:12px 10px 10px}.fp-b{gap:8px}.fp-o{padding:11px 6px 10px;font-size:14px}.fp-o.mine::after{display:none}.fp-r{font-size:12px}}`;
function framePoll(p, justIdx) {
  const me = ME?.key, open = !p.closed;
  const mine = p.opts.map((o, j) => o.who.includes(me) ? j : -1).filter((j) => j >= 0);
  const hideAnon = p.anon && open;
  const showRes = !hideAnon && (p.results === 'everyone' || (p.results === 'voters' && mine.length) || (p.closed && p.results !== 'me') || (p.results === 'me' && p.author === me));
  const tot = p.opts.reduce((a, o) => a + nv(o), 0), top = Math.max(0, ...p.opts.map(nv));
  const pct = (o) => tot ? Math.round(nv(o) / tot * 100) : 50;
  const avUrl = (k) => new URL(`${BASE}/avatars/${k}.svg`, location.href).href;
  const fcs = (o) => p.show_who && (!p.anon || p.closed) && o.who.length ? `<span class="fp-f">${o.who.filter((k) => HAS_AV.has(k)).slice(0, 5).map((k) => `<img src="${avUrl(k)}" alt="${esc(name(k))}" title="${esc(name(k))}">`).join('')}</span>` : '';
  const two = p.opts.length === 2;
  const meta = [];
  if (open && !ME) meta.push(`<a href="${new URL(loginLink(), location.href).href}" target="_top">Log in to pick</a>`);
  else if (open && !mine.length) meta.push(showRes && tot ? 'Tap a name to pick' : 'Tap a name to pick · see the split after you pick');
  meta.push(`${p.voters} ${p.voters === 1 ? 'pick' : 'picks'}`);
  if (p.closed) meta.push('Picks closed'); else if (p.closes) meta.push(`Closes ${closeText(p.closes)}`);
  return `<p class="fp-q">${esc(p.question)}</p>
    <div class="fp-b">${p.opts.map((o, j) => `<button class="fp-o ${mine.includes(j) ? 'mine' : ''} ${j === justIdx && mine.includes(j) ? 'just' : ''} ${p.closed && showRes && top && nv(o) === top ? 'win' : ''}" data-fvote="${p.id}:${j}" ${p.closed ? 'disabled' : ''}>${esc(o.label)}</button>`).join('')}</div>
    ${showRes && two && tot ? `<div class="fp-bar"><i style="width:${pct(p.opts[0])}%"></i><i style="width:${100 - pct(p.opts[0])}%"></i></div>
    <div class="fp-r">${p.opts.map((o, j) => `<span>${j ? fcs(o) : ''}<b>${pct(o)}%</b>${plural(nv(o), 'pick')}${j ? '' : fcs(o)}</span>`).join('')}</div>` : ''}
    <p class="fp-m">${meta.join(' · ')}</p>`;
}
const inlineSlots = (html) => slotsOf(html, LEAGUE);
// Only these polls carry in_update: they stay out of the Polls tab and the home page.
const inlineReady = async () => !(await sb.from('polls').select('in_update').limit(1)).error;
const saveInlinePolls = (postId, html) => saveSlotPolls(sb, postId, html, LEAGUE);
// the composer's preview: the pick cards drawn with no votes (tapping does nothing)
function previewFramePolls(f, html) {
  const slots = inlineSlots(html); if (!slots.length) return 0;
  const fake = slots.map((s) => ({ id: 'pv' + s.n, in_update: true, position: s.n, question: s.question, results: 'voters', show_who: false, anon: false, voters: 0,
    closes: s.closes ? Date.parse(s.closes) : null, closed: false, opts: s.opts.map((o) => ({ ...o, who: [], extra_votes: 0 })) }));
  f.addEventListener('load', () => framePolls(f, fake));
  return slots.length;
}
function framePolls(f, polls) {
  let d; try { d = f.contentDocument; } catch (e) { return; }
  const slots = d && [...d.querySelectorAll('[data-poll]')];
  if (!slots?.length) return;
  if (!d.getElementById('fp-css')) { const st = d.createElement('style'); st.id = 'fp-css'; st.textContent = FP_CSS; d.head.append(st); }
  const placed = [];
  slots.forEach((s) => { const n = +s.dataset.poll, p = polls.find((x) => x.in_update && x.position === n); if (!p) return;
    s.innerHTML = `<div class="fp" data-fpid="${p.id}">${framePoll(p)}</div>`; placed.push(p.id); });
  // these polls live in the update now, so they don't repeat under it
  placed.forEach((id) => document.querySelectorAll(`#upd .polls .poll[data-pid="${id}"]`).forEach((c) => c.remove()));
  document.querySelectorAll('#upd .polls').forEach((x) => { if (!x.children.length) x.closest('.blk').remove(); });
  if (!d.fpWired) { d.fpWired = true;
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-fvote]'); if (!b) return; e.preventDefault(); const [id, j] = b.dataset.fvote.split(':'); vote(id, +j); }); }
}
function redrawFramePolls(p, justIdx) {
  document.querySelectorAll('iframe.updframe').forEach((f) => { try {
    f.contentDocument.querySelectorAll(`.fp[data-fpid="${p.id}"]`).forEach((c) => {
      const old = [...c.querySelectorAll('.fp-bar i')].map((i) => i.style.width);
      c.innerHTML = framePoll(p, justIdx);
      const bars = [...c.querySelectorAll('.fp-bar i')], target = bars.map((i) => i.style.width);
      bars.forEach((i, k) => { i.style.transition = 'none'; i.style.width = old[k] || '50%'; });
      c.offsetWidth; bars.forEach((i, k) => { i.style.transition = ''; i.style.width = target[k]; });
    }); } catch (e) {} });
}
async function refreshPoll(id, justIdx) {
  try { const [p] = await loadPolls({ ids: [id] }); if (p) redrawPoll(p, justIdx); } catch (e) { console.error(e); }
}

async function vote(id, j) {
  const p = POLLS[id]; if (!p || p.closed) return;
  if (!ME) { toast(`<a href="${loginLink()}" style="color:inherit">Log in</a> to vote.`); return; }
  const o = p.opts[j], has = o.who.includes(ME.key);
  if (has && !p.multi) return;
  const wasVoter = p.opts.some((x) => x.who.includes(ME.key));
  // show it right away, then save
  if (!p.multi) p.opts.forEach((x) => { x.who = x.who.filter((k) => k !== ME.key); });
  if (has) o.who = o.who.filter((k) => k !== ME.key); else o.who = [ME.key, ...o.who];
  const nowVoter = p.opts.some((x) => x.who.includes(ME.key));
  p.voters += (nowVoter ? 1 : 0) - (wasVoter ? 1 : 0);
  redrawPoll(p, j);
  const res = has
    ? await sb.from('votes').delete().eq('option_id', o.id).eq('member_key', ME.key)
    : await sb.from('votes').insert({ poll_id: p.id, option_id: o.id });
  if (res.error) fail("Your vote didn't save", res.error);
  refreshPoll(id);
}

const whoSheet = (id, j) => { const p = POLLS[id], o = p.opts[j]; const hidden = p.anon && !p.closed;
  return `<div class="scrim soft" id="wscrim"><div class="sheet who" role="dialog" aria-label="Who voted"><div class="sh"><h2>${esc(o.label)}</h2><button class="x" data-closewho aria-label="Close">${I.xc}</button></div>
  <p class="whoq">${esc(p.question)} · ${plural(nv(o), 'vote')}</p>
  ${hidden ? `<p class="anon big-anon">${I.lock}Names are hidden until voting closes${p.closes ? ` on ${fmtDate(p.closes)}` : ''}.</p>` : `<div class="whogrid" data-even="84">${o.who.map((k) => `<div>${pFace(k, av(k))}<span class="d">${pName(k, esc(name(k)))}</span></div>`).join('') || (o.extra_votes ? '' : '<p class="whoq">No votes yet.</p>')}</div>${o.extra_votes ? `<p class="whoq">+ ${plural(o.extra_votes, 'vote')} from the old site with no names attached</p>` : ''}`}</div></div>`; };

// --------------------------------------------------- comments + likes
const cbox = (target) => !ME
  ? `<div class="cbox"><a class="cb-prompt" href="${loginLink()}"><span>Log in to comment</span></a></div>`
  : `<div class="cbox" data-cbox="${target}"><button class="cb-prompt" data-cbopen>${av(ME.key)}<span>Add a comment…</span></button><div class="cb-full" hidden>${rte('Add a comment…', 'small')}<div class="cb-foot"><button class="btn ghost d" data-cbcancel>Cancel</button><button class="btn d" data-cbpost>Comment</button></div></div></div>`;
// Reactions (heart, laugh, up, down, fire, dead) on posts, polls and comments.
// One per member per thing, stored in likes.reaction. RXS['post:<id>'] = { memberKey: reaction }.
const RXS = {};
function rxLoad(type, ids, rows) {
  ids.forEach((i) => { RXS[type + ':' + i] = {}; });
  (rows || []).forEach((l) => { (RXS[type + ':' + l.target_id] ||= {})[l.member_key] = RX[l.reaction] ? l.reaction : 'heart'; });
}
async function loadCmLikes(cms) {
  const ids = cms.map((c) => c.id); if (!ids.length) return;
  const { data } = await sb.from('likes').select('*').eq('target_type', 'comment').in('target_id', ids);
  rxLoad('comment', ids, data);
}
const RX_ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20.4 12.6A8.5 8.5 0 1 1 11.4 3.5"/><path d="M8.3 14.6a4.3 4.3 0 0 0 7.4 0"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M19 2.6v5.2M16.4 5.2h5.2"/></svg>';
const rxBar = (type, id, small = false) => {
  const m = RXS[type + ':' + id] || {}, mine = ME && m[ME.key], n = Object.keys(m).length;
  const counts = {}; Object.values(m).forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
  const kinds = RX_KEYS.filter((k) => counts[k]).sort((a, b) => counts[b] - counts[a]);
  return `<span class="rx ${small ? 'sm' : ''}" data-rx="${type}:${id}"><button class="rx-main ${mine ? 'on' : ''}" data-rxmain title="${mine ? 'Take back your reaction' : 'Love it'}" aria-label="${mine ? 'Remove your reaction' : 'Love it'}">${mine ? RX[mine].svg : I.heart}</button><button class="rx-add" data-rxadd title="Pick a reaction" aria-label="Pick a reaction">${RX_ADD}</button>${n ? `<button class="rx-sum" data-rxwho title="See who reacted"><span class="rx-st">${kinds.slice(0, 3).map((k) => `<i>${RX[k].svg}</i>`).join('')}</span><b>${n}</b></button>` : ''}</span>`;
};
const rxPicker = (mine) => `<div class="rx-pick" role="menu">${RX_KEYS.map((k) => `<button data-rxpick="${k}" class="${mine === k ? 'on' : ''}" title="${RX[k].label}" aria-label="${RX[k].label}">${RX[k].svg}</button>`).join('')}</div>`;
const rxSheet = (key) => { const m = RXS[key] || {};
  const by = RX_KEYS.map((k) => [k, Object.keys(m).filter((u) => m[u] === k)]).filter(([, u]) => u.length);
  return `<div class="scrim soft" id="wscrim"><div class="sheet who" role="dialog" aria-label="Reactions"><div class="sh"><h2>REACTIONS</h2><button class="x" data-closewho aria-label="Close">${I.xc}</button></div>
  ${by.map(([k, u]) => `<p class="rxh"><span>${RX[k].svg}</span>${RX[k].label} · ${u.length}</p><div class="whogrid" data-even="84">${u.map((x) => `<div>${pFace(x, av(x))}<span class="d">${pName(x, esc(name(x)))}</span></div>`).join('')}</div>`).join('') || '<p class="whoq">No reactions yet.</p>'}</div></div>`; };
async function setRx(key, kind) {
  if (!ME) { toast(`<a href="${loginLink()}" style="color:inherit">Log in</a> to react.`); return; }
  const [type, id] = key.split(':'), m = RXS[key] ||= {}, had = m[ME.key];
  if (kind) m[ME.key] = kind; else delete m[ME.key];
  document.querySelectorAll(`.rx[data-rx="${key}"]`).forEach((el) => { el.outerHTML = rxBar(type, id, el.classList.contains('sm')); });
  document.querySelectorAll(`.rx[data-rx="${key}"] .rx-main`).forEach(pop);
  const q = () => sb.from('likes');
  const res = !kind ? await q().delete().eq('target_type', type).eq('target_id', id).eq('member_key', ME.key)
    : had ? await q().update({ reaction: kind }).eq('target_type', type).eq('target_id', id).eq('member_key', ME.key)
    : await q().insert({ target_type: type, target_id: id, reaction: kind });
  if (res.error && res.error.code !== '23505') fail("That reaction didn't save", res.error);
}
const byTime = (a, b) => String(a.created_at).localeCompare(String(b.created_at));
const cmRow = (c, replies = null) => { const top = replies !== null;
  return `<div class="cm ${top ? '' : 'rep'}" data-cid="${c.id}">${pFace(c.author, av(c.author))}<div><strong>${pName(c.author, esc(name(c.author)))}</strong><span>${ago(c.created_at)}</span>${ME && (c.author === ME.key || isCommish()) ? `<button class="cmdel" data-delcm="${c.id}" title="Delete comment" aria-label="Delete comment">${I.trash}</button>` : ''}<div class="cmt">${atText(clean(c.body_html))}</div>
    <div class="cmacts">${rxBar('comment', c.id, true)}<button class="cmrep" data-reply="${top ? c.id : c.parent_id}">Reply</button></div>
    ${top ? `<div class="replies">${replies.map((r) => cmRow(r)).join('')}</div>` : ''}</div></div>`; };
const thread = (cms, newest) => { const ids = new Set(cms.map((c) => c.id)); const top = cms.filter((c) => !c.parent_id || !ids.has(c.parent_id)).sort(byTime); if (newest) top.reverse();
  return top.map((c) => cmRow(c, cms.filter((r) => r.parent_id === c.id).sort(byTime))).join(''); };
const pollActs = (p) => { const cms = p.comments.length, open = S.pcOpen.has(p.id);
  return `<div class="acts pacts">${rxBar('poll', p.id)}<button class="act ${open ? 'on' : ''}" data-pcm="${p.id}">${I.chat}<span>${plural(cms, 'comment')}</span></button></div>
  <div class="pthread" ${open ? '' : 'hidden'}><div class="cms">${thread(p.comments, false)}</div>${cbox('poll:' + p.id)}</div>`; };

async function postComment(bx) {
  const ed = bx.querySelector('.edit');
  if (isEmpty(ed)) { ed.focus(); return; }
  if (uploading(ed)) { toast('Hang on, a photo is still uploading.'); return; }
  const [kind, id] = bx.dataset.cbox.split(':');
  const btn = bx.querySelector('[data-cbpost]'); btn.disabled = true;
  const parent = bx.dataset.parent || null;
  const { data, error } = await sb.from('comments').insert({ [kind === 'post' ? 'post_id' : 'poll_id']: id, parent_id: parent, body_html: ed.innerHTML }).select('id, author, parent_id, body_html, created_at, poll_id').single();
  btn.disabled = false;
  if (error) { fail(parent ? "Your reply didn't post" : "Your comment didn't post", error); return; }
  RXS['comment:' + data.id] = {};
  if (kind === 'poll' && POLLS[id]) { POLLS[id].comments.push(data); bx.closest('.poll').querySelector('[data-pcm] span').textContent = plural(POLLS[id].comments.length, 'comment'); }
  if (parent) { bx.insertAdjacentHTML('beforebegin', cmRow(data)); bx.previousElementSibling.classList.add('new'); bx.remove(); }
  else {
    const list = bx.parentElement.querySelector('.cms');
    list.insertAdjacentHTML(kind === 'post' ? 'afterbegin' : 'beforeend', cmRow(data, []));
    (kind === 'post' ? list.firstElementChild : list.lastElementChild).classList.add('new');
  }
  if (kind === 'post') { const b = $('[data-gocm] span'); if (b) b.textContent = plural($('#cms .cms').querySelectorAll('.cm').length, 'comment'); }
  if (parent) return;
  resetEditor(ed); bx.querySelector('.cb-full').hidden = true; bx.querySelector('.cb-prompt').hidden = false;
}

// ------------------------------------------------------- post content
// Member posts are cleaned of anything unsafe; YouTube cards become players.
function clean(html) {
  const safe = DOMPurify.sanitize(html || '', { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'], ADD_ATTR: ['target'] });
  return safe.replace(/<div class="ytcard" data-yt="([\w-]{11})"[^>]*>[\s\S]*?<\/span><\/span><\/div>/g,
    (_, id) => `<div class="ytframe"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>`);
}
DOMPurify.addHook('afterSanitizeAttributes', (n) => { if (n.tagName === 'A' && n.getAttribute('href')) { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); } });

// Desktop layer for the weekly update (owner, Dec 2026: it was a narrow column on desktop).
// The update template is built phone-first with a 720px cap; once the frame is 900px+ wide
// (desktop) its column runs the whole frame and the sections spread out. Only rules that
// match the template's classes, so older updates with their own layout are left alone.
const DESK_CSS = `@media (min-width:900px){
  body{font-size:17px}
  .wrap{max-width:none;padding:24px 28px 56px}
  .hero{padding:30px 34px 32px}
  .hero h1{font-size:64px}
  .lede .big1{font-size:36px}
  .lede p:not(.big1){font-size:18px}
  .bh h2{font-size:28px}
  .cols{column-gap:40px}
  .next{grid-template-columns:repeat(2,minmax(0,1fr))}
  .dot .c{width:min(140px,100%)}
  .gs img{width:140px}
  .side img{width:min(140px,100%)}
}`;
function desk(f) { try { const d = f.contentDocument; if (!d || !d.head || d.getElementById('s4-desk')) return;
  const st = d.createElement('style'); st.id = 's4-desk'; st.textContent = DESK_CSS; d.head.append(st); } catch (e) {} }

// The commish's designed weekly updates are full HTML pages: shown in a frame
// that can't run scripts, sized to fit its content.
function updateFrame(html) {
  const f = document.createElement('iframe');
  f.className = 'updframe'; f.title = 'Weekly update';
  f.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  const show = (doc, url) => { f.srcdoc = doc.replace(/<head([^>]*)>/i, `<head$1><base target="_blank"${url ? ` href="${esc(url)}"` : ''}>`); };
  // updates brought over from Wix are stored as a link to the page in 440-data
  if (/^https:\/\/\S+$/.test(html.trim())) {
    const url = html.trim(); f.srcdoc = '<p style="font:15px sans-serif;color:#888;text-align:center;padding:40px">Loading…</p>';
    fetch(url).then((r) => r.ok ? r.text() : Promise.reject(r.status)).then((t) => show(t, url))
      .catch(() => { f.srcdoc = `<p style="font:15px sans-serif;color:#888;text-align:center;padding:40px">Couldn't load this update. <a href="${esc(url)}" target="_blank">Open it on its own page</a></p>`; });
  } else show(html);
  // measure the page's own content (not the frame), so it can shrink as well as grow
  const fit = () => { try { const d = f.contentDocument, b = d.body; if (!b) return; const cs = getComputedStyle(b);
    const h = Math.ceil(Math.max(b.scrollHeight, b.getBoundingClientRect().height) + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
    if (Math.abs(h - f.offsetHeight) > 2) f.style.height = h + 'px'; } catch (e) {} };
  f.addEventListener('load', () => { desk(f); fit(); setTimeout(fit, 400); setTimeout(fit, 1500); try { new ResizeObserver(fit).observe(f.contentDocument.body); } catch (e) {} });
  return f;
}

// ------------------------------------------------------------- screens
let STATS = [], CURPOST = null;
const landingList = () => {
  const L = STATS.filter((s) => S.tab === 'posts' ? s.posts || String(s.season) === CUR : s.polls || String(s.season) === CUR);
  const yb = () => '<span class="sp"></span>';
  const posts = S.tab === 'posts';
  const n = (s) => posts ? s.posts : s.polls, last = (s) => posts ? s.last_post : s.last_poll;
  const num = (s) => posts ? s.views : s.votes;
  const tail = (s, full) => num(s) == null ? '' : `<span class="views-n">${num(s).toLocaleString()}${full ? (posts ? ' views' : ' votes') : ''} ${posts ? I.eye : I.ballot}</span>`;
  const sub = (s, list) => n(s) ? (list ? `Last ${posts ? 'post' : 'poll'} ${fmtDay(last(s))} · ${plural(n(s), posts ? 'post' : 'poll')}` : `${plural(n(s), posts ? 'post' : 'poll')} · last one ${fmtDay(last(s))}`) : 'Nothing here yet';
  if (!L.length) return `<div class="empty"><span class="d">Nothing yet</span></div>`;
  return V() === 'list'
    ? `<div class="rows">${L.map((s) => `<div class="yr" data-year="${s.season}"><div><span class="big">${s.season}</span>${(posts ? UNREAD.posts : UNREAD.polls)[s.season] ? newPill(`${(posts ? UNREAD.posts : UNREAD.polls)[s.season]} new`) : ''}<div class="meta">${sub(s, true)}</div></div>${yb(s.season)}${tail(s, true) || '<span></span>'}</div>`).join('')}</div>`
    : `<div class="tiles">${L.map((s) => `<div class="tile" data-year="${s.season}"><span class="big">${s.season}</span><div class="meta">${sub(s, false)}</div><div class="bottom">${yb(s.season)}${tail(s, false)}</div></div>`).join('')}</div>`;
};

let YEAR = { y: null, posts: [], polls: [] };
const postRow = (p) => `<a class="prow ${p.unread ? 'unread' : ''}" href="#post-${p.id}">${p.kind === 'update' && p.week ? `<span class="wk d">Week<b>${p.week}</b></span>` : av(p.author)}<div><div class="ptitle">${esc(p.title || 'Untitled post')}${p.private ? `<span class="privmark" title="Members only">${I.lock}</span>` : ''}${p.unread ? newPill() : ''}</div><div class="meta">${fmtDay(p.created_at)} · ${esc(name(p.author))} ${p.hasPoll ? `<span class="pollmark d">${I.poll} Poll</span>` : ''}</div></div><div class="pstats views-n"><span>${I.chat}${p.comments}</span><span>${I.eye}${p.views}</span></div></a>`;
const postTile = (p) => `<a class="tile" href="#post-${p.id}">${p.cover_url ? `<div class="cover"><img src="${esc(p.cover_url)}" alt=""></div>` : `<div class="top">${av(p.author).replace('class="av"', 'class="av" style="width:44px;height:44px"')}<b>${esc(name(p.author))}</b></div>`}<div class="ptitle" style="font-size:17px">${esc(p.title || 'Untitled post')}</div><div class="bottom"><span class="meta" style="margin:0">${fmtDay(p.created_at)}</span><span class="pstats views-n"><span>${I.chat}${p.comments}</span><span>${I.eye}${p.views}</span></span></div></a>`;
const yearList = () => {
  const y = YEAR.y, fresh = `<div class="empty"><span class="d">${y === CUR ? 'Fresh season' : 'Nothing here'}</span><p>Nothing in ${y} yet.${y === CUR ? (S.tab === 'polls' ? ' Ask the league something.' : ' Kick it off with the first post.') : ''}</p></div>`;
  if (S.tab === 'polls') return YEAR.polls.length ? `<div class="polls ${V() === 'tiles' ? 'tiles' : ''}">${pollList(YEAR.polls)}</div>` : fresh;
  if (!YEAR.posts.length) return fresh;
  return V() === 'list' ? YEAR.posts.map(postRow).join('') : `<div class="tiles">${YEAR.posts.map(postTile).join('')}</div>`;
};

const ROUTE = () => { const h = decodeURIComponent(location.hash.slice(1));
  if (h === '' || h === 'updates') return { page: 'landing', tab: 'posts' };
  if (h === 'polls') return { page: 'landing', tab: 'polls' };
  let m = h.match(/^(polls-)?(\d{4})$/); if (m) return { page: 'year', tab: m[1] ? 'polls' : 'posts', y: m[2] };
  m = h.match(/^post-([\w-]+)$/); if (m) return { page: 'post', tab: 'posts', id: m[1] };
  m = h.match(/^poll-([\w-]+)$/); if (m) return { page: 'poll', tab: 'polls', id: m[1] };
  return { page: 'landing', tab: 'posts' };
};
const hashFor = (tab, y) => y ? (tab === 'polls' ? 'polls-' : '') + y : (tab === 'polls' ? 'polls' : '');

let TOKEN = 0;
async function render() {
  const r = ROUTE(), tok = ++TOKEN;
  S.tab = r.tab; POLLS = {};
  const stale = () => tok !== TOKEN;
  try {
    if (r.page === 'landing') {
      app.innerHTML = `${updHead(true)}<div id="lst">${loading()}</div>`;
      [STATS] = await Promise.all([loadSeasonStats(), loadUnread()]); if (stale()) return;
      $('#lst').innerHTML = landingList(); markTabs();
    } else if (r.page === 'year') {
      const cur = r.y === CUR;
      app.innerHTML = `${updHead(true)}${crumbs(S.tab === 'polls' ? [['Updates', ''], ['Polls', 'polls'], [r.y]] : [['Updates', ''], [r.y]])}
        <div class="yhd"><div class="ydiv"><span>${r.y}</span></div>${cur ? npBar() : ''}</div><div id="lst">${loading()}</div>`;
      const [posts, polls] = await Promise.all([S.tab === 'posts' ? loadPosts(+r.y) : [], S.tab === 'polls' ? loadPolls({ season: +r.y }) : [], loadUnread()]);
      if (stale()) return;
      YEAR = { y: r.y, posts, polls };
      $('#lst').innerHTML = yearList(); markTabs();
    } else if (r.page === 'post') {
      app.innerHTML = `${updHead(false)}${loading()}`;
      await renderPost(r.id, stale);
    } else if (r.page === 'poll') {
      app.innerHTML = `${updHead(false)}${loading()}`;
      const [p] = await loadPolls({ ids: [r.id] }); if (stale()) return;
      if (!p) { app.innerHTML = `${updHead(false)}<div class="empty"><span class="d">Poll not found</span><p>It may have been deleted.</p></div>`; return; }
      S.pcOpen.add(p.id);
      app.innerHTML = `${updHead(false)}${crumbs([['Updates', ''], ['Polls', 'polls'], [String(p.season), 'polls-' + p.season], ['Poll']])}<div class="polls">${pollCard(p)}</div>`;
    }
  } catch (err) {
    if (stale()) return;
    console.error(err);
    app.innerHTML = `${updHead(false)}<div class="empty"><span class="d">Couldn't load this</span><p>${esc(err.message || 'Check your connection and try again.')}</p></div>`;
  }
  requestAnimationFrame(() => placeThumbs(false));
}

async function renderPost(id, stale) {
  const [pr, polls, vw, lk, cm] = await Promise.all([
    sb.from('posts').select('*').eq('id', id).maybeSingle(),
    loadPolls({ post: id }),
    sb.from('post_views').select('member_key, first_viewed_at').eq('post_id', id),
    sb.from('likes').select('*').eq('target_type', 'post').eq('target_id', id),
    sb.from('comments').select('id, author, parent_id, body_html, created_at').eq('post_id', id).order('created_at', { ascending: false }),
  ]);
  if (stale()) return;
  const p = pr.data; CURPOST = p;
  if (!p) { app.innerHTML = `${updHead(false)}<div class="empty"><span class="d">${ME ? 'Post not found' : 'Members only'}</span><p>${ME ? 'It may have been deleted.' : `This post may be for league members only. <a href="${loginLink()}">Log in</a> to see it.`}</p></div>`; return; }
  const viewed = Object.fromEntries((vw.data || []).map((v) => [v.member_key, v.first_viewed_at]));
  if (ME && !viewed[ME.key]) { viewed[ME.key] = new Date().toISOString(); sb.from('post_views').insert({ post_id: id }).then(() => {}); }
  rxLoad('post', [id], lk.data);
  const cms = cm.data || [];
  await loadCmLikes(cms); if (stale()) return;
  const seen = LEAGUE.filter((k) => viewed[k]), missing = LEAGUE.filter((k) => !viewed[k]);
  const notice = missing.length && missing.length <= 3 ? ` ${missing.map(name).join(missing.length === 2 ? ' and ' : ', ')}, you're on notice.` : '';
  const canDel = ME && (p.author === ME.key || isCommish());
  const short = p.kind === 'update' && p.week ? 'Week ' + p.week : (p.title || 'Post');
  const ptop = `<div class="ptop">${privCtl(p, canDel)}<span>${fmtDay(p.created_at)}</span><i>•</i><span class="pt-v">${I.eye}${plural(seen.length, 'view')}</span>${canDel ? `<span class="pown"><button class="pdel" data-editpost title="Edit this post" aria-label="Edit this post">${I.edit}</button><button class="pdel" data-delpost="${p.id}" title="Delete this post" aria-label="Delete this post">${I.trash}</button></span>` : ''}</div>`;
  app.innerHTML = `${updHead(false)}${crumbs([['Updates', ''], [String(p.season), String(p.season)], [short]])}
    <div class="post">
      ${p.kind === 'update' ? `${ptop}<div class="doc" id="updDoc"></div>` : `<article class="mpost"><div class="mp-h">${pFace(p.author, av(p.author))}<div><b>${pName(p.author, esc(name(p.author)))}</b></div>${ptop}</div>${p.title ? `<h2 class="mp-t">${esc(p.title)}</h2>` : ''}<div class="mp-b">${clean(p.body_html)}</div></article>`}
      ${polls.length ? `<section class="blk"><div class="polls">${pollList(polls, false)}</div></section>` : ''}
      <section class="blk"><div class="bh"><h2>ROLL CALL</h2></div>
        <div class="seen d">${LEAGUE.map((k) => `<div class="${viewed[k] ? '' : 'no'}" title="${viewed[k] ? 'Viewed ' + fmtDate(viewed[k]) : 'Not yet'}">${pFace(k, av(k))}<span>${pName(k, esc(name(k)))}</span><small>${viewed[k] ? fmtDate(viewed[k]) : 'Not yet'}</small></div>`).join('')}</div>
        <p class="seencount">${seen.length} of ${LEAGUE.length} have seen it.${esc(notice)}</p></section>
      <div class="acts">${rxBar('post', p.id)}<button class="act" data-gocm>${I.chat}<span>${plural(cms.length, 'comment')}</span></button></div>
      <section class="blk" id="cms"><div class="bh"><h2>COMMENTS</h2></div>
        ${cbox('post:' + p.id)}
        <div class="cms">${thread(cms, true)}</div>
      </section>
    </div>`;
  if (p.kind === 'update') { const f = updateFrame(p.body_html || ''); f.addEventListener('load', () => framePolls(f, polls)); $('#updDoc').append(f); }
}

// public / members-only: a switch for the author and the commish, a label for everyone else
const privCtl = (p, mine) => mine
  ? `<button class="privtog ${p.private ? 'on' : ''}" data-privtog role="switch" aria-checked="${!!p.private}" title="${p.private ? 'Only league members can see this. Tap to make it public.' : 'Anyone can see this. Tap to make it members only.'}"><span class="pv-t"></span>${p.private ? `${I.lock}Private` : 'Public'}</button>`
  : p.private ? `<span class="privlbl">${I.lock}Members only</span>` : '';
async function togglePrivate(btn) {
  const p = CURPOST; if (!p) return;
  const next = !p.private; btn.disabled = true;
  const { error } = await sb.from('posts').update({ private: next }).eq('id', p.id);
  btn.disabled = false;
  if (error) { fail(/private/.test(error.message) ? 'Run database update #3 first' : "Couldn't change it", error); return; }
  p.private = next; btn.outerHTML = privCtl(p, true);
  toast(next ? `${I.lock} Private. Only league members can see this post.` : 'Public. Anyone can see this post.');
}

// ------------------------------------------------------------- composer
const sw = (k, label, on, hint = '') => `<label class="swrow"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><input type="checkbox" class="sw" data-set="${k}" ${on ? 'checked' : ''}></label>`;
const inAWeek = () => { const d = new Date(Date.now() + 7 * 864e5); return d.toLocaleDateString('en-CA'); };
let PBN = 0;
const localDT = (ts) => { const d = new Date(ts), z = (n) => String(n).padStart(2, '0'); return [`${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, `${z(d.getHours())}:${z(d.getMinutes())}`]; };
const pollBuilder = (preset = {}) => { const id = 'pb' + (++PBN), P = preset.poll, ans = preset.ans || ['', ''];
  const [wd, wt] = P?.closes ? localDT(P.closes) : [inAWeek(), '20:00'];
  const aimgOn = !!P && (P.layout === 'grid' || P.opts.some((o) => o.image_url));
  return `<div class="pb" data-pb="${id}" data-layout="${P?.layout || 'list'}">
  <div class="bhd"><span class="d pbn">Poll</span><button class="pbtn ico" data-psettings aria-label="Poll settings" title="Poll settings">${I.gear}</button>${P ? '' : `<button class="pbtn ico" data-rmpoll aria-label="Remove poll" title="Remove poll">${I.trash}</button>`}</div>
  ${preset.presets ? `<div class="presets d"><button data-preset="att">Attendance</button><button data-preset="rule">Rule change</button><button data-preset="yn">Yes / No</button><button data-preset="who">Pick a manager</button></div>` : ''}
  <label class="qimg ${P?.image_url ? 'has' : ''}" ${P?.image_url ? `data-src="${esc(P.image_url)}"` : 'hidden'}><input type="file" accept="image/*" class="fpick" hidden><span class="qi-empty">${I.img}Tap to add an image to the question</span><img alt="" ${P?.image_url ? `src="${esc(P.image_url)}"` : ''}><button class="rmimg" data-rmimg aria-label="Remove image">${I.xc}</button></label>
  <textarea class="pq" rows="1" placeholder="Ask away…" aria-label="Question">${esc(P ? P.question : preset.q || '')}</textarea>
  <div class="pans">${P ? P.opts.map((o, i) => ansRow(i, o.label, o.member_key || '', o.id, o.image_url || '', aimgOn)).join('') : ans.map((a, i) => ansRow(i, a)).join('')}</div>
  <div class="arow"><button class="addans" data-addans>✚ Add answer</button><button class="pbtn memb" data-mempick>${I.people}<span><span class="lg">League </span>members</span></button></div>
  <div class="mempick" hidden><p class="lbl">Tap the members to use as answers.</p><div class="mgrid">${LEAGUE.map((k) => `<button class="mchip" data-mem="${k}"><span class="mw">${av(k)}<span class="mck">${I.mcheck}</span></span><span>${esc(name(k))}</span></button>`).join('')}</div><button class="selall" data-mall>${I.people}<span>Select all</span></button></div>
  <div class="chips"></div>
  <div class="pset" hidden>
    <div class="psh">${seg('pst', [['layout', 'Layout'], ['settings', 'Settings']], 'layout', 'pseg')}</div>
    <div class="pp" data-pp="layout">
      <h4>Question</h4>${sw('qimg', 'Add an image to the question', !!P?.image_url)}
      <h4>Answers</h4><div class="lay"><button class="${P?.layout === 'grid' ? '' : 'on'}" data-lay="list">${I.laylist}<span>List</span></button><button class="${P?.layout === 'grid' ? 'on' : ''}" data-lay="grid">${I.laygrid}<span>Grid</span></button></div>
      ${sw('aimg', 'Add an image to each answer', aimgOn)}
    </div>
    <div class="pp" data-pp="settings" hidden>
      <h4>Voting</h4>${sw('multi', 'Allow multiple answers', !!P?.multi)}${sw('anon', 'Anonymous until voting closes', !!(P ? P.anon : preset.anon), 'Nobody sees who voted for what until voting closes')}
      ${sw('timer', 'Close voting at a set time', !!(P ? P.closes : preset.timer), 'Shows the closing date on the poll')}
      <div class="when" ${(P ? P.closes : preset.timer) ? '' : 'hidden'}><input type="date" value="${wd}" aria-label="Closing date"><input type="time" value="${wt}" aria-label="Closing time"></div>
      <h4>Results</h4><p class="lbl">Who can see the results?</p>
      <div class="radios">${[['everyone', 'Everyone'], ['voters', 'Voters (after they vote)'], ['me', 'Only me']].map(([v, l]) => `<label><input type="radio" name="res-${id}" value="${v}" ${v === (P?.results || 'everyone') ? 'checked' : ''}> ${l}</label>`).join('')}</div>
      ${sw('count', 'Show vote count', P ? P.show_count : true)}${sw('who', 'Show what each person voted for', P ? P.show_who : true)}
    </div>
  </div>
</div>`; };
const ansRow = (i, v = '', mem = '', oid = '', img = '', show = false) => `<div class="ans" ${mem ? `data-m="${mem}"` : ''} ${oid ? `data-oid="${oid}"` : ''} ${img ? `data-src="${esc(img)}"` : ''}><span class="grip" aria-label="Drag to reorder" title="Drag to reorder">${I.grip}</span><label class="aimg ${mem ? 'face' : ''} ${img ? 'has' : ''}" ${mem || img || show ? '' : 'hidden'} title="Add an image">${mem ? face(mem) : `<input type="file" accept="image/*" class="fpick" hidden>${I.img}<img alt="" ${img ? `src="${esc(img)}"` : ''}>`}</label><input placeholder="Answer ${i + 1}" aria-label="Answer ${i + 1}" value="${esc(v)}"><button class="rmans" data-rmans aria-label="Remove answer">${I.xc}</button></div>`;
const renumber = (rt) => { rt.querySelectorAll('.pb').forEach((pb, i, all) => { pb.querySelector('.pbn').textContent = all.length > 1 ? `Poll ${i + 1}` : 'Poll'; });
  rt.querySelectorAll('.pans').forEach((pa) => pa.querySelectorAll('input:not(.fpick)').forEach((inp, i) => { inp.placeholder = `Answer ${i + 1}`; inp.setAttribute('aria-label', `Answer ${i + 1}`); })); };
const chips = (pb) => { const c = []; const q = (k) => pb.querySelector(`[data-set="${k}"]`).checked;
  if (pb.dataset.layout === 'grid') c.push('Grid'); if (q('multi')) c.push('Multiple answers'); if (q('anon')) c.push(`${I.lock}Anonymous until close`);
  if (q('timer')) { const v = closesAt(pb); c.push(`${I.clock}Closes ${v ? closeText(v) : '—'}`); }
  const r = pb.querySelector('.radios input:checked').value; if (r !== 'everyone') c.push(r === 'voters' ? 'Results after voting' : 'Only you see results');
  pb.querySelector('.chips').innerHTML = c.map((x) => `<span>${x}</span>`).join(''); };
const closesAt = (pb) => { const w = pb.querySelectorAll('.when input'); return w[0].value && w[1].value ? new Date(w[0].value + 'T' + w[1].value).getTime() : null; };
const syncMem = (pb) => { const pa = pb.querySelector('.pans'); let n = 0;
  pb.querySelectorAll('.mchip[data-mem]').forEach((c) => { const on = !!pa.querySelector(`[data-m="${c.dataset.mem}"]`); c.classList.toggle('on', on); n += on; });
  const sa = pb.querySelector('.selall'), all = n === LEAGUE.length; sa.classList.toggle('on', all); sa.querySelector('span').textContent = all ? 'Clear all' : 'Select all'; };
initDrag(renumber);

const pollPane = (kind) => `<div class="pslot" data-slot="${kind}">${kind === 'poll' ? pollBuilder() : ''}</div><button class="btn ghost d addpoll" data-addpoll="${kind}">${I.poll} ${kind === 'poll' ? 'Add another poll' : 'Add a poll'}</button>`;
const composer = (tab) => `<div class="scrim upd-layer" id="scrim"><div class="sheet" role="dialog" aria-label="New post">
  <div class="sh">${av(ME.key)}<h2 class="ctitle">${tab === 'poll' ? 'NEW POLL' : 'NEW POST'}</h2><button class="x" data-close aria-label="Close">${I.xc}</button></div>
  <div class="cbody">
  <div class="draftnote" hidden><span>Your draft is back, right where you left it.</span><button data-startover>Start over</button></div>
  <div class="ctabs">${seg('ctab', [['post', `<span class="ci">${I.feed}</span>Post`], ['poll', `<span class="ci">${I.bars}</span>Poll`], ...(isCommish() ? [['html', 'Commish update']] : [])], tab, 'cseg')}</div>
  <div class="cp" data-cp="post" ${tab === 'post' ? '' : 'hidden'}>
    <div class="field"><input class="ptl" placeholder="Title (optional)" aria-label="Title"></div>
    ${rte("What's on your mind?")}
    ${sw('priv', 'Members only', false, 'Hide it from anyone who isn’t logged in. You can change this later.')}
    ${pollPane('post')}
  </div>
  <div class="cp" data-cp="poll" ${tab === 'poll' ? '' : 'hidden'}>
    ${pollPane('poll')}
  </div>
  ${isCommish() ? `<div class="cp" data-cp="html" ${tab === 'html' ? '' : 'hidden'}>
    <div class="field"><label class="d" for="ht">Headline for the list</label><input id="ht" placeholder="Week 13 Update: ${CUR}"></div>
    <label class="drop" for="hf"><strong>Drop your update's .html file here</strong><span class="hf-name">or tap to pick it. You'll see a preview below before it goes live.</span><input type="file" accept=".html,.htm,text/html" id="hf" hidden></label>
    <div class="hprev" hidden></div>
    ${sw('priv', 'Members only', true, 'Hide it from anyone who isn’t logged in. You can change this later.')}
    ${pollPane('html')}
  </div>` : ''}
  </div>
  <div class="foot2"><label class="notify"><input type="checkbox" class="mk" checked><span>${I.bell}Notify the league<small>On the site now; email alerts are coming soon</small></span></label><button class="btn d" data-publish>Publish</button></div>
</div></div>`;
let DRAFT = null, HTMLDOC = '', PE = null;
const openComposer = (tab) => {
  if (!ME) { location.href = loginLink(); return; }
  const m = $('#modal'); document.querySelectorAll('.toast').forEach((x) => x.remove());
  if (DRAFT) { m.innerHTML = ''; m.append(DRAFT); DRAFT = null; m.querySelector('.draftnote').hidden = false; const pv = m.querySelector('.hprev'); if (pv && HTMLDOC) drawPage(pv, !!pv.querySelector('[data-pageedit]')?.checked); }
  else { m.innerHTML = composer(tab); HTMLDOC = ''; PE = null; }
  document.documentElement.classList.add('upd-lock');
  requestAnimationFrame(() => placeThumbs(false));
};
const closeComposer = () => { PE?.close(); PE = null; $('#modal').innerHTML = ''; document.documentElement.classList.remove('upd-lock'); };
const setTab = (tab, quiet) => { const sh = $('#modal .sheet'); if (!sh) return;
  const b = sh.querySelector(`[data-ctab="${tab}"]`); if (!b) return; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  sh.querySelectorAll('.cp').forEach((c) => { c.hidden = c.dataset.cp !== tab; }); sh.querySelector('.ctitle').textContent = tab === 'poll' ? 'NEW POLL' : 'NEW POST'; placeThumbs(!quiet); };

async function upload(file) {
  if (file.size > 20 * 1048576) throw new Error('files must be under 20 MB');
  const ext = (file.name.match(/\.(\w{1,8})$/) || [, 'bin'])[1].toLowerCase();
  const path = `${ME.key}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('uploads').upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw error;
  return sb.storage.from('uploads').getPublicUrl(path).data.publicUrl;
}

// read the poll builders in a pane into rows ready to save (uploads their images)
async function collectPolls(pane, orig = null) {
  const out = [];
  for (const pb of pane.querySelectorAll('.pb')) {
    const q = pb.querySelector('.pq').value.trim();
    const rows = [...pb.querySelectorAll('.ans')].map((r) => ({ id: r.dataset.oid || null, label: r.querySelector('input:not(.fpick)').value.trim(), member_key: r.dataset.m || null, file: r.querySelector('.fpick')?.files[0] || null, image_url: r.dataset.src || null })).filter((a) => a.label);
    if (!q && !rows.length) continue;
    if (!q) throw new Error('Each poll needs a question');
    if (rows.length < 2) throw new Error(`"${q}" needs at least 2 answers`);
    const set = (k) => pb.querySelector(`[data-set="${k}"]`).checked;
    const timer = set('timer'), closes = timer ? closesAt(pb) : null;
    if (timer && (!closes || closes <= Date.now()) && !(orig && orig.closes === closes)) throw new Error(`Pick a closing time in the future for "${q}"`);
    const qf = set('qimg') ? pb.querySelector('.qimg .fpick').files[0] : null, qold = set('qimg') ? pb.querySelector('.qimg').dataset.src || null : null;
    out.push({
      poll: { question: q, layout: pb.dataset.layout, multi: set('multi'), anon: set('anon'), results: pb.querySelector('.radios input:checked').value,
        show_count: set('count'), show_who: set('who'), closes_at: closes ? new Date(closes).toISOString() : null, image_url: qf ? await upload(qf) : qold },
      options: await Promise.all(rows.map(async (a, i) => ({ id: a.id, position: i, label: a.label, member_key: a.member_key, image_url: a.file ? await upload(a.file) : a.image_url }))),
    });
  }
  return out;
}
async function savePolls(list, postId, notify) {
  for (const [i, { poll, options }] of list.entries()) {
    const { data, error } = await sb.from('polls').insert({ ...poll, post_id: postId, position: i, notify }).select('id').single();
    if (error) throw error;
    const r = await sb.from('poll_options').insert(options.map(({ id, ...o }) => ({ ...o, poll_id: data.id })));
    if (r.error) throw r.error;
  }
}
const firstImg = (html) => (html.match(/<img[^>]+src="(https?:[^"]+)"/i) || [])[1] || null;

async function publish(btn) {
  const sh = $('#modal .sheet'), tab = sh.querySelector('[data-ctab].on').dataset.ctab, pane = sh.querySelector(`[data-cp="${tab}"]`);
  const notify = sh.querySelector('.notify input').checked;
  btn.disabled = true; btn.textContent = 'Publishing…';
  try {
    const polls = await collectPolls(pane);
    let goto;
    if (tab === 'poll') {
      if (!polls.length) throw new Error('Write a question and at least 2 answers');
      await savePolls(polls, null, notify);
      goto = 'polls-' + CUR;
    } else {
      let row;
      if (tab === 'post') {
        const ed = pane.querySelector('.edit'), title = pane.querySelector('.ptl').value.trim();
        if (uploading(ed)) throw new Error('A photo is still uploading. Give it a second');
        if (isEmpty(ed) && !title && !polls.length) throw new Error('Write something first');
        const body = isEmpty(ed) ? '' : ed.innerHTML;
        row = { kind: 'post', title: title || null, body_html: body, cover_url: firstImg(body), notify };
        if (pane.querySelector('[data-set=priv]').checked) row.private = true;
      } else {
        const title = pane.querySelector('#ht').value.trim();
        if (!title) throw new Error('Add a headline for the list');
        if (!HTMLDOC) throw new Error("Add your update's .html file");
        pageBusy();
        if (inlineSlots(HTMLDOC).length && !(await inlineReady())) throw new Error('This update has picks built in. Run database update #8 first');
        const wk = title.match(/week\s*(\d{1,2})/i);
        row = { kind: 'update', title, week: wk ? +wk[1] : null, body_html: HTMLDOC, cover_url: firstImg(HTMLDOC), notify };
        if (pane.querySelector('[data-set=priv]').checked) row.private = true;
      }
      const { data, error } = await sb.from('posts').insert(row).select('id').single();
      if (error) throw error;
      await savePolls(polls, data.id, notify);
      if (tab === 'html') await saveInlinePolls(data.id, HTMLDOC);
      goto = 'post-' + data.id;
    }
    DRAFT = null; closeComposer();
    toast(notify ? `${I.bell} Published. The league has been notified.` : 'Published.');
    if (location.hash.slice(1) === goto) render(); else location.hash = goto;
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Publish';
    toast(esc(err.message || "Couldn't publish. Try again"));
  }
}

// ------------------------------------------------- edit after publishing
let EDIT = null;
const editSheet = (title, inner) => `<div class="scrim upd-layer" id="scrim"><div class="sheet" role="dialog" aria-label="${title}">
  <div class="sh">${av(ME.key)}<h2 class="ctitle">${title}</h2><button class="x" data-closeedit aria-label="Close">${I.xc}</button></div>
  <div class="cbody">${inner}</div>
  <div class="foot2"><span class="enote">Changes show for everyone right away. Nobody gets notified.</span><button class="btn d" data-saveedit>Save changes</button></div></div></div>`;
function openEdit(kind, obj) {
  EDIT = { kind, obj }; HTMLDOC = '';
  const m = $('#modal');
  if (kind === 'poll') {
    m.innerHTML = editSheet('EDIT POLL', `<div class="cp" data-cp="poll"><div class="pslot">${pollBuilder({ poll: obj })}</div></div>`);
    const pb = m.querySelector('.pb'); chips(pb); syncMem(pb); const q = pb.querySelector('.pq'); q.style.height = q.scrollHeight + 'px';
  } else if (obj.kind === 'update') {
    HTMLDOC = obj.body_html || '';
    m.innerHTML = editSheet('EDIT UPDATE', `<div class="cp" data-cp="html">
      <div class="field"><label class="d" for="ht">Headline for the list</label><input id="ht" value="${esc(obj.title || '')}"></div>
      <label class="drop" for="hf"><strong>Drop a new .html file to replace it</strong><span class="hf-name">or tap to pick one. Leave it to keep the current update.</span><input type="file" accept=".html,.htm,text/html" id="hf" hidden></label>
      <div class="hprev"></div></div>`);
    drawPage(m.querySelector('.hprev'));
  } else {
    m.innerHTML = editSheet('EDIT POST', `<div class="cp" data-cp="post"><div class="field"><input class="ptl" placeholder="Title (optional)" aria-label="Title" value="${esc(obj.title || '')}"></div>${rte("What's on your mind?")}</div>`);
    m.querySelector('.edit').innerHTML = DOMPurify.sanitize(obj.body_html || '', { ADD_ATTR: ['target', 'contenteditable'] });
  }
  document.documentElement.classList.add('upd-lock');
  requestAnimationFrame(() => placeThumbs(false));
}
async function saveEdit(btn) {
  const { kind, obj } = EDIT, pane = $('#modal .cp');
  btn.disabled = true; btn.textContent = 'Saving…';
  try {
    if (kind === 'poll') {
      const [one] = await collectPolls(pane, obj);
      if (!one) throw new Error('Write a question and at least 2 answers');
      const keep = new Set(one.options.filter((o) => o.id).map((o) => o.id));
      const gone = obj.opts.filter((o) => !keep.has(o.id));
      if (gone.length && !confirm(`Remove ${gone.map((o) => `"${o.label}"`).join(', ')}? Any votes for ${gone.length > 1 ? 'those answers' : 'it'} go too.`)) throw new Error('Nothing saved');
      let r = await sb.from('polls').update(one.poll).eq('id', obj.id); if (r.error) throw r.error;
      if (gone.length) { r = await sb.from('poll_options').delete().in('id', gone.map((o) => o.id)); if (r.error) throw r.error; }
      for (const { id, ...o } of one.options) {
        r = id ? await sb.from('poll_options').update(o).eq('id', id) : await sb.from('poll_options').insert({ ...o, poll_id: obj.id });
        if (r.error) throw r.error;
      }
      closeComposer(); toast('Poll saved.'); refreshPoll(obj.id);
      return;
    }
    let row;
    if (obj.kind === 'update') {
      pageBusy();
      const title = pane.querySelector('#ht').value.trim(); if (!title) throw new Error('Add a headline for the list');
      const wk = title.match(/week\s*(\d{1,2})/i);
      row = { title, week: wk ? +wk[1] : null, body_html: HTMLDOC, cover_url: firstImg(HTMLDOC) };
    } else {
      const ed = pane.querySelector('.edit'), title = pane.querySelector('.ptl').value.trim();
      if (uploading(ed)) throw new Error('A photo is still uploading. Give it a second');
      const body = isEmpty(ed) ? '' : ed.innerHTML;
      row = { title: title || null, body_html: body, cover_url: firstImg(body) };
    }
    const { error } = await sb.from('posts').update({ ...row, updated_at: new Date().toISOString() }).eq('id', obj.id);
    if (error) throw error;
    if (obj.kind === 'update' && inlineSlots(HTMLDOC).length && await inlineReady()) await saveInlinePolls(obj.id, HTMLDOC);
    closeComposer(); toast('Post saved.'); render();
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Save changes';
    if (err.message !== 'Nothing saved') toast(esc(err.message || "Couldn't save. Try again"));
  }
}

// the update in the composer / edit sheet: a preview (picks drawn in), or with "Edit page" on, the page itself to change
// words and pictures on (page-edit.js). Every change lands in HTMLDOC, which is what Publish / Save sends.
function drawPage(pv, on = false) {
  PE?.close(); PE = null; pv.hidden = false;
  const linked = /^https:\/\/\S+$/.test(HTMLDOC.trim());   // an old Wix update lives in 440-data, so it can't be changed here
  const n = inlineSlots(HTMLDOC).length;
  pv.innerHTML = `<div class="pe-bar">${linked ? '<p class="lbl">Preview</p>' : `<label class="pe-sw"><input type="checkbox" class="sw" data-pageedit ${on ? 'checked' : ''}><span>Edit page</span></label><button class="btn ghost d" data-pagepic>${PIC_ICON}Add picture</button>`}
    <p class="pe-hint">${on ? 'Tap text to type. Tap a picture to swap, size or remove it.' : ''}</p></div>
    ${n && !on ? `<p class="lbl">${n} ${n === 1 ? 'pick' : 'picks'} built into this update. ${$('#modal [data-saveedit]') ? 'New ones go live when you save.' : 'They go live inside it when you publish.'}</p>` : ''}<div class="pe-page"></div>`;
  const box = pv.querySelector('.pe-page');
  if (linked || !on) { const fr = updateFrame(HTMLDOC); previewFramePolls(fr, HTMLDOC); box.append(fr); if (linked) return; }
  if (on) {
    PE = pageEditor({ box, html: HTMLDOC, upload: (f) => uploadPicture(sb, ME.key, f), onChange: () => { if (PE && !PE.busy) HTMLDOC = PE.html(); }, onError: (t) => toast(esc(t)) });
    PE.setEdit(true);
  }
}
const pageBusy = () => { if (PE?.busy) throw new Error('A picture is still uploading. Give it a second'); if (PE) HTMLDOC = PE.html(); };

function loadHtmlFile(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    HTMLDOC = String(r.result);
    const sh = $('#modal .sheet'); if (!sh) return;
    sh.querySelector('.hf-name').textContent = `${file.name} · tap to swap it`;
    const pv = sh.querySelector('.hprev'); pv.hidden = false; drawPage(pv);
    const ht = sh.querySelector('#ht'); if (!ht.value) { const t = HTMLDOC.match(/<title>([^<]*)<\/title>/i); if (t) ht.value = t[1].trim(); }
  };
  r.readAsText(file);
}

// --------------------------------------------------------- new season
const seasonSheet = () => { const n = +CUR + 1; return `<div class="scrim soft upd-layer" id="wscrim"><div class="sheet who ns-sheet" role="dialog" aria-label="Start a new season"><div class="sh"><h2>Start the ${n} season?</h2><button class="x" data-closewho aria-label="Close">${I.xc}</button></div>
  <div class="ns-body"><p>New posts and polls will go into <b>${n}</b>. The ${CUR} season moves to the archive: still readable, and comments and likes stay open.</p><p class="tp-note">Do this once the ${CUR} season is wrapped up (after the payouts), not on January 1.</p>
  <div class="cb-foot"><button class="btn ghost d" data-closewho>Not yet</button><button class="btn d" data-startseason>Start ${n}</button></div></div></div></div>`; };

// ---------------------------------------------------------------- clicks
const refreshList = () => { const l = $('#lst'); if (!l) return; l.innerHTML = ROUTE().page === 'year' ? yearList() : landingList(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.rx-pick').forEach((x) => x.remove()); });
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button,a[data-crumb],[data-year],label.swrow');
  if (!t || !t.closest('.hmore')) document.querySelectorAll('.hmenu').forEach((m) => { m.hidden = true; m.previousElementSibling.setAttribute('aria-expanded', false); });
  if (!t || !t.closest('.rx-pick,[data-rxadd]')) document.querySelectorAll('.rx-pick').forEach((x) => x.remove());
  if (!t) { if (e.target.id === 'wscrim') $('#modal2').innerHTML = ''; return; }
  if (t.matches('label.swrow') || !t.closest('#upd,#modal,#modal2')) return;
  const d = t.dataset;
  if (d.crumb !== undefined) { e.preventDefault(); const h = d.crumb; if (location.hash.slice(1) === h) render(); else location.hash = h; scrollTo(0, 0); return; }
  if (d.new !== undefined) { e.stopPropagation(); openComposer(isCommish() ? 'html' : 'post'); return; }
  if (d.newpoll !== undefined) { e.stopPropagation(); openComposer('poll'); return; }
  if (d.ctab) { setTab(d.ctab); return; }
  if (d.close !== undefined) { const s = $('#modal .scrim'); if (s) { DRAFT = s; s.remove(); document.documentElement.classList.remove('upd-lock'); toast('Draft saved. Open New post or New poll to pick it back up.'); } return; }
  if (d.startover !== undefined) { const tab = $('#modal [data-ctab].on').dataset.ctab; $('#modal').innerHTML = composer(tab); HTMLDOC = ''; PE = null; requestAnimationFrame(() => placeThumbs(false)); return; }
  if (d.publish !== undefined) { publish(t); return; }
  if (d.editpost !== undefined) { if (CURPOST) openEdit('post', CURPOST); return; }
  if (d.editpoll) { if (POLLS[d.editpoll]) openEdit('poll', POLLS[d.editpoll]); return; }
  if (d.saveedit !== undefined) { saveEdit(t); return; }
  if (d.pagepic !== undefined) { if (!PE) drawPage(t.closest('.hprev'), true); PE?.addPicture(); return; }
  if (d.closeedit !== undefined) { closeComposer(); EDIT = null; return; }
  if (d.addpoll) { const s = t.parentElement.querySelector(`[data-slot="${d.addpoll}"]`); s.insertAdjacentHTML('beforeend', pollBuilder({ presets: d.addpoll === 'html' })); renumber(s); requestAnimationFrame(() => placeThumbs(false)); s.lastElementChild.querySelector('.pq').focus(); return; }
  if (d.rmpoll !== undefined) { const s = t.closest('.pslot'); t.closest('.pb').remove(); renumber(s); return; }
  if (d.addans !== undefined) { const pa = t.closest('.pb').querySelector('.pans'); pa.insertAdjacentHTML('beforeend', ansRow(pa.children.length)); const pb = t.closest('.pb'); pa.lastElementChild.querySelector('.aimg').hidden = !pb.querySelector('[data-set=aimg]').checked && pb.dataset.layout !== 'grid'; pa.lastElementChild.querySelector('input:not(.fpick)').focus(); return; }
  if (d.rmimg !== undefined) { e.preventDefault(); const box = t.closest('.qimg'); box.classList.remove('has'); box.querySelector('img').removeAttribute('src'); box.querySelector('input').value = ''; delete box.dataset.src; return; }
  if (d.mempick !== undefined) { const mp = t.closest('.pb').querySelector('.mempick'); mp.hidden = !mp.hidden; t.classList.toggle('on', !mp.hidden); return; }
  if (d.mem || d.mall !== undefined) { const pb = t.closest('.pb'); const pa = pb.querySelector('.pans');
    const has = (k) => pa.querySelector(`[data-m="${k}"]`);
    const add = (k) => { if (has(k)) return; pa.querySelectorAll('.ans:not([data-m])').forEach((r) => { if (!r.querySelector('input:not(.fpick)').value.trim()) r.remove(); }); pa.insertAdjacentHTML('beforeend', ansRow(pa.children.length, name(k), k)); };
    const del = (k) => { const r = has(k); if (r) r.remove(); };
    if (d.mem) { has(d.mem) ? del(d.mem) : add(d.mem); } else { const all = LEAGUE.every(has); LEAGUE.forEach(all ? del : add); }
    while (pa.children.length < 2) pa.insertAdjacentHTML('beforeend', ansRow(pa.children.length));
    syncMem(pb); renumber(pb); return; }
  if (d.rmans !== undefined) { const pa = t.closest('.pans'); const pb = t.closest('.pb'), row = t.closest('.ans'); if (pa.children.length > 2) row.remove(); else { row.insertAdjacentHTML('afterend', ansRow(0)); row.remove(); const g = pb.dataset.layout === 'grid' || pb.querySelector('[data-set=aimg]').checked; pa.querySelectorAll('.ans:not([data-m]) .aimg').forEach((a) => { a.hidden = !g; }); } renumber(pb); syncMem(pb); return; }
  if (d.psettings !== undefined) { const ps = t.closest('.pb').querySelector('.pset'); ps.hidden = !ps.hidden; t.classList.toggle('on', !ps.hidden); requestAnimationFrame(() => placeThumbs(false)); return; }
  if (d.pst) { slide(t); const pb = t.closest('.pb'); pb.querySelectorAll('.pp').forEach((p) => { p.hidden = p.dataset.pp !== d.pst; }); return; }
  if (d.lay) { const pb = t.closest('.pb'); pb.dataset.layout = d.lay; pb.querySelector('[data-set=aimg]').checked = d.lay === 'grid'; pb.querySelectorAll('.aimg').forEach((a) => { a.hidden = d.lay !== 'grid' && !pb.querySelector('[data-set=aimg]').checked && !a.classList.contains('face'); }); t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t)); chips(pb); return; }
  if (d.preset) { const pb = t.closest('.pb'); const wk = (YEAR.posts.find((p) => p.week)?.week || 0) + 1;
    const P = { att: [`Week ${wk} attendance: did you read it?`, ['Read every word', 'Skimmed for my name', 'Coyne']], rule: ['Rule change: ', ['Yes', 'No']], yn: ['', ['Yes', 'No']], who: ['', []] }[d.preset];
    pb.querySelector('.pq').value = P[0]; pb.querySelector('.pans').innerHTML = d.preset === 'who' ? LEAGUE.map((k, i) => ansRow(i, name(k), k)).join('') : P[1].map((a, i) => ansRow(i, a)).join('');
    if (d.preset === 'who') { pb.querySelector('.mempick').hidden = false; pb.querySelector('[data-mempick]').classList.add('on'); } syncMem(pb);
    if (d.preset === 'rule') { pb.querySelector('[data-set=anon]').checked = true; pb.querySelector('[data-set=timer]').checked = true; pb.querySelector('.when').hidden = false; }
    chips(pb); pb.querySelector('.pq').focus(); return; }
  if (d.who) { const [id, j] = d.who.split(':'); $('#modal2').innerHTML = whoSheet(id, +j); return; }
  if (d.hdots !== undefined) { const m = t.nextElementSibling; m.hidden = !m.hidden; t.setAttribute('aria-expanded', !m.hidden); return; }
  if (d.privtog !== undefined) { togglePrivate(t); return; }
  if (d.newseason !== undefined) { t.closest('.hmenu')?.setAttribute('hidden', ''); $('#modal2').innerHTML = seasonSheet(); return; }
  if (d.startseason !== undefined) { t.disabled = true; const { data, error } = await sb.rpc('start_season'); if (error) { t.disabled = false; fail("Couldn't start the season", error); return; }
    $('#modal2').innerHTML = ''; await loadBasics(); toast(`The ${data} season is open. ${data - 1} moved to the archive.`); location.hash = ''; render(); return; }
  if (d.closewho !== undefined) { $('#modal2').innerHTML = ''; return; }
  if (d.vote) { const [id, j] = d.vote.split(':'); vote(id, +j); return; }
  if (d.tab) { if (S.tab === d.tab) return; slide(t); const r = ROUTE(); const tab = d.tab;
    setTimeout(() => { location.hash = hashFor(tab, r.page === 'year' ? r.y : null); scrollTo(0, 0); }, 300); return; }
  if (d.view) { if (S.view === d.view) return; S.view = d.view; try { localStorage.setItem('upd-view', S.view); } catch (err) {} slide(t); setTimeout(refreshList, 180); return; }
  if (d.pcm) { const id = d.pcm, th = t.closest('.poll').querySelector('.pthread'); th.hidden = !th.hidden; th.hidden ? S.pcOpen.delete(id) : S.pcOpen.add(id); t.classList.toggle('on', !th.hidden); return; }
  if (d.gocm !== undefined) { $('#cms').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (d.cbopen !== undefined) { const bx = t.closest('.cbox'); t.hidden = true; bx.querySelector('.cb-full').hidden = false; bx.querySelector('.edit').focus(); return; }
  if (d.cbcancel !== undefined) { const bx = t.closest('.cbox'); if (bx.dataset.parent) { bx.remove(); closePops(); return; } bx.querySelector('.cb-full').hidden = true; bx.querySelector('.cb-prompt').hidden = false; closePops(); return; }
  if (d.cbpost !== undefined) { postComment(t.closest('.cbox')); return; }
  if (d.rxmain !== undefined) { const key = t.closest('.rx').dataset.rx; setRx(key, ME && RXS[key]?.[ME.key] ? null : 'heart'); return; }
  if (d.rxadd !== undefined) { if (!ME) { setRx(t.closest('.rx').dataset.rx, null); return; } const rx = t.closest('.rx'), open = rx.querySelector('.rx-pick');
    document.querySelectorAll('.rx-pick').forEach((x) => x.remove()); if (!open) { rx.insertAdjacentHTML('beforeend', rxPicker(RXS[rx.dataset.rx]?.[ME.key])); rx.querySelector('.rx-pick button').focus(); } return; }
  if (d.rxpick) { const key = t.closest('.rx').dataset.rx; setRx(key, RXS[key]?.[ME?.key] === d.rxpick ? null : d.rxpick); return; }
  if (d.rxwho !== undefined) { $('#modal2').innerHTML = rxSheet(t.closest('.rx').dataset.rx); return; }
  if (d.reply) {
    if (!ME) { toast(`<a href="${loginLink()}" style="color:inherit">Log in</a> to reply.`); return; }
    const cm = document.querySelector(`.cm[data-cid="${d.reply}"]`); if (!cm) return;
    const reps = cm.querySelector('.replies'); let bx = reps.querySelector(':scope > .cbox');
    if (!bx) {
      const main = cm.closest('#cms, .pthread').querySelector(':scope > .cbox');
      reps.insertAdjacentHTML('beforeend', cbox(main.dataset.cbox)); bx = reps.lastElementChild; bx.dataset.parent = d.reply; bx.classList.add('rbox');
      bx.querySelector('[data-cbpost]').textContent = 'Reply';
    }
    bx.querySelector('.cb-prompt').hidden = true; bx.querySelector('.cb-full').hidden = false;
    const ed = bx.querySelector('.edit'), who = t.closest('.cm.rep');
    if (who && !ed.textContent.trim()) ed.innerHTML = `<b>@${esc(t.closest('.cm').querySelector('strong').textContent)}</b>&nbsp;`;
    ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
    return;
  }
  if (d.delcm) { if (!confirm(t.closest('.cm').querySelector('.replies .cm') ? 'Delete this comment and its replies?' : 'Delete this comment?')) return; const { error } = await sb.from('comments').delete().eq('id', d.delcm); if (error) { fail("Couldn't delete", error); return; }
    const row = t.closest('.cm'), poll = t.closest('.poll'); row.remove();
    if (poll && POLLS[poll.dataset.pid]) { const p = POLLS[poll.dataset.pid]; p.comments = p.comments.filter((c) => c.id !== d.delcm && c.parent_id !== d.delcm); poll.querySelector('[data-pcm] span').textContent = plural(p.comments.length, 'comment'); }
    else { const b = $('[data-gocm] span'); if (b) b.textContent = plural($('#cms .cms').querySelectorAll('.cm').length, 'comment'); }
    return; }
  if (d.delpost) { if (!confirm('Delete this post, its polls, votes and comments? This can’t be undone.')) return; const p = await sb.from('posts').select('season').eq('id', d.delpost).single(); const { error } = await sb.from('posts').delete().eq('id', d.delpost); if (error) { fail("Couldn't delete", error); return; } toast('Post deleted.'); location.hash = String(p.data?.season || CUR); return; }
  if (d.delpoll) { if (!confirm('Delete this poll and all its votes and comments? This can’t be undone.')) return; const { error } = await sb.from('polls').delete().eq('id', d.delpoll); if (error) { fail("Couldn't delete", error); return; } toast('Poll deleted.'); document.querySelectorAll(`.poll[data-pid="${d.delpoll}"]`).forEach((c) => c.remove()); return; }
  if (d.year) { location.hash = hashFor(S.tab, d.year); scrollTo(0, 0); return; }
});
document.addEventListener('input', (e) => { if (e.target.matches('.pq')) { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px'; } });
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-pageedit]')) { if (PE?.busy) { e.target.checked = true; toast('Hang on, a picture is still uploading.'); return; } drawPage(e.target.closest('.hprev'), e.target.checked); return; }
  if (e.target.id === 'hf') { loadHtmlFile(e.target.files[0]); return; }
  if (e.target.matches('.fpick') && e.target.files[0]) { const box = e.target.parentElement, img = box.querySelector('img'); img.src = URL.createObjectURL(e.target.files[0]); box.classList.add('has'); return; }
  const pb = e.target.closest('.pb'); if (!pb) return;
  const k = e.target.dataset.set;
  if (k === 'qimg') pb.querySelector('.qimg').hidden = !e.target.checked;
  if (k === 'aimg') pb.querySelectorAll('.aimg:not(.face)').forEach((a) => { a.hidden = !e.target.checked && pb.dataset.layout !== 'grid'; });
  if (k === 'timer') pb.querySelector('.when').hidden = !e.target.checked;
  chips(pb);
});
// drag an .html file onto the drop box
document.addEventListener('dragover', (e) => { const dz = e.target.closest?.('.drop'); if (dz) { e.preventDefault(); dz.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { e.target.closest?.('.drop')?.classList.remove('over'); });
document.addEventListener('drop', (e) => { const dz = e.target.closest?.('.drop'); if (!dz) return; e.preventDefault(); dz.classList.remove('over'); loadHtmlFile(e.dataTransfer.files[0]); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal2').innerHTML) $('#modal2').innerHTML = ''; });

// live: when votes change on a poll that's on screen, redraw it
let liveT = {};
sb.channel('upd-votes').on('postgres_changes', { event: '*', schema: 'public', table: 'votes' }, (ev) => {
  const id = ev.new?.poll_id || ev.old?.poll_id; if (!id || !POLLS[id]) return;
  clearTimeout(liveT[id]); liveT[id] = setTimeout(() => refreshPoll(id), 500);
}).subscribe();

// --------------------------------------------------------------- start
initEditor({ upload, toast });
addEventListener('hashchange', render);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { placeThumbs(false); if (ROUTE().page !== 'post') refreshList(); }, 150); });
document.fonts && document.fonts.ready.then(() => placeThumbs(false));
// signing in or out in the header redraws the page for the new person
addEventListener('s4-auth', async () => { ME = await currentMember({ fresh: true }); render(); });
loadBasics().then(render).catch((err) => { console.error(err); app.innerHTML = `<div class="empty"><span class="d">Couldn't load Updates</span><p>${esc(err.message || '')}</p></div>`; });
