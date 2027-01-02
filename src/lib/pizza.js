// Pennsylvania Pizza Party: the page + the kitchen counter (rolling, sauce, cheese, toppings, oven). The pizza = pizza-pie.js, feeding the guys = pizza-party.js.
// Kept on the device per kid: localStorage 'pizza-party:<kid>' = { found: favorites he's fed them, asks: favorites they've asked for, picks: { greg: 'apple' } he chose himself, shown: the ones that aren't a secret, pies: [{ pic, name }] }.
import { PIZZA as SET } from '../data/league.js';
import { SAUCES, CHEESES, TOPPINGS, SQUEEZE, MENU, likes, setPicks } from '../data/pizza.js';
import { S, R, loadPics, newPie, rolled, roll, cover, sauce, clearSauce, shred, drawShred, cheese, clearCheese, MOST, top, size, onPie, squirt, squeeze, render, drawTop, phase, nameFor } from './pizza-pie.js';
import { play, fire, listen, setOn, on as sndOn } from './pizza-sound.js';
import { kid, onKids } from './playroom-kids.js';
import { party } from './pizza-party.js';

const files = import.meta.glob('../components/pizza-art/*.svg', { query: '?raw', import: 'default', eager: true });
const art = Object.fromEntries(Object.entries(files).map(([f, s]) => [f.split('/').pop().replace('.svg', ''), s]));
const url = Object.fromEntries(Object.entries(art).map(([k, s]) => [k, `data:image/svg+xml,${encodeURIComponent(s)}`]));
const label = Object.fromEntries(TOPPINGS.flatMap((g) => g.list));
const $ = (i) => document.getElementById(i), pz = $('pz'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;

const HEART = '<svg viewBox="0 0 24 24"><path d="M12 21C4 15 2 11 2 7.5A5.2 5.2 0 0 1 12 5.5 5.2 5.2 0 0 1 22 7.5C22 11 20 15 12 21Z" fill="#8aebc1" stroke="#333" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const SND = ['<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM16 9l5 6M21 9l-5 6"/></svg>', '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM15.5 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>'];
const STEPS = [
  ['dough', 'Dough', '<path d="M4 20 7 17M17 7l3-3M6.2 13.8l7.6-7.6a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8l-7.6 7.6a2 2 0 0 1-2.8 0l-1.2-1.2a2 2 0 0 1 0-2.8z"/>'],
  ['sauce', 'Sauce', '<path d="M20 3 13 12M4 13h12a6 6 0 0 1-12 0z"/>'],
  ['cheese', 'Cheese', '<path d="M3 12 17 5a5 5 0 0 1 4 7zM3 12v7h18v-7M8 15.5h.01M14 16h2"/>'],
  ['tops', 'Toppings', '<circle cx="12" cy="12" r="8.5"/><path d="M9 9h.01M14.5 9.5h.01M10 14.5h.01M15 14h.01"/>'],
  ['oven', 'Oven', '<path d="M12 21c-4 0-6.5-2.7-6.5-6.3C5.5 10 10 8.5 10.5 3c4 2 4.5 5 4 7.5 1.3-.3 2-1.3 2.2-2.5 1.3 1.7 1.8 4 1.8 6.2 0 4-2.5 6.8-6.5 6.8z"/>'],
  ['party', 'Party', '<circle cx="12" cy="12" r="9"/><path d="M8.5 9.5h.01M15.5 9.5h.01M7.5 13.5a5 5 0 0 0 9 0z"/>'],
];
const at = (s) => STEPS.findIndex((x) => x[0] === s);

// ---------- what's kept ----------
let D = {}, who = '';
const key = () => `pizza-party:${kid()?.id || 'me'}`;
function load() { who = key(); try { D = JSON.parse(localStorage.getItem(who)) || {}; } catch { D = {}; } D.found ||= {}; D.asks ||= {}; D.pies ||= []; D.picks ||= {}; setPicks(D.picks); }
const keep = () => { try { localStorage.setItem(who, JSON.stringify(D)); } catch {} };
const guys = JSON.parse(pz.dataset.guys || '[]'), face = (k, m = 'flat') => `${pz.dataset.base}/faces/yard/${k}-${m}.svg`, head = (k) => `${pz.dataset.base}/couch/${k}-still.svg`;

function drawHome() {
  const n = guys.filter((g) => D.found[g.key]).length, name = kid()?.name;
  $('pzFound').textContent = n === guys.length ? 'Everybody got his favorite!' : `${n} of ${guys.length} happy`;
  $('pzFavs').innerHTML = guys.map((g) => { const yes = D.found[g.key], t = likes(g.key).love, seen = yes || D.asks[g.key] || D.shown?.[g.key]; return `<button type="button" data-fav="${g.key}" aria-label="Pick ${esc(g.name)}'s favorite" class="pz-fav${yes ? ' yes' : ''}"><span><img src="${head(g.key)}" alt=""><i>${seen ? `<img src="${url[t]}" alt="${label[t]}">` : '?'}</i></span><b>${esc(g.name)}</b></button>`; }).join('');
  $('pzPiesBox').hidden = !D.pies.length; $('pzPiesT').textContent = name ? `${name}'s pizzas` : 'My pizzas';
  $('pzPies').innerHTML = D.pies.map((p) => `<div><img src="${esc(p.pic)}" alt="">${esc(p.name)}</div>`).join('');
  pz.querySelector('[data-act=on]').hidden = !(P && step !== 'party');
}

// ---------- who likes what: the kid picks ----------
// a new favorite = he hasn't had it yet
const give = (k, t, show = true) => { if (likes(k).love !== t || !show) { delete D.found[k]; delete D.asks[k]; } D.picks[k] = t; (D.shown ||= {})[k] = show ? 1 : 0; };
// everybody gets a different one, and never the one he had
function mixUp(show) {
  let bag = [...MENU]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; }
  for (const g of guys) { const was = likes(g.key).love, i = bag.findIndex((t) => t !== was); give(g.key, bag.splice(i, 1)[0], show); }
  setPicks(D.picks); keep(); drawHome(); play('done'); if (!calm) $('pzFavs').querySelectorAll('i').forEach((el, i) => el.animate([{ transform: 'scale(.2) rotate(-200deg)' }, { transform: 'scale(1.25)', offset: 0.7 }, { transform: 'none' }], { duration: 420, delay: i * 35, fill: 'backwards', easing: 'ease-out' }));
}
function picker(k) {
  const g = guys.find((x) => x.key === k), dlg = $('pzPick'), his = D.found[k] || D.asks[k] || D.shown?.[k] ? likes(k).love : '', took = {}; for (const x of guys) if (x.key !== k && (D.found[x.key] || D.asks[x.key] || D.shown?.[x.key])) took[likes(x.key).love] = x;
  dlg.innerHTML = `<div class="pz-pkh"><img src="${head(k)}" alt=""><h2>What does ${esc(g.name)} love?</h2><button class="pz-rd" type="button" data-act="shut" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="pz-pick pz-pks">${MENU.map((t) => `<button type="button" data-love="${t}" data-for="${k}" class="${t === his ? 'on' : ''}"${took[t] ? ` disabled aria-label="${label[t]}, ${esc(took[t].name)} has it"` : ''}><img src="${url[t]}" alt="">${label[t]}${took[t] ? `<img class="who" src="${head(took[t].key)}" alt="">` : ''}</button>`).join('')}</div>`;
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; play('tap');
}
function picked(k, t) {
  // somebody whose favorite is still a secret has it? he quietly gets another one
  const other = guys.find((x) => x.key !== k && likes(x.key).love === t), was = likes(k).love;
  if (other) { const free = MENU.filter((m) => m !== t && !guys.some((x) => x.key !== other.key && x.key !== k && likes(x.key).love === m)); give(other.key, free.includes(was) ? was : free[Math.random() * free.length | 0], false); }
  give(k, t); setPicks(D.picks); keep(); $('pzPick').close(); drawHome(); play('love');
}

