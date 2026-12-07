// The Rivalry page (/rivalry/): every Rivalry Week rivalry, in the order of 440-data
// rivalry/rivalries.json. Each one is the profile drawer's board (rivalry-profile.ts, page mode)
// followed by its story: History (folded, "Say more"), The Trophy and The Bet.
// The words come from 440-data rivalry/stories.json; a bet the two rivals wrote on the site
// (Supabase rivalry_bets, migration 020) wins over the one in stories.json.
// During Rivalry Week a strip at the top shows all five live games with their win chance,
// and the scores refresh every minute.
import { rivalryProfile, winChance, liveProj } from './rivalry-profile';
import { sb, currentMember } from './supabase.js';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const paras = (t: string) => String(t || '').split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
const get = (url: string) => fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

const root = document.getElementById('rvp')!;
const DATA: string = root.dataset.data!;
const BASE: string = root.dataset.base || '';
const names: Record<string, string> = JSON.parse(root.dataset.names || '{}');
const nm = (k: string) => (names[k] || k).toUpperCase();
const href = (k: string) => `${BASE}/profiles/${k}/`;

// this year's game between two members on the scoreboard, while their Rivalry Week is on
function liveGame(cfg: any, live: any, a: string, b: string) {
  if (!live || live.week !== cfg.week) return null;
  const m = (live.matchups || []).find((x: any) => [x.home?.face, x.away?.face].includes(a) && [x.home?.face, x.away?.face].includes(b));
  if (!m) return null;
  const A = m.home.face === a ? m.home : m.away, B = m.home.face === a ? m.away : m.home;
  return { mine: +A.score || 0, theirs: +B.score || 0, pm: liveProj(A), pt: liveProj(B), status: live.status || 'live' };
}

// the small trophy on a meter: the cup from the trophy art, in a white circle. The Cyber Trophy
// (redhair) is a branding iron, too thin at this size, so it gets its T mark instead.
const T_MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#333" d="M3.2 6.6C6.4 5.1 9.2 4.6 12 4.6s5.6.5 8.8 2l-.9 1.9c-1.6-.7-3.1-1.2-4.8-1.4-.6.1-1 .5-1.2 1.1L12 19.4l-1.9-11.2c-.2-.6-.6-1-1.2-1.1-1.7.2-3.2.7-4.8 1.4z"/></svg>`;
// a trophy can have a cut-down <key>-icon.svg (just the controller, just the leaf); else its cup
const icon = (r: any) => r.key === 'redhair' ? T_MARK : `<img src="${DATA}rivalry/trophies/${r.key}-icon.svg" alt="" onerror="this.onerror=null;this.src=this.src.replace('-icon.svg','-cup.svg')">`;

function strip(cfg: any, live: any) {
  const rows = cfg.rivalries.map((r: any) => {
    const [a, b] = r.members, g = liveGame(cfg, live, a, b);
    if (!g) return '';
    const p = Math.round(winChance(g) * 100);
    const face = (k: string) => `<img src="${DATA}avatars/${k}.svg" alt="" width="40" height="40" loading="lazy">`;
    // the trophy rides the meter: it sits closer to whoever is more likely to win (center = a coin flip)
    // 0 = all the way left (a sure win for the left side), 1 = all the way right. The cup's edge
    // touches the end of the track at 100% (positions are taken inside the track minus the cup).
    const x = (100 - p) / 100;
    return `<a class="rvp-row" href="#${r.key}">
      <span class="rvp-nm">${face(a)}<b>${esc(nm(a))}</b></span>
      <span class="rvp-sc"><b class="${g.mine >= g.theirs ? 'up' : ''}">${g.mine.toFixed(2)}</b><i>–</i><b class="${g.theirs >= g.mine ? 'up' : ''}">${g.theirs.toFixed(2)}</b></span>
      <span class="rvp-nm r"><b>${esc(nm(b))}</b>${face(b)}</span>
      <span class="rvp-meter" role="img" aria-label="${esc(r.trophy)}, win chance: ${esc(nm(a))} ${p}%, ${esc(nm(b))} ${100 - p}%">
        <em class="${p >= 50 ? 'up' : ''}">${p}%</em>
        <span class="rvp-track" style="--x:${x}"><i class="rvp-fill"></i><span class="rvp-mark">${icon(r)}</span></span>
        <em class="${p <= 50 ? 'up' : ''}">${100 - p}%</em>
      </span>
    </a>`;
  }).join('');
  if (!rows) return '';
  const st = live.status === 'live' ? 'Live now' : 'This week';
  return `<section class="rvp-live" aria-label="Rivalry Week scores"><h2 class="dp-sec rvp-lh"><span><i></i>${st} · Week ${cfg.week}</span></h2>${rows}</section>`;
}

