// The rich text editor used for posts and comments (adapted from the mockup).
// Text style, bold, italic, highlight, links, emoji, photos, YouTube and file
// attachments. Photos and files upload to Supabase Storage as they're added.
import { I } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const rte = (ph, cls = '') => `<div class="rte ${cls}"><div class="tbwrap"><div class="tb">
      <button class="ib tx" data-tool="style" title="Text style, size and color">Aa</button><span class="tsep"></span>
      <button class="ib tx" data-tool="bold" title="Bold"><b>B</b></button><button class="ib tx" data-tool="italic" title="Italic"><i>I</i></button><button class="ib hlb" data-tool="hl" title="Highlight">${I.hl}<i class="hlbar"></i></button><button class="ib" data-tool="link" title="Link">${I.link}</button><span class="tsep"></span>
      <button class="ib" data-tool="emoji" title="Emoji">${I.smile}</button><button class="ib" data-tool="image" title="Photo">${I.img}</button><button class="ib" data-tool="youtube" title="YouTube video">${I.yt}</button><button class="ib" data-tool="attach" title="Attach a file">${I.clip}</button>
      <input type="file" class="f-img" accept="image/*" multiple hidden><input type="file" class="f-any" multiple hidden></div>
      <div class="tpop" hidden></div></div><div class="edit" contenteditable="true" data-ph="${ph}"></div></div>`;

export const EMOJI = '😂 🤣 😅 😭 😤 😡 🤬 😱 🙄 😬 🤔 🫡 😎 🥳 🤡 💀 👀 🙌 👏 👍 👎 🖕 💪 🙏 🔥 💯 🚨 🏈 🏆 🥇 🍺 🍻 🦃 💸 💰 📉 📈 🗑️ 🧻 🐐 🤝 ❤️ 💔 ✅ ❌'.split(' ');

let SEL = null;
const inEd = (n) => n && (n.nodeType === 1 ? n : n.parentElement)?.closest('.edit');
const SZ = { S: 14, M: 16, L: 21, XL: 28 }, DEF = { font: 'body', size: 'M', color: '#2d2d2d', b: false, i: false, hl: '' };
const HL = [['#2d2d2d', 'Dark gray'], ['#8aebc1', 'Mint'], ['#ffe066', 'Yellow']];
const TS = (ed) => ed._ts || (ed._ts = { ...DEF });
const tsKey = (s) => [s.font, s.size, s.color, +s.b, +s.i, s.hl].join('|');
const tsCss = (s) => `font-family:${s.font === 'title' ? 'Rotundo' : "'MadeforV'"};font-size:${SZ[s.size]}px;color:${s.color};font-weight:${s.b ? 700 : 400};font-style:${s.i ? 'italic' : 'normal'};letter-spacing:${s.font === 'title' ? '.03em' : '0'}${s.hl ? `;background:${s.hl};border-radius:3px;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:0 2px${s.hl === '#2d2d2d' && s.color === '#2d2d2d' ? ';color:#fff' : ''}` : ''}`;
export const syncTools = (ed) => { ed = ed || (SEL && inEd(SEL.startContainer)); if (!ed) return; const rt = ed.closest('.rte'), s = TS(ed);
  rt.querySelector('[data-tool=bold]').classList.toggle('on', s.b); rt.querySelector('[data-tool=italic]').classList.toggle('on', s.i);
  const aa = rt.querySelector('[data-tool=style]'); aa.classList.toggle('ttl', s.font === 'title'); aa.style.color = s.color === '#2d2d2d' ? '' : s.color;
  rt.querySelector('[data-tool=hl]').style.setProperty('--hl', s.hl || 'transparent'); };