// ---------- the steps ----------
const flat = () => P.rx === R && P.ry === R;   // all rolled out
let P = null, step = 'dough', far = 0, kit = { sauce: 'red', cheese: 'mozz', top: 'pepperoni', tab: 0 }, dirty = true, tool = null, touched = false;
function view(v) { pz.dataset.view = v; if (v === 'home') { fire(false); stop(); drawHome(); } }
function up() { const y = pz.getBoundingClientRect().top + scrollY - pinnedTop() - 10; scrollTo({ top: Math.max(0, y), behavior: 'auto' }); }
// where the header ends (+ the pills on iPad and desktop), as in poker.js
const pinnedTop = () => { const r = document.querySelector('.s4-pills-stick'), b = Math.max(0, $('s4-hdr')?.getBoundingClientRect().bottom || 0); return r?.offsetParent ? Math.max(b, (parseFloat(getComputedStyle(r).top) || 0) + r.offsetHeight) : b; };
function go(s) {
  step = s; far = Math.max(far, at(s)); dirty = true; tool = null; touched = false; sq = null; out = 0; drops.length = 0;
  $('pzSteps').innerHTML = STEPS.map(([k, n, d], i) => `${i ? `<i class="${i <= far ? 'ok' : ''}"></i>` : ''}<button type="button" data-step="${k}" class="${k === s ? 'now' : i <= far ? 'ok' : ''}" aria-label="${n}"${k === s ? ' aria-current="step"' : ''}${i > far || i === 0 || far > 3 || k === s ? ' disabled' : ''}><svg viewBox="0 0 24 24">${d}</svg></button>`).join('');
  if (s === 'party') { view('party'); stop(); party({ P, D, keep, guys, face, head, url, label, play, calm, save, heart: HEART, end: { again: start, home: () => view('home') } }); return; }
  pz.querySelector('.pz-cook').classList.toggle('t', s === 'tops'); view('cook'); panel(); run(); if (s === 'oven') bakeIn();
}
const foot = (txt, hey, side = '') => `<div class="pz-foot">${side}<button class="pz-go${hey ? ' hey' : ''}" type="button" data-act="next"${hey === null ? ' disabled' : ''}>${txt}</button></div>`;
const side = (act, txt) => `<button class="pz-lnk" type="button" data-act="${act}">${txt}</button>`;
function panel() {
  const el = $('pzPanel');
  if (step === 'dough') el.innerHTML = `<h2>Roll the dough</h2><p>Push the rolling pin back and forth, every way, until it’s big and round.</p><div class="pz-fill"><i></i></div>${foot('Next: sauce', null)}`;
  if (step === 'sauce') el.innerHTML = `<h2>Spread the sauce</h2><p>Pick one and rub it all over. You can mix them.</p><div class="pz-pick sauces">${SAUCES.map((s) => `<button type="button" data-sauce="${s.key}" class="${kit.sauce === s.key ? 'on' : ''}" aria-label="${s.name}"><u style="background:${s.light}"></u>${s.name}</button>`).join('')}</div><div class="pz-fill"><i></i></div>${foot('Next: cheese', 0, side('clear', 'Wipe off'))}`;
  if (step === 'cheese') el.innerHTML = `<h2>Sprinkle the cheese</h2><p>Hold down and shake it all over.</p><div class="pz-pick cheeses">${CHEESES.map((c) => `<button type="button" data-cheese="${c.key}" class="${kit.cheese === c.key ? 'on' : ''}"><u style="background:${c.key === 'rainbow' ? `conic-gradient(${c.c.map((x, i) => `${x[1]} ${i * 72}deg ${i * 72 + 72}deg`).join()})` : c.c[0][1]}"></u>${c.name}</button>`).join('')}</div><div class="pz-fill"><i></i></div>${foot('Next: toppings', 0, side('clear', 'Wipe off'))}`;
  if (step === 'tops') {
    const want = guys.filter((g) => D.asks[g.key] && !D.found[g.key]).slice(0, 4);
    el.innerHTML = `<h2>Add toppings</h2>${want.length ? `<div class="pz-asks">They want${want.map((g) => `<span><img src="${head(g.key)}" alt="${esc(g.name)}"><img src="${url[likes(g.key).love]}" alt="${label[likes(g.key).love]}"></span>`).join('')}</div>` : `<p class="pz-how">${how()}</p>`}
      <div class="pz-tabs">${TOPPINGS.map((g, i) => `<button type="button" data-tab="${i}" aria-pressed="${kit.tab === i}" aria-label="${g.name}">${g.short || g.name}</button>`).join('')}</div>
      <div class="pz-pick tops">${tops()}</div>${foot('In the oven!', 0, side('undo', 'Undo'))}`; thumb();
  }
  if (step === 'oven') el.innerHTML = `<h2>Watch it bake</h2><p>Take it out when it’s golden. Don’t let it burn!</p><div class="pz-dial"><div><i></i><i></i><i></i></div><img src="${url.pepperoni}" alt=""><p><span>Doughy</span><span>Golden</span><span>Burnt</span></p></div>${foot('Take it out!', 0)}`;
  bar();
}
const tops = () => TOPPINGS[kit.tab].list.map(([k, n]) => `<button type="button" data-top="${k}" class="${kit.top === k ? 'on' : ''}"><img src="${url[k]}" alt="">${n}</button>`).join('');
const how = () => (SQUEEZE[kit.top] ? 'Hold down and squeeze it all over!' : 'Pick one, then tap the pizza. Or drag it on.');
function thumb() { const t = pz.querySelector('.pz-tabs'), b = t?.querySelector('[aria-pressed=true]'); if (b) { t.style.setProperty('--l', `${b.offsetLeft}px`); t.style.setProperty('--w', `${b.offsetWidth}px`); } }
function bar() { const i = pz.querySelector('.pz-fill i'); if (i) i.style.width = `${Math.round(100 * (step === 'dough' ? rolled(P) : cover(step === 'sauce' ? P.spots : P.cheesy)))}%`; const b = pz.querySelector('[data-act=next]'); if (step === 'sauce' || step === 'cheese') b.classList.toggle('hey', cover(step === 'sauce' ? P.spots : P.cheesy) > 0.97); }
function start() { P = newPie(); full = 0; far = 0; go('dough'); up(); }

