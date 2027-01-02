// Shelf lab: the trophy shelf builder (src/pages/shelf-lab.astro). The kit = 440-data docs/shelf-kit/kit.json
// + one SVG per piece (README there), all cut from the owner's master file in its own units, so a piece's
// x/y/w/h is where it sits on the case artboard. Only the tower's inside is editable (case.inside); the
// side shelves are part of the background.
//   Shelves  move up/down (and a short one slides sideways) in `rules.step` units; their shadow + light
//            move with them, and so does everything sitting on or hanging from them. A move stops where
//            something would no longer fit (an item too tall for its cubby, shelves closer than minGap).
//   Items    kind 'shelf' sits flush on a shelf (bottom minus `base` on the shelf top); slides along it,
//            never off the end, never through a neighbour (trophy shadows may overlap: rules.overlap).
//            An item with `top` in the kit has a flat top other things can stand on (they ride along with it).
//            'hang' (medals) drapes over a shelf's front: ribbon top under the shelf's top stroke (`tuck` above the top). 'wall' hangs on the wood back.
//   Layers   back, wall items, shadows, lights, frame side lines, shelf tap areas, light tap areas, shelf items, shelves, medals, front (the frame).
//   Lights   one per shelf + the crown + each side shelf (case.lightIds.on[i], tap area case.sideStrips[i]). A tap flips
//            that one (S.dark = the ids that are off); the switch turns them all off, or all on when every one is off.
//   Seat     things stand `rules.seat` below a shelf's top line, behind the shelf (it's drawn over them), so they sit in, not on top;
//            background spots use `rules.bgSeat`.
//   Sound    a soft pop when a piece lands (Web Audio, no file).
//   Earned   the Trophies + Medals tabs hold only what the member won (root data-awards, built from past-bank +
//            medals.json): a dated piece from the kit when there is one (trophy-gold-2019), else the blank (`label`)
//            with the year printed on it (a made-up item: id <blank>-<year>, `of` = the blank, `year`). No typed years.
//   Who      the lab's "Shelf of" picker (signed-in member first); each member's layout is kept on its own.
//   Screens  an item with `screen` in the kit (TVs, frames later: a path `d` or a box x/y/w/h in its file's units) takes a
//            photo or GIF behind its glass: tap it > Add photo. The picture fills the screen (cover) under the item's own
//            drawing, so the glare sits on top. Lab: the file is kept in this browser (IndexedDB 'shelf-lab', p.photo = its id).
//   Earned!  a win he hasn't seen yet (not in seen list) pops up one at a time: the piece zooms in over turning rays, a line
//            ("Congratulations on winning the 2025 championship"), Place on shelf (first open spot, top shelf down) or Later
//            (it waits in the tray). First open of a member marks everything he has as seen. Lab: localStorage
//            'shelf-lab-seen:<key>' (the "Test a win" button was taken out, owner Dec 2026); on profiles the seen list goes on his account.
//   Saving   (migration 064, member_shelves) every change saves a DRAFT on his account (shelf_save, a moment after the last
//            change) and on this device (localStorage 'shelf-lab:<key>' with its time; the newer of the two opens). Publish
//            copies it to PUBLISHED = what the profile's SHELF drawer shows. Only the member himself, or the commish, may save.
//   Who      signed in = your own shelf; the commish gets a "Shelf of" picker (?who=<key> opens one). Logged out = a log-in card.
//            Localhost only: ?me=<key> plays that member (saves stay on the device).
//   Drawer   root data-embed="1" (profiles/[key].astro): view only, his published shelf, else his built file; neither =
//            an 'sk-empty' event so the drawer shows the old picture shelf. Lights still flip there, nothing is saved.
//   Playroom root data-play (src/pages/playroom/shelf.astro, owner Jan 2027): a kid's own shelf. No log in, nothing leaves the device
//            (localStorage 'play-shelf:<id>', photos in IndexedDB), starts empty, every piece as often as they like, no earned
//            pop-ups. data-play = what's left out of the tray (PLAYROOM.shelf in league.js). Names + Clear = play-shelf.js.
// Undo / Back to the original. Lights on/off.
import { sb, currentMember } from './supabase.js';
import { effectSound } from './audio-mix.js';
import { panNav } from './shelf-pan.js';
const root = document.getElementById('sk');
const KIT = root.dataset.kit;
const PLAY = root.dataset.play ? JSON.parse(root.dataset.play) : null;
const LS = PLAY ? 'play-shelf' : 'shelf-lab';
const lsKey = () => LS + ':' + who;
const NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const stage = $('skStage'), tray = $('skTray'), tiles = $('skTiles'), cats = $('skCats'), head = $('skHead'), pop = $('skPop'), hint = $('skHint'), bin = $('skBin');

let SIDE = [], kit, IN, R, S, svg, L = {}, hist = [], sel = null, armed = null, drag = null, tab = 'trophy', sub = 'all', home = true, who = null, MINE = [];
const AW = JSON.parse(root.dataset.awards || '{}');
const RIVALS = JSON.parse(root.dataset.rivals || '[]');
const EMBED = root.dataset.embed === '1';
// Trophy room (src/pages/shelf-view.astro, one per frame): data-frame="room" | "tower" = always that view, as wide as the frame
const FRAME = root.dataset.frame || '';
const Q = new URLSearchParams(location.search);
let ME = null, SRV = null, PUBJ = null, saveT = 0, saving = null;
const ITEM = {};
if (!FRAME && !EMBED) panNav(root, { host: tray, swipe: false });   // phones, editing: look at each wall (phonePan)
// mini fridges (kit case.fridge): the layout keeps room.fridge[side] = { sh: [top, middle] } (shelf tops in the fridge art's
// units, null = taken out); the door and the inside lights are just for fun, never saved (closed + off on every open)
let FR = null;
const FG = {}, CABB = {}, FS = { L: { open: false, lit: [0, 0, 0] }, R: { open: false, lit: [0, 0, 0] } };
const SIDES = ['L', 'R'];
const el = (tag, at = {}, kids = []) => { const e = document.createElementNS(NS, tag); for (const k in at) if (at[k] != null) e.setAttribute(k, at[k]); kids.forEach((c) => e.appendChild(c)); return e; };
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const snap = (v) => Math.round(v / R.step) * R.step;

// ---------- loading: every piece becomes a <symbol> in master units (ids prefixed sk-<piece>-, so two files'
// gradients with the same id never cross: the back's cabinet glass picked up an item's red once) ----------
const prefix = (t, k) => { const P = 'sk-' + k + '-'; return t.replace(/\bid="([^"]+)"/g, `id="${P}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${P}$1)`).replace(/href="#([^"]+)"/g, `href="#${P}$1"`); };
async function load() {
  kit = await fetch(KIT + 'kit.json', { cache: 'no-cache' }).then((r) => r.json());
  IN = kit.case.inside; R = kit.rules;
  kit.items.forEach((it) => { ITEM[it.id] = it; });
  // a size variant (`of` + `scale`): the same drawing at another size, the way a member's shelf was drawn (Gangus's smaller plant)
  kit.items.filter((it) => it.of && it.scale && ITEM[it.of]).forEach((it) => {
    const b = ITEM[it.of], k = it.scale, s = (v) => (Array.isArray(v) ? v.map((n) => +(n * k).toFixed(2)) : v == null ? v : +(v * k).toFixed(2));
    const v = { ...b, cat: b.cat, sub: b.sub, ...it, w: s(b.w), h: s(b.h), base: s(b.base || 0), foot: s(b.foot), top: s(b.top), mouth: s(b.mouth), dip: s(b.dip) };
    delete v.label; delete v.many; delete v.screen;
    Object.assign(it, v); ITEM[it.id] = it;
  });
  await rivalItems();
  const parts = { back: kit.case.back, front: kit.case.front, ...(kit.case.glass ? { glass: kit.case.glass } : {}), 'crown-shadow': kit.case.fixed.shadow, 'crown-on': kit.case.fixed.lightOn, 'crown-off': kit.case.fixed.lightOff };
  const shelfKeys = new Set();
  for (const t in kit.shelves) for (const p of ['shelf', 'shadow', 'lightOn', 'lightOff']) { parts[t + '-' + p] = kit.shelves[t][p]; shelfKeys.add(t + '-' + p); }
  kit.items.filter((it) => !it.of).forEach((it) => { parts['i-' + it.id] = it; });
  RV.forEach((it) => { parts['i-' + it.id] = it; });
  const texts = await Promise.all(Object.entries(parts).map(([k, p]) => fetch(KIT + p.file).then((r) => r.text()).then((t) => [k, prefix(t, k)])));
  const box = kit.case.box;
  svg = el('svg', { class: 'sk-svg', 'aria-label': 'Trophy shelf', role: 'img' });
  const defs = el('defs');
  defs.appendChild(el('clipPath', { id: 'sk-inside' }, [el('rect', { x: IN.x0 - 3, y: IN.top - 12, width: IN.x1 - IN.x0 + 6, height: IN.bottom - IN.top + 12 })]));
  svg.appendChild(defs);
  const dp = new DOMParser();
  const inline = {};
  for (const [k, t] of texts) {
    const doc = dp.parseFromString(t, 'image/svg+xml').documentElement;
    if (k === 'back' || k === 'front' || k === 'glass') { inline[k] = doc; continue; }
    // shelf art stretches sideways (a small shelf can be any width), so its symbols don't keep their aspect
    const s = el('symbol', { id: 'sym-' + k, viewBox: doc.getAttribute('viewBox'), overflow: 'visible', ...(shelfKeys.has(k) ? { preserveAspectRatio: 'none' } : {}) });
    [...doc.childNodes].forEach((n) => s.appendChild(document.importNode(n, true)));
    defs.appendChild(s);
    // a hanging piece's own drop shadow (kit `shadow` = its group id) gets a symbol of its own, so it can be cut off at the
    // shelf's bottom edge and look like it falls from behind the shelf (owner: no gap of light under the countertop);
    // `<id>x` in that group = extra shadow running up behind the shelf, hidden in the file so the tray picture keeps its look
    const it = parts[k]; const hs = it?.shadow && s.querySelector('#' + CSS.escape(`sk-${k}-${it.shadow}`));
    if (hs) {
      const t = el('symbol', { id: 'sym-' + k + '-hs', viewBox: s.getAttribute('viewBox'), overflow: 'visible' });
      hs.remove(); hs.removeAttribute('id'); t.appendChild(hs);
      const x = hs.querySelector('#' + CSS.escape(`sk-${k}-${it.shadow}x`)); if (x) { x.style.opacity = ''; x.removeAttribute('id'); }
      defs.appendChild(t);
    }
  }
  const nest = (doc, p) => { const g = el('svg', { x: p.x, y: p.y, width: p.w, height: p.h, viewBox: doc.getAttribute('viewBox'), overflow: 'visible' }); [...doc.childNodes].forEach((n) => g.appendChild(document.importNode(n, true))); return g; };
  // The room's own pieces go in flat (no nested <svg>) when they're drawn in master units: a nested <svg> is its own
  // blend group, so his multiply gradients (cabinet panes, the shading beside the tower) had nothing under them to darken.
  const flat = (doc, p) => { const v = (doc.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number); if (v.length !== 4 || [p.x, p.y, p.w, p.h].some((n, i) => Math.abs(n - v[i]) > 0.01)) return [nest(doc, p)]; return [...doc.childNodes].map((n) => document.importNode(n, true)); };
  svg.appendChild(L.back = el('g', {}, flat(inline.back, kit.case.back)));
  // the mini fridges (owner, Dec 2026): either lower cabinet can be swapped for one, drawn in the room right where that
  // cabinet is (so it tucks behind the tower the same way); the cabinet is hidden while the fridge is in
  FR = kit.case.fridge || null;
  if (FR) await Promise.all(['L', 'R'].map(async (sd) => {
    const f = FR[sd]; if (!f) return;
    const t = await fetch(KIT + f.file).then((r) => (r.ok ? r.text() : null)).catch(() => null); if (!t) return;
    const doc = dp.parseFromString(prefix(t, 'fr' + sd), 'image/svg+xml').documentElement;
    const g = el('g', { class: 'sk-fr', transform: `translate(${f.x} ${f.y})`, style: 'display:none' });
    [...doc.childNodes].forEach((n) => { const m = document.importNode(n, true); if (m.localName === 'defs') [...m.childNodes].forEach((d) => defs.appendChild(d)); else if (m.nodeType === 1) g.appendChild(m); });
    // owner (Dec 2026): a soft shadow over the fridge's side by the tower pushes it back so the shelf stays the focus
    // (kit case.fridge.shade = [how far it reaches, darkest alpha], from the tower's edge = case.fridge.cut)
    const sh = FR.shade || [80, 0.45], c = FR.cut?.[sd]; if (c != null && sh[0] > 0) {
      const ex = c - f.x, x0 = sd === 'R' ? ex : ex - sh[0], gid = 'sk-frshade-' + sd;
      defs.appendChild(el('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: ex, y1: 0, x2: sd === 'R' ? ex + sh[0] : ex - sh[0], y2: 0 }, [el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': sh[1] }), el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0 })]));
      g.appendChild(el('rect', { class: 'sk-frshade', x: x0, y: f.hit[1], width: sh[0], height: f.hit[3] + 8 - f.hit[1], fill: `url(#${gid})`, 'pointer-events': 'none' }));
    }
    FG[sd] = g;
  }));
  // background pieces (side shelves, behind the cabinet glass): darker, and the glass + door frames go over them
  BGS().forEach((b) => { if (b.clip) defs.appendChild(el('clipPath', { id: 'sk-clip-' + b.id }, [el('rect', { x: b.clip[0], y: b.clip[1], width: b.clip[2], height: b.clip[3] })])); });
  // background spots get a shadow over the pieces (`shade` = [dark x, light x, dark alpha, light alpha]): a gradient laid over the pieces
  // only (masked by their own outline), darkest by the tower, so they sit back like the rest of the room
  if (BGS().some((b) => b.shade)) defs.appendChild(el('filter', { id: 'sk-white' }, [el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0' })]));
  BGS().filter((b) => b.shade).forEach((b) => {
    defs.appendChild(el('linearGradient', { id: 'sk-shade-' + b.id, gradientUnits: 'userSpaceOnUse', x1: b.shade[0], y1: 0, x2: b.shade[1], y2: 0 }, [el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': b.shade[2] ?? 0.62 }), el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': b.shade[3] ?? 0.3 })]));
    defs.appendChild(el('mask', { id: 'sk-mask-' + b.id, maskUnits: 'userSpaceOnUse', x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1] }, [el('use', { href: '#sk-bgg-' + b.id, filter: 'url(#sk-white)' })]));
  });
  // side-wall pieces go INTO the room drawing, right after the walls (kit case.sideWallsAt = the first part drawn over them:
  // the side shelves), so the side shelves' shadows + glow, the cabinets and their shadows all fall over them like the
  // rest of the room (owner, Dec 2026: a frame there looked too bright). Those parts never take a tap.
  // A shadow is laid over the pieces only (masked by their outline), darkest up under the cabinets (kit case.sideShade =
  // [top y, bottom y, top alpha, bottom alpha]), like the background spots' `shade`.
  L.sidew = el('g', { class: 'sk-sidew', id: 'sk-sidew' });
  const sws = [L.sidew];
  { const sh = kit.case.sideShade || [440, 640, 0.6, 0.25], bx = kit.case.box;
    defs.appendChild(el('filter', { id: 'sk-white2' }, [el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0' })]));
    defs.appendChild(el('linearGradient', { id: 'sk-shade-sidew', gradientUnits: 'userSpaceOnUse', x1: 0, y1: sh[0], x2: 0, y2: sh[1] }, [el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': sh[2] }), el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': sh[3] })]));
    defs.appendChild(el('mask', { id: 'sk-mask-sidew', maskUnits: 'userSpaceOnUse', x: bx[0], y: bx[1], width: bx[2] - bx[0], height: bx[3] - bx[1] }, [el('use', { href: '#sk-sidew', filter: 'url(#sk-white2)' })]));
    sws.push(el('rect', { x: bx[0], y: bx[1], width: bx[2] - bx[0], height: bx[3] - bx[1], fill: 'url(#sk-shade-sidew)', mask: 'url(#sk-mask-sidew)', 'pointer-events': 'none' })); }
  { const at = L.back.querySelector('#sk-back-' + CSS.escape(kit.case.sideWallsAt || 'm'));
    if (at) { sws.forEach((n) => at.parentNode.insertBefore(n, at)); for (let n = at; n; n = n.nextElementSibling) n.setAttribute('pointer-events', 'none'); }
    else sws.forEach((n) => svg.appendChild(n)); }
  svg.appendChild(L.bg = el('g', { class: 'sk-bg' }));
  if (inline.glass) svg.appendChild(el('g', { 'pointer-events': 'none' }, flat(inline.glass, kit.case.glass)));
  // fridges go over the glass layer (owner, Dec 2026): the shading strips beside the tower run down past the counters and
  // fell across a fridge; the fridge stands in front of them (its own shadow file shades it by the tower)
  // each is cut at the tower's side (kit case.fridge.cut = the tower's outer x on that side), so the tower still covers its back edge
  SIDES.forEach((sd) => {
    if (!FG[sd]) return; const c = FR.cut?.[sd]; if (c == null) { svg.appendChild(FG[sd]); return; }
    const bx = kit.case.box, x0 = sd === 'L' ? bx[0] : c, x1 = sd === 'L' ? c : bx[2];
    defs.appendChild(el('clipPath', { id: 'sk-frclip-' + sd, clipPathUnits: 'userSpaceOnUse' }, [el('rect', { x: x0, y: bx[1], width: x1 - x0, height: bx[3] - bx[1] })]));
    svg.appendChild(el('g', { 'clip-path': `url(#sk-frclip-${sd})` }, [FG[sd]]));
  });
  // the side lights painted into the background follow the Lights switch too
  SIDE = (kit.case.lightIds?.on || []).map((id) => { const e = L.back.querySelector('#sk-back-' + id); e?.classList.add('sk-lt', 'sk-on'); return e; });
  svg.appendChild(L.wall = el('g'));
  // shadows + lights never catch taps (wall items under them stay pickable)
  svg.appendChild(el('g', { 'clip-path': 'url(#sk-inside)', 'pointer-events': 'none' }, [L.shadow = el('g'), L.light = el('g')]));
  // The frame's two side lines (case.sideLines) sit under the shelves; the rest of the frame stays on top.
  const front = nest(inline.front, kit.case.front), sides = front.cloneNode(true), sl = '#sk-front-' + (kit.case.sideLines || 'cj');
  front.querySelector(sl)?.remove();
  const keep = sides.querySelector(sl);
  if (keep) { sides.replaceChildren(keep); svg.appendChild(el('g', { 'pointer-events': 'none' }, [sides])); }
  // Shelf pieces stand a touch INTO the shelf with the shelf drawn in front (owner, Dec 2026: no gap under them), so the
  // shelf art sits over the items but never takes a tap: its tap areas (L.shit) and the light strips sit under the items.
  svg.appendChild(L.shit = el('g'));
  svg.appendChild(L.lit = el('g'));
  svg.appendChild(L.item = el('g'));
  svg.appendChild(L.shelf = el('g', { 'pointer-events': 'none' }));
  svg.appendChild(L.hang = el('g'));
  svg.appendChild(L.front = el('g', { 'pointer-events': 'none' }, [front]));
  const bx = kit.case.box;
  svg.appendChild(el('rect', { class: 'sk-veil', x: bx[0], y: bx[1], width: bx[2] - bx[0], height: bx[3] - bx[1], 'pointer-events': 'none' }));
  svg.appendChild(L.ui = el('g'));
  $('skLoad').remove();
  stage.prepend(svg);
  fit(); pinTray();
  kit.items.filter((it) => it.label).forEach((b) => Object.values(AW).flat().forEach((a) => { if (BLANK[a[0]] === b.id) award(a); }));
  wire();
  root.dataset.mode = MODE;
  await pickWho();
  if (S) flicker();
}
// ---------- traveling trophies: the Squid Game belt (kit 'squid-belt') + each rivalry's trophy ----------
// The rivalry trophies use the Rivalry page's cup art (440-data rivalry/trophies/<key>-cup.svg) at RV_H units tall until the
// owner sends shelf-size pieces (a kit item 'rival-<key>' wins when there is one).
const RV = [], RV_H = 90;
async function rivalItems() {
  await Promise.all(RIVALS.map(async (r) => {
    if (ITEM['rival-' + r.key]) { ITEM['rival-' + r.key].rival = r; return; }
    const file = '../rivalry/trophies/' + r.key + '-cup.svg';
    const t = await fetch(KIT + file).then((x) => (x.ok ? x.text() : '')).catch(() => '');
    const vb = (t.match(/viewBox="([^"]+)"/) || [])[1]?.split(/[\s,]+/).map(Number); if (!vb) return;
    const k = RV_H / vb[3], w = +(vb[2] * k).toFixed(2);
    const it = { id: 'rival-' + r.key, file, w, h: RV_H, name: r.trophy, kind: 'shelf', cat: 'trophy', base: 0, foot: [w * 0.15, w * 0.85], rival: r };
    RV.push(it); ITEM[it.id] = it;
  }));
}

