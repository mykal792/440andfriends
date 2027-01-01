// Voice + video in an online washers match (owner, Dec 2026: "could we still get our face in there?", with the speaking bubbles left alone).
// The washers yard is the Stoop's front yard, so it's the Stoop's own call: voice = stoopVoice (card-voice.js), cameras = room `stoop` (table-cams.js), and coming over from
// a seat out there the call just keeps going. The buttons = call-bar.js. The man by the box shows his live face there, everybody else his in the score bar.
// The camera is for the men in the match, from their own tap; anybody watching can join voice. Nothing in the game waits on any of this. Off: WASHERS.call in league.js.
// Beer pong uses the same call (PONG.call): men = the spots its big faces go in, title = its name.
// The game never cuts you off from the yard (owner, Jan 2027): opened over the Stoop, voice AND cameras carry on (card-voice.js, table-cams.js), whatever you play, and everybody
// who's out there or on the call but not in this match stands down the left side of the picture (`side`; on the game's front page a row over the buttons). The Stoop puts the
// game's icon over your head while you play (S4Yard.playing).
//   where() = { on: an online match is on screen, who: the men in it, seat: he's playing in it, play: he's in a game (the computer counts), pal: who stands by the box (a list when there's more than one spot) }
import { callHtml, callTap, facesBtn } from './call-bar.js';
import { patchHtml } from './patch.js';
import { STOOP, WASHERS } from '../data/league.js';
import '../styles/table-video.css';
import '../styles/washers-call.css';
const OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3M4 4l16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function startCall({ sb, me, root, el, name, where, demo, men = [root.querySelector('#wsPal')], title = WASHERS.name }) {
  let V = { on: false, muted: false, people: {} }, VC = null, CAMS = null, busy = false, oops = '', key = '';
  const cam = () => { try { return CAMS?.state() || null; } catch (e) { return null; } };
  // the Stoop, when this game is open over it
  const yard = () => { try { return (window.parent !== window && window.parent.S4Yard) || null; } catch (e) { return null; } };
  const GAME = /pong/.test(location.pathname) ? 'pong' : 'wash', pic = root.querySelector('.ws-yard');
  addEventListener('pagehide', () => { try { yard()?.playing(null); } catch (e) {} });
  // everybody else, off to the side: on camera first, then by name. More than fit = the last spot says how many
  const rail = Object.assign(document.createElement('ul'), { className: 'ws-rail' }); rail.setAttribute('aria-label', 'The rest of the guys'); let was = '';
  const card = pic.querySelector('.ws-over'); new MutationObserver(() => faces()).observe(card, { attributes: true, attributeFilter: ['hidden'] });
  function side(at) {
    const c = cam(), live = c?.showing || [], play = root.dataset.view === 'play' && card.hidden;       // the card at the end of a game covers the yard: they move down over the buttons
    const all = [...new Set([...Object.keys(V.people), ...live, ...(demo ? ['garrett'] : yard()?.who() || [])])].filter((k) => !at.who.includes(k) && (k !== me || live.includes(me)))
      .sort((a, b) => live.includes(b) - live.includes(a) || name(a).localeCompare(name(b)));
    const list = at.on || V.on || yard() ? all : [], small = innerWidth < 761, max = play ? (small ? 1 : 2) * Math.floor((pic.clientHeight * (small ? 0.78 : 0.95)) / (small ? 62 : 86)) : 12;
    const put = list.length > max ? list.slice(0, max - 1) : list, more = list.length - put.length;
    if (play ? rail.parentNode !== pic : rail.nextSibling !== el) play ? pic.insertBefore(rail, card) : el.before(rail);
    rail.hidden = !list.length; rail.classList.toggle('row', !play);
    const html = put.map((k) => `<li class="pk-seat" data-k="${esc(k)}"><div class="pk-face"><img src="${root.dataset.base}/avatars/${esc(k)}.svg" alt=""></div><b>${V.people[k]?.muted ? OFF : ''}${k === me ? 'You' : esc(name(k))}</b></li>`).join('') + (more ? `<li class="more"><i>+${more}</i><b>more</b></li>` : '');
    if (html !== was) { was = html; patchHtml(rail, html); }
  }
  // each face goes in one spot: by the box when he stands there, else in the score bar
  function faces() {
    const at = where(); side(at); try { yard()?.playing(at.play ? GAME : null); } catch (e) {}
    const big = at.on ? [].concat(at.pal ?? []) : [];
    men.forEach((m, i) => { if (m.hidden) big[i] = null; if (big[i]) m.dataset.k = big[i]; else delete m.dataset.k; });
    root.querySelectorAll('.ws-bar [data-f]').forEach((f) => { if (at.on && !big.includes(f.dataset.f)) f.dataset.k = f.dataset.f; else delete f.dataset.k; });
    try { CAMS?.paint(root); } catch (e) { console.warn('video', e); }
    talk();
  }
  function talk() { [...root.querySelectorAll('.ws-bar [data-f],.ws-rail [data-k]'), ...men].forEach((f) => { const p = V.people[f.dataset.f || f.dataset.k]; f.classList.toggle('vt', !!p?.talk && !p.muted); }); }
  function draw() {
    const at = where(), on = Object.keys(V.people).sort((a, b) => (b === me) - (a === me) || name(a).localeCompare(name(b))), c = at.on || yard() ? cam() : null;
    el.hidden = !VC || !(at.on || V.on || yard()); if (el.hidden) return;
    const list = on.map((k) => `<b>${k === me ? 'You' : esc(name(k))}</b>${V.people[k].muted ? ' (muted)' : V.people[k].deaf ? ' (no sound)' : ''}`).join(', ');
    patchHtml(el, `${callHtml({ v: V, busy, cam: c })}<p>${oops ? esc(oops) : V.deaf ? 'Your browser stopped the sound. Tap anywhere to hear everyone.' : on.length ? `On the call: ${list}` : `Talk while you play. It’s the same call as ${esc(STOOP.name)}.`} ${facesBtn(c)}</p>`);
  }
  function tick() { const at = where(); try { CAMS?.tick(at.on, at.seat); } catch (e) { console.warn('video', e); } draw(); faces(); }
  function onVoice(v) {
    V = v || V; root.dispatchEvent(new CustomEvent('ws-voice', { detail: V }));      // the boombox steps back while somebody talks (yard-boom.js)
    const k = JSON.stringify([V.on, V.muted, V.deaf, V.lost, busy, Object.entries(V.people).map(([n, p]) => [n, p.muted, p.deaf, p.ok])]);
    if (k !== key) { key = k; draw(); faces(); } else talk();            // talking comes ten times a second: only the rings move then
  }
  function voice(k) {
    oops = ''; if (k === 'join') { busy = true; onVoice(); return VC.join().catch((e) => { oops = e.message; }).finally(() => { busy = false; onVoice(VC.state()); draw(); }); }
    if (k === 'mute') VC.mute(!V.muted); if (k === 'leave') VC.leave();
  }
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-call]'); if (b) callTap(b.dataset.call, { voice, cam: CAMS }); });
  if (demo) { ({ VC, CAMS } = fake(me, (v) => onVoice(v), () => { draw(); faces(); })); root.classList.add('cams'); onVoice(VC.state()); } else {
    // off to another page while you're on the call: it opens over this one, so the call keeps going (song-player.js)
    if (window.parent === window) window.S4Keep = { on: () => !!V.on, label: () => `Voice on · ${title}`, back: `Back to ${title}` };
    VC = (await import('./card-voice.js')).stoopVoice({ sb, me, onChange: onVoice }); onVoice(VC.state());
    if (STOOP.video) import('./table-cams.js').then(({ startCams }) => { CAMS = startCams({ sb, me, root, stage: root, room: 'stoop', redraw: faces, changed: draw }); tick(); }).catch((e) => console.warn('video', e));
  }
  new ResizeObserver(() => faces()).observe(pic);
  tick(); return { tick, faces };
}

