// The welcome tour (owner, Dec 2026): a "Welcome to the new 440 & Friends" card the first time someone
// opens the home page, then a spotlight tour that walks through the site, hopping between pages.
// Started again from any [data-tour] button (avatar menu > Site tour, the footer's "Take the tour").
// Steps live in STEPS below: page (path under the site base), el (selector, list of selectors or a
// function; a list spotlights all of them as one box), when (skip the step when it says no), only
// ('wide' = iPad/desktop, 'phone'), before/after (open/close the menu), rings (extra mint rings).
// localStorage `s4-tour` = 'done' once it's been finished or closed; sessionStorage `s4-tour-at` carries
// the step across a page change. Skipped for automated browsers unless the address has ?tour.

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const KEY = 's4-tour', AT = 's4-tour-at';
const $ = (s) => document.querySelector(s);
const phone = () => innerWidth < 768;
const signedIn = () => !!$('#s4-hdr')?.classList.contains('s4-in');
const shown = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
const menu = (open) => { const h = $('#s4-hdr'); if (!h || h.classList.contains('s4-open') === open) return; $('#menuBtn')?.click(); };
const tile = (slug) => `.s4-drop .s4-tile[data-slug="${slug}"] .s4-box`;
// Draft Weekend: a section's title row and what's right under it (the cards themselves run long)
const dwHead = (re) => { const h = [...document.querySelectorAll('#dwView .dw-h, #dwView .dw-sh')].find((e) => re.test(e.textContent)); return h ? [h, h.nextElementSibling].filter(Boolean) : []; };
const stTab = (t) => () => document.querySelector(`.st-seg [data-tab="${t}"]:not(.on)`)?.click();
const first = (sel, n) => [...document.querySelectorAll(sel)].slice(0, n);
const dpTab = (t) => () => document.querySelector(`.dp-seg [data-tab="${t}"]:not(.on)`)?.click();
const shake = (on) => () => { const b = document.querySelector('.dp-shake'); if (b && b.classList.contains('on') !== on) b.click(); };
const dwTab = (t) => () => document.querySelector(`#dwTabs button[data-t="${t}"]:not(.on)`)?.click();

