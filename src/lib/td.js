// Touchdown Syndicate: one anytime-TD pick a week, Sunday games only, all the picks
// go into one FanDuel parlay ($0.50 a leg). Ported from the signed-off mockup.
//
// Data:
//   440-data docs/td/current.json  this week's board, FanDuel odds, live touchdowns
//   440-data docs/td/wN.json       every week's board (Results / Leaderboard)
//   440-data docs/td/studs.json    the NFL's top touchdown scorers (the capped players)
//   Supabase td_picks              the picks (migration 015: one per member per week,
//                                  one member per player, locked Sunday 12 PM ET;
//                                  071: `stud` = he was on the top scorers list when picked)
// The first tab is "Make picks" until the lock, then "Live" until the board moves
// to the next week (6 hours after the Sunday night kickoff).
import { sb, currentMember } from './supabase.js';
import { keepPlace, noteTap } from './keep-place.js';
import { I_MARK } from './info-mark.js';
import { TD_CAP } from '../data/league.js';

const root = document.getElementById('tds');
const BASE = root.dataset.base;
const DATA = root.dataset.data.replace(/\/?$/, '/') + 'td/';
const $ = (s) => root.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOT_PLAYERS = ['dean'];                       // followers, not teams
const STAKE = 0.5;

const TC = { ARI: '#97233f', ATL: '#a71930', BAL: '#241773', BUF: '#00338d', CAR: '#0085ca', CHI: '#0b162a', CIN: '#fb4f14', CLE: '#311d00', DAL: '#041e42', DEN: '#fb4f14', DET: '#0076b6', GB: '#203731', HOU: '#03202f', IND: '#002c5f', JAX: '#006778', KC: '#e31837', LA: '#003594', LAC: '#0080c6', LV: '#000000', MIA: '#008e97', MIN: '#4f2683', NE: '#002244', NO: '#9f8958', NYG: '#0b2265', NYJ: '#125740', PHI: '#004c54', PIT: '#101820', SEA: '#002244', SF: '#aa0000', TB: '#d50a0a', TEN: '#0c2340', WAS: '#5a1414' };
const CHK = '<svg viewBox="-.4 -.4 17.6 17.6"><circle cx="8.4" cy="8.4" r="8.4" fill="#333333"/><path d="M6.29 9.64l1.57 1.57s.11.03.14-.02l2.98-4.97" fill="none" stroke="#8aebc1" stroke-linecap="round" stroke-width="2"/></svg>';
const NOCHK = '<svg viewBox="-.4 -.4 17.6 17.6"><circle cx="8.4" cy="8.4" r="8.4" fill="#e4e4e4"/><path d="M5.9 8.4h5" stroke="#bababa" stroke-linecap="round" stroke-width="2"/></svg>';
const LATER = '<svg viewBox="0 0 18 18" aria-label="Later today"><circle cx="9" cy="9" r="7.4" fill="none" stroke="#bababa" stroke-width="1.8"/><path d="M9 4.8V9l2.8 1.8" fill="none" stroke="#bababa" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const FIRE = '<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path d="M12 21.2c-4 0-6.6-2.8-6.6-6.3 0-3.4 2.4-5.5 3.6-7.7.4 1.6 1.1 2.6 2.1 3.2-.2-3.2 1.2-6 3.7-7.6-.4 2.8.7 4.5 2 6.1 1.2 1.5 1.9 3.1 1.9 5.2 0 4.1-2.7 7.1-6.7 7.1z" fill="#8aebc1" stroke="#333333" stroke-width="2"/><path d="M12 21.2c-1.9 0-3.1-1.3-3.1-3.1 0-1.7 1.2-2.7 2.1-4 .4 1 1 1.5 1.6 1.8.1-1.1.5-1.9 1.2-2.4.8 1.3 1.3 2.5 1.3 3.8 0 2.2-1.3 3.9-3.1 3.9z" fill="#333333"/></svg>';
const SNOW_D = 'M334.81,25v533.33M334.81,691.67v-133.33M334.81,558.33l100,100M334.81,558.33l-100,100M434.81,58.33l-100,100-100-100M46.14,191.68l115.47,66.67M161.61,258.35l346.41,200M161.61,258.35l-36.6-136.6M161.61,258.35l-136.6,36.6M508.02,458.35l115.47,66.67M508.02,458.35l136.6-36.6M508.02,458.35l36.6,136.6M623.48,191.68l-115.47,66.67M508.01,258.35l-346.41,200M508.01,258.35l36.6-136.6M508.01,258.35l136.6,36.6M161.6,458.35l-115.47,66.67M161.6,458.35l-136.6-36.6M161.6,458.35l-36.6,136.6';
const SNOW = `<svg viewBox="-102.2 -78.7 874 874" aria-hidden="true"><path d="${SNOW_D}" fill="none" stroke="#333333" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let ME = null, NAMES = {}, M = [];            // M: member keys who can play
let CUR = null, WEEKS = {}, PICKS = [];        // CUR: current.json; WEEKS: {n: wN.json}; PICKS: every pick this season
let STUDS = null, studsOpen = false;          // STUDS: studs.json, the top scorers list
let view = 'picks', sel = null, filt = 'All', q = '', wk = null, lb = 'pct', lbWas = 'pct';
try { const v = location.hash.slice(1); if (['picks', 'results', 'board', 'tab'].includes(v)) view = v; } catch (e) {}

const av = (k) => `<img src="${BASE}/avatars/${esc(k)}.svg" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const badge = (t) => `<span class="tb" style="background:${TC[t] || '#555555'}">${esc(t)}</span>`;
const short = (n) => { const w = n.split(' '); return w.length > 1 ? w[0][0] + '. ' + w.slice(1).join(' ') : n; };
const last = (n) => n.split(' ').slice(1).join(' ') || n;
const dec = (a) => { a = +a; return a > 0 ? 1 + a / 100 : 1 + 100 / -a; };
const usd = (x) => '$' + x.toLocaleString('en-US', x >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('in'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('in'), 2600); };
const etTime = (iso, opts) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', ...opts });
const kick = (g) => etTime(g.kick, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' ET';

const locked = () => CUR && Date.now() >= Date.parse(CUR.lock);
const weekPicks = (w) => PICKS.filter((p) => p.week === w);
const curPicks = () => (CUR ? Object.fromEntries(weekPicks(CUR.week).map((p) => [p.member_key, p])) : {});
// How often you can pick the same guy. From TD_CAP.from on: a top scorer TD_CAP.cap times a season (picks made while he
// was on the list count), anyone else as often as you like. Seasons before that: any player once. The database checks it too.
const capped = () => CUR.season >= TD_CAP.from;
const studs = () => (capped() && STUDS?.season === CUR.season && STUDS.week <= CUR.week ? STUDS.players : []);
const isStud = (id) => studs().some((p) => p.id === id);
const myOld = (id) => PICKS.filter((x) => x.member_key === ME?.key && x.week !== CUR.week && x.player_id === id);
const picksLeft = (id) => Math.max(0, TD_CAP.cap - myOld(id).filter((x) => x.stud).length);   // before this week's pick
const leftTxt = (n) => (n ? `${n} pick${n === 1 ? '' : 's'} left` : 'No picks left');
const oddsOf = (w, id, pick) => (WEEKS[w]?.players?.[id]?.o) || pick?.odds || null;
const tdsOf = (w, id) => WEEKS[w]?.players?.[id]?.s;
// A player who didn't play (ruled out / inactive): his pick never went in. No parlay
// leg, no $0.50, not on the leaderboard. The robot sets "out" from Yahoo.
const voided = (p) => !!WEEKS[p.week]?.players?.[p.player_id]?.out;
const counted = (picks) => picks.filter((p) => !voided(p));
function parlay(w, picks) {
  picks = counted(picks);
  const d = picks.reduce((x, p) => { const o = oddsOf(w, p.player_id, p); return x * (o ? dec(o) : 1); }, 1), stake = picks.length * STAKE;
  return { n: picks.length, stake, pay: stake * d, am: picks.length && d > 1 ? (d >= 2 ? '+' + Math.round((d - 1) * 100).toLocaleString('en-US') : '-' + Math.round(100 / (d - 1))) : '—' };
}
// Vs the odds: every pick counts as a $100 bet at his FanDuel odds. A hit pays what the
// odds say (+500 -> +500, -150 -> +67), a miss costs 100. Above 0 = beating the odds.
const UNIT = 100;
const pts = (o, hit) => { o = +o; if (!o) return null; return hit ? (o > 0 ? o : (UNIT * 100) / -o) : -UNIT; };
const sgn = (x) => (x > 0 ? '+' : x < 0 ? '\u2212' : '') + Math.abs(Math.round(x)).toLocaleString('en-US');
const od = (o) => `<span class="od" title="FanDuel anytime TD odds">${o ? esc(o) : '—'}</span>`;
const timeLeft = () => { const s = Math.max(0, Date.parse(CUR.lock) - Date.now()) / 1000; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`; };

// --- loading ---------------------------------------------------------------------
async function getJson(name) {
  const r = await fetch(DATA + name + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
  if (!r.ok) throw new Error(name + ' ' + r.status);
  return r.json();
}
async function loadBoard() {
  CUR = await getJson('current.json');
  if (capped()) { try { STUDS = await getJson('studs.json'); } catch (e) { /* keep the list we have */ } }
  WEEKS[CUR.week] = CUR;
}
async function loadWeek(w) {
  if (WEEKS[w]) return WEEKS[w];
  try { WEEKS[w] = await getJson(`w${w}.json`); } catch (e) { WEEKS[w] = { players: {}, games: [] }; }
  return WEEKS[w];
}
async function loadPicks() {
  if (!ME) { PICKS = []; return; }
  const { data, error } = await sb.from('td_picks').select('*').eq('season', CUR.season).order('created_at');
  if (error) { console.warn('td picks', error.message); PICKS = []; return; }
  PICKS = data || [];
  await Promise.all([...new Set(PICKS.map((p) => p.week))].map(loadWeek));
}

// --- Make picks ----------------------------------------------------------------------
function lockCard(picks) {
  const n = Object.keys(picks).length;
  const P = parlay(CUR.week, Object.values(picks));
  const lk = etTime(CUR.lock, { weekday: 'short', month: 'short', day: 'numeric' });
  return `<div class="lock"><div><b class="lk"><span>Picks lock ${esc(lk)}</span> <span>at 12 PM ET</span></b></div><div class="cd d" id="cd" title="Time left to pick">${timeLeft()}</div>
    <div class="row"><span class="d" style="font-size:13px;white-space:nowrap">${n} of ${M.length} in</span><span class="meter"><i style="width:${M.length ? n / M.length * 100 : 0}%"></i></span></div></div>
    <div class="par"><div><small class="d">Parlay · ${P.n} legs</small><b class="d">${usd(P.stake)}</b></div><div><small class="d">Odds</small><b class="d">${P.am}</b></div><div class="hi"><small class="d">Pays if all hit</small><b class="d">${usd(P.pay)}</b></div><div><small class="d">Split ${P.n} ways</small><b class="d">${P.n ? usd(P.pay / P.n) : '—'}<small style="display:inline;margin-left:4px">each</small></b></div></div>
    <p class="parn">Approximate, from FanDuel's latest odds. $0.50 per pick; FanDuel sets the final price when the bet is placed.</p>`;
}
function picksView() {
  const picks = curPicks(), players = CUR.players || {};
  const takenBy = (id) => Object.keys(picks).find((m) => picks[m].player_id === id);
  // players you can't pick again are grayed out for you: a top scorer at the cap, or (before TD_CAP.from) anyone you've used
  const usedUp = (id) => (capped() ? (ME && isStud(id) && !picksLeft(id) ? 'capped' : '') : myOld(id).length ? `USED WK ${myOld(id)[0].week}` : '');
  const usedWhy = (id) => (capped() ? `You've picked him ${TD_CAP.cap} times. That's the season max for a top ${TD_CAP.top} scorer.` : `You picked him in week ${myOld(id)[0].week}. One pick per player a season.`);
  const strip = M.map((m) => { const pk = picks[m]; const p = pk && (players[pk.player_id] || { n: pk.player_name, t: pk.team, p: pk.pos });
    return `<div class="mt ${p ? '' : 'none'} ${m === ME?.key ? 'me' : ''}">${av(m)}<div><span class="nm d">${m === ME?.key ? 'You' : esc(NAMES[m] || m)}${p ? `<span class="ab" style="color:${TC[p.t] || '#333333'}">· ${esc(p.t)}</span>` : ''}</span><span class="pk" title="${p ? esc(p.n) : ''}">${p ? `<span class="pos sm" data-p="${p.p}">${p.p}</span><span class="fnm">${esc(short(p.n))}</span><span class="lnm">${esc(last(p.n))}</span>` : 'No pick yet'}</span></div>${p ? badge(p.t) : ''}</div>`; }).join('');
  const show = (p) => (p.inj !== 'O' || takenBy(p.id)) && (filt === 'All' || (filt === 'Open' ? !takenBy(p.id) : p.p === filt)) && (q ? (p.n + ' ' + p.t).toLowerCase().includes(q) : !p.x);
  const order = (a, b) => 'QBRBWRTE'.indexOf(a.p) - 'QBRBWRTE'.indexOf(b.p) || (a.r ?? 9) - (b.r ?? 9);
  const byTeam = {};
  Object.values(players).forEach((p) => { (byTeam[p.t] = byTeam[p.t] || []).push(p); });
  const row = (p) => { const by = takenBy(p.id), mine = by && by === ME?.key, wk = !mine && usedUp(p.id), left = ME && !(by && !mine) && isStud(p.id) ? picksLeft(p.id) - (mine ? 1 : 0) : null, cls = mine ? 'mine' : by ? 'taken' : wk ? 'taken used' : sel === p.id ? 'sel' : '';
    return `<button class="pl ${cls}" data-p="${esc(p.id)}" ${(by && !mine) || wk ? 'disabled' : ''} ${wk ? `title="${usedWhy(p.id)}"` : ''}><span class="pos" data-p="${p.p}">${p.p}</span><span class="n">${esc(p.n)}${p.inj ? ` <small class="inj" title="${{ Q: 'Questionable', D: 'Doubtful', O: 'Ruled out' }[p.inj]}">${p.inj}</small>` : ''}${left == null ? '' : `<em class="lf">${leftTxt(Math.max(0, left))}</em>`}</span>${od(p.o)}<span class="t">${by && !mine ? av(by) : mine ? '<span class="c">YOURS</span>' : wk && !capped() ? `<span class="c">${wk}</span>` : `<span class="c">${p.td} TD</span>`}</span></button>`; };
  // the quick hit list: most rushing + receiving TDs this season, among this Sunday's players
  const lastTd = CUR.td_season && CUR.td_season < CUR.season;      // weeks 1-4 show last season's touchdowns
  const hot = q || filt !== 'All' ? [] : Object.values(players).filter((p) => p.inj !== 'O' && p.td > 0)
    .sort((a, b) => b.td - a.td || (a.r ?? 9) - (b.r ?? 9)).slice(0, 8);
  const hotBox = hot.length ? `<div class="gm hot"><div class="gh"><span class="d">Touchdown leaders</span><span class="k">Most rushing + receiving TDs ${lastTd ? 'last' : 'this'} season</span></div><div class="hotg">${hot.map(row).join('')}</div></div>` : '';
  // the capped players: one line, the whole list + the rule behind the (i)
  const sl = studs(), upTo = STUDS && STUDS.from_season !== CUR.season ? `Last season's leaders through week ${TD_CAP.lastSeasonWeeks}, then this season's` : 'Updated every Tuesday';
  const studBox = sl.length ? `<div class="stb ${studsOpen ? 'open' : ''}"><div class="sth"><span><b>Top ${sl.length} scorers: ${TD_CAP.cap} picks each a season.</b> Everyone else is unlimited.</span><button class="ib" data-studs aria-expanded="${studsOpen}" aria-label="Who is on the list">${I_MARK}</button></div>
    ${studsOpen ? `<div class="stl">${sl.map((p, i) => `<div class="str"><span class="k">${i + 1}</span><span class="pos" data-p="${esc(p.p)}">${esc(p.p)}</span><span class="n">${esc(p.n)} <small>${esc(p.t)}</small></span><span class="k">${p.td} TD</span>${ME ? `<span class="lf ${picksLeft(p.id) - (picks[ME.key]?.player_id === p.id ? 1 : 0) > 0 ? '' : 'no'}">${Math.max(0, picksLeft(p.id) - (picks[ME.key]?.player_id === p.id ? 1 : 0))} left</span>` : ''}</div>`).join('')}</div>
    <p>${upTo}. The cap is yours alone: once you've used him up, anyone else can still take him. A pick counts toward your ${TD_CAP.cap} only if he was on the list when you made it.</p>` : ''}</div>` : '';
  const games = CUR.games.map((g) => { const A = (byTeam[g.a] || []).filter(show).sort(order), H = (byTeam[g.h] || []).filter(show).sort(order);
    if (!A.length && !H.length) return '';
    const snf = Number(etTime(g.kick, { hour: 'numeric', hour12: false })) >= 19;
    return `<div class="gm"><div class="gh"><span class="d">${g.a} @ ${g.h}${snf ? '<span class="thu d">Sunday night</span>' : ''}</span><span class="k">${kick(g)}</span></div>
      <div class="sides">${[[g.a, A], [g.h, H]].map(([t, ps]) => `<div><div class="tm">${badge(t)}<span class="d">${t}</span></div>${ps.map(row).join('') || '<p class="byes" style="margin:4px">No match</p>'}</div>`).join('')}</div></div>`; }).join('');
  const oddsNote = CUR.odds_updated ? `FanDuel anytime TD odds · updated ${esc(etTime(CUR.odds_updated, { weekday: 'short', hour: 'numeric', minute: '2-digit' }))} ET · lines can move before you bet` : 'FanDuel posts its anytime TD odds during the week; they show up here once they do.';
  return `${lockCard(picks)}
    <div class="slip">${strip}</div>
    ${ME ? '' : `<p class="tdn"><b>Log in to make your pick.</b> <a href="${BASE}/login/">Log in</a> with your league email; picks are members only.</p>`}
    <p class="tdn"><b>Anytime TD = rushing or receiving only.</b> Passing touchdowns don't count, so a quarterback only hits if he runs one in or catches one.</p>
    <div class="tools"><input class="srch" id="q" type="search" placeholder="Search a player or team" value="${esc(q)}" autocomplete="off"><div class="chips d">${['All', 'QB', 'RB', 'WR', 'TE', 'Open'].map((c) => `<button class="chip ${c === filt ? 'on' : ''}" data-f="${c}">${c === 'Open' ? 'Not taken' : c}</button>`).join('')}</div></div>
    <p class="odn"><i></i><span>${oddsNote}${lastTd ? ` Touchdown counts are from ${CUR.td_season} until week ${TD_CAP.lastSeasonWeeks + 1}.` : ''}</span></p>
    ${studBox}
    ${hotBox}
    <div class="games">${games || '<p class="byes">No players match that search.</p>'}</div>
    <p class="byes">Not listed: ${CUR.byes?.length ? `teams on bye (${CUR.byes.join(', ')}), ` : ''}${CUR.left_out?.length ? `the ${CUR.left_out.join(', ')} game${CUR.left_out.length > 1 ? 's' : ''}` : 'Thursday and Monday games'}.</p>`;
}

// --- Live (after the lock) --------------------------------------------------------
function liveView() {
  const picks = Object.values(curPicks());
  const gOf = (t) => CUR.games.find((g) => g.a === t || g.h === t);
  const rows = M.filter((m) => picks.some((p) => p.member_key === m)).map((m) => {
    const pk = picks.find((p) => p.member_key === m), p = CUR.players[pk.player_id] || { n: pk.player_name, t: pk.team, p: pk.pos };
    const g = gOf(p.t) || {}, s = p.s ?? tdsOf(CUR.week, pk.player_id);
    const st = p.out && !(s > 0) ? 'out' : s > 0 ? 'hit' : g.state === 'post' ? 'miss' : g.state === 'in' ? 'live' : 'up';
    const score = g.state && g.state !== 'pre' && g.as != null ? ` · ${g.a} ${g.as}, ${g.h} ${g.hs}` : '';
    const txt = st === 'out' ? 'Didn’t play · doesn’t count' : st === 'up' ? kick(g) : st === 'live' ? `${g.clock || 'Playing now'}${score}` : g.state === 'post' ? `Final${score}` : `${g.clock || ''}${score}`;
    return { m, pk, p, st, txt };
  });
  const outs = rows.filter((r) => r.st === 'out'), hits = rows.filter((r) => r.st === 'hit'), dead = rows.filter((r) => r.st === 'miss'), wait = rows.filter((r) => r.st === 'live' || r.st === 'up');
  const P = parlay(CUR.week, picks), sat = M.filter((m) => !picks.some((p) => p.member_key === m));
  const row = (r) => `<div class="rr ${r.st === 'hit' ? 'hit' : r.st === 'miss' || r.st === 'out' ? 'miss' : 'wait'}"><span class="fc">${av(r.m)}</span><div><div class="who d">${esc(NAMES[r.m] || r.m)}</div><div class="pn">${esc(r.p.n)}</div><div class="st ${r.st === 'live' ? 'on' : ''}">${esc(r.txt)}</div></div>${od(oddsOf(CUR.week, r.pk.player_id, r.pk))}<span class="ck">${r.st === 'hit' ? CHK : r.st === 'out' ? NOCHK : r.st === 'live' ? '<i class="ld big" title="Playing now"></i>' : r.st === 'miss' ? NOCHK : LATER}</span></div>`;
  const states = CUR.games.map((g) => g.state || 'pre');
  const where = states.every((s) => s === 'post') ? 'All Sunday games are final' : states.some((s) => s === 'in') ? 'Games on now' : states.some((s) => s === 'post') ? 'Between games' : 'Kickoff at 1:00';
  return `<div class="lock"><div><b class="d"><i class="ld"></i>Week ${CUR.week} · live</b><small>${where}${sat.length ? ` · sat out: ${sat.map((m) => esc(NAMES[m] || m)).join(', ')}` : ''}</small></div>
    <div class="row"><span class="d" style="font-size:13px;white-space:nowrap">${hits.length} of ${rows.length - outs.length} scored</span><span class="meter"><i style="width:${rows.length - outs.length ? hits.length / (rows.length - outs.length) * 100 : 0}%"></i></span></div></div>
    <div class="par"><div><small class="d">Parlay · ${P.n} legs</small><b class="d">${usd(P.stake)}</b></div><div><small class="d">Odds</small><b class="d">${P.am}</b></div>${dead.length ? `<div><small class="d">Parlay</small><b class="d">Busted</b></div>` : !wait.length && rows.length ? `<div class="hi"><small class="d">Parlay</small><b class="d">Won</b></div>` : `<div class="hi"><small class="d">Parlay</small><b class="d">Alive<small style="display:inline;margin-left:6px">${wait.length} to go</small></b></div>`}<div><small class="d">Pays if all hit</small><b class="d">${usd(P.pay)}</b></div></div>
    ${!rows.length ? '<p class="byes">No picks this week.</p>' : ''}
    ${wait.length ? `<p class="grp d">Still to score · ${wait.length}</p><div class="res">${wait.map(row).join('')}</div>` : ''}
    ${hits.length ? `<p class="grp d">Scored · ${hits.length}</p><div class="res">${hits.map(row).join('')}</div>` : ''}
    ${dead.length ? `<p class="grp d">No touchdown · ${dead.length}</p><div class="res">${dead.map(row).join('')}</div>` : ''}
    ${outs.length ? `<p class="grp d">Didn’t play · ${outs.length}</p><div class="res">${outs.map(row).join('')}</div>` : ''}`;
}

// --- Results (finished weeks) ------------------------------------------------------
const doneWeeks = () => [...new Set(PICKS.map((p) => p.week))].filter((w) => w !== CUR.week || WEEKS[w]?.final).sort((a, b) => a - b);
function resultsView() {
  const weeks = doneWeeks();
  if (!ME) return `<p class="tdn"><b>Log in to see the results.</b> <a href="${BASE}/login/">Log in</a> with your league email.</p>`;
  if (!weeks.length) return '<div class="lock"><div><b class="d">No results yet</b><small>Each week shows up here once its Sunday games are final.</small></div></div>';
  if (!weeks.includes(wk)) wk = weeks[weeks.length - 1];
  const picks = weekPicks(wk), live = counted(picks), hit = live.filter((p) => tdsOf(wk, p.player_id) > 0).length;
  const missing = M.filter((m) => !picks.some((p) => p.member_key === m));
  const P = parlay(wk, picks), miss = live.length - hit;
  const long = live.filter((p) => tdsOf(wk, p.player_id) > 0 && oddsOf(wk, p.player_id, p)).sort((a, b) => dec(oddsOf(wk, b.player_id, b)) - dec(oddsOf(wk, a.player_id, a)))[0];
  const i = weeks.indexOf(wk);
  const arrow = (w, dir) => `<button class="wbtn" data-w="${w ?? ''}" ${w == null ? 'disabled' : ''} aria-label="${dir < 0 ? 'Previous' : 'Next'} week"><svg viewBox="0 0 14 16"><path d="${dir < 0 ? 'M12 2v12L2 8z' : 'M2 2v12l10-6z'}" fill="currentColor"/></svg></button>`;
  return `<div class="lock"><div><b class="d">Week ${wk} results</b><small>${missing.length ? `Sat out: ${missing.map((m) => esc(NAMES[m] || m)).join(', ')}` : 'Everyone picked'}</small></div><div class="wbtns">${arrow(weeks[i - 1], -1)}${arrow(weeks[i + 1], 1)}</div>
    <div class="row"><span class="d" style="font-size:13px;white-space:nowrap">${hit} of ${live.length} scored</span><span class="meter"><i style="width:${live.length ? hit / live.length * 100 : 0}%"></i></span></div></div>
    <div class="par"><div><small class="d">Parlay · ${P.n} legs</small><b class="d">${usd(P.stake)}</b></div><div><small class="d">Odds</small><b class="d">${P.am}</b></div>${miss ? `<div><small class="d">Result</small><b class="d">Lost<small style="display:inline;margin-left:6px">${miss} missed</small></b></div>` : `<div class="hi"><small class="d">Won</small><b class="d">${usd(P.pay)}</b></div>`}<div><small class="d">Long shot</small><b class="d">${long ? esc(oddsOf(wk, long.player_id, long)) : '—'}${long ? `<small style="display:inline;margin-left:6px">${esc(last(long.player_name))}</small>` : ''}</b></div></div>
    <div style="height:10px"></div>
    <div class="res">${picks.slice().sort((a, b) => (tdsOf(wk, b.player_id) > 0) - (tdsOf(wk, a.player_id) > 0)).map((p) => { const ok = tdsOf(wk, p.player_id) > 0, out = !ok && voided(p);
      return `<div class="rr ${ok ? 'hit' : 'miss'}"><span class="fc">${av(p.member_key)}</span><div><div class="who d">${esc(NAMES[p.member_key] || p.member_key)}</div><div class="pn">${esc(p.player_name)} <span class="who">${esc(p.team)} ${esc(p.pos)}</span></div>${out ? '<div class="st">Didn’t play · doesn’t count</div>' : ''}</div>${od(oddsOf(wk, p.player_id, p))}<span class="ck" title="${ok ? 'Scored a touchdown' : out ? 'Didn’t play' : 'No touchdown'}">${ok ? CHK : NOCHK}</span></div>`; }).join('')}</div>`;
}

// --- Leaderboard ------------------------------------------------------------------------
function boardView() {
  if (!ME) return `<p class="tdn"><b>Log in to see the leaderboard.</b> <a href="${BASE}/login/">Log in</a> with your league email.</p>`;
  const weeks = doneWeeks(), by = view === 'tab' ? 'tab' : lb;
  const st = M.map((m) => {
    const mine = weeks.map((w) => counted(weekPicks(w)).find((p) => p.member_key === m));
    const made = mine.filter(Boolean), hits = made.filter((p) => tdsOf(p.week, p.player_id) > 0).length;
    let n = 0; const lastHit = made.length ? tdsOf(made[made.length - 1].week, made[made.length - 1].player_id) > 0 : null;
    for (let i = made.length - 1; i >= 0 && (tdsOf(made[i].week, made[i].player_id) > 0) === lastHit; i--) n++;
    const owed = counted(PICKS.filter((p) => p.member_key === m && (p.week !== CUR.week || locked()))).length * STAKE;
    // vs the odds (picks without odds on record don't count here)
    let units = 0, bets = 0, oddsSum = 0;
    made.forEach((p) => { const o = oddsOf(p.week, p.player_id, p), u = pts(o, tdsOf(p.week, p.player_id) > 0); if (u == null) return; units += u; bets++; oddsSum += 1 / dec(o); });
    // typical odds: the average chance to score, turned back into odds (one +6000 flyer can't skew it)
    const avgOdds = bets ? bets / oddsSum : 0;
    return { m, made: made.length, hits, pct: made.length ? hits / made.length : 0, n, lastHit, lastWk: made.length ? made[made.length - 1].week : null, owed,
      units, bets, avg: bets ? (avgOdds >= 2 ? '+' + Math.round((avgOdds - 1) * 100) : '\u2212' + Math.round(100 / (avgOdds - 1))) : '' };
  }).sort(by === 'odds' ? (a, b) => b.units - a.units || b.hits - a.hits || b.made - a.made
    : by === 'tab' ? (a, b) => b.owed - a.owed || (NAMES[a.m] || a.m).localeCompare(NAMES[b.m] || b.m)
    : (a, b) => b.pct - a.pct || b.hits - a.hits || b.made - a.made);
  const topOwed = Math.max(STAKE, ...st.map((s) => s.owed));
  const top = Math.max(1, ...st.map((s) => Math.abs(s.units)));
  const made = st.reduce((a, s) => a + s.made, 0), hits = st.reduce((a, s) => a + s.hits, 0);
  const won = weeks.filter((w) => { const p = counted(weekPicks(w)); return p.length && p.every((x) => tdsOf(w, x.player_id) > 0); }).length;
  const owedAll = st.reduce((a, s) => a + s.owed, 0);
  const when = (s) => s.lastWk === weeks[weeks.length - 1] ? 'last week' : 'last time';
  const icon = (s) => !s.made ? '' : s.lastHit ? (s.n >= 3 ? `<span class="sti" title="On fire: hit ${s.n} in a row">${FIRE}</span>` : '') : `<span class="sti" title="Cold: missed ${s.n === 1 ? when(s) : s.n + ' in a row'}">${SNOW}</span>`;
  const streak = (s) => !s.made ? '<div class="ln stx">No picks yet</div>' : `<div class="ln stx">${s.n === 1 ? `${s.lastHit ? 'Hit' : 'Missed'} ${when(s)}` : `${s.lastHit ? 'Hit' : 'Missed'} ${s.n} in a row`}</div>`;
  if (by === 'tab') return `<div class="lock"><div><b class="d">${CUR.season} tab</b><small>$${STAKE.toFixed(2)} a pick, added up all season. The commish collects at the end.</small></div><div class="tot"><small class="d">To collect</small><b class="d">${usd(owedAll)}</b></div></div>
    <div class="lb">${st.map((s, i) => `<div class="lr"><span class="rk d">${i + 1}</span>${av(s.m)}<div><div class="nm d">${esc(NAMES[s.m] || s.m)}</div><div class="ln">${Math.round(s.owed / STAKE)} pick${Math.round(s.owed / STAKE) === 1 ? '' : 's'} \u00d7 ${usd(STAKE)}</div></div><div class="pbw"><div class="pb"><i style="width:${s.owed / topOwed * 100}%"></i></div></div><span class="pct d">${usd(s.owed)}</span></div>`).join('')}</div>`;
  return `<div class="lock"><div><b class="d">${CUR.season} season</b><small>${weeks.length ? `${weeks.length} week${weeks.length > 1 ? 's' : ''} played` : 'The first results come in after Sunday'}</small></div>
    <div class="row"><span class="d" style="font-size:13px;white-space:nowrap">${made ? Math.round(hits / made * 100) : 0}% of picks scored</span><span class="meter"><i style="width:${made ? hits / made * 100 : 0}%"></i></span></div></div>
    <div class="par"><div><small class="d">Picks made</small><b class="d">${made}</b></div><div><small class="d">Picks that hit</small><b class="d">${hits}</b></div><div><small class="d">Parlays won</small><b class="d">${won}<small style="display:inline;margin-left:6px">of ${weeks.length}</small></b></div><div class="hi"><small class="d">To collect</small><b class="d">${usd(owedAll)}</b></div></div>
    <div style="height:10px"></div>
    <div class="lbhd"><div class="seg d" id="lbseg"><span class="thumb"></span><button data-lb="pct" class="${lb === 'pct' ? 'on' : ''}">Hit rate</button><button data-lb="odds" class="${lb === 'odds' ? 'on' : ''}">Vs the odds</button></div>
      <p class="lbn">${lb === 'odds' ? 'Each pick is a $100 bet at his odds: a hit at +500 scores +500, a miss scores \u2212100. Above 0 means you are beating the odds.' : 'Share of picks that scored a touchdown.'}</p></div>
    <div class="lb">${st.map((s, i) => lb === 'odds'
      ? `<div class="lr"><span class="rk d">${i + 1}</span>${av(s.m)}<div><div class="nm d">${esc(NAMES[s.m] || s.m)}${icon(s)}</div><div class="ln">${s.hits} of ${s.made} hit${s.bets ? ` \u00b7 avg odds ${s.avg}` : ''}</div>${streak(s)}</div><div class="pbw"><div class="pb dv"><i class="${s.units < 0 ? 'neg' : ''}" style="width:${Math.abs(s.units) / top * 50}%"></i></div></div><span class="pct d ${s.units > 0 ? 'up' : s.units < 0 ? 'dn' : ''}">${s.bets ? sgn(s.units) : '\u2014'}</span></div>`
      : `<div class="lr"><span class="rk d">${i + 1}</span>${av(s.m)}<div><div class="nm d">${esc(NAMES[s.m] || s.m)}${icon(s)}</div><div class="ln">${s.hits} of ${s.made} picks</div>${streak(s)}</div><div class="pbw"><div class="pb"><i style="width:${s.pct * 100}%"></i></div></div><span class="pct d">${Math.round(s.pct * 100)}%</span></div>`).join('')}</div>`;
}

// --- the sticky bar ----------------------------------------------------------------------
function barView() {
  const bar = $('#bar'), mine = ME && curPicks()[ME.key];
  const show = view === 'picks' && !locked() && ME && (sel || mine);
  bar.hidden = !show; document.body.classList.toggle('td-bar', !!show);
  if (!show) return;
  if (sel) { const p = CUR.players[sel]; bar.innerHTML = `<div class="w"><small class="d">Your pick${mine ? ' (replaces ' + esc(mine.player_name) + ')' : ''}</small><b>${esc(p.n)}</b>${od(p.o)}<span class="bsub"><span class="pos" data-p="${p.p}">${p.p}</span>${p.t} · adds $0.50 to your tab${isStud(sel) ? `<span class="aft"> · ${leftTxt(Math.max(0, picksLeft(sel) - 1)).toLowerCase()} after this</span>` : ''}</span></div><div style="display:flex;gap:8px"><button class="btn d ghost" data-cancel>Cancel</button><button class="btn d" data-submit>Submit pick</button></div>`; }
  else bar.innerHTML = `<div class="w"><small class="d">Your pick is in</small><b>${esc(mine.player_name)}</b>${od(oddsOf(CUR.week, mine.player_id, mine))}<span class="bsub"><span class="pos" data-p="${esc(mine.pos)}">${esc(mine.pos)}</span>${CUR.players[mine.player_id]?.inj === 'O' ? 'He’s been ruled out. Switch before Sun noon' : `${esc(mine.team)} · change by Sun noon`}</span></div><button class="btn d ghost" data-drop>Take it back</button>`;
}

// the leaderboard switch slides from the old choice to the new one (the view is rebuilt underneath it)
function slideLb() {
  const seg = $('#lbseg'); if (!seg) return;
  const th = seg.querySelector('.thumb'), at = (b) => { th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px'; };
  th.style.transition = 'none'; at(seg.querySelector(`[data-lb="${lbWas}"]`)); th.offsetWidth; th.style.transition = '';
  at(seg.querySelector('.on')); lbWas = lb;
}
function moveThumb() { const on = $('#tabs .on'), th = $('#tabs .thumb'); if (on && th) { th.style.left = on.offsetLeft + 'px'; th.style.width = on.offsetWidth + 'px'; } }
const snapThumb = () => { const th = $('#tabs .thumb'); if (!th) return; th.style.transition = 'none'; moveThumb(); th.offsetWidth; th.style.transition = ''; };
addEventListener('resize', snapThumb);
// The pick strip: a column count that divides the players evenly (12 = 6+6 or 4+4+4,
// never 5+5+2). Most columns that fit with tiles at least 190px wide (150px on phones).
function fitSlip() {
  const s = $('.slip'); if (!s) return;
  const n = s.children.length, w = s.clientWidth, gap = parseFloat(getComputedStyle(s).columnGap) || 8;
  const max = Math.max(1, Math.min(n, Math.floor((w + gap) / ((w < 560 ? 150 : 190) + gap))));
  let c = max;
  for (let k = max; k >= Math.ceil(max / 2); k--) if (n % k === 0) { c = k; break; }
  s.style.gridTemplateColumns = `repeat(${c},minmax(0,1fr))`;
}
addEventListener('resize', fitSlip);
if (document.fonts) document.fonts.ready.then(snapThumb);

function render() {
  if (!CUR) return;
  root.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
  $('#t1').innerHTML = locked() ? '<i class="ld"></i>Live' : 'Make picks';
  root.querySelectorAll('[data-rule]').forEach((li) => { li.hidden = (li.dataset.rule === 'cap') !== capped(); });
  moveThumb();
  $('#sub').textContent = view === 'picks' ? (locked() ? `Game day · Week ${CUR.week} · who has scored so far` : `Anytime touchdown · Week ${CUR.week} · ${CUR.season} season`) : view === 'results' ? 'Who hit, week by week' : view === 'tab' ? `What everyone owes · ${CUR.season} season` : `Leaderboard · ${CUR.season} season`;
  // rebuilt in one go, holding the tapped button where it was on screen (phones jumped)
  keepPlace(() => {
    $('#view').innerHTML = view === 'picks' ? (locked() ? liveView() : picksView()) : view === 'results' ? resultsView() : boardView();
    fitSlip();
    barView();
    slideLb();
  });
}

// --- actions ---------------------------------------------------------------------------
async function submit() {
  const p = CUR.players[sel]; if (!p) return;
  if (!ME) { location.href = `${BASE}/login/`; return; }
  const row = { season: CUR.season, week: CUR.week, member_key: ME.key, player_id: p.id, player_name: p.n, team: p.t, pos: p.p, odds: p.o || null };
  const { error } = await sb.from('td_picks').upsert(row, { onConflict: 'season,week,member_key' });
  if (error) {
    if (error.code === '23505' && /once_a_season/.test(error.message)) toast('You already used him this season. One pick per player.');
    else if (error.code === '23505' && /stud_cap/.test(error.message)) toast(`You've used all ${TD_CAP.cap} of your picks on him this season.`);
    else if (error.code === '23505') toast('Too slow, someone just took him.');
    else if (/row-level security/i.test(error.message)) toast('Picks are locked for this week.');
    else toast('That didn’t save. Try again.');
    sel = null; await loadPicks(); render(); return;
  }
  sel = null; await loadPicks(); render(); toast(`Locked in: ${p.n}. $0.50 added to your tab.`);
}
async function drop() {
  const { error } = await sb.from('td_picks').delete().match({ season: CUR.season, week: CUR.week, member_key: ME.key });
  if (error) { toast('Couldn’t take it back. Picks may be locked.'); return; }
  await loadPicks(); render(); toast('Pick taken back. He’s open again, and the $0.50 is off your tab.');
}

root.addEventListener('click', noteTap, true);
root.addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.v) { view = d.v; try { history.replaceState(null, '', '#' + view); } catch (err) {} sel = null; render(); return; }
  if (d.lb) { if (d.lb !== lb) { lbWas = lb; lb = d.lb; render(); } return; }
  if (d.f) { filt = d.f; render(); return; }
  if (d.how !== undefined) { const box = $('#tdHow'); box.hidden = !box.hidden; t.setAttribute('aria-expanded', String(!box.hidden)); return; }
  if (d.studs !== undefined) { studsOpen = !studsOpen; render(); return; }
  if (d.w) { wk = +d.w; render(); return; }
  if (d.p) { if (locked()) return; if (!ME) { toast('Log in to make your pick.'); return; } const mine = curPicks()[ME.key]; if (mine?.player_id === d.p) return; sel = sel === d.p ? null : d.p; render(); return; }
  if (d.cancel !== undefined) { sel = null; render(); return; }
  if (d.submit !== undefined) { submit(); return; }
  if (d.drop !== undefined) { drop(); return; }
});
root.addEventListener('input', (e) => { if (e.target.id !== 'q') return; q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; render(); const i = $('#q'); i.focus(); i.setSelectionRange(pos, pos); });

