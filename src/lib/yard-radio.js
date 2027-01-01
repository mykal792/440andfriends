// The yard's radio (owner, Dec 2026: late 90s / early 2000s rock and rap, sound only, nothing he has to upload). Real internet radio stations,
// each one a plain sound address played in an <audio> element, so everyone on a station hears the same song at about the same time.
// Stations = YARD_RADIO in league.js. A station that doesn't answer = its `next` address, then "can't get a signal".
// What's playing: the station's own page of it (`now`, AzuraCast or laut.fm) or the titles sent along with the sound (`title`, "ICY").
// Used by The Stoop, and by washers + beer pong through yard-boom.js (owner, Jan 2027). One radio can be drawn in more than one place, other frames too: r.mount(el, state) draws it there as well,
// state(on) is told every time it changes; it returns what takes it away again. Opened over the Stoop, a game shows the Stoop's own radio that way, so there's never two playing.
// Another page puts one up the same way:
//   const r = yardRadio({ el, stations, canPick: () => true, onPick: (key) => {}, onChange: () => {} });
//   r.tune(key) = somebody else changed the station, r.on() = am I listening, r.key() = the station, r.open() = open the box, r.off() = stop
//   one radio for everybody (The Stoop): r.join() = somebody else has it on, start mine (r.asking() = the browser wants a tap first, the box shows it),
//   r.ready() inside a tap = lets a later join() start by itself on an iPhone, onUser(on) = he turned it on / off himself, again() = true when a pause came from the call starting or ending (carry on), r.duck(true) = somebody's talking, turn it down
import { patchHtml } from './patch.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);     // an iPhone won't let a page set the volume
const TRI = '<svg class="yd-tri" viewBox="0 0 12 10" aria-hidden="true"><path d="M2 2h8L6 8z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

// "117 - Lit - My Own Worst Enemy (2019 Remaster)" -> [artist, title]
export function songOf(t) {
  const s = String(t || '').replace(/^\d{2,3} - /, '').replace(/\s*[([][^)\]]*(remaster|version|edit|clean|explicit|video|audio|album)[^)\]]*[)\]]/gi, '').replace(/ {2,}/g, ' ').trim(), i = s.indexOf(' - ');
  if (/station will continue|after this break|^181\.fm/i.test(s)) return null;      // an ad break, not a song
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 3).trim()] : null;
}
// the first title in the sound itself: read up to it, then hang up
async function title(url) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch(url, { headers: { 'Icy-MetaData': '1' }, signal: stop.signal, credentials: 'omit' }), every = +r.headers.get('icy-metaint'); if (!r.ok || !every) return null;
    const rd = r.body.getReader(); let b = new Uint8Array(0);
    for (;;) {
      const { value, done } = await rd.read(); if (done) return null;
      const n = new Uint8Array(b.length + value.length); n.set(b); n.set(value, b.length); b = n;
      if (b.length > every && b.length > every + b[every] * 16) return songOf(/StreamTitle='(.*?)';/.exec(new TextDecoder().decode(b.slice(every + 1, every + 1 + b[every] * 16)))?.[1]);
    }
  } catch (e) { return null; } finally { clearTimeout(t); stop.abort(); }
}
async function playing(s, alt) {
  if (alt) return title(s.next);
  if (!s.now) return title(s.url);
  try { const r = await fetch(s.now, { cache: 'no-store' }), d = await r.json(), g = d.now_playing?.song;
    if (d.artist?.name) return songOf(`${d.artist.name} - ${String(d.title).replace(/\s*[([]?\b(ft|feat)\b.*$/i, '')}`);      // laut.fm
    return songOf(g?.text) || (g?.title ? [g.artist, g.title] : null); } catch (e) { return null; }
}

