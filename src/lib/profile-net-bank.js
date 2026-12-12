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
  // Live season: the ledger. Past seasons: prize-history.json (dues + tax = buy_in)
  card(g, x, y, w, 94.05, 10.8);
  txt(g, "lab", x + 14.12, y + 13.13, "s", "BANK");
  var buyIn = live ? p.season.buy_in : s.buy_in;
  var paid = typeof buyIn === "number" ? buyIn : null;
  var b = live ? (p.season.bonuses || []) : (s.bonuses || null);
  txt(g, "sub3", x + 13.82, y + 20.5, "s", paid === null ? "WINNINGS" : (b && live ? "PROFIT SO FAR" : "PROFIT"));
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
  // the legend: each prize, then the dues + tax paid in (a black dot, never in the bar)
  var rows = parts.map(function(pt){ return {k: pt.k, c: pt.c, t: b ? cash(pt.v) : "-"}; });
  if (paid !== null) rows.push({k: "DUES/TAX PAID", c: "#333", t: "-" + cash(paid)});
  var n = rows.length, lp = n <= 5 ? 7.9 : n === 6 ? 6.9 : 6.05, ly = n >= 7 ? 27.9 : 29.54;
  var lg = el("g", {}, g), lw = 0;
  rows.forEach(function(r, j){
    el("circle", {cx: 0, cy: y + ly + j * lp, r: 2.15, fill: r.c}, lg);
    var lt = txt(lg, "tiny", 5.01, y + ly + 1.71 + j * lp, "s", r.k + ": " + r.t);
    lw = Math.max(lw, lt.getComputedTextLength());
  });
  var lx = Math.min(x + w - 63.32, x + w - 13 - 5.01 - lw);
  lg.setAttribute("transform", "translate(" + lx + ",0)");
  var total = parts.reduce(function(a, q){ return a + q.v; }, 0);
  var all = (b || []).reduce(function(a, q){ return a + (q.amount || 0); }, 0);
  // the big number: what the season made or lost (red when it lost money)
  var net = paid === null ? all : Math.round((all - paid) * 100) / 100;
  var big = txt(g, "num", x + 11.38, y + 55.59, "s", b ? money(net) : "-", {fill: b && net < 0 ? "#ff697b" : ART.money});
  var room = lx - 2.15 - 6 - (x + 11.38), bw0 = big.getComputedTextLength() * (STY.num.sx || 1);
  if (bw0 > room) big.setAttribute("font-size", (STY.num.size * room / bw0).toFixed(2));
  var bx = x + 10.74, bw = w - 20.83, by = y + 70.59, bh = 13.67;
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
    var lt = txt(g, "bar", cx + sw / 2, y + 80.32, "m", "$" + (Math.round(pt.v * 100) / 100));
    if (lt.getComputedTextLength() * STY.bar.sx + 5 > sw) g.removeChild(lt);
    cx += sw;
  });
}
function seasonBankWix(g, x, y, w, s, live, p){`;

export const NET_BANK_JS = [[ANCHOR, NET_BANK]];