async function start() {
  try {
    ME = await currentMember();
    const [mem] = await Promise.all([ME ? sb.from('members').select('key, display_name, active') : { data: [] }, loadBoard()]);
    (mem.data || []).forEach((m) => { NAMES[m.key] = m.display_name; });
    M = (mem.data || []).filter((m) => m.active !== false && !NOT_PLAYERS.includes(m.key)).map((m) => m.key).sort();
    await loadPicks();
    render();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="lock"><div><b class="d">Not set up yet</b><small>The board shows up here once the league robot publishes this week’s players.</small></div></div>';
    return;
  }
  // live: new picks show up right away; the board/odds/touchdowns refresh every 2 minutes
  if (ME) sb.channel('td-picks').on('postgres_changes', { event: '*', schema: 'public', table: 'td_picks' }, async () => { await loadPicks(); render(); }).subscribe();
  setInterval(async () => {
    const wasLocked = locked();
    try { await loadBoard(); } catch (e) { return; }
    if (view !== 'picks' || locked() || wasLocked !== locked()) render();
    else { const c = $('#cd'); if (c) c.textContent = timeLeft(); }
  }, 120000);
  setInterval(() => { const c = $('#cd'); if (c && CUR && !locked()) c.textContent = timeLeft(); else if (CUR && locked() && $('#t1').textContent === 'Make picks') render(); }, 30000);
}
start();
