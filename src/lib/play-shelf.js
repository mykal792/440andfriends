// The Playroom's shelf (src/pages/playroom/shelf.astro): opens the shelf of whoever is playing (playroom-kids.js). Each one is kept on this device,
// localStorage 'play-shelf:<kid id>' (shelf-builder.js, root data-play). Runs before the builder, which reads root.dataset.who and then
// listens for 'sk-who' (open another) and 'sk-clear'.
import { kid, onKids, label } from './playroom-kids.js';
import { sure, owns } from './kid-bar.js';
const root = document.getElementById('sk'), title = document.getElementById('psTitle');
onKids(() => {
  const k = kid(); title.textContent = k.name ? owns(k.name) + ' shelf' : label({ name: '' }) === 'My shelf' ? 'My shelf' : 'New shelf';
  if (root.dataset.who === k.id) return;
  const first = !root.dataset.who; root.dataset.who = k.id;
  if (!first) root.dispatchEvent(new CustomEvent('sk-who', { detail: k.id }));
});
document.getElementById('psClear').onclick = () => sure('Clear it all?', 'Everything comes off the shelf so you can start over.', 'Clear it', () => root.dispatchEvent(new CustomEvent('sk-clear')));
// ask the browser not to clear it to make room (nothing is sent anywhere)
navigator.storage?.persist?.().catch(() => {});
