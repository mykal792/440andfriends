// Pennsylvania Pizza Party: the guys around the table. Drag a slice to somebody (or tap a slice, then him; or just tap him): he opens up, takes three
// bites, chews, and says what he thinks of what was on it. Faces = /faces/yard/<key>-<flat|open|smile|frown>.svg, his own drawings.
import { TASTES, LINES } from '../data/pizza.js';
import { SLICES, S, SW, SH, sliceAt, drawSlices, cutSlice, bite, taste } from './pizza-pie.js';
import { confetti } from './confetti.js';
let T = null, boom = null;   // the party going on
const $ = (i) => document.getElementById(i), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), pick = (l) => l[(Math.random() * l.length) | 0], esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MOODS = ['flat', 'open', 'smile', 'frown'], FROWN = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="#333" stroke-width="4" stroke-linecap="round"/></svg>', OK = '<svg viewBox="0 0 24 24"><path d="M4 13l5.5 5.5L20 7" fill="none" stroke="#333" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function party(o) {
  const t = T = { ...o, left: [...Array(SLICES).keys()], ate: {}, fresh: [], busy: 0, sel: null };
  $('pzEnd').hidden = true; $('pzSay').textContent = 'Drag a slice to somebody hungry!';
  $('pzGuys').innerHTML = o.guys.map((g) => `<button type="button" class="pz-guy" data-guy="${g.key}" aria-label="Feed ${esc(g.name)}"><span class="pz-f">${MOODS.map((m) => `<img data-m="${m}" class="${m === 'flat' ? 'on' : ''}" src="${o.face(g.key, m)}" alt="">`).join('')}</span><b>${esc(g.name)}</b></button>`).join('');
  size(); cutting(t);
}
// the cutter goes across six times, then it's twelve slices
async function cutting(t) { t.cuts = 0; draw(); await wait(300); while (t.cuts < SLICES / 2 && T === t) { t.cuts++; t.play('cut'); draw(); await wait(t.calm ? 30 : 110); } t.ready = true; draw(); }
function size() { const cv = $('pzPie'), w = cv.getBoundingClientRect().width, d = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = Math.round(w * d); }
function draw() {
  const t = T, cv = $('pzPie'), g = cv.getContext('2d'), n = cv.width, k = n / 740; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.translate(n / 2, n / 2); g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#dcae78'; g.strokeStyle = '#333'; g.lineWidth = 7 * k; g.beginPath(); g.arc(0, 0, 352 * k, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#c8935a'; g.lineWidth = 5 * k; for (const y of [-220, -80, 70, 210]) { const h = Math.sqrt(340 ** 2 - y * y) * 0.8; g.beginPath(); g.moveTo(-h * k, y * k); g.bezierCurveTo(-h / 3 * k, (y - 14) * k, h / 3 * k, (y + 14) * k, h * k, y * k); g.stroke(); }
  if (!t.ready) { g.drawImage(t.P.out.canvas, -S / 2 * k, -S / 2 * k, S * k, S * k); g.strokeStyle = 'rgba(70,40,20,.75)'; g.lineWidth = 7 * k; for (let i = 0; i < t.cuts; i++) { const a = i * Math.PI / 6 - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 300 * k, Math.sin(a) * 300 * k); g.lineTo(-Math.cos(a) * 300 * k, -Math.sin(a) * 300 * k); g.stroke(); } return; }
  drawSlices(g, t.P, t.left.filter((i) => i !== t.sel), k); if (t.sel != null) drawSlices(g, t.P, [t.sel], k, 34);
}
const mood = (b, m) => b.querySelectorAll('.pz-f img').forEach((i) => i.classList.toggle('on', i.dataset.m === m));
const btn = (k) => $('pzGuys').querySelector(`[data-guy="${k}"]`);
const mouth = (b) => { const r = b.querySelector('.pz-f').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.51, h: r.height, w: r.width }; };

