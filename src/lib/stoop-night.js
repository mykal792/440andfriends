// The Stoop follows the sun (owner, Dec 2026: "night mode when it's after sunset ... day mode during the day"). The sun itself + the first look are worked out in
// the page before the picture loads (ydSun / ydSky in src/pages/stoop.astro), this only keeps it going while the page is open: once a minute, and when you come back to it.
// Off = STOOP.night in league.js. A new picture: scripts/stoop-night.py after scripts/stoop-house.cjs.
if (window.ydSky) {
  setInterval(() => { if (!document.hidden) window.ydSky(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) window.ydSky(); });
}