// ---------- the counter ----------
const cv = $('pzCv'), g = cv?.getContext('2d'); let W = 0, H = 0, u = 1, cx = 0, cy = 0, raf = 0, last = 0, clock = 0;
const drops = [], puffs = [];   // cheese on its way down; flour, smoke
function fit() { if (!cv.getClientRects().length) return; const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); u = Math.min(W, H) / 724; cx = W / 2; cy = H / 2; dirty = true; thumb(); }
const run = () => { fit(); if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }, stop = () => { cancelAnimationFrame(raf); raf = 0; };
function frame(now) {
  raf = requestAnimationFrame(frame); if (document.hidden) { last = 0; return; }
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; clock += dt; const d = cv.width / W;
  if (step === 'oven') { g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); oven(dt); return; }
  if (P.crust < 1 && flat()) { P.crust = Math.min(1, P.crust + dt * 2.2); dirty = true; }
  if (dirty) { render(P); dirty = false; }
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(d * u, 0, 0, d * u, d * cx, d * cy);
  board(); g.drawImage(P.out.canvas, -S / 2, -S / 2, S, S);
  for (let i = drops.length - 1; i >= 0; i--) { const s = drops[i]; s.up -= dt * (260 + s.v * 420); s.v += dt * 3; if (s.up <= 0) { cheese(P, s.s); drops.splice(i, 1); dirty = true; if (!(P.shreds.length % 12)) bar(); } else drawShred(g, s.s, s.s.y - s.up); }
  dust(dt);
  if (step === 'cheese' && tool?.down) sprinkle(dt);
  const wet = step === 'tops' && SQUEEZE[kit.top]; if (wet && tool?.down) squish(dt);
  const show = !touched && !calm ? { x: Math.sin(clock * 2.2) * 150, y: step === 'dough' ? Math.sin(clock * 1.1) * 30 : Math.cos(clock * 1.5) * 90, a: 0 } : touched ? tool : { x: 0, y: 0, a: 0 };
  if (show && !show.off) ({ dough: pin, sauce: ladle, cheese: shaker, tops: wet && bottle })[step]?.(show, dt);
  const lift = P.tops.find((t) => t.lift); if (lift) drawTop(g, lift.pic, lift.x, lift.y - 8, lift.a, size(lift.key) * 1.12);
}
const ink = (w = 7) => { g.strokeStyle = '#333'; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; };
function board() {
  g.fillStyle = 'rgba(51,51,51,.12)'; g.beginPath(); g.arc(0, 10, 350, 0, TAU); g.fill(); ink(7); g.fillStyle = '#dcae78'; g.beginPath(); g.arc(0, 0, 346, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = '#c8935a'; g.lineWidth = 5; for (const [y, k] of [[-250, 0.55], [-150, 0.8], [-50, 0.9], [60, 0.86], [160, 0.75], [255, 0.5]]) { const h = Math.sqrt(338 ** 2 - y * y) * k; g.beginPath(); g.moveTo(-h, y); g.bezierCurveTo(-h / 3, y - 16, h / 3, y + 16, h, y); g.stroke(); }
  g.strokeStyle = '#f0cc9c'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 334, 3.5, 4.4); g.stroke();
  if (step === 'dough') { g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 60 + (i * 47) % 262; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 4 + (i % 5) * 3, 0, TAU); g.fill(); } }
}
function pin(t) {
  g.save(); g.translate(t.x, t.y); g.rotate(t.a || 0); ink(7); g.fillStyle = 'rgba(51,51,51,.14)'; g.beginPath(); g.roundRect(-44, -228, 104, 470, 34); g.fill();
  for (const s of [-1, 1]) { g.fillStyle = '#8aebc1'; g.beginPath(); g.roundRect(-19, s > 0 ? 212 : -302, 38, 90, 19); g.fill(); g.stroke(); }
  g.fillStyle = '#e8b878'; g.beginPath(); g.roundRect(-46, -232, 92, 464, 26); g.fill(); g.stroke(); g.strokeStyle = '#f7d9ab'; g.lineWidth = 13; g.beginPath(); g.moveTo(-22, -190); g.lineTo(-22, 190); g.stroke(); g.strokeStyle = '#c98f4e'; g.lineWidth = 5; const o = ((t.spin || 0) % 46 + 46) % 46; g.beginPath(); g.moveTo(o - 4, -170); g.lineTo(o - 4, -40); g.moveTo(o - 4, 30); g.lineTo(o - 4, 150); g.stroke(); g.restore();
}
function ladle(t) {
  const c = SAUCES.find((s) => s.key === kit.sauce); g.save(); g.translate(t.x, t.y); ink(7); g.strokeStyle = '#333'; g.lineWidth = 30; g.beginPath(); g.moveTo(40, -44); g.lineTo(168, -214); g.stroke(); g.strokeStyle = '#d7dadd'; g.lineWidth = 16; g.stroke();
  ink(7); g.fillStyle = '#d7dadd'; g.beginPath(); g.ellipse(0, 0, 66, 58, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = c.light; g.beginPath(); g.ellipse(0, 0, 48, 41, 0, 0, TAU); g.fill(); g.strokeStyle = c.dark; g.lineWidth = 6; g.stroke(); g.restore();
}
function shaker(t) {
  const c = CHEESES.find((s) => s.key === kit.cheese); g.save(); g.translate(t.x, t.y - 150 + (t.down && !calm ? Math.sin(clock * 34) * 12 : 0)); g.rotate(0.5); ink(7); g.fillStyle = '#8aebc1'; g.beginPath(); g.roundRect(-52, -124, 104, 132, 20); g.fill(); g.stroke(); g.fillStyle = '#d7dadd'; g.beginPath(); g.moveTo(-58, 0); g.lineTo(58, 0); g.quadraticCurveTo(54, 52, 0, 54); g.quadraticCurveTo(-54, 52, -58, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#333'; for (const [x, y] of [[-26, 18], [0, 22], [26, 18], [-13, 38], [13, 38]]) { g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-34, -96, 68, 62, 12); g.fill(); g.stroke(); c.c.slice(0, 5).forEach((q, i) => { g.strokeStyle = q[1]; g.lineWidth = 11; g.beginPath(); g.moveTo(-18, -84 + i * (c.c.length > 2 ? 9 : 22)); g.lineTo(18, -78 + i * (c.c.length > 2 ? 9 : 22)); g.stroke(); }); g.restore();
}
// the squeeze bottle: tip at the finger, the line comes out in little loops, so holding still piles it up and a quick swipe draws a squiggle
let sq = null, out = 0, full = 0;
function bottle(t, dt) {
  const c = SQUEEZE[kit.top], d = t.down ? 1 : 0; out = calm ? 1 : Math.min(1, out + dt * 3); const away = (1 - out) ** 3;
  g.save(); g.translate(t.x + away * 420, t.y - away * 420); g.rotate(0.62 + (d && !calm ? Math.sin(clock * 30) * 0.02 : 0)); g.scale(1.08, 1.08); ink(7);
  g.fillStyle = c[1]; g.beginPath(); g.moveTo(-7, -4); g.lineTo(-20, -62); g.lineTo(20, -62); g.lineTo(7, -4); g.closePath(); g.fill(); g.stroke();
  const w = 54, s = d * 17; g.beginPath(); g.moveTo(-30, -74); g.bezierCurveTo(-w, -84, -w, -96, -w, -114); g.bezierCurveTo(-w + s, -150, -w + s, -184, -w, -222); g.quadraticCurveTo(-w, -250, -w + 28, -250); g.lineTo(w - 28, -250); g.quadraticCurveTo(w, -250, w, -222); g.bezierCurveTo(w - s, -184, w - s, -150, w, -114); g.bezierCurveTo(w, -96, w, -84, 30, -74); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = c[0]; g.beginPath(); g.roundRect(-36, -82, 72, 24, 9); g.fill(); g.stroke(); g.strokeStyle = c[2]; g.lineWidth = 12; g.beginPath(); g.moveTo(-32 + s * 0.8, -124); g.quadraticCurveTo(-32 + s * 1.3, -168, -32 + s * 0.8, -214); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.moveTo(-8, -140); for (let i = 1; i <= 24; i++) g.lineTo(-8 + Math.sin(i * 0.62) * 13 + 12, -140 - i * 2.9); g.stroke(); g.restore();
}
function squish(dt) {
  if (full > 4000) return; if (!sq) { sq = squirt(kit.top); P.tops.push(sq); }
  // from where the tip was to where it is, a few steps a frame, round and round as it goes
  const x0 = sq.tx ?? tool.x, y0 = sq.ty ?? tool.y, n = Math.max(2, Math.ceil(Math.hypot(tool.x - x0, tool.y - y0) / 9)), a0 = sq.a || 0, a1 = a0 + dt * 15, r = 15 + 7 * Math.sin(clock * 3.1);
  for (let i = 1; i <= n; i++) { const k = i / n, a = a0 + (a1 - a0) * k; if (squeeze(sq, x0 + (tool.x - x0) * k + Math.cos(a) * r, y0 + (tool.y - y0) * k + Math.sin(a) * r)) { full++; dirty = true; } }
  sq.tx = tool.x; sq.ty = tool.y; sq.a = a1; if (clock - heard > 0.085) { heard = clock; play('squirt'); }
}
const capOn = () => { if (sq && !sq.n) P.tops = P.tops.filter((t) => t !== sq); sq = null; };
function dust(dt) { for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t > p.life) { puffs.splice(i, 1); continue; } const k = p.t / p.life; g.globalAlpha = p.a * (1 - k); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * (0.6 + k), 0, TAU); g.fill(); g.globalAlpha = 1; } }
let owed = 0, heard = 0;
function sprinkle(dt) {
  owed += dt * 130; for (; owed >= 1; owed--) { if (P.shreds.length + drops.length >= MOST) return; const a = rnd(0, TAU), r = 74 * Math.sqrt(Math.random()), x = tool.x + Math.cos(a) * r, y = tool.y + Math.sin(a) * r; if (Math.hypot(x, y) < R) drops.push({ s: shred(kit.cheese, x, y), up: 110, v: 0 }); }
  if (clock - heard > 0.07) { heard = clock; play('sprinkle'); }
}