// ---------- earned trophies + medals ----------
const BLANK = { '1st': 'trophy-gold', '2nd': 'trophy-silver', '3rd': 'trophy-bronze', dk: 'dk-trophy', plate: 'plate', QB: 'medal-qb', RB: 'medal-rb', WR: 'medal-wr', TE: 'medal-te' };
const NAME = { '1st': 'Gold trophy', '2nd': 'Silver trophy', '3rd': 'Bronze trophy', dk: 'DraftKings trophy', plate: 'Plate', QB: 'QB medal', RB: 'RB medal', WR: 'WR medal', TE: 'TE medal' };   // the kit's own names
// the piece for one award: the kit's own dated art (the 2024 title = the big league trophy), else the blank + its year
// The big black league trophy belongs to the CURRENT champion only (owner): the latest title year in the data. Every other
// title, his own older ones included, is a gold cup. Art: champ-trophy-<year> from the kit, else a blank 'champ-trophy'
// (with `label`) if the kit has one, else the gold cup until that art comes.
const CHAMP_YEAR = Math.max(0, ...Object.values(AW).flat().filter((a) => a[0] === '1st').map((a) => a[1]));
function award([k, y, kept]) {
  if (k === 'squid') return ITEM['squid-belt'] ? { ...ITEM['squid-belt'], year: undefined, held: y, kept } : null;
  if (k.startsWith('rv:')) { const it = ITEM['rival-' + k.slice(3)]; return it ? { ...it, held: y, kept } : null; }
  if (k === '1st' && y === CHAMP_YEAR) {
    if (ITEM['champ-trophy-' + y]) return ITEM['champ-trophy-' + y];
    const b = ITEM['champ-trophy']; if (b?.label) { const id = 'champ-trophy-' + y; return (ITEM[id] = { ...b, id, of: b.id, year: String(y), name: y + ' Champion trophy', many: undefined }); }
  }
  const id = BLANK[k] + '-' + y; if (ITEM[id] && !ITEM[id].of) return ITEM[id];
  const b = ITEM[BLANK[k]]; if (!b) return null;
  const it = { ...b, id, of: b.id, year: String(y), name: y + ' ' + NAME[k] }; delete it.many;
  return (ITEM[id] = it);
}
const ORDER = Object.keys(BLANK);
const rank = (a) => (a[0] === 'squid' ? ORDER.length : a[0].startsWith('rv:') ? ORDER.length + 1 : ORDER.indexOf(a[0]));
// plus any kit piece drawn for one member only (`who`, e.g. Scarpitti's 2018 Champion banner): his alone, in his Trophies tab
const earned = (k) => [...(AW[k] || []).slice().sort((a, b) => rank(a) - rank(b) || b[1] - a[1]).map(award).filter(Boolean), ...(kit?.items || []).filter((it) => it.who === k)];
const sym = (it) => 'i-' + (it.of || it.id);
const yearOf = (it, p) => it.year || p?.label;
// a tray / lift picture: the kit file, or for a made-up piece the blank's drawing with its year on it
function pic(it) {
  if (!it.of || !it.label) return `<img src="${KIT + it.file}" alt="" draggable="false">`;
  const l = it.label;
  return `<svg viewBox="0 0 ${it.w} ${it.h}" aria-hidden="true"><use href="#sym-${sym(it)}" width="${it.w}" height="${it.h}"/><text class="sk-year" x="${l.x}" y="${l.y}" font-size="${l.size}" fill="${l.fill}" text-anchor="middle"${l.italic ? ' font-style="italic"' : ''}>${it.year}</text></svg>`;
}
// Tray tiles (owner, Dec 2026): no drop shadow and the piece centered over its name. The files bake their shadow in as a
// dark see-through copy of the shape set off to one side, so a dark, faint, stroke-less shape that mostly lies off the rest
// of the drawing (sampled with elementsFromPoint) is taken out of a tray-only copy of the symbol; shading laid over the piece
// stays. The tile's view box is cut to what's left. Worked out once per piece in an invisible measuring <svg>.
const TRAY = {};
let meter = null;
function trayBox(k) {
  if (TRAY[k] !== undefined) return TRAY[k];
  const src = svg?.isConnected && document.getElementById('sym-' + k); if (!src) return null;   // not drawn yet: try again next time
  const vb = (src.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number); if (vb.length !== 4) return (TRAY[k] = null);
  if (src.querySelector('animateMotion')) return (TRAY[k] = null);   // walks about its box (the spider): keep the whole box
  const Z = Math.min(8, 400 / Math.max(vb[2], vb[3]));   // drawn big enough to sample
  if (!meter) { meter = el('svg', { 'aria-hidden': 'true' }); document.body.appendChild(meter); }
  meter.setAttribute('style', `position:fixed;left:0;top:0;opacity:0;z-index:2147483647;pointer-events:auto;width:${vb[2] * Z}px;height:${vb[3] * Z}px`);
  meter.setAttribute('viewBox', vb.join(' '));
  const g = el('g'); [...src.childNodes].forEach((n) => g.appendChild(n.cloneNode(true))); meter.replaceChildren(g);
  const o = meter.getBoundingClientRect();
  const dark = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return false; const v = m[1].split(',').map(Number); return v[0] < 64 && v[1] < 64 && v[2] < 64 && (v[3] == null || v[3] > 0); };
  const opa = (n) => { let a = +getComputedStyle(n).fillOpacity; for (let e = n; e && e !== g; e = e.parentNode) a *= +getComputedStyle(e).opacity; return a; };
  const shapes = [...g.querySelectorAll('path,rect,polygon,ellipse,circle,polyline,image')].filter((n) => !n.closest('defs,clipPath,mask,symbol,pattern,linearGradient,radialGradient'));
  const cand = new Set(), solid = [];
  shapes.forEach((n) => {
    const st = getComputedStyle(n), r = n.getBoundingClientRect(); if (!(r.width || r.height) || st.display === 'none') return;
    if (dark(st.fill) && (st.stroke === 'none' || +st.strokeWidth === 0 || dark(st.stroke)) && opa(n) < 0.7) cand.add(n); else solid.push(n);
  });
  const ub = (ns) => ns.reduce((a, n) => { const r = n.getBoundingClientRect(); return r.width || r.height ? [Math.min(a[0], r.left), Math.min(a[1], r.top), Math.max(a[2], r.right), Math.max(a[3], r.bottom)] : a; }, [1e9, 1e9, -1e9, -1e9]);
  const sb = ub(solid), tol = Math.max(sb[2] - sb[0], sb[3] - sb[1]) * 0.015;
  const cut = [];
  cand.forEach((n) => {
    const r = n.getBoundingClientRect(); let on = 0, off = 0;
    // drawn under everything (before the first solid shape), or reaching past the rest of the drawing (the offset copy) = shadow
    if (solid[0] && n.compareDocumentPosition(solid[0]) & Node.DOCUMENT_POSITION_FOLLOWING) { cut.push(n); return; }
    if (r.left < sb[0] - tol || r.top < sb[1] - tol || r.right > sb[2] + tol || r.bottom > sb[3] + tol) { cut.push(n); return; }
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
      const hit = document.elementsFromPoint(r.left + (r.width * i) / 10, r.top + (r.height * j) / 10);
      if (!hit.includes(n)) continue; on++;
      if (!hit.some((h) => h !== n && g.contains(h) && !cand.has(h))) off++;
    }
    if (on && off / on > 0.12) cut.push(n);
  });
  const u = ub([...solid, ...[...cand].filter((n) => !cut.includes(n))]);
  cut.forEach((n) => n.remove());
  meter.setAttribute('style', 'position:fixed;left:-99999px;top:0;opacity:0;pointer-events:none');
  if (u[0] > u[2]) { meter.replaceChildren(); return (TRAY[k] = null); }
  const m = (v, i) => (v - (i % 2 ? o.top : o.left)) / Z + vb[i % 2];
  const x0 = m(u[0], 0), y0 = m(u[1], 1), x1 = m(u[2], 0), y1 = m(u[3], 1);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.03;   // room for the outline strokes
  const box = [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2].map((v) => +v.toFixed(2));
  let id = 'sym-' + k;
  if (cut.length) { id += '-t'; const t = el('symbol', { id, viewBox: vb.join(' '), overflow: 'visible' }); [...g.childNodes].forEach((n) => t.appendChild(n)); svg.querySelector('defs').appendChild(t); }
  meter.replaceChildren();
  return (TRAY[k] = { id, box, w: vb[2], h: vb[3], x: vb[0], y: vb[1] });
}
// a tray tile's picture: trayBox's shadow-free copy, cut to the drawing; falls back to pic()
function trayPic(it) {
  const t = trayBox(sym(it)); if (!t) return pic(it);
  const l = it.of && it.label;
  const yr = l ? `<text class="sk-year" x="${l.x}" y="${l.y}" font-size="${l.size}" fill="${l.fill}" text-anchor="middle"${l.italic ? ' font-style="italic"' : ''}>${it.year}</text>` : '';
  const w = it.w, h = it.h, sx = w / t.w, sy = h / t.h;
  const b = [t.box[0] - t.x, t.box[1] - t.y, t.box[2], t.box[3]].map((v, i) => +(v * (i % 2 ? sy : sx)).toFixed(2));
  return `<svg viewBox="${b.join(' ')}" aria-hidden="true"><use href="#${t.id}" width="${w}" height="${h}"/>${yr}</svg>`;
}
// Whose shelf. Drawer: the profile's member. Lab: your own; the commish picks anyone (?who=, else the last pick, else his own).
async function whoAmI() {
  const dev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && Q.get('me');
  if (dev) return { key: dev, is_commish: dev === 'schilling', dev: true };
  try { return await currentMember(); } catch { return null; }
}
const nameOf = (k) => String((window.S4_PROFILE_NAMES || {})[k] || k);
async function pickWho() {
  if (PLAY) { who = root.dataset.who; root.addEventListener('sk-who', (e) => { who = e.detail; load2(); }); await load2(); setMode('edit'); return; }
  if (EMBED) { who = root.dataset.who; return load2(); }
  ME = await whoAmI();
  if (!ME) { root.dataset.gate = '1'; $('skGate').hidden = false; return; }
  const keys = Object.keys(window.S4_PROFILE_NAMES || AW).filter((k) => k in AW || (window.S4_PROFILE_KEYS || []).includes(k));
  const list = [...new Set([...keys, ...Object.keys(AW), ME.key])].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const ask = Q.get('who');
  if (ME.is_commish) {
    who = [ask, localStorage.getItem(LS + '-who'), ME.key].find((k) => k && list.includes(k));
    const sel = $('skWho'); $('skWhoL').hidden = false;
    sel.replaceChildren(...list.map((k) => { const o = document.createElement('option'); o.value = k; o.textContent = nameOf(k).toUpperCase(); return o; }));
    sel.value = who;
    sel.onchange = async () => { await flush(); who = sel.value; try { localStorage.setItem(LS + '-who', who); } catch {} whoBits(); load2(); };
  } else {
    who = ME.key;
    if (ask && ask !== who) say('You can only edit your own shelf', 2600);
  }
  whoBits();
  await load2();
  if (Q.has('edit')) setMode('edit');
}
// the lab's back link + subtitle follow whose shelf is open
function whoBits() {
  const bk = $('skBack'); if (bk) { bk.href = bk.getAttribute('href').replace(/profiles\/.*$/, 'profiles/' + who + '/'); bk.hidden = !(window.S4_PROFILE_KEYS || []).includes(who); }
  const sub = $('skSub'); if (sub) sub.textContent = who === ME.key ? "Build your shelf. It saves as a draft as you go; Publish puts it in your profile's SHELF drawer." : `Editing ${nameOf(who)}'s shelf (commish). It saves as his draft; Publish puts it in his SHELF drawer.`;
}
async function load2() {
  MINE = PLAY ? kit.items.filter((it) => ['trophy', 'medal'].includes(it.cat) && kidOK(it)) : earned(who); hist = []; sel = null; armed = null; pop.hidden = true; if ($('skUndo')) $('skUndo').disabled = true;
  if (PLAY) {
    S = read()?.s || fresh(); S.items = S.items.filter((p) => kidOK(ITEM[p.id]));
    S.items = S.items.filter((p) => p.on === 'wall' || placeOf(S, p));
    render(); drawTray(); status(); return;
  }
  const [, srv] = await Promise.all([getBuilt(who), getSrv(who)]);
  SRV = srv;
  const pub = srv?.published ? clean(srv.published) : null;
  PUBJ = pub ? canon(tidy(pub)) : null;
  let st;
  if (EMBED) st = pub ? JSON.parse(JSON.stringify(pub)) : BUILT[who] ? start() : null;
  else {
    const loc = read(), d = srv?.draft ? clean(srv.draft) : null, da = srv?.draft_at ? Date.parse(srv.draft_at) : 0;
    st = (loc && (!d || loc.at > da) ? loc.s : d) || pub || start();
  }
  if (!st) { S = null; root.dispatchEvent(new CustomEvent('sk-empty')); return; }
  S = st; const was0 = JSON.stringify(S.items);
  tidy(S);
  if (JSON.stringify(S.items) !== was0 && !EMBED) save();
  if (svg) { render(); drawTray(); }
  if (!EMBED) { newWins(); status(); }
}
// the Playroom's tray: no beer, bottles or the guys' own pieces (`who`), nor anything on the list in league.js
const kidOK = (it) => !!it && !it.who && !(PLAY.subs || []).includes(it.sub) && !(PLAY.hide || []).includes(it.id) && !(PLAY.only?.[it.sub] && !PLAY.only[it.sub].includes(it.id)) && !/^(plate|champ-trophy)-\d/.test(it.id);
// a layout from the database: drop shelf types / pieces the kit no longer has, and anything left with nothing under it
function clean(x) {
  let st; try { st = JSON.parse(JSON.stringify(x)); } catch { return null; }
  if (!st || !Array.isArray(st.shelves) || !Array.isArray(st.items)) return null;
  st.dark = Array.isArray(st.dark) ? st.dark : [];
  st.shelves = st.shelves.filter((o) => o && kit.shelves[o.type]);
  unalias(st);
  st.items = st.items.filter((o) => o && ITEM[o.id]);
  st.items = st.items.filter((o) => o.on === 'wall' || placeOf(st, o));
  return st;
}
// the same layout always gives the same string (the database hands keys back in its own order)
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
const getSrv = (k) => sb.rpc('shelf_load', { k }).then(({ data, error }) => (error ? null : data)).catch(() => null);
// ---------- saving: a draft on his account (a moment after the last change) + this device; Publish = the drawer ----------
async function push(publish) {
  clearTimeout(saveT); saveT = 0;
  if (EMBED || PLAY || !S) return false;
  if (!ME || ME.dev) { status(publish ? 'Publishing needs a real log in. Saved on this device.' : null); return false; }
  const k = who, layout = JSON.parse(JSON.stringify(S));
  state(publish ? 'Publishing…' : 'Saving…');
  const run = sb.rpc('shelf_save', { k, layout, publish: !!publish }).then(({ error }) => !error).catch(() => false);
  saving = run; const ok = await run; if (saving === run) saving = null;
  if (k !== who) return ok;
  if (!ok) { state("Couldn't save to your account just now. It's kept on this device.", 'err'); return false; }
  SRV = { ...(SRV || {}), draft: layout };
  if (publish) PUBJ = canon(layout);
  status(); return true;
}
const flush = () => (saveT ? push() : saving || Promise.resolve());
function state(t, cls) { const e = $('skState'); if (!e) return; e.hidden = !t; e.textContent = t || ''; e.className = 'sk-state' + (cls ? ' ' + cls : ''); }
function status(note) {
  if (PLAY) return state('Saved on this device', 'ok');
  const b = $('skPub'); if (!b || !S) return;
  const same = PUBJ && canon(S) === PUBJ;
  b.disabled = !!same || !ME || ME.dev; b.textContent = same ? 'Published' : 'Publish';
  if (note) return state(note);
  if (!ME || ME.dev) return state('Saved on this device only (test log in)');
  const his = who === ME.key ? 'your' : nameOf(who) + "'s";
  state(same ? `Published · this is what's in ${his} drawer` : PUBJ ? 'Draft saved · changes not published yet' : `Draft saved · not published yet (${his} drawer shows the original)`, same ? 'ok' : '');
}
// what he holds now decides what stays up: trophies + medals he didn't win (or no longer holds) go back, with what stood on them
// kit.alias: a retired id -> its new id, or [new id, shift] for a piece whose box was cut (the NES lost its cord): it stays where it was
function unalias(st) {
  const AL = kit.alias || {};
  st.items.forEach((p) => { const a = p && AL[p.id]; if (!a) return; if (Array.isArray(a)) { p.id = a[0]; if (p.dx != null) p.dx = +(p.dx + a[1]).toFixed(2); else if (p.x != null) p.x += a[1]; } else p.id = a; });
}
function tidy(st) {
  const ok = new Set(MINE.map((it) => it.id));
  // retired kit ids (kit.alias, e.g. the old "-small" copies that became the only size) keep their spot
  unalias(st);
  // his reign is over: the big trophy on his shelf turns into that year's gold cup, in the same spot when it fits
  st.items.forEach((p) => { const m = p.id.match(/^champ-trophy-(\d{4})$/); const cup = m && 'trophy-gold-' + m[1];
    if (m && !ok.has(p.id) && ok.has(cup) && !st.items.some((o) => o.id === cup)) { const was = p.id; p.id = cup; if (!itemOK(st, p, p.uid)) p.id = was; } });
  const bad = st.items.filter((p) => (['trophy', 'medal'].includes(ITEM[p.id]?.cat) && !ok.has(p.id)) || (ITEM[p.id]?.who && ITEM[p.id].who !== who)).map((p) => p.uid);   // a kit piece with `who` is his alone
  if (bad.length) { const all = [...bad]; bad.forEach((u) => all.push(...deps(st, u))); st.items = st.items.filter((p) => !all.includes(p.uid)); }
  st.items = st.items.filter((p) => ITEM[p.id]);
  return st;
}

