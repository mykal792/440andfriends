// The home page's Touchdown Syndicate tracker (src/components/TdHome.astro): this week's picks, who made them, and
// a check (scored) or an X (his game ended without one). Same data as the Syndicate page: 440-data docs/td/ + Supabase td_picks.
// The board moves to the next week a few hours after the Sunday night game; the finished week stays up here until the
// Tuesday flip (TICKER.to in league.js), and after that until somebody has picked for the new week.
// Testing (made-up picks, no log in): ?td=pre, ?td=live, ?td=final.
import { sb, currentMember } from './supabase.js';
import { patchHtml } from './patch.js';
import { pickStatus } from './td-status.js';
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
  const ORDER = ['hit', 'live', 'up', 'miss', 'out'];

  let ME = null, NAMES = {}, CUR = null, PREV = null, PICKS = [];

  const getJson = async (f) => {
    const r = await fetch(`${DATA}${f}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    return r.json();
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
      return { st, k: pk.member_key, n: p.n || pk.player_name, pos: p.p || pk.pos, team, txt };
    }).sort((a, b) => ORDER.indexOf(a.st) - ORDER.indexOf(b.st));
    const counted = rows.filter((r) => r.st !== 'out').length, hits = rows.filter((r) => r.st === 'hit').length;
    root.querySelector('#tdhSub').innerHTML = `Week ${esc(W.week)} · <b>${open ? `${rows.length} pick${rows.length === 1 ? '' : 's'} in` : `${hits} of ${counted} scored`}</b>`;
    patchHtml(root.querySelector('#tdhList'), rows.map((r) => `<li class="${r.st}"><img src="${BASE}/avatars/${esc(r.k)}.svg" alt=""><div><div class="tdh-pl"><i class="tdh-pos" data-p="${esc(r.pos)}" style="font-style:normal">${esc(r.pos)}</i><span title="${esc(r.n)}, ${esc(r.team)}">${esc(r.n)}</span></div><div class="tdh-by"><b>${r.k === ME?.key ? 'You' : esc(NAMES[r.k] || r.k)}</b>${r.txt ? ` · ${esc(r.txt)}` : ''}</div></div><span class="tdh-ck">${MARK[r.st]}</span></li>`).join(''));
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
