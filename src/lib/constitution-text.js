// The Commissioner's edits to the Constitution's words (Settings > Commissioner > Constitution text).
// Saved in Supabase league_settings, one row per changed part: key 'constitution:<part>' = { text, h },
// <part> = 'preamble' or '<article id>.<section index>' (the section's place in src/data/constitution.js;
// add new sections at the END of an article so saved edits keep pointing at the right one).
// The words are kept as plain text in a small format the commish can type (FORMAT below) and turned
// into the page's HTML here; every character is escaped, so nothing typed can run on the page.
// Used at build time (constitution.astro, constitution.txt.ts) and in the browser (the page lays
// fresh edits over the built copy; the editor in commish.js).
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

export const EDIT_PREFIX = 'constitution:';
const rowsToEdits = (rows) => Object.fromEntries((rows || []).filter((r) => r?.key?.startsWith(EDIT_PREFIX) && r.value && typeof r.value === 'object').map((r) => [r.key.slice(EDIT_PREFIX.length), r.value]));
export const FORMAT = [
  ['[Section 3]', 'starts a numbered section'],
  ['(a)  i.  1.', 'start a list item; indent 4 spaces for a list inside an item'],
  ['- ', 'starts a bullet'],
  ['* Term: words', 'a definition (like the Offenses list)'],
  ['blank line', 'starts a new paragraph'],
];

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const decode = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/* ---------------------------------------------------------------- HTML -> text (editor prefill) */
// A tiny parser for the page's own clause HTML (cn-cl, p, ol.cn-ab, ul, dl.cn-dl).
function tree(html) {
  const root = { tag: 'root', cls: '', kids: [] }, stack = [root];
  for (const m of String(html).matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
    const top = stack.at(-1);
    if (m[4] !== undefined) { top.kids.push(decode(m[4])); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const node = { tag: m[2].toLowerCase(), cls: (m[3].match(/class="([^"]*)"/) || [])[1] || '', kids: [] };
    top.kids.push(node);
    if (!/^(br|img|hr)$/.test(node.tag)) stack.push(node);
  }
  return root;
}
const flat = (n) => (typeof n === 'string' ? n : n.kids.map(flat).join('')).replace(/\s+/g, ' ');

export function htmlToText(html) {
  const out = [];
  const block = (n, ind) => {
    if (typeof n === 'string') { if (n.trim()) out.push(ind + n.trim()); return; }
    if (n.tag === 'p') { out.push(''); out.push(ind + flat(n).trim()); out.push(''); return; }
    if (n.cls.includes('cn-cl')) {
      const no = n.kids.find((k) => k.cls?.includes('cn-no'));
      out.push(''); out.push(`[Section ${flat(no).trim()}]`);
      n.kids.filter((k) => k !== no).forEach((k) => block(k, ind)); return;
    }
    if (n.tag === 'ol') {
      out.push('');
      for (const li of n.kids.filter((k) => k.tag === 'li')) {
        const mark = flat(li.kids.find((k) => k.cls?.includes('cn-m')) || '').trim();
        const div = li.kids.find((k) => k.tag === 'div') || li;
        const words = div.kids.filter((k) => typeof k === 'string' || k.tag === 'p').map(flat).join(' ').replace(/\s+/g, ' ').trim();
        out.push(`${ind}${mark} ${words}`);
        div.kids.filter((k) => k.tag === 'ol' || k.tag === 'ul').forEach((k) => block(k, ind + '    '));
      }
      out.push(''); return;
    }
    if (n.tag === 'ul') { out.push(''); n.kids.filter((k) => k.tag === 'li').forEach((li) => out.push(`${ind}- ${flat(li).trim()}`)); out.push(''); return; }
    if (n.tag === 'dl') {
      out.push('');
      for (const d of n.kids.filter((k) => k.tag === 'div')) {
        const dt = d.kids.find((k) => k.tag === 'dt'), dd = d.kids.find((k) => k.tag === 'dd');
        out.push(`* ${flat(dt).trim()}: ${flat(dd).trim()}`);
      }
      out.push(''); return;
    }
    n.kids.forEach((k) => block(k, ind));
  };
  block(tree(html), '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------------------------------------------------------------- text -> HTML */
const MARK = /^(\([a-z]{1,4}\)|[ivx]{1,6}\.|\d{1,2}\.)\s+(.*)$/i;
export function textToHtml(text) {
  const lines = String(text || '').replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const clauses = [];           // [{ no, html }] ; no = null for words before any [Section N]
  let cur = { no: null, parts: [] };
  let para = null;              // open paragraph words
  let list = null;              // { kind: 'ol'|'ul'|'dl', items: [] }
  const endPara = () => { if (para) { cur.parts.push(`<p>${esc(para.join(' '))}</p>`); para = null; } };
  const endList = () => {
    if (!list) return;
    if (list.kind === 'ul') cur.parts.push(`<ul>${list.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
    else if (list.kind === 'dl') cur.parts.push(`<dl class="cn-dl">${list.items.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`);
    else cur.parts.push(olHtml(list.items));
    list = null;
  };
  const olHtml = (items) => `<ol class="cn-ab">${items.map((it) => `<li><span class="cn-m">${esc(it.mark)}</span><div>${it.subs.length || it.dots.length
    ? `<p>${esc(it.words)}</p>${it.subs.length ? olHtml(it.subs) : ''}${it.dots.length ? `<ul>${it.dots.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`
    : esc(it.words)}</div></li>`).join('')}</ol>`;
  const endClause = () => { endPara(); endList(); if (cur.parts.length || cur.no) clauses.push(cur); };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    const sec = line.trim().match(/^\[section\s+([0-9a-z.]+)\]\s*(.*)$/i);
    if (sec) { endClause(); cur = { no: sec[1], parts: [] }; if (sec[2]) para = [sec[2]]; continue; }
    if (!line.trim()) { endPara(); continue; }
    const ind = line.match(/^ */)[0].length, t = line.trim();
    const m = t.match(MARK);
    if (m) {
      endPara();
      if (list && list.kind !== 'ol') endList();
      if (!list) list = { kind: 'ol', items: [] };
      const item = { mark: m[1], words: m[2], subs: [], dots: [] };
      const last = list.items.at(-1);
      if (ind >= 2 && last) last.subs.push(item); else list.items.push(item);
      continue;
    }
    if (/^[-•]\s+/.test(t) && ind >= 2 && list?.kind === 'ol') { endPara(); list.items.at(-1).dots.push(t.replace(/^[-•]\s+/, '')); continue; }
    if (/^[-•]\s+/.test(t)) { endPara(); if (list && list.kind !== 'ul') endList(); if (!list) list = { kind: 'ul', items: [] }; list.items.push(t.replace(/^[-•]\s+/, '')); continue; }
    const dm = t.match(/^\*\s+([^:]+):\s*(.*)$/);
    if (dm) { endPara(); if (list && list.kind !== 'dl') endList(); if (!list) list = { kind: 'dl', items: [] }; list.items.push([dm[1].trim(), dm[2]]); continue; }
    // plain words: a line right under a list item (indented) adds to that item; otherwise a paragraph
    if (list && ind >= 2) {
      const it = list.kind === 'ol' ? (list.items.at(-1).subs.at(-1) || list.items.at(-1)) : null;
      if (it) { it.words += ' ' + t; continue; }
    }
    endList();
    (para ||= []).push(t);
  }
  endClause();
  return clauses.map((c) => (c.no ? `<div class="cn-cl"><span class="cn-no">${esc(c.no)}</span><div>${c.parts.join('')}</div></div>` : c.parts.join(''))).join('');
}

/* ---------------------------------------------------------------- applying edits */
export const sectionKey = (a, i) => `${a.id}.${i}`;
const okEdit = (e) => e && typeof e === 'object';

// a copy of the Constitution with the edits laid over it; every section gets its .key
export function applyEdits(C, edits = {}) {
  edits = edits && typeof edits === 'object' ? edits : {};
  const pre = edits.preamble;
  return {
    ...C,
    preamble: okEdit(pre) && typeof pre.text === 'string' && pre.text.trim() ? textToHtml(pre.text) : C.preamble,
    articles: C.articles.map((a) => ({
      ...a,
      sections: a.sections.map((s, i) => {
        const key = sectionKey(a, i), e = edits[key];
        if (!okEdit(e)) return { ...s, key };
        return {
          ...s, key,
          ...(typeof e.h === 'string' && e.h.trim() && s.h ? { h: e.h.trim() } : {}),
          ...(typeof e.text === 'string' && e.text.trim() && s.html ? { html: textToHtml(e.text) } : {}),
        };
      }),
    })),
  };
}

// build time: read the edits straight from Supabase's REST API (public, read-only); any trouble = none
export async function fetchEdits() {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`${SUPABASE_URL}/rest/v1/league_settings?key=like.${encodeURIComponent(EDIT_PREFIX)}*&select=key,value`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}` }, signal: ctl.signal,
    });
    clearTimeout(t);
    if (!r.ok) return {};
    return rowsToEdits(await r.json());
  } catch { return {}; }
}

// browser: the same, through the site's Supabase client
export async function loadEdits(sb) {
  try {
    const { data, error } = await sb.from('league_settings').select('key, value').like('key', `${EDIT_PREFIX}%`);
    return error ? {} : rowsToEdits(data);
  } catch { return {}; }
}
