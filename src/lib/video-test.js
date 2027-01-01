// The video faces trial (/poker/?demo=video; owner, Dec 2026: "let's see what it's like"). A made-up hand with whoever has this page open in
// the seats: real cameras (table-video.js) and real voice in a room of their own, so the live table and its call never notice.
// Members only (log in). The same person on two devices gets two seats, so one guy can try it alone with a phone and an iPad.
import { createVideo, viewer } from './table-video.js';
import { createVoice } from './poker-voice.js';
import '../styles/table-video.css';

const ROOM = 'test';
const CARDS = [['Ks', 'Qs'], ['Ad', 'Jd'], ['9h', '9s'], ['Ah', '4h'], ['Tc', 'Jc'], ['8d', '7d'], ['6s', '6c'], ['Qh', 'Th'], ['5c', '5d'], ['As', '2s']];

// ctx: { sb, root, stage, base, state, name(k), named(k, text), show(S), voice(v) } from poker.js
export function startVideoTest(ctx, member) {
  const me = `${member}~${Math.random().toString(36).slice(2, 7)}`;
  const strip = document.createElement('div'); strip.className = 'tv-strip'; ctx.stage.before(strip);
  ctx.root.classList.add('cams', 'camtest');
  let v = null, rate = null, drawn = '';

  // everyone with the page open, in the same order on every screen, spread around the table
  function seats() {
    const all = [me, ...v.here].sort().slice(0, 10), n = all.length, seen = {};
    for (const k of all) { const m = k.split('~')[0]; seen[m] = (seen[m] || 0) + 1; ctx.named(k, ctx.name(m) + (seen[m] > 1 ? ` ${seen[m]}` : '')); }
    if (!all.includes(me)) all[n - 1] = me;
    return all.map((key, i) => ({ key, seat: Math.floor((i * 10) / n), stack: 1200 + ((i * 370) % 1100), away: false, leaving: false }));
  }
  function table() {
    const st = seats(), S = ctx.state(), now = new Date();
    S.now = now.toISOString(); S.me = me; S.seats = st; S.raise = false;
    if (st.length < 2) S.hand = null;
    else {
      const turn = Math.floor(now / 12000) % st.length;           // the turn goes around, the same on every screen
      S.hand = { ...S.hand, button: st[0].seat, cur_bet: 60, pot: 80 + 60 * st.length, to_act: st[turn].seat, deadline: new Date((Math.floor(now / 12000) + 1) * 12000 + 18000).toISOString(),
        players: st.map((s, i) => ({ seat: s.seat, key: s.key, bet: i === turn ? 0 : 60, total: 80, folded: false, all_in: false, last: i === turn ? null : i ? 'call 60' : 'bet 60', won: 0, cards: s.key === me ? CARDS[i] : null, hand: null })) };
    }
    ctx.show(S);
  }
  function draw() {
    if (!v) return;
    const others = v.here.length;
    const gb = rate && rate.in + rate.out > 5000 ? ((rate.in + rate.out) * 3600) / 8e9 : 0;
    const msg = v.note === 'setup' ? 'Cloudflare isn\'t connected yet, so only you can see your camera.' : v.note
      || (others ? `${others + 1} here.${gb ? ` This device is using about ${gb < 0.1 ? gb.toFixed(2) : gb.toFixed(1)} GB an hour.` : ''}` : 'Just you so far. Open this page on another phone or send the link to a friend.');
    const html = `<span class="tv-t"><b class="pk-d">Video test</b><span>${msg.replace(/[&<>]/g, '')}</span></span>
      <span class="tv-b"><button class="pk-b ${v.on ? 'ghost' : 'mint'} pk-d" data-tv="cam"${v.busy ? ' disabled' : ''}>${v.on ? 'Camera off' : v.busy ? 'Starting…' : 'Camera on'}</button><button class="pk-b ghost pk-d" data-tv="hide" aria-pressed="${v.hidden}">${v.hidden ? 'Show faces' : 'Hide faces'}</button><button class="pk-b ghost pk-d" data-tv="link">Copy link</button></span>`;
    if (html !== drawn) { strip.innerHTML = html; drawn = html; }
  }

  const voice = createVoice({ sb: ctx.sb, me, tid: 'video-test', onChange: ctx.voice });
  const faces = viewer(me), video = createVideo({ sb: ctx.sb, id: me, room: ROOM, onChange: (s) => {
    const moved = !v || v.here.join() !== s.here.join();
    v = s; faces.set(video.pics); draw(); if (moved) table(); else faces.paint(ctx.stage);
  } });
  v = video.state();
  strip.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tv]'); if (!b) return;
    if (b.dataset.tv === 'cam') { if (v.on) video.stop(); else video.start(); }
    if (b.dataset.tv === 'hide') video.setHidden(!v.hidden);
    if (b.dataset.tv === 'link') { const u = location.origin + ctx.base + '/poker/?demo=video'; (navigator.clipboard?.writeText(u) || Promise.reject()).then(() => { b.textContent = 'Copied'; setTimeout(() => { drawn = ''; draw(); }, 1500); }, () => prompt('Copy this link', u)); }
  });
  setInterval(async () => { if (document.hidden) return; rate = await video.load().catch(() => null); draw(); }, 5000);
  let beat = -1; setInterval(() => { const b = Math.floor(Date.now() / 12000); if (b !== beat && !document.hidden) { beat = b; table(); } }, 500);
  return { me, video, voice, begin() { table(); draw(); } };
}