// a rivalry's words: what the rivals saved on the site, else 440-data stories.json
type Words = { history: string; trophy: string; bet: string };
const PARTS: [keyof Words, string][] = [['history', 'History'], ['trophy', 'The Trophy'], ['bet', 'The Bet']];
const blank = '<p>To be determined.</p>';

function story(r: any, w: Words, canEdit: boolean) {
  const fold = (t: string) => {
    const long = String(t || '').length > 280;
    return `<div class="rvp-txt${long ? ' fold' : ''}">${paras(t) || blank}</div>${long ? '<button class="rvp-more" type="button" aria-expanded="false">Say more</button>' : ''}`;
  };
  return `<section class="dp-card rvp-story" data-key="${r.key}">
    ${PARTS.map(([k, t], n) => `<div class="rvp-blk" data-part="${k}"><h3>${t}${n === 0 && canEdit ? '<button class="rvp-edit" type="button">Edit</button>' : ''}</h3>${fold(w[k])}</div>`).join('')}
  </section>`;
}

// the two rivals rewrite all three parts at once
function editStory(box: HTMLElement, cur: Words, dflt: Words, done: (w: Words) => void) {
  const view = box.innerHTML;
  box.innerHTML = `<form class="rvp-form">${PARTS.map(([k, t]) => `<label><h3>${t}</h3><textarea name="${k}" rows="${k === 'bet' ? 3 : 6}" maxlength="${k === 'history' ? 4000 : k === 'trophy' ? 2000 : 600}"></textarea></label>`).join('')}
    <p class="rvp-err" hidden></p><div class="rvp-btns"><button type="button" class="rvp-cancel">Cancel</button><button type="submit" class="rvp-save">Save</button></div></form>`;
  const form = box.querySelector('form')!;
  PARTS.forEach(([k]) => { (form.elements.namedItem(k) as HTMLTextAreaElement).value = cur[k]; });
  (form.elements.namedItem('history') as HTMLTextAreaElement).focus();
  form.querySelector('.rvp-cancel')!.addEventListener('click', () => { box.innerHTML = view; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const save = form.querySelector<HTMLButtonElement>('.rvp-save')!, err = form.querySelector<HTMLElement>('.rvp-err')!;
    // text left as the original words is saved as empty, so it keeps following stories.json
    const v = (k: keyof Words) => { const t = (form.elements.namedItem(k) as HTMLTextAreaElement).value.trim(); return t === dflt[k].trim() ? '' : t; };
    save.disabled = true; save.textContent = 'Saving…';
    const { data, error } = await sb.rpc('set_rivalry_story', { rkey: box.dataset.key, hist: v('history'), troph: v('trophy'), bet: v('bet') });
    if (error) { err.textContent = error.message || 'Could not save. Try again.'; err.hidden = false; save.disabled = false; save.textContent = 'Save'; return; }
    const d: any = data || {};
    done({ history: d.history || dflt.history, trophy: d.trophy || dflt.trophy, bet: d.body || dflt.bet });
  });
}

