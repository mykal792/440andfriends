// Dues calculator: a fold in Settings > Commissioner (commish.js draws the card, this fills it).
// Type what each prize should pay (playoff places, weekly bonus, high score, Dot Pot, Squid Game,
// Thanksgiving DK) and it works out the dues per team; or hold the dues and the playoff pool takes
// whatever is left. Three sliders split the playoff pool between 1st, 2nd and 3rd (they always add
// up to 100%; moving one shares the rest between the other two the way they were split).
// Working numbers stay on this device (localStorage 'dues-calc'). "Publish" saves the final breakdown as
// league_settings 'payouts' (src/lib/payouts.js), which the Payouts pop-up and the Constitution read.
// Starting numbers + the "now" comparison: DUES in src/data/league.js.
import { DUES, BONUS, SQUID, DOT_POT } from '../data/league.js';
import * as CON from '../data/constitution.js';
import { sb } from './supabase.js';
import { PAYOUT_KEY, loadPayouts, extraColor } from './payouts.js';

const KEY = 'dues-calc';
// where it starts: the agreed money (the Constitution's MONEY)
// the next season's agreed money (MONEY_2027 once the Constitution keeps both years; MONEY before that)
const MONEY = CON.MONEY_2027 || CON.MONEY;
const YEAR = MONEY.season ?? CON.CONSTITUTION.season + 1;
const PLAN = { label: `${YEAR} plan`, season: YEAR, teams: MONEY.teams, dues: MONEY.dues, playoffs: [...MONEY.playoffs],
  bonus: { amt: MONEY.bonus.amt, weeks: MONEY.bonus.n }, high: { ...MONEY.high }, dot: { ...MONEY.dot }, squid: MONEY.squid, tg: [...MONEY.tg] };
