// The Fridge's page (/playroom/fridge/): the pictures under their magnets, one big when tapped, Take it down for whoever hung it (or the commish).
import { hung, takeDown, whoami } from './playroom-fridge.js';
const $ = (id) => document.getElementById(id), B = $('fr').dataset.base, EACH = 4, N = EACH * 2, MAG = ['#ed402e', '#0c9bd7', '#f6c835', '#2eb57b', '#a55cec', '#f4862c'];
let L = [], me = null, cur = 0, sure = false, pg = 0, end = false;     // pg = which two fridges' worth is up
const say = (t, html) => { if (html) $('frSay').innerHTML = html; else $('frSay').textContent = t; };   // html = our own words only
const day = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(d).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
const num = (id) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);   // the same tilt + magnet for a picture every time
const dad = (k) => { const n = String((window.S4_PROFILE_NAMES || {})[k] || '').toLowerCase().replace(/^./, (c) => c.toUpperCase()); return n && n + (/s$/i.test(n) ? "'" : "'s"); };
function draw() {
  // the newest four on the white fridge, the next four on the yellow one
  const from = pg * N, up = L.slice(from, from + N).map((p, j) => {
    const i = from + j;
    const b = document.createElement('button'), m = document.createElement('i'), g = new Image(), t = document.createElement('b'), n = num(p.id);
    b.type = 'button'; b.className = 'fr-p'; b.style.setProperty('--r', (n % 9 - 4) * .8 + 'deg'); b.style.setProperty('--m', MAG[n % 6]); b.style.setProperty('--w', p.w / p.h);
    g.src = p.src; g.width = p.w; g.height = p.h; g.alt = ''; t.textContent = p.kid; b.setAttribute('aria-label', `${p.kid}'s picture`); b.append(m, g, t); b.onclick = () => big(i); return b;
  });
  document.querySelectorAll('.fr-up').forEach((d, f) => d.replaceChildren(...up.slice(f * EACH, f * EACH + EACH)));
  $('frNew').hidden = !pg; $('frMore').hidden = end && L.length <= from + N;
}
function big(i) {
  cur = i; sure = false; const p = L[i], d = $('frBig'); $('fr-n').textContent = p.kid; d.querySelector('.pd-show').src = p.src; d.querySelector('.pd-show').alt = `${p.kid}'s picture`;
  $('frWho').textContent = [dad(p.member) && `${dad(p.member)} kid`, day(p.at)].filter(Boolean).join(' · '); $('frPrev').disabled = !i; $('frNext').disabled = i === L.length - 1;
  $('frOff').hidden = !(me && (me.key === p.member || me.is_commish)); $('frOff').textContent = 'Take it down'; $('frOff').disabled = false;
  if (!d.open) d.showModal();
}
$('frPrev').onclick = () => cur && big(cur - 1); $('frNext').onclick = () => cur < L.length - 1 && big(cur + 1);
$('frBig').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') $('frPrev').click(); if (e.key === 'ArrowRight') $('frNext').click(); });
$('frBig').addEventListener('click', (e) => { if (e.target === $('frBig') || e.target.closest('[data-x]')) $('frBig').close(); });
$('frOff').onclick = async () => {
  const b = $('frOff'); if (!sure) { sure = true; b.textContent = 'Tap again to take it down for everyone'; return; }
  b.disabled = true; try { const p = L[cur]; await takeDown(p.id); L = L.filter((x) => x !== p); $('frBig').close(); if (pg && L.length <= pg * N) pg--; await fill(); draw(); empty(); } catch { b.disabled = false; sure = false; b.textContent = "That didn't work. Try again"; }
};
const empty = () => say('', L.length ? '' : `Nothing up yet. <a href="${B}/playroom/draw/">Make a picture</a>, then tap Done to hang it here.`);
// enough loaded for the page that's up, and one more to know if there are older ones
async function fill() { while (!end && L.length <= (pg + 1) * N) { const l = await hung(L.length, N + 1); end = l.length <= N; L = [...L, ...l.filter((x) => !L.some((y) => y.id === x.id))]; } }
async function turn(to) {
  const was = pg; pg = to; $('frMore').disabled = true;
  try { await fill(); draw(); empty(); go(0); } catch { pg = was; if (!L.length) say("The Fridge won't open right now. Try again in a minute."); }
  $('frMore').disabled = false;
}
$('frMore').onclick = () => turn(pg + 1); $('frNew').onclick = () => turn(pg - 1);
// panning between the two
const W = $('frPan'), spot = (i) => { const f = W.children[i]; return f.offsetLeft - (W.clientWidth - f.offsetWidth) / 2; };
const go = (i) => W.scrollTo({ left: spot(i), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
const seen = () => { const y = W.scrollLeft > spot(1) / 2; $('frL').hidden = !y; $('frR').hidden = y; };
W.addEventListener('scroll', seen, { passive: true }); $('frL').onclick = () => go(0); $('frR').onclick = () => go(1);
(async () => { me = await whoami(); if (!me) { say('', `Only the league can see the kids' pictures. <a href="${B}/login/?next=${encodeURIComponent(location.pathname)}">Log in</a>`); return; } turn(0); })();