// ---------- one slice in the air ----------
function lift(i, x, y) { const t = T, c = cutSlice(t.P, i), k = $('pzPie').getBoundingClientRect().width / 740, w = SW * k * 1.1; c.className = 'pz-fly'; c.style.width = `${w}px`; c.style.height = `${w * SH / SW}px`; $('pz').append(c); t.left = t.left.filter((n) => n !== i); t.sel = null; draw(); const f = { c, i, w, h: w * SH / SW }; move(f, x, y); return f; }
const move = (f, x, y, k = 1) => { f.x = x; f.y = y; f.k = k; f.c.style.transform = `translate(${x - f.w / 2}px,${y}px) scale(${k})`; };
function glide(f, x, y, k, ms) { if (T.calm) ms = 1; const a = f.c.animate([{ transform: f.c.style.transform }, { transform: `translate(${x - f.w / 2}px,${y}px) scale(${k})` }], { duration: ms, easing: 'cubic-bezier(.3,.8,.4,1)' }); move(f, x, y, k); return a.finished.catch(() => {}); }
function home(i) { const r = $('pzPie').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
async function back(f) { const h = home(); await glide(f, h.x, h.y, 1, 200); f.c.remove(); T.left.push(f.i); T.play('tap'); draw(); }

async function feed(f, key) {
  const t = T, b = btn(key), say = t.say ||= {}; if (b.dataset.eating) { back(f); return; }
  b.dataset.eating = '1'; t.busy++; clearTimeout(say[key]); b.classList.remove('near', 'love', 'yuck'); b.querySelector('.pz-mark')?.remove(); hush(key); mood(b, 'open');
  const res = taste(t.P, f.i, key); let m = mouth(b); const k = Math.min(1, m.w * 0.55 / f.w); await glide(f, m.x, m.y, k, 260);
  for (const y of [84, 178, 330]) { await wait(190); m = mouth(b); bite(f.c, y); mood(b, 'flat'); t.play('chomp'); crumbs(m); move(f, m.x, m.y - (y > 300 ? 0 : (y + 6) * k * f.w / SW), k); await wait(170); if (y < 300) mood(b, 'open'); }
  f.c.remove(); b.classList.add('chew'); await wait(820); b.classList.remove('chew'); if (T !== t) return;
  react(b, key, ...res); t.busy--; delete b.dataset.eating; (t.ate[key] ||= []).push(res[0]); count();
}
function crumbs(m) { if (T.calm) return; const box = $('pzParty').getBoundingClientRect(); for (let i = 0; i < 5; i++) { const c = document.createElement('span'); c.className = 'pz-bit c'; c.style.left = `${m.x - box.left}px`; c.style.top = `${m.y - box.top + 6}px`; $('pzParty').append(c); const dx = (Math.random() - 0.5) * 70; c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.6}px,-10px)`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px,${40 + Math.random() * 26}px)`, opacity: 0 }], { duration: 520, easing: 'ease-in' }).finished.finally(() => c.remove()); } }
function hearts(m) { if (T.calm) return; const box = $('pzParty').getBoundingClientRect(); for (let i = 0; i < 6; i++) { const c = document.createElement('span'); c.className = 'pz-bit'; c.innerHTML = T.heart; c.style.left = `${m.x - box.left + (i - 2.5) * m.w * 0.2}px`; c.style.top = `${m.y - box.top}px`; $('pzParty').append(c); c.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'translateY(-26px) scale(1)', opacity: 1, offset: 0.3 }, { transform: `translate(${(i - 2.5) * 9}px,-96px) scale(.9)`, opacity: 0 }], { duration: 1200, delay: i * 90, fill: 'backwards', easing: 'ease-out' }).finished.finally(() => c.remove()); } }

function react(b, key, how, top) {
  const t = T, bad = ['yuck', 'sock', 'duck', 'raw', 'burnt'].includes(how), love = how === 'love', n = (t.ate[key] || []).length, fav = TASTES[key].love;
  mood(b, bad ? 'frown' : how === 'plain' ? 'flat' : 'smile'); b.classList.toggle('love', love); b.classList.toggle('yuck', bad); t.play(love ? 'love' : how === 'duck' ? 'duck' : bad ? 'yuck' : 'good'); if (love) hearts(mouth(b));
  b.insertAdjacentHTML('beforeend', `<span class="pz-mark">${love ? t.heart : bad ? FROWN : OK}</span>`);
  if (love && !t.D.found[key]) { t.D.found[key] = 1; t.fresh.push(key); t.keep(); }
  const word = top ? t.label[top].toLowerCase() : '', line = pick(!bad && !love && n > 1 ? LINES.full : LINES[how]).replace('{x}', word).replace(/^./, (c) => c.toUpperCase());
  talk(key, line, love || how === 'yuck' ? top : null); setTimeout(() => b.classList.remove('yuck'), 2200);
  // then, if he still hasn't had it, a picture of what he'd really like
  t.say[key] = setTimeout(() => { if (T !== t) return; hush(key); if (!love && !t.D.found[key]) { t.D.asks[key] = 1; t.keep(); talk(key, 'I want', fav); t.say[key] = setTimeout(() => hush(key), 2600); } }, 2300);
}
const hush = (key) => document.querySelector(`.pz-bub[data-for="${key}"]`)?.remove();
function talk(key, words, pic) {
  hush(key); const box = $('pzParty').getBoundingClientRect(), r = btn(key).querySelector('.pz-f').getBoundingClientRect(), d = document.createElement('div'); d.className = 'pz-bub'; d.dataset.for = key; d.innerHTML = `<span>${esc(words)}</span>${pic ? `<img src="${T.url[pic]}" alt="${esc(T.label[pic])}">` : ''}`; $('pzParty').append(d);
  const w = d.offsetWidth / 2, mid = r.left - box.left + r.width / 2, x = Math.max(w, Math.min(box.width - w, mid)); d.style.left = `${x}px`; d.style.top = `${r.top - box.top + r.height * 0.06}px`; d.style.setProperty('--tip', `${Math.max(16 - w, Math.min(w - 16, mid - x))}px`);
}

