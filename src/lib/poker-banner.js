// Home poker banner (src/components/PokerBanner.astro): live game on / poker night scheduled, each with an x to close it.
import { sb, currentMember } from './supabase.js';
import { pokerIcs } from './poker-ics.js';
import { pokerRsvp, demoRsvps } from './poker-rsvp.js';

const el = document.getElementById('pkbn');

const usd = (c) => { c = Math.round(+c || 0); return '$' + (c / 100).toLocaleString('en-US', c % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const CHIP = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#333"/><circle cx="50" cy="50" r="38" fill="none" stroke="#8aebc1" stroke-width="10" stroke-dasharray="14 15.8"/><circle cx="50" cy="50" r="25" fill="#8aebc1"/><text x="50" y="59" text-anchor="middle" font-size="26" font-weight="700" fill="#333" font-family="system-ui,sans-serif">$</text></svg>';
// two cards fanned, for the blackjack banner
const BJ = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#4a4a4a"/><g transform="rotate(-14 50 56)"><rect x="19" y="24" width="34" height="48" rx="5" fill="#fff"/><text x="34" y="54" text-anchor="middle" font-size="24" font-weight="700" fill="#333" font-family="system-ui,sans-serif">A</text></g><g transform="rotate(14 50 56)"><rect x="47" y="24" width="34" height="48" rx="5" fill="#fff" stroke="#4a4a4a" stroke-width="2"/><text x="64" y="54" text-anchor="middle" font-size="24" font-weight="700" fill="#ed402e" font-family="system-ui,sans-serif">J</text></g></svg>';
const CHIP_LIVE = CHIP.replace('fill="#333"/>', 'fill="#4a4a4a"/>');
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
  let S = null, B = null, me = null, RV = null;
  const sched = () => { const t = S?.table; return t?.next_at && Date.parse(t.next_at) > Date.now() - 3 * 36e5 ? { at: t.next_at, game: games[t.game] || "Hold'em", buyIn: usd(t.buy_in), place: t.name, link: location.origin + link } : null; };
  const draw = () => {
    if (!S && !B) { el.innerHTML = ''; return; }
    const x = shut(), bn = B?.seats?.length || 0;
    if ((!S || !S.seats.length) && bn && x.bj !== night()) {        // blackjack's on and poker isn't
      const mine = B.seats.some((s) => s.key === me);
      el.innerHTML = `<div class="pkbn-in live" data-k="bj"><span class="pkbn-ic">${BJ}</span>
        <a class="pkbn-t" href="${bjLink}"><b>Blackjack's open</b><small>${mine ? "You're at the table" : `${bn} at the table`} · play chips, just for fun</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${bjLink}">${mine ? 'Back to my seat' : 'Pull up a chair'}</a></div>
        <button class="pkbn-x" data-x="bj" aria-label="Close">${X}</button></div>`;
      return;
    }
    if (!S) { el.innerHTML = ''; return; }
    const t = S.table, n = S.seats.length;
    const game = games[t.game] || "Hold'em";
    const nx = t.next_at ? new Date(t.next_at) : null, nxOk = nx && nx.getTime() > Date.now() - 3 * 36e5;
    if (n && x.live !== night()) {
      const mine = S.seats.some((s) => s.key === me);
      el.innerHTML = `<div class="pkbn-in live" data-k="live"><span class="pkbn-ic">${CHIP_LIVE}</span>
        <a class="pkbn-t" href="${link}"><b>Poker's on</b><small>${mine ? "You're at the table" : `${n} at the table`} · ${esc(game)} · ${usd(t.buy_in)} buy-in</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${link}">${mine ? 'Back to my seat' : 'Pull up a chair'}</a></div>
        <button class="pkbn-x" data-x="live" aria-label="Close">${X}</button></div>`;
    } else if (nxOk && !n && x.sched !== schedKey(t.next_at)) {
      const rv = RV?.data(), n2 = rv ? RV.list('in').length : 0;      // RSVPs (migration 076); without them, just the calendar button
      el.innerHTML = `<div class="pkbn-in" data-k="sched"><span class="pkbn-ic">${CHIP}</span>
        <a class="pkbn-t" href="${link}"><b><span class="pkbn-l">${esc(schedTitle(nx))}</span><span class="pkbn-s">${esc(soon(nx) ? schedTitle(nx).replace(' night is ', ' ') : 'Poker night')}</span></b><small>${esc(dayTime(nx))}${n2 ? ` · ${n2}\u00a0in` : ''} · ${esc(game)}, ${usd(t.buy_in)}\u00a0buy-in</small></a>
        <div class="pkbn-acts">${rv ? `<button class="pkbn-b ${RV.mine() ? '' : 'mint'}" data-rsvp>${RV.mine() === 'in' ? "You're in" : RV.mine() === 'out' ? "You're out" : 'RSVP'}</button>`
          : '<button class="pkbn-b" data-cal><span class="pkbn-l">Add to calendar</span><span class="pkbn-s">Calendar</span></button>'}</div>
        <button class="pkbn-x" data-x="sched" aria-label="Close">${X}</button></div>`;
    } else el.innerHTML = '';
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || (!S && !B)) return;
    if (b.dataset.cal != null) { const n = sched(); if (n) pokerIcs(n); return; }
    if (b.dataset.rsvp != null) { RV.open(); return; }
    if (b.dataset.x) {
      shutSet(b.dataset.x, b.dataset.x === 'sched' ? schedKey(S.table.next_at) : night());
      const box = el.firstElementChild; box?.classList.add('bye'); setTimeout(draw, 200);
    }
  });
  const load = async () => {
    try { const { data, error } = await sb.rpc('poker_load', { tid }); if (error) throw error; S = data; } catch (e) { S = null; }
    if (bjLink) { try { const { data, error } = await sb.rpc('bj_load', { tid: +el.dataset.bjTable || 1 }); if (error) throw error; B = data; } catch (e) { B = null; } }
    await RV?.load();
    draw();
  };
  if (new URLSearchParams(location.search).has('pkbn')) {        // test: ?pkbn=live | ?pkbn=sched | ?pkbn=soon (day-before reminder) (made-up table, no log in)
    const k = new URLSearchParams(location.search).get('pkbn');
    S = { table: { game: 'holdem', buy_in: 2000, name: '440 Room', next_at: new Date(Date.now() + (k === 'soon' ? 20 : 96) * 36e5).toISOString() }, seats: k === 'live' ? [{ key: 'coyne' }, { key: 'hayden' }, { key: 'greg' }] : [] };
    if (k === 'bj') { S = null; B = { seats: [{ key: 'coyne' }, { key: 'hayden' }] }; }
    if (S) { me = 'garrett'; RV = pokerRsvp({ me, base, night: sched, onChange: draw, demo: demoRsvps(S.table.next_at, me) }); }
    draw(); return;
  }
  try { const m = await currentMember(); me = m?.key || null; } catch (e) {}
  if (!me) return;
  RV = pokerRsvp({ sb, tid, me, base, night: sched, onChange: draw, reload: load });
  await load();
  // ask by itself, once per night: not over a game going on, and not over a first visit's welcome card (tour.js)
  let toured = false; try { toured = localStorage.getItem('s4-tour') === 'done'; } catch (e) {}
  if (toured && !S?.seats?.length) setTimeout(() => RV.pop(), 900);
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (el) start();
