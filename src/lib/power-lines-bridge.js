// Home page: the standings widget's own Power Lines card is hidden and the site's shared Power Lines
// (src/components/PowerLines.astro, dark) sits under its table instead (owner, Dec 2026: the same look and
// play as the Standings page). standings-and-power-lines.html (440-data) is shared with the Wix site, so the
// table is hooked to the new lines here at build time (Widget `replaceJs`): the football rewinds the table
// and tracing a team fades the others' rows, as the widget's own lines did. If an anchor ever misses, the
// build warns (src/components/Widget.astro) and the table just stays on the latest week.
export const BRIDGE_JS = [
  ["els.play.addEventListener('click', togglePlay);", `els.play.addEventListener('click', togglePlay);
  document.addEventListener('s4-pl-week', e => {
    if (!TL.length || !state.data) return;
    const i = e.detail.now ? LAST : TL.findIndex(s => s.w === e.detail.week);
    if (i < 0 || i === state.idx) return;
    state.idx = state.cur = state.target = i;
    updateTable();
  });
  document.addEventListener('s4-pl-sel', e => {
    state.sel = new Set(e.detail.keys);
    syncSel();
  });`],
  // the table's Catch up button brings the lines back to now too
  ["if (catchup) catchup.addEventListener('click', () => goTo(LAST));",
   "if (catchup) catchup.addEventListener('click', () => { goTo(LAST); document.dispatchEvent(new CustomEvent('s4-pl-goto', { detail: { now: true } })); });"],
];