const STEPS = [
  { page: '/', el: '#s4Login', auth: 'out', when: () => !signedIn(), title: 'Start here: log in',
    text: 'Tap Log in up here and type your personal email (the one the commish has on file). We email you a code, you type it in, and you\'re in. No password. You log in once on each device you use: phone, iPad, computer.' },
  { page: '/', el: '#menuBtn', title: 'The menu moved',
    text: 'The menu that used to sit in the middle of the page now lives up here, top right, on every page. Tap it any time.' },
  { page: '/', el: '#s4Pages', before: () => menu(true), after: () => menu(false), title: 'Every page, one tap away',
    text: 'Tap a tile to jump to that page. Some tiles get a mint count when there\'s something new for you. On a phone, swipe for the second page. Logged in, tap Edit to move the tiles where you want them or hide some. The switch under the tiles turns the menu dark.' },
  { page: '/', el: '.s4-pills', only: 'wide', title: 'Shortcuts',
    text: 'The pages people open most also sit in this row, right under the header.' },
  { page: '/', el: '#s4Me', auth: 'in', when: signedIn, title: 'Your corner',
    text: 'Tap your face for your profile, 440 Radio (every team song on shuffle) and your settings. The bell lights up for replies, @mentions and your turn in games.' },
  { page: '/', el: '[data-gods]', pad: 8, title: 'Ask the Football Gods',
    text: 'New. Tap the eye up here and a question box opens. Ask anything about league history: who\'s won the most money, your record against Greg, the worst draft pick ever. They answer from every game since 2013, with a little attitude.' },
  { page: '/', el: '#s4n', when: () => shown($('#s4n')), title: 'What\'s new',
    text: 'New weekly updates, polls, poker nights and your turn in Rock Paper Scissors show up right here. Tap the x to clear one.' },
  { page: '/', el: '[data-widget="scoreboard"] .s4-fullbtn', title: 'Every box opens up',
    text: 'The home page is the quick look. Buttons like this one open the whole thing. Full Bonus has every team in this week\'s races, past weeks and every champ.' },
  { page: '/', el: '[data-widget="dot-pot"] .s4-fullbtn', title: 'Full Dot Pot',
    text: 'The Dot Pot page has the season leaderboard, who won each week, and the new Big Dots race for the top player at each position.' },
  { page: '/', el: '[data-widget="standings"] .archive', title: 'Full Standings',
    text: 'Full buttons like this one open the whole page behind a box. We\'ll look inside Full Standings in a moment.' },
  { page: '/', el: '#power-lines .pl-i', pad: 8, title: 'See an (i)? Tap it',
    text: 'Every (i) on the site opens the rules or how something works. This one explains how the Power Lines rank everyone.' },
  { page: '/', el: '.lc-fab', auth: 'in', when: () => shown($('.lc-fab')), pad: 6, title: 'League chat',
    text: 'Chat with the league from any page. You can DM one guy or start a group chat too. A green glow means someone\'s on.' },
  { page: '/standings/', el: () => ['.st-ttl', '.st-seg', '[data-pane="table"] .st-head'].map($).concat(first('[data-pane="table"] .st-main', 3)), before: stTab('table'), title: 'The full standings',
    text: 'Four tabs up top. On Standings, tap a team to open its season: the bank, high scores, bonuses and Dot Pot wins. Tap any column header to sort, and the $ shows what everything pays.' },
  { page: '/standings/', el: () => ['.st-seg', '[data-pane="stats"] .st-box .st-bh'].map($).concat(first('[data-pane="stats"] .lk-row', 3)), before: stTab('stats'), title: 'Who\'s lucky',
    text: 'Stats starts with luck: your real record next to your all-play record (how you\'d do playing every team every week). A big gap means the schedule helped you, or hurt you.' },
  { page: '/standings/', el: () => ['[data-pane="stats"] .sw .st-bh', '[data-pane="stats"] .sw-pick'].map($), before: stTab('stats'), title: 'Schedule Swap',
    text: 'Pick a team and see your record if you\'d played his schedule with your scores. Further down: who scores the most, who\'s steady and who\'s swingy.' },
  { page: '/standings/', el: () => ['.st-seg', '[data-pane="race"] .st-bh'].map($), before: stTab('race'), title: 'Playoff Race',
    text: 'During the season this plays out every game left thousands of times: your playoff odds, and how many wins you need to clinch.' },
  { page: '/standings/', el: () => [$('.st-seg'), $('[data-pane="archive"] .ar-yb')?.parentElement], before: stTab('archive'), after: stTab('table'), title: 'Every past season',
    text: 'Archive has the final standings of every season back to 2013. Tap a year, then a team to see his trophy and what he won.' },
  { page: '/updates/', el: '#upd .head', title: 'Updates and polls, redesigned',
    text: 'The commish\'s weekly updates, posts from anyone and every poll back to 2018. Flip to Polls to vote. React with the site\'s own reactions, reply to a comment, or @mention a guy to ping him.' },
  { page: '/dot-pot/', el: '.dp-seg', before: dpTab('live'), pad: 8, title: 'The full Dot Pot',
    text: 'Live is the week\'s race for each position\'s dot, with the top 10 at each spot; it ends with the regular season. Leaderboard is the season, Week by week shows who won each dot.' },
  { page: '/dot-pot/', el: ['.dp-shake', '#dpl .dpl-box'], before: () => { dpTab('live')(); setTimeout(shake(true), 600); }, after: shake(false), rings: ['.dp-shake'], title: 'Pour the dots',
    text: 'Just for fun: tap the round button by the Dot Pot logo (circled) and it pours dots into the box. On a phone, tilt it to roll them around and shake it to make them jump. Tap the button again to suck them back in.' },
  { page: '/dot-pot/', el: ['.dp-top', '.dp-seg'], before: dpTab('bigdots'), after: dpTab('live'), title: 'Big Dots',
    text: 'What used to be Medals is now Big Dots: the season\'s top QB, RB, WR and TE. Watch this year\'s race, see the all-time leaderboard, and tap a card to flip it for his stats.' },
  { page: '/td-syndicate/', el: '.tds .top', title: 'Touchdown Syndicate',
    text: 'New game. Each week pick one player to score a touchdown on Sunday. First come, first served: once someone takes a player that week, he\'s off the board. Pick anyone you like, as often as you like. 50¢ a pick, and the leaderboard ranks hit rate and how you did against the odds.' },
  { page: '/rps/', el: '#rps .top', title: 'Rock Paper Scissors',
    text: 'Challenge anyone to best of 3, 5 or 7 and play it out over days. You throw, he answers without seeing yours, then both show. Each match has its own chat, and the bell tells you when it\'s your turn.' },
  { page: '/poker/', el: ['.pk-tt', '.pk-sub'], title: 'The Card Table',
    text: 'Live poker with the league (Hold\'em, Omaha, 5-Card Draw) plus blackjack, with voice chat at the table. No one around? Practice against the computer any time.' },
  { page: '/draft/', el: '.dsw', pad: 8, title: 'The Draft, two ways',
    text: 'History is every draft since 2013: every pick graded, the best and worst picks, and each guy\'s draft profile. Draft Weekend is our in-person draft trip. Flip between them here.' },
  { page: '/draft/weekend/', el: ['.dw-top', '.dw-out'], auth: 'out', title: 'Draft Weekend',
    text: 'Log in and this page runs the whole trip: the countdown, the draft order and your dues, who\'s coming, what everyone\'s bringing, the schedule and the money. You can even post an Airbnb for next year\'s house and vote on it.' },
  { page: '/draft/weekend/', el: '#dwTabs', auth: 'in', before: dwTab('draft'), pad: 8, title: 'Draft Weekend, all in one place',
    text: 'The Draft has the countdown, the draft order and your dues. The Weekend has the house, who\'s coming, who\'s bringing what and the schedule. Money is the cost split and who\'s paid.' },
  { page: '/draft/weekend/', el: '.dw-you2', auth: 'in', before: dwTab('draft'), title: 'Your quick look',
    text: 'Tell everyone you\'re in, see what you\'re bringing and what you owe. Each button jumps right to that spot.' },
  { page: '/draft/weekend/', el: () => dwHead(/Houses to consider/), auth: 'in', before: dwTab('weekend'), title: 'Houses to consider',
    text: 'Found a place for next year? Post the Airbnb or Vrbo link here instead of the group chat. Everyone gets one vote, and each house has its own comments.' },
  { page: '/draft/weekend/', el: () => dwHead(/Each guy/), auth: 'in', before: dwTab('weekend'), title: 'Your list',
    text: 'Take something from Up for grabs and it lands on your list. Add your own "I\'m bringing" lines too, so nobody shows up with the same thing.' },
  { page: '/draft/weekend/', el: () => dwHead(/^\s*Schedule/), auth: 'in', before: dwTab('weekend'), title: 'The schedule',
    text: 'Every day of the trip, hour by hour: when doors open, meals, the draft itself. Anything marked up for grabs can be taken with one tap.' },
  { page: '/trophy-room/', el: ['.tr-top', '.tr-faces'], title: 'The Trophy Room',
    text: 'Everyone\'s trophy shelf on one page. Tap a face to jump to his shelf, and tap a light to flip it on or off.' },
  { page: '/trophy-room/', el: '.tr-card', title: 'Build your own shelf',
    text: 'New: your shelf is yours to set up. Move your trophies around, add shelves, hang your medals, fill it with stuff (beer, bobbleheads, a TV playing your own photo or GIF) and publish it. Log in, then tap the pencil on your shelf or Edit my shelf on your profile.' },
  { page: '/constitution/', el: '#cnAsk', title: 'The Constitution',
    text: 'Every rule in one place. Search it, or type a question and the Football Gods answer it from the rule book.' },
  { page: '/constitution/', el: ['#sign .cn-sline', '#sign .cn-line'], gap: 70, title: 'Sign it',
    text: 'At the bottom, each of us signs for the season. Draw your signature with your finger or type it in a script font.' },
  { page: '/settings/', el: ['#ts .ts-hd', '#ts .st-sub'], auth: 'in', title: 'Your settings',
    text: 'Upload your own team songs here, up to 20. Pick the one that plays on your profile or shuffle them, and it ends up on 440 Radio too. Below that, choose which alerts come to the bell or your email.' },
  { page: '/settings/', el: '#stOut', auth: 'out', title: 'Your settings',
    text: 'Once you\'re logged in, this is where you upload your team songs (up to 20) for your profile and 440 Radio, and choose which alerts come to the bell or your email. Tap your face up top, then Settings.' },
  { page: '/settings/', el: '#s4Pages', before: () => menu(true), after: () => menu(false),
    rings: ['squid-game', 'games', 'draft', 'press-room'].map(tile), title: 'Plenty more to find',
    text: 'Squid Game, a Games folder with Rock Paper Scissors, RPO and the Ryder Cup scorecard, the Card Table, every draft pick graded, the Podcast and more. Poke around.' },
  { page: '/settings/', center: true, last: true, title: 'That\'s the tour',
    text: 'Want to see it again? Tap your face up top and pick Site tour, or tap Take the tour at the bottom of any page.' },
];

