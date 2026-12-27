// The live score ticker (owner, Dec 2026: "like watching ESPN and seeing the scores come in at the bottom").
// One line along the bottom of the screen: the week's matchups (leader lit), who holds each dot right now, the bonus
// category leader and the high score. Reads 440-data scoreboard.json + top-players.json + bonus.json every minute.
// The arrow slides it down out of the way, leaving a small LIVE tab that brings it back (localStorage `tk-min`).
// While it shows, html gets `s4-tk` (live-ticker.css sets --tk-h from it), so the page's bottom, the chat button and the music player ride above it.
const root = document.getElementById('s4tk');
if (root) init(root);

function init(root) {
  const DATA = root.dataset.data, POS = JSON.parse(root.dataset.pos || '[]'), REG = Number(root.dataset.reg) || 0;
  const STAR = root.dataset.star, ART = JSON.parse(root.dataset.art || '{}');
  const SPEED = +root.dataset.speed || 70, EVERY = (+root.dataset.refresh || 60) * 1000;
  const track = root.querySelector('.s4tk-track'), view = root.querySelector('.s4tk-view');
  const html = document.documentElement;
  const POS_COLOR = { QB: '#ed402e', RB: '#0c9bd7', WR: '#2eb57b', TE: '#f4862c', K: '#a55cec', DEF: '#989898' };
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const face = (k) => `<img class="s4tk-f" src="${DATA}avatars/${encodeURIComponent(k)}.svg" alt="" onerror="this.style.visibility='hidden'">`;
  const pts = (n) => (n == null || isNaN(+n) ? '' : (+n).toFixed(2));
  const cap = (s) => String(s || '').toUpperCase();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = {}, pending = null, shown = '', min = localStorage.getItem('tk-min') === '1';
  const FROM = JSON.parse(root.dataset.from || 'null'), TO = JSON.parse(root.dataset.to || 'null');
  const force = new URLSearchParams(location.search).get('tk');   // ?tk=1 shows it any day, ?tk=0 never (testing)

  // game days only: between FROM (Thursday kickoff) and TO (the Tuesday flip), Eastern time, minutes into the week
  const weekMin = (d) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) * 1440 + (+p.hour % 24) * 60 + +p.minute; };
  const at = (w) => { const [h, m] = String(w.at || '0:0').split(':'); return w.day * 1440 + +h * 60 + +m; };
  function gameDay() {
    if (force === '1') return true; if (force === '0') return false;
    if (!FROM || !TO) return true;
    const n = weekMin(new Date()), a = at(FROM), b = at(TO);
    return a <= b ? n >= a && n < b : n >= a || n < b;      // the window wraps over Sunday
  }

  async function get(f) { try { const r = await fetch(`${DATA}${f}?t=${Date.now()}`, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }

  async function load() {
    if (!gameDay()) { if (!root.hidden) { root.hidden = true; shown = ''; pending = null; apply(); } return; }
    const [sb, tp, bn] = await Promise.all([get('scoreboard.json'), get('top-players.json'), get('bonus.json')]);
    if (!sb?.matchups?.length) { if (!shown) return; }
    const wk = sb?.week, final = sb?.status && sb.status !== 'live';
    root.querySelector('.s4tk-wk').innerHTML = wk ? `Week ${wk}${final ? ' · Final' : ''}` : '';
    root.querySelector('.s4tk-nl').textContent = `${wk ? `Wk ${wk} ` : ''}${final ? 'Final' : 'Live'}`;
    root.classList.toggle('final', !!final);
    const parts = [];
    // playoff weeks: just the games (the Dot Pot and the weekly bonuses end with the regular season)
    const po = REG && wk > REG;

    // the matchups: the leader's name + score lit, a score that went up since the last pull flashes once
    if (sb?.matchups?.length) {
      const now = {};
      const side = (t, lead) => { const s = +t.score || 0, up = last[t.face] != null && s > last[t.face]; now[t.face] = s;
        return `<span class="s4tk-tm${lead ? ' lead' : ''}">${face(t.face)}<b>${esc(cap(t.name))}</b><em class="${up ? 'up' : ''}">${pts(s)}</em>${!final && t.left > 0 ? `<small>${t.left} to play</small>` : ''}</span>`; };
      const games = sb.matchups.map((m) => {
        // each team's own starters still to play (at most 9), not the two added together
        const a = m.home, b = m.away, done = final || !((a.left || 0) + (b.left || 0));
        return `<span class="s4tk-it s4tk-g">${side(a, a.score > b.score)}<span class="s4tk-v"></span>${side(b, b.score > a.score)}${done ? '<small>Final</small>' : ''}</span>`;
      });
      last = now;
      parts.push(sec(po ? 'Playoffs' : 'Scores') + games.join(''));
    }

    // who holds each dot (ties show everyone on it)
    if (!po && POS.length && tp?.players?.length) {
      const dots = POS.map((q) => {
        const list = tp.players.filter((p) => p.position === q && p.points > 0).sort((a, b) => b.points - a.points);
        if (!list.length) return '';
        const top = list.filter((p) => p.points === list[0].points);
        return `<span class="s4tk-it s4tk-d"><span class="s4tk-pos" style="background:${POS_COLOR[q] || '#989898'}"><i>${q}</i></span>${top.map((p) =>
          `<span class="s4tk-tm lead">${face(p.manager)}<b>${esc(cap(p.manager))}</b></span><span class="s4tk-pl">${esc(p.name)}</span>`).join('<span class="s4tk-and">&amp;</span>')}<em>${pts(list[0].points)}</em></span>`;
      }).filter(Boolean);
      if (dots.length) parts.push(sec('Dot Pot') + dots.join(''));
    }

    // the bonus category + high score leaders
    const lv = po ? null : bn?.live;
    const lead = (c, title, icon) => {
      const ls = (c?.leaders || []).filter((l) => l.rank === 1); if (!ls.length) return '';
      return sec(title) + `<span class="s4tk-it s4tk-b">${icon ? `<img class="s4tk-ic" src="${icon}" alt="">` : ''}${ls.map((l) => `<span class="s4tk-tm lead">${face(l.face)}<b>${esc(cap(l.manager))}</b></span><em>${esc(l.value)}</em>${l.detail ? `<span class="s4tk-pl">${esc(l.detail)}</span>` : ''}`).join('<span class="s4tk-and">&amp;</span>')}</span>`;
    };
    if (lv?.category) parts.push(lead(lv.category, `Bonus · ${lv.category.label}`, ART[lv.category.week || lv.week]));
    if (lv?.high) parts.push(lead(lv.high, 'High score', STAR));

    const next = parts.filter(Boolean).join('');
    if (!next) return;
    if (!shown) { put(next); root.hidden = false; apply(); return; }
    if (next !== shown) pending = next;     // swapped in when the line comes round, so it never jumps mid-read
    if (reduced && pending) { put(pending); pending = null; }
  }
  const sec = (t) => `<span class="s4tk-sec">${esc(t)}</span>`;

  function put(h) {
    shown = h;
    track.innerHTML = `<div class="s4tk-run">${h}</div>${reduced ? '' : `<div class="s4tk-run" aria-hidden="true">${h}</div>`}`;
    requestAnimationFrame(() => {
      const w = track.firstElementChild.getBoundingClientRect().width;
      track.style.setProperty('--tk-run', `${w}px`);
      track.style.animationDuration = `${Math.max(20, w / SPEED)}s`;
    });
  }
  track.addEventListener('animationiteration', () => { if (pending) { put(pending); pending = null; } });

  // slide it down / bring it back
  function apply() {
    root.classList.toggle('min', min);
    html.classList.toggle('s4-tk', !root.hidden && !min);
  }
  root.querySelector('.s4tk-min').addEventListener('click', () => { min = true; localStorage.setItem('tk-min', '1'); apply(); });
  root.querySelector('.s4tk-nub').addEventListener('click', () => { min = false; localStorage.removeItem('tk-min'); apply(); });
  // only a new width: Safari's bar sliding away on a scroll is a resize too, and it sent the line back to its start
  let wide = innerWidth;
  addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; if (!root.hidden && shown) put(shown); });

  // the theme: dark pages (poker, blackjack) keep the dark bar, Squid Game gets pink, every other page is light
  root.dataset.look = html.dataset.theme === 'squid' ? 'squid' : html.dataset.theme ? 'dark' : 'light';

  load();
  setInterval(() => { if (!document.hidden) load(); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}