// ---------- "You earned it" ----------
const seenKey = () => LS + '-seen:' + who;
const getSeen = () => { try { return JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch { return null; } };
const setSeen = (a) => { try { localStorage.setItem(seenKey(), JSON.stringify(a)); } catch {} };
const seenId = (it) => (it.held ? it.id + '@' + it.held : it.id);   // a traveling trophy is news each time he takes it
const markSeen = (id) => { const a = getSeen() || []; if (!a.includes(id)) setSeen([...a, id]); };
let earnQ = [], AWID = {};   // AWID: a piece's seen id -> the award's id in the database ('plate:2026')
let winNo = 0;
async function newWins() {
  earnQ = []; earnEl?.remove(); earnEl = null; AWID = {};
  const no = ++winNo, w = who;
  (AW[w] || []).forEach((a) => { const it = award(a); if (it) AWID[seenId(it)] = a[0] + ':' + a[1]; });
  const seen = getSeen();
  if (!seen) setSeen(MINE.map(seenId));   // first visit on this device: what he already has isn't news
  // his own shelf: the account knows which awards he has seen the pop-up for, on any device (migration 074)
  const mine = !EMBED && ME && !ME.dev && w === ME.key;
  const { data } = mine ? await sb.rpc('shelf_awards_mine').then((r) => r, () => ({ data: null })) : { data: null };
  if (no !== winNo) return;   // another shelf was opened meanwhile
  readyReqs();
  const srv = new Map((data || []).map((r) => [r.award, r.seen]));
  // a reign that ended turned his big trophy into a gold cup: that's not news
  if (seen) MINE.forEach((it) => { const m = it.id.match(/^trophy-gold-(\d{4})$/); if (m && seen.includes('champ-trophy-' + m[1]) && !seen.includes(it.id)) { seen.push(it.id); setSeen(seen); } });
  const isNew = (it) => { const id = seenId(it), s = srv.get(AWID[id]); return s === true ? false : seen ? !seen.includes(id) : s === false; };
  earnQ.push(...MINE.filter(isNew).sort((a, b) => (a.year || yearIn(a)) - (b.year || yearIn(b))));
  if (!earnEl) showWin();
}
// a piece he asked for is in the kit now (the commish tapped "Added it" in his inbox, migration 069): same pop-up, once
async function readyReqs() {
  if (EMBED || !ME || who !== ME.key) return;
  const demo = ME.dev && Q.get('req');   // localhost: ?req=<kit id> shows the pop-up
  if (ME.dev && !demo) return;
  const { data } = demo ? { data: [{ id: 0, done_item: demo }] } : await sb.rpc('shelf_ready').then((r) => r, () => ({ data: null }));
  const add = (data || []).filter((r) => ITEM[r.done_item] && !earnQ.some((q) => q.req?.id === r.id)).map((r) => ({ ...ITEM[r.done_item], req: r }));
  if (!add.length) return;
  earnQ.push(...add);
  if (!earnEl) showWin();
}
const yearIn = (it) => +(it.held || it.year || (it.id.match(/(\d{4})$/) || [])[1] || 0);
const KIND = (it) => { const k = Object.keys(BLANK).find((x) => BLANK[x] === (it.of || it.id.replace(/-\d{4}$/, '')) ); return it.id.startsWith('champ-trophy') ? '1st' : k; };
function winLine(it) {
  if (it.req) return ['Your request is in', `${it.name} is in the inventory now. It's yours to put on your shelf.`];
  const y = yearIn(it), k = KIND(it);
  if (k === '1st' || it.id.startsWith('champ-trophy')) return ['Champion!', `Congratulations on winning the ${y} championship. The league trophy is yours until next year's title game.`];
  if (k === '2nd') return ['Runner-up', `Second place in ${y}. Here's your silver.`];
  if (k === '3rd') return ['Third place', `You took bronze in ${y}.`];
  if (k === 'plate') return ['Ouch. The Plate.', `You finished last in ${y}. Your plate goes on the wall, where everyone can see it.`];
  if (k === 'dk') return ['DraftKings champ', `You won the ${y} DraftKings Challenge.`];
  if (it.id === 'squid-belt' && it.kept === 2) return ['The belt is back', `You won the ${y} Squid Game. The belt comes home to your shelf.`];
  if (it.rival && it.kept === 2) { const t = it.rival.trophy, the = /^the /i.test(t) ? t.replace(/^The /, 'the ') : 'the ' + t;
    return [`You won back ${the}`, `You took ${it.rival.name} back in ${y}. ${the[0].toUpperCase() + the.slice(1)} is home on your shelf.`]; }
  if (it.id === 'squid-belt' && it.kept) return ['Still the champ', `You won the ${y} Squid Game too. The belt stays on your shelf.`];
  if (it.rival && it.kept) { const t = it.rival.trophy, the = /^the /i.test(t) ? t.replace(/^The /, 'the ') : 'the ' + t;
    return [`You held ${the}`, `You won ${it.rival.name} again in ${y}. ${the[0].toUpperCase() + the.slice(1)} stays on your shelf another year.`]; }
  if (it.id === 'squid-belt') return ['The belt is yours', `You won the ${y} Squid Game. The belt goes on your shelf until someone takes it.`];
  if (it.rival) return [it.rival.trophy, `You won ${it.rival.name} in ${y}. ${it.rival.trophy} is yours until next Rivalry Week.`];
  if (k) return ['New Big Dot', `Top ${k} of ${y}. Your Big Dot medal is in.`];
  return ['You earned it', it.name];
}
let earnEl = null;
function showWin() {
  const it = earnQ.shift(); if (!it) return;
  const [h, line] = winLine(it), onShelf = !it.req && S.items.some((p) => p.id === it.id);   // kept it and it's already up there
  earnEl = document.createElement('div'); earnEl.className = 'sk-earn'; earnEl.setAttribute('role', 'dialog'); earnEl.setAttribute('aria-modal', 'true'); earnEl.setAttribute('aria-label', h);
  // the piece without its baked-in drop shadow (trayPic, owner Dec 2026: the shadow pushed it off center), sized by what's left
  const t = trayBox(sym(it)), bw = t ? t.box[2] * it.w / t.w : it.w, bh = t ? t.box[3] * it.h / t.h : it.h;
  const r = Math.min(150 / bh, 210 / bw), w = Math.round(bw * r), hh = Math.round(bh * r);   // shown big: 150px tall, never over 210 wide
  // the Plate (owner: a booby prize) gets rain clouds and a sad trombone instead of rays, sparkles and the chime
  const sad = KIND(it) === 'plate';
  if (sad) earnEl.classList.add('sad');
  const fx = sad ? '<i class="cloud c1"></i><i class="cloud c2"></i><i class="rain"></i>'
    : '<i class="rays"></i><i class="glow"></i><span class="spark s1"></span><span class="spark s2"></span><span class="spark s3"></span><span class="spark s4"></span>';
  earnEl.innerHTML = `<div class="sk-earn-card"><div class="sk-earn-art">${fx}<div class="pc" style="width:${w}px;height:${hh}px">${trayPic(it)}</div></div>`
    + `<p class="sk-earn-k sk-d">${h}</p><p class="sk-earn-t">${line}</p><div class="sk-earn-b${onShelf ? ' one' : ''}">${onShelf ? `<button class="sk-btn sk-d" data-a="later">${sad ? 'OK' : 'Nice'}</button>` : `<button class="sk-btn sk-d" data-a="place">${sad ? 'Hang it up' : 'Place on shelf'}</button><button class="sk-btn ghost sk-d" data-a="later">Later</button>`}</div></div>`;
  root.appendChild(earnEl);   // inside the lab so its fonts (Rotundo) apply
  requestAnimationFrame(() => earnEl?.classList.add('in'));
  if (sad) wahwah(); else fanfare();
  const done = (place) => {
    if (it.req) { if (it.req.id) sb.rpc('shelf_ready_seen', { p_id: it.req.id }).then(() => {}, () => {}); } else { markSeen(seenId(it)); const a = AWID[seenId(it)]; if (a && ME && !ME.dev && who === ME.key) sb.rpc('shelf_award_seen', { p_award: a }).then(() => {}, () => {}); }
    const e = earnEl; earnEl = null; e.classList.add('out'); setTimeout(() => e.remove(), 260);
    if (place) placeWin(it); else if (!onShelf) { openCat(it.cat); say('It\'s waiting in your tray', 1800); }
    setTimeout(showWin, place ? 900 : 300);
  };
  const pb = earnEl.querySelector('[data-a=place]'); if (pb) pb.onclick = () => done(true);
  earnEl.querySelector('[data-a=later]').onclick = () => done(false);
  earnEl.querySelector('.sk-earn-b .sk-btn').focus({ preventScroll: true });
}
// the first open spot, top shelf down, left to right (medals hang under a shelf; anything else stands on one, then the base)
function placeWin(it) {
  if (S.items.some((p) => p.id === it.id)) return;
  const p = { uid: 'new', id: it.id };
  const shelves = S.shelves.slice().sort((a, b) => a.top - b.top);
  let q = null;
  if (it.kind === 'wall') for (let y = IN.top + 8; !q && y <= IN.bottom - it.h; y += 6) for (let x = IN.x0 + 4; !q && x <= IN.x1 - it.w; x += 6) q = itemAt(p, x, y);
  else if (it.kind === 'hang') for (const s of shelves) { const b = shelfBox(s); for (let x = Math.max(b.x0, IN.x0); !q && x <= Math.min(b.x1, IN.x1) - it.w; x += 3) { const t = itemAt(p, x, b.bottom - 2); if (t && t.on === s.sid) q = t; } if (q) break; }
  else for (const f of [...shelves.map(shelfSurf), BASE()]) { for (let x = f.x0; !q && x <= f.x1 - it.w; x += 3) { const t = itemAt(p, x, f.y - it.h + (it.base || 0)); if (t && t.on === f.id) q = t; } if (q) break; }
  armed = null;
  if (!q) { openCat(it.cat); say('No room on the shelf yet. It\'s waiting in your tray', 2600); return; }
  const nw = { ...q, uid: uid() };
  commit(() => S.items.push(nw)); pop2(); select({ uid: nw.uid });
  const g = L.item.querySelector(`[data-uid="${nw.uid}"]`) || L.hang.querySelector(`[data-uid="${nw.uid}"]`);
  g?.classList.add('sk-new');
  const m = svg.getScreenCTM(), b = boxOf({ uid: nw.uid });
  if (b) { const y = (b.y + b.h / 2) * m.d + m.f; if (y < pinnedTop() + 40 || y > innerHeight - 120) scrollBy({ top: y - innerHeight / 2, behavior: 'smooth' }); }
}
// a short rising chime (Web Audio, no file)
function fanfare() {
  try {
    if (!AC) acWake(); if (!AC) return; effectSound(); if (AC.state !== 'running') AC.resume().catch(() => {});
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t0 = AC.currentTime + 0.12 + i * 0.09, o = AC.createOscillator(), g = AC.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (i === 3 ? 0.6 : 0.22));
      o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 0.65);
    });
  } catch {}
}

// a sad trombone for the Plate: four notes sliding down, the last one long and wobbly (Web Audio, no file)
function wahwah() {
  try {
    if (!AC) acWake(); if (!AC) return; effectSound(); if (AC.state !== 'running') AC.resume().catch(() => {});
    const out = AC.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 1300; out.connect(AC.destination);
    [[293.66, 277.18], [277.18, 261.63], [261.63, 246.94], [246.94, 233.08]].forEach(([f0, f1], i) => {
      const last = i === 3, t0 = AC.currentTime + 0.3 + i * 0.52, d = last ? 1.5 : 0.44;
      const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f1, t0 + d * 0.8);
      if (last) { const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t0 + 0.25); lfo.stop(t0 + d); }
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.05); g.gain.setValueAtTime(0.06, t0 + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + d + 0.05);
    });
  } catch {}
}

// ---------- built shelves (owner): each member's shelf starts the way the owner drew it, 440-data shelf-kit/built/<key>.json
// (shelves + every piece at its spot on the case artboard: x = left edge, b = bottom of a shelf piece, t = top of a hanging
// one, y = top of a wall one). The site works out which shelf or piece each one stands on. No file = the kit's empty layout.
const BUILT = {};
async function getBuilt(k) {
  if (!(k in BUILT)) BUILT[k] = await fetch(KIT + 'built/' + k + '.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return BUILT[k];
}
function fromBuilt(b) {
  const st = { dark: b.sideLights === false ? SIDE.map((_, i) => 'side' + i) : [], shelves: b.shelves.map((s) => ({ sid: uid(), type: s.type, top: s.top, x: s.x ?? kit.shelves[s.type].x0, ...(s.w ? { w: s.w } : {}), ...(s.noLight ? { noLight: true } : {}) })), items: [] };
  b.shelves.forEach((s, i) => { if (s.dark) st.dark.push(st.shelves[i].sid); });
  const rank = (e) => { const it = ITEM[e.id]; return it.kind === 'wall' ? -1e4 : it.kind === 'hang' ? 1e4 : -e.b; };
  b.items.filter((e) => ITEM[e.id]).sort((a, c) => rank(a) - rank(c)).forEach((e) => {
    const it = ITEM[e.id], p = { uid: uid(), id: e.id };
    p.ov = true;
    if (e.z) p.z = e.z;   // a built piece drawn in front of / behind its neighbours (Forward/Back)
    if (e.photo) p.photo = new URL(KIT + 'built/' + e.photo, location.href).href;   // a picture / GIF the owner put on a screen (built/media/)
    if (it.kind === 'wall') Object.assign(p, { on: 'wall', x: e.x, y: e.y });
    else {
      const fo = it.foot || [0, it.w], mid = e.x + (fo[0] + fo[1]) / 2;
      let best = null;
      if (it.kind === 'hang') {
        const want = e.t - 1 + (it.tuck ?? 1.2);
        st.shelves.forEach((sh) => { const k = shelfBox(sh); if (mid < k.x0 - 6 || mid > k.x1 + 6) return; const d = Math.abs(k.top - want); if (!best || d < best.d) best = { d, id: sh.sid, ref: sh.x }; });
        BGS().forEach((g) => { if (!g.hang || it.bgHang === false || mid < g.x0 - 6 || mid > g.x1 + 6) return; const d = Math.abs(g.y - want); if (!best || d < best.d) best = { d, id: 'bg:' + g.id, ref: 0 }; });
      } else {
        const want = e.b + 1 - (it.base || 0);
        surfaces(st).forEach((f) => { if (mid < f.x0 - 6 || mid > f.x1 + 6 || (f.mouth && !it.dip)) return; const d = Math.abs(f.y + (f.mouth ? it.dip || 0 : 0) - want); if (!best || d < best.d) best = { d, id: f.id, ref: f.ref }; });
      }
      if (!best || best.d > 8) return;
      Object.assign(p, { on: best.id, dx: +(e.x - best.ref).toFixed(2) });
    }
    st.items.push(p);
  });
  return st;
}
const start = () => (BUILT[who] ? fromBuilt(BUILT[who]) : fresh());
// the side shelves' lights start off (owner); the switch or a tap turns them on
const fresh = () => ({ dark: SIDE.map((_, i) => 'side' + i), shelves: kit.layout.shelves.map((s) => ({ sid: uid(), type: s.type, top: s.top, x: s.x ?? kit.shelves[s.type].x0 })), items: [] });
function read() {
  try {
    // the owner's layout from before the picker came along goes to the first member opened
    const j = JSON.parse(localStorage.getItem(lsKey()) || localStorage.getItem(LS) || 'null'); if (!j || (!PLAY && j.v !== kit.version)) return null;
    if (PLAY) { const s = clean(j.s); return s && { s, at: j.at || 0 }; }   // no copy anywhere else, so a new kit never wipes it
    const s = j.s; if (!s.dark) { s.dark = s.lights === false ? lightIds(s) : []; delete s.lights; }
    return { s, at: j.at || 0 };
  } catch { return null; }
}
// every light: the crown, one per shelf, the side shelves'
const lightIds = (st) => ['crown', ...SIDE.map((_, i) => 'side' + i), ...st.shelves.filter((s) => !s.noLight).map((s) => s.sid)];
const lit = (id) => !S.dark.includes(id);
function flipLight(id) { commit(() => { S.dark = lit(id) ? [...S.dark, id] : S.dark.filter((d) => d !== id); }); pop2(lit(id) ? 1 : 0); }
function flipAll() { const any = lightIds(S).some(lit); commit(() => { S.dark = any ? lightIds(S) : []; }); pop2(any ? 0 : 1); if (!any) flicker(); }
// Lights flicker on (owner): the room opens dim, the lights catch two or three times a little out of step top to bottom,
// then warm up from a soft glow to full. On open and when the switch turns them back on. Reduced motion: a plain fade.
let flickT;
function flicker() {
  if (!svg) return;
  svg.classList.remove('sk-boot'); void svg.getBoundingClientRect(); svg.classList.add('sk-boot');
  clearTimeout(flickT); flickT = setTimeout(() => svg.classList.remove('sk-boot'), 3200);
  setTimeout(() => buzz(), 420);
}
// a faint fluorescent tick as they catch (Web Audio, quiet; nothing to load)
function buzz() {
  try {
    if (!AC || AC.state !== 'running') return;
    effectSound();
    [0, 0.11, 0.3].forEach((t) => { const t0 = AC.currentTime + t, o = AC.createOscillator(), g = AC.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(120, t0); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.02, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
      o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 0.06); });
  } catch {}
}

// a soft pop when something lands (or a light clicks); made on the fly, quiet, no file to load
// Sound on iPad (owner, Dec 2026: worked on his phone, not his iPad): iOS only opens the speaker for a context that was
// woken inside a tap, and a drag's pointerup doesn't always count. So the context is made and woken on EVERY tap until it
// runs (with a silent blip, like poker-sound.js), effectSound() lets it play over other apps' music (audio-mix.js; quiet when
// the phone is on silent), and after the tab was away the next tap builds a fresh one (iOS can hand back a dead 'running' context).
let AC, acStale = false, acHid = 0;
function acWake(tap) {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  if (acStale) { acStale = false; try { AC?.close(); } catch {} AC = null; }
  effectSound();
  if (!AC) AC = new C();
  if (AC.state !== 'running') AC.resume().catch(() => {});
  if (tap) try { const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0); } catch {}
}
if (typeof window !== 'undefined') {
  ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((e) => addEventListener(e, () => { if (acStale || !AC || AC.state !== 'running') acWake(true); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) acHid = Date.now(); else if (AC && Date.now() - acHid > 1500) acStale = true; });
  addEventListener('pageshow', (e) => { if (e.persisted && AC) acStale = true; });
}
function pop2(kind = 2) {
  try {
    if (!AC) acWake(); if (!AC) return; effectSound();
    if (AC.state !== 'running') AC.resume().catch(() => {});
    const t0 = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
    const f = kind === 2 ? [520, 170] : kind === 1 ? [1500, 1100] : [1100, 800];   // 2 = landed, 1/0 = light on/off click
    o.type = 'sine'; o.frequency.setValueAtTime(f[0], t0); o.frequency.exponentialRampToValueAtTime(f[1], t0 + (kind === 2 ? 0.07 : 0.03));
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(kind === 2 ? 0.12 : 0.05, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 2 ? 0.11 : 0.05));
    o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 0.13);
  } catch {}
}
function save() {
  if (EMBED) return;
  try { localStorage.setItem(lsKey(), JSON.stringify({ v: kit.version, s: S, at: Date.now() })); localStorage.removeItem(LS); } catch { if (PLAY) return state("This device wouldn't save it", 'err'); }
  if (PLAY) return;
  clearTimeout(saveT); saveT = setTimeout(() => push(), 1200);
  if (ME && !ME.dev) state('Saving…');
}