const path = () => location.pathname.replace(BASE, '').replace(/index\.html$/, '') || '/';
const onPage = (s) => path().replace(/\/?$/, '/') === s.page;
const usable = (s) => !(s.only === 'wide' && phone()) && !(s.only === 'phone' && !phone());
const countable = (s) => usable(s) && !s.last && (!s.auth || s.auth === (signedIn() ? 'in' : 'out'));

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3L3 11"/></svg>';

let root, hole, bub, rings = [], cur = -1, raf = 0, token = 0;

function build() {
  if (root) return;
  root = document.createElement('div');
  root.className = 's4t';
  root.innerHTML = '<div class="s4t-catch"></div><div class="s4t-hole"></div><div class="s4t-bub" role="dialog" aria-modal="true" aria-live="polite"></div>';
  document.body.append(root);
  hole = root.querySelector('.s4t-hole'); bub = root.querySelector('.s4t-bub');
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const a = b.dataset.t;
    if (a === 'next') step(cur + 1, 1); else if (a === 'back') step(cur - 1, -1);
    else if (a === 'go') { start(); } else if (a === 'end') end(); else if (a === 'home') { end(); location.href = BASE + '/'; }
  });
  addEventListener('keydown', key);
}
function key(e) {
  if (!root?.isConnected) return;
  if (e.key === 'Escape') end();
  else if (e.key === 'ArrowRight' && cur >= 0) step(cur + 1, 1);
  else if (e.key === 'ArrowLeft' && cur > 0) step(cur - 1, -1);
}

