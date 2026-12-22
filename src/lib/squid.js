// Squid Game: works out the season from the weekly scores + duel picks + rulings
// (squid-engine.js) and hands it to the board (440-data site-squid-game.html, window
// event 's4-squid'). Also the panels only one person sees: a token holder who owes a pick,
// and a team that two challengers picked.
import { sb, currentMember } from './supabase.js';
import { DATA_URL } from '../data/pages.js';
import { SQUID } from '../data/league.js';
import { runSquid, boardState, scoresFromHistory } from './squid-engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

// one face card per team you can pick: the same round avatar as everywhere else, drawn inline so
// its gray circle can be mint (pink once picked); tapping one only selects it, the pink button
// underneath sends it
const opt = (S, id, k) => `<button type="button" class="sq-card" data-${k}="${id}" aria-pressed="false"><span class="sq-face" data-face="${id}"></span><span class="sq-nm">${esc(nameOf(S, id))}</span></button>`;
const faceSvg = {};
function fillFaces(box) {
  box.querySelectorAll('[data-face]:empty').forEach(async (el) => {
    const id = el.dataset.face;
    faceSvg[id] = faceSvg[id] || fetch(`${DATA_URL}avatars/${id}.svg`).then((r) => (r.ok ? r.text() : ''))
      .then((t) => t.replace(/<\?xml[^>]*>/, '').replace(/#e4e4e4/gi, 'var(--face)')
        .replace(/id="([^"]+)"/g, `id="sq-${id}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#sq-${id}-$1)`).replace(/href="#([^"]+)"/g, `href="#sq-${id}-$1"`))
      .catch(() => '');
    el.innerHTML = await faceSvg[id];
  });
}
const go = (verb) => `<div class="sq-go"><button type="button" class="sq-send" data-verb="${verb}" disabled>Choose a team</button><span>Final once you lock it in.</span></div>`;

// the panels for whoever has something to do
function panels(S, me) {
  if (!me) return '';
  const out = [];
  for (const p of S.run.picks.filter((x) => x.challenger === me.key)) {
    out.push(`<section class="sq-act" data-pick="${p.forWeek}">
      <div class="sq-head"><h2>Pick your opponent</h2><span class="sq-dash"></span><span class="sq-cnt">Redemption Duel</span></div>
      <p>${p.turnedDown?.length ? `<b>${p.turnedDown.map((id) => esc(nameOf(S, id))).join(' and ')}</b> took another challenge. Pick someone else.` : 'You went out holding a Duel Token. Beat the team you pick and you take their spot.'} <b>Your pick is final.</b></p>
      <div class="sq-opts">${p.options.map((id) => opt(S, id, 'opp')).join('')}</div>${go('Challenge')}
    </section>`);
  }
  for (const c of S.run.choices.filter((x) => x.challenged === me.key)) {
    out.push(`<section class="sq-act" data-choose="${c.week}">
      <div class="sq-head"><h2>Choose your duel</h2><span class="sq-dash"></span><span class="sq-cnt">Redemption Duel</span></div>
      <p>${c.challengers.map((id) => `<b>${esc(nameOf(S, id))}</b>`).join(' and ')} both picked you. Take one duel; the other picks someone else.</p>
      <div class="sq-opts">${c.challengers.map((id) => opt(S, id, 'take')).join('')}</div>${go('Take on')}
    </section>`);
  }
  // ties never get a panel: the commish records the Rock Paper Scissors result on his page (rules: the info button by the logo)
  return out.join('');
}

// the season so far, one row per week, newest first (folded under the board)
function drawLog(S) {
  const el = document.getElementById('sqLog'); if (!el) return;
  const by = {};
  for (const l of S.run.log || []) (by[l.week] ||= []).push(l.text);
  const weeks = Object.keys(by).map(Number).sort((a, b) => b - a);
  el.hidden = !weeks.length;
  el.querySelector('ol').innerHTML = weeks.map((w) => `<li><b>${w}</b><div>${by[w].map((t) => `<span>${esc(t)}</span>`).join('')}</div></li>`).join('');
}

export function startSquidPage() {
  const box = document.getElementById('sqActions');
  let S = null, ME = null, lastHtml = null;
  async function refresh() {
    try {
      [S, ME] = await Promise.all([loadSquid(), currentMember().catch(() => null)]);
    } catch (e) { console.warn('squid', e); return; }
    window.S4_SQUID = S.board;
    window.dispatchEvent(new CustomEvent('s4-squid', { detail: S.board }));
    const html = panels(S, ME);
    if (box && html !== lastHtml) { box.innerHTML = html; lastHtml = html; fillFaces(box); }
    drawLog(S);
  }
  box?.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !S) return;
    const sec = b.closest('.sq-act'), send = sec.querySelector('.sq-send');
    if (b.classList.contains('sq-card')) {
      sec.querySelectorAll('.sq-card').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      send.disabled = false;
      send.textContent = `${send.dataset.verb} ${nameOf(S, b.dataset.opp || b.dataset.take)}`;
      return;
    }
    if (b !== send) return;
    const pick = sec.querySelector('.sq-card[aria-pressed="true"]'); if (!pick) return;
    send.disabled = true; send.textContent = 'Locking in...';
    const { error } = sec.dataset.pick
      ? await sb.rpc('squid_pick', { p_season: S.season, p_week: +sec.dataset.pick, p_challenged: pick.dataset.opp })
      : await sb.rpc('squid_choose', { p_season: S.season, p_week: +sec.dataset.choose, p_challenger: pick.dataset.take });
    if (error) { alert("That didn't save: " + error.message); send.disabled = false; send.textContent = `${send.dataset.verb} ${nameOf(S, pick.dataset.opp || pick.dataset.take)}`; return; }
    refresh();
  });
  refresh();
  // a pick or a ruling shows up for everyone right away; scores settle on the minute
  sb.channel('squid').on('postgres_changes', { event: '*', schema: 'public', table: 'squid_duels' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'squid_rulings' }, refresh).subscribe();
  setInterval(refresh, 5 * 60000);
  addEventListener('s4-auth', refresh);
}
