// Split-flap countdown (the owner's kickoff clock design, Dec 2026): one fixed-width card per digit so nothing shifts
// as it ticks; a digit change folds the top half down and the new bottom half up. Days get as many cards as they need
// (259 days = 3 cards). Used by the Draft Weekend page; meant for the home page's kickoff / draft countdowns too.
// Styles: src/styles/flip-clock.css (class prefix fc-). Size it with --cw (card width) on the .fc element.
const UNITS = [['d', 'Days'], ['h', 'Hours'], ['m', 'Minutes'], ['s', 'Seconds']];
const FOLD_MS = 560;
const cardHtml = (v) => `<div class="fc-card" data-v="${v}"><div class="fc-half up"><span>${v}</span></div><div class="fc-half dn"><span>${v}</span></div><div class="fc-half up fold"><span>${v}</span></div><div class="fc-half dn fold"><span>${v}</span></div></div>`;

// the clock's markup (drawn once); parts() fills it in
export function clockHtml(vals = { d: '0', h: '00', m: '00', s: '00' }) {
  return `<div class="fc" role="timer" aria-live="off">${UNITS.map(([u, t], i) => `${i ? '<span class="fc-sep" aria-hidden="true">:</span>' : ''}<div class="fc-group"><div class="fc-cards" data-u="${u}">${[...vals[u]].map(cardHtml).join('')}</div><div class="fc-cap">${t}</div></div>`).join('')}</div>`;
}
export function parts(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { d: String(Math.floor(t / 86400)).padStart(2, '0'), h: String(Math.floor(t / 3600) % 24).padStart(2, '0'), m: String(Math.floor(t / 60) % 60).padStart(2, '0'), s: String(t % 60).padStart(2, '0') };
}
function flip(card, val) {
  if (card.dataset.v === val) return;
  const old = card.dataset.v;
  const [up, dn, fUp, fDn] = card.querySelectorAll('span');
  fUp.textContent = old; fDn.textContent = val; up.textContent = val; dn.textContent = old;
  card.dataset.v = val;
  card.classList.remove('go'); void card.offsetWidth; card.classList.add('go');
  clearTimeout(card._t);
  card._t = setTimeout(() => { dn.textContent = val; card.classList.remove('go'); }, FOLD_MS);
}
// set the clock to ms left; cards flip where a digit changed
export function setClock(fc, ms) {
  const v = parts(ms);
  for (const row of fc.querySelectorAll('.fc-cards')) {
    const s = v[row.dataset.u];
    if (row.children.length !== s.length) row.innerHTML = [...s].map(cardHtml).join('');
    [...row.children].forEach((c, i) => flip(c, s[i]));
  }
}
