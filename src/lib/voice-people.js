// Everyone on the Card Table voice call, and who's muted (owner, Dec 2026: the names ran out into "..." and nobody knew Coyne had
// muted himself). Used by the poker and blackjack pages: a tile per person (never cut off: they wrap to more rows), then the people in
// the room who aren't on voice, so you know who can't hear you. Talking = a mint ring, laid on by talkPeople() without a redraw.
// Styles: voice-people.css.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
const icon = (off) => `<svg viewBox="0 0 24 24" aria-hidden="true">${MIC}${off ? '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>' : ''}</svg>`;

// extra = a button at the right of the title (Hide faces, call-bar.js). v = the call's state (poker-voice.js); room = keys at the table / on the couch; name(k), face(k) = the page's own
export function peopleHtml(v, { me, room = [], name, face, extra = '' }) {
  const on = Object.keys(v.people).sort((a, b) => (b === me) - (a === me) || name(a).localeCompare(name(b)));
  if (!on.length) return extra ? `<div class="vp"><h3 class="vp-h">Video${extra}</h3></div>` : '';
  const tiles = on.map((k) => {
    const p = v.people[k], st = p.deaf ? ['deaf', 'No sound'] : p.muted ? ['mute', 'Muted'] : p.ok === false ? ['wait', 'Joining'] : ['live', 'Mic on'];
    return `<li class="vp-p ${st[0]}" data-k="${esc(k)}"><span class="vp-f">${face(k)}</span><span class="vp-n"><b>${k === me ? 'You' : esc(name(k))}</b><i>${icon(p.muted)}${st[1]}</i></span></li>`;
  }).join('');
  const off = [...new Set(room)].filter((k) => !v.people[k]).sort((a, b) => (b === me) - (a === me) || name(a).localeCompare(name(b)));
  // even rows (never 7 + 1): columns for a wide, middle and phone box
  const cols = (max) => Math.ceil(on.length / Math.ceil(on.length / max));
  // his browser stopped playing the others (poker-voice.js hear): any tap brings them back
  const hush = v.deaf ? '<button class="vp-hush" type="button"><b>You can\'t hear anyone</b><span>Your browser stopped the sound. Tap here to bring it back.</span></button>' : '';
  return `${hush}<div class="vp" style="--c:${cols(6)};--cm:${cols(5)};--cs:${cols(3)}"><h3 class="vp-h">On voice <b>${on.length}</b>${extra}</h3><ul class="vp-l">${tiles}</ul>${off.length ? `<p class="vp-o"><b>Not on voice:</b> ${off.map((k) => (k === me ? 'you' : esc(name(k)))).join(', ')}</p>` : ''}</div>`;
}
export function talkPeople(el, v) {
  el?.querySelectorAll('.vp-p').forEach((li) => { const p = v.people[li.dataset.k]; li.classList.toggle('vt', !!p?.talk && !p.muted); });
}
