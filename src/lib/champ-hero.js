// The champion's hero (owner, Dec 2026): year, CHAMPION ribbon, his dancing avatar between the trophy and that year's banner,
// name, Confetti drop, two cannons = the Champions page. The home page once the title game is final = champHome below.
// Look: src/styles/champ-hero.css (+ champ-card.css); what both do: src/lib/champ-party.js.
//   champHero({ year, key, first, last, team, art, face(style, key), href })
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// drawn like the site's menu / commish icons: white fills, #333 2.4 strokes with round ends, light gray accents (owner: no green)
const cannon = (side) => `<button type="button" class="ch-can ${side}" aria-label="Fire the confetti">
  <svg viewBox="0 0 72 60" aria-hidden="true" style="fill:#fff;stroke:#333;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round">
    <g class="ch-barrel"><g transform="translate(21.4 45) rotate(-36)">
      <rect x="-2" y="-8.5" width="38" height="17" rx="4.5"/>
      <rect x="20" y="-7.3" width="6" height="14.6" style="fill:#bababa;stroke:none"/>
      <rect x="-2" y="-8.5" width="38" height="17" rx="4.5" style="fill:none"/>
      <rect x="34.5" y="-10.6" width="6.4" height="21.2" rx="2.2"/>
      <path d="M45 -8.5l4.2-3.4M46.6 0h5.6M45 8.5l4.2 3.4" style="fill:none;stroke:#bababa;stroke-width:2.6"/>
    </g></g>
    <circle cx="21.4" cy="45.6" r="10.4"/>
    <circle cx="21.4" cy="45.6" r="3.6"/>
    <path d="M6 57.4h34" style="fill:none"/>
  </svg>
</button>`;

// Confetti drop: both cannons, the rain, the song
const drop = (key) => `<button type="button" class="ch-song" data-k="${esc(key)}" aria-label="Confetti drop: fire the cannons and start the music">
      <i class="ch-sp" aria-hidden="true"><svg viewBox="0 0 12 12" class="ch-play"><path d="M3.5 2.2v7.6L9.8 6z" fill="currentColor"/></svg><svg viewBox="0 0 12 12" class="ch-pause"><path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" fill="currentColor"/></svg></i>
      <span><b class="ch-party">Confetti drop</b></span>
    </button>`;

// the champion in the middle under the ribbon, the trophy on his left and that year's banner on his right (owner, round 4).
// The square avatars keep their own rounded box: never clipped to a circle (owner). No banner for the year yet = the team name
// shows under his name instead (.none).
export const champHero = ({ year, key, first, last, team, art, face, href }) => `<section class="ch-hero" data-champ="${esc(year)}-${esc(key)}" aria-label="${esc(year)} champion: ${esc(first)} ${esc(last)}">
  <canvas class="ch-fx" aria-hidden="true"></canvas>
  <div class="ch-yr">${esc(year)}</div>
  <img class="ch-rib" src="${art}ribbon.svg" alt="Champion" width="389" height="79">
  <div class="ch-stage">
    <img class="ch-cup" src="${art}hero-trophy.svg" alt="" width="82" height="148">
    <img class="ch-me" src="${face('avatars-dance', key)}" data-alt="${['avatars-won', 'avatars-motion', 'avatars-profile'].map((s) => face(s, key)).join(' ')}" alt="" width="98" height="105">
    <div class="ch-side"><img class="ch-hban" src="${art}banners/${esc(year)}.svg" alt="${esc(year)} champion banner: ${esc(team)}" width="252" height="380" onerror="if(!this.dataset.f&&/\\.svg$/.test(this.src)){this.dataset.f='1';this.src=this.src.replace(/\\.svg$/,'.webp')}else{this.parentNode.classList.add('none')}"></div>
  </div>
  <div class="ch-who">
    ${first ? `<span class="ch-hfirst">${esc(first)}</span>` : ''}
    <span class="ch-hlast">${href ? `<a href="${href}">${esc(last)}</a>` : esc(last)}</span>
    <span class="ch-hteam">${esc(team)}</span>
    ${drop(key)}
  </div>
  ${cannon('l')}${cannon('r')}
</section>`;

// The home page's version (owner, Dec 2026, his 2025 card): the avatar dead center close under the ribbon with his name, the trophy in a
// thin box on his left, record over average points on his right, both sides the same height (phones: no trophy, the stats under his
// name), then the final score, one small button and Confetti drop between two big cannons. The first confetti falls by itself.
//   champHome({ site (base path, for the phone ribbon: white edge, public/playoffs/), year, key, first, last, art, faces: [urls, best first], record, avg, href, beat (the final score row), more (the button) })
export const champHome = ({ site, year, key, first, last, art, faces, record, avg, href, beat, more }) => `<section class="ch-hero ch-home" data-champ="${esc(year)}-${esc(key)}" aria-label="${esc(year)} champion: ${esc(first)} ${esc(last)}">
  <canvas class="ch-fx" aria-hidden="true"></canvas>
  <div class="chm-in">
    <div class="chm-yr">${esc(year)}</div>
    <picture><source media="(max-width:600px)" srcset="${site}playoffs/champion-ribbon-phone.svg"><img class="ch-rib" src="${art}ribbon.svg" alt="Champion" width="389" height="79"></picture>
    <div class="chm-row">
      <img class="ch-me" src="${faces[0]}" data-alt="${faces.slice(1).join(' ')}" alt="" width="98" height="105">
      <div class="chm-cup"><img src="${art}hero-trophy.svg" alt="" width="82" height="148"></div>
      <div class="chm-stats">${record ? `<div class="chm-st"><small>Record</small><b>${esc(record)}</b></div>` : ''}${avg ? `<div class="chm-st"><small>Avg points</small><b>${esc(avg)}</b></div>` : ''}</div>
      <div class="chm-who">${first ? `<span class="chm-first">${esc(first)}</span>` : ''}<span class="chm-last"><a href="${href}">${esc(last)}</a></span></div>
    </div>
    ${beat}
    ${more}
  </div>
  <div class="chm-fire">${cannon('l')}${drop(key)}${cannon('r')}</div>
</section>`;
