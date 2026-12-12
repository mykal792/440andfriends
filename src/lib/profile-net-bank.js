// Season History > BANK on this site's profiles shows what the season NETTED:
// everything won minus the dues + waiver tax paid in, with a black "DUES/TAX PAID"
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
  // Layout (site): title + rank; the net number with DUES/TAX PAID beside it; the
  // winnings bar; then the prizes as a two-column key in Madefor under the bar.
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
  // a style attribute: the widget's CSS sets Rotundo on every <text>, which beats a font-family attribute
  var MF = {style: "font-family:'Madefor 440','Wix Made for Text',sans-serif;font-weight:500", "font-size": 4.7, "letter-spacing": 0.15};
  var L = x + 13.2, R = x + w - 13.2;            // the bar's and the key's edges
  // DUES/TAX PAID: a black dot, right-aligned on the number's line (never in the bar)
  var dl = R;
  if (paid !== null) {
    var dt = txt(g, "tiny", R, y + 42.2, "e", "DUES/TAX PAID: -" + cash(paid), MF);
    dl = R - dt.getComputedTextLength();
    el("circle", {cx: dl - 4.2, cy: y + 40.6, r: 2.15, fill: "#333"}, g);
    dl -= 8;
  }
  var total = parts.reduce(function(a, q){ return a + q.v; }, 0);
  var all = (b || []).reduce(function(a, q){ return a + (q.amount || 0); }, 0);
  // the big number: what the season made or lost (red when it lost money)
  var net = paid === null ? all : Math.round((all - paid) * 100) / 100;
  var big = txt(g, "num", x + 11.38, y + 45.2, "s", b ? money(net) : "-", {fill: b && net < 0 ? "#ff697b" : ART.money});
  var room = dl - 5 - (x + 11.38), bw0 = big.getComputedTextLength() * (STY.num.sx || 1);
  if (bw0 > room) big.setAttribute("font-size", (STY.num.size * room / bw0).toFixed(2));
  // the winnings bar
  var bx = x + 10.74, bw = w - 20.83, by = y + 51.2, bh = 12.5;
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
    var lt = txt(g, "bar", cx + sw / 2, by + 9.1, "m", "$" + (Math.round(pt.v * 100) / 100), {"font-size": 7.4});
    if (lt.getComputedTextLength() * STY.bar.sx + 5 > sw) g.removeChild(lt);
    cx += sw;
  });
  // the key: two columns, filled down then across; dot, name, dollars at the column's right
  var rowsN = Math.ceil(parts.length / 2), gap = 9, colW = (R - L - gap) / 2;
  var top = by + bh + 7.6, pitch = rowsN > 2 ? 7.1 : 8;
  parts.forEach(function(pt, j){
    var col = Math.floor(j / rowsN), row = j % rowsN;
    var c0 = L + col * (colW + gap), yy = top + row * pitch;
    el("circle", {cx: c0 + 1.6, cy: yy - 1.6, r: 1.9, fill: pt.c}, g);
    txt(g, "tiny", c0 + 6, yy, "s", pt.k, MF);
    txt(g, "tiny", c0 + colW, yy, "e", b ? cash(pt.v) : "-", MF);
  });
}
function seasonBankWix(g, x, y, w, s, live, p){`;

export const NET_BANK_JS = [[ANCHOR, NET_BANK]];