// Building view = the center tower on every screen (owner: bigger pieces); the room around it is for the profiles.
// Phones: the column's width; iPad/desktop: up to TOWER_W px wide. The page scrolls; a drag near the top or
// bottom edge scrolls it too (edgeScroll).
const TOWER_W = 560, ROOM_W = 900, PHONE_VW = 500, ROOM_CUT = 13;
function fit() {
  const f = kit.case.front;
  if (FRAME) {
    const w = stage.parentElement.clientWidth, vb = frameVB();
    svg.setAttribute('viewBox', vb.join(' ')); svg.style.width = w + 'px'; svg.style.height = (w * vb[3] / vb[2]) + 'px'; stage.style.width = w + 'px';
    return;
  }
  const col = stage.parentElement.clientWidth - (!wide() || !editing() ? 0 : matchMedia('(min-width:1100px)').matches ? 440 : 346);
  // looking at the whole room (profile drawer, iPad/desktop): cut ROOM_CUT units off each side, the room drawing's dark outer
  // edge showed as a gap left and right (owner, Dec 2026: "clip in slightly")
  const bx = kit.case.box, cut = editing() ? 0 : ROOM_CUT;
  let vb = room() ? [bx[0] + cut, bx[1], bx[2] - bx[0] - 2 * cut, bx[3] - bx[1]] : [f.x - 6, f.y - 6, f.w + 12, f.h + 12];
  // phones, looking (owner, Dec 2026: "too zoomed in"): the whole tower fits the screen under the pinned header, with the
  // room showing either side of it; then "zoom in a little": never more than PHONE_VW units across, so the cabinets are cut
  // but the light switch (moved right for this) still shows
  if (!wide() && !editing()) {
    // the profile drawer: its own header (face, name, switch) + the Edit button under the shelf take ~170px
    const H = Math.max(360, innerHeight - (EMBED ? 190 : pinnedTop() + 24)), top = f.y - 10, vh = Math.min(bx[3], f.y + f.h + 40) - top;
    const vw = Math.min(bx[2] - bx[0], vh * col / H, PHONE_VW), cx = f.x + f.w / 2;
    vb = [clamp(cx - vw / 2, bx[0], bx[2] - vw), top, vw, vh];
    svg.setAttribute('viewBox', vb.join(' ')); svg.style.width = col + 'px'; svg.style.height = (col * vh / vw) + 'px'; stage.style.width = col + 'px';
    return;
  }
  // phones, editing (owner, Dec 2026): zoomed in on the tower like before, but the room is there to edit too; arrows + dots
  // (shelf-pan.js, edit only) ease the view to the left / right wall and back (PAN, the Trophy Room's three stops)
  if (phonePan()) vb = editVB();
  svg.setAttribute('viewBox', vb.join(' '));
  const w = Math.min(col, room() ? ROOM_W : TOWER_W);
  svg.style.width = w + 'px'; svg.style.height = (w * vb[3] / vb[2]) + 'px';
  stage.style.width = w + 'px';
}

// Trophy room frames (data-frame): room = the whole room; tower = the tower alone; crop = cut in to the counter tops (the bg spots'
// outer edges); zoom = a ZOOM_W-wide window of the crop that pans in three stops (-1 left wall, 0 the tower, 1 right wall) on an
// 'sk-pan' event {detail: step | to}, easing the view across (no free scrolling: it always comes to rest on a stop).
const ZOOM_W = 430, CROP_PAD = 14;
let PAN = 0, panAt = null, panT = 0;
function cropBox() {
  const bx = kit.case.box, xs = (kit.case.bg || []).flatMap((b) => [b.x0, b.x1]);
  const x0 = xs.length ? Math.max(bx[0], Math.min(...xs) - CROP_PAD) : bx[0], x1 = xs.length ? Math.min(bx[2], Math.max(...xs) + CROP_PAD) : bx[2];
  return [x0, bx[1], x1 - x0, bx[3] - bx[1]];
}
function panX(p, w0 = ZOOM_W) {
  const c = cropBox(), f = kit.case.front, w = Math.min(w0, c[2]);
  return p < 0 ? c[0] : p > 0 ? c[0] + c[2] - w : clamp(f.x + f.w / 2 - w / 2, c[0], c[0] + c[2] - w);
}
function frameVB() {
  const f = kit.case.front, bx = kit.case.box;
  if (FRAME === 'tower') return [f.x - 6, f.y - 6, f.w + 12, f.h + 12];
  if (FRAME === 'crop') return cropBox();
  if (FRAME === 'zoom') { const c = cropBox(); return [panAt ?? panX(PAN), c[1], Math.min(ZOOM_W, c[2]), c[3]]; }
  return [bx[0] + ROOM_CUT, bx[1], bx[2] - bx[0] - 2 * ROOM_CUT, bx[3] - bx[1]];
}
const phonePan = () => !FRAME && !wide() && editing() && BGS().length > 0;
function editVB() { const f = kit.case.front, w = f.w + 12; return [panAt ?? panX(PAN, w), f.y - 6, w, f.h + 12]; }
const panVB = () => (FRAME ? frameVB() : editVB());
function panTo(p) {
  if (!svg || (FRAME !== 'zoom' && !phonePan())) return;
  PAN = clamp(p, -1, 1); root.dataset.pan = PAN;
  const pw = FRAME ? ZOOM_W : kit.case.front.w + 12, a = panAt ?? panX(0, pw), b = panX(PAN, pw), t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
  cancelAnimationFrame(panT);
  const step = (t) => { const k = D ? Math.min(1, (t - t0) / D) : 1, e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    panAt = a + (b - a) * e; const vb = panVB(); svg.setAttribute('viewBox', vb.join(' '));
    if (k < 1) panT = requestAnimationFrame(step); else panAt = null; };
  panT = requestAnimationFrame(step);
}
if (FRAME === 'zoom' || !EMBED) root.addEventListener('sk-pan', (e) => panTo(e.detail?.to ?? PAN + (e.detail?.step || 0)));

// ---------- geometry ----------
const T = (s) => kit.shelves[s.type];
// Two shelves (owner, Dec 2026): Large = the full-width one, Small = any width you drag it out to (`s.w`, its ends have grips
// while it's picked). Older types (short, mid) are small shelves at their own width. A small shelf is drawn with the kit's
// art nearest its width, stretched sideways to fit (all the shelf drawings are the same plank, only longer).
const NAT = (t) => t.x1 - t.x0;
const STRETCH = (s) => s.type !== 'full';
const WMIN = 70, WMAX = () => IN.x1 - IN.x0;
const SW = (s) => (STRETCH(s) ? clamp(s.w ?? NAT(T(s)), WMIN, WMAX()) : NAT(T(s)));
const shelfBox = (s) => { const t = T(s); return { x0: s.x, x1: s.x + SW(s), top: s.top, bottom: s.top + (t.bottom - t.top) }; };
// which drawing a shelf uses + how much it's stretched
function artOf(s) {
  if (!STRETCH(s)) return { key: s.type, t: T(s), k: 1 };
  const w = SW(s); let best = null;
  for (const key in kit.shelves) { const t = kit.shelves[key], d = Math.abs(Math.log(w / NAT(t))); if (!best || d < best.d) best = { d, key, t }; }
  return { key: best.key, t: best.t, k: w / NAT(best.t) };
}
// a part of a shelf's drawing (shelf / shadow / lightOn / lightOff) placed for shelf s
const partOf = (s, a, part) => { const p = a.t[part]; return { x: s.x + (p.x - a.t.x0) * a.k, y: p.y + s.top - a.t.top, w: p.w * a.k, h: p.h }; };
// Surfaces things stand on: shelves, the base, and the flat top of a placed item that has `top` in the kit
// ([x0, x1, y] in its own box: board games, the TV, the tape rack). An item on an item rides along with it.
const shelfSurf = (s) => { const b = shelfBox(s); return { id: s.sid, y: b.top + (R.seat ?? 1), x0: Math.max(b.x0, IN.x0), x1: Math.min(b.x1, IN.x1), ref: s.x, shelf: s, root: b.top + (R.seat ?? 1), lvl: 0 }; };
const BASE = () => ({ id: 'base', y: IN.bottom + 0.5, x0: IN.x0, x1: IN.x1, ref: IN.x0, root: IN.bottom + 0.5, lvl: 0 });
// Background spots (owner): the side shelves + the upper cabinets (behind their glass), seen on iPad/desktop only (the room view).
// kit case.bg: {id, y, x0, x1, ceil, clip?, glass?}. Pieces there are drawn darker, behind the room's glass.
// The floating side shelves move up and down in Edit (owner, Dec 2026): S.room.side[i] = how far shelf i sits from the drawing
// (kit case.sideShelves: its bg spot, the back.svg parts drawn with it, the y range its top may take, and the cabinets' bottom,
// which nothing on it may poke past). The light switch moves along either wall or comes off: S.room.sw = {x, y} | false.
const SS = () => kit.case.sideShelves || [];
const sideDy = (i) => +(S?.room?.side?.[i] || 0);
const sideOf = (id) => SS().findIndex((o) => o.bg === id);
const BGS = () => (kit.case.bg || []).map((b) => { const fs = SIDES.find((sd) => FR?.[sd]?.bg === b.id && frOn(sd)); if (fs) b = { ...b, ...FR[fs].spot };   // a fridge's top is higher than the cabinet's
  const i = sideOf(b.id), dy = i < 0 ? 0 : sideDy(i); return dy ? { ...b, y: b.y + dy, ceil: Math.max(b.ceil + dy, SS()[i].cabBottom ?? -1e9) } : b; });
const frOn = (sd) => !!(FR?.[sd] && FG[sd] && S?.room?.fridge?.[sd]);
// st = the layout being checked (a layout from the database is cleaned before it becomes S: fridge pieces were dropped from the drawer)
const frSh = (sd, st = S) => { const v = st?.room?.fridge?.[sd]?.sh; return Array.isArray(v) && v.length === 2 ? v : FR.shelves.slice(); };
// a fridge's boxes on the case: its whole body (+ the open door), each inside light, each shelf (the tower covers the part behind it)
function frBox(sd) {
  const f = FR[sd], o = FS[sd].open, h = f.hit, d = f.door;
  let x0 = f.x + (o ? Math.min(h[0], d[0]) : h[0]), x1 = f.x + (o ? Math.max(h[2], d[2]) : h[2]);
  if (f.max != null) x1 = Math.min(x1, f.max); if (f.min != null) x0 = Math.max(x0, f.min);
  return { x: x0, y: f.y + h[1], w: x1 - x0, h: (o ? Math.max(h[3], d[3]) : h[3]) - h[1] };
}
const frLight = (sd, i) => { const f = FR[sd], sh = frSh(sd), y = i ? sh[i - 1] : null; if (i && y == null) return null; return { x: f.x + f.lx - 3, y: f.y + (i ? y + FR.ldy : FR.l0) - 3, w: FR.lw + 6, h: FR.lh + 6 }; };
const frShelf = (sd, i) => { const f = FR[sd], y = frSh(sd)[i]; return y == null ? null : { x: f.x + f.sx[0], y: f.y + y, w: f.sx[1] - f.sx[0], h: FR.sh }; };
// where a fridge shelf may go: under the top light / the shelf above, over the shelf below / the fixed bottom one
function frRange(sd, i) { const sh = frSh(sd), g = FR.gap; const lo = i === 1 && sh[0] != null ? sh[0] + g : FR.ceil, hi = i === 0 && sh[1] != null ? sh[1] - g : FR.floor - g; return [lo, hi]; }
function cabBox(sd) {
  if (!CABB[sd]) { const c = L.back?.querySelector('#sk-back-' + CSS.escape(FR[sd].cab)); try { const b = c.getBBox(); if (b.width) CABB[sd] = { x: b.x, y: b.y, w: b.width, h: b.height }; } catch {} }
  const b = CABB[sd]; if (!b) return null; const f = FR[sd];
  // only the cabinet body (its shading runs far past it), never behind the tower
  const s = kit.case.bg.find((g) => g.id === f.bg); let x0 = s ? s.x0 - 6 : b.x, x1 = s ? s.x1 + 6 : b.x + b.w;
  if (f.max != null) x1 = Math.min(x1, f.max); if (f.min != null) x0 = Math.max(x0, f.min);
  return { x: x0, y: s ? s.y : b.y, w: x1 - x0, h: (s ? 210 : b.h) };
}
// show the fridge (or the cabinet), its shelves where he put them, its lights, its door
function frPaint(sd) {
  const g = FG[sd]; if (!g) return; const on = frOn(sd), f = FR[sd];
  g.style.display = on ? '' : 'none';
  const cab = L.back.querySelector('#sk-back-' + CSS.escape(f.cab)); if (cab) cab.style.display = on ? 'none' : '';
  const cf = L.back.querySelector('#sk-back-' + CSS.escape(f.cab + 'floor')); if (cf) cf.style.display = on && g.querySelector(`#sk-fr${sd}-floor`) ? 'none' : '';   // the fridge file brings its own floor shade
  if (!on) { FS[sd].open = false; FS[sd].lit = [0, 0, 0]; return; }
  const q = (id) => g.querySelector('#sk-fr' + sd + '-' + id), st = FS[sd], sh = frSh(sd);
  // a movable shelf = its shelf (s1) + its shade and light (s1x, drawn under the glow and the side posts in the owner's file)
  [0, 1].forEach((i) => ['', 'x'].forEach((k) => { const e = q('s' + (i + 1) + k); if (!e) return; const y = sh[i]; e.style.display = y == null ? 'none' : ''; if (y != null) e.setAttribute('transform', `translate(0 ${(y - FR.shelves[i]).toFixed(2)})`); }));
  let n = 0, all = 0;
  [['l0-off', 'l0-on'], ['s1-off', 's1-on'], ['s2-off', 's2-on']].forEach(([a, b], i) => { const lt = !!st.lit[i], A = q(a), B = q(b); if (A) A.style.display = lt ? 'none' : ''; if (B) B.style.display = lt ? '' : 'none'; if (!i || sh[i - 1] != null) { all++; if (lt) n++; } });
  const gl = q('glow'); if (gl) gl.style.opacity = String(all ? n / all : 0);   // the inside brightens with every light that's on
  const dr = q('drinks'); if (dr) dr.style.filter = `brightness(${(0.62 + 0.38 * (all ? n / all : 0)).toFixed(2)})`;   // and so does what's in it
  if (!st.anim) { const c = q('closed'), o = q('open'); if (c) c.style.display = st.open ? 'none' : ''; if (o) o.style.display = st.open ? '' : 'none'; }
}
// the door swings: the closed door folds in on its hinge, then the open one swings out (and back). Opening = the inside
// lights flicker on (owner); closing = they go off.
function frDoor(sd, open) {
  const st = FS[sd]; if (!frOn(sd) || (st.open === open && !st.anim)) return;
  st.open = open; const g = FG[sd], f = FR[sd], c = g.querySelector(`#sk-fr${sd}-closed`), o = g.querySelector(`#sk-fr${sd}-open`);
  const tf = (e) => (e.dataset.tf ??= e.getAttribute('transform') || '');
  const set = (e, h, k) => e.setAttribute('transform', `translate(${h} 0) scale(${Math.max(k, 0.002).toFixed(3)} 1) translate(${-h} 0) ${tf(e)}`);
  const [a, ha, b, hb] = open ? [c, f.hinge.closed, o, f.hinge.open] : [o, f.hinge.open, c, f.hinge.closed];
  const T1 = open ? 150 : 210, T2 = open ? 230 : 150, t0 = performance.now(), tok = (st.tok = (st.tok || 0) + 1);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  st.anim = 1;
  if (!open) st.lit = [0, 0, 0];
  frPaint(sd); a.style.display = ''; b.style.display = 'none';
  const ease = (t) => t * t, out = (t) => 1 - (1 - t) * (1 - t);
  const step = (now) => {
    if (st.tok !== tok) return;
    const t = now - t0;
    if (reduce || t >= T1 + T2) { a.setAttribute('transform', tf(a)); b.setAttribute('transform', tf(b)); a.style.display = 'none'; b.style.display = ''; st.anim = 0; if (!open) { doorThud(); } else frFlicker(sd); render(); return; }
    if (t < T1) set(a, ha, 1 - ease(t / T1)); else { a.style.display = 'none'; b.style.display = ''; set(b, hb, out((t - T1) / T2)); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  if (open) doorPop();
}
// the inside lights catch one after another, a little out of step, then stay on
function frFlicker(sd) {
  const st = FS[sd], tok = st.tok, seq = [[0, 1], [70, 0], [120, 1], [190, 0], [260, 1]];
  [0, 1, 2].forEach((i) => { const d = 60 + i * 120 + Math.random() * 50; seq.forEach(([t, v]) => setTimeout(() => { if (st.tok !== tok || !st.open) return; st.lit[i] = v; frPaint(sd); }, d + t)); });
  setTimeout(() => buzz(), 120);
}
function frLightTap(sd, i) { const st = FS[sd]; st.lit[i] = st.lit[i] ? 0 : 1; frPaint(sd); pop2(st.lit[i] ? 1 : 0); }
// door sounds (Web Audio, quiet): a soft seal pop opening, a dull thump shutting
function doorPop() { try { if (!AC) acWake(); if (!AC) return; effectSound(); const t0 = AC.currentTime, n = AC.createBufferSource(), b = AC.createBuffer(1, AC.sampleRate * 0.08, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); n.buffer = b; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = AC.createGain(); g.gain.value = 0.25; n.connect(f); f.connect(g); g.connect(AC.destination); n.start(t0); } catch {} }
function doorThud() { try { if (!AC) acWake(); if (!AC) return; effectSound(); const t0 = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.12); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16); o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + 0.18); } catch {} }
// fridge shelf moves: a shelf can only go where it fits between its neighbours
function frShelfTo(sd, i, y) { const r = roomOf(); const sh = frSh(sd).slice(); const [lo, hi] = frRange(sd, i); sh[i] = +clamp(y, lo, hi).toFixed(2); r.fridge[sd].sh = sh; }
function frAddShelf(sd) {
  const sh = frSh(sd).slice(), i = sh.findIndex((v) => v == null); if (i < 0) return false;
  sh[i] = FR.shelves[i]; roomOf().fridge[sd].sh = sh;
  const [lo, hi] = frRange(sd, i); if (lo > hi) { sh[i] = null; roomOf().fridge[sd].sh = sh; return false; }
  frShelfTo(sd, i, (FR.shelves[i] >= lo && FR.shelves[i] <= hi) ? FR.shelves[i] : (lo + hi) / 2); return true;
}

