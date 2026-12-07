// The RIVALRY drawer on a profile: this member's Rivalry Week rivalry.
//   1. the trophy: in color if he holds it, faded if not, and how it changed hands last time
//      (during Rivalry Week: the live score, with the trophy on the line)
//   2. Rivalry Week stats since it began (wins, average, high score), his side on the left
//   3. every Rivalry Week result
//   4. the all-time head-to-head between the two since 2013, as one bar
// Built in the browser from 440-data rivalry/rivalries.json (who, names, trophy art),
// history/matchups.json (every game) and scoreboard.json (this week, live).

type Game = { season: number; week: number; type: string; a: { manager: string; points: number }; b: { manager: string; points: number }; winner_manager: string };
type Riv = { key: string; name: string; trophy: string; members: [string, string] };
type Cfg = { start: number; week: number; rivalries: Riv[] };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pts = (n: number) => n.toFixed(2);
const BOLT = `<svg class="rv-bolt" viewBox="328.58 403.35 76.91 91.99" aria-hidden="true"><path d="M349.64,413.27h-10.66c-.07,0-.14.05-.15.13l-8.25,42.96c-.02.1.06.19.15.19h13.9c.09,0,.17.08.15.18l-4.61,36.43c-.02.15.17.24.27.12l13.94-16.15" fill="none" stroke="#333" stroke-linecap="round" stroke-width="4.08"/><path d="M360.68,405.47l-8.25,42.96c-.02.1.06.19.15.19h13.9c.09,0,.17.08.15.18l-4.61,36.43c-.02.15.17.24.27.12l41.16-47.66c.09-.1.02-.26-.12-.26h-17.78c-.11,0-.18-.11-.15-.21l10.61-31.66c.04-.1-.04-.21-.15-.21h-35.05c-.07,0-.14.05-.15.13Z" fill="#fff" stroke="#bfbebc" stroke-linecap="round" stroke-width="4.46"/></svg>`;
// no art for a trophy yet: a plain cup
const CUP = `<svg viewBox="0 0 32 40" aria-hidden="true"><path fill="none" stroke="#333" stroke-width="2.6" d="M8.5 5H4.6c-.9 0-1.6.7-1.6 1.6v1.6c0 3.4 2.6 6.2 6 6.6M23.5 5h3.9c.9 0 1.6.7 1.6 1.6v1.6c0 3.4-2.6 6.2-6 6.6"/><path fill="#f6c835" d="M7.5 2h17v9.5a8.5 8.5 0 0 1-17 0z"/><rect x="14.3" y="19.5" width="3.4" height="6.5" fill="#f6c835"/><rect x="10" y="25.6" width="12" height="3.4" rx="1.2" fill="#f6c835"/><rect x="7" y="30" width="18" height="8.5" rx="1.6" fill="#333"/></svg>`;

// win chance: the projected margin against how much is still left to play (normal curve).
// ~120 points to go a side early on gives a spread of ~35; it narrows as games finish.
// projected final for one side of a live game: the feed's live_projected (points banked +
// the pregame projection for the starters still to play), else never below the score itself
// (Yahoo's pregame total stops moving once games start, so a team can be past it).
export const liveProj = (t: any) => +t.live_projected || Math.max(+t.projected || 0, +t.score || 0);
export function winChance(n: { mine: number; theirs: number; pm: number; pt: number; status: string }) {
  if (n.status === 'final' || n.status === 'post') return n.mine > n.theirs ? 1 : n.mine < n.theirs ? 0 : 0.5;
  const pm = n.pm || n.mine, pt = n.pt || n.theirs;
  const left = Math.max(pm - n.mine, 0) + Math.max(pt - n.theirs, 0);
  const sd = Math.max(2.3 * Math.sqrt(left), 0.5), z = (pm - pt) / sd;
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2);
  const tail = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - tail : tail;
}

