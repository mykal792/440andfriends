// A kid's drawings, kept on the device (IndexedDB 'playroom', store 'pics'): { id, kid, page (coloring page id | null), w, h, at, paint, flat, thumb, stickers, hung (its id on the Fridge) }.
// kid = the id from playroom-kids.js. If the browser won't keep anything (private window), they last until the page closes.
let db = null; const mem = new Map();
const open = () => db || (db = new Promise((ok) => { try { const r = indexedDB.open('playroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } }));
const run = async (mode, f) => { const d = await open(); if (!d) return undefined; return new Promise((ok, no) => { const t = d.transaction('pics', mode), r = f(t.objectStore('pics')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
export async function allPics() { const l = await run('readonly', (s) => s.getAll()).catch(() => null); return [...(l || []), ...mem.values()].sort((a, b) => b.at - a.at); }
export async function keepPic(p) { try { if (await open()) { await run('readwrite', (s) => s.put(p)); return true; } } catch {} mem.set(p.id, p); return false; }
export async function dropPic(id) { mem.delete(id); await run('readwrite', (s) => s.delete(id)).catch(() => {}); }
