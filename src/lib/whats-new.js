// Home page "What's new" strip: the latest weekly update (opens in Updates) and
// the newest live poll, which opens right here so the guys can vote from home.
// NEW shows until you've opened the update / voted in the poll.
import { sb, currentMember } from './supabase.js';
import { unread, opened } from './notices.js';
import { I } from './updates/icons.js';
import { DATA_URL } from '../data/pages.js';
import { PRESS, WASHERS, PONG } from '../data/league.js';
import { remindNow } from './td-status.js';
import rpsArt from '../components/icons/rps-hand.svg?raw';

const box = document.getElementById('wn');
// the notices' icons share one line weight and sit in the middle of their circle
const FEED_IC = I.feed.replace('stroke-width="2.4"', 'stroke-width="2"');
const POLL_IC = I.poll.replace('viewBox="0 0 24 24"', 'viewBox="0 1 24 24"');
const BASE = box.dataset.base;
const UPD = `${BASE}/updates/`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nice = (k) => String(NAMES[k] || k).toLowerCase().replace(/^./, (c) => c.toUpperCase());
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const day = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const closeText = (ts) => new Date(ts).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const face = (k) => `<img src="${BASE}/avatars/${k}.svg" alt="" loading="lazy" onerror="this.remove()">`;

let ME = null, NAMES = {}, POLL = null, MORE = 0, OPEN = false, TD = null, RPS = null, CONF = null, WSH = null, BPG = null, UN = null;
// Opened from the bell, the menu or here = off the bar (owner, Dec 2026). UN = my unread notices (null = logged out or couldn't ask: show it).
const fresh = (test) => !UN || UN.some(test);
// Touchdown Syndicate reminder: shows from Thursday morning, once the week's odds are in
// (owner, Dec 2026: it came before there were any odds to see), until the Sunday noon lock, only for members who haven't picked yet. x hides it for that week.
const TD_URL = `${BASE}/td-syndicate/`;
const TD_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 19.8c-1.6-4.4.2-10.3 4-13.3 3.4-2.7 8-3 11.6-2.3.7 3.6.4 8.2-2.3 11.6-3 3.8-8.9 5.6-13.3 4z"/><path d="M9 15l6-6M10.5 10.5l1.4 1.4M12.1 8.9l1.4 1.4M8.9 12.1l1.4 1.4"/></svg>';
async function loadTD() {
  if (!ME || ME.key === 'dean') return null;
  try {
    const r = await fetch(`${DATA_URL}td/current.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const c = await r.json();
    if (!remindNow(c)) return null;
    const { data, error } = await sb.from('td_picks').select('player_id').eq('season', c.season).eq('week', c.week).eq('member_key', ME.key).maybeSingle();
    if (error || data) return null;
    return { id: `${c.season}-${c.week}`, week: c.week, lock: c.lock };
  } catch { return null; }
}

// Rock Paper Scissors reminder: a match is waiting on your throw and you haven't opened it since. His next throw, a nudge or the
// 5-day reminder brings it back. x hides it until the next throw comes in (the id changes with every throw).
const RPS_URL = `${BASE}/rps/`;
const RPS_IC = rpsArt.replace(/viewBox="[^"]*"/, 'viewBox="30 39 165 145"').replace(/fill:#fff/g, 'fill:none').replace(/stroke:#333333/g, 'stroke:currentColor').replace(/stroke-width:7.5px/g, 'stroke-width:12px');
async function loadRPS() {
  if (!ME || ME.key === 'dean') return null;
  try {
    const { data, error } = await sb.rpc('rps_load');
    if (error || !data) return null;
    const due = data.filter((m) => m.status === 'live' && m.due === ME.key && fresh((n) => n.kind === 'rps' && n.rps_match === m.id)).sort((a, b) => Date.parse(a.last) - Date.parse(b.last));
    if (!due.length) return null;
    const m = due[0], opp = m.a === ME.key ? m.b : m.a, last = m.rounds[m.rounds.length - 1];
    const open = last && (!last.ta || !last.tb), left = Math.max(1, Math.ceil(7 - (Date.now() - Date.parse(m.last)) / 864e5));
    return { id: due.map((x) => x.id + '@' + x.last).join(','), n: due.length, href: due.length === 1 ? `${RPS_URL}#m-${m.id}` : RPS_URL,
      opp, many: due.length > 1, vs: `vs ${String(NAMES[opp] || opp).toLowerCase().replace(/^./, (c) => c.toUpperCase())}`,
      mid: open && m.rounds.length === 1 && m.b === ME.key ? 'new challenge' : 'round ' + (open ? last.n : (last ? last.n + 1 : 1)),
      left: `${left} day${left === 1 ? '' : 's'} left` };
  } catch { return null; }
}

