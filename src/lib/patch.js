// Redraws a view by changing only what's different, instead of throwing it all away.
//
// `view.innerHTML = html` rebuilds every element, so every face loads again: the page goes
// blank for a few frames (the Rock Paper Scissors flash, Dec 2026). patchHtml() compares the
// new HTML with what's on the page and touches only the words, classes and faces that changed.
//
//   import { patchHtml } from './patch.js';
//   patchHtml(view, html);
//
// For views whose HTML is the whole truth. Anything a script adds inside the view afterwards is
// undone on the next patch, except the columns even-rows.js sets on [data-even] grids.

const OWN = ['style', 'data-cols'];                       // set by even-rows.js on a [data-even] grid
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

function attrs(now, next) {
  const keep = now.hasAttribute('data-even') && next.hasAttribute('data-even') ? OWN : [];
  for (const { name } of Array.from(now.attributes)) if (!next.hasAttribute(name) && !keep.includes(name)) now.removeAttribute(name);
  for (const { name, value } of Array.from(next.attributes)) if (now.getAttribute(name) !== value) now.setAttribute(name, value);
}

function kids(now, next) {
  const want = Array.from(next.childNodes);
  want.forEach((n, i) => {
    const o = now.childNodes[i];
    if (!o) now.appendChild(n);
    else if (!same(o, n)) o.replaceWith(n);
    else if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
    else if (!o.isEqualNode(n)) { attrs(o, n); kids(o, n); }
  });
  while (now.childNodes.length > want.length) now.lastChild.remove();
}

export function patchHtml(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  kids(el, t.content);
}
