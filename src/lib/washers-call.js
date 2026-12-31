// Voice + video in an online washers match (owner, Dec 2026: "could we still get our face in there?", with the speaking bubbles left alone).
// The washers yard is the Stoop's front yard, so it's the Stoop's own call: voice = stoopVoice (card-voice.js), cameras = room `stoop` (table-cams.js), and coming over from
// a seat out there the call just keeps going. The buttons = call-bar.js. The man by the box shows his live face there, everybody else his in the score bar.
// The camera is for the men in the match, from their own tap; anybody watching can join voice. Nothing in the game waits on any of this. Off: WASHERS.call in league.js.
// Beer pong uses the same call (PONG.call): men = the spots its big faces go in, title = its name.
//   where() = { on: an online match is on screen, seat: he's playing in it, pal: who stands by the box (a list when there's more than one spot) }
import { callHtml, callTap, facesBtn } from './call-bar.js';
import { patchHtml } from './patch.js';
import { STOOP, WASHERS } from '../data/league.js';
import '../styles/table-video.css';
import '../styles/washers-call.css';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function startCall({ sb, me, root, el, name, where, demo, men = [root.querySelector('#wsPal')], title = WASHERS.name }) {
  let V = { on: false, muted: false, people: {} }, VC = null, CAMS = null, busy = false, oops = '', key = '';
  const cam = () => { try { return CAMS?.state() || null; } catch (e) { return null; } };
  // each face goes in one spot: by the box when he stands there, else in the score bar
  function faces() {
    const at = where(), big = at.on ? [].concat(at.pal ?? []) : [];
    men.forEach((m, i) => { if (m.hidden) big[i] = null; if (big[i]) m.dataset.k = big[i]; else delete m.dataset.k; });
    root.querySelectorAll('.ws-bar [data-f]').forEach((f) => { if (at.on && !big.includes(f.dataset.f)) f.dataset.k = f.dataset.f; else delete f.dataset.k; });
    try { CAMS?.paint(root); } catch (e) { console.warn('video', e); }
    talk();
  }
  function talk() { [...root.querySelectorAll('.ws-bar [data-f]'), ...men].forEach((f) => { const p = V.people[f.dataset.f || f.dataset.k]; f.classList.toggle('vt', !!p?.talk && !p.muted); }); }
  function draw() {
    const at = where(), on = Object.keys(V.people).sort((a, b) => (b === me) - (a === me) || name(a).localeCompare(name(b))), c = at.on ? cam() : null;
    el.hidden = !VC || !(at.on || V.on); if (el.hidden) return;
    const list = on.map((k) => `<b>${k === me ? 'You' : esc(name(k))}</b>${V.people[k].muted ? ' (muted)' : V.people[k].deaf ? ' (no sound)' : ''}`).join(', ');
    patchHtml(el, `${callHtml({ v: V, busy, cam: c })}<p>${oops ? esc(oops) : V.deaf ? 'Your browser stopped the sound. Tap anywhere to hear everyone.' : on.length ? `On the call: ${list}` : `Talk while you play. It’s the same call as ${esc(STOOP.name)}.`} ${facesBtn(c)}</p>`);
  }
  function tick() { const at = where(); try { CAMS?.tick(at.on, at.seat); } catch (e) { console.warn('video', e); } draw(); faces(); }
  function onVoice(v) {
    V = v || V; const k = JSON.stringify([V.on, V.muted, V.deaf, V.lost, busy, Object.entries(V.people).map(([n, p]) => [n, p.muted, p.deaf, p.ok])]);
    if (k !== key) { key = k; draw(); } talk();            // talking comes ten times a second: only the rings move then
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
  tick(); return { tick, faces };
}

// ?demo=call: a made-up call, with drawn heads for faces
function fake(me, voice, changed) {
  const V = { on: true, muted: false, people: { [me]: { ok: true }, coyne: { ok: true, talk: true }, greg: { ok: true, muted: true } } }, vids = new Map(); let on = true, hide = false;
  const make = (k, wall, shirt) => {
    const c = Object.assign(document.createElement('canvas'), { width: 240, height: 240 }), x = c.getContext('2d'), blob = (f, ...a) => { x.fillStyle = f; x.beginPath(); x.ellipse(...a, 0, 0, 7); x.fill(); };
    x.fillStyle = wall; x.fillRect(0, 0, 240, 240); blob(shirt, 120, 236, 82, 66); blob('#5a3a28', 120, 100, 47, 54); blob('#dba383', 120, 112, 41, 50); blob('#333', 104, 104, 4, 5); blob('#333', 136, 104, 4, 5); blob('#8a4a3c', 120, 136, 15, 5);
    const b = document.createElement('span'); b.className = 'pk-cam ok' + (k === me ? ' me' : ''); b.append(c); vids.set(k, b);
  };
  make(me, '#b9c7cf', '#333'); make('coyne', '#d8c7ae', '#2eb57b'); make('scotty', '#c9b8c9', '#0c9bd7');
  return {
    VC: { join: async () => { V.on = true; V.people[me] = { ok: true }; }, leave: () => { V.on = false; delete V.people[me]; voice(V); }, mute: (m) => { V.muted = V.people[me].muted = m; voice(V); }, state: () => V },
    CAMS: { state: () => ({ seat: true, on, busy: false, others: 1, hide, note: '' }), start() { on = true; changed(); }, stop() { on = false; changed(); }, faces() { hide = !hide; changed(); }, tick() {},
      paint(root) { root.querySelectorAll('.pk-cam').forEach((b) => b.remove()); if (!hide) root.querySelectorAll('.pk-seat[data-k]').forEach((s) => { const b = vids.get(s.dataset.k); if (b && (on || s.dataset.k !== me)) s.querySelector('.pk-face').append(b); }); } },
  };
}