// ---------- fingers ----------
const spot = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - cx) / u, y: (e.clientY - r.top - cy) / u }; };
let grab = null, dist = 0;
// only the board holds the page still; beside it a finger scrolls
cv?.addEventListener('touchstart', (e) => { const p = spot(e.touches[0]); if (step === 'oven' || Math.hypot(p.x, p.y) < 372) e.preventDefault(); }, { passive: false });
cv?.addEventListener('pointerdown', (e) => {
  const p = spot(e); if (step === 'oven') { takeOut(); return; } if (e.pointerType === 'touch' && Math.hypot(p.x, p.y) > 372) return;
  try { cv.setPointerCapture(e.pointerId); } catch {} touched = true; cv.parentNode.classList.add('hold'); tool = { ...p, a: tool?.a || 0, spin: 0, down: true };
  if (step === 'sauce') { sauce(P, kit.sauce, p.x, p.y, p.x + 1, p.y); dirty = true; play('squish'); }
  if (step === 'tops' && !SQUEEZE[kit.top]) { const near = P.tops.filter((t) => !t.runs && Math.hypot(t.x - p.x, t.y - p.y) < size(t.key) * 0.36).pop(); grab = near ? { t: near, x: p.x, y: p.y, dx: near.x - p.x, dy: near.y - p.y } : null; if (!near) put(p); }
});
addEventListener('pointermove', (e) => {
  if (!tool || e.target !== cv && !tool.down) { if (e.target === cv && e.pointerType === 'mouse' && touched) tool = { ...spot(e), a: 0 }; return; }
  const p = spot(e), dx = p.x - tool.x, dy = p.y - tool.y, d = Math.hypot(dx, dy);
  if (!tool.down) { tool.x = p.x; tool.y = p.y; return; }
  if (step === 'dough') {
    // the pin lies across the way it's pushed, turning over a few strokes
    if (d > 2) { let a = Math.atan2(dy, dx) - tool.a; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > Math.PI / 2) a -= Math.sign(a) * Math.PI; tool.a += a * Math.min(0.35, d / 90); tool.spin += dx * Math.cos(tool.a) + dy * Math.sin(tool.a); }
    if (!flat() && Math.hypot(p.x, p.y) < R + 60) {
      if (roll(P, dx, dy)) { play('done'); panel(); const b = pz.querySelector('[data-act=next]'); b.disabled = false; b.classList.add('hey'); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; puffs.push({ x: Math.cos(a) * 300, y: Math.sin(a) * 300, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, r: 24, a: 0.8, c: '#fff', t: 0, life: 0.6 }); } } else bar();
      dirty = true; dist += d; if (dist > 130) { dist = 0; play('roll'); puffs.push({ x: p.x + rnd(-40, 40), y: p.y + rnd(-90, 90), vx: rnd(-40, 40), vy: -40, r: rnd(10, 22), a: 0.7, c: '#fff', t: 0, life: 0.5 }); }
    }
  }
  if (step === 'sauce' && d > 3) { sauce(P, kit.sauce, tool.x, tool.y, p.x, p.y); dirty = true; bar(); dist += d; if (dist > 110) { dist = 0; play('squish'); } }
  if (step === 'tops' && !SQUEEZE[kit.top]) {
    if (grab) { if (grab.t.lift || Math.hypot(p.x - grab.x, p.y - grab.y) > 16) { grab.t.lift = true; grab.t.x = p.x + grab.dx; grab.t.y = p.y + grab.dy; dirty = true; } }
    else { dist += d; if (dist > 84) put(p); }
  }
  tool.x = p.x; tool.y = p.y;
});
const letGo = () => {
  if (!tool?.down) return; tool.down = false; capOn(); cv.parentNode.classList.remove('hold');
  if (grab) { const t = grab.t; if (t.lift) { t.lift = false; P.tops = P.tops.filter((x) => x !== t); if (onPie(t.x, t.y)) { P.tops.push(t); play('plop'); } else play('pop'); } else put({ x: grab.x, y: grab.y }); grab = null; dirty = true; }
};
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
function put(p, k = kit.top) { dist = 0; if (!onPie(p.x, p.y)) return false; if (P.tops.filter((t) => !t.runs).length >= 90) { play('tap'); return false; } P.tops.push(top(k, p.x, p.y)); dirty = true; play(k === 'duck' ? 'duck' : 'plop'); return true; }