async function main() {
  const [cfg, m, live, stories] = await Promise.all(['rivalry/rivalries.json', 'history/matchups.json', 'scoreboard.json', 'rivalry/stories.json'].map((f) => get(DATA + f)));
  const list = root.querySelector<HTMLElement>('.rvp-list')!;
  if (!cfg || !m) { list.innerHTML = '<p class="rvp-soon">Rivalry Week is loading slowly. Try again in a minute.</p>'; return; }
  const games = m.games || [];
  const S = (stories && stories.rivalries) || {};
  if (stories?.intro) root.querySelector('.rvp-intro')!.innerHTML = paras(stories.intro);
  root.querySelector('.rvp-jump')!.innerHTML = cfg.rivalries.map((r: any) => `<a href="#${r.key}">${esc(r.name)}</a>`).join('');

  // bets written on the site, and who may edit which
  const [bets, me] = await Promise.all([
    // history/trophy columns come with migration 021; before that only the bet is there
    Promise.resolve(sb.from('rivalry_bets').select('rivalry_key, body, history, trophy'))
      .then((res: any) => (res.error ? sb.from('rivalry_bets').select('rivalry_key, body') : res))
      .then(({ data }: any) => data || []).catch(() => []),
    currentMember().catch(() => null),
  ]);
  const dflt = (k: string): Words => ({ history: S[k]?.history || '', trophy: S[k]?.trophy || '', bet: S[k]?.bet || '' });
  const words: Record<string, Words> = {};
  cfg.rivalries.forEach((r: any) => { words[r.key] = dflt(r.key); });
  bets.forEach((b: any) => { const w = words[b.rivalry_key]; if (!w) return; if (b.history) w.history = b.history; if (b.trophy) w.trophy = b.trophy; if (b.body) w.bet = b.body; });

  root.querySelector('.rvp-strip')!.innerHTML = strip(cfg, live);
  list.innerHTML = '';
  for (const r of cfg.rivalries) {
    const sec = document.createElement('section');
    sec.className = 'rvp-riv'; sec.id = r.key;
    const board = rivalryProfile(r.members[0], cfg, games, live, names, DATA, { page: true, href });
    if (!board) continue;
    const canEdit = !!me && (r.members.includes(me.key) || me.is_commish);
    board.insertAdjacentHTML('beforeend', story(r, words[r.key], canEdit));
    sec.appendChild(board); list.appendChild(sec);
  }

  list.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const more = t.closest<HTMLButtonElement>('.rvp-more');
    if (more) {
      const box = more.previousElementSibling as HTMLElement, open = more.getAttribute('aria-expanded') !== 'true';
      box.classList.toggle('open', open); more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'Say less' : 'Say more';
      return;
    }
    const yrs = t.closest<HTMLButtonElement>('.rvp-yrs');
    if (yrs) {
      const sec = yrs.closest<HTMLElement>('.rvp-res')!, open = sec.classList.toggle('all');
      yrs.setAttribute('aria-expanded', String(open)); yrs.textContent = open ? 'Show fewer' : yrs.dataset.label!;
      return;
    }
    const ed = t.closest<HTMLButtonElement>('.rvp-edit');
    if (ed) {
      const box = ed.closest<HTMLElement>('.rvp-story')!, k = box.dataset.key!, r = cfg.rivalries.find((x: any) => x.key === k);
      editStory(box, words[k], dflt(k), (w) => { words[k] = w; box.outerHTML = story(r, w, true); });
    }
  });

  // open at a rivalry's board when the address says so (/rivalry/#dope)
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();

  // live scores: refresh the strip and each board's score block every minute during Rivalry Week
  if (live && live.week === cfg.week && live.status !== 'post' && live.status !== 'final') {
    setInterval(async () => {
      if (document.hidden) return;
      const nl = await get(DATA + 'scoreboard.json');
      if (!nl) return;
      root.querySelector('.rvp-strip')!.innerHTML = strip(cfg, nl);
      for (const r of cfg.rivalries) {
        const old = document.querySelector(`#${r.key} .rv-now`);
        const fresh = rivalryProfile(r.members[0], cfg, games, nl, names, DATA, { page: true, href })?.querySelector('.rv-now');
        if (old && fresh) old.replaceWith(fresh);
        // the faces follow the game (normal / lost at 25% or less)
        const nb = rivalryProfile(r.members[0], cfg, games, nl, names, DATA, { page: true, href });
        const nf = nb ? [...nb.querySelectorAll<HTMLImageElement>('.rv-face img')] : [];
        document.querySelectorAll<HTMLImageElement>(`#${r.key} .rv-face img`).forEach((im, n) => {
          const want = nf[n]?.getAttribute('src');
          if (want && im.dataset.want !== want) { im.dataset.want = want; im.src = want; }
        });
      }
    }, 60000);
  }
}
main();
