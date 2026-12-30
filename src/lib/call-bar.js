// The call's buttons in the charcoal bar, poker + blackjack: voice and video together (owner, Dec 2026: "I just think those should be easily
// found together"; the camera used to sit in a box of its own under the bar). Not on the call = Join with video | Just voice. On it = mic,
// camera, hang up, each on its own: the mic can be on with the camera off, or the other way round. Join with video turns the mic on too;
// Hang up turns both off. The camera needs a seat (the couch gets voice only). Under them, only when something went wrong: what.
// Voice = poker-voice.js / card-voice.js, video = table-video.js / table-cams.js: two separate connections, so one can fail without the other.
const I = (d) => `<svg class="pk-vi" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const SLASH = '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
const mic = '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const cam = '<rect x="2.5" y="6.5" width="12.5" height="11" rx="3" fill="currentColor"/><path d="M16.8 10.6l3.6-2.3c.5-.3 1.1 0 1.1.6v6.2c0 .6-.6.9-1.1.6l-3.6-2.3z" fill="currentColor"/>';
const HANG = '<path d="M3.5 14.2c4.7-4.3 12.3-4.3 17 0l-1.9 2.6-3.4-1.4-.3-2.3a10 10 0 0 0-5.8 0l-.3 2.3-3.4 1.4z" fill="currentColor"/>';
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// v = the call's state, busy = joining it, c = the camera's (table-cams.js state(); null = no video here)
export function callHtml({ v, busy, cam: c }) {
  const video = !!c?.seat, joined = v.on || c?.on || c?.busy;
  // short = the word on phones, where three sit side by side; the full one is still read out
  const b = (k, icon, text, { cls = '', off = false, short = '', x = '' } = {}) => `<button class="cl-b pk-d ${cls}" data-call="${k}" aria-label="${text}"${off ? ' disabled' : ''}${x}>${I(icon)}<span${short ? ' class="l"' : ''}>${text}</span>${short ? `<span class="s">${short}</span>` : ''}</button>`;
  const live = v.on && !v.muted;
  const btns = !joined ? (busy ? [b('voice', mic, 'Connecting…', { off: true })]
    : [video && b('video', cam, 'Join with video', { short: 'With video' }), b('voice', mic, video ? 'Just voice' : v.lost ? 'Rejoin voice' : 'Join voice')])
    : [v.on ? b('mute', live ? mic : mic + SLASH, live ? 'Mute me' : 'Unmute me', { cls: live ? 'live' : '', x: ` aria-pressed="${!live}" title="Only your own mic. You always hear everyone."` })
      : b('voice', mic + SLASH, busy ? 'Connecting…' : 'Turn mic on', { off: busy, short: busy ? 'Mic…' : 'Mic on' }),
    video && b('cam', c.on ? cam : cam + SLASH, c.on ? 'Stop video' : c.busy ? 'Starting…' : 'Start video', { cls: c.on ? 'live' : '', off: c.busy, short: 'Video', x: ` aria-pressed="${c.on}"` }),
    b('bye', HANG, 'Hang up')];
  const n = btns.filter(Boolean), note = c?.note || (!joined && v.lost ? 'Voice dropped while you were away.' : '');
  return `<div class="pk-vc${joined ? ' on' : ''}"><div class="pk-vrow" style="--n:${n.length}">${n.join('')}</div>${note ? `<span class="cl-n">${esc(note)}</span>` : ''}</div>`;
}
// Hide faces / Show faces: it sits on the On voice box (voice-people.js), only while someone has a camera on
export const facesBtn = (c) => (c && (c.others || c.hide) ? `<button class="cl-lk" data-call="faces" aria-pressed="${c.hide}">${c.hide ? 'Show faces' : 'Hide faces'}</button>` : '');
// voice(k) = the page's own join / mute / leave (join gives back a promise), cam = table-cams.js
export function callTap(k, { voice, cam: c }) {
  if (k === 'voice') return void voice('join');
  // the mic first, then the camera: two questions from the browser, one after the other. No mic = he still gets his camera.
  if (k === 'video') return void Promise.resolve(voice('join')).finally(() => c?.start());
  if (k === 'mute') return void voice('mute');
  if (k === 'cam') return void (c?.state()?.on ? c.stop() : c?.start());
  if (k === 'faces') return void c?.faces();
  if (k === 'bye') { c?.stop(); voice('leave'); }
}
