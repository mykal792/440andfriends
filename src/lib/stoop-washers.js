// Washers from The Stoop (owner, Dec 2026: "challenge someone to a game of washers", everyone out here sees the score, "Watch the match").
// The game itself is /washers/ (its own files). This is only the yard's side, in the strip under the picture and on the washers box:
//   challenge: messages on the Stoop's own channel (event `washers`, { do: ask | yes | go | no | off, id, from, to }). Good for ASK_S seconds, nothing saved here.
//              On a yes the challenger's browser makes the match (startMatch), sends its address (`go`) and both open it.
//   the score: liveMatches() in washers-live.js, [{ id, sides: [[keys], [keys]], score: [a, b], ot, to, over: null | 0 | 1, url }]; a finished one stays up a few seconds.
//   watching:  the same address (`url`); whoever isn't in the match only watches.
// Everything opens in the site's frame over The Stoop (S4Go), so you keep your seat and your voice call.
import { patchHtml } from './patch.js';

const ASK_S = 60, esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RING = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.200"/></svg>';

export function yardWashers({ el, me, base, name, face, here, send, say, redraw, demo }) {
  let LIVE = demo?.live || [], OPEN = !!demo?.open, OUT = null, IN = demo?.ask || null, GO = null, t = 0;       // OUT = who I asked, IN = who asked me, GO = said yes, the match is being made
  const go = (q) => { if (demo) return say('This is only a demo.'); (window.S4Go || ((u) => { location.href = u; }))(new URL(q || `${base}/washers/`, location.href).href); };
  const inMatch = (k) => LIVE.some((m) => m.over == null && m.sides.flat().includes(k));
  const team = (s) => s.map((k) => (k === me ? 'You' : name(k))).join(' + ');
  let API = null;
  const later = () => { clearTimeout(t); if (!demo && (OUT || IN || GO)) t = setTimeout(() => { if (OUT) { send({ do: 'off', id: OUT.id, from: me, to: OUT.to }); say(`${name(OUT.to)} didn't answer.`); }
    if (GO) say('The match didn\'t start. Try again.'); OUT = IN = GO = null; draw(); }, ASK_S * 1000); };

  const btn = (w, words, c = '', v = '') => `<button class="yd-b${c}" data-wa="${w}"${v ? ` data-v="${esc(v)}"` : ''}>${words}</button>`;
  const row = (id, icon, b, s, acts, live) => `<div class="yd-wait${live ? ' live' : ''}" data-row="${esc(id)}"><span class="yw-ic">${icon}</span><p><b>${b}</b><span>${s}</span></p>${acts ? `<div class="yw-acts">${acts}</div>` : ''}</div>`;
  function matchRow(m) {
    const [a, b] = m.sides, mine = m.sides.flat().includes(me), done = m.over != null, [x, y] = m.score;
    const side = (s, n, i) => `<span class="yw-s${(done ? m.over === i : m.score[i] > m.score[1 - i]) ? ' up' : ''}"><i>${s.map(face).join('')}</i><em>${esc(team(s))}</em><u>${+n || 0}</u></span>`;
    return `<div class="yd-wait yw-m" data-row="${esc(m.id)}"><p><b>${done ? 'Washers, final' : 'Washers'}</b><span>${done ? `${esc(team(m.sides[m.over]))} won` : `${m.ot ? 'Overtime, first' : 'First'} to ${+m.to || 21}`}</span></p><div class="yw-sc">${side(a, x, 0)}${side(b, y, 1)}</div>${done ? '' : mine ? btn('back', 'Back to it', ' mint', m.id) : btn('watch', 'Watch the match', '', m.id)}</div>`;
  }
  function draw() {
    const rows = [];
    if (IN) rows.push(row('in', RING, `${esc(name(IN.from))} wants to play washers`, 'One on one, first to 21.', btn('no', 'Not now') + btn('yes', 'Play', ' mint'), true));
    if (OUT) rows.push(row('out', RING, `Waiting for ${esc(name(OUT.to))}`, 'The game opens for both of you when they tap Play.', btn('off', 'Never mind')));
    if (GO) rows.push(row('go', RING, 'Setting up the washers', `You and ${esc(name(GO.who))}, one on one.`, ''));
    rows.push(...LIVE.map(matchRow));
    if (OPEN && !OUT && !IN && !GO) {
      const guys = here().filter((k) => k !== me);
      rows.push(`<div class="yd-wait yw-ask" data-row="ask"><p><b>Play washers</b><span>${guys.length ? 'Challenge somebody out here, or play by yourself.' : 'Nobody else is out here to challenge yet.'}</span></p><div class="yw-guys">${guys.map((k) => `<button class="yw-g" data-wa="ask" data-v="${esc(k)}"${inMatch(k) ? ' disabled' : ''}>${face(k)}<b>${esc(name(k))}</b>${inMatch(k) ? '<em>Playing</em>' : ''}</button>`).join('')}</div><div class="yw-acts">${btn('close', 'Close')}${btn('solo', 'Play by yourself')}</div></div>`);
    }
    el.hidden = !rows.length; patchHtml(el, rows.join(''));
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wa]'); if (!b) return;
    const w = b.dataset.wa, v = b.dataset.v;
    if (w === 'close') OPEN = false;
    else if (w === 'solo') { OPEN = false; go(''); }
    else if (w === 'watch' || w === 'back') go(LIVE.find((x) => String(x.id) === v)?.url);
    else if (w === 'ask') { OUT = { id: Math.random().toString(36).slice(2, 10), to: v }; OPEN = false; send({ do: 'ask', id: OUT.id, from: me, to: v }); later(); }
    else if (w === 'off') { send({ do: 'off', id: OUT.id, from: me, to: OUT.to }); OUT = null; }
    else if (w === 'no') { send({ do: 'no', id: IN.id, from: me, to: IN.from }); IN = null; }
    else if (w === 'yes') { const x = IN; IN = null; send({ do: 'yes', id: x.id, from: me, to: x.from }); GO = { id: x.id, who: x.from }; later(); }
    draw();
  });
  async function begin(id, to) {
    try { const m = await API.startMatch(to); send({ do: 'go', id, from: me, to, url: m.url }); GO = null; draw(); go(m.url); }
    catch (e) { console.warn('washers', e); GO = null; send({ do: 'off', id, from: me, to }); draw(); say(e?.message && API ? e.message : 'The match didn\'t start. Try again.'); }
  }
  // somebody's message on the yard's channel
  function heard(p) {
    if (!p || p.to !== me || !p.from || !p.id) return;
    if (p.do === 'ask') {
      if (OUT?.to === p.from) { if (me < p.from) return; OUT = null; IN = { id: p.id, from: p.from }; say(`${name(p.from)} asked you too.`); }      // both asked at once: the first name's challenge stands
      else if (IN || OUT || GO || inMatch(me)) return send({ do: 'no', id: p.id, from: me, to: p.from, busy: 1 });
      else IN = { id: p.id, from: p.from };
      later();
    } else if (p.do === 'off') { if (IN?.id === p.id) IN = null; if (GO?.id === p.id) { GO = null; say('The match didn\'t start. Try again.'); } }
    else if (p.do === 'go') { if (GO?.id === p.id) { GO = null; if (String(p.url).startsWith(`${base}/washers/`)) go(p.url); } }
    else if (OUT?.id === p.id) {
      const to = OUT.to; OUT = null;
      if (p.do === 'yes') { GO = { id: p.id, who: to }; begin(p.id, to); } else say(p.busy ? `${name(to)} is busy right now.` : `${name(to)} said not now.`);
    }
    draw();
  }
  if (!demo) import('./washers-live.js').then((m) => { API = m; m.liveMatches((l) => { LIVE = l || []; draw(); redraw(); }); }).catch((e) => console.warn('washers', e));
  draw();
  return { heard, draw, tap: () => { OPEN = !OPEN; draw(); if (OPEN) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, live: () => LIVE.find((m) => m.over == null) || LIVE[0] || null };
}
