// The home page's Touchdown Syndicate tracker (src/components/TdHome.astro): this week's picks, who made them, and
// a check (scored) or an X (his game ended without one). Same data as the Syndicate page: 440-data docs/td/ + Supabase td_picks.
// The board moves to the next week a few hours after the Sunday night game; the finished week stays up here until the
// Tuesday flip (TICKER.to in league.js), and after that until somebody has picked for the new week.
// Testing (made-up picks, no log in): ?td=pre, ?td=live, ?td=final.
import { sb, currentMember } from './supabase.js';
import { patchHtml } from './patch.js';
import { pickStatus, parlayOf, clockGames } from './td-status.js';
import { TICKER } from '../data/league.js';

const root = document.getElementById('td-tracker');
if (root) start();

function start() {
  const BASE = root.dataset.base, DATA = root.dataset.data.replace(/\/?$/, '/') + 'td/';
  const force = new URLSearchParams(location.search).get('td');
  const DAY = 864e5;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (t, fill, d, c) => `<svg viewBox="-.4 -.4 17.6 17.6" role="img" aria-label="${t}"><title>${t}</title><circle cx="8.4" cy="8.4" r="8.4" fill="${fill}"/><path d="${d}" fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/></svg>`;
  const MARK = {
    hit: svg('Scored', '#8aebc1', 'M6.29 9.64l1.57 1.57s.11.03.14-.02l2.98-4.97', '#333333'),
    miss: svg('No touchdown', '#ff697b', 'M10.76 6.04 6.04 10.76M10.76 10.76 6.04 6.04', '#fff'),
    out: svg('Didn’t play', '#e4e4e4', 'M5.9 8.4h5', '#6f6f6c'),
    up: '<svg viewBox="0 0 18 18" role="img" aria-label="Not started"><title>Not started</title><circle cx="9" cy="9" r="7.4" fill="none" stroke="#bababa" stroke-width="1.8"/><path d="M9 4.8V9l2.8 1.8" fill="none" stroke="#bababa" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',   // the Syndicate page's clock
    live: '<i role="img" aria-label="Playing now" title="Playing now"></i>',
  };
  // position pill: the Rotundo letters are drawn as shapes, centered on their capitals (a Q's tail doesn't count). As text they sat
  // off center on iPhone / iPad (Safari ignores the font's ascent-override) and rounded up or down a pixel from row to row.
  const LETTERS = {
    QB: 'M9.41 12.28C9.48 12.28 9.54 12.28 9.6 12.28C9.7 12.28 9.76 12.31 9.83 12.38C10.24 12.97 10.97 13.37 12.04 13.44C12.26 13.45 12.39 13.34 12.46 13.14L12.66 12.48C12.73 12.24 12.63 12.11 12.37 12.08C12.09 12.04 11.86 11.97 11.67 11.85C11.56 11.79 11.57 11.69 11.67 11.61C12.41 11.03 12.85 10.11 12.85 8.88C12.85 6.91 11.38 5.73 9.41 5.73C7.41 5.73 5.95 6.91 5.95 8.88C5.95 11.1 7.41 12.22 9.41 12.28ZM7.97 8.96C7.97 7.92 8.68 7.23 9.63 7.23C10.58 7.23 11.26 7.92 11.26 8.96C11.26 10.12 10.58 10.82 9.63 10.82C8.57 10.82 7.97 10.12 7.97 8.96ZM16.42 10.7V9.69C16.42 9.59 16.49 9.51 16.6 9.5C17.92 9.41 18.57 9.61 18.57 10.19C18.57 10.9 17.77 10.94 16.6 10.89C16.49 10.88 16.42 10.81 16.42 10.7ZM14.58 12.17C15.19 12.2 15.81 12.2 16.42 12.2C18.31 12.2 20.05 12.17 20.05 10.34C20.05 9.58 19.81 9.21 19.39 8.96C19.28 8.9 19.28 8.84 19.38 8.76C19.66 8.52 19.93 8.08 19.93 7.43C19.93 5.97 18.49 5.81 16.42 5.8C15.81 5.79 15.19 5.81 14.58 5.83C14.35 5.84 14.23 5.98 14.23 6.2V11.8C14.23 12.02 14.35 12.16 14.58 12.17ZM16.42 8.25V7.25C16.42 7.14 16.49 7.07 16.6 7.06C17.91 6.96 18.39 7.16 18.39 7.74C18.39 8.45 17.75 8.5 16.6 8.43C16.49 8.42 16.42 8.36 16.42 8.25Z',
    RB: 'M10.86 8.05C10.87 8.83 10.35 9.04 8.99 9C8.77 8.99 8.65 8.91 8.65 8.8V7.32C8.65 7.21 8.72 7.14 8.83 7.13C10.34 7.03 10.86 7.38 10.86 8.05ZM6.82 12.15H8.29C8.53 12.15 8.65 12.02 8.65 11.79V10.47C8.65 10.35 8.72 10.29 8.83 10.29C9 10.29 9.16 10.28 9.32 10.28C9.42 10.27 9.49 10.31 9.54 10.39L10.4 11.9C10.5 12.07 10.63 12.15 10.83 12.15H12.06C12.34 12.15 12.45 11.96 12.32 11.72L11.41 10.06C11.35 9.95 11.38 9.88 11.49 9.83C12.11 9.52 12.5 8.94 12.5 8.03C12.49 6.08 10.9 5.78 8.65 5.79C8.04 5.78 7.42 5.79 6.81 5.82C6.57 5.84 6.46 5.98 6.46 6.2V11.79C6.46 12.02 6.58 12.15 6.82 12.15ZM15.92 10.7V9.69C15.92 9.59 15.98 9.51 16.1 9.5C17.41 9.41 18.06 9.61 18.06 10.19C18.06 10.9 17.26 10.94 16.1 10.89C15.98 10.88 15.92 10.81 15.92 10.7ZM14.07 12.17C14.68 12.2 15.3 12.2 15.92 12.2C17.81 12.2 19.54 12.17 19.54 10.34C19.54 9.58 19.3 9.21 18.88 8.96C18.77 8.9 18.77 8.84 18.87 8.76C19.16 8.52 19.43 8.08 19.43 7.43C19.42 5.97 17.99 5.81 15.92 5.8C15.3 5.79 14.68 5.81 14.07 5.83C13.84 5.84 13.72 5.98 13.72 6.2V11.8C13.72 12.02 13.84 12.16 14.07 12.17ZM15.92 8.25V7.25C15.92 7.14 15.98 7.07 16.1 7.06C17.4 6.96 17.88 7.16 17.88 7.74C17.88 8.45 17.24 8.5 16.1 8.43C15.98 8.42 15.92 8.36 15.92 8.25Z',
    WR: 'M9.83 5.87H9.41C9.19 5.87 9.06 5.98 9.01 6.18L8.34 9.19C8.3 9.36 8.16 9.36 8.12 9.19L7.56 6.17C7.53 5.96 7.38 5.85 7.17 5.85H5.7C5.46 5.85 5.32 5.99 5.37 6.24L6.33 11.83C6.37 12.05 6.5 12.15 6.72 12.15H8.3C8.51 12.15 8.64 12.05 8.7 11.84L9.27 9.67C9.32 9.49 9.45 9.49 9.5 9.67L10.07 11.84C10.13 12.05 10.26 12.15 10.47 12.15H12.22C12.43 12.15 12.57 12.04 12.6 11.82L13.46 6.24C13.49 5.99 13.38 5.85 13.13 5.85H12.11C11.89 5.85 11.76 5.96 11.72 6.18L11.23 9.2C11.2 9.37 11.06 9.39 11.01 9.21L10.23 6.17C10.17 5.96 10.05 5.87 9.83 5.87ZM19 8.05C19.01 8.83 18.49 9.04 17.13 9C16.91 8.99 16.8 8.91 16.8 8.8V7.32C16.8 7.21 16.86 7.14 16.98 7.13C18.48 7.03 19 7.38 19 8.05ZM14.96 12.15H16.44C16.67 12.15 16.8 12.02 16.8 11.79V10.47C16.8 10.35 16.86 10.29 16.98 10.29C17.15 10.29 17.3 10.28 17.46 10.28C17.56 10.27 17.63 10.31 17.68 10.39L18.54 11.9C18.64 12.07 18.78 12.15 18.98 12.15H20.21C20.49 12.15 20.6 11.96 20.46 11.72L19.55 10.06C19.5 9.95 19.52 9.88 19.63 9.83C20.25 9.52 20.64 8.94 20.64 8.03C20.63 6.08 19.05 5.78 16.8 5.79C16.19 5.78 15.56 5.79 14.95 5.82C14.72 5.84 14.6 5.98 14.6 6.2V11.79C14.6 12.02 14.73 12.15 14.96 12.15Z',
    TE: 'M12.15 5.85H7.11C6.88 5.85 6.75 5.98 6.75 6.21V6.88C6.75 7.11 6.88 7.24 7.11 7.24H8.35C8.47 7.24 8.53 7.3 8.53 7.42V11.79C8.53 12.02 8.66 12.15 8.89 12.15H10.37C10.6 12.15 10.73 12.02 10.73 11.79V7.42C10.73 7.3 10.79 7.24 10.91 7.24H12.15C12.38 7.24 12.51 7.11 12.51 6.88V6.21C12.51 5.98 12.38 5.85 12.15 5.85ZM14.13 12.15H18.89C19.12 12.15 19.25 12.02 19.25 11.79V11.23C19.25 11 19.12 10.87 18.89 10.87H16.15C16.03 10.87 15.97 10.81 15.97 10.69V9.79C15.97 9.68 16.03 9.61 16.15 9.61H18.08C18.31 9.61 18.44 9.49 18.44 9.25V8.69C18.44 8.46 18.31 8.33 18.08 8.33H16.15C16.03 8.33 15.97 8.27 15.97 8.15V7.31C15.97 7.19 16.03 7.13 16.15 7.13H18.89C19.12 7.13 19.25 7 19.25 6.77V6.21C19.25 5.98 19.12 5.85 18.89 5.85H14.13C13.9 5.85 13.77 5.98 13.77 6.21V11.79C13.77 12.02 13.9 12.15 14.13 12.15Z',
  };
  const pill = (p) => `<svg class="tdh-pos" data-p="${esc(p)}" viewBox="0 0 26 18" role="img" aria-label="${esc(p)}"><rect width="26" height="18" rx="6"/><path d="${LETTERS[p] || ''}" fill="#fff"/></svg>`;
  const ORDER = ['hit', 'live', 'up', 'miss', 'out'];

  let ME = null, NAMES = {}, CUR = null, PREV = null, PICKS = [];

  const getJson = async (f) => {
    const r = await fetch(`${DATA}${f}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    return clockGames(await r.json());
  };
  // how long before a week's lock the site flips to that week (Tuesday 6:30 AM to Sunday noon)
  const [h, m] = TICKER.to.at.split(':').map(Number);
  const FLIP = (7 - TICKER.to.day) * DAY + (12 - h - m / 60) * 36e5;

  async function load() {
    CUR = await getJson('current.json');
    if (force) return demo();
    const { data, error } = await sb.from('td_picks').select('*').eq('season', CUR.season).gte('week', CUR.week - 1).order('created_at');
    if (error) throw error;
    PICKS = data || [];
    if (PREV?.week !== CUR.week - 1) PREV = null;
    if (!PREV && PICKS.some((p) => p.week === CUR.week - 1)) PREV = await getJson(`w${CUR.week - 1}.json`).catch(() => null);
  }

  // which week to show: this one, or the one that just ended
  function week() {
    const of = (w) => PICKS.filter((p) => p.week === w);
    const now = of(CUR.week), before = PREV ? of(PREV.week) : [], toLock = Date.parse(CUR.lock) - Date.now();
    const old = (w) => Date.now() - Date.parse(w.lock) > 9 * DAY;      // season over: nothing left to track
    if (before.length && !old(PREV) && (toLock > FLIP || (!now.length && toLock > 0))) return { W: PREV, picks: before, over: true };
    return now.length && !old(CUR) ? { W: CUR, picks: now, over: false } : null;
  }

  function draw() {
    const x = week();
    root.hidden = !x;
    if (!x) return;
    const { W, picks, over } = x, open = Date.now() < Date.parse(W.lock);
    const kick = (g) => new Date(g.kick).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET';
    const rows = picks.map((pk) => {
      const p = W.players?.[pk.player_id] || {}, team = p.t || pk.team;
      const game = (W.games || []).find((g) => g.a === team || g.h === team);
      const g = over || W.final ? { ...game, state: 'post' } : game;
      const st = pickStatus({ s: p.s, g, out: p.out });
      const txt = st === 'hit' ? (p.s > 1 ? `${p.s} touchdowns` : 'Touchdown') : st === 'miss' ? 'No touchdown' : st === 'out' ? 'Didn’t play' : st === 'live' ? g.clock || 'Playing now' : game ? kick(game) : '';
      return { st, k: pk.member_key, n: p.n || pk.player_name, pos: p.p || pk.pos, team, txt, o: p.o || pk.odds || null };
    }).sort((a, b) => ORDER.indexOf(a.st) - ORDER.indexOf(b.st));
    const counted = rows.filter((r) => r.st !== 'out').length, hits = rows.filter((r) => r.st === 'hit').length;
    root.querySelector('#tdhSub').innerHTML = `Week ${esc(W.week)} · <b>${open ? `${rows.length} pick${rows.length === 1 ? '' : 's'} in` : `${hits} of ${counted} scored`}</b>`;
    // the parlay's payout: the real slip's, or about what the odds say
    const legs = rows.filter((r) => r.st !== 'out'), P = parlayOf(CUR.season, W.week, legs.map((r) => r.o));
    const bust = legs.some((r) => r.st === 'miss'), won = legs.length > 0 && hits === legs.length;
    const priced = P.real || legs.every((r) => r.o);        // no guess while FanDuel hasn't posted everyone's odds
    const pay = root.querySelector('#tdhPay');
    pay.hidden = !legs.length || !priced; pay.className = `tdh-pay${bust ? ' bust' : won ? ' won' : ''}`;
    pay.innerHTML = `<span>${bust ? 'Parlay busted' : won ? 'Parlay won' : 'Payout if all hit'}</span>${P.real ? '' : '<small>about</small>'}<b>$${P.pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>`;
    patchHtml(root.querySelector('#tdhList'), rows.map((r) => `<li class="${r.st}"><img src="${BASE}/avatars/${esc(r.k)}.svg" alt=""><div><div class="tdh-pl">${pill(r.pos)}<span title="${esc(r.n)}, ${esc(r.team)}">${esc(r.n)}</span></div><div class="tdh-by"><b>${r.k === ME?.key ? 'You' : esc(NAMES[r.k] || r.k)}</b>${r.txt ? ` · ${esc(r.txt)}` : ''}</div></div><span class="tdh-ck">${MARK[r.st]}</span></li>`).join(''));
  }

  function demo() {
    const keys = window.S4_PROFILE_KEYS || [], best = Object.values(CUR.players).filter((p) => p.td > 0).sort((a, b) => b.td - a.td);
    NAMES = window.S4_PROFILE_NAMES || {};
    CUR.lock = new Date(Date.now() + (force === 'pre' ? DAY : -DAY / 8)).toISOString();
    CUR.games.forEach((g, i) => { g.state = force === 'final' ? 'post' : force === 'live' ? ['post', 'in', 'pre'][i % 3] : 'pre'; if (g.state === 'in') g.clock = '8:42 - 3rd'; });
    PICKS = [...keys].slice(0, 9).map((k, i) => { const p = best[i * 2]; const g = CUR.games.find((x) => x.a === p.t || x.h === p.t);
      p.s = g?.state !== 'pre' && i % 2 ? 1 + (i % 3 === 0) : 0; if (force === 'final' && i === 4) p.out = 1;
      return { week: CUR.week, member_key: k, player_id: p.id, player_name: p.n, team: p.t, pos: p.p }; });
  }

  const refresh = () => load().then(draw).catch((e) => console.warn('td tracker', e.message));
  (async () => {
    if (!force) {
      ME = await currentMember();
      if (!ME) return;                       // picks are members only
      const { data } = await sb.from('members').select('key, display_name');
      (data || []).forEach((x) => { NAMES[x.key] = x.display_name; });
    }
    await refresh();
    if (force) return;
    sb.channel('td-home').on('postgres_changes', { event: '*', schema: 'public', table: 'td_picks' }, refresh).subscribe();
    setInterval(() => { if (!document.hidden) refresh(); }, 120000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  })();
}