export function rivalryProfile(who: string, cfg: Cfg, games: Game[], live: any, names: Record<string, string>, dataUrl: string, opts: { page?: boolean; href?: (k: string) => string } = {}): HTMLElement | null {
  // opts.page: the Rivalry page's board (the pair in rivalries.json order, a VS between the names,
  // the holder's ribbon says the year he won it, results name the winner); opts.href: faces and names link there
  const r = cfg.rivalries.find((x) => x.members.includes(who));
  if (!r) return null;
  const me = who, them = r.members[0] === who ? r.members[1] : r.members[0];
  const nm = (k: string) => (names[k] || k).toUpperCase();
  const nice = (k: string) => { const n = names[k] || k; return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
  const pair = (g: Game) => (g.a.manager === me && g.b.manager === them) || (g.a.manager === them && g.b.manager === me);
  const side = (g: Game, k: string) => (g.a.manager === k ? g.a.points : g.b.points);
  const h2h = games.filter(pair).sort((x, y) => x.season - y.season || x.week - y.week);
  const rw = h2h.filter((g) => g.season >= cfg.start && g.week === cfg.week);       // Rivalry Week games, oldest first
  const last = rw[rw.length - 1];
  const holder = last ? last.winner_manager : '';
  const iHold = holder === me;
  // this year's Rivalry Week game, while it's on (not in the history file yet)
  const season = Math.max(...games.map((g) => g.season));
  let now: { mine: number; theirs: number; pm: number; pt: number; status: string } | null = null;
  if (live && live.week === cfg.week && !rw.some((g) => g.season === season)) {
    const m = (live.matchups || []).find((x: any) => [x.home?.face, x.away?.face].includes(me) && [x.home?.face, x.away?.face].includes(them));
    if (m) { const a = m.home.face === me ? m.home : m.away, b = m.home.face === me ? m.away : m.home; now = { mine: +a.score || 0, theirs: +b.score || 0, pm: liveProj(a), pt: liveProj(b), status: live.status || 'live' }; }
  }

  // stats per side (finished Rivalry Week games)
  const st = (k: string) => {
    const s = rw.map((g) => side(g, k));
    return { wins: rw.filter((g) => g.winner_manager === k).length, avg: s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0, high: s.length ? Math.max(...s) : 0, n: s.length };
  };
  const A = st(me), B = st(them);
  const allA = h2h.filter((g) => g.winner_manager === me).length, allB = h2h.filter((g) => g.winner_manager === them).length;
  const first = h2h.length ? h2h[0].season : null, playoffs = h2h.filter((g) => g.type && g.type !== 'regular').length;

  // reactions: the trophy holder wears his "won" face, the other guy his "lost" face. The holder
  // comes from finished games only, so it changes once a year, when Rivalry Week is final.
  // No reaction art for someone yet (Cam, Chipper): his usual profile animation instead.
  // During this year's Rivalry Week game last year's result doesn't count: both wear the normal
  // face, and whoever falls to a 25% chance or less wears the lost face (it can flip back as the
  // score changes). Once the game is final: the winner's won face, the loser's lost face.
  const liveMood = (k: string) => {
    if (!now) return '';
    const p = winChance(now), mine = k === me ? p : 1 - p;
    if (now.status === 'final' || now.status === 'post') return mine > 0.5 ? 'avatars-won' : mine < 0.5 ? 'avatars-lost' : 'avatars-profile';
    return mine <= 0.25 ? 'avatars-lost' : 'avatars-profile';
  };
  const mood = (k: string) => liveMood(k) || (!holder ? 'avatars-profile' : k === holder ? 'avatars-won' : 'avatars-lost');
  const link = (k: string, inner: string, cls: string) => opts.href ? `<a class="${cls}" href="${opts.href(k)}" aria-label="${esc(nice(k))}'s profile">${inner}</a>` : `<div class="${cls}">${inner}</div>`;
  const av = (k: string) => link(k, `<img src="${dataUrl}${mood(k)}/${k}.svg" alt="" width="98" height="105" loading="lazy">`, 'rv-face');
  const ribbon = opts.page && last ? `${last.season} Champion` : 'Holds the trophy';
  const pill = (k: string) => `<div class="rv-name">${opts.href ? `<a href="${opts.href(k)}" tabindex="-1" aria-hidden="true">` : ''}<b>${esc(nm(k))}</b>${opts.href ? '</a>' : ''}<span class="rv-rib"${k === holder ? '' : ' hidden'}>${ribbon}</span></div>`;
  const odds = now ? (() => {
    const p = winChance(now), a = Math.round(p * 100), b = 100 - a;
    return `<div class="rv-odds"><div class="rv-ob" role="img" aria-label="${esc(nice(me))} ${a}%, ${esc(nice(them))} ${b}%"><i style="flex:${Math.max(a, 4)}"><b>${a}%</b></i><i style="flex:${Math.max(b, 4)}"><b>${b}%</b></i></div><div class="rv-keys"><span>${now.pm ? `proj ${pts(now.pm)}` : ''}</span><em>Win chance</em><span>${now.pt ? `proj ${pts(now.pt)}` : ''}</span></div></div>`;
  })() : '';
  // only during Rivalry Week (scoreboard week == the rivalry's week), so never a stale 0.00 the rest of the year
  const statusLine = now
    ? `<div class="rv-now"><div class="rv-live"><b class="${now.mine >= now.theirs ? 'up' : ''}">${pts(now.mine)}</b><span class="rv-lt"><i></i>${now.status === 'live' ? 'Live<span class="rv-ln"> now</span>' : 'This week'} · Week ${cfg.week}</span><b class="${now.theirs >= now.mine ? 'up' : ''}">${pts(now.theirs)}</b></div>${odds}</div>`
    : '';
  // the trophy's script name sits above the cup (both cut from the owner's rivalry boards)
  const script = `<img class="rv-script" src="${dataUrl}rivalry/trophies/${r.key}-name.svg" alt="${esc(r.trophy)}">`;
  const art = `<div class="rv-tro${iHold || opts.page ? ' held' : holder ? ' gone' : ''}"><img class="rv-art" src="${dataUrl}rivalry/trophies/${r.key}-cup.svg" alt=""></div>`;
  // the title on an arch with a star either side, like the boards
  const T = r.name.toUpperCase(), fs = Math.min(34, Math.round(450 / Math.max(T.length, 1)));
  const STAR = (x: number, y: number, rot: number) => `<path transform="translate(${x} ${y}) rotate(${rot})" d="M0,-11L3.2,-3.6L11.3,-3.5L5,1.6L7.1,9.4L0,4.9L-7.1,9.4L-5,1.6L-11.3,-3.5L-3.2,-3.6Z" fill="#d0d0d0" stroke="#d0d0d0" stroke-width="2.2" stroke-linejoin="round"/>`;
  // stars hug the ends of the title: half its width out from the middle, on the arch
  const sx = Math.min(202, T.length * fs * 0.4 + 26), sy = 677.3 - Math.sqrt(640 * 640 - sx * sx) - 10;
  const arch = `<svg class="rv-title" viewBox="0 0 440 66" role="heading" aria-level="2" aria-label="${esc(r.name)}"><defs><path id="rv-arc-${r.key}" d="M44,62A640,640 0 0 1 396,62"/></defs>${STAR(220 - sx, sy, -14)}${STAR(220 + sx, sy, 14)}<text text-anchor="middle" style="font:400 ${fs}px var(--display);letter-spacing:1.5px;fill:var(--ink)"><textPath href="#rv-arc-${r.key}" startOffset="50%">${esc(T)}</textPath></text></svg>`;

  const stat = (t: string, v: string, big = false) => `<div class="dp-card rv-st${big ? ' rv-wins' : ''}"><h3>${t}</h3><b>${v}</b></div>`;
  const col = (s: typeof A, flip: boolean) => {
    const w = stat('Rivalry wins', String(s.wins), true);
    const two = `<div class="rv-two">${stat('Average score', s.n ? pts(s.avg) : '-')}${stat('High score', s.n ? pts(s.high) : '-')}</div>`;
    return `<div class="rv-col${flip ? ' flip' : ''}">${flip ? two + w : w + two}</div>`;
  };
  const results = rw.slice().reverse().map((g) => {
    const mine = side(g, me), theirs = side(g, them), won = g.winner_manager === me;
    return `<li><span class="rv-yr">${g.season}</span><span class="rv-sc"><span class="${won ? 'w' : ''}">${pts(mine)}</span><em>to</em><span class="${won ? '' : 'w'}">${pts(theirs)}</span></span>${opts.page ? `<span class="rv-res won">${esc(nm(g.winner_manager))}</span>` : `<span class="rv-res ${won ? 'won' : 'lost'}">${won ? 'Won' : 'Lost'}</span>`}</li>`;
  }).join('');
  const lead = allA === allB ? `All square, ${allA} to ${allB}` : `${esc(nice(allA > allB ? me : them))} leads ${Math.max(allA, allB)} to ${Math.min(allA, allB)}`;
  const tot = allA + allB || 1;

  // page mode: every Rivalry Week score, newest first; past 3 years the rest fold away
  const pageRows = rw.slice().reverse().map((g, i) => {
    const a = side(g, me), b = side(g, them), aw = g.winner_manager === me;
    return `<li${i >= 3 ? ' class="more"' : ''}><span class="rv-yr">${g.season}</span><span class="rv-sc"><span class="${aw ? 'w' : ''}">${pts(a)}</span><em>to</em><span class="${aw ? '' : 'w'}">${pts(b)}</span></span><span class="rv-res won">${esc(nm(g.winner_manager))}</span></li>`;
  }).join('');
  const pageResults = rw.length ? `<h2 class="dp-sec">Results</h2><section class="rv-list rvp-res"><ul>${pageRows}</ul>${rw.length > 3 ? `<button class="rvp-more rvp-yrs" type="button" aria-expanded="false" data-label="Show all ${rw.length} years">Show all ${rw.length} years</button>` : ''}</section>` : '';
  const extra = `
  ${results ? `<section class="dp-card rv-list"><h3>Results · Week ${cfg.week}</h3><ul>${results}</ul></section>` : ''}
  <h2 class="dp-sec">All-time${first ? ` · since ${first}` : ''}</h2>
  <section class="dp-card rv-all">
    <p class="rv-lead">${h2h.length ? lead : 'They have never played'}</p>
    ${h2h.length ? `<div class="rv-bar" role="img" aria-label="${esc(nice(me))} ${allA}, ${esc(nice(them))} ${allB}"><i style="flex:${allA / tot}"><b>${allA}</b></i><i style="flex:${allB / tot}"><b>${allB}</b></i></div>
    <div class="rv-keys"><span>${esc(nm(me))}</span><span>${h2h.length} games${playoffs ? ` · ${playoffs} in the playoffs` : ''}</span><span>${esc(nm(them))}</span></div>` : ''}
  </section>`;
  const el = document.createElement('div');
  el.className = 'dp rv';
  el.innerHTML = `
  <section class="dp-card rv-hero">
    ${arch}
    ${script}
    <div class="rv-vs">
      ${av(me)}<div class="rv-mid">${art}</div>${av(them)}
      ${pill(me)}${opts.page ? '<p class="rv-stat rv-vsx">VS</p>' : `<p class="rv-stat ${iHold ? 'yes' : 'no'}">${holder ? `${iHold ? 'held' : 'not held'}` : 'Up for grabs'}<i aria-hidden="true">${iHold ? '<svg viewBox="0 0 12 12"><path d="M3 6.2l2 2 4-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 12 12"><path d="M3.8 3.8l4.4 4.4M8.2 3.8l-4.4 4.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'}</i></p>`}${pill(them)}
    </div>

    ${statusLine}
  </section>
  <h2 class="dp-sec">${opts.page ? 'Stats' : `Rivalry Week · since ${cfg.start}`}</h2>
  <div class="rv-stats">${col(A, false)}${BOLT}${col(B, true)}</div>
${opts.page ? pageResults : extra}`;
  // no art yet (a new rivalry): a plain cup with the trophy's name in type
  const img = el.querySelector('img.rv-art'), scr = el.querySelector('img.rv-script');
  img?.addEventListener('error', () => { img.outerHTML = `<div class="rv-art rv-cup">${CUP}</div>`; });
  el.querySelectorAll<HTMLImageElement>('.rv-face img').forEach((im) => im.addEventListener('error', () => {
    if (!im.src.includes('/avatars-profile/')) im.src = im.src.replace(/\/avatars-(won|lost)\//, '/avatars-profile/');
  }));
  scr?.addEventListener('error', () => { scr.outerHTML = `<b class="rv-script rv-tname">${esc(r.trophy)}</b>`; });
  return el;
}
