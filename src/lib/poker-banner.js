// Home poker banner (src/components/PokerBanner.astro): live game on / poker night scheduled, each with an x to close it.
import { sb, currentMember } from './supabase.js';
import { pokerIcs } from './poker-ics.js';

const el = document.getElementById('pkbn');

const usd = (c) => { c = Math.round(+c || 0); return '$' + (c / 100).toLocaleString('en-US', c % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const X = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const CHIP = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#333"/><circle cx="50" cy="50" r="38" fill="none" stroke="#8aebc1" stroke-width="10" stroke-dasharray="14 15.8"/><circle cx="50" cy="50" r="25" fill="#8aebc1"/><text x="50" y="59" text-anchor="middle" font-size="26" font-weight="700" fill="#333" font-family="system-ui,sans-serif">$</text></svg>';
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
const shut = () => { try { return JSON.parse(localStorage.getItem('pkbn-x') || '{}'); } catch (e) { return {}; } };
const shutSet = (k, v) => { const o = shut(); o[k] = v; try { localStorage.setItem('pkbn-x', JSON.stringify(o)); } catch (e) {} };

async function start() {
  const base = el.dataset.base, tid = +el.dataset.table || 1;
  const games = Object.fromEntries(JSON.parse(el.dataset.games || '[]'));
  const link = `${base}/poker/?live`;
  let S = null, me = null;
  const draw = () => {
    if (!S) { el.innerHTML = ''; return; }
    const t = S.table, n = S.seats.length, x = shut();
    const game = games[t.game] || "Hold'em";
    const nx = t.next_at ? new Date(t.next_at) : null, nxOk = nx && nx.getTime() > Date.now() - 3 * 36e5;
    if (n && x.live !== night()) {
      const mine = S.seats.some((s) => s.key === me);
      el.innerHTML = `<div class="pkbn-in live" data-k="live"><span class="pkbn-ic">${CHIP_LIVE}</span>
        <a class="pkbn-t" href="${link}"><b>Poker's on</b><small>${mine ? "You're at the table" : `${n} at the table`} · ${esc(game)} · ${usd(t.buy_in)} buy-in</small></a>
        <div class="pkbn-acts"><a class="pkbn-b mint" href="${link}">${mine ? 'Back to my seat' : 'Pull up a chair'}</a></div>
        <button class="pkbn-x" data-x="live" aria-label="Close">${X}</button></div>`;
    } else if (nxOk && !n && x.sched !== t.next_at) {
      el.innerHTML = `<div class="pkbn-in" data-k="sched"><span class="pkbn-ic">${CHIP}</span>
        <a class="pkbn-t" href="${link}"><b>Poker night</b><small>${esc(dayTime(nx))} · ${until(nx)} · ${esc(game)}, ${usd(t.buy_in)} buy-in</small></a>
        <div class="pkbn-acts"><button class="pkbn-b" data-cal>Add to calendar</button></div>
        <button class="pkbn-x" data-x="sched" aria-label="Close">${X}</button></div>`;
    } else el.innerHTML = '';
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !S) return;
    if (b.dataset.cal != null) { const t = S.table; pokerIcs({ at: t.next_at, game: games[t.game] || "Hold'em", buyIn: usd(t.buy_in), place: t.name, link: location.origin + link }); return; }
    if (b.dataset.x) {
      shutSet(b.dataset.x, b.dataset.x === 'live' ? night() : S.table.next_at);
      const box = el.firstElementChild; box?.classList.add('bye'); setTimeout(draw, 200);
    }
  });
  const load = async () => {
    try { const { data, error } = await sb.rpc('poker_load', { tid }); if (error) throw error; S = data; } catch (e) { S = null; }
    draw();
  };
  if (new URLSearchParams(location.search).has('pkbn')) {        // test: ?pkbn=live | ?pkbn=sched (made-up table, no log in)
    const k = new URLSearchParams(location.search).get('pkbn');
    S = { table: { game: 'holdem', buy_in: 2000, name: '440 Room', next_at: new Date(Date.now() + 4 * 864e5).toISOString() }, seats: k === 'live' ? [{ key: 'coyne' }, { key: 'hayden' }, { key: 'greg' }] : [] };
    draw(); return;
  }
  try { const m = await currentMember(); me = m?.key || null; } catch (e) {}
  if (!me) return;
  await load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (el) start();