export const resetEditor = (ed) => { ed.innerHTML = ''; ed._ts = null; syncTools(ed); };
const hasSel = (ed) => SEL && !SEL.collapsed && ed.contains(SEL.startContainer);
const restore = (ed) => { ed.focus(); const s = getSelection(); s.removeAllRanges(); if (SEL && ed.contains(SEL.startContainer)) s.addRange(SEL); else { const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); s.addRange(r); } };
const cmd = (ed, c, v) => { restore(ed); try { document.execCommand('styleWithCSS', false, true); } catch (e) {} document.execCommand(c, false, v); SEL = getSelection().getRangeAt(0).cloneRange(); };
const insertHTML = (ed, html) => { restore(ed); document.execCommand('insertHTML', false, html); SEL = getSelection().getRangeAt(0).cloneRange(); };
const fsize = (b) => b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
const POP = {
  link: () => `<div class="tp-h">Add a link</div><div class="tp-row"><input class="tp-in" placeholder="Paste a link…" type="url"><button class="btn d" data-tdo="link">Add</button></div><p class="tp-note">Select some text first to turn it into the link, or the link itself is added.</p>`,
  emoji: () => `<div class="emo">${EMOJI.map((e) => `<button data-emo="${e}">${e}</button>`).join('')}</div>`,
  youtube: () => `<div class="tp-h">Add a YouTube video</div><div class="tp-row"><input class="tp-in" placeholder="Paste a YouTube link…" type="url"><button class="btn d" data-tdo="yt">Add</button></div><p class="tp-note tp-err" hidden>That doesn't look like a YouTube link.</p>`,
  hl: (s) => `<div class="tp-h">Highlight</div><div class="tp-opts sw8 hlopts">${HL.map(([c, n]) => `<button data-thl="${c}" class="${s.hl === c ? 'on' : ''}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('')}<button data-thl="" class="none ${!s.hl ? 'on' : ''}" aria-label="No highlight" title="None">${I.xc}</button></div><p class="tp-note">Pick one and keep typing, or select text to highlight it.</p>`,
  style: (s) => `<div class="tp-h">Text</div>
    <div class="tp-sec"><span>Style</span><div class="tp-opts"><button data-tfont="title" class="d ${s.font === 'title' ? 'on' : ''}">Title</button><button data-tfont="body" class="${s.font === 'body' ? 'on' : ''}">Body</button></div></div>
    <div class="tp-sec"><span>Size</span><div class="tp-opts">${['S', 'M', 'L', 'XL'].map((l) => `<button data-tsize="${l}" class="${s.size === l ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="tp-sec"><span>Color</span><div class="tp-opts sw8">${['#2d2d2d', '#808285', '#1f9e6a', '#8aebc1', '#df4601', '#e5484d', '#2f6fd6', '#8b5cf6'].map((c) => `<button data-tcolor="${c}" class="${s.color === c ? 'on' : ''}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div></div>
    <p class="tp-note">Pick a style and keep typing, or select text to change it.</p>`,
};
const openPop = (tool, btn) => { const pop = btn.closest('.tbwrap').querySelector('.tpop'), ed0 = btn.closest('.rte').querySelector('.edit'); const same = !pop.hidden && pop.dataset.tool === tool;
  btn.closest('.tb').querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('open', !same && b === btn));
  if (same) { pop.hidden = true; return; } pop.dataset.tool = tool; pop.innerHTML = POP[tool](TS(ed0)); pop.hidden = false; const i = pop.querySelector('.tp-in'); if (i) i.focus(); };
export const closePops = () => document.querySelectorAll('.tpop').forEach((p) => { p.hidden = true; p.closest('.tbwrap').querySelectorAll('.open').forEach((b) => b.classList.remove('open')); });
const mark = (b) => b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));

// True while photos/files are still uploading in this editor.
export const uploading = (ed) => !!ed.querySelector('[data-uploading]');
// Anything worth posting?
export const isEmpty = (ed) => !ed.textContent.trim() && !ed.querySelector('img,.ytcard,.filechip');

// upload(file) -> Promise<public url>; toast(msg) shows a message.
export function initEditor({ upload, toast }) {
  document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && inEd(s.anchorNode)) { SEL = s.getRangeAt(0).cloneRange(); syncTools(); } });
  document.addEventListener('beforeinput', (e) => {
    const ed = inEd(e.target); if (!ed || e.inputType !== 'insertText' || !e.data) return;
    const s = TS(ed), sel = getSelection(); if (!sel.rangeCount) return; const r = sel.getRangeAt(0);
    const host = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement).closest('span.ts');
    if (r.collapsed && ((host && host.dataset.k === tsKey(s)) || (!host && tsKey(s) === tsKey(DEF)))) return;
    e.preventDefault(); if (!r.collapsed) r.deleteContents();
    // caret at the very end of a styled run whose style no longer applies: start the new run after it, not inside it
    if (host && host.dataset.k !== tsKey(s)) { const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEndAfter(host); if (!tail.toString()) { r.setStartAfter(host); r.collapse(true); } }
    const sp = document.createElement('span'); sp.className = 'ts'; sp.dataset.k = tsKey(s); sp.style.cssText = tsCss(s); sp.textContent = e.data.replace(/ /g, ' ');
    r.insertNode(sp); const nr = document.createRange(); nr.setStart(sp.firstChild, sp.firstChild.length); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr); SEL = nr.cloneRange();
  });
  // paste as plain text so outside styles don't come along
  document.addEventListener('paste', (e) => {
    const ed = inEd(e.target); if (!ed) return;
    const t = e.clipboardData?.getData('text/plain'); if (t == null) return;
    e.preventDefault(); document.execCommand('insertText', false, t);
  });
  document.addEventListener('mousedown', (e) => { if (e.target.closest('.tb [data-tool], .tpop button')) e.preventDefault(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tool],[data-tdo],[data-emo],[data-tfont],[data-tsize],[data-tcolor],[data-thl]');
    if (!b || !b.closest('.rte')) { if (!e.target.closest('.tpop')) closePops(); return; }
    e.stopImmediatePropagation();
    const ed = b.closest('.rte').querySelector('.edit'), d = b.dataset;
    if (d.tool) {
      if (d.tool === 'bold' || d.tool === 'italic') { closePops(); const s = TS(ed), k = d.tool[0]; s[k] = !s[k]; if (hasSel(ed)) cmd(ed, d.tool); else restore(ed); syncTools(ed); return; }
      if (d.tool === 'image' || d.tool === 'attach') { closePops(); b.closest('.tbwrap').querySelector(d.tool === 'image' ? '.f-img' : '.f-any').click(); return; }
      openPop(d.tool, b); return;
    }
    if (d.emo) { insertHTML(ed, d.emo); return; }
    if (d.tdo === 'link') { const u = b.closest('.tpop').querySelector('.tp-in').value.trim(); if (!u) return; const url = /^https?:\/\//.test(u) ? u : 'https://' + u;
      if (SEL && !SEL.collapsed && ed.contains(SEL.startContainer)) cmd(ed, 'createLink', url); else insertHTML(ed, `<a href="${esc(url)}">${esc(u)}</a>&nbsp;`); closePops(); return; }
    if (d.tdo === 'yt') { const pop = b.closest('.tpop'), u = pop.querySelector('.tp-in').value.trim(); const m = u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/);
      if (!m) { pop.querySelector('.tp-err').hidden = false; return; }
      insertHTML(ed, `<div class="ytcard" data-yt="${m[1]}" contenteditable="false"><span class="yt-play">${I.play}</span><span><b>YouTube video</b><small>youtu.be/${m[1]} · plays right in the post</small></span></div><p><br></p>`); closePops(); return; }
    if (d.tfont) { TS(ed).font = d.tfont; if (hasSel(ed)) cmd(ed, 'fontName', d.tfont === 'title' ? 'Rotundo' : 'MadeforV'); mark(b); syncTools(ed); return; }
    if (d.tsize) { TS(ed).size = d.tsize; if (hasSel(ed)) cmd(ed, 'fontSize', { S: 2, M: 3, L: 5, XL: 6 }[d.tsize]); mark(b); return; }
    if (d.tcolor) { TS(ed).color = d.tcolor; if (hasSel(ed)) cmd(ed, 'foreColor', d.tcolor); mark(b); syncTools(ed); return; }
    if (d.thl !== undefined) { TS(ed).hl = d.thl; if (hasSel(ed)) { cmd(ed, 'hiliteColor', d.thl || 'transparent'); if (d.thl === '#2d2d2d') cmd(ed, 'foreColor', '#ffffff'); else if (TS(ed).color === '#2d2d2d') cmd(ed, 'foreColor', '#2d2d2d'); } mark(b); syncTools(ed); return; }
  }, true);
  document.addEventListener('keydown', (e) => { const i = e.target.closest && e.target.closest('.tp-in'); if (i && e.key === 'Enter') { e.preventDefault(); const go = i.closest('.tpop').querySelector('[data-tdo]'); go && go.click(); } if (e.key === 'Escape') closePops(); });
  // photos + files: show right away, upload in the background, swap in the real link
  document.addEventListener('change', (e) => {
    const f = e.target; if (!f.matches('.f-img,.f-any') || !f.files.length) return; const ed = f.closest('.rte').querySelector('.edit');
    [...f.files].forEach((file) => {
      const id = 'up' + Math.random().toString(36).slice(2);
      const img = f.matches('.f-img');
      if (img) insertHTML(ed, `<img class="edimg" data-uploading="${id}" src="${URL.createObjectURL(file)}" alt="">`);
      else insertHTML(ed, `<a class="filechip" data-uploading="${id}" contenteditable="false">${I.clip}<b>${esc(file.name)}</b><small>${fsize(file.size)}</small></a>&nbsp;`);
      upload(file).then((url) => {
        const el = ed.querySelector(`[data-uploading="${id}"]`); if (!el) return;
        el.removeAttribute('data-uploading');
        if (img) el.src = url; else { el.href = url; el.target = '_blank'; el.rel = 'noopener'; }
      }).catch((err) => {
        ed.querySelector(`[data-uploading="${id}"]`)?.remove();
        toast(`Couldn't upload ${esc(file.name)}: ${esc(err.message || 'try again')}`);
      });
    });
    f.value = '';
  });
}