const swAt = () => { const k = kit.case.switch; if (!k) return null; const v = S?.room?.sw; return v === false ? null : v ? { ...k, x: v.x, y: v.y } : k; };
// Side walls (owner, Dec 2026): wall pieces (frames, pictures) also hang on the room's two side walls, between the upper
// cabinets and the chair rail (kit case.sideWalls, else the switch's walls), never over a side shelf. Room view only to put
// them there; they're drawn a touch darker than the tower (.sk-sidew) and behind what stands on the side shelves.
// The chair rail moves down in Edit (owner, Dec 2026: room for a frame on the side walls): S.room.rail = how far, 0..kit case.rail.max
// (about halfway to the counters). The wainscoting comes with it: its panels shrink from the top so the rail never covers them,
// and the side walls (frames, the switch) run down to the rail's new spot.
const RAIL = () => kit.case.rail;
const railDy = () => (RAIL() ? clamp(+(S?.room?.rail || 0), 0, RAIL().max) : 0);
const wallsAt = (ws) => { const r = RAIL(), dy = railDy(); return dy ? ws.map(([a, b, c, d]) => [a, b, c, d >= r.y - 6 ? d + dy : d]) : ws; };
const WALLS = () => wallsAt(kit.case.sideWalls || kit.case.switch?.walls || []);
const inTower = (x, y, it) => x >= IN.x0 - 0.5 && x + it.w <= IN.x1 + 0.5 && y >= IN.top - 0.5 && y + it.h <= IN.bottom + 0.5;
const sideWall = (x, y, it) => WALLS().findIndex(([a, b, c, d]) => x >= a - 0.5 && x + it.w <= c + 0.5 && y >= b - 0.5 && y + it.h <= d + 0.5);
const onSideShelf = (x, y, it) => SS().some((o) => { const b = BGS().find((g) => g.id === o.bg); return b && x < b.x1 + 6 && x + it.w > b.x0 - 6 && y < b.y + 18 && y + it.h > b.y - 2; });
const wallOK = (x, y, it) => inTower(x, y, it) || (sideWall(x, y, it) >= 0 && !onSideShelf(x, y, it));
// the fridge's three shelves are surfaces too (owner, Dec 2026: anything that fits goes in the fridge; drinks library to come):
// i = 0 top, 1 middle (both movable / removable), 2 the fixed bottom one. Shaped like a background spot (y, x0, x1, ceil) with
// `fr` = the side, so the checks for background spots (x range, headroom) work as they are; never `hang`. The headroom stops
// under the light hanging from the shelf above (or the top light).
function frSpot(sd, i, st = S) {
  if (!(FR?.[sd] && st?.room?.fridge?.[sd])) return null; const f = FR[sd], sh = frSh(sd, st), top = i < 2 ? sh[i] : FR.floor; if (top == null) return null;
  let above = FR.l0 + FR.lh; for (let j = i - 1; j >= 0; j--) if (sh[j] != null) { above = sh[j] + FR.ldy + FR.lh; break; }
  return { id: 'fr' + sd + i, fr: sd, y: f.y + top, x0: f.x + f.sx[0] + 1.5, x1: f.x + f.sx[1] - 1.5, ceil: f.y + above, edge: FR.sh };
}
const frSurf = (b) => ({ id: 'fr:' + b.fr + b.id.slice(-1), y: b.y + (R.bgSeat ?? R.seat ?? 1), x0: b.x0, x1: b.x1, ref: 0, root: b.y, lvl: 0, bg: b });
const bgSurf = (b) => ({ id: 'bg:' + b.id, y: b.y + (R.bgSeat ?? R.seat ?? 1), x0: b.x0, x1: b.x1, ref: 0, root: b.y, lvl: 0, bg: b });
function surf(st, id, depth = 0) {
  if (id === 'base') return BASE();
  if (id.startsWith('bg:')) { const b = BGS().find((o) => 'bg:' + o.id === id); return b ? bgSurf(b) : null; }
  if (id.startsWith('fr:')) { const b = FR && frSpot(id[3], +id[4], st); return b ? frSurf(b) : null; }
  const m = id.startsWith('m:');
  if (!m && !id.startsWith('i:')) { const s = st.shelves.find((o) => o.sid === id); return s ? shelfSurf(s) : null; }
  if (depth > 8) return null;
  const p = st.items.find((o) => o.uid === id.slice(2)), it = p && ITEM[p.id];
  if (!it || !(m ? it.mouth : it.top) || it.kind !== 'shelf') return null;
  const q = placeOf(st, p, depth + 1); if (!q) return null;
  // a cup's mouth (`mouth` [x0, x1, y]): only pieces with `dip` (the flag) go in, sunk `dip` below the rim and drawn IN FRONT of
  // the cup (owner, Dec 2026: the flag layers on the outside of the cup / trophy)
  if (m) return { id, y: q.y + it.mouth[2], x0: q.x + it.mouth[0], x1: q.x + it.mouth[1], ref: q.x, item: p.uid, root: q.f.root, lvl: q.f.lvl + 0.5, bg: q.f.bg, mouth: true };
  return { id, y: q.y + it.top[2], x0: q.x + it.top[0], x1: q.x + it.top[1], ref: q.x, item: p.uid, root: q.f.root, lvl: q.f.lvl + 1, bg: q.f.bg };
}
function surfaces(st, shelvesOnly) {
  const out = st.shelves.map(shelfSurf); out.push(BASE());
  if (room()) BGS().forEach((b) => out.push(bgSurf(b)));
  if (room() && FR) SIDES.forEach((sd) => { if (FS[sd].open) [0, 1, 2].forEach((i) => { const b = frSpot(sd, i, st); if (b) out.push(frSurf(b)); }); });   // only with the door open
  if (!shelvesOnly) st.items.forEach((p) => { for (const [k, c] of [['top', 'i:'], ['mouth', 'm:']]) if (ITEM[p.id][k]) { const f = surf(st, c + p.uid); if (f) out.push(f); } });
  return out;
}
// everything standing on an item (and on those), by uid
function deps(st, id) {
  const out = [], walk = (u) => st.items.forEach((o) => { if ((o.on === 'i:' + u || o.on === 'm:' + u) && !out.includes(o.uid)) { out.push(o.uid); walk(o.uid); } });
  walk(id); return out;
}
// after a move: anything that no longer fits goes back to the tray
function settle(st) {
  let n = 0, again = true;
  while (again) { again = false; for (const p of st.items) if (!itemOK(st, p)) { st.items = st.items.filter((o) => o !== p); n++; again = true; break; } }
  return n;
}
// the lowest shelf bottom above line y over [a, b] (or the crown)
function ceiling(st, a, b, y) {
  let c = IN.top;
  st.shelves.forEach((s) => { const k = shelfBox(s); if (k.bottom < y - 1 && k.x1 > a && k.x0 < b) c = Math.max(c, k.bottom); });
  return c;
}
// the highest surface below line y over [a, b]
function floor(st, a, b, y) {
  let f = IN.bottom;
  surfaces(st, true).forEach((s) => { if (s.y > y && s.x1 > a && s.x0 < b) f = Math.min(f, s.y); });
  return f;
}
// where an item is drawn (bbox top-left) + its solid footprint
function placeOf(st, p, depth = 0) {
  const it = ITEM[p.id];
  if (p.on === 'wall') return { x: p.x, y: p.y, a: p.x, b: p.x + it.w };
  const f = surf(st, p.on, depth); if (!f) return null;
  const x = f.ref + p.dx, fo = it.foot || [0, it.w];
  if (it.kind === 'hang') { const t = f.shelf ? shelfBox(f.shelf).top : f.bg?.hang && it.bgHang !== false ? f.bg.y : null; if (t == null) return null; return { x, y: t - (it.tuck ?? 1.2), a: x + fo[0], b: x + fo[1], f }; }
  return { x, y: f.y - (it.h - it.base) + (f.mouth ? it.dip || 0 : 0), a: x + fo[0], b: x + fo[1], f };
}
// Where along a surface an item may stand (its x range). On a shelf / the base: the whole foot on it. On another item's
// flat top (books, board games): it may hang over as long as its middle is on the top (balanced), inside the tower.
function span(f, fo) {
  if (!f.item) return [f.x0 - fo[0], f.x1 - fo[1]];
  const m = (fo[0] + fo[1]) / 2, lo = f.bg ? f.bg.x0 : IN.x0, hi = f.bg ? f.bg.x1 : IN.x1;
  return [Math.max(f.x0 - m, lo - fo[0]), Math.min(f.x1 - m, hi - fo[1])];
}
function itemOK(st, p, skip) {
  const it = ITEM[p.id], q = placeOf(st, p); if (!q) return false;
  if (it.kind === 'wall') return wallOK(q.x, q.y, it);
  { const [lo, hi] = span(q.f, ITEM[p.id].foot || [0, it.w]); if (q.x < lo - 0.5 || q.x > hi + 0.5) return false; }
  // a background shelf's edge (kit case.bg `hang`): medals / flags / towels hang over it; the room below is open
  if (it.kind === 'hang') { if (q.f.item || (!q.f.bg && !it.drape && q.y + it.h > floor(st, q.a, q.b, q.f.y) - 2)) return false; }
  else if (q.y < (q.f.bg ? q.f.bg.ceil - 1 : ceiling(st, q.a, q.b, q.f.y) + 1)) return false;
  // owner (Dec 2026): pieces may overlap on a shelf; a piece set down over another stands in front (front()), Back tucks it behind.
  // kit rules.free = false brings back the old no-overlap rule.
  if (R.free !== false) return true;
  const allow = it.kind === 'hang' ? 0.06 : R.overlap;
  for (const o of st.items) {
    if (o === p || o.uid === skip || o.on !== p.on || ITEM[o.id].kind !== it.kind) continue;
    if (p.ov && o.ov) continue;   // two pieces where the owner drew them may overlap the way they do in his drawing
    const r = placeOf(st, o); const ov = Math.min(q.b, r.b) - Math.max(q.a, r.a);
    if (ov > allow * Math.min(q.b - q.a, r.b - r.a) + 0.01) return false;
  }
  return true;
}
const allOK = (st) => st.items.every((p) => itemOK(st, p));
// pieces that fit right now (a built shelf may hold a piece the rules wouldn't place, like a flag in a cup: it doesn't block)
const okNow = () => new Set(S.items.filter((p) => itemOK(S, p)).map((p) => p.uid));
function shelfOK(st, s, keep) {
  const b = shelfBox(s), t = T(s);
  if (b.top < IN.top + R.minGap || b.bottom > IN.bottom - R.minGap) return false;
  if (b.x0 < IN.x0 - 20 || b.x1 > IN.x1 + 20) return false;
  for (const o of st.shelves) {
    if (o.sid === s.sid) continue; const k = shelfBox(o);
    if (k.x1 <= b.x0 + 2 || k.x0 >= b.x1 - 2) continue;
    if (!(b.top >= k.bottom + R.minGap || b.bottom <= k.top - R.minGap)) return false;
  }
  return (keep ? st.items.every((p) => !keep.has(p.uid) || itemOK(st, p)) : allOK(st)) && !!t;
}
const withShelf = (st, s) => ({ ...st, shelves: st.shelves.some((o) => o.sid === s.sid) ? st.shelves.map((o) => (o.sid === s.sid ? s : o)) : [...st.shelves, s] });
// nearest spot for a shelf to (top, x): walk from `from` toward the target, or search around it for a new one
function shelfAt(s, top, x, from) {
  const t = T(s), W = SW(s);
  const tx = s.type === 'full' ? t.x0 : clamp(snap(x), IN.x0 - 14, IN.x1 + 14 - W);
  const ty = snap(top);
  const keep = okNow(), ok = (y, xx) => { const c = { ...s, top: y, x: xx }; return shelfOK(withShelf(S, c), c, keep) ? c : null; };
  let c = ok(ty, tx); if (c) return c;
  if (from) {
    let best = null; const n = 40;
    for (let i = 1; i <= n; i++) { const y = snap(from.top + (ty - from.top) * i / n), xx = s.type === 'full' ? t.x0 : snap(from.x + (tx - from.x) * i / n); const r = ok(y, xx); if (r) best = r; else break; }
    return best || from;
  }
  for (let d = R.step; d < 400; d += R.step) { c = ok(ty - d, tx) || ok(ty + d, tx); if (c) return c; }
  return null;
}
// where an item dropped with its bbox top-left near (x, y) lands; null = nowhere
function itemAt(p, x, y) {
  const it = ITEM[p.id];
  if (it.kind === 'wall') {
    // over a side wall (room view): it stays on that wall; anywhere else: on the tower's back
    const cx = x + it.w / 2, cy = y + it.h / 2, w = room() ? WALLS().find(([a, b, c, d]) => cx > a - 20 && cx < c + 20 && cy > b - 20 && cy < d + 20) : null;
    const [a, b, c, d] = w || [IN.x0, IN.top, IN.x1, IN.bottom];
    const q = { ...p, on: 'wall', x: clamp(Math.round(x), a, c - it.w), y: clamp(Math.round(y), b, d - it.h) }; return itemOK(S, q, p.uid) ? q : null; }
  const fo = it.foot || [0, it.w], mid = x + (fo[0] + fo[1]) / 2;
  const sink = (g) => (g.mouth ? it.dip || 0 : 0);
  const fs = surfaces(S).filter((f) => mid > f.x0 - 10 && mid < f.x1 + 10 && (!f.mouth || it.dip));
  let f;
  if (it.kind === 'hang') { const top = y + (it.tuck ?? 1.2) - 1.2, edge = (g) => (g.shelf ? shelfBox(g.shelf).bottom : g.y + 6); f = fs.filter((g) => (g.shelf || (g.bg?.hang && it.bgHang !== false && !g.item)) && edge(g) <= top + 18).sort((a, b) => edge(b) - edge(a))[0]; }
  else { const bot = y + it.h - it.base; f = fs.filter((g) => g.y + sink(g) >= bot - 14).sort((a, b) => a.y + sink(a) - b.y - sink(b))[0]; }
  if (!f) return null;
  const [lo, hi] = span(f, fo); if (hi < lo) return null;
  const want = clamp(x, lo, hi);
  const allow = it.kind === 'hang' ? 0.06 : R.overlap;
  const cands = [want];
  S.items.forEach((o) => {
    if (o.uid === p.uid || o.on !== f.id || ITEM[o.id].kind !== it.kind) return;
    const r = placeOf(S, o), len = fo[1] - fo[0], ad = allow * Math.min(len, r.b - r.a);
    cands.push(r.b - ad - fo[0], r.a + ad - fo[1]);
  });
  cands.sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
  for (const cx of cands) {
    if (cx < lo - 0.01 || cx > hi + 0.01) continue;
    const q = { ...p, on: f.id, dx: cx - f.ref }; delete q.x; delete q.y; delete q.ov;
    if (itemOK(S, q, p.uid)) return q;
  }
  return null;
}

