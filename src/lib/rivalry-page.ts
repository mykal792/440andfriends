// The Rivalry page (/rivalry/): every Rivalry Week rivalry, in the order of 440-data
// rivalry/rivalries.json. Each one is the profile drawer's board (rivalry-profile.ts, page mode)
// followed by its story: History (folded, "Say more"), The Trophy and The Bet.
// The words come from 440-data rivalry/stories.json; a bet the two rivals wrote on the site
// (Supabase rivalry_bets, migration 020) wins over the one in stories.json.
// During Rivalry Week a strip at the top shows all five live games with their win chance,
// and the scores refresh every minute.
import { rivalryProfile, winChance } from './rivalry-profile';
import { sb, currentMember } from './supabase.js';

type Story = { history?: string; trophy?: string; bet?: string };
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
  return { mine: +A.score || 0, theirs: +B.score || 0, pm: +A.projected || 0, pt: +B.projected || 0, status: live.status || 'live' };
}

function strip(cfg: any, live: any) {
  const rows = cfg.rivalries.map((r: any) => {
    const [a, b] = r.members, g = liveGame(cfg, live, a, b);
    if (!g) return '';
    const p = Math.round(winChance(g) * 100);
    const face = (k: string) => `<img src="${DATA}avatars/${k}.svg" alt="" width="40" height="40" loading="lazy">`;
    return `<a class="rvp-row" href="#${r.key}">
      <span class="rvp-nm">${face(a)}<b>${esc(nm(a))}</b></span>
      <span class="rvp-sc"><b class="${g.mine >= g.theirs ? 'up' : ''}">${g.mine.toFixed(2)}</b><i>–</i><b class="${g.theirs >= g.mine ? 'up' : ''}">${g.theirs.toFixed(2)}</b></span>
      <span class="rvp-nm r"><b>${esc(nm(b))}</b>${face(b)}</span>
      <span class="rvp-bar" role="img" aria-label="Win chance: ${esc(nm(a))} ${p}%, ${esc(nm(b))} ${100 - p}%"><i style="flex:${Math.max(p, 4)}"><em>${p}%</em></i><i style="flex:${Math.max(100 - p, 4)}"><em>${100 - p}%</em></i></span>
      <span class="rvp-tro">${esc(r.trophy)}</span>
    </a>`;
  }).join('');
  if (!rows) return '';
  const st = live.status === 'live' ? 'Live now' : 'This week';
  return `<section class="rvp-live" aria-label="Rivalry Week scores"><h2 class="rvp-lh"><i></i>${st} · Week ${cfg.week}<span>Win chance</span></h2>${rows}</section>`;
}

function story(r: any, s: Story, bet: string | null, canEdit: boolean) {
  const fold = (t: string, cls: string) => {
    const long = String(t || '').length > 280;
    return `<div class="rvp-txt${long ? ' fold' : ''} ${cls}">${paras(t) || '<p>To be determined.</p>'}</div>${long ? '<button class="rvp-more" type="button" aria-expanded="false">Say more</button>' : ''}`;
  };
  const betTxt = bet || s.bet || '';
  return `<section class="dp-card rvp-story">
    <div class="rvp-blk"><h3>History</h3>${fold(s.history || '', 'h')}</div>
    <div class="rvp-blk"><h3>The Trophy</h3>${fold(s.trophy || '', 't')}</div>
    <div class="rvp-blk rvp-bet" data-key="${r.key}"><h3>The Bet${canEdit ? '<button class="rvp-edit" type="button">Edit</button>' : ''}</h3>
      <div class="rvp-txt">${paras(betTxt) || '<p>To be determined.</p>'}</div>
    </div>
  </section>`;
}

function editBet(blk: HTMLElement, cur: string, done: (t: string) => void) {
  const txt = blk.querySelector<HTMLElement>('.rvp-txt')!, btn = blk.querySelector<HTMLElement>('.rvp-edit')!;
  const box = document.createElement('div');
  box.className = 'rvp-form';
  box.innerHTML = `<textarea maxlength="600" rows="4" aria-label="The bet"></textarea><p class="rvp-err" hidden></p><div class="rvp-btns"><button type="button" class="rvp-cancel">Cancel</button><button type="button" class="rvp-save">Save</button></div>`;
  const ta = box.querySelector('textarea')!; ta.value = cur;
  txt.hidden = true; btn.hidden = true; txt.after(box); ta.focus();
  const close = () => { box.remove(); txt.hidden = false; btn.hidden = false; };
  box.querySelector('.rvp-cancel')!.addEventListener('click', close);
  box.querySelector('.rvp-save')!.addEventListener('click', async () => {
    const save = box.querySelector<HTMLButtonElement>('.rvp-save')!, err = box.querySelector<HTMLElement>('.rvp-err')!;
    save.disabled = true; save.textContent = 'Saving…';
    const { data, error } = await sb.rpc('set_rivalry_bet', { rkey: blk.dataset.key, txt: ta.value });
    if (error) { err.textContent = error.message || 'Could not save. Try again.'; err.hidden = false; save.disabled = false; save.textContent = 'Save'; return; }
    close(); done((data as any)?.body || '');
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
    Promise.resolve(sb.from('rivalry_bets').select('rivalry_key, body')).then(({ data }: any) => data || []).catch(() => []),
    currentMember().catch(() => null),
  ]);
  const betOf: Record<string, string> = {}; bets.forEach((b: any) => { if (b.body) betOf[b.rivalry_key] = b.body; });

  root.querySelector('.rvp-strip')!.innerHTML = strip(cfg, live);
  list.innerHTML = '';
  for (const r of cfg.rivalries) {
    const sec = document.createElement('section');
    sec.className = 'rvp-riv'; sec.id = r.key;
    const board = rivalryProfile(r.members[0], cfg, games, live, names, DATA, { page: true, href });
    if (!board) continue;
    const canEdit = !!me && (r.members.includes(me.key) || me.is_commish);
    board.insertAdjacentHTML('beforeend', story(r, S[r.key] || {}, betOf[r.key] || null, canEdit));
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
    const ed = t.closest<HTMLButtonElement>('.rvp-edit');
    if (ed) {
      const blk = ed.closest<HTMLElement>('.rvp-bet')!, k = blk.dataset.key!;
      editBet(blk, betOf[k] || S[k]?.bet || '', (body) => {
        if (body) betOf[k] = body; else delete betOf[k];
        blk.querySelector('.rvp-txt')!.innerHTML = paras(body || S[k]?.bet || '') || '<p>To be determined.</p>';
      });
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
      }
    }, 60000);
  }
}
main();