// a topping dragged straight off the tray
let lift = null;
pz.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-top]'); if (!b) return; kit.top = b.dataset.top; pz.querySelectorAll('[data-top]').forEach((x) => x.classList.toggle('on', x === b)); play('tap'); tool = null; touched = false; out = 0; const h = pz.querySelector('.pz-how'); if (h) h.textContent = how(); lift = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { b.releasePointerCapture(e.pointerId); } catch {} });
addEventListener('pointermove', (e) => { if (!lift || e.pointerId !== lift.id) return; if (SQUEEZE[kit.top]) { const p = spot(e), on = Math.hypot(p.x, p.y) < R; if (on || tool) { touched = true; if (!tool) tool = { ...p, a: 0 }; tool.x = p.x; tool.y = p.y; if (on) tool.down = true; } return; } if (!lift.el && Math.hypot(e.clientX - lift.x, e.clientY - lift.y) > 9) { lift.el = new Image(); lift.el.src = url[kit.top]; lift.el.className = 'pz-lift'; pz.append(lift.el); } if (lift.el) lift.el.style.transform = `translate(${e.clientX}px,${e.clientY - (e.pointerType === 'mouse' ? 0 : 26)}px)`; });
const drop = (e) => { if (!lift || e.pointerId !== lift.id) return; const el = lift.el; lift = null; if (!el) return; el.remove(); if (e.type === 'pointerup' && step === 'tops') { const p = spot({ clientX: e.clientX, clientY: e.clientY - (e.pointerType === 'mouse' ? 0 : 26) }); if (!put(p)) play('pop'); } };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

