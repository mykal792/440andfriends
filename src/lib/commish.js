// The commissioner's page: behind-the-scenes controls, commish only (the database refuses
// anyone else's changes too). First section: Squid Game. The season runs itself from the
// scores; this is for what the scores can't decide: duel picks texted to the commish,
// tie-breaks, and rulings (Constitution > Squid Game (vii) Commissioner Authority).
import { sb, currentMember } from './supabase.js';
import { loadSquid } from './squid.js';

const root = document.getElementById('cm');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let S = null, RULINGS = [], DUELS = [];
const nm = (id) => S.players.find((p) => p.id === id)?.name || String(id || '').toUpperCase();
const opt = (id, sel) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(nm(id))}</option>`;

async function load() {
  const me = await currentMember({ fresh: true }).catch(() => null);
  if (!me?.is_commish) { root.innerHTML = '<p class="cm-no">This page is for the commissioner.</p>'; return; }
  S = await loadSquid();
  const [d, r] = await Promise.all([
    sb.from('squid_duels').select('*').eq('season', S.season).order('week'),
    sb.from('squid_rulings').select('*').eq('season', S.season).order('created_at'),
  ]);
  DUELS = d.data || []; RULINGS = r.data || [];
  draw(!d.error);
}

function draw(dbOk) {
  const R = S.run, out = new Set(R.eliminated.map((e) => e.id)), act = R.active;
  const todo = [];
  R.picks.forEach((p) => todo.push(`<li><b>${esc(nm(p.challenger))}</b> owes a duel pick for Week ${p.forWeek}. He can pick on the Squid Game page, or enter it below.</li>`));
  R.choices.forEach((c) => todo.push(`<li><b>${esc(nm(c.challenged))}</b> was picked by ${c.challengers.map((x) => esc(nm(x))).join(' and ')} for Week ${c.week} and has to choose one.
    ${c.challengers.map((x) => `<button type="button" class="cm-btn" data-take="${x}" data-week="${c.week}">Take ${esc(nm(x))}</button>`).join(' ')}</li>`));
  R.ties.forEach((t) => todo.push(`<li><b>Tie</b> · ${esc(t.context)}: ${t.ids.map((x) => esc(nm(x))).join(' and ')}. Who won Rock Paper Scissors?
    ${t.ids.map((x) => `<button type="button" class="cm-btn" data-tie="${t.key}" data-who="${x}">${esc(nm(x))}</button>`).join(' ')}</li>`));

  const phase = R.champion ? `Champion: <b>${esc(nm(R.champion))}</b> (beat ${esc(nm(R.runnerUp))} in Week ${R.finalWeek})`
    : `Week ${S.week} · ${act.length} left · final in Week ${R.finalWeek}`;
  root.innerHTML = `
  ${dbOk ? '' : '<p class="cm-warn">The Squid Game database update (023) hasn\'t been run yet, so nothing here can be saved. Run it from GitHub: Actions → Database update → apply.</p>'}
  <section class="cm-box">
    <h2>Squid Game ${S.season}</h2>
    <p class="cm-sub">${phase}</p>
    <h3>Needs you</h3>
    ${todo.length ? `<ul class="cm-todo">${todo.join('')}</ul>` : '<p class="cm-ok">Nothing right now. The weekly token and the low score settle themselves from the final scores.</p>'}

    <h3>Enter a duel</h3>
    <p class="cm-sub">For a pick texted to you. It sends everyone the "selected" notice.</p>
    <form class="cm-row" id="cmDuel">
      <label>Challenger <select name="c">${[...out].map((x) => opt(x, R.picks[0]?.challenger)).join('')}</select></label>
      <label>picks <select name="d">${act.map((x) => opt(x)).join('')}</select></label>
      <label>Week <input name="w" type="number" min="1" max="30" value="${R.picks[0]?.forWeek || S.week}"></label>
      <button class="cm-btn dark">Save duel</button>
    </form>
    ${DUELS.length ? `<ul class="cm-list">${DUELS.map((d) => `<li>Week ${d.week}: <b>${esc(nm(d.challenger))}</b> → ${esc(nm(d.challenged))}${d.declined ? ' <i>(declined, picking again)</i>' : ''}
      <button type="button" class="cm-x" data-del-duel="${d.id}" aria-label="Remove">Remove</button></li>`).join('')}</ul>` : ''}

    <h3>A ruling</h3>
    <p class="cm-sub">Commissioner Authority: send a team home in a week instead of the low score.</p>
    <form class="cm-row" id="cmOut">
      <label>Week <input name="w" type="number" min="1" max="30" value="${S.week}"></label>
      <label>Out <select name="who">${act.concat([...out]).map((x) => opt(x)).join('')}</select></label>
      <label class="cm-grow">Note <input name="note" placeholder="Why (shows here only)"></label>
      <button class="cm-btn dark">Save ruling</button>
    </form>
    ${RULINGS.length ? `<ul class="cm-list">${RULINGS.map((r) => `<li>${esc(r.key.startsWith('out-') ? `Week ${r.key.slice(4)}: ${nm(r.winner)} goes out` : `${r.key}: ${nm(r.winner)} won the tie-break`)}${r.note ? ` · <i>${esc(r.note)}</i>` : ''}
      <button type="button" class="cm-x" data-del-rule="${esc(r.key)}">Remove</button></li>`).join('')}</ul>` : ''}

    <h3>The season so far</h3>
    <ol class="cm-log">${R.log.map((l) => `<li><span>Wk ${l.week}</span>${esc(l.text)}</li>`).join('')}</ol>
  </section>`;
}

const fail = (e) => e && (alert("That didn't save: " + e.message), true);
root.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === 'cmDuel') {
    if (!confirm(`${nm(f.get('c'))} challenges ${nm(f.get('d'))} in Week ${f.get('w')}? Everyone gets a notice.`)) return;
    const { error } = await sb.rpc('squid_pick', { p_season: S.season, p_week: +f.get('w'), p_challenged: f.get('d'), p_challenger: f.get('c') });
    if (fail(error)) return;
  }
  if (e.target.id === 'cmOut') {
    if (!confirm(`${nm(f.get('who'))} goes out in Week ${f.get('w')}, instead of the low score?`)) return;
    const { error } = await sb.from('squid_rulings').upsert({ season: S.season, key: `out-${+f.get('w')}`, winner: f.get('who'), note: f.get('note') || null });
    if (fail(error)) return;
  }
  load();
});
root.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  let error = null;
  if (b.dataset.tie) {
    if (!confirm(`${nm(b.dataset.who)} won the tie-break?`)) return;
    ({ error } = await sb.from('squid_rulings').upsert({ season: S.season, key: b.dataset.tie, winner: b.dataset.who, note: 'Rock Paper Scissors, best of 7' }));
  } else if (b.dataset.take) {
    ({ error } = await sb.rpc('squid_choose', { p_season: S.season, p_week: +b.dataset.week, p_challenger: b.dataset.take }));
  } else if (b.dataset.delDuel) {
    if (!confirm('Remove this duel?')) return;
    ({ error } = await sb.from('squid_duels').delete().eq('id', +b.dataset.delDuel));
  } else if (b.dataset.delRule) {
    if (!confirm('Remove this ruling?')) return;
    ({ error } = await sb.from('squid_rulings').delete().eq('season', S.season).eq('key', b.dataset.delRule));
  } else return;
  if (!fail(error)) load();
});

load();
addEventListener('s4-auth', load);