// the box around a step's element(s), in screen pixels
function boxOf(s) {
  const els = typeof s.el === 'function' ? [s.el()].flat() : [s.el].flat().map((q) => $(q));
  const rs = els.filter(shown).map((e) => e.getBoundingClientRect());
  if (!rs.length) return null;
  const p = s.pad ?? 10;
  const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
  const r = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
  return { left: l - p, top: t - p, width: r - l + 2 * p, height: b - t + 2 * p, right: r + p, bottom: b + p };
}
const fixedEl = (s) => [s.el].flat().some((q) => typeof q === 'string' && /^(#menuBtn|#s4Me|#s4Login|\.s4-drop|\.s4-pills|\.lc-fab)/.test(q));
const hdrH = () => ($('.s4-hdr-space')?.getBoundingClientRect().height || 84) + (phone() ? 0 : ($('.s4-pills-stick')?.getBoundingClientRect().height || 0));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function find(s, my) {
  // wait for something still drawing (a tab just opened), but skip right away what the page hides on purpose
  // (home's Bonus + Dot Pot boxes in the playoffs): 30 tries there left Next doing nothing for seconds
  for (let i = 0; i < (s.before ? 30 : 8); i++) {
    if (my !== token) return null; const b = boxOf(s); if (b) return b;
    if (!s.before && typeof s.el === 'string') { const e = $(s.el); if (e && e.checkVisibility && !e.checkVisibility()) return null; }
    await wait(150);
  }
  return null;
}

function draw(s, i) {
  const n = STEPS.filter(countable).length, at = STEPS.slice(0, i + 1).filter(countable).length;
  bub.className = 's4t-bub' + (s.center ? ' mid' : '');
  bub.innerHTML = `<button type="button" class="s4t-x" data-t="end" aria-label="Close the tour">${X}</button>
    <h2 class="s4t-h">${esc(s.title)}</h2><p class="s4t-p">${esc(s.text)}</p>
    <div class="s4t-ft"><span class="s4t-n">${s.last ? '' : `${at} of ${n}`}</span>
    ${i > 0 ? '<button type="button" class="s4t-b ghost" data-t="back">Back</button>' : ''}
    ${s.last ? (onPage({ page: '/' }) ? '' : '<button type="button" class="s4t-b ghost" data-t="home">Home</button>') + '<button type="button" class="s4t-b" data-t="end">Done</button>'
      : '<button type="button" class="s4t-b" data-t="next">Next</button>'}</div>`;
  bub.setAttribute('aria-label', s.title);
  bub.querySelector('[data-t="next"],[data-t="end"]:not(.s4t-x)')?.focus({ preventScroll: true });
}

// keep the hole + bubble on the element while the page moves (menu sliding in, scrolling, resizing)
function follow(s) {
  cancelAnimationFrame(raf);
  const tick = () => {
    if (!root?.isConnected) return;
    const b = s.center ? null : boxOf(s);
    place(b, s);
    raf = requestAnimationFrame(tick);
  };
  tick();
}
function place(b, s) {
  const vw = document.documentElement.clientWidth, vh = innerHeight, m = 12;
  root.classList.toggle('nohole', !b);
  if (b) Object.assign(hole.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' });
  rings.forEach((r, k) => { const e = $(s.rings[k]); if (!shown(e)) { r.style.opacity = 0; return; } const q = e.getBoundingClientRect();
    Object.assign(r.style, { opacity: 1, left: q.left - 4 + 'px', top: q.top - 4 + 'px', width: q.width + 8 + 'px', height: q.height + 8 + 'px' }); });
  const w = Math.min(phone() ? vw - 2 * m : 360, vw - 2 * m), h = bub.offsetHeight;
  bub.style.width = w + 'px';
  let x, y, side = '';
  if (!b) { x = (vw - w) / 2; y = Math.max(m, (vh - h) / 2); }
  else {
    x = Math.min(vw - w - m, Math.max(m, b.left + b.width / 2 - w / 2));
    if (b.bottom + 14 + h <= vh - m) { y = b.bottom + 14; side = 'up'; }
    else if (b.top - 14 - h >= m) { y = b.top - 14 - h; side = 'down'; }
    else if (b.right + 14 + w <= vw - m || b.left - 14 - w >= m) {   // beside it (a tall box, like a shelf card)
      x = b.right + 14 + w <= vw - m ? b.right + 14 : b.left - 14 - w; side = x > b.left ? 'left' : 'right';
      const vt = Math.max(b.top, hdrH()), vb = Math.min(b.bottom, vh);
      y = Math.min(vh - h - m, Math.max(hdrH() + m, (vt + vb) / 2 - h / 2));
      bub.style.setProperty('--ay', Math.min(h - 26, Math.max(26, (vt + vb) / 2 - y)) + 'px');
    }
    else {   // no room above or below: over the box at the bottom, off to the side the rings aren't on
      y = vh - h - m;
      const rs = (s.rings || []).map((q) => $(q)).filter(shown).map((e) => e.getBoundingClientRect());
      const hit = (cx) => rs.reduce((a, r) => a + Math.max(0, Math.min(cx + w, r.right) - Math.max(cx, r.left)) * Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top)), 0);
      if (rs.length) x = [x, m, vw - w - m].sort((a, c) => hit(a) - hit(c))[0];
    }
    bub.style.setProperty('--ax', Math.min(w - 26, Math.max(26, b.left + b.width / 2 - x)) + 'px');
  }
  bub.dataset.arrow = side;
  bub.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
}

async function step(i, dir = 1) {
  const my = ++token;
  if (cur >= 0 && STEPS[cur]?.after && cur !== i) STEPS[cur].after();
  while (i >= 0 && i < STEPS.length && !usable(STEPS[i])) i += dir;
  if (i < 0) i = 0;
  if (i >= STEPS.length) return end();
  const s = STEPS[i];
  if (!onPage(s)) {   // the step is on another page: carry on there
    sessionStorage.setItem(AT, JSON.stringify({ i, dir }));
    root?.classList.add('busy');
    location.href = BASE + s.page;
    return;
  }
  cur = i; sessionStorage.setItem(AT, JSON.stringify({ i, dir }));
  build(); root.classList.add('on', 'busy'); root.classList.remove('welcome');
  rings.forEach((r) => r.remove()); rings = [];
  if (s.auth && s.auth !== (signedIn() ? 'in' : 'out')) return step(i + dir, dir);
  if (s.when && !s.when()) { await wait(400); if (my === token && s.when && !s.when()) return step(i + dir, dir); }
  s.before?.();
  let b = s.center ? null : await find(s, my);
  if (my !== token) return;
  if (!s.center && !b) return step(i + dir, dir);   // not on this page right now (logged out, no notices...)
  draw(s, i);
  if (b && !fixedEl(s)) {   // bring it into view, under the header, with room for the bubble
    const top = hdrH() + 20 + (s.gap || 0), bh = bub.offsetHeight + 30, vh = innerHeight;
    const want = b.height + bh < vh - top ? (vh - b.height - bh) / 2 : top;
    const y = scrollY + b.top - Math.max(top, want);
    if (Math.abs(y - scrollY) > 4) { scrollTo({ top: y, behavior: Math.abs(y - scrollY) > 2500 ? 'auto' : 'smooth' }); await wait(450); }
  }
  if (my !== token) return;
  rings = (s.rings || []).map(() => root.insertBefore(Object.assign(document.createElement('div'), { className: 's4t-ring' }), bub));
  root.classList.remove('busy');
  follow(s);
}

function welcome() {
  build();
  token++; cur = -1;
  root.classList.add('on', 'welcome', 'nohole');
  const flag = $('.s4-logo svg')?.cloneNode(true);
  bub.className = 's4t-bub mid wel';
  bub.innerHTML = `<button type="button" class="s4t-x" data-t="end" aria-label="Close">${X}</button>
    <div class="s4t-flag"></div>
    <h2 class="s4t-h"><small>Welcome to the new</small>440&nbsp;&amp;&nbsp;Friends</h2>
    <p class="s4t-p">Same league, new home. Everything from the old site is here, plus a lot that's new: league chat, the Football Gods, Touchdown Syndicate, the Card Table and more.</p>
    <p class="s4t-p">Want a quick look around? It takes about two minutes.</p>
    <div class="s4t-ft col"><button type="button" class="s4t-b" data-t="go">Take the tour</button><button type="button" class="s4t-b ghost" data-t="end">I'll look around myself</button></div>`;
  if (flag) { flag.removeAttribute('id'); flag.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); flag.querySelectorAll('a').forEach((a) => a.replaceWith(...a.childNodes)); bub.querySelector('.s4t-flag').append(flag); }
  bub.setAttribute('aria-label', 'Welcome to the new 440 & Friends');
  follow({ center: true });
  bub.querySelector('[data-t="go"]').focus({ preventScroll: true });
}

