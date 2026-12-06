// Turns one of the stand-alone widget HTML files (the ones that used to sit in
// Wix iframes) into a section that can live directly on a page.
//
//  - Styles are scoped to the widget's own <section>, so `body`, `html`,
//    `:root` and `*` rules only affect that widget.
//  - SVG ids that are referenced by url(#id) / href="#id" get a prefix, so two
//    widgets can both have a <clipPath id="a"> without stealing each other's.
//  - Each script runs inside its own block, so top-level names can't collide.
//
// The widget files themselves stay exactly as you built them.

import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import prefixer from 'postcss-prefix-selector';
import { DATA_URL } from '../data/pages.js';

const WIDGET_DIR = path.resolve('src/widgets');
const cache = new Map();

const ROOT_SEL = /^(?:html|body|:root)(?=$|[\s.:#[>+~,])/;

function scopeCss(css, scope) {
  const out = postcss([
    prefixer({
      prefix: scope,
      transform(prefix, selector, prefixed) {
        const s = selector.trim();
        // html, body, :root, "html body" -> the widget's section
        if (/^(?:html\s+body|html|body|:root)$/.test(s)) return prefix;
        if (ROOT_SEL.test(s)) return s.replace(/^(?:html\s+body|html|body|:root)/, prefix);
        if (s === '*' || s.startsWith('*,') || s.startsWith('*:') || s.startsWith('*::')) return `${prefix} ${s}, ${prefix}${s.slice(1)}`;
        return prefixed;
      },
    }),
  ]).process(css, { from: undefined }).css;
  return out;
}

// Widgets were built to sit next to their data in the 440-data repo, so a few
// load files by a relative address ("season.json", "avatars-motion/x.svg").
// Point those at the live 440-data site instead.
const FILE_EXT = '(?:json|svg|png|jpe?g|webp|gif|mp3|m4a|otf|ttf|woff2?)';
function absolutize(html, js) {
  const isRel = (u) => !/^(?:[a-z]+:|\/\/|#|\/)/i.test(u);
  html = html.replace(/(\s(?:src|href|data-src)=")([^"]+)(")/g, (m, a, u, b) =>
    isRel(u) && new RegExp(`\\.${FILE_EXT}(?:[?#].*)?$`, 'i').test(u) ? a + DATA_URL + u.replace(/^\.\//, '') + b : m);
  js = js.replace(new RegExp(`(['"\`])((?:\\./)?[\\w-]+(?:/[\\w.-]+)*\\.${FILE_EXT})\\1`, 'g'),
    (m, q, u) => q + DATA_URL + u.replace(/^\.\//, '') + q);
  // a folder path that a file name is added to in code ("avatars-profile/" + who + ".svg"): only when
  // the folder starts the expression, so paths already built on a base (D + "songs/" + ...) are left alone
  js = js.replace(/([:(,=[]\s*)(['"])([A-Za-z][\w-]*\/(?:[\w-]+\/)*)\2(\s*\+)/g, (m, pre, q, u, plus) => pre + q + DATA_URL + u + q + plus);
  return { html, js };
}

function renameSvgIds(html, css, js, pfx) {
  const refs = new Set();
  const grab = (re, s) => { for (const m of s.matchAll(re)) refs.add(m[1]); };
  for (const s of [html, css]) {
    grab(/url\(\s*['"]?#([\w.:-]+)['"]?\s*\)/g, s);
    grab(/(?:xlink:)?href="#([\w.:-]+)"/g, s);
  }
  if (!refs.size) return { html, css, js };
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ids = [...refs].sort((a, b) => b.length - a.length).map(esc).join('|');
  const fix = (s) => s
    .replace(new RegExp(`(\\sid=")(${ids})(")`, 'g'), `$1${pfx}$2$3`)
    .replace(new RegExp(`(url\\(\\s*['"]?#)(${ids})(['"]?\\s*\\))`, 'g'), `$1${pfx}$2$3`)
    .replace(new RegExp(`((?:xlink:)?href="#)(${ids})(")`, 'g'), `$1${pfx}$2$3`);
  return { html: fix(html), css: fix(css), js };
}

export function loadWidget(file, key) {
  const cacheKey = `${file}::${key}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const src = fs.readFileSync(path.join(WIDGET_DIR, file), 'utf8');
  const styles = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const scripts = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const fontLinks = [...src.matchAll(/<link[^>]+rel=["']?stylesheet[^>]*>/gi)].map((m) => m[0]);

  let body = (src.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, src])[1];
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\?xml[^>]*\?>/g, '');

  const scope = `[data-widget="${key}"]`;
  const abs = absolutize(body, scripts.join('\n;\n'));
  let { html, css } = renameSvgIds(abs.html, styles, '', `${key}-`);
  const code = abs.js;

  css = scopeCss(css, scope) + `
${scope}{display:block;position:relative;margin:0;width:min(100%,var(--w,100%));margin-inline:auto!important;padding-top:0!important;padding-bottom:0!important;min-height:0!important;height:auto!important;overflow:visible!important;overflow-x:clip!important;background:transparent!important}
${scope}>*{margin-left:auto;margin-right:auto}`;

  const out = {
    css,
    html,
    // Each widget's code runs in its own block so names never clash.
    js: code.trim() ? `{\n${code}\n}` : '',
    fontLinks,
  };
  cache.set(cacheKey, out);
  return out;
}