// ---------- drawing ----------
// ---------- photos behind a screen's glass (lab: kept in IndexedDB on this device) ----------
const PH = {};   // photo id -> object URL (null while loading)
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('shelf-lab', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idbDo = (mode, f) => idb().then((db) => new Promise((ok, no) => { const t = db.transaction('photos', mode), q = f(t.objectStore('photos')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }));
function photoUrl(id) {
  if (/^https?:/.test(id)) return id;   // uploaded to the site's 'uploads' bucket (shows on every device)
  if (id in PH) return PH[id];
  PH[id] = null;
  idbDo('readonly', (st) => st.get(id)).then((b) => { if (b) { PH[id] = URL.createObjectURL(b); render(); } }).catch(() => {});
  return null;
}
let picker;
function pickPhoto(uid) {
  picker = picker || Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/gif,image/webp', hidden: true });
  if (!picker.isConnected) document.body.appendChild(picker);
  picker.value = '';
  picker.onchange = async () => {
    const f = picker.files[0]; if (!f) return;
    if (!/^image\/(jpeg|png|gif|webp)$/.test(f.type)) return say('Use a JPEG, PNG or GIF', 2000);
    if (f.size > 25e6) return say('That file is too big (25 MB max)', 2200);
    let id = uid + '-' + Date.now().toString(36);
    if (ME && !ME.dev) {
      // signed in: into the 'uploads' bucket so the published shelf shows it everywhere
      say('Uploading…');
      const path = `${ME.key}/shelf/${who}-${id}.${{ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' }[f.type]}`;
      const { error } = await sb.storage.from('uploads').upload(path, f, { contentType: f.type, upsert: false }).catch((e) => ({ error: e }));
      if (error) return say("Couldn't upload that picture", 2200);
      say('');
      id = sb.storage.from('uploads').getPublicUrl(path).data.publicUrl;
    } else {
      try { await idbDo('readwrite', (st) => st.put(f, id)); } catch { return say("Couldn't save that picture", 2000); }
    }
    PH[id] = URL.createObjectURL(f);
    commit(() => { const o = S.items.find((x) => x.uid === uid); if (o) o.photo = id; });
  };
  picker.click();
}
const VB = {};
const vbOf = (it) => VB[it.id] || (VB[it.id] = (svg.querySelector('#sym-' + sym(it))?.getAttribute('viewBox') || `0 0 ${it.w} ${it.h}`).split(/[\s,]+/).map(Number));
// the picture, clipped to the screen, in the item's own units (drawn just under the item)
function screenPic(it, p, q) {
  const sc = it.screen; if (!sc) return null;
  const url = p.photo && photoUrl(p.photo);   // no photo: an empty see-through screen that still takes a tap
  const vb = vbOf(it), cid = 'sk-scr-' + p.uid;
  const shape = sc.d ? el('path', { d: sc.d }) : el('rect', { x: sc.x, y: sc.y, width: sc.w, height: sc.h });
  const g = el('svg', { x: q.x, y: q.y, width: it.w, height: it.h, viewBox: vb.join(' '), overflow: 'visible', class: 'sk-screen' });
  const cp = el('clipPath', { id: cid }, [shape]);
  g.appendChild(cp);
  // the screen's box: given, or measured from its path once drawn
  let b = sc.d ? sc.box : sc;
  if (!b) { svg.appendChild(g); const bb = shape.getBBox(); b = sc.box = { x: bb.x, y: bb.y, w: bb.width, h: bb.height }; g.remove(); }
  g.appendChild(el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: url ? '#111' : 'transparent', 'clip-path': `url(#${cid})` }));
  if (url) g.appendChild(el('image', { href: url, x: b.x, y: b.y, width: b.w, height: b.h, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${cid})` }));
  return g;
}
// A piece that moves (SMIL in its file: the bobblehead, the Newton's cradle, the spider; or a moving picture, an animated WebP/GIF data url: the lava lamp; NOT the lights' still glow images) is drawn as a real copy, not a <use>:
// Safari keeps animations inside a <use> still (owner saw them move in the tray's <img> but sit still on the shelf).
const MOVES = {}, MV = new Map(), WALK = {};
function use(k, p, dx = 0, dy = 0, at = {}) {
  const box = { x: p.x + dx, y: p.y + dy, width: p.w, height: p.h, ...at };
  const sy = svg?.querySelector('#sym-' + CSS.escape(k));
  if (sy && (MOVES[k] ??= !!sy.querySelector('animate, animateTransform, animateMotion, set, image[href^="data:image/webp"], image[href^="data:image/gif"]'))) {
    const n = el('svg', { ...box, viewBox: sy.getAttribute('viewBox'), overflow: 'visible', ...(sy.getAttribute('preserveAspectRatio') ? { preserveAspectRatio: sy.getAttribute('preserveAspectRatio') } : {}) });
    [...sy.childNodes].forEach((c) => n.appendChild(c.cloneNode(true)));
    return n;
  }
  return el('use', { href: '#sym-' + k, ...box });
}
function drawShelf(s, into) {
  const a = artOf(s), P = (part) => partOf(s, a, part);
  into.shadow.appendChild(use(a.key + '-shadow', P('shadow'), 0, 0, { class: 'sk-shadow' }));
  const on = lit(s.sid);
  if (!s.noLight) { into.light.appendChild(use(a.key + '-lightOff', P('lightOff'), 0, 0, on ? { class: 'sk-offp' } : undefined)); if (on) into.light.appendChild(use(a.key + '-lightOn', P('lightOn'), 0, 0, { class: 'sk-on', style: `--d:${Math.round((s.top - IN.top) * 0.9)}ms` })); }
  const b = shelfBox(s);
  into.shelf.appendChild(el('g', { 'data-sid': s.sid }, [use(a.key + '-shelf', P('shelf'))]));
  into.shit.appendChild(el('g', { 'data-sid': s.sid }, [el('rect', { class: 'sk-hit', x: b.x0, y: b.top - 5, width: b.x1 - b.x0, height: b.bottom - b.top + 7 })]));
  const o = P('lightOff'); if (!s.noLight) into.lit.appendChild(litHit(s.sid, o.x, b.bottom + 2, o.w, 11));
}
// tap a light (the strip under a shelf, the crown, a side shelf's light) to flip just that one
const litHit = (id, x, y, w, h) => el('rect', { class: 'sk-lit', 'data-light': id, x, y, width: w, height: h, rx: 3 });
// a blank trophy / medal shows the year typed on it (kit `label`: centre x, baseline y, size, fill, max width)
function yearText(it, p, q) {
  const l = it.label;
  if (!l || !yearOf(it, p)) return null;
  const t = el('text', { class: 'sk-year', x: q.x + l.x, y: q.y + l.y, 'font-size': l.size, fill: l.fill, 'text-anchor': 'middle', 'font-style': l.italic ? 'italic' : null, 'data-max': l.max });
  t.textContent = yearOf(it, p);
  return t;
}
function render() {
  ['bg', 'sidew', 'wall', 'shadow', 'light', 'hang', 'shelf', 'shit', 'lit', 'item', 'ui'].forEach((k) => L[k].replaceChildren());
  L.bg.classList.toggle('off', SIDE.length > 0 && SIDE.every((_, i) => !lit('side' + i)));
  L.sidew.classList.toggle('off', L.bg.classList.contains('off'));
  // what's in each fridge goes in its drinks layer (behind the door glass, under its lights + top), in room units
  const frG = {}; if (FR) SIDES.forEach((sd) => { const d = FG[sd]?.querySelector(`#sk-fr${sd}-drinks`); if (!d) return; d.replaceChildren(frG[sd] = el('g', { transform: `translate(${-FR[sd].x} ${-FR[sd].y})` })); });
  const bgG = {}; BGS().forEach((b) => {
    // spot `lift` = that spot's pieces a touch brighter than the shared .sk-bg dimming (owner: the counters were too dark)
    L.bg.appendChild(bgG[b.id] = el('g', { id: 'sk-bgg-' + b.id, ...(b.clip ? { 'clip-path': `url(#sk-clip-${b.id})` } : {}), ...(b.lift ? { style: `filter:brightness(${b.lift})` } : {}) }));
    if (b.shade) { const x = Math.min(b.shade[0], b.shade[1]) - 40, w = Math.abs(b.shade[1] - b.shade[0]) + 80; L.bg.appendChild(el('rect', { x, y: b.ceil - 300, width: w, height: b.y - b.ceil + 500, fill: `url(#sk-shade-${b.id})`, mask: `url(#sk-mask-${b.id})`, 'pointer-events': 'none' })); }
  });
  SIDE.forEach((e, i) => e?.classList.toggle('dark', !lit('side' + i)));
  const fx = kit.case.fixed;
  L.shadow.appendChild(use('crown-shadow', fx.shadow, 0, 0, { class: 'sk-shadow' }));
  L.light.appendChild(use('crown-off', fx.lightOff, 0, 0, lit('crown') ? { class: 'sk-offp' } : undefined));
  if (lit('crown')) L.light.appendChild(use('crown-on', fx.lightOn, 0, 0, { class: 'sk-on' }));
  const c = fx.lightOff; L.lit.appendChild(litHit('crown', c.x, c.y - 2, c.w, c.h + 4));
  (kit.case.sideStrips || []).forEach((b, i) => L.lit.appendChild(litHit('side' + i, b.x, b.y - 5 + sideDy(i), b.w, b.h + 10)));
  // the side shelves where he put them (their light, glow and shadow ride along) and the switch where he put it
  SS().forEach((o, i) => o.parts.forEach((id) => { const e = L.back.querySelector('#sk-back-' + CSS.escape(id)); if (!e) return; e.dataset.tf ??= e.getAttribute('transform') || ''; const dy = sideDy(i); e.setAttribute('transform', (dy ? `translate(0 ${dy}) ` : '') + e.dataset.tf); }));
  const rk = RAIL();
  if (rk) {
    const dy = railDy(), q = (id) => L.back.querySelector('#sk-back-' + CSS.escape(id));
    const rl = q(rk.parts.rail), pn = q(rk.parts.panels), bg = q(rk.parts.bg);
    if (rl) rl.setAttribute('transform', dy ? `translate(0 ${dy})` : '');
    // panels shrink from the top, their bottoms stay put
    if (pn) { const [t, b] = rk.panels, k = (b - t - dy) / (b - t); pn.setAttribute('transform', dy ? `translate(0 ${b}) scale(1 ${k}) translate(0 ${-b})` : ''); }
    if (bg) { const [t, b] = rk.bg; bg.setAttribute('y', t + dy); bg.setAttribute('height', b - t - dy); }
  }
  const swK = kit.case.switch, swE = swK?.part && L.back.querySelector('#sk-back-' + CSS.escape(swK.part)), sw0 = swAt();
  if (swE) {
    swE.dataset.tf ??= swE.getAttribute('transform') || '';
    const at = sw0 || { ...swK, ...(S?.room?.swWas || {}) };
    swE.setAttribute('transform', `translate(${at.x - swK.x} ${at.y - swK.y}) ` + swE.dataset.tf);
    swE.style.display = sw0 || (editing() && room()) ? '' : 'none';
    swE.classList.toggle('sk-gone', !sw0);
  }
  // the light switch works in view mode on every screen (phones showed it but had no tap area); a bigger finger target off the room view
  if (sw0 && !editing()) { const q = room() ? 4 : 12; L.lit.appendChild(litHit('all', sw0.x - q, sw0.y - q, sw0.w + 2 * q, sw0.h + 2 * q)); }
  if (editing() && room()) {
    SS().forEach((o, i) => { const b = BGS().find((g) => g.id === o.bg); if (b) L.lit.appendChild(el('rect', { class: 'sk-mv', 'data-side': i, x: b.x0 - 6, y: b.y - 9, width: b.x1 - b.x0 + 12, height: 17 })); });
    if (swE) { const at = sw0 || { ...swK, ...(S?.room?.swWas || {}) }; L.lit.appendChild(el('rect', { class: 'sk-mv', 'data-sw': '1', x: at.x - 4, y: at.y - 4, width: at.w + 8, height: at.h + 8 })); }
    if (rk) rk.grab.forEach(([a, c]) => L.lit.appendChild(el('rect', { class: 'sk-mv', 'data-rail': '1', x: a, y: rk.y - 3 + railDy(), width: c - a, height: rk.h + 6 })));
  }
  // fridges: tap = open / shut the door (Edit: pick it); open: tap a light; Edit + open: drag a shelf. Edit in the room view: tap a cabinet to swap it
  if (FR) SIDES.forEach((sd) => {
    frPaint(sd);
    if (!frOn(sd)) { if (FG[sd] && editing() && room()) { const b = cabBox(sd); if (b) L.lit.appendChild(el('rect', { class: 'sk-lit', 'data-cab': sd, x: b.x, y: b.y, width: b.w, height: b.h })); } return; }
    // Edit with the door open: only the door takes the tap (fridge menu), so the pieces inside can be picked and moved
    const b = frBox(sd), dd = FR[sd].door, door = editing() && FS[sd].open;
    L.lit.appendChild(el('rect', door ? { class: 'sk-lit', 'data-fridge': sd, x: FR[sd].x + dd[0], y: FR[sd].y + dd[1], width: dd[2] - dd[0], height: dd[3] - dd[1] } : { class: 'sk-lit', 'data-fridge': sd, x: b.x, y: b.y, width: b.w, height: b.h }));
    if (!FS[sd].open) return;
    if (editing()) [0, 1].forEach((i) => { const k = frShelf(sd, i); if (k) L.lit.appendChild(el('rect', { class: 'sk-mv', 'data-fshelf': sd + i, x: k.x, y: k.y - 5, width: k.w, height: k.h + 6 })); });
    [0, 1, 2].forEach((i) => { const k = frLight(sd, i); if (k) L.lit.appendChild(el('rect', { class: 'sk-lit', 'data-flight': sd + i, x: k.x, y: k.y + 1, width: k.w, height: k.h - 1, rx: 3 })); });
  });
  S.shelves.forEach((s) => drawShelf(s, L));
  const placed = S.items.map((p) => ({ p, q: placeOf(S, p), it: ITEM[p.id] })).filter((r) => r.q);
  // draw order: Forward/Back (z) first, then shelf by shelf, things stacked on top after what they stand on
  // (a piece hanging over a background shelf's edge is drawn in front of what stands on it)
  placed.sort((a, b) => (a.it.kind === 'hang') - (b.it.kind === 'hang') || (a.p.z || 0) - (b.p.z || 0) || (a.q.f?.root || 0) - (b.q.f?.root || 0) || (a.q.f?.lvl || 0) - (b.q.f?.lvl || 0) || a.q.x - b.q.x);
  placed.forEach(({ p, q, it }) => {
    const layer = q.f?.bg?.fr ? frG[q.f.bg.fr] : q.f?.bg ? bgG[q.f.bg.id] : it.kind === 'wall' ? (inTower(q.x, q.y, it) ? L.wall : L.sidew) : it.kind === 'hang' ? L.hang : it.lean || p.deep ? L.wall : L.item;   // `lean` = a shelf piece that rests against the wall (foam finger), `p.deep` = one pushed Back twice: under the shelf shadows + lights like the wall pieces
    const g = el('g', { 'data-uid': p.uid });
    if (it.screen && p.photo) g.style.setProperty('--sk-glass', '0');   // a frame's see-through opening drawn dim (var(--sk-glass) in its file) turns clear over a photo
    const sp = screenPic(it, p, q); if (sp) g.appendChild(sp);
    if (it.shadow && it.kind === 'hang') {
      // its shadow starts at the shelf's bottom edge, whatever the shelf / counter is (it seems to fall from behind it)
      const edge = q.f?.shelf ? shelfBox(q.f.shelf).bottom : q.f?.bg ? q.f.bg.y + (q.f.bg.edge ?? 8) : q.y;
      const cid = 'sk-hsc-' + p.uid; svg.querySelector('#' + CSS.escape(cid))?.remove();
      svg.querySelector('defs').appendChild(el('clipPath', { id: cid }, [el('rect', { x: q.x - 40, y: edge, width: it.w + 80, height: it.h + 80 })]));
      g.appendChild(el('g', { 'clip-path': `url(#${cid})`, 'pointer-events': 'none' }, [use(sym(it) + '-hs', { x: q.x, y: q.y, w: it.w, h: it.h })]));
    }
    // a moving piece (the spider) keeps its own drawing from the last redraw, so a tap doesn't send it back to the start of its walk
    const mk = sym(it) + '|' + q.x + '|' + q.y, old = MV.get(p.uid);
    const art = old && old.k === mk ? old.n : use(sym(it), { x: q.x, y: q.y, w: it.w, h: it.h });
    if (art.tagName === 'svg') { MV.set(p.uid, { k: mk, n: art }); if (WALK[sym(it)] ??= !!art.querySelector('animateMotion')) g.appendChild(el('rect', { x: q.x, y: q.y, width: it.w, height: it.h, fill: 'transparent', class: 'sk-walkhit' })); }   // a walker is small and on the move: its whole path box takes the tap
    g.appendChild(art);
    const yt = yearText(it, p, q); if (yt) g.appendChild(yt);
    layer.appendChild(g);
  });
  // squeeze a year that runs wider than its plate
  svg.querySelectorAll('.sk-year').forEach((t) => { const m = +t.dataset.max; try { if (t.getComputedTextLength() > m) { t.setAttribute('textLength', m); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); } } catch {} });
  if (sel) drawSel();
  if ($('skUndo')) $('skUndo').disabled = !hist.length;
  const sw = $('skLights'); if (sw) sw.setAttribute('aria-checked', String(lightIds(S).some(lit)));
  // every light off (the switch, or one by one): the whole room goes dim under the veil
  svg.classList.toggle('sk-out', !lightIds(S).some(lit));
}
function boxOf(target) {
  if (target.fridge) return frOn(target.fridge) ? frBox(target.fridge) : null;
  if (target.cab) return frOn(target.cab) ? null : cabBox(target.cab);
  if (target.fsh) { const sd = target.fsh[0], i = +target.fsh[1]; return frOn(sd) && FS[sd].open ? frShelf(sd, i) : null; }
  if (target.side != null) { const b = BGS().find((g) => g.id === SS()[target.side]?.bg); return b && { x: b.x0 - 4, y: b.y - 1, w: b.x1 - b.x0 + 8, h: 11 }; }
  if (target.rail) { const k = RAIL(), g = k.grab[0]; return { x: g[0], y: k.y + railDy(), w: g[1] - g[0], h: k.h }; }
  if (target.sw) { const k = kit.case.switch, a = swAt() || { ...k, ...(S?.room?.swWas || {}) }; return { x: a.x, y: a.y, w: a.w, h: a.h }; }
  if (target.uid) { const p = S.items.find((o) => o.uid === target.uid); if (!p) return null; const q = placeOf(S, p), it = ITEM[p.id]; return { x: q.x, y: q.y, w: it.w, h: it.h }; }
  const s = S.shelves.find((o) => o.sid === target.sid); if (!s) return null; const b = shelfBox(s); return { x: b.x0, y: b.top, w: b.x1 - b.x0, h: b.bottom - b.top };
}
function drawSel() {
  const b = boxOf(sel); if (!b) { sel = null; pop.hidden = true; return; }
  L.ui.appendChild(el('rect', { class: 'sk-sel', x: b.x - 3, y: b.y - 3, width: b.w + 6, height: b.h + 6, rx: 4 }));
  const m = svg.getScreenCTM(), r = stage.getBoundingClientRect();
  // a small shelf: a grip on each end, drag it to make the shelf shorter or longer
  const gs = sel.sid && S.shelves.find((o) => o.sid === sel.sid);
  if (gs && STRETCH(gs)) {
    const u = 1 / m.a, cy = b.y + b.h / 2;
    [['l', b.x], ['r', b.x + b.w]].forEach(([side, x]) => L.ui.appendChild(el('g', { class: 'sk-grip', 'data-grip': side, transform: `translate(${x} ${cy}) scale(${u})` }, [
      el('circle', { r: 22, class: 'sk-grip-hit' }),
      el('rect', { x: -9, y: -14, width: 18, height: 28, rx: 9, class: 'sk-grip-k' }),
      el('path', { d: 'M-2.5 -6v12M2.5 -6v12', class: 'sk-grip-l' }),
    ])));
  }
  const px = (b.x + b.w / 2) * m.a + m.e - r.left, py = (b.y - 6) * m.d + m.f - r.top;
  pop.style.top = Math.max(py, 48) + 'px';
  pop.replaceChildren();
  const btn = (t, f) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; pop.appendChild(x); };
  if (sel.cab) {
    const sd = sel.cab;
    btn('Put in a fridge', () => { commit(() => { const r = roomOf(); r.fridge ??= {}; r.fridge[sd] = { sh: FR.shelves.slice() }; backMsg(settle(S)); }); select({ fridge: sd }); });
  }
  else if (sel.fridge) {
    const sd = sel.fridge, st = FS[sd];
    btn(st.open ? 'Close door' : 'Open door', () => { frDoor(sd, !st.open); if (st.open) say('Drag a shelf up or down', 2200); setTimeout(render, 420); });
    if (frSh(sd).some((v) => v == null)) btn('Add a shelf', () => commit(() => { if (!frAddShelf(sd)) say('No room for another shelf', 1800); }));
    btn('Back to the cabinet', () => { commit(() => { const r = roomOf(); delete r.fridge[sd]; if (!Object.keys(r.fridge).length) delete r.fridge; FS[sd].open = false; backMsg(settle(S)); }); select(null); });
  }
  else if (sel.fsh) {
    const sd = sel.fsh[0], i = +sel.fsh[1];
    btn('Remove shelf', () => { commit(() => { const sh = frSh(sd).slice(); sh[i] = null; roomOf().fridge[sd].sh = sh; backMsg(settle(S)); }); select(null); });
  }
  else if (sel.side != null) {
    const i = sel.side;
    if (sideDy(i)) btn('Back to its spot', () => commit(() => { if (!sideTo(i, 0, okNow())) say("Something on it wouldn't fit there", 1800); }));
  }
  else if (sel.rail) { if (railDy()) btn('Back to its spot', () => commit(() => { if (!railTo(0)) say('Move the frames up first', 1800); })); }
  else if (sel.sw) {
    if (swAt()) btn('Remove switch', () => commit(() => { roomOf().swWas = { x: swAt().x, y: swAt().y }; S.room.sw = false; }));
    else btn('Put switch back', () => commit(() => { const r = roomOf(); r.sw = r.swWas || undefined; if (!r.sw) delete r.sw; delete r.swWas; }));
  }
  else if (sel.uid) {
    const p = S.items.find((o) => o.uid === sel.uid);
    if (ITEM[p.id].label && !ITEM[p.id].year) {
      const f = document.createElement('input');
      Object.assign(f, { type: 'text', inputMode: PLAY ? 'text' : 'numeric', maxLength: PLAY ? 8 : 4, placeholder: PLAY ? 'Name' : 'Year', value: p.label || '', className: 'sk-yr' });
      f.setAttribute('aria-label', PLAY ? 'Name on it' : 'Year on it');
      const set = () => { const v = f.value.trim(); if (v !== (p.label || '')) { const id = p.uid; commit(() => { const o = S.items.find((x) => x.uid === id); if (v) o.label = v; else delete o.label; }); } };
      f.onchange = set; f.onkeydown = (e) => { if (e.key === 'Enter') { set(); f.blur(); } };
      pop.appendChild(f);
    }
    if (ITEM[p.id].screen) { const id = p.uid; btn(p.photo ? 'Change photo' : 'Add photo', () => pickPhoto(id)); if (p.photo) btn('Remove photo', () => commit(() => { delete S.items.find((x) => x.uid === id).photo; })); }
    btn('Forward', () => restack(sel.uid, 1)); btn('Back', () => restack(sel.uid, -1)); btn('Put away', () => putAway(sel.uid));
  }
  else {
    // a shelf's light can come off (and go back on): s.noLight
    const s = S.shelves.find((o) => o.sid === sel.sid);
    btn(s.noLight ? 'Add light' : 'Remove light', () => { const id = s.sid; commit(() => { const o = S.shelves.find((x) => x.sid === id); if (o.noLight) delete o.noLight; else o.noLight = true; }); pop2(1); });
    btn('Remove shelf', () => removeShelf(sel.sid));
  }
  btn('Done', () => select(null));
  pop.hidden = false;
  const hw = pop.offsetWidth / 2 + 4; pop.style.left = clamp(px, hw, Math.max(hw, r.width - hw)) + 'px';
}
function ghost(kind, key, p, ok) {
  L.ui.replaceChildren();
  if (!p) return;
  if (kind === 'shelf') {
    const a = artOf(p), b = shelfBox(p);
    L.ui.appendChild(use(a.key + '-shelf', partOf(p, a, 'shelf'), 0, 0, { class: 'sk-ghost' + (ok ? '' : ' bad') }));
    L.ui.appendChild(el('rect', { class: 'sk-ring' + (ok ? '' : ' bad'), x: b.x0 - 3, y: b.top - 3, width: b.x1 - b.x0 + 6, height: b.bottom - b.top + 6, rx: 4 }));
    return;
  }
  const it = ITEM[key];
  L.ui.appendChild(use(sym(it), { x: p.x, y: p.y, w: it.w, h: it.h }, 0, 0, { class: 'sk-ghost' + (ok ? '' : ' bad') }));
  L.ui.appendChild(el('rect', { class: 'sk-ring' + (ok ? '' : ' bad'), x: p.x - 2, y: p.y - 2, width: it.w + 4, height: it.h + 4, rx: 4 }));
}