function count() {
  const t = T, n = t.left.length, hungry = t.guys.filter((g) => !t.ate[g.key]).length;
  $('pzSay').textContent = n ? `${n} slice${n === 1 ? '' : 's'} left${hungry ? `, ${hungry} still hungry` : ''}` : 'All gone!';
  if (!n && !t.busy) setTimeout(() => T === t && over(), 2600);
}
function over() {
  const t = T, all = Object.values(t.ate).flat(), good = all.filter((x) => ['love', 'good', 'plain'].includes(x)).length, bad = all.length - good; document.querySelectorAll('.pz-bub').forEach((b) => b.remove()); Object.values(t.say || {}).forEach(clearTimeout); t.save();
  const el = $('pzEnd'); el.innerHTML = `<div class="pz-card"><h2>${good >= bad ? 'Pizza party!' : 'Silly pizza!'}</h2><img src="${t.P.pic}" alt="Your pizza"><label>Name your pizza<input maxlength="32" value="${esc(t.P.name)}" autocomplete="off" enterkeyhint="done"></label>
    <p>${good ? `<b>${good}</b> yum${good === 1 ? '' : 's'}` : ''}${good && bad ? ' and ' : ''}${bad ? `<b>${bad}</b> yuck${bad === 1 ? '' : 's'}` : ''}</p>${t.fresh.length ? `<p>You found ${t.fresh.length === 1 ? 'a favorite' : `${t.fresh.length} favorites`}!</p><div class="pz-new">${t.fresh.map((k) => `<span><img src="${t.head(k)}" alt=""><img src="${t.url[TASTES[k].love]}" alt="${esc(t.label[TASTES[k].love])}"></span>`).join('')}</div>` : ''}
    <div class="pz-foot"><button class="pz-lnk" type="button" data-end="home">Done</button><button class="pz-go" type="button" data-end="again">Make another</button></div></div>`; el.hidden = false; t.play('party');
  const inp = el.querySelector('input'); inp.onchange = () => { t.P.name = inp.value.trim() || t.P.name; t.save(); }; inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
  el.onclick = (e) => { const b = e.target.closest('[data-end]'); if (b) { const g = t.end[b.dataset.end]; T = null; g(); } };
  if (!t.calm && good) { boom ||= confetti($('pzConf'), { colors: ['#8aebc1', '#fbd24a', '#d6452f', '#333333', '#f4862c'] }); dispatchEvent(new Event('resize')); const r = $('pzConf').getBoundingClientRect(); boom(0, r.height * 0.8, 1); boom(r.width, r.height * 0.8, -1); }
}

// ---------- fingers ----------
const pie = $('pzPie'), guysEl = $('pzGuys'); let D = null;
const under = (x, y) => { let best = null, bd = 1e9; guysEl.querySelectorAll('.pz-guy').forEach((b) => { const r = b.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < Math.max(r.width, r.height) * 0.72 && d < bd) { bd = d; best = b; } }); return best; };
pie?.addEventListener('pointerdown', (e) => {
  const t = T; if (!t?.ready || D) return; const r = pie.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) > r.width * 0.47) return;
  let i = sliceAt(x, y); if (!t.left.includes(i)) { const near = t.left.map((n) => [Math.min((n - i + SLICES) % SLICES, (i - n + SLICES) % SLICES), n]).sort((a, b) => a[0] - b[0])[0]; if (!near || near[0] > 2) return; i = near[1]; }
  e.preventDefault(); try { pie.setPointerCapture(e.pointerId); } catch {} D = { id: e.pointerId, i, x: e.clientX, y: e.clientY, up: e.pointerType === 'mouse' ? 0.3 : 0.62 }; t.play('tap');
});
pie?.addEventListener('pointermove', (e) => {
  if (!D || e.pointerId !== D.id) return; if (!D.f) { if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 8) return; D.f = lift(D.i, e.clientX, e.clientY); }
  // the point of the slice leads the way, over the finger, so a hand doesn't hide it
  move(D.f, e.clientX, e.clientY - D.f.h * D.up); const b = under(D.f.x, D.f.y + 8) || under(e.clientX, e.clientY); if (b !== D.over) { if (D.over && !D.over.dataset.eating) { D.over.classList.remove('near'); mood(D.over, 'flat'); } if (b && !b.dataset.eating) { b.classList.add('near'); b.classList.remove('love', 'yuck'); hush(b.dataset.guy); mood(b, 'open'); } D.over = b; }
});
const letGo = (e) => { if (!D || e.pointerId !== D.id) return; const d = D; D = null; if (!T) { d.f?.c.remove(); return; } if (!d.f) { T.sel = T.sel === d.i ? null : d.i; draw(); return; } if (d.over && e.type === 'pointerup') feed(d.f, d.over.dataset.guy); else back(d.f); };
pie?.addEventListener('pointerup', letGo); pie?.addEventListener('pointercancel', letGo);
guysEl?.addEventListener('click', (e) => { const b = e.target.closest('[data-guy]'), t = T; if (!b || !t?.ready || b.dataset.eating || D) return; const i = t.sel ?? t.left[0]; if (i == null) return; const h = home(); feed(lift(i, h.x, h.y), b.dataset.guy); });
addEventListener('resize', () => { if (T && pie.getClientRects().length) { size(); draw(); } });
