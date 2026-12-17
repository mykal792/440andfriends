// Home Power Lines: Play glides through the season in one steady motion (owner, Dec 2026: no stop at
// every week). standings-and-power-lines.html (440-data) is shared with the Wix site, so the change is
// laid over the widget's code here at build time (Widget `replaceJs`). If an anchor ever misses, the
// build warns (src/components/Widget.astro) and the old week-by-week play simply stays.
// The Standings page's own lines do the same in standings/[...view].astro (keep the two in step).

// The curve's own t runs quicker near the weeks than between them; evenT finds the t whose x is u of
// the way across (handles h of the gap), so the faces move at one speed and sit on the week line.
const EVEN_T = `function evenT(u, h){
  if (u <= 0) return 0; if (u >= 1) return 1;
  let t = u;
  for (let j = 0; j < 5; j++){
    const m = 1 - t, bx = 3*m*m*t*h + 3*m*t*t*(1 - h) + t*t*t;
    const dx = 3*(m*m*h + 2*m*t*(1 - 2*h) + t*t*h);
    t = Math.min(1, Math.max(0, t - (bx - u) / dx));
  }
  return t;
}
function cubicAt(p0, p1, t){`;

const PLAY = `const PLAY_MS = 850;
function togglePlay(){
  state.playing = !state.playing;
  els.play.innerHTML = state.playing
    ? \`<svg viewBox="0 0 12 12"><path d="M2 1h3v10H2zM7 1h3v10H7z"/></svg>\`
    : \`<svg viewBox="0 0 12 12"><path d="M2 1l8 5-8 5z"/></svg>\`;
  els.play.setAttribute('aria-label', state.playing ? 'Pause' : 'Play the season');
  clearInterval(timer); clearTimeout(timer); cancelAnimationFrame(timer); timer = null;
  if (!state.playing){ goTo(Math.min(LAST, Math.ceil(state.cur - 0.001))); return; }
  if (state.cur >= LAST - 0.001) goTo(0, true);
  if (reduced()){
    timer = setInterval(() => {
      if (state.target >= LAST){ togglePlay(); return; }
      goTo(state.target + 1);
    }, PLAY_MS);
    return;
  }
  if (raf){ cancelAnimationFrame(raf); raf = null; }
  let last = performance.now();
  const step = now => {
    if (!state.playing) return;
    const dt = Math.min(64, now - last); last = now;
    state.cur = Math.min(LAST, state.cur + dt / PLAY_MS);
    state.target = state.cur;
    const i = Math.round(state.cur);
    els.range.value = i;
    if (i !== state.idx){ state.idx = i; updateTable(); syncActions(); }
    frame(state.cur);
    if (state.cur >= LAST){ timer = null; togglePlay(); return; }
    timer = requestAnimationFrame(step);
  };
  timer = requestAnimationFrame(step);
}`;

const OLD_PLAY = `function togglePlay(){
  state.playing = !state.playing;
  els.play.innerHTML = state.playing
    ? \`<svg viewBox="0 0 12 12"><path d="M2 1h3v10H2zM7 1h3v10H7z"/></svg>\`
    : \`<svg viewBox="0 0 12 12"><path d="M2 1l8 5-8 5z"/></svg>\`;
  els.play.setAttribute('aria-label', state.playing ? 'Pause' : 'Play the season');
  clearInterval(timer);
  if (!state.playing) return;
  if (state.target >= LAST) goTo(0, true);
  timer = setInterval(() => {
    if (state.target >= LAST){ togglePlay(); return; }
    goTo(state.target + 1);
  }, 850);
}`;

export const PLAY_JS = [
  ['function cubicAt(p0, p1, t){', EVEN_T],
  ['cubicAt(p0, p1, Math.max(0, Math.min(1, t)))', 'cubicAt(p0, p1, evenT(Math.max(0, Math.min(1, t)), COL * 0.42 / (p1.x - p0.x)))'],
  [OLD_PLAY, PLAY],
  // dragging the football stops play
  ["els.range.addEventListener('input', e => goTo(+e.target.value));", "els.range.addEventListener('input', e => { if (state.playing) togglePlay(); goTo(+e.target.value); });"],
  // the football rides along with the lines instead of jumping a week at a time
  ["els.track.style.setProperty('--p', LAST > 0 ? i / LAST : 0);", "els.track.style.setProperty('--p', LAST > 0 ? cur / LAST : 0);"],
];