// ?demo=call: a made-up call, with drawn heads for faces
function fake(me, voice, changed) {
  const V = { on: true, muted: false, people: { [me]: { ok: true }, coyne: { ok: true, talk: true }, greg: { ok: true, muted: true }, scotty: { ok: true, talk: true } } }, vids = new Map(); let on = true, hide = false;
  const make = (k, wall, shirt) => {
    const c = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }), x = c.getContext('2d'), blob = (f, ...a) => { x.fillStyle = f; x.beginPath(); x.ellipse(...a, 0, 0, 7); x.fill(); };
    x.fillStyle = wall; x.fillRect(0, 0, 240, 240); blob(shirt, 120, 236, 82, 66); blob('#5a3a28', 120, 100, 47, 54); blob('#dba383', 120, 112, 41, 50); blob('#333', 104, 104, 4, 5); blob('#333', 136, 104, 4, 5); blob('#8a4a3c', 120, 136, 15, 5);
    const b = document.createElement('span'); b.className = 'pk-cam ok' + (k === me ? ' me' : ''); b.append(c); vids.set(k, b);
  };
  make(me, '#b9c7cf', '#333'); make('coyne', '#d8c7ae', '#2eb57b'); make('scotty', '#c9b8c9', '#0c9bd7');
  return {
    VC: { join: async () => { V.on = true; V.people[me] = { ok: true }; }, leave: () => { V.on = false; delete V.people[me]; voice(V); }, mute: (m) => { V.muted = V.people[me].muted = m; voice(V); }, state: () => V },
    CAMS: { state: () => ({ seat: true, on, busy: false, others: 2, hide, note: '', showing: hide ? [] : [...vids.keys()].filter((k) => on || k !== me) }), start() { on = true; changed(); }, stop() { on = false; changed(); }, faces() { hide = !hide; changed(); }, tick() {},
      paint(root) { root.querySelectorAll('.pk-cam').forEach((b) => b.remove()); if (!hide) root.querySelectorAll('.pk-seat[data-k]').forEach((s) => { const b = vids.get(s.dataset.k); if (b && (on || s.dataset.k !== me)) s.querySelector('.pk-face').append(b); }); } },
  };
}