// ---------- tray ----------
// Owner (Dec 2026): no row of tab bubbles. The tray opens on a grid of category tiles (Trophies, Medals, Shelves, Wall, then each
// Stuff category); a tap opens that one, and a "Categories" button at the top goes back.
const MAIN = [['trophy', 'Trophies'], ['medal', 'Medals'], ['shelf', 'Shelves'], ['wall', 'Wall']];
const catItems = (t, sb) => t === 'trophy' || t === 'medal' ? MINE.filter((it) => it.cat === t)
  : kit.items.filter((it) => it.cat === t && (PLAY ? kidOK(it) : !it.who || it.who === who) && (t !== 'stuff' || sb === 'all' || subOf(it) === sb));
// kit subAlias folds one Stuff category into another (owner, Dec 2026: the fridge drinks live with Beer)
const subOf = (it) => (kit.subAlias || {})[it.sub || 'random'] || it.sub || 'random';
// the tile's picture: the piece the kit names for it (subs [key, name, piece], catPics for the main ones), else the most square one
const tilePic = (its, want) => (want && its.find((it) => it.id === want || it.of === want || it.id.startsWith(want + '-'))) || squarest(its);
// the category tile shows its most square piece (a flat book or a long banner reads poorly that small)
const squarest = (its) => its.slice().sort((a, b) => Math.min(b.w, b.h) / Math.max(b.w, b.h) - Math.min(a.w, a.h) / Math.max(a.w, a.h))[0];
function catList() {
  const subList = (kit.subs || []).filter(([k]) => catItems('stuff', k).length);
  return [...MAIN.map(([t, n]) => ({ t, sb: 'all', n, pic: kit.catPics?.[t] })), ...(subList.length ? subList.map(([k, n, pic]) => ({ t: 'stuff', sb: k, n, pic, stuff: true })) : [{ t: 'stuff', sb: 'all', n: 'Stuff', stuff: true }])];
}
function openCat(t, sb = 'all') {
  tab = t; sub = sb;
  home = false; drawTray(); tiles.scrollTo(0, 0);
}
function drawTray() {
  if (EMBED) return;
  head.hidden = home; cats.hidden = !home; tiles.hidden = home;
  if (home) {
    const list = catList(); let lab = false;
    cats.replaceChildren();
    list.forEach((c) => {
      if (c.stuff && !lab && !PLAY) { lab = true; const h = document.createElement('p'); h.className = 'sk-cl'; h.textContent = 'Stuff'; cats.appendChild(h); }
      const its = c.t === 'shelf' ? null : catItems(c.t, c.sb), n = c.t === 'shelf' ? (kit.trayShelves || Object.keys(kit.shelves)).length : its.length;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sk-cat' + (n ? '' : ' none');
      const art = c.t === 'shelf' ? '<span class="sk-shelf-pic"><i style="width:60%"></i></span>' : its.length ? trayPic(tilePic(its, c.pic)) : '<span class="sk-cat-0"></span>';
      b.innerHTML = `<span class="sk-cat-p">${art}</span><span class="sk-cat-n">${c.n}</span><span class="sk-cat-c">${n}</span>`;
      b.onclick = () => openCat(c.t, c.sb);
      cats.appendChild(b);
    });
    if (PLAY) return;
    // owner (Dec 2026): ask the commish for a piece that isn't in the kit (src/lib/shelf-request.js opens the form)
    const rq = document.createElement('div'); rq.className = 'sk-req';
    rq.innerHTML = `<p class="sk-req-t"><b>Don't see it?</b> Ask the commish to add it.</p><button type="button" class="sk-rq" data-shelf-req><i aria-hidden="true"></i><span>Request an item</span></button>`;
    cats.appendChild(rq);
    return;
  }
  const cur = catList().find((c) => c.t === tab && c.sb === sub) || { n: (MAIN.find(([t]) => t === tab) || [, 'Stuff'])[1] };
  $('skTT').textContent = cur.n;
  tiles.replaceChildren();
  const used = new Set(S.items.map((p) => p.id));
  const tile = (d, name, inner) => { const b = document.createElement('button'); b.className = 'sk-tile'; Object.assign(b.dataset, d); b.innerHTML = inner + `<span>${name}</span>`; b.title = name; tiles.appendChild(b); return b; };
  if (tab === 'shelf') for (const k of kit.trayShelves || Object.keys(kit.shelves)) { const t = kit.shelves[k]; const w = Math.round((t.x1 - t.x0) / 3.3); tile({ kind: 'shelf', key: k }, t.name, `<span class="sk-shelf-pic"><i style="width:${w}px"></i></span>`); }
  else catItems(tab, sub).forEach((it) => {
    const b = tile({ kind: 'item', key: it.id }, it.name, trayPic(it));
    if (!PLAY && used.has(it.id) && !it.many && ['trophy', 'medal'].includes(it.cat)) b.classList.add('used');   // owner (Dec 2026): any piece as many times as he likes (frames, boxes, cans); trophies + medals (what he won) stay one each
    if (armed && armed.key === it.id) b.classList.add('armed');
  });
  $('skTN').textContent = tiles.children.length;
  if ((tab === 'trophy' || tab === 'medal') && !tiles.children.length) { const n = document.createElement('p'); n.className = 'sk-none'; n.textContent = tab === 'trophy' ? 'No trophies yet. Win one and it shows up here.' : 'No Big Dots yet. Win one and it shows up here.'; tiles.appendChild(n); }
  if (armed && armed.kind === 'shelf') tiles.querySelector(`[data-key="${armed.key}"]`)?.classList.add('armed');
}
$('skCatBack')?.addEventListener('click', () => { home = true; drawTray(); cats.scrollTo(0, 0); });

// ---------- changes ----------
function commit(f) { hist.push(JSON.stringify(S)); if (hist.length > 60) hist.shift(); f(); save(); render(); drawTray(); }
const backMsg = (n) => n && say(n === 1 ? '1 item went back to the tray' : `${n} items went back to the tray`, 2200);
function removeShelf(sid) {
  const gone = S.items.filter((p) => p.on === sid).map((p) => p.uid); gone.slice().forEach((u) => gone.push(...deps(S, u)));
  commit(() => { S.items = S.items.filter((p) => !gone.includes(p.uid)); S.shelves = S.shelves.filter((s) => s.sid !== sid); S.dark = (S.dark || []).filter((d) => d !== sid); });
  select(null); backMsg(gone.length);
}
function putAway(id) {
  const d = deps(S, id);
  commit(() => { S.items = S.items.filter((o) => o.uid !== id && !d.includes(o.uid)); });
  select(null); backMsg(d.length);
}
// a piece just set down over others of its kind on the same spot stands in front of them (what stands on it comes along)
function front(p) {
  const it = ITEM[p.id], q = placeOf(S, p); if (!q || it.kind === 'wall') return;
  const d = deps(S, p.uid), zs = S.items.filter((o) => o !== p && !d.includes(o.uid) && o.on === p.on && ITEM[o.id].kind === it.kind).filter((o) => { const r = placeOf(S, o); return r && Math.min(q.b, r.b) - Math.max(q.a, r.a) > 0.5; }).map((o) => o.z || 0);
  if (!zs.length) return;
  const z = Math.max(...zs) + 1; if ((p.z || 0) >= z) return;
  S.items.forEach((o) => { if (o === p || d.includes(o.uid)) o.z = z; });
}
// Forward / Back: in front of or behind the other pieces of its kind (what stands on it moves with it)
function restack(id, dir) {
  const p = S.items.find((o) => o.uid === id); if (!p) return;
  const k = ITEM[p.id].kind, d = deps(S, id), zs = S.items.filter((o) => o !== p && !d.includes(o.uid) && ITEM[o.id].kind === k).map((o) => o.z || 0);
  // one more step back (owner, Dec 2026): a shelf piece already behind everything goes under the shelf shadows + lights (`deep`,
  // drawn with the wall pieces, like the foam finger); Forward brings it out from under them first. What stands on it comes along.
  const deepOK = k === 'shelf' && !ITEM[p.id].lean && !placeOf(S, p)?.f?.bg;
  if (deepOK && dir < 0 && !p.deep && (p.z || 0) < 0 && (p.z || 0) < Math.min(...zs)) {
    commit(() => { S.items.forEach((o) => { if (o.uid === id || d.includes(o.uid)) o.deep = true; }); });
    return say('Behind the shelf shadow', 1200);
  }
  if (dir < 0 && p.deep) return say('Already all the way back', 1200);
  if (dir > 0 && p.deep) {
    commit(() => { S.items.forEach((o) => { if (o.uid === id || d.includes(o.uid)) delete o.deep; }); });
    return say('Out of the shadow', 1200);
  }
  const z = dir > 0 ? Math.max(0, ...zs) + 1 : Math.min(0, ...zs) - 1;
  commit(() => { S.items.forEach((o) => { if (o.uid === id || d.includes(o.uid)) o.z = z; }); });
  say(dir > 0 ? 'Moved to the front' : 'Moved to the back', 1200);
}
// a blank trophy / medal just placed: open its menu with the year box ready
function askYear(p) { if (p && ITEM[p.id]?.label && !ITEM[p.id].year && S.items.includes(p) && !p.label) { select({ uid: p.uid }); if (!PLAY) requestAnimationFrame(() => pop.querySelector('.sk-yr')?.focus({ preventScroll: true })); } }
function select(t) { sel = t; pop.hidden = !t; render(); }
const roomOf = () => (S.room ??= {});
// (pieces that already broke the rules before the move, like a built tall plant, don't block it: `keep` = the ones that fit)
const itemsOK = (keep) => S.items.every((p) => { if (keep && !keep.has(p.uid)) return true; const q = p.on === 'wall' ? null : placeOf(S, p); return !q?.f?.bg || itemOK(S, p); });
// a side shelf moved to dy: every piece on it (and on what stands there) must still fit under the cabinets
function sideTo(i, dy, keep) { const r = roomOf(); r.side ??= SS().map(() => 0); const was = r.side[i]; r.side[i] = dy;
  // and nothing standing on it, rule-breaker or not, may rise into the cabinets above
  const cb = SS()[i].cabBottom ?? -1e9, clear = S.items.every((p) => { const q = p.on === 'wall' ? null : placeOf(S, p); return q?.f?.bg?.id !== SS()[i].bg || ITEM[p.id].kind === 'hang' || q.y >= cb - 1 || dy >= was; });
  const walls = S.items.every((p) => p.on !== 'wall' || inTower(p.x, p.y, ITEM[p.id]) || itemOK(S, p));
  if (clear && walls && itemsOK(keep)) return true; r.side[i] = was; return false; }
// the chair rail moved to dy: everything on the side walls (frames, the switch) must still be above it
function railTo(dy) { const r = roomOf(), was = r.rail || 0; r.rail = clamp(dy, 0, RAIL().max); if (!r.rail) delete r.rail;
  const sw = swAt(), okSw = !sw || WALLS().some(([a, b, c, d]) => sw.x >= a - 0.5 && sw.x + sw.w <= c + 0.5 && sw.y >= b - 0.5 && sw.y + sw.h <= d + 0.5);
  if (okSw && S.items.every((p) => p.on !== 'wall' || itemOK(S, p))) return true; if (was) r.rail = was; else delete r.rail; return false; }