function start() {
  try { localStorage.setItem(KEY, 'done'); } catch (e) {}
  sessionStorage.removeItem(AT);
  step(0, 1);
}
function end() {
  token++;
  if (cur >= 0) STEPS[cur]?.after?.();
  cur = -1; cancelAnimationFrame(raf);
  try { localStorage.setItem(KEY, 'done'); } catch (e) {}
  sessionStorage.removeItem(AT);
  if (root) { root.classList.remove('on'); const r = root; root = null; removeEventListener('keydown', key); setTimeout(() => r.remove(), 250); }
}

// any [data-tour] button starts it again (avatar menu, footer)
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tour]'); if (!b) return;
  e.preventDefault();
  document.getElementById('s4UMenu')?.setAttribute('hidden', '');
  if (onPage({ page: '/' })) start();
  else { sessionStorage.setItem(AT, JSON.stringify({ i: 0, dir: 1 })); location.href = BASE + '/'; }
});

const inFrame = (() => { try { return window.top !== window; } catch (e) { return true; } })();
const q = new URLSearchParams(location.search);
const bot = navigator.webdriver && !q.has('tour');
const boot = () => {
  if (inFrame) return;
  let at = null; try { at = JSON.parse(sessionStorage.getItem(AT) || 'null'); } catch (e) {}
  if (at && STEPS[at.i]) { step(at.i, at.dir || 1); return; }
  let seen = null; try { seen = localStorage.getItem(KEY); } catch (e) {}
  if (onPage({ page: '/' }) && (q.has('tour') || (!seen && !bot))) setTimeout(welcome, 900);
};
if (document.readyState === 'complete') boot(); else addEventListener('load', boot, { once: true });