// Washers: a match waiting on his toss (migration 100), the same way as RPS
const BP_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9.500 7 21h8.500l2-11.500"/><ellipse cx="11.250" cy="9.500" rx="6.250" ry="2"/><circle cx="18.500" cy="3.800" r="2"/></svg>';
async function loadPong() {
  if (!ME || !PONG.on) return null;
  const { data, error } = await sb.from('pong_matches').select('id, a, a2, b, b2, na, nb, ot, last_at').eq('due', ME.key).eq('status', 'live').order('last_at');
  if (error) return null;
  const due = data.filter((m) => fresh((n) => n.kind === 'pong' && String(n.link).endsWith('#m-' + m.id))); if (!due.length) return null;
  const m = due[0], a = [m.a, m.a2].includes(ME.key);
  return { id: due.map((d) => d.id + '@' + d.last_at).join(','), n: due.length, href: `${BASE}/pong/${due.length === 1 ? '#m-' + m.id : ''}`, line: due.length > 1 ? `${due.length} matches waiting on you` : `vs ${(a ? [m.b, m.b2] : [m.a, m.a2]).filter(Boolean).map(nice).join(' + ')} · cups ${a ? m.na : m.nb} to ${a ? m.nb : m.na}${m.ot ? ' in OT' : ''}` };
}
const WSH_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 12h13l2.500 3.500v5.500H3v-5.500zM3 15.500h18"/><path d="M9 15V10.500M15 15V10.500"/><ellipse cx="12" cy="10.500" rx="3" ry="1.200"/><ellipse cx="16.500" cy="4.500" rx="3.600" ry="2" transform="rotate(-20 16.500 4.500)"/></svg>';
async function loadWashers() {
  if (!ME || !WASHERS.on) return null;
  const { data, error } = await sb.from('washer_matches').select('id, a, a2, b, b2, sa, sb, oa, ob, last_at').eq('due', ME.key).eq('status', 'live').order('last_at');
  if (error) return null;
  const due = data.filter((m) => fresh((n) => n.kind === 'washers' && String(n.link).endsWith('#m-' + m.id))); if (!due.length) return null;
  const m = due[0], a = [m.a, m.a2].includes(ME.key), [x, y] = m.oa == null ? [m.sa, m.sb] : [m.oa, m.ob];
  return { id: due.map((d) => d.id + '@' + d.last_at).join(','), n: due.length, href: `${BASE}/washers/${due.length === 1 ? '#m-' + m.id : ''}`, line: due.length > 1 ? `${due.length} matches waiting on you` : `vs ${(a ? [m.b, m.b2] : [m.a, m.a2]).filter(Boolean).map(nice).join(' + ')} · ${a ? x : y} to ${a ? y : x}${m.oa == null ? '' : ' in OT'}` };
}

