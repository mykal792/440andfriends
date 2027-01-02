// Home poker banner (src/components/PokerBanner.astro): live game on / poker night scheduled, each with an x to close it.
// Under it, its own bar when someone is at the practice table (owner, Dec 2026: so anyone can casually sit down with him).
// And one for The Stoop (stoop.js): who's sitting out there right now, straight from its Realtime presence (this page only listens).
import { sb, currentMember } from './supabase.js';
import { pokerIcs } from './poker-ics.js';
import { pokerRsvp, demoRsvps } from './poker-rsvp.js';
import { unread, opened } from './notices.js';
import { nightUp } from './poker-night.js';

const el = document.getElementById('pkbn');

const usd = (c) => { c = Math.round(+c || 0); return '$' + (c / 100).toLocaleString('en-US', c % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
// line icons, the same size and weight as What's new's
const CHIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/></svg>';
// two cards fanned, for the blackjack banner
const BJ = '<svg viewBox="-.9 .3 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="10" height="14" rx="2" transform="rotate(-10 8 13)"/><path d="M12.2 3.9l6.6 1.2a2 2 0 0 1 1.6 2.3l-1.7 9.8a2 2 0 0 1-2.3 1.6"/></svg>';
// the couch, for The Stoop
const SOFA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10V7.500A2.500 2.500 0 0 1 7.500 5h9A2.500 2.500 0 0 1 19 7.500V10"/><path d="M7 14v-1.800a2 2 0 0 0-4 0V16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3.800a2 2 0 0 0-4 0V14z"/><path d="M6 18v1.500M18 18v1.500"/></svg>';
// phones have room for a short button
const chair = (mine) => `<span class="pkbn-l">${mine ? 'Back to my seat' : 'Pull up a chair'}</span><span class="pkbn-s">${mine ? 'My seat' : 'Join'}</span>`;
// a poker night runs 8 AM to 8 AM Eastern (the database's poker_night)
const night = (t = Date.now()) => new Date(t - 8 * 36e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayTime = (d) => `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
function until(d) {
  const m = Math.round((d.getTime() - Date.now()) / 6e4);
  if (m <= 0) return 'starting now';
  if (m < 60) return `in ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `in ${h} hour${h > 1 ? 's' : ''}`;
  const days = Math.round(h / 24); return days === 1 ? 'tomorrow' : `in ${days} days`;
}
// A closed poker-night banner comes back once in the last 24 hours (the reminder): the key is the time + which stage it was closed in.
const soon = (at) => new Date(at).getTime() - Date.now() < 864e5;
const schedKey = (at) => `${at}|${soon(at) ? 'day' : 'early'}`;
function schedTitle(d) {
  if (!soon(d)) return 'Poker night is scheduled';
  const day = (x) => x.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (d.getTime() <= Date.now()) return 'Poker night is starting';
  return day(d) === day(new Date()) ? 'Poker night is tonight' : 'Poker night is tomorrow';
}
const shut = () => { try { return JSON.parse(localStorage.getItem('pkbn-x') || '{}'); } catch (e) { return {}; } };
const shutSet = (k, v) => { const o = shut(); o[k] = v; try { localStorage.setItem('pkbn-x', JSON.stringify(o)); } catch (e) {} };

async function start() {
  const base = el.dataset.base, tid = +el.dataset.table || 1;
  const games = Object.fromEntries(JSON.parse(el.dataset.games || '[]'));
  const link = `${base}/poker/?live`;
  const bjLink = el.dataset.bj || '';
  let S = null, B = null, W = null, NM = {}, me = null, RV = null, UN = null;
  // the poker night was opened already (its bell notice, this banner, the poker page): gone until the day-before reminder (owner, Dec 2026).
  // Whoever set the night has no notice, so his stays until the x.
  const seenIt = () => { const d = RV?.data(); return !!(UN && d?.by && d.by !== me && !soon(S.table.next_at) && !UN.some((n) => n.kind === 'poker' && /rsvp/.test(n.link || ''))); };
  const sched = () => { const t = S?.table; return t && nightUp(t.next_at, S.seats.length) ? { at: t.next_at, game: games[t.game] || "Hold'em", buyIn: usd(t.buy_in), place: t.name, link: location.origin + link } : null; };
  // someone's at the practice table (prac_who, migration 095)
  const andList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
  const drawPrac = () => {
    const l = W?.keys || [];
    if (!l.length || shut().prac === night()) return;
    const mine = l.includes(me), n = W.bots, names = l.map((k) => (k === me ? 'You' : NM[k] || k[0].toUpperCase() + k.slice(1)));
    const who = names.length > 2 ? `${names.length} guys` : andList(names);
    el.insertAdjacentHTML('beforeend', `<div class="pkbn-in live" data-k="prac"><span class="pkbn-ic">${CHIP}</span>
        <a class="pkbn-t" href="${base}/poker/?practice"><b><span class="pkbn-l">${esc(who)} ${mine || l.length > 1 ? 'are' : 'is'} at the practice table</span><span class="pkbn-s">Practice poker</span></b><small><span class="pkbn-s">${esc(who)}${n ? ' + ' : ''}</span><span class="pkbn-l">${esc(games[W.game] || "Hold'em")} · play chips${n ? ' · ' : ''}</span>${n ? `${n} NFL player${n > 1 ? 's' : ''}` : ''}</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${base}/poker/?practice">${chair(mine)}</a></div>
        <button class="pkbn-x" data-x="prac" aria-label="Close">${X}</button></div>`);
  };
  // who's sitting on The Stoop: { keys, tv } from its presence channel
  let ST = null;
  const stoop = el.dataset.stoop || '', nameOf = (k) => (k === me ? 'You' : NM[k] || k[0].toUpperCase() + k.slice(1));
  // closed with the x: gone for these guys for 2 hours, back as soon as somebody else sits down (owner, Jan 2027: one x hid it for the whole day)
  const shutStoop = () => { const c = shut().stoop; return !!c?.at && Date.now() - c.at < 2 * 36e5 && ST.keys.every((k) => c.keys.includes(k)); };
  const drawStoop = () => {
    const l = [...(ST?.keys || [])].sort((a, b) => (b === me) - (a === me)); if (!stoop || !l.length || shutStoop()) return;
    const mine = l.includes(me), names = l.map(nameOf), many = mine || l.length > 1;
    const long = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : andList(names);
    const short = `${names[0]}${l.length > 1 ? ` +${l.length - 1}` : mine ? '’re' : '’s'}`;
    el.insertAdjacentHTML('beforeend', `<div class="pkbn-in live" data-k="stoop"><span class="pkbn-ic">${SOFA}</span>
        <a class="pkbn-t" href="${base}/stoop/"><b><span class="pkbn-l">${esc(long)} ${many ? 'are' : 'is'}</span><span class="pkbn-s">${esc(short)}</span> on ${esc(stoop)}</b><small>${ST.tv ? `${esc(ST.tv)} on the TV` : `${mine ? 'Your seat is still yours' : 'Take a seat and hang out'}`}</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${base}/stoop/"><span class="pkbn-l">${mine ? 'Back to my seat' : 'Take a seat'}</span><span class="pkbn-s">${mine ? 'My seat' : 'Join'}</span></a></div>
        <button class="pkbn-x" data-x="stoop" aria-label="Close">${X}</button></div>`);
  };
  const watchStoop = () => {
    const ch = sb.channel('stoop', { config: { presence: { key: me } } });
    let was = '';
    ch.on('presence', { event: 'sync' }, async () => {
      const all = Object.entries(ch.presenceState()).filter(([, m]) => m.length);
      const tv = all.flatMap(([, m]) => m.map((x) => x.tv)).filter((x) => x?.at).sort((a, b) => b.at - a.at)[0]?.t || '';
      const now = { keys: all.sort((a, b) => a[1][0].at - b[1][0].at).map(([k]) => k), tv }, k = JSON.stringify(now);
      if (k === was) return;
      was = k; await names(now.keys); ST = now; draw();
    }).subscribe();
  };
  const names = async (keys) => {
    if (!keys?.some((k) => k !== me && !NM[k])) return;
    try { const { data } = await sb.from('members').select('key, display_name'); (data || []).forEach((m) => { const t = String(m.display_name || m.key); NM[m.key] = t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t; }); } catch (e) {}
  };
  const draw = () => { drawMain(); drawPrac(); drawStoop(); };
  const drawMain = () => {
    if (!S && !B) { el.innerHTML = ''; return; }
    const x = shut(), bn = B?.seats?.length || 0;
    if ((!S || !S.seats.length) && bn && x.bj !== night()) {        // blackjack's on and poker isn't
      const mine = B.seats.some((s) => s.key === me);
      el.innerHTML = `<div class="pkbn-in live" data-k="bj"><span class="pkbn-ic">${BJ}</span>
        <a class="pkbn-t" href="${bjLink}"><b>Blackjack's open</b><small>${mine ? "You're at the table" : `${bn} at the table`} · play chips<span class="pkbn-l">, just for fun</span></small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${bjLink}">${chair(mine)}</a></div>
        <button class="pkbn-x" data-x="bj" aria-label="Close">${X}</button></div>`;
      return;
    }
    if (!S) { el.innerHTML = ''; return; }
    const t = S.table, n = S.seats.length;
    const game = games[t.game] || "Hold'em";
    const nx = t.next_at ? new Date(t.next_at) : null, nxOk = nx && nightUp(t.next_at, n);
    if (n && x.live !== night()) {
      const mine = S.seats.some((s) => s.key === me);
      el.innerHTML = `<div class="pkbn-in live" data-k="live"><span class="pkbn-ic">${CHIP}</span>
        <a class="pkbn-t" href="${link}"><b>Poker's on</b><small>${mine ? "You're at the table" : `${n} at the table`} · ${esc(game)} · ${usd(t.buy_in)} buy-in</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${link}">${chair(mine)}</a></div>
        <button class="pkbn-x" data-x="live" aria-label="Close">${X}</button></div>`;
    } else if (nxOk && !n && x.sched !== schedKey(t.next_at) && !seenIt()) {
      const rv = RV?.data(), n2 = rv ? RV.list('in').length : 0;      // RSVPs (migration 076); without them, just the calendar button
      el.innerHTML = `<div class="pkbn-in" data-k="sched"><span class="pkbn-ic">${CHIP}</span>
        <a class="pkbn-t" href="${link}"><b><span class="pkbn-l">${esc(schedTitle(nx))}</span><span class="pkbn-s">${esc(soon(nx) ? schedTitle(nx).replace(' night is ', ' ') : 'Poker night')}</span></b><small>${esc(dayTime(nx))}${n2 ? ` · ${n2}\u00a0in` : ''}<span class="pkbn-l"> · ${esc(game)}, ${usd(t.buy_in)}\u00a0buy-in</span></small></a>
        <div class="pkbn-acts">${stoop && rv && RV.mine() === 'in' && nx - Date.now() < 60 * 6e4 ? `<a class="pkbn-b mint" href="${base}/stoop/"><span class="pkbn-l">Wait on ${esc(stoop.replace(/^The /, 'the '))}</span><span class="pkbn-s">${esc(stoop)}</span></a>` : rv ? `<button class="pkbn-b ${RV.mine() ? '' : 'mint'}" data-rsvp>${RV.mine() === 'in' ? "You're in" : RV.mine() === 'out' ? "You're out" : 'RSVP'}</button>`
          : '<button class="pkbn-b" data-cal><span class="pkbn-l">Add to calendar</span><span class="pkbn-s">Calendar</span></button>'}</div>
        <button class="pkbn-x" data-x="sched" aria-label="Close">${X}</button></div>`;
    } else el.innerHTML = '';
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || (!S && !B && !W && !ST)) return;
    if (b.dataset.cal != null) { const n = sched(); if (n) pokerIcs(n); return; }
    if (b.dataset.rsvp != null) { RV.open(); opened({ poker: true }); return; }
    if (b.dataset.x) {
      shutSet(b.dataset.x, b.dataset.x === 'sched' ? schedKey(S.table.next_at) : b.dataset.x === 'stoop' ? { at: Date.now(), keys: ST?.keys || [] } : night());
      const box = b.closest('.pkbn-in'); box?.classList.add('bye'); setTimeout(draw, 200);
    }
  });
  const load = async () => {
    try { const { data, error } = await sb.rpc('poker_load', { tid }); if (error) throw error; S = data; } catch (e) { S = null; }
    if (bjLink) { try { const { data, error } = await sb.rpc('bj_load', { tid: +el.dataset.bjTable || 1 }); if (error) throw error; B = data; } catch (e) { B = null; } }
    try { const { data, error } = await sb.rpc('prac_who'); W = error ? null : data; } catch (e) { W = null; }
    await names(W?.keys);
    await RV?.load();
    if (me) UN = await unread(me);
    draw();
  };
  if (new URLSearchParams(location.search).has('pkbn')) {        // test: ?pkbn=live | ?pkbn=prac | ?pkbn=sched | ?pkbn=soon (day-before reminder) (made-up table, no log in)
    const k = new URLSearchParams(location.search).get('pkbn');
    S = { table: { game: 'holdem', buy_in: 2000, name: '440 Room', next_at: new Date(Date.now() + (k === 'soon' ? 20 : 96) * 36e5).toISOString() }, seats: k === 'live' ? [{ key: 'coyne' }, { key: 'hayden' }, { key: 'greg' }] : [] };
    if (k === 'prac') { S = null; W = { game: 'holdem', keys: ['garrett'], bots: 3 }; NM = { garrett: 'Garrett' }; }
    if (k.startsWith('stoop')) { S = null; ST = { keys: k === 'stoop1' ? ['garrett'] : ['garrett', 'coyne', 'graham', 'hayden'], tv: k === 'stoop1' ? '' : 'Penn State and Kentucky' }; }      // ?pkbn=stoop1 = one guy, ?pkbn=stoop = four and a game on
    if (k === 'bj') { S = null; B = { seats: [{ key: 'coyne' }, { key: 'hayden' }] }; }
    if (S) { me = 'garrett'; RV = pokerRsvp({ me, base, night: sched, onChange: draw, demo: demoRsvps(S.table.next_at, me) }); }
    draw(); return;
  }
  try { const m = await currentMember(); me = m?.key || null; } catch (e) {}
  if (!me) return;
  RV = pokerRsvp({ sb, tid, me, base, night: sched, onChange: draw, reload: load });
  if (stoop) watchStoop();
  await load();
  // ask by itself, once per night: not over a game going on, and not over a first visit's welcome card (tour.js)
  let toured = false; try { toured = localStorage.getItem('s4-tour') === 'done'; } catch (e) {}
  if (toured && !S?.seats?.length) setTimeout(() => RV.pop(), 900);
  addEventListener('s4-notices', async () => { UN = await unread(me); draw(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (el) start();