export function yardRadio({ el, stations, canPick = () => true, why = () => '', onPick, onChange, onUser, again = () => false, still = null, alone = false }) {
  const mem = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  let LOW = 1, lowT = 0, ASK = false, KEY = stations[0].key, ALT = false, ON = false, A = null, SAY = '', BAD = false, NOW = {}, n = 0, waitT = 0, nowT = 0;
  let VOL = Math.min(100, Math.max(0, +(mem.get('yr-vol') ?? 40)));
  const st = () => stations.find((s) => s.key === KEY) || stations[0];
  const home = { el, open: false }, views = [home], open = () => views.some((v) => v.open); el.classList.add('yr');

  const draw = () => views.forEach(paint);
  function paint({ el, open: OPEN, state }) {
    const s = st(), g = NOW[s.key]; state?.(ON && !BAD);
    el.classList.toggle('on', ON); el.classList.toggle('ask', ASK);
    patchHtml(el, `<button class="yd-strip" data-r="open" aria-expanded="${OPEN}"><span class="yr-l"><b>${ASK ? 'Tap to hear the radio' : ON || OPEN ? 'Radio' : 'Turn on the radio'}</b><em>${esc(ON && g ? `${g[0]}, ${g[1]}` : s.name)}</em></span>${TRI}</button>
      ${OPEN ? `<div class="yr-body">
        <div class="yr-sts" role="group" aria-label="Stations">${stations.map((x) => `<button data-r="st" data-k="${x.key}" class="${x.key === KEY ? 'on' : ''}" aria-pressed="${x.key === KEY}"${canPick() ? '' : ' disabled'}><b>${esc(x.name)}</b><span>${esc(x.about)}</span></button>`).join('')}</div>
        ${canPick() ? '' : `<p class="yr-why">${esc(why())}</p>`}
        <p class="yr-now">${SAY ? `<b>${esc(SAY)}</b>` : g ? `<b>${esc(g[1])}</b><span>${esc(g[0])}</span>` : `<b>${esc(s.name)}</b><span>${esc(s.about)}</span>`}</p>
        <div class="yr-ctl">${ON && !IOS ? `<label class="yr-vol"><span>Volume</span><input type="range" min="0" max="100" value="${VOL}" style="--v:${VOL}%" aria-label="Radio volume"></label>` : ''}<button class="yd-b${ON ? '' : ' mint'}" data-r="${ON ? 'off' : 'on'}">${ON ? (alone ? 'Turn it off' : 'Turn mine off') : 'Turn it on'}</button></div>
        <p class="yr-why">${ON && ALT ? `${esc(s.name)} is off the air, so this is the closest thing on.` : `Free internet radio from <a href="${esc(s.site)}" target="_blank" rel="noopener">${esc(s.by)}</a>. It's their show, so an ad can sneak in.`}</p>
      </div>` : ''}`);
  }
  async function what() {
    clearTimeout(nowT); const s = st();
    if ((ON || open()) && !document.hidden && !still) { const alt = ON && ALT, g = await playing(s, alt); if (alt !== (ON && ALT)) return void what(); if (g) NOW[s.key] = g; else delete NOW[s.key]; if (s === st()) draw(); }
    clearTimeout(nowT); nowT = setTimeout(what, 30000);
  }
  // live sound: always from now, never from where it stopped
  function play(alt) {
    ALT = !!alt; const me = ++n, s = st(), url = alt ? s.next : s.url; BAD = false; SAY = 'Tuning in…'; clearTimeout(waitT);
    A ||= new Audio(); A.preload = 'none'; A.src = url; A.volume = VOL / 100 * LOW;
    const lost = () => { if (me !== n) return; if (!alt && s.next) return play(true); n++; BAD = true; SAY = 'Can\'t get a signal. Try another station.'; clearTimeout(waitT); try { A.pause(); A.removeAttribute('src'); } catch (e) {} draw(); };
    A.onplaying = () => { if (me === n) { clearTimeout(waitT); SAY = ''; draw(); } };
    A.onerror = A.onended = lost; A.onwaiting = () => { if (me === n) { clearTimeout(waitT); waitT = setTimeout(lost, 15000); } };
    // the phone's own pause (a call, the lock screen): that's off
    A.onpause = () => { if (me === n && ON && !A.ended && !A.error) setTimeout(() => { if (me === n && ON && A.paused) { if (again()) A.play().catch(() => off()); else { onUser?.(false); off(); } } }, 400); };
    waitT = setTimeout(lost, 15000);
    A.play().catch((e) => { if (me !== n || e?.name === 'AbortError') return; if (e?.name === 'NotAllowedError') { off(true); ASK = true; draw(); } else lost(); });
    draw(); what();
  }
  function on(mine = true, v = home) {
    ASK = false; if (mine) onUser?.(true); else if (window.S4Song?.state?.()?.playing) { ASK = true; draw(); return; }      // his song goes on: his call
    if (window.S4Song?.state?.()?.playing) window.S4Song.close();       // one thing playing at a time
    ON = true; if (mine && v) v.open = true; play(); onChange?.();
  }
  function off(still) {
    if (ASK) { ASK = false; draw(); }
    if (!ON) return; ON = false; SAY = ''; n++; clearTimeout(waitT);
    try { A.pause(); A.removeAttribute('src'); A.load(); } catch (e) {}
    draw(); if (!still) onChange?.(); else setTimeout(() => onChange?.());
  }
  // turned down while somebody talks, back up a moment after (not on an iPhone: a page can't set the volume there)
  let duckT = 0;
  function duck(v) {
    if (IOS || !A) return; const to = v ? .35 : 1; if (to === duckT) return; duckT = to; clearInterval(lowT);
    const go = () => { clearInterval(lowT); lowT = setInterval(() => { LOW += Math.sign(to - LOW) * Math.min(.08, Math.abs(to - LOW)); A.volume = VOL / 100 * LOW; if (LOW === to) clearInterval(lowT); }, 40); };
    if (v) go(); else lowT = setInterval(go, 900);
  }
  function tune(k) { if (k === KEY || !stations.some((s) => s.key === k)) return; KEY = k; SAY = ''; if (ON) play(); else { draw(); what(); } }

  function wire(v) {
  v.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]'); if (!b) return; e.stopPropagation(); const r = b.dataset.r;
    if (r === 'open' && ASK) on(true, v); else if (r === 'open') { v.open = !v.open; draw(); what(); } else if (r === 'on') on(true, v); else if (r === 'off') { onUser?.(false); off(); }
    else if (r === 'st' && canPick()) { const same = b.dataset.k === KEY; if (same && ON && !BAD) return; if (!same) { KEY = b.dataset.k; onPick?.(KEY); } if (ON) play(); else on(true, v); }
  });
  v.el.addEventListener('input', (e) => { if (e.target.type !== 'range') return; VOL = +e.target.value; e.target.style.setProperty('--v', `${VOL}%`); mem.set('yr-vol', VOL); if (A) A.volume = VOL / 100 * LOW; });
  }
  wire(home);
  function mount(el, state) { const v = { el, open: false, state }; el.classList.add('yr'); views.push(v); wire(v); paint(v); return () => { const i = views.indexOf(v); if (i > 0) views.splice(i, 1); }; }
  // a team song, the 440 radio or the podcast takes over
  const song = window.S4Song?.on?.((s) => { if (s?.playing && ON) { onUser?.(false); off(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (ON || open())) what(); });
  if (still) { ON = home.open = true; NOW = still; }        // the demo: how it looks while it plays
  draw();
  return { tune, duck, mount, join: () => on(false), busy: () => ON || ASK, asking: () => ASK, flip: () => { if (ON) { onUser?.(false); off(); } else on(true, null); }, ready: () => { try { if (!A) { A = new Audio(); A.preload = 'none'; A.load(); } } catch (e) {} },
    on: () => ON && !BAD, key: () => KEY, draw, off, open: () => { home.open = true; draw(); what(); el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, end: () => { off(); clearTimeout(nowT); if (typeof song === 'function') song(); } };
}