// The latest press conference he hasn't opened, for its first PRESS.newDays days (press_seen, migration 083; logged out: NEW until this device has
// opened it). His own stays up until the x or the next one, on phones too (wn-keep).
const CONF_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="2.5" width="7" height="11.5" rx="3.5"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8 21.5h8"/></svg>';
async function loadConf() {
  const { data } = await sb.from('press_conferences').select('id, member_key, topic').eq('down', false).gte('posted_at', new Date(Date.now() - PRESS.newDays * 864e5).toISOString()).order('posted_at', { ascending: false }).limit(ME ? 4 : 1);
  if (!data?.length) return null;
  if (!ME) { let seen = false; try { seen = localStorage.getItem('press-seen') === data[0].id; } catch {} return { ...data[0], seen }; }
  const v = await sb.from('press_seen').select('conference_id').in('conference_id', data.map((c) => c.id)).eq('member_key', ME.key);
  const unopened = data.find((c) => c.member_key !== ME.key && !v.data?.some((o) => o.conference_id === c.id) && fresh((n) => n.kind === 'press' && String(n.link).endsWith('#p-' + c.id))); // some weeks have two
  const own = data[0].member_key === ME.key && data[0]; // only while it's the newest: an old one of his must not stand in for one he just opened
  return unopened || own ? { ...(unopened || own), seen: !unopened } : null;
}

// "x" on a button hides it until the next update / poll comes out. Logged in, that's
// saved on your account (member_settings.home_dismissed) so it follows you to every
// device; this device also keeps a copy (and it's all logged-out visitors get).
const DKEY = 'wn-dismissed';
let DB = {};
const local = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || {}; } catch { return {}; } };
const hidden = (k, id) => local()[k] === id || DB[k] === id;
function setD(k, id) {
  const d = local(); d[k] = id; try { localStorage.setItem(DKEY, JSON.stringify(d)); } catch {}
  if (!ME) return;
  DB = { ...DB, [k]: id };
  sb.from('member_settings').upsert({ member_key: ME.key, home_dismissed: DB }, { onConflict: 'member_key' })
    .then(({ error }) => { if (error) console.warn('dismiss not saved to account', error.message); });
}
const X = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l6 6M9 3l-6 6"/></svg>';

