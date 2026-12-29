// Poker night RSVPs (owner, Dec 2026; migration 076): one pop-up, used by the home banner and the poker page. I'm in / Can't make it,
// then Add to calendar right there, and who's coming / not coming / hasn't said. It opens by itself once per night on each device
// for anyone who hasn't answered (localStorage `pkrsvp-seen`), from the RSVP buttons, and from the invite link (?rsvp).
// Before 076 has run (or with no night set) data() is null and the pages leave RSVPs out.
import '../styles/poker-rsvp.css';
import { pokerIcs, pokerGoogle } from './poker-ics.js';
import { opened } from './notices.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const SEEN = 'pkrsvp-seen';
// "2026-12-31T20:30:00-05:00" and "...+00:00" are the same night
const same = (a, b) => !!a && !!b && Date.parse(a) === Date.parse(b);

// sb, tid, me = member key, base = site base; night() = { at, game, buyIn, place, link } or null; onChange = redraw the page;
// reload = fetch the table again (the night may have moved); invite() = the text for the group chat; demo = made-up rows, nothing saved
export function pokerRsvp({ sb, tid, me, base, night, onChange, reload, invite, demo }) {
  let D = demo || null, dlg = null, fresh = false, busy = false, err = '', note = '';
  const data = () => { const n = night(); return D && n && same(D.at, n.at) ? D : null; };
  const list = (a) => (data()?.rows || []).filter((r) => (r.answer || null) === a);
  const mine = () => data()?.rows.find((r) => r.key === me)?.answer || null;

  async function load() {
    if (demo) return;
    if (!night()) { D = null; paint(); return; }
    try { const { data: d, error } = await sb.rpc('poker_rsvps', { tid }); if (error) throw error; D = d; } catch (e) { /* keep the last one; none yet = no RSVPs */ }
    paint();
  }
  async function answer(a) {
    if (busy || mine() === a) return;
    const d = data(), row = d?.rows.find((r) => r.key === me); if (!row) return;
    const was = row.answer; busy = true; err = ''; row.answer = a; paint(); onChange();      // shows at once, goes back if it didn't save
    if (!demo) {
      let e = null;
      try { ({ error: e } = await sb.rpc('poker_rsvp', { tid, p_at: d.at, p_answer: a })); } catch (x) { e = x; }
      if (e) { row.answer = was; err = (e.message || 'That didn\'t save. Try again.').replace(/^.*?ERROR:\s*/, ''); await reload(); }
      else { opened({ poker: true }); await load(); }
    }
    busy = false; paint(); onChange();
  }

  const people = (label, rows, cls) => rows.length ? `<div class="prv-g ${cls}"><h4><span>${label}</span><b>${rows.length}</b></h4><ul>${rows.map((r) =>
    `<li><img src="${base}/avatars/${esc(r.key)}.svg" alt="" onerror="this.style.visibility='hidden'"><span>${esc(cap(r.name || r.key))}</span></li>`).join('')}</ul></div>` : '';
  function html() {
    const n = night(), d = data(), a = mine(), at = new Date(n.at);
    const by = d.rows.find((r) => r.key === d.by);
    const day = at.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const share = !!navigator.share && matchMedia('(pointer:coarse)').matches;
    return `<button class="prv-x" data-r="x" aria-label="Close">${X}</button>
      <h3 id="prvT">${fresh ? 'Poker night is set' : a === 'in' ? "You're in" : 'Poker night'}</h3>
      <p class="prv-when"><b>${esc(day)}</b><b>${esc(time)}</b></p>
      <p class="prv-sub">${esc(n.game)} · ${esc(n.buyIn)} buy-in${by && !fresh ? ` · set by ${esc(by.key === me ? 'you' : cap(by.name || by.key))}` : ''}</p>
      <div class="prv-ans" role="group" aria-label="Are you coming?"><button data-r="in" class="${a === 'in' ? 'on' : ''}" aria-pressed="${a === 'in'}">I'm in</button><button data-r="out" class="${a === 'out' ? 'on no' : ''}" aria-pressed="${a === 'out'}">Can't make it</button></div>
      ${err ? `<p class="prv-err" role="alert">${esc(err)}</p>` : ''}
      ${a === 'in' ? `<div class="prv-cal"><b>${CAL}Add it to your calendar</b>
        <div><button data-r="ics">Apple / Outlook</button><a href="${esc(pokerGoogle(n))}" target="_blank" rel="noopener">Google</a></div></div>` : ''}
      ${fresh && invite ? `<div class="prv-cal inv"><b>Tell the guys</b><div>${share ? '<button data-r="share">Text the invite</button>' : ''}<button data-r="copy">${note || 'Copy the invite'}</button></div></div>` : ''}
      <div class="prv-who">${people('Coming', list('in'), 'in')}${people("Can't make it", list('out'), 'out')}${people('No answer yet', list(null), 'q')}</div>`;
  }
  function paint() {
    if (!dlg?.open) return;
    if (!data()) { close(); return; }
    const h = html(); if (dlg.dataset.h === h) return;
    const f = dlg.contains(document.activeElement) ? document.activeElement.dataset.r : null, top = dlg.scrollTop;
    dlg.innerHTML = h; dlg.dataset.h = h; dlg.scrollTop = top;
    if (f) dlg.querySelector(`[data-r="${f}"]`)?.focus({ preventScroll: true });
  }
  const close = () => dlg?.close();
  function open(o = {}) {
    if (!data() || dlg?.open) return;
    fresh = !!o.fresh; err = ''; note = '';
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'prv'; dlg.setAttribute('aria-labelledby', 'prvT');
      document.body.appendChild(dlg);                       // on <body>: the home page zooms its own column on phones
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); return; }
        const k = e.target.closest('[data-r]')?.dataset.r; if (!k) return;
        if (k === 'x') close();
        else if (k === 'in' || k === 'out') answer(k);
        else if (k === 'ics') pokerIcs(night());
        else if (k === 'share') navigator.share({ text: invite() }).catch(() => {});
        else if (k === 'copy') (navigator.clipboard?.writeText(invite()) || Promise.reject()).then(() => { note = 'Copied'; paint(); setTimeout(() => { note = ''; paint(); }, 2000); }, () => { err = 'Copying is blocked here. Use Invite on the poker page.'; paint(); });
      });
    }
    seen();
    dlg.dataset.h = ''; dlg.showModal(); paint();
    dlg.focus({ preventScroll: true });
  }
  const seen = () => { try { localStorage.setItem(SEEN, String(Date.parse(night().at))); } catch (e) {} };
  // by itself: once per night on this device, only if he hasn't said and it hasn't started
  function pop() {
    const n = night(); if (!data() || !data().rows.some((r) => r.key === me) || mine() || Date.parse(n.at) < Date.now() || document.querySelector('dialog[open]')) return;
    try { if (localStorage.getItem(SEEN) === String(Date.parse(n.at))) return; } catch (e) { return; }
    open();
  }
  const counts = () => { const i = list('in').length, o = list('out').length, q = list(null).length; return [i && `${i} in`, o && `${o} out`, q && `${q} no answer`].filter(Boolean).join(' · '); };
  return { load, data, mine, list, open, pop, counts };
}

// made-up answers for the demos
export const demoRsvps = (at, me = null) => ({ at, by: 'schilling', rows: [
  ['schilling', 'in'], ['coyne', 'in'], ['hayden', 'in'], ['greg', 'in'], ['scotty', 'in'], ['graham', 'out'], ['anthony', 'out'],
  ['gangus'], ['garrett'], ['scarpitti'], ['cam'], ['chipper'],
].map(([key, a]) => ({ key, name: key, answer: key === me ? null : a || null })) });