// the switch: anywhere on either wall (kit case.switch.walls), nearest spot to (x, y)
function swClamp(x, y) {
  const k = kit.case.switch; let best = null;
  (k.walls ? wallsAt(k.walls) : [[k.x, k.y, k.x + k.w, k.y + k.h]]).forEach(([a, b, c, d]) => {
    // x snaps to the middle of a shiplap board (kit case.switch.cols = board centers), never over a seam
    const cs = (k.cols || []).map((m) => m - k.w / 2).filter((v) => v >= a && v + k.w <= c);
    const qx = cs.length ? cs.reduce((p, v) => (Math.abs(v - x) < Math.abs(p - x) ? v : p)) : clamp(x, a, c - k.w);
    const q = { x: qx, y: clamp(y, b, d - k.h) }; const dd = Math.hypot(q.x - x, q.y - y); if (!best || dd < best.d) best = { ...q, d: dd }; });
  return { x: Math.round(best.x * 100) / 100, y: Math.round(best.y * 2) / 2 };
}
let sayT;
function say(t, ms) { hint.textContent = t; hint.hidden = !t; clearTimeout(sayT); if (ms) sayT = setTimeout(() => { hint.hidden = true; }, ms); }
const pt = (e) => { const m = svg.getScreenCTM().inverse(); const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: q.x, y: q.y }; };
const over = (e, el) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
// over the shelf and not over the tray (on phones/iPad the pinned tray covers the bottom of the shelf)
const inStage = (e) => over(e, stage) && !over(e, tray);
const overBin = (e) => { if (bin.hidden) return false; const r = bin.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
// iPad (any way up) + desktop: tray beside the tower; phones: tray pinned under it
const wide = () => matchMedia('(min-width:700px)').matches;
// iPad/desktop see the whole room (side shelves + cabinets); phones see the tower
const room = () => BGS().length > 0 && (FRAME ? FRAME !== 'tower' : editing() ? !wide() || matchMedia('(min-width:1100px)').matches : wide());
// View first (owner): the shelf opens built; Edit brings out the tray, Undo and Back to the original. iPad portrait edits the
// tower only (the room would be too small beside the tray); iPad landscape + desktop edit the whole room.
let MODE = 'view';
const editing = () => MODE === 'edit';
function setMode(m) {
  MODE = m; root.dataset.mode = m; armed = null; select(null);
  if (!FRAME) { cancelAnimationFrame(panT); panAt = null; PAN = 0; root._panGo?.(0, true); }
  const b = $('skEdit'); if (b) b.textContent = m === 'edit' ? 'Done' : 'Edit shelf';
  fit(); pinTray(); render(); drawTray();
}

// The lifted piece: a new piece from the tray rides under the finger at its real size until it is over the shelf,
// where the snapped ghost takes over (so you see it leave the tray and land).
let lift = null;
function liftOn(d) {
  const k = svg.getScreenCTM().a;
  lift = document.createElement('div'); lift.className = 'sk-lift';
  if (d.kind === 'shelf') { const t = kit.shelves[d.key]; lift.style.width = (t.x1 - t.x0) * k + 'px'; lift.style.height = (t.bottom - t.top) * k + 'px'; lift.innerHTML = '<i class="bar"></i>'; d.lx = (t.x1 - t.x0) * k / 2; d.ly = 6 * k; }
  else { const it = ITEM[d.key]; lift.style.width = it.w * k + 'px'; lift.style.height = it.h * k + 'px'; lift.innerHTML = pic(it); d.lx = d.ox * k; d.ly = d.oy * k; }
  document.body.appendChild(lift);
  requestAnimationFrame(() => lift && lift.classList.add('up'));
}
function liftAt(e, show) {
  if (!lift) return;
  lift.style.transform = `translate(${e.clientX - drag.lx}px,${e.clientY - drag.ly}px)`;
  lift.classList.toggle('gone', !show);
}
function liftOff() { if (lift) { lift.remove(); lift = null; } tiles.querySelectorAll('.lifting,.press').forEach((b) => b.classList.remove('lifting', 'press')); }

// a new piece (from the tray) or a placed one, following the pointer
function aim(e) {
  const d = drag, P = pt(e);
  if (d.kind === 'grip') { grip(d, P); return; }
  edgeScroll(e);
  if (d.kind === 'side') {                          // a floating side shelf: up / down only, stops where its pieces stop fitting
    const o = SS()[d.i], k = (kit.case.bg || []).find((g) => g.id === o.bg), cur = sideDy(d.i);
    const want = clamp(snap(P.y - d.oy), o.y[0], o.y[1]) - k.y;
    let got = cur; const n = Math.max(1, Math.ceil(Math.abs(want - cur) / R.step));
    d.keep ??= okNow();
    for (let s = 1; s <= n; s++) { const v = +(cur + (want - cur) * s / n).toFixed(2); if (sideTo(d.i, v, d.keep)) got = v; else break; }
    sideTo(d.i, got, d.keep); if (got !== cur) { d.moved = true; render(); }
    return;
  }
  if (d.kind === 'fshelf') {                        // a fridge shelf: up / down between its neighbours
    const f = FR[d.sd], cur = frSh(d.sd)[d.i]; frShelfTo(d.sd, d.i, snap(P.y - d.oy - f.y));
    const inside = S.items.filter((p) => p.on !== 'wall' && placeOf(S, p)?.f?.bg?.fr === d.sd);
    if (!inside.every((p) => itemOK(S, p))) frShelfTo(d.sd, d.i, cur);   // a piece in the fridge would no longer fit: the shelf stops
    if (frSh(d.sd)[d.i] !== cur) { d.moved = true; render(); }
    return;
  }
  if (d.kind === 'rail') {                          // the chair rail: down / back up only, stops where a frame or the switch is in the way
    const cur = railDy(), want = clamp(snap(P.y - d.oy) - RAIL().y, 0, RAIL().max);
    let got = cur; const n = Math.max(1, Math.ceil(Math.abs(want - cur) / R.step));
    for (let s = 1; s <= n; s++) { const v = +(cur + (want - cur) * s / n).toFixed(2); if (railTo(v)) got = v; else break; }
    railTo(got); if (got !== cur) { d.moved = true; render(); }
    return;
  }
  if (d.kind === 'sw') {
    bin.classList.toggle('hot', overBin(e));
    const q = swClamp(P.x - d.ox, P.y - d.oy), r = roomOf();
    if (!r.sw || r.sw.x !== q.x || r.sw.y !== q.y) { r.sw = q; delete r.swWas; d.moved = true; render(); }
    return;
  }
  if (d.kind === 'shelf') {
    if (d.sid) {                                  // moving a placed shelf: live, stops at the last spot that fits
      const s = S.shelves.find((o) => o.sid === d.sid), want = { top: P.y - d.oy, x: P.x - d.ox };
      bin.classList.toggle('hot', overBin(e));
      const c = shelfAt(s, want.top, want.x, s);
      if (c && (c.top !== s.top || c.x !== s.x)) { Object.assign(s, { top: c.top, x: c.x }); d.moved = true; render(); }
      return;
    }
    liftAt(e, !inStage(e));
    if (!inStage(e)) { ghost(); d.spot = null; return; }
    const t = kit.shelves[d.key], s = { sid: 'new', type: d.key, top: 0, x: t.x0 };
    const c = shelfAt(s, P.y - 6, P.x - (t.x1 - t.x0) / 2);
    d.spot = c; ghost('shelf', d.key, c || { ...s, top: snap(P.y - 6), x: s.type === 'full' ? t.x0 : P.x - (t.x1 - t.x0) / 2 }, !!c);
    return;
  }
  const it = ITEM[d.key];
  bin.classList.toggle('hot', overBin(e));
  if (!d.uid) liftAt(e, !inStage(e));
  if (!inStage(e) || overBin(e)) { ghost(); d.spot = null; return; }
  const x = P.x - d.ox, y = P.y - d.oy;
  const p = { uid: d.uid || 'new', id: d.key };
  const q = itemAt(p, x, y);
  d.spot = q;
  if (q) { const w = placeOf(S, q); ghost('item', d.key, { x: w.x, y: w.y }, true); }
  else ghost('item', d.key, { x, y }, false);
}
// drag a small shelf's end: its width follows (snapped), stops at the last width that fits (other shelves, pieces on it)
function grip(d, P) {
  const s = S.shelves.find((o) => o.sid === d.sid); if (!s) return;
  const lo = IN.x0 - 14, hi = IN.x1 + 14;
  let x0 = d.x0, x1 = d.x1;
  if (d.side === 'r') x1 = clamp(snap(P.x), x0 + WMIN, Math.min(hi, x0 + WMAX()));
  else x0 = clamp(snap(P.x), Math.max(lo, x1 - WMAX()), x1 - WMIN);
  if (x0 === s.x && x1 === s.x + SW(s)) return;
  const c = { ...s, x: x0, w: +(x1 - x0).toFixed(2) };
  // pieces on it keep their spot on the wall (they're stored from the shelf's left end)
  const dx = x0 - s.x, st = withShelf(S, c);
  const moved = { ...st, items: st.items.map((p) => (p.on === s.sid && p.dx != null ? { ...p, dx: p.dx - dx } : p)) };
  if (!shelfOK(moved, c, d.keep || (d.keep = okNow()))) return;
  S = moved; d.moved = true; render();
}
// touch: what was moved stays picked (green line), so it can be moved again straight away
function land(e) {
  const d = drag; land0(e);
  if (e.pointerType !== 'touch' || !d) return;
  const t = d.kind === 'fshelf' ? { fsh: d.sd + d.i } : d.kind === 'side' ? { side: d.i } : d.kind === 'rail' ? { rail: 1 } : d.kind === 'sw' ? (swAt() ? { sw: 1 } : null)
    : d.uid && S.items.some((o) => o.uid === d.uid) ? { uid: d.uid } : d.sid && S.shelves.some((o) => o.sid === d.sid) ? { sid: d.sid } : null;
  if (t) select(t);
}
function land0(e) {
  const d = drag, toBin = overBin(e); drag = null; liftOff(); svg.classList.remove('dragging'); bin.hidden = true; bin.classList.remove('hot'); L.ui.replaceChildren();
  if (d.kind === 'side' || d.kind === 'sw' || d.kind === 'rail' || d.kind === 'fshelf') {
    if (d.kind === 'sw' && toBin) { S = JSON.parse(d.before); commit(() => { const r = roomOf(), a = swAt(); if (a) r.swWas = { x: a.x, y: a.y }; r.sw = false; }); pop2(); return; }
    if (d.moved) { hist.push(d.before); save(); pop2(); if ($('skUndo')) $('skUndo').disabled = false; }
    render(); return;
  }
  if (d.kind === 'grip') { if (d.moved) { hist.push(d.before); save(); pop2(); if ($('skUndo')) $('skUndo').disabled = false; } render(); return; }
  if (d.kind === 'shelf' && d.sid) {
    if (toBin) { S = JSON.parse(d.before); removeShelf(d.sid); return; }
    if (d.moved) { hist.push(d.before); save(); pop2(); }
    render(); return;
  }
  if (d.uid && toBin) { S = JSON.parse(d.before); putAway(d.uid); return; }
  if (!d.spot) { if (d.uid) { S = JSON.parse(d.before); render(); say("That doesn't fit there", 1600); } else if (inStage(e)) say("That doesn't fit there", 1600); return; }
  const before = d.uid ? d.before : JSON.stringify(S);
  if (d.uid) S = JSON.parse(d.before);
  hist.push(before);
  if (d.kind === 'shelf') S.shelves.push({ ...d.spot, sid: uid() });
  else { const old = d.uid && S.items.find((o) => o.uid === d.uid), q = { ...d.spot, uid: d.uid || uid() };
    // a moved piece keeps what's its own (photo/GIF on a screen, its Forward/Back z, ...); only where it stands changes
    if (old) for (const [k, v] of Object.entries(old)) if (!(k in q) && !['on', 'x', 'y', 'dx', 'ov'].includes(k)) q[k] = v; S.items = S.items.filter((o) => o.uid !== q.uid); S.items.push(q); front(q); }
  const n = settle(S);
  armed = null; save(); render(); drawTray(); say(''); backMsg(n); pop2();
  if (!d.uid && d.kind === 'item') askYear(S.items[S.items.length - 1]);
}
// while dragging, holding near the top (under the pinned header) or the bottom (above the pinned tray) scrolls the page
let edge = null;
// how far down the site's pinned header (+ the pinned pill row on iPad/desktop) reaches
function pinnedTop() {
  let b = Math.max(0, document.getElementById('s4-hdr')?.getBoundingClientRect().bottom || 0);
  const pr = document.querySelector('.s4-pills-stick');
  if (pr && pr.offsetParent) b = Math.max(b, (parseFloat(getComputedStyle(pr).top) || 0) + pr.offsetHeight);
  return b;
}
const edgeTop = pinnedTop;
// iPad/desktop: the tray stays in view just under the pinned header while the tower scrolls
// iPad/desktop: the tray rides along under the pinned header and runs down to the bottom of the screen
function pinTray() { const w = wide(), top = pinnedTop() + 12; tray.style.top = w ? top + 'px' : ''; tray.style.maxHeight = w ? innerHeight - top - 16 + 'px' : ''; }
function edgeScroll(e) {
  if (!edge) { edge = { top: edgeTop(), e }; requestAnimationFrame(edgeTick); }
  edge.e = e;
}
function edgeTick() {
  if (!drag || !edge) { edge = null; return; }
  const y = edge.e.clientY, bot = wide() ? innerHeight : Math.min(innerHeight, tray.getBoundingClientRect().top), Z = 70;
  if (y > edge.top + Z && y < bot - Z) edge.ok = true;   // only after the finger has been over the shelf (not on the way out of the tray)
  let v = 0;
  if (!edge.ok) { requestAnimationFrame(edgeTick); return; }
  if (y < edge.top + Z && y > edge.top - 40) v = -Math.ceil((edge.top + Z - y) / 5);
  else if (y > bot - Z && y < bot + 10) v = Math.ceil((y - (bot - Z)) / 5);
  if (v) { const before = scrollY; scrollBy(0, v); if (scrollY !== before) aim(edge.e); }
  requestAnimationFrame(edgeTick);
}
function startDrag(d, e, capEl) {
  drag = d; edge = null; select(null); armed = null; say('');
  svg.classList.add('dragging');
  if (d.uid || d.sid || d.kind === 'sw') bin.hidden = false;
  else if (d.kind !== 'side' && d.kind !== 'rail' && d.kind !== 'fshelf') liftOn(d);
  try { capEl.setPointerCapture(e.pointerId); } catch {}
  aim(e);
}

function wire() {
  // tray: drag a tile out, or tap it and then tap the shelf
  let pend = null;
  tiles.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.sk-tile'); if (!b || b.classList.contains('used')) return;
    pend = { b, x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType };
    b.classList.add('press');
    // touch: press and hold lifts it out in any direction (a quick swipe still scrolls the tray)
    if (e.pointerType === 'touch') { const me = pend; me.t = setTimeout(() => { if (pend === me) { me.held = true; navigator.vibrate?.(8); } }, 260); }
  });
  // once a piece is lifted, the finger moves it instead of scrolling the tray or the page
  tiles.addEventListener('touchmove', (e) => { if (drag || (pend && pend.held)) e.preventDefault(); }, { passive: false });
  const fromTile = (e) => {
    const { kind, key } = pend.b.dataset;
    let ox = 0, oy = 0;
    if (kind === 'item') { const it = ITEM[key]; ox = it.w / 2; oy = it.kind === 'hang' ? 4 : it.kind === 'wall' ? it.h - 4 : it.h - (it.base || 0) - 2; }
    pend.b.classList.add('lifting'); clearTimeout(pend.t);
    startDrag({ kind, key, ox, oy }, e, tiles); pend = null;
  };
  tiles.addEventListener('pointermove', (e) => {
    if (drag) { aim(e); return; }
    if (!pend || e.pointerId !== pend.id) return;
    const dx = e.clientX - pend.x, dy = e.clientY - pend.y;
    if (Math.hypot(dx, dy) < 7) return;
    if (pend.type === 'touch' && !pend.held) { const out = wide() ? -dx > Math.abs(dy) : -dy > Math.abs(dx); if (!out) { clearTimeout(pend.t); pend.b.classList.remove('press'); pend = null; return; } }
    fromTile(e);
  });
  tiles.addEventListener('pointerup', (e) => {
    if (drag) { land(e); return; }
    if (!pend) return; const { kind, key } = pend.b.dataset; clearTimeout(pend.t); pend.b.classList.remove('press'); pend = null;
    armed = armed && armed.key === key ? null : { kind, key };
    drawTray(); say(armed ? 'Tap the shelf where it goes' : '');
  });
  tiles.addEventListener('pointercancel', () => { if (pend) { clearTimeout(pend.t); pend.b.classList.remove('press'); } pend = null; if (drag) { drag = null; liftOff(); ghost(); render(); bin.hidden = true; } });

  // the shelf: drag placed pieces; tap to pick one; tap an empty spot to place an armed tile
  // touch (owner: a thumb scrolling the page kept grabbing pieces): a piece only moves after a short press and hold
  // (HOLD ms, a little glow + buzz says it's picked up); a swipe that starts on a piece just scrolls. The grips move at once.
  const HOLD = 180;
  // A picked piece (green dotted line) moves at once (owner, Dec 2026: the hold made pieces hard to grab): a touch anywhere inside
  // its box grabs it, no hold, and the page doesn't scroll. Not picked = the hold as before, so a swipe still scrolls.
  const selEl = () => !sel ? null : svg.querySelector(sel.uid ? `g[data-uid="${CSS.escape(sel.uid)}"]` : sel.sid ? `[data-sid="${CSS.escape(sel.sid)}"]` : sel.side != null ? `[data-side="${sel.side}"]` : sel.sw ? '[data-sw]' : sel.rail ? '[data-rail]' : sel.fsh ? `[data-fshelf="${sel.fsh}"]` : null);
  const inSel = (cx, cy) => { if (!sel || !editing()) return false; const b = boxOf(sel); if (!b) return false; const P = pt({ clientX: cx, clientY: cy }), pad = 8 / (svg.getScreenCTM()?.a || 1); return P.x >= b.x - pad && P.x <= b.x + b.w + pad && P.y >= b.y - pad && P.y <= b.y + b.h + pad; };
  svg.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (editing() && (e.target.closest('[data-grip]') || (t && e.touches.length === 1 && inSel(t.clientX, t.clientY)))) e.preventDefault(); }, { passive: false });
  svg.addEventListener('touchmove', (e) => { if (drag || down?.held) e.preventDefault(); }, { passive: false });
  let down = null;
  // a piece in the fridge sits under the fridge's shelf grips + light tap areas: a press on one of those grabs the piece instead
  const frPiece = (e) => document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.closest?.('.sk-fr [data-uid]'))?.closest('[data-uid]') || null;
  // the tap areas of the room parts (a lower cabinet's "Put in a fridge", the chair rail, a side shelf, the switch) sit over
  // everything; a press on a piece standing in front of them (chips on a counter, the Terrible Towel over a cabinet door)
  // grabs the piece (owner: whatever is in front takes the tap). Side-wall pieces hang behind the side shelves, so they never win.
  const roomPiece = (e) => document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.closest?.('[data-uid]') && !n.closest('.sk-sidew,.sk-ghost'))?.closest('[data-uid]') || null;
  const unhold = () => { if (!down) return; clearTimeout(down.t); down.g?.classList.remove('sk-held'); };
  svg.addEventListener('pointerdown', (e) => {
    const gr = editing() && sel?.sid ? e.target.closest('[data-grip]') : null;
    if (gr) {   // stretch a small shelf from one end
      const sh = S.shelves.find((o) => o.sid === sel.sid);
      e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch {}
      drag = { kind: 'grip', sid: sh.sid, side: gr.dataset.grip, x0: sh.x, x1: sh.x + SW(sh), before: JSON.stringify(S) }; svg.classList.add('dragging'); down = null; return;
    }
    const pick = e.pointerType === 'touch' && inSel(e.clientX, e.clientY) ? selEl() : null;
    let g = pick || (editing() ? e.target.closest('[data-uid],[data-sid],[data-side],[data-sw],[data-rail],[data-fshelf],[data-fridge],[data-cab]') : null);
    if (editing() && !pick && !g?.dataset.uid) { const f = frPiece(e) || (g && (g.dataset.cab || g.dataset.rail || g.dataset.side != null || g.dataset.sw) ? roomPiece(e) : null); if (f) g = f; }
    unhold(); down = { x: e.clientX, y: e.clientY, g, id: e.pointerId, touch: e.pointerType === 'touch' };
    if (pick) { down.held = true; try { svg.setPointerCapture(e.pointerId); } catch {} }
    else if (g && down.touch) { const me = down; me.t = setTimeout(() => { if (down !== me) return; me.held = true; g.classList.add('sk-held'); navigator.vibrate?.(8); try { svg.setPointerCapture(me.id); } catch {} }, HOLD); }
    else if (g) { try { svg.setPointerCapture(e.pointerId); } catch {} }
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag) { aim(e); return; }
    if (!down || !down.g || e.pointerId !== down.id) return;
    const far = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (down.touch && !down.held) { if (far > 10) { unhold(); down = null; } return; }   // moved before the hold: a scroll
    if (far < 5) return;
    if (down.g.dataset.fridge || down.g.dataset.cab) { if (far > 10) { unhold(); down = null; } return; }   // fridge / cabinet: taps only
    unhold();
    const P = pt({ clientX: down.x, clientY: down.y }), before = JSON.stringify(S);
    if (down.g.dataset.fshelf) {
      const sd = down.g.dataset.fshelf[0], i = +down.g.dataset.fshelf[1];
      startDrag({ kind: 'fshelf', sd, i, oy: P.y - FR[sd].y - frSh(sd)[i], before }, e, svg);
    } else if (down.g.dataset.side != null) {
      const i = +down.g.dataset.side, b = BGS().find((g) => g.id === SS()[i].bg);
      startDrag({ kind: 'side', i, oy: P.y - b.y, before }, e, svg);
    } else if (down.g.dataset.rail) {
      startDrag({ kind: 'rail', oy: P.y - RAIL().y - railDy(), before }, e, svg);
    } else if (down.g.dataset.sw) {
      const a = swAt() || { ...kit.case.switch, ...(S.room?.swWas || {}) };
      startDrag({ kind: 'sw', ox: P.x - a.x, oy: P.y - a.y, before }, e, svg);
    } else if (down.g.dataset.uid) {
      const p = S.items.find((o) => o.uid === down.g.dataset.uid), q = placeOf(S, p);
      const dd = deps(S, p.uid); S.items = S.items.filter((o) => o !== p && !dd.includes(o.uid)); render();
      startDrag({ kind: 'item', key: p.id, uid: p.uid, ox: P.x - q.x, oy: P.y - q.y, before }, e, svg);
    } else {
      const s = S.shelves.find((o) => o.sid === down.g.dataset.sid);
      startDrag({ kind: 'shelf', sid: s.sid, ox: P.x - s.x, oy: P.y - s.top, before }, e, svg);
    }
    down = null;
  });
  svg.addEventListener('pointerup', (e) => {
    if (drag) { land(e); unhold(); down = null; return; }
    if (!down) return; unhold(); const g = down.g; down = null;
    if (g && g.dataset.fridge) { select({ fridge: g.dataset.fridge }); return; }
    if (g && g.dataset.cab) { select({ cab: g.dataset.cab }); say('Swap it for a fridge', 2000); return; }
    if (g && g.dataset.fshelf) { select({ fsh: g.dataset.fshelf }); say('Drag it up or down', 2000); return; }
    if (g) { select(g.dataset.side != null ? { side: +g.dataset.side } : g.dataset.rail ? { rail: 1 } : g.dataset.sw ? { sw: 1 } : g.dataset.uid ? { uid: g.dataset.uid } : { sid: g.dataset.sid }); if (g.dataset.side != null) say('Drag it up or down', 2000); else if (g.dataset.sw) say('Drag it anywhere on the wall', 2000); else if (g.dataset.rail) say('Drag it down to make room on the wall', 2200); const sh = g.dataset.sid && S.shelves.find((o) => o.sid === g.dataset.sid); if (sh && STRETCH(sh)) say('Drag an end to make it longer or shorter', 2400); return; }
    if (armed) {
      const P = pt(e);
      if (armed.kind === 'shelf') { const t = kit.shelves[armed.key]; const c = shelfAt({ sid: 'new', type: armed.key, top: 0, x: t.x0 }, P.y - 6, P.x - (t.x1 - t.x0) / 2); if (c) { commit(() => S.shelves.push({ ...c, sid: uid() })); pop2(); } else say("No room for a shelf there", 1600); }
      else { const it = ITEM[armed.key]; const q = itemAt({ uid: 'new', id: armed.key }, P.x - it.w / 2, it.kind === 'hang' ? P.y - 4 : it.kind === 'wall' ? P.y - it.h / 2 : P.y - it.h + (it.base || 0)); if (q) { const nw = { ...q, uid: uid() }; armed = null; commit(() => { S.items.push(nw); front(nw); }); say(''); pop2(); askYear(nw); } else say("That doesn't fit there", 1600); }
      return;
    }
    const fl = e.target.closest('[data-flight]'); if (fl) { frLightTap(fl.dataset.flight[0], +fl.dataset.flight[1]); return; }
    const fd = e.target.closest('[data-fridge]'); if (fd) { select(null); frDoor(fd.dataset.fridge, !FS[fd.dataset.fridge].open); return; }
    const lt = e.target.closest('[data-light]'); if (lt) { select(null); if (lt.dataset.light === 'all') flipAll(); else flipLight(lt.dataset.light); return; }
    select(null);
  });
  svg.addEventListener('pointercancel', () => { if (drag) { if (drag.before) S = JSON.parse(drag.before); drag = null; bin.hidden = true; render(); } unhold(); down = null; });

  addEventListener('keydown', (e) => { if (e.key === 'Escape') { armed = null; select(null); drawTray(); say(''); } });
  addEventListener('resize', () => { if (!S || document.activeElement?.classList.contains('sk-yr')) return; fit(); pinTray(); if (sel) render(); drawTray(); });
  // the drawer: it starts hidden and comes and goes with the tabs, so fit again whenever its width changes
  // the profile page builds it out of sight before the drawer opens (no "Loading" wait); 'sk-show' = it just came on screen,
  // so the lights flicker on then, where they can be seen
  if (EMBED) { let w0 = 0; new ResizeObserver(() => { const w = root.clientWidth; if (S && w && w !== w0) { w0 = w; fit(); render(); } }).observe(root); root.addEventListener('sk-show', () => { if (S) flicker(); }); return; }
  addEventListener('pagehide', () => { if (saveT) push(); });
  $('skLights').onclick = flipAll;
  $('skEdit').onclick = () => setMode(editing() ? 'view' : 'edit');
  $('skUndo').onclick = () => { if (!hist.length) return; S = JSON.parse(hist.pop()); sel = null; pop.hidden = true; save(); render(); drawTray(); };
  if (PLAY) { root.addEventListener('sk-clear', () => { select(null); commit(() => { S = fresh(); }); say('All clear. Undo brings it back', 2600); }); return; }
  $('skReset').onclick = () => commit(() => { S = tidy(start()); });
  $('skPub').onclick = async () => { $('skPub').disabled = true; if (await push(true)) say("Published. It's in the drawer now.", 2600); else status(); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && earnEl) earnEl.querySelector('[data-a=later]').click(); });
}

load().catch((err) => { const l = $('skLoad'); if (l) l.textContent = "The shelf kit didn't load."; console.error(err); });