async function load() {
  ME = await currentMember();
  UN = ME ? await unread(ME.key) : null;
  const now = new Date().toISOString();
  const [up, pl, mem, st] = await Promise.all([
    sb.from('posts').select('id, title, week, created_at, author').eq('kind', 'update').order('created_at', { ascending: false }).limit(1),
    sb.from('polls').select('*, poll_options(*)').is('closed_at', null).or(`closes_at.is.null,closes_at.gt.${now}`).order('created_at', { ascending: false }).limit(8),
    sb.from('members').select('key, display_name'),
    ME ? sb.from('member_settings').select('home_dismissed').eq('member_key', ME.key).maybeSingle() : null,
  ]);
  DB = st?.data?.home_dismissed || {};
  TD = await loadTD();
  (mem.data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
  [RPS, CONF, WSH, BPG] = await Promise.all([loadRPS(), loadConf().catch(() => null), loadWashers().catch(() => null), loadPong().catch(() => null)]);
  let upd = up.data?.[0] || null;
  let seen = true;
  if (upd && ME) { const v = await sb.from('post_views').select('post_id').eq('post_id', upd.id).eq('member_key', ME.key).maybeSingle(); seen = false;
    if (v.data || (upd.author !== ME.key && !fresh((n) => n.kind === 'post' && n.post_id === upd.id))) upd = null; }
  else if (upd) seen = Date.now() - Date.parse(upd.created_at) > 7 * 864e5;
  const polls = (pl.data || []).filter((p) => !p.in_update); // picks built into an update stay in it
  MORE = Math.max(0, polls.length - 1);
  // the newest poll you haven't opened or voted in; one that's open right here stays while you're at it
  const keep = OPEN && POLL ? POLL.id : null;
  let next = keep ? polls.find((p) => p.id === keep) : polls.find((p) => !ME || p.author === ME.key || fresh((n) => n.kind === 'poll' && n.poll_id === p.id));
  if (next) { next = await withVotes(next); if (ME && next.id !== keep && mineIdx(next).length) next = null; }
  POLL = next || null;
  return { upd, seen };
}

// votes you're allowed to see (the database decides), plus the true voter count
async function withVotes(p) {
  const [vt, cnt] = await Promise.all([
    sb.from('votes').select('option_id, member_key').eq('poll_id', p.id),
    sb.rpc('poll_voter_counts', { ids: [p.id] }),
  ]);
  const opts = p.poll_options.sort((a, b) => a.position - b.position)
    .map((o) => ({ ...o, who: (vt.data || []).filter((v) => v.option_id === o.id).map((v) => v.member_key) }));
  const voters = (cnt.data?.[0]?.voters ?? new Set(opts.flatMap((o) => o.who)).size) + opts.reduce((a, o) => a + (o.extra_votes || 0), 0);
  return { ...p, opts, voters };
}

const nv = (o) => o.who.length + (o.extra_votes || 0);
const mineIdx = (p) => ME ? p.opts.map((o, j) => o.who.includes(ME.key) ? j : -1).filter((j) => j >= 0) : [];

function pollHTML(p) {
  const mine = mineIdx(p);
  const hideAnon = p.anon; // open polls only here: anonymous = no numbers until it closes
  const showRes = !hideAnon && (p.results === 'everyone' || (p.results === 'voters' && mine.length) || (p.results === 'me' && ME?.key === p.author));
  const tot = p.opts.reduce((a, o) => a + nv(o), 0) || 1;
  const order = p.opts.map((_, j) => j);
  if (showRes && mine.length) order.sort((a, b) => nv(p.opts[b]) - nv(p.opts[a]) || a - b);
  const meta = [`${p.voters} ${p.voters === 1 ? 'person' : 'people'} voted`];
  if (p.multi) meta.push('Pick as many as you like');
  if (hideAnon) meta.push('Anonymous · results when it closes');
  else if (!showRes) meta.push(p.results === 'me' ? `Only ${esc(NAMES[p.author] || p.author)} sees the results` : 'Results show after you vote');
  if (p.closes_at) meta.push(`Closes ${closeText(p.closes_at)}`);
  return `<div class="wn-poll" data-pid="${p.id}">
    ${p.image_url ? `<img class="wn-pimg" src="${esc(p.image_url)}" alt="">` : ''}
    <h3>${esc(p.question)}</h3>
    <div class="wn-opts">${order.map((j) => { const o = p.opts[j], mn = mine.includes(j), pct = Math.round(nv(o) / tot * 100);
      return `<button class="wn-opt ${mn ? 'mine' : ''} ${showRes ? 'res' : ''}" data-wnvote="${j}"><span class="wn-fill" style="width:${showRes ? pct : mn ? 100 : 0}%"></span><span class="wn-ck">${I.dcheck}</span><span class="wn-lab">${esc(o.label)}</span>${showRes ? `<span class="wn-pct">${pct}%</span>` : ''}</button>
        ${showRes && p.show_count ? `<div class="wn-under">${plural(nv(o), 'vote')}${p.show_who && !p.anon && o.who.length ? `<span class="wn-faces">${o.who.slice(0, 6).map(face).join('')}</span>` : ''}</div>` : ''}`; }).join('')}</div>
    <p class="wn-meta">${meta.join('<i>•</i>')}</p>
    ${ME ? '' : `<p class="wn-login"><a href="${BASE}/login/">Log in</a> to vote. League members only.</p>`}
    <div class="wn-foot"><a href="${UPD}#poll-${p.id}">Comments &amp; reactions in Updates ${I.chev}</a>${MORE ? `<a href="${UPD}#polls">${plural(MORE, 'more live poll')} ${I.chev}</a>` : ''}</div>
  </div>`;
}

function paint(upd, seen) {
  const showU = upd && !hidden('u', upd.id), showP = POLL && !hidden('p', POLL.id), showT = TD && !hidden('t', TD.id), showR = RPS && !hidden('r', RPS.id), showC = CONF && !hidden('c', CONF.id), showW = WSH && !hidden('w', WSH.id), showG = BPG && !hidden('g', BPG.id);
  if (!showU && !showP && !showT && !showR && !showC && !showW && !showG) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  const voted = POLL && mineIdx(POLL).length;
  const upTitle = upd ? (upd.week ? `Week ${upd.week}` : upd.title || 'Weekly update') : '';
  const x = (k, what) => `<button class="wn-x" data-wndismiss="${k}" aria-label="Hide this ${what} until the next one" title="Hide until the next one">${X}</button>`;
  const lockTxt = TD ? new Date(TD.lock).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(':00', '') : '';
  box.innerHTML = `<div class="wn-row">
    ${showT ? `<div class="wn-item wn-td is-new"><a class="wn-btn" href="${TD_URL}"><span class="wn-ic">${TD_IC}</span><span class="wn-txt"><b><span class="wn-long">Make your TD pick</span><span class="wn-short">TD pick</span></b><small>Week ${TD.week} · locks ${esc(lockTxt)} ET</small></span><span class="wn-go">${I.chev}</span></a>${x('t', 'reminder')}</div>` : ''}
    ${showR ? `<div class="wn-item wn-td wn-rps is-new"><a class="wn-btn" href="${RPS.href}"><span class="wn-ic">${RPS_IC}</span><span class="wn-txt"><b><span class="wn-long">Your turn in RPS</span><span class="wn-short">RPS</span></b><small>${RPS.many ? `${RPS.n} matches waiting on you` : `${esc(RPS.vs)} · ${esc(RPS.mid)} · ${esc(RPS.left)}`}</small></span><span class="wn-go">${I.chev}</span></a>${x('r', 'reminder')}</div>` : ''}
    ${showW ? `<div class="wn-item wn-td is-new"><a class="wn-btn" href="${WSH.href}"><span class="wn-ic">${WSH_IC}</span><span class="wn-txt"><b><span class="wn-long">Your toss in Washers</span><span class="wn-short">Washers</span></b><small>${esc(WSH.line)}</small></span><span class="wn-go">${I.chev}</span></a>${x('w', 'reminder')}</div>` : ''}
    ${showG ? `<div class="wn-item wn-td is-new"><a class="wn-btn" href="${BPG.href}"><span class="wn-ic">${BP_IC}</span><span class="wn-txt"><b><span class="wn-long">You’re up in Beer Pong</span><span class="wn-short">Beer Pong</span></b><small>${esc(BPG.line)}</small></span><span class="wn-go">${I.chev}</span></a>${x('g', 'reminder')}</div>` : ''}
    ${showC ? `<div class="wn-item wn-keep ${CONF.seen ? '' : 'is-new'}"><a class="wn-btn" href="${BASE}/press-room/#p-${CONF.id}"><span class="wn-ic">${CONF_IC}</span><span class="wn-txt"><b><span class="wn-long">Press conference</span><span class="wn-short">Press</span></b><small>${esc(nice(CONF.member_key))} on ${esc(CONF.topic)}</small></span>${CONF.seen ? '' : '<span class="wn-new">NEW</span>'}<span class="wn-go">${I.chev}</span></a>${x('c', 'press conference')}</div>` : ''}
    ${showU ? `<div class="wn-item ${seen ? '' : 'is-new'}"><a class="wn-btn" href="${UPD}#post-${upd.id}"><span class="wn-ic">${FEED_IC}</span><span class="wn-txt"><b><span class="wn-long">${seen ? 'Latest update' : 'New weekly update'}</span><span class="wn-short">Update</span></b><small>${esc(upTitle)} · ${day(upd.created_at)}</small></span>${seen ? '' : '<span class="wn-new">NEW</span>'}<span class="wn-go">${I.chev}</span></a>${x('u', 'update')}</div>` : ''}
    ${showP ? `<div class="wn-item ${voted ? '' : 'is-new'} ${OPEN ? 'is-open' : ''}"><button class="wn-btn ${OPEN ? 'on' : ''}" id="wnPollBtn" aria-expanded="${OPEN}" aria-controls="wnPanel"><span class="wn-ic">${POLL_IC}</span><span class="wn-txt"><b><span class="wn-long">${voted ? 'Live poll' : 'New poll'}</span><span class="wn-short">Poll</span></b><small>${voted ? 'You voted · see results' : esc(POLL.question)}</small></span>${voted ? '' : '<span class="wn-new">NEW</span>'}<span class="wn-go wn-chev">${I.chev}</span></button>${x('p', 'poll')}</div>` : ''}
  </div>
  <div class="wn-panel" id="wnPanel" ${OPEN && showP ? '' : 'hidden'}>${showP ? pollHTML(POLL) : ''}</div>`;
}

let STATE = null;
async function vote(j) {
  if (!ME) { location.href = `${BASE}/login/`; return; }
  const p = POLL, o = p.opts[j], has = o.who.includes(ME.key);
  const res = has ? await sb.from('votes').delete().eq('option_id', o.id).eq('member_key', ME.key)
    : await sb.from('votes').insert({ poll_id: p.id, option_id: o.id });
  if (res.error) { alert("Your vote didn't save: " + res.error.message); return; }
  POLL = await withVotes(p);
  // slide answers into their new places
  const before = {}; box.querySelectorAll('.wn-opt').forEach((b) => { before[b.dataset.wnvote] = b.getBoundingClientRect().top; });
  paint(STATE.upd, STATE.seen);
  const moved = [];
  box.querySelectorAll('.wn-opt').forEach((b) => { const dy = (before[b.dataset.wnvote] ?? 0) - b.getBoundingClientRect().top; const g = [b, b.nextElementSibling?.classList.contains('wn-under') ? b.nextElementSibling : null].filter(Boolean);
    if (Math.abs(dy) > 1) g.forEach((x) => { x.style.transition = 'none'; x.style.transform = `translateY(${dy}px)`; moved.push(x); }); });
  box.offsetWidth; moved.forEach((x) => { x.style.transition = 'transform .5s cubic-bezier(.25,1,.35,1)'; x.style.transform = ''; });
  const b = box.querySelector(`[data-wnvote="${j}"]`); if (b?.classList.contains('mine')) b.classList.add('just');
}

box.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'wnPollBtn') { OPEN = !OPEN; if (OPEN) opened({ poll: POLL.id }); t.classList.toggle('on', OPEN); t.closest('.wn-item').classList.toggle('is-open', OPEN); t.setAttribute('aria-expanded', OPEN); box.querySelector('#wnPanel').hidden = !OPEN; return; }
  if (t.dataset.wndismiss) {
    const k = t.dataset.wndismiss, it = t.closest('.wn-item');
    setD(k, k === 'u' ? STATE.upd.id : k === 't' ? TD.id : k === 'r' ? RPS.id : k === 'c' ? CONF.id : k === 'w' ? WSH.id : k === 'g' ? BPG.id : POLL.id);
    if (k === 'p') OPEN = false;
    it.classList.add('bye'); box.querySelector('#wnPanel').hidden = !OPEN;
    setTimeout(() => paint(STATE.upd, STATE.seen), 220);
    return;
  }
  if (t.dataset.wnvote !== undefined) vote(+t.dataset.wnvote);
});

let turn = 0;
async function refresh() {
  const n = ++turn, s = await load(); if (n !== turn) return;
  STATE = s; paint(s.upd, s.seen);
}
refresh().catch((e) => { console.error(e); box.hidden = true; });
// notices opened or cleared anywhere (Header.astro), and coming back to this tab
const again = () => { if (ME) refresh().catch(() => {}); };
window.addEventListener('s4-auth', () => refresh().catch(() => {}));
window.addEventListener('s4-notices', again);
document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