// ---------- the oven ----------
let O = null;
function bakeIn() { O = { t: 0, in: 0, out: 0, b: 0, drawn: -1, rung: false }; render(P, 0); play('whoosh'); setTimeout(() => step === 'oven' && fire(true), 500); }
function takeOut() { if (!O || O.in < 1 || O.out) return; O.out = 0.001; fire(false); play('whoosh'); }
function flame(x, y, w, h, i) { const s = calm ? 0 : Math.sin(clock * (7 + i % 3) + i * 1.9), t = h * (1 + 0.16 * s), k = s * w * 0.16; for (const [q, c] of [[1, '#f4862c'], [0.58, '#fbd24a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - w * q / 2, y); g.bezierCurveTo(x - w * q * 0.62, y - t * q * 0.5, x + k - w * 0.1 * q, y - t * q * 0.6, x + k, y - t * q); g.bezierCurveTo(x + k + w * 0.1 * q, y - t * q * 0.55, x + w * q * 0.62, y - t * q * 0.5, x + w * q / 2, y); g.fill(); } }
function oven(dt) {
  const o = O, m = Math.min(W * 1.06, H * 1.24), x = W / 2, floor = H * 0.68, aw = m * 0.4, ah = Math.min(m * 0.5, floor - H * 0.1);
  if (o.in < 1) o.in = Math.min(1, o.in + dt * 1.3); else if (!o.out) { o.b = Math.min(2, o.b + dt / SET.golden * 0.7); if (!o.rung && o.b >= 0.7) { o.rung = true; play('ding'); } } else { o.out += dt * 1.5; if (o.out >= 1) { O = null; done(); return; } }
  if (Math.abs(o.b - o.drawn) > 0.018) { render(P, o.b); o.drawn = o.b; pz.querySelector('.pz-dial')?.style.setProperty('--at', `${Math.min(97, o.b < 0.7 ? o.b / 0.7 * 36 : o.b < 1.3 ? 36 + (o.b - 0.7) / 0.6 * 30 : 66 + (o.b - 1.3) / 0.7 * 34)}%`); pz.querySelector('[data-act=next]')?.classList.toggle('hey', phase(o.b) === 'good'); }
  // bricks
  const bh = Math.max(24, H / 17), bw = bh * 2.3; g.fillStyle = '#b9543f'; g.fillRect(0, 0, W, H); for (let r = 0, y = 0; y < H; r++, y += bh) for (let c = -1, bx = r % 2 ? -bw / 2 : 0; bx < W; c++, bx += bw) { g.fillStyle = ['#d0705a', '#c96450', '#d77d66'][(r * 7 + c * 5 + 14) % 3]; g.beginPath(); g.roundRect(bx + 2, y + 2, bw - 4, bh - 4, 4); g.fill(); }
  const arch = (k) => { g.beginPath(); g.moveTo(x - aw - k, floor + k * 0.2); g.lineTo(x - aw - k, floor - ah + aw * 0.8); g.bezierCurveTo(x - aw - k, floor - ah - k * 1.1, x + aw + k, floor - ah - k * 1.1, x + aw + k, floor - ah + aw * 0.8); g.lineTo(x + aw + k, floor + k * 0.2); g.closePath(); };
  const rim = m * 0.06; arch(rim); g.fillStyle = '#e4e4e4'; g.fill(); g.strokeStyle = '#333'; g.lineWidth = 4; g.stroke(); arch(0); g.fillStyle = '#3b2018'; g.fill(); g.stroke();
  g.save(); arch(0); g.clip(); const gl = g.createRadialGradient(x, floor - ah * 0.3, 10, x, floor - ah * 0.3, aw * 1.3); gl.addColorStop(0, `rgba(255,170,60,${0.75 + (calm ? 0 : 0.08 * Math.sin(clock * 9))})`); gl.addColorStop(1, 'rgba(160,50,20,.1)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) flame(x - aw * 0.84 + aw * 0.28 * i, floor - ah * 0.22, aw * 0.36, ah * (0.34 + 0.13 * ((i * 5) % 3)), i);
  g.fillStyle = '#8d5a44'; g.fillRect(x - aw, floor - ah * 0.24, aw * 2, ah); g.fillStyle = '#a06a52'; g.fillRect(x - aw, floor - ah * 0.24, aw * 2, 5); g.restore();
  // the shelf out front, then the pizza: in on the peel, back out the same way
  g.fillStyle = '#e4e4e4'; g.strokeStyle = '#333'; g.lineWidth = 4; g.beginPath(); g.roundRect(x - aw - rim * 1.7, floor, (aw + rim * 1.7) * 2, Math.max(18, m * 0.05), 8); g.fill(); g.stroke();
  const e = (v) => 1 - (1 - v) ** 3, away = o.out ? e(Math.min(1, o.out)) : 1 - e(o.in), py = floor - ah * 0.07 + away * H * 0.24, k = aw * 0.84 / R * (1 + away * 0.25), flat = 0.4 + away * 0.3;
  const peel = Math.max(away, 0.001); if (peel > 0.01) { g.save(); g.translate(x, py); g.fillStyle = '#dcae78'; g.beginPath(); g.ellipse(0, 6, R * k * 1.12, R * k * 1.12 * flat, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-16, R * k * flat, 32, H, 10); g.fill(); g.stroke(); g.restore(); }
  g.save(); g.translate(x, py); g.scale(k, k * flat); g.drawImage(P.out.canvas, -S / 2, -S / 2, S, S); g.restore();
  if (o.b > 0.25 && !o.out && !calm && Math.random() < dt * (o.b > 1.3 ? 26 : 5)) puffs.push({ x: x + rnd(-aw, aw) * 0.6, y: floor - ah * 0.2, vx: rnd(-14, 14), vy: -rnd(50, 110), r: rnd(12, 24) * (o.b > 1.3 ? 1.6 : 1), a: o.b > 1.3 ? 0.55 : 0.35, c: o.b > 1.3 ? '#4a4a4a' : '#fff', t: 0, life: 1.6 });
  if (o.b > 1.34 && !o.sad) { o.sad = true; play('uhoh'); }
  dust(dt);
}
function done() { render(P); const c = document.createElement('canvas'); c.width = c.height = 220; const q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 220, 220); q.drawImage(P.out.canvas, 0, 0, 220, 220); P.pic = c.toDataURL('image/jpeg', 0.8); P.name = nameFor(P, label); play('done'); go('party'); up(); }
// the finished pizza goes on the kid's own list once the party's over; called again when he renames it
function save() { let p = D.pies.find((x) => x.id === P.id && P.id); if (!p) { P.id = Date.now(); p = { id: P.id, pic: P.pic }; D.pies.unshift(p); D.pies.length = Math.min(D.pies.length, SET.keep); } p.name = P.name; keep(); }

// ---------- buttons ----------
const ACT = {
  mix: () => mixUp(true), hide: () => mixUp(false), shut: () => $('pzPick').close(),
  new: start, on: () => { go(step); up(); }, home: () => { view('home'); up(); }, snd: () => { setOn(!sndOn); $('pzSnd').innerHTML = SND[+sndOn]; if (sndOn && step === 'oven' && O) fire(true); },
  next: () => { if (step === 'oven') takeOut(); else { play('pop'); go(STEPS[at(step) + 1][0]); } },
  clear: () => { if (step === 'sauce') clearSauce(P); else { clearCheese(P); drops.length = 0; } dirty = true; play('whoosh'); bar(); }, undo: () => { const t = P.tops.pop(); if (t) { full -= t.n || 0; dirty = true; play('pop'); } },
};
pz.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.closest('.kd')) return; const d = b.dataset;
  if (d.act) ACT[d.act]?.(); else if (d.fav) picker(d.fav); else if (d.love) picked(d.for, d.love); else if (d.step) go(d.step); else if (d.sauce || d.cheese) { const w = d.sauce ? 'sauce' : 'cheese'; kit[w] = d[w]; pz.querySelectorAll(`[data-${w}]`).forEach((x) => x.classList.toggle('on', x === b)); play('tap'); }
  else if (d.tab) { kit.tab = +d.tab; pz.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', x === b)); pz.querySelector('.pz-pick.tops').innerHTML = tops(); thumb(); play('tap'); }
});
$('pzPick')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) e.target.close(); });
addEventListener('resize', () => { if (pz.dataset.view === 'cook') fit(); });

