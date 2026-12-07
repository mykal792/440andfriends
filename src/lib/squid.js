// Squid Game: works out the season from the weekly scores + duel picks + rulings
// (squid-engine.js) and hands it to the board (440-data site-squid-game.html, window
// event 's4-squid'). Also the panels only one person sees: a token holder who owes a pick,
// a team that two challengers picked, and the two teams in a tie.
import { sb, currentMember } from './supabase.js';
import { DATA_URL } from '../data/pages.js';
import { SQUID } from '../data/league.js';
import { runSquid, boardState, scoresFromHistory } from './squid-engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

const KNOWN_DUELS = { 2026: [{ week: 7, challenger: 'garrett', challenged: 'scarpitti' }, { week: 10, challenger: 'scarpitti', challenged: 'schilling' }] };

// everything the engine needs, for the season the scores feed is on (or the latest one)
export async function loadSquid() {
  const t = Math.floor(Date.now() / 60000);
  const [hist, feed, mem] = await Promise.all([
    fetch(`${DATA_URL}history/matchups.json?t=${t}`).then((r) => r.json()).catch(() => ({ games: [] })),
    fetch(`${DATA_URL}squid-scores.json?t=${t}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    sb.from('members').select('key, display_name, active'),
  ]);
  const games = hist.games || [];
  const season = feed?.season || Math.max(...games.map((g) => g.season));
  const scores = scoresFromHistory(games, season);
  // a week the feed has closed but the history file hasn't picked up yet
  if (feed && feed.season === season && feed.final && feed.week && !scores[feed.week]) scores[feed.week] = { ...feed.scores };
  const names = Object.fromEntries((mem.data || []).map((m) => [m.key, m.display_name]));
  const ids = scores[1] ? Object.keys(scores[1]) : (mem.data || []).filter((m) => m.active).map((m) => m.key);
  const players = ids.sort().map((id) => ({ id, name: String(names[id] || id).toUpperCase() }));
  const [dq, rq] = await Promise.all([
    sb.from('squid_duels').select('week, challenger, challenged, declined').eq('season', season),
    sb.from('squid_rulings').select('key, winner, note').eq('season', season),
  ]);
  // before the database update (migration 023) runs, 2026's duels from the Wix page
  const duels = dq.error ? (KNOWN_DUELS[season] || []) : (dq.data || []);
  const run = runSquid({ players, scores, duels, rulings: rq.data || [], cfg: SQUID, season });
  const week = feed && feed.season === season && feed.week ? feed.week : run.lastWeek + 1;
  const board = boardState(run, { week, prize: SQUID.prize, cfg: SQUID });
  return { run, board, season, week, feed, names, players, dbReady: !dq.error };
}

const nameOf = (S, id) => S.players.find((p) => p.id === id)?.name || String(id).toUpperCase();

// the panels for whoever has something to do
function panels(S, me) {
  if (!me) return '';
  const out = [];
  for (const p of S.run.picks.filter((x) => x.challenger === me.key)) {
    out.push(`<section class="sq-act" data-pick="${p.forWeek}">
      <h2>Pick your opponent</h2>
      <p>You went out holding a Duel Token, so you get a Redemption Duel in <b>Week ${p.forWeek}</b>. Pick an active team before kickoff. Beat them and you take their spot; lose and you're done. <b>Your pick is final.</b></p>
      <div class="sq-opts">${p.options.map((id) => `<button type="button" data-opp="${id}"><img src="${DATA_URL}avatars/${id}.svg" alt="" width="44" height="44"><span>${esc(nameOf(S, id))}</span></button>`).join('')}</div>
    </section>`);
  }
  for (const c of S.run.choices.filter((x) => x.challenged === me.key)) {
    out.push(`<section class="sq-act" data-choose="${c.week}">
      <h2>You've been challenged twice</h2>
      <p>${c.challengers.map((id) => `<b>${esc(nameOf(S, id))}</b>`).join(' and ')} both picked you for Week ${c.week}. You choose which duel to take; the other has to pick someone else.</p>
      <div class="sq-opts">${c.challengers.map((id) => `<button type="button" data-take="${id}"><img src="${DATA_URL}avatars/${id}.svg" alt="" width="44" height="44"><span>${esc(nameOf(S, id))}</span></button>`).join('')}</div>
    </section>`);
  }
  for (const t of S.run.ties.filter((x) => x.ids.includes(me.key))) {
    const opp = t.ids.filter((id) => id !== me.key).map((id) => esc(nameOf(S, id))).join(' and ');
    out.push(`<section class="sq-act">
      <h2>It's a tie</h2>
      <p>${esc(t.context)}: you and ${opp} finished on exactly the same score. It's settled by Rock Paper Scissors, <b>best of ${SQUID.tieBreak.bestOf}</b>. Play it, and the commish records the winner.</p>
      <a class="sq-go" href="${BASE_URL}/rps/">Play Rock Paper Scissors</a>
    </section>`);
  }
  return out.join('');
}

export function startSquidPage() {
  const box = document.getElementById('sqActions');
  let S = null, ME = null;
  async function refresh() {
    try {
      [S, ME] = await Promise.all([loadSquid(), currentMember().catch(() => null)]);
    } catch (e) { console.warn('squid', e); return; }
    window.S4_SQUID = S.board;
    window.dispatchEvent(new CustomEvent('s4-squid', { detail: S.board }));
    if (box) box.innerHTML = panels(S, ME);
  }
  box?.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !S) return;
    if (b.dataset.opp) {
      const wk = +b.closest('[data-pick]').dataset.pick, who = nameOf(S, b.dataset.opp);
      if (!confirm(`Challenge ${who} in Week ${wk}? This is final.`)) return;
      const { error } = await sb.rpc('squid_pick', { p_season: S.season, p_week: wk, p_challenged: b.dataset.opp });
      if (error) return alert("That pick didn't save: " + error.message);
      refresh();
    }
    if (b.dataset.take) {
      const wk = +b.closest('[data-choose]').dataset.choose, who = nameOf(S, b.dataset.take);
      if (!confirm(`Take ${who}'s challenge for Week ${wk}?`)) return;
      const { error } = await sb.rpc('squid_choose', { p_season: S.season, p_week: wk, p_challenger: b.dataset.take });
      if (error) return alert("That didn't save: " + error.message);
      refresh();
    }
  });
  refresh();
  // a pick or a ruling shows up for everyone right away; scores settle on the minute
  sb.channel('squid').on('postgres_changes', { event: '*', schema: 'public', table: 'squid_duels' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'squid_rulings' }, refresh).subscribe();
  setInterval(refresh, 5 * 60000);
  addEventListener('s4-auth', refresh);
}
