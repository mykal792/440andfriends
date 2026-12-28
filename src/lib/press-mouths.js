// The owner's press-conference mouths (src/components/press-art/mouth-1..8.svg: 1-6 talk, 7 smile and 8 frown are
// for before and after talking) and the skin around them.
// A member with his own set (press-art/<key>/) has them placed in the same box already: no patch, FIT or LIFT.
// He drew one skin patch for all of them; skin(k, w) refits it: everything below the lips stretches by k, the width by w,
// so the beard sits the same distance under a shut mouth as under a wide open one. The top edge
// only moves for the frown: it arches up in the middle there (a = how much, 0 to 1), the way he drew it.
const P = [[99.86,2.72],[95.44,-.87,88.27,-.18,82.18,.75],[74.73,1.9,67.27,3.04,59.82,4.19],[57.25,4.59,54.43,4.91,51.8,4.77],[49.17,4.92,46.35,4.59,43.78,4.19],
  [36.33,3.04,28.87,1.9,21.42,.75],[15.33,-.19,8.17,-.87,3.74,2.72],[.97,4.97,.13,8.39,.03,11.61],[-.95,44.31,19.8,58.65,26.46,63.09],[33.73,67.94,33.26,52.85,51.8,52.85],
  [70.88,52.85,69.87,67.94,77.14,63.09],[83.8,58.65,107.21,37.93,103.57,11.61],[103.13,8.42,102.64,4.97,99.86,2.72]];
// the first six pieces of P (the top edge), arched like his frown's patch
const ARCH = [[99.86,2.72],[97.62,.9,91.02,-.85,82.18,-2.13],[75.66,-3.07,67.93,-3.76,59.82,-4.03],[57.24,-4.12,54.61,-4.17,51.98,-4.17],[49.19,-4.18,46.45,-4.14,43.78,-4.06],
  [35.43,-3.81,27.79,-3.14,21.42,-2.22],[12.46,-.93,6.03,.87,3.74,2.72]];
const LIP = 12, MID = 51.8;
export const FIT = { 1: [.6, .92], 2: [.86, 1], 3: [.97, 1], 4: [1.1, 1], 5: [.86, .74], 6: [.7, 1], 7: [.68, 1], 8: [.6, .95, 1] };
// the shut mouth sits a little higher than he drew it (owner, Dec 2026: it was low and made the moustache look odd)
export const LIFT = { 1: -6, 7: -4, 8: -4.17 }; // the frown's box is 4.17 taller at the top
// big = teeth showing, right after he has answered a good one; only in a member's own set, else the smile
export const REST = { smile: 7, straight: 1, frown: 8, big: 9 };
// the eyebrows that go with each quiet face (press-stage.js; while he talks they follow his voice, press-mood.js)
export const BROW = { 7: { up: .35 }, 9: { up: .5 }, 8: { turn: .2 } };
export function skin(k, w, a = 0) {
  return P.map((s, i) => (i ? 'C' : 'M') + s.map((u, j) => { const v = a && ARCH[i] ? u + (ARCH[i][j] - u) * a : u; return +(j % 2 ? (v > LIP ? LIP + (v - LIP) * k : v) : MID + (v - MID) * w).toFixed(2); }).join(' ')).join('') + 'Z';
}
// where the 103.95 x 64.04 mouth box goes on an avatar drawn like the owner's (498.93 x 571.03)
export const SPOT = [197.5, 255];
export const SKIN = '#e89b80';