if (SET.on) {
  loadPics(art); listen(); $('pzSnd').innerHTML = SND[+sndOn]; load(); drawHome();
  onKids(() => { if (key() !== who) { load(); P = null; } if (pz.dataset.view === 'home') drawHome(); });
  // ?demo=party | burnt | raw | end = a made-up pizza, for a look (nothing saved)
  const demo = new URLSearchParams(location.search).get('demo');
  if (demo) { D = { found: { greg: 1, hayden: 1 }, asks: { schilling: 1, coyne: 1 }, pies: [], picks: {} }; who = 'pizza-party:demo'; drawHome(); window.pzDemo = { go, get P() { return P; }, get O() { return O; } };
    P = newPie(); P.rx = P.ry = R; P.crust = 1; for (let y = -230; y <= 230; y += 40) sauce(P, 'red', -Math.sqrt(235 ** 2 - y * y), y, Math.sqrt(235 ** 2 - y * y), y); for (let i = 0; i < 620; i++) { const a = rnd(0, TAU), r = 248 * Math.sqrt(Math.random()); cheese(P, shred('mozz', Math.cos(a) * r, Math.sin(a) * r)); }
    ['pepperoni', 'pierogi', 'fries', 'pickle', 'olive', 'cheesesteak', 'pretzel', 'sock', 'mushroom', 'bacon', 'gummy-worm', 'duck'].forEach((k, i) => { const a = (i + 0.5) * TAU / 12 - Math.PI / 2; P.tops.push(top(k, Math.cos(a) * 196, Math.sin(a) * 196)); if (i % 3 === 0) P.tops.push(top('pepperoni', Math.cos(a + 0.2) * 96, Math.sin(a + 0.2) * 96)); });
    for (const [k, r, a0] of [['ketchup', 150, 0.3], ['mustard', 120, 3.3]]) { const q = squirt(k); for (let i = 0; i < 130; i++) { const a = a0 + i * 0.018; squeeze(q, Math.cos(a) * (r + 46 * Math.sin(i * 0.42)), Math.sin(a) * (r + 46 * Math.sin(i * 0.42))); } P.tops.push(q); }
    Promise.all([new Promise((ok) => setTimeout(ok, 400))]).then(() => { if (['party', 'end', 'burnt', 'raw'].includes(demo)) { P.bake = { burnt: 1.8, raw: 0.2 }[demo] ?? 1; far = 4; step = 'oven'; done(); } else if (at(demo) >= 0) { far = at(demo); go(demo); up(); } }); }
}