const NPOS = DOT_POT.positions.length;
const PLACE = ['1st', '2nd', '3rd'];
// the profile money colors, so a part of the money wears the same color everywhere
const C = { playoffs: '#2eb57b', bonus: '#ed402e', high: '#0c9bd7', dot: '#f6c835', squid: '#fb287e', tg: '#f4862c' };
const MEDAL = ['#f6c835', '#e2e2e2', '#cd905e'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, cents) => {
  const neg = n < 0; n = Math.abs(n);
  const s = '$' + n.toLocaleString('en-US', { minimumFractionDigits: cents && n % 1 ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return neg ? '-' + s : s;
};
const num = (v) => { const n = parseFloat(String(v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
const r5 = (n) => Math.round(n / 5) * 5;

// state: the season prizes, teams, the playoff split (fractions), the pool, and whether the dues are held
function fromPlan(p) {
  const pool = p.playoffs.reduce((a, b) => a + b, 0);
  return { teams: p.teams, bonus: { ...p.bonus }, high: { ...p.high }, dot: { ...p.dot }, squid: p.squid, tg: [...p.tg],
    extra: (p.extra || []).map((x) => ({ ...x })),
    pct: p.playoffs.map((d) => d / pool), pool, hold: true, round: true, dues: p.dues, season: p.season || new Date().getFullYear() + 1 };
}
// prizes the commish adds himself (Big Dot, ...): a name, $ each, how many get paid.
// Big Dot = a season-long dot per Dot Pot position: the top scorer at each one for the season.
const SUPER = { name: 'Big Dot', amt: 25, n: NPOS, note: `Top ${DOT_POT.positions.join(', ')} for the season` };
let S, box, PUB = null, ASK = false;

// what each season pot costs (a switched-off feature costs nothing)
function pots(s = S) {
  return [
    BONUS.on && { k: 'bonus', name: 'Weekly Bonus', amt: s.bonus.amt * s.bonus.weeks },
    BONUS.on && { k: 'high', name: 'High Score', amt: s.high.amt * s.high.weeks },
    DOT_POT.on && { k: 'dot', name: 'Dot Pot', amt: s.dot.amt * NPOS * s.dot.weeks },
    SQUID.on && { k: 'squid', name: 'Squid Game', amt: s.squid },
    { k: 'tg', name: 'Thanksgiving DK', amt: s.tg[0] + s.tg[1] },
    ...(s.extra || []).map((x, i) => ({ k: `x${i}`, name: x.name || 'New prize', amt: x.amt * x.n, c: extraColor(i) })),
  ].filter(Boolean);
}
const season = (s = S) => pots(s).reduce((a, p) => a + p.amt, 0);
// frozen dues: the pool is what's left; otherwise the dues follow the prizes.
// "Round dues to $5" (S.round): frozen dues snap to the nearest $5; unfrozen, the playoff pool moves by the
// smallest amount that lands the dues on a $5 step (up or down). snap=false while a box is being typed in.
let ADJ = 0;   // how far the pool was nudged from the one you set, shown under the dues
const step5 = (n) => Math.round(n / 5) * 5;
function settle(snap = true) {
  if (S.hold) {
    ADJ = 0;
    if (snap && S.round) S.dues = Math.max(5, step5(S.dues));
    S.pool = Math.round(S.dues * S.teams - season());
    return;
  }
  if (!snap) ADJ = 0;                       // a box was typed in: that pool is yours
  else {
    const base = S.pool - ADJ; ADJ = 0;     // nudge from your own pool, never stack nudges
    S.pool = base;
    if (S.round) {
      const sea = season();
      let t = step5((base + sea) / S.teams), pool = t * S.teams - sea;
      if (pool < 0) { t = Math.ceil(sea / S.teams / 5) * 5; pool = t * S.teams - sea; }
      ADJ = pool - base; S.pool = pool;
    }
  }
  S.dues = (S.pool + season()) / S.teams;
}
// the places in dollars: 2nd and 3rd to the nearest $5, 1st takes the rest, so they add up to the pool
function places(pool = S.pool, pct = S.pct) {
  const d2 = r5(pool * pct[1]), d3 = r5(pool * pct[2]);
  return [pool - d2 - d3, d2, d3];
}
function nowTotals() {
  const n = DUES.now, s = fromPlan(n);
  const list = { playoffs: s.pool, ...Object.fromEntries(pots(s).map((p) => [p.k, p.amt])) };
  return { list, total: n.dues * n.teams, dues: n.dues, teams: n.teams };
}

// Save keeps a copy on this device (never the league's): it's what the calculator opens with next time
let SAVED = null;   // { at, state }
function load() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (o?.state?.pct?.length === 3 && o.state.teams) { SAVED = o; const st = clone(o.state); st.season ??= PLAN.season || new Date().getFullYear() + 1; st.round ??= true; st.extra ??= []; return st; }
  } catch {}
  return fromPlan(PLAN);
}
const clone = (o) => JSON.parse(JSON.stringify(o));
const key = (st) => st && ['teams', 'hold', 'round', 'dues', 'pool', 'squid', 'season'].map((k) => st[k]).concat(st.pct.map((x) => Math.round(x * 1e6)), [st.bonus, st.high, st.dot, st.tg, st.extra || []].map((x) => JSON.stringify(x))).join('|');
function saveNow() {
  SAVED = { at: new Date().toISOString(), state: clone(S) };
  try { localStorage.setItem(KEY, JSON.stringify(SAVED)); } catch {}
}
const stamp = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function drawSave() {
  const el = box.querySelector('[data-o="saved"]'); if (!el) return;
  const dirty = !SAVED || key(SAVED.state) !== key(S);
  el.innerHTML = SAVED
    ? (dirty ? '<span class="dc-dot"></span>Changes not saved yet.' : `<span class="cm-nfix">Saved</span>${stamp(SAVED.at)}. Only you can see it, on this device.`)
    : 'Not saved yet. Saving keeps these numbers on this device for you; the league sees nothing.';
  const b = box.querySelector('[data-dc="save"]'); if (b) b.disabled = !dirty;
}

/* ------------------------------------------------------------------ drawing */
const field = (f, val, { pre = '$', label, w = '' } = {}) => `<label class="dc-in${w}"><span class="dc-pre" aria-hidden="true">${pre}</span><input
  inputmode="numeric" autocomplete="off" data-f="${f}" value="${esc(val)}" aria-label="${esc(label)}"></label>`;
const wks = (f, val, label, post = 'wks') => `<label class="dc-in dc-wk"><input inputmode="numeric" autocomplete="off" data-f="${f}" value="${val}" aria-label="${esc(label)}"><span class="dc-post" aria-hidden="true">${post}</span></label>`;

function potRow(k) {
  const x = (t) => `<span class="dc-x" aria-hidden="true">${t}</span>`;
  const rows = {
    bonus: ['Weekly Bonus', 'A category a week + Points Against', `${field('bonus.amt', S.bonus.amt, { label: 'Weekly Bonus, each' })}${x('×')}${wks('bonus.weeks', S.bonus.weeks, 'How many bonuses', 'paid')}`],
    high: ['High Score', 'Top score each week', `${field('high.amt', S.high.amt, { label: 'High Score, a week' })}${x('×')}${wks('high.weeks', S.high.weeks, 'High Score weeks')}`],
    dot: ['Dot Pot', `${DOT_POT.positions.join(', ')} each week`, `${field('dot.amt', S.dot.amt, { label: 'Dot Pot, a dot' })}${x(`× ${NPOS} ×`)}${wks('dot.weeks', S.dot.weeks, 'Dot Pot weeks')}`],
    squid: ['Squid Game', 'Last one standing', field('squid', S.squid, { label: 'Squid Game prize' })],
    tg: ['Thanksgiving DK', '1st + 2nd', `${field('tg.0', S.tg[0], { label: 'Thanksgiving 1st' })}${x('+')}${field('tg.1', S.tg[1], { label: 'Thanksgiving 2nd' })}`],
  }[k];
  return `<li class="dc-pot" style="--c:${C[k]}"><span class="dc-sw"></span><span class="dc-nm"><b>${rows[0]}</b><small>${rows[1]}</small></span>
    <span class="dc-math">${rows[2]}</span><b class="dc-tot" data-o="pot.${k}"></b></li>`;
}

function extraRow(i) {
  const x = S.extra[i];
  return `<li class="dc-pot dc-xp" style="--c:${extraColor(i)}"><span class="dc-sw"></span><span class="dc-nm"><input class="dc-name" data-f="x.${i}.name" value="${esc(x.name)}" placeholder="Prize name" aria-label="Prize name" maxlength="40"><small>${esc(x.note || 'Your own prize')}</small></span>
    <span class="dc-math">${field(`x.${i}.amt`, x.amt, { label: `${x.name || 'Prize'}, each` })}<span class="dc-x" aria-hidden="true">×</span>${wks(`x.${i}.n`, x.n, `${x.name || 'Prize'}, how many`, 'paid')}</span>
    <b class="dc-tot" data-o="pot.x${i}"></b><button type="button" class="dc-del" data-del="${i}" aria-label="Remove ${esc(x.name || 'this prize')}"><svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8"/></svg></button></li>`;
}

function draw() {
  const P = places();
  box.querySelector('.dc').innerHTML = `
    <div class="dc-top">
      <div class="dc-due">
        <span class="cm-lbl">Dues</span>
        <label class="dc-big"><span aria-hidden="true">$</span><input inputmode="decimal" autocomplete="off" data-f="dues" aria-label="Dues per team"></label>
        <span class="dc-per">a team</span>
      </div>
      <div class="dc-side">
        <div class="dc-teams"><span class="cm-lbl">Teams</span><span class="dc-step"><button type="button" class="cm-go" data-teams="-1" aria-label="One less team">&minus;</button><b data-o="teams"></b><button type="button" class="cm-go" data-teams="1" aria-label="One more team">+</button></span></div>
        <div class="dc-hold"><span>Freeze dues<small>On: prize changes come out of the playoff pool</small></span><button type="button" class="dc-swt dc-holdb" role="switch" aria-checked="${S.hold}" aria-label="Freeze dues"><i></i></button></div>
        <div class="dc-hold"><span>Round dues to $5<small>The playoff pool moves a little to keep dues even</small></span><button type="button" class="dc-swt dc-roundb" role="switch" aria-checked="${S.round}" aria-label="Round dues to $5"><i></i></button></div>
      </div>
    </div>
    <p class="dc-round" data-o="round" hidden></p>
    <div class="dc-card">
      <div class="dc-bar" role="img" aria-label="Where the dues go" data-o="bar"></div>
      <ul class="dc-key" data-o="key"></ul>
    </div>
    <p class="cm-warn" data-o="warn" hidden></p>

    <h3 class="cm-h3 dc-h3">Playoffs <b data-o="pool-h"></b></h3>
    <div class="dc-pool"><span class="cm-lbl">Playoff pool</span>${field('pool', S.pool, { label: 'Playoff pool', w: ' dc-wide' })}</div>
    <ul class="dc-places">${PLACE.map((p, i) => `<li class="dc-pl" style="--m:${MEDAL[i]}">
      <span class="dc-medal">${i + 1}</span>
      <span class="dc-sl"><input type="range" min="0" max="100" step="any" data-sl="${i}" aria-label="${p} place share"><b data-o="pct.${i}"></b></span>
      ${field(`pl.${i}`, P[i], { label: `${p} place` })}
    </li>`).join('')}</ul>
    <p class="cm-warn" data-o="order" hidden></p>

    <h3 class="cm-h3 dc-h3">Season prizes <b data-o="season-h"></b></h3>
    <ul class="dc-pots">${pots().map((p) => (p.k[0] === 'x' ? extraRow(+p.k.slice(1)) : potRow(p.k))).join('')}</ul>
    <div class="dc-add">${S.extra.some((x) => x.name === SUPER.name) ? '' : `<button type="button" class="cm-btn" data-dc="add-super">+ ${SUPER.name}</button>`}<button type="button" class="cm-btn" data-dc="add">+ Add a prize</button></div>

    <h3 class="cm-h3 dc-h3">Save</h3>
    <p class="dc-st" data-o="saved"></p>
    <div class="dc-acts">
      <button type="button" class="cm-btn dark" data-dc="save">Save</button>
      <button type="button" class="cm-btn" data-dc="copy">Copy the breakdown</button>
      <button type="button" class="cm-btn" data-dc="plan">Start over: ${esc(PLAN.label)}</button>
      <button type="button" class="cm-btn" data-dc="now">Start over: ${esc(DUES.now.label)}</button>
    </div>
    <p class="dc-msg" data-o="msg" aria-live="polite"></p>

    <h3 class="cm-h3 dc-h3">Publish to the league</h3>
    <div class="dc-pub" data-o="pub"></div>`;
  update();
}

// write every number on the page (inputs being typed in are left alone)
function update() {
  const el = (k) => box.querySelector(`[data-o="${k}"]`);
  const put = (f, v) => { const i = box.querySelector(`[data-f="${f}"]`); if (i && document.activeElement !== i) i.value = v; };
  const P = places(), seasonAmt = season(), total = S.pool + seasonAmt;
  const dues = total / S.teams;
  put('dues', Number.isInteger(Math.round(dues * 100) / 100) ? Math.round(dues) : dues.toFixed(2));
  { const i = box.querySelector('[data-f="dues"]'); i.style.width = `${Math.max(2, i.value.length) + 0.3}ch`; }  // hug the number so it centers
  put('pool', S.pool);
  P.forEach((d, i) => put(`pl.${i}`, d));
  el('teams').textContent = S.teams;
  // rounding help: dues with cents -> offer the next whole $5
  const up = Math.ceil(dues / 5) * 5, rd = el('round');
  const odd = !(Math.abs(dues - Math.round(dues)) < 0.005 && Math.round(dues) % 5 === 0) && dues > 0;
  if (S.round && ADJ) {
    rd.hidden = false;
    rd.innerHTML = `<span class="dc-dot"></span>Playoff pool ${ADJ > 0 ? '+' : '\u2212'}${money(Math.abs(ADJ))} so the dues land on ${money(dues, true)}.`;
  } else if (odd && !S.round) {
    rd.hidden = false;
    rd.innerHTML = `${money(dues, true)} isn\u2019t a round number. <button type="button" class="cm-btn sm" data-dc="round">Make it ${money(up)}</button><span>${money(up * S.teams - total)} more goes to the playoff pool.</span>`;
  } else rd.hidden = true;
  // the bar + key, with the change from now
  const now = nowTotals();
  const parts = [{ k: 'playoffs', name: 'Playoffs', amt: S.pool }, ...pots()];
  el('bar').innerHTML = parts.filter((p) => p.amt > 0).map((p) => `<i style="flex:${p.amt};background:${p.c || C[p.k]}"></i>`).join('');
  const diff = (a, b) => { const d = a - (b || 0); return d ? `<em class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${money(Math.abs(d))}</em>` : '<em>—</em>'; };
  el('key').innerHTML = parts.map((p) => `<li><i style="background:${p.c || C[p.k]}"></i><span>${p.name}</span><b>${money(p.amt)}</b><small>${total > 0 ? Math.round(p.amt / total * 100) : 0}%</small>${diff(p.amt, now.list[p.k])}</li>`).join('')
    + `<li class="dc-sum"><i></i><span>${S.teams} × ${money(dues, true)}</span><b>${money(total)}</b><small></small>${diff(total, now.total)}</li>`
    + `<li class="dc-vs"><span>Change from ${esc(DUES.now.label)}: ${now.teams} teams × ${money(now.dues)} = ${money(now.total)}</span></li>`;
  const w = el('warn');
  w.hidden = S.pool >= 0;
  if (!w.hidden) w.textContent = `The season prizes cost ${money(-S.pool)} more than the dues bring in. Raise the dues or trim a prize.`;
  // sliders + percentages
  P.forEach((d, i) => {
    const pc = S.pool > 0 ? d / S.pool * 100 : S.pct[i] * 100;
    const sl = box.querySelector(`[data-sl="${i}"]`);
    if (document.activeElement !== sl) sl.value = pc;
    sl.style.setProperty('--v', `${pc}%`);
    el(`pct.${i}`).textContent = `${Math.round(pc)}%`;
  });
  const o = el('order');
  o.hidden = P[0] >= P[1] && P[1] >= P[2];
  if (!o.hidden) o.textContent = P[1] > P[0] ? '2nd place pays more than 1st.' : '3rd place pays more than 2nd.';
  el('pool-h').textContent = money(S.pool);
  el('season-h').textContent = money(seasonAmt);
  for (const p of pots()) el(`pot.${p.k}`).textContent = money(p.amt);
  box.querySelector('.cm-note') && (box.querySelector('.cm-note').innerHTML = PUB ? `${same(payload(), PUB) ? '<span class="cm-nfix">Published</span>' : ''} ${money(dues, true)} a team` : `${money(dues, true)} a team`);
  if (!ASK) drawPub();
  drawSave();
}

// what gets published: the whole breakdown in dollars
function payload() {
  const P = places();
  return { season: S.season, teams: S.teams, dues: Math.round((S.pool + season()) / S.teams * 100) / 100, playoffs: P,
    bonus: { ...S.bonus }, high: { ...S.high }, dot: { ...S.dot }, squid: S.squid, tg: [...S.tg],
    ...(S.extra.length ? { extra: S.extra.map((x) => ({ name: x.name.trim() || 'Prize', amt: x.amt, n: x.n, ...(x.note ? { note: x.note } : {}) })) } : {}) };
}
const same = (a, b) => a && b && JSON.stringify({ ...a, published_at: 0 }) === JSON.stringify({ ...b, published_at: 0 });
function drawPub() {
  const el = box.querySelector('[data-o="pub"]'); if (!el) return;
  const now = payload(), live = same(now, PUB);
  const when = PUB?.published_at ? new Date(PUB.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const status = PUB
    ? `<p class="dc-st"><span class="cm-nfix">Published</span>${money(PUB.dues, true)} a team for ${PUB.season}${when ? `, ${when}` : ''}.${live ? ' These numbers match it.' : ' <b>The numbers above are different.</b>'}</p>`
    : '<p class="dc-st">Nothing published yet. The Payouts pop-up and the Constitution show their own numbers.</p>';
  el.innerHTML = `${status}
    <div class="dc-prow"><span class="cm-lbl">Season</span><span class="dc-step"><button type="button" class="cm-go" data-season="-1" aria-label="Earlier season">&minus;</button><b>${S.season}</b><button type="button" class="cm-go" data-season="1" aria-label="Later season">+</button></span></div>
    ${ASK ? `<div class="dc-ask"><p>This puts ${money(now.dues, true)} a team and these payouts on the Constitution now, and on the Payouts pop-up once the ${S.season} season starts. Everyone in the league will see them.</p>
      <div class="dc-acts"><button type="button" class="cm-btn dark" data-dc="pub-yes">Publish</button><button type="button" class="cm-btn" data-dc="pub-no">Cancel</button></div><p class="dc-msg cm-msg" aria-live="polite"></p></div>`
    : `<div class="dc-acts"><button type="button" class="cm-btn dark${PUB ? '' : ' wide'}" data-dc="pub"${live || now.dues <= 0 || S.pool < 0 ? ' disabled' : ''}>Publish for ${S.season}</button>${PUB ? '<button type="button" class="cm-btn" data-dc="unpub">Take it down</button><button type="button" class="cm-btn wide" data-dc="load">Load the published numbers</button>' : ''}</div>`}`;
}
async function publish() {
  const val = { ...payload(), published_at: new Date().toISOString() };
  const msg = box.querySelector('.dc-ask .cm-msg');
  const { error } = await sb.rpc('set_league_setting', { k: PAYOUT_KEY, val });
  if (error) { if (msg) { msg.textContent = "Didn't publish: " + error.message; msg.classList.add('bad'); } return; }
  PUB = val; ASK = false; drawPub();
}
async function unpublish(b) {
  const { error } = await sb.rpc('set_league_setting', { k: PAYOUT_KEY, val: null });
  if (error) { b.textContent = "Didn't save"; return; }
  PUB = null; drawPub();
}
function fromPub(p) {
  const pool = p.playoffs.reduce((a, b) => a + b, 0);
  return { teams: p.teams, bonus: { ...p.bonus }, high: { ...p.high }, dot: { ...p.dot }, squid: p.squid, tg: [...p.tg],
    extra: (p.extra || []).map((x) => ({ ...x })),
    pct: pool > 0 ? p.playoffs.map((d) => d / pool) : [0.5, 0.3, 0.2], pool, hold: true, round: true, dues: p.dues, season: p.season };
}

/* ------------------------------------------------------------------ changes */
// move one place's share; the other two split what's left the way they were split
function setShare(i, v) {
  v = Math.max(0, Math.min(1, v));
  const o = [0, 1, 2].filter((j) => j !== i), rest = S.pct[o[0]] + S.pct[o[1]];
  const pct = [...S.pct]; pct[i] = v;
  for (const j of o) pct[j] = rest > 0 ? S.pct[j] / rest * (1 - v) : (1 - v) / 2;
  S.pct = pct;
}
function onInput(e) {
  const t = e.target;
  if (t.dataset.sl != null) {
    const i = +t.dataset.sl;
    // snap the moved place to $5
    const v = S.pool > 0 ? r5(S.pool * t.value / 100) / S.pool : t.value / 100;
    setShare(i, v); return update();
  }
  const f = t.dataset.f; if (!f) return;
  const n = num(t.value);
  if (f === 'dues') { S.dues = n; S.hold = true; box.querySelector('.dc-holdb').setAttribute('aria-checked', 'true'); settle(false); return update(); }
  if (f === 'pool') { S.pool = Math.round(n); S.hold = false; box.querySelector('.dc-holdb').setAttribute('aria-checked', 'false'); settle(false); return update(); }
  if (f.startsWith('pl.')) {
    const i = +f.slice(3), P = places();
    if (S.hold) { if (S.pool > 0) setShare(i, Math.min(n, S.pool) / S.pool); }
    else { P[i] = Math.round(n); S.pool = P[0] + P[1] + P[2]; S.pct = S.pool > 0 ? P.map((d) => d / S.pool) : S.pct; settle(false); }
    return update();
  }
  if (f.startsWith('x.')) {
    const [, i, k] = f.split('.');
    if (k === 'name') { S.extra[+i].name = t.value; return update(); }
    S.extra[+i][k] = k === 'n' ? Math.round(n) : n;
    settle(); return update();
  }
  const [a, b] = f.split('.');
  if (b == null) S[a] = n;
  else if (Array.isArray(S[a])) S[a][+b] = n;
  else S[a][b] = b === 'weeks' ? Math.round(n) : n;
  settle(); update();
}
// leaving a place box: write back the cleaned number (1st may have taken up a rounding difference)
function onBlur(e) {
  const f = e.target.dataset?.f; if (!f) return;
  if (S.round && (f === 'dues' || f === 'pool' || f.startsWith('pl.'))) settle();
  update();
}
async function onClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.teams) { S.teams = Math.max(2, Math.min(32, S.teams + +b.dataset.teams)); settle(); return update(); }
  if (b.classList.contains('dc-holdb')) {
    S.hold = !S.hold; b.setAttribute('aria-checked', S.hold);
    if (S.hold) S.dues = Math.round((S.pool + season()) / S.teams * 100) / 100;
    settle(); return update();
  }
  if (b.classList.contains('dc-roundb')) { S.round = !S.round; b.setAttribute('aria-checked', S.round); settle(); return update(); }
  if (b.dataset.del != null) { S.extra.splice(+b.dataset.del, 1); settle(); return draw(); }
  if (b.dataset.season) { S.season = Math.max(2000, S.season + +b.dataset.season); ASK = false; return update(); }
  const a = b.dataset.dc; if (!a) return;
  if (a === 'add' || a === 'add-super') {
    S.extra.push(a === 'add' ? { name: '', amt: 0, n: 1 } : { ...SUPER });
    settle(); draw();
    const i = S.extra.length - 1;
    box.querySelector(`[data-f="x.${i}.${a === 'add' ? 'name' : 'amt'}"]`)?.focus();
    return;
  }
  if (a === 'save') { saveNow(); drawSave(); return; }
  if (a === 'pub') { ASK = true; return drawPub(); }
  if (a === 'pub-no') { ASK = false; return drawPub(); }
  if (a === 'pub-yes') { b.disabled = true; return publish(); }
  if (a === 'unpub') return unpublish(b);
  if (a === 'load' && PUB) { S = fromPub(PUB); ADJ = 0; settle(); return draw(); }
  if (a === 'round') { const up = Math.ceil((S.pool + season()) / S.teams / 5) * 5; S.dues = up; S.hold = true; settle(); return draw(); }
  if (a === 'plan' || a === 'now') { S = fromPlan(a === 'plan' ? PLAN : DUES.now); ADJ = 0; settle(); return draw(); }
  if (a === 'copy') {
    const P = places(), dues = (S.pool + season()) / S.teams;
    const txt = [`Dues: ${money(dues, true)} a team, ${S.teams} teams = ${money(S.pool + season())}`,
      `Playoffs ${money(S.pool)}: 1st ${money(P[0])}, 2nd ${money(P[1])}, 3rd ${money(P[2])}`,
      BONUS.on && `Weekly Bonus ${money(S.bonus.amt)} × ${S.bonus.weeks} bonuses = ${money(S.bonus.amt * S.bonus.weeks)}`,
      BONUS.on && `High Score ${money(S.high.amt)} a week × ${S.high.weeks} = ${money(S.high.amt * S.high.weeks)}`,
      DOT_POT.on && `Dot Pot ${money(S.dot.amt)} a dot × ${NPOS} × ${S.dot.weeks} weeks = ${money(S.dot.amt * NPOS * S.dot.weeks)}`,
      SQUID.on && `Squid Game ${money(S.squid)}`,
      `Thanksgiving DK ${money(S.tg[0] + S.tg[1])} (${money(S.tg[0])} / ${money(S.tg[1])})`,
      ...S.extra.map((x) => `${x.name || 'Prize'} ${money(x.amt)} × ${x.n} = ${money(x.amt * x.n)}`)].filter(Boolean).join('\n');
    const msg = box.querySelector('[data-o="msg"]');
    try { await navigator.clipboard.writeText(txt); msg.textContent = 'Copied.'; } catch { msg.textContent = "Couldn't copy here."; }
    setTimeout(() => { msg.textContent = ''; }, 3000);
  }
}

// commish.js hands over the card + its fold helpers
export function drawDues(card, fold, body) {
  if (!DUES.on || !card) return;
  box = card;
  S = load(); settle();
  card.innerHTML = fold('dues', 'Dues calculator', '') + body('dues', '<div class="dc"></div>');
  draw();
  loadPayouts(sb).then((p) => { PUB = p; update(); });
  if (!card.dataset.wired) {
    card.dataset.wired = '1';
    card.addEventListener('input', onInput);
    card.addEventListener('click', onClick);
    card.addEventListener('focusout', onBlur);
  }
}
