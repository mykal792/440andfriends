// What the champion's hero does (markup: champ-hero.js): the cannons, the Confetti drop button (both cannons, a light confetti
// rain from inside the ribbon, the party song), his avatar's fallbacks and the banner's ripple. Call it once per hero.
import './song.js';
import { wave } from './banner-wave.js';
import { confetti } from './confetti.js';
import { loadPartySong } from './party-song.js';

export function party(hero) {
  if (!hero || hero.dataset.on) return;
  hero.dataset.on = '1';
  // the champion's avatar: the first style he has (sunglasses, then happy, then motion, then profile)
  const me = hero.querySelector('.ch-me');
  if (me) {
    const alts = (me.dataset.alt || '').split(' ').filter(Boolean), next = () => { const n = alts.shift(); if (n) me.src = n; };
    me.addEventListener('error', next); if (me.complete && !me.naturalWidth) next();
  }
  // confetti cannons: tap one to fire it
  const fx = hero.querySelector('.ch-fx');
  let fireBoth = () => {}, rain = null, auto = 0;
  if (fx && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const boom = confetti(fx);
    const fire = (side) => {
      const c = hero.querySelector('.ch-can.' + side);
      c.classList.remove('boom'); void c.offsetWidth; c.classList.add('boom');
      const cr = c.getBoundingClientRect(), fr = fx.getBoundingClientRect();
      boom(cr.left - fr.left + cr.width * (side === 'l' ? .8 : .2), cr.top - fr.top + cr.height * .2, side === 'l' ? 1 : -1);
    };
    hero.querySelectorAll('.ch-can').forEach((c) => c.addEventListener('click', () => fire(c.classList.contains('l') ? 'l' : 'r')));
    fireBoth = () => { fire('l'); setTimeout(() => fire('r'), 160); };
    rain = boom.rain;
    // home: the first confetti falls by itself once he's on screen (owner, Dec 2026), a few seconds of it and never the song
    const row = hero.classList.contains('ch-home') && hero.querySelector('.chm-row');
    if (row) new IntersectionObserver((seen, io) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      if (hero.querySelector('.ch-song.on')) return;
      fireBoth(); rain(hero.querySelector('.ch-rib'));
      auto = setTimeout(() => rain(null), 6000);
    }, { threshold: .5 }).observe(row);
  } else hero.querySelectorAll('.ch-can').forEach((c) => c.remove());
  // Confetti drop: the cannons fire, a light confetti rain starts falling from inside the ribbon and keeps going,
  // and the song plays. The same button (now a pause) stops the rain and the song (owner, round 5).
  const song = hero.querySelector('.ch-song');
  if (song) {
    const k = song.dataset.k, S = window.S4Song, rib = hero.querySelector('.ch-rib');
    let pick = null, on = false;
    const ours = () => (pick ? S?.track?.()?.id === 'party:' + pick.url : true);
    const playing = () => { const st = S?.state?.() || {}; return st.who === k && !!st.playing && ours(); };
    S?.preload?.(k);
    loadPartySong().then((p) => { pick = p; });
    const set = (v) => { on = v; song.classList.toggle('on', v); song.setAttribute('aria-label', v ? 'Stop the confetti and the music' : 'Confetti drop: fire the cannons and start the music'); };
    song.addEventListener('click', () => {
      clearTimeout(auto);
      if (on) {                                   // pause: rain off, song off
        set(false); rain?.(null);
        if (playing()) { if (pick) S?.play?.({ id: 'party:' + pick.url, who: k, url: pick.url }); else S?.toggle?.(k); }
        return;
      }
      set(true); fireBoth(); rain?.(rib);
      if (!playing()) {
        if (pick) S?.play?.({ id: 'party:' + pick.url, who: k, url: pick.url, title: pick.title, artist: pick.artist, start: pick.start });
        else S?.toggle?.(k);
      }
    });
  }
  // the banner's cloth ripples
  const hb = hero.querySelector('.ch-hban');
  if (hb) { if (hb.complete && hb.naturalWidth) wave(hb, {}); else hb.addEventListener('load', () => wave(hb, {}), { once: true }); }
}
