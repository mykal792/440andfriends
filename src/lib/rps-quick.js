// Opens a Rock Paper Scissors match in its pop-up on ANY page (the bell's notices and
// their Throw button), so you throw and stay where you were. On the RPS page itself it
// uses the page's own pop-up; elsewhere it adds the pop-up's shell and loads rps.js
// in pop-up-only mode (data-quick).
import '../styles/rps.css';

export async function openRps(mid, base) {
  if (!window.S4Rps) {
    if (!document.getElementById('rps')) {
      const d = document.createElement('div');
      d.className = 'rps'; d.id = 'rps'; d.dataset.base = base; d.dataset.quick = '1';
      d.innerHTML = '<div class="ov" id="ov"><div class="sh" id="sh" role="dialog" aria-modal="true"></div></div><div class="toast" id="toast" role="status"></div>';
      document.body.appendChild(d);
    }
    await import('./rps.js');
  }
  return window.S4Rps.open(mid);
}
