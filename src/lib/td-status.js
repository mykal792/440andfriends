// Where a Touchdown Syndicate pick stands. ONE rule for the page's Live tab (td.js) and the home tracker (td-home.js).
//   s = his rushing + receiving TDs so far, g = his game ({ state: pre | in | post }), out = he didn't play (the pick never went in)
//   hit scored | miss his game is over, no touchdown | live playing now | up still to kick off | out
export const pickStatus = ({ s, g, out }) => (out && !(s > 0) ? 'out' : s > 0 ? 'hit' : g?.state === 'post' ? 'miss' : g?.state === 'in' ? 'live' : 'up');
