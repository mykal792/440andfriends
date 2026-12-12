// Season History > BANK on this site's profiles shows what the season NETTED:
// everything won minus the dues + waiver tax paid in, with a black "DUES PAID"
// row in the legend (not in the bar). Owner, Dec 2026.
//
// profile-stats.html (440-data) is shared with the Wix site, which keeps its old
// winnings-only box, so the change is laid over the widget's code here at build
// time (Widget `replaceJs`): the widget's own seasonBank is renamed and this one
// takes its name. If 440-data ever renames that function, the anchor misses, the
// build warns (src/components/Widget.astro) and the old box simply stays.
const ANCHOR = 'function seasonBank(g, x, y, w, s, live, p){';

const NET_BANK = `function seasonBank(g, x, y, w, s, live, p){
  // Live season: the ledger. Past seasons: prize-history.json (dues + tax = buy_in).
  // Layout (site): title + rank; the net number; the
  // winnings bar; then the prizes + dues as a two-column key under the bar.
  card(g, x, y, w, 94.05, 10.8);
  txt(g, "lab", x + 14.12, y + 13.13, "s", "BANK");
  var buyIn = live ? p.season.buy_in : s.buy_in;
  var paid = typeof buyIn === "number" ? buyIn : null;
  var b = live ? (p.season.bonuses || []) : (s.bonuses || null);
  txt(g, "sub3", x + 13.82, y + 20.5, "s", paid === null ? "WINNINGS" : (live ? "PROFIT SO FAR" : "PROFIT"));
  txt(g, "rank", x + w - 16.05, y + 13.81, "e", live ? rank((p.season.ranks || {}).bank) : (s.ranks && s.ranks.bank ? rank(s.ranks.bank) : ""));
  var sum = function(t){ return (b || []).filter(function(q){ return q.type === t; }).reduce(function(a, q){ return a + (q.amount || 0); }, 0); };
  var yr = live ? p.season.season : s.season;
  var parts = [{k: "WEEKLY BONUS", v: sum("category"), c: BANK_C.category},
               {k: "HIGH SCORE",   v: sum("high"),     c: BANK_C.high},
               {k: "DOT POT",      v: sum("dot"),      c: BANK_C.dot, from: 2026},
               {k: "SQUID GAME",   v: sum("squid"),    c: BANK_C.squid, from: 2020},
               {k: "DRAFTKINGS",   v: sum("dk") + sum("thanksgiving") + sum("turkey"), c: BANK_C.dk, from: 2020},
               {k: "PLAYOFF",      v: sum("playoff"),  c: BANK_C.playoff}]
              .filter(function(pt){ return !pt.from || yr >= pt.from || pt.v; });
  var cash = function(v){ return "$" + (v % 1 ? v.toFixed(2) : String(v)); };
  var MF = {"font-size": 4.3, "letter-spacing": 0.05};   // Rotundo, a touch smaller than the widget's 4.85 legend
  var L = x + 13.2, R = x + w - 13.2;            // the bar's and the key's edges
  var total = parts.reduce(function(a, q){ return a + q.v; }, 0);
  var all = (b || []).reduce(function(a, q){ return a + (q.amount || 0); }, 0);
  // the big number: what the season made or lost (red when it lost money)
  var net = paid === null ? all : Math.round((all - paid) * 100) / 100;
  var big = txt(g, "num", x + 11.38, y + 43.4, "s", b ? money(net) : "-", {fill: b && net < 0 ? "#ff697b" : ART.money});
  var room = x + w - 13.2 - (x + 11.38), bw0 = big.getComputedTextLength() * (STY.num.sx || 1);
  if (bw0 > room) big.setAttribute("font-size", (STY.num.size * room / bw0).toFixed(2));
  // the winnings bar
  var bx = x + 10.74, bw = w - 20.83, by = y + 48.6, bh = 11.6;
  var id = "hb" + Math.random().toString(36).slice(2, 8);
  var clip = el("clipPath", {id: id}, g);
  el("rect", {x: bx, y: by, width: bw, height: bh, rx: 4.85}, clip);
  var bg = el("g", {"clip-path": "url(#" + id + ")"}, g);
  el("rect", {x: bx, y: by, width: bw, height: bh, fill: C.div}, bg);
  var cx = bx;
  parts.forEach(function(pt){
    if (!pt.v) return;
    var sw = bw * pt.v / total;
    el("rect", {x: cx, y: by, width: sw + 0.2, height: bh, fill: pt.c}, bg);
    var lt = txt(g, "bar", cx + sw / 2, by + 8.5, "m", "$" + (Math.round(pt.v * 100) / 100), {"font-size": 7.4});
    if (lt.getComputedTextLength() * STY.bar.sx + 5 > sw) g.removeChild(lt);
    cx += sw;
  });
  // the key: the prizes, then DUES PAID (black dot, never in the bar); two columns, filled down then across
  var keys = parts.map(function(pt){ return {k: pt.k, c: pt.c, t: b ? cash(pt.v) : "-"}; });
  if (paid !== null) keys.push({k: "DUES PAID", c: "#333", t: "-" + cash(paid)});
  var rowsN = Math.ceil(keys.length / 2), gap = 9, colW = (R - L - gap) / 2;
  var pitch = rowsN > 3 ? 6.6 : 7.1, top = by + bh + (rowsN > 3 ? 7 : 7.6);
  keys.forEach(function(k, j){
    var col = Math.floor(j / rowsN), row = j % rowsN;
    var c0 = L + col * (colW + gap), yy = top + row * pitch;
    el("circle", {cx: c0 + 1.6, cy: yy - 1.6, r: 1.9, fill: k.c}, g);
    txt(g, "tiny", c0 + 6, yy, "s", k.k, MF);
    txt(g, "tiny", c0 + colW, yy, "e", k.t, MF);
  });
}
function seasonBankWix(g, x, y, w, s, live, p){`;

// Weekly Bonus money is violet on this site (owner, Dec 2026: red read as money lost); Wix keeps red
const BONUS_VIOLET = [['bonus: "#ed402e"', 'bonus: "#7b6ef6"'], ['category: "#ed402e"', 'category: "#7b6ef6"'],
  // the Career Bank's dues row reads the same as the season box's
  ['label: "DUES/TAX PAID"', 'label: "DUES PAID"']];

export const NET_BANK_JS = [[ANCHOR, NET_BANK], ...BONUS_VIOLET];
