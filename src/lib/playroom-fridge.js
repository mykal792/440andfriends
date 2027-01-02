// The Fridge: kids' finished pictures, hung up by a grown-up for the league to see (owner, Jan 2027). Supabase `playroom_fridge` + the private
// bucket 'playroom' (migration 110): only logged-in members can read either. ?kids=demo = made up, kept in this browser only.
import { sb, currentMember } from './supabase.js';
const demo = new URLSearchParams(location.search).get('kids') === 'demo', DK = 'fridge-demo';
const dGet = () => { try { return JSON.parse(localStorage.getItem(DK)) || []; } catch { return []; } }, dSet = (l) => { try { localStorage.setItem(DK, JSON.stringify(l)); } catch {} };
export const whoami = () => (demo ? Promise.resolve({ key: 'schilling', is_commish: true }) : currentMember().catch(() => null));

// [{ id, kid, member, at, w, h, path, src }], newest first
export async function hung(from = 0, n = 24) {
  if (demo) return dGet().slice(from, from + n);
  const { data, error } = await sb.from('playroom_fridge').select('id, kid_name, member_key, path, w, h, created_at').order('created_at', { ascending: false }).range(from, from + n - 1);
  if (error) throw error; if (!data.length) return [];
  const { data: u, error: e2 } = await sb.storage.from('playroom').createSignedUrls(data.map((d) => d.path), 86400); if (e2) throw e2;
  return data.map((d, i) => ({ id: d.id, kid: d.kid_name, member: d.member_key, at: d.created_at, w: d.w, h: d.h, path: d.path, src: u[i].signedUrl }));
}
// old = the same drawing's place on the Fridge, if it's up already: the new one takes over
export async function hang({ blob, w, h, kid, old }) {
  if (demo) { const src = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }), id = crypto.randomUUID(); dSet([{ id, kid: kid.name, member: kid.member, at: new Date().toISOString(), w, h, src }, ...dGet().filter((x) => x.id !== old)]); return id; }
  const me = await whoami(); if (!me) throw new Error('Log in first.');
  const path = `${me.key}/${crypto.randomUUID()}.jpg`, box = sb.storage.from('playroom');
  const up = await box.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (up.error) throw up.error;
  const { data, error } = await sb.rpc('fridge_hang', { p_kid: kid.id, p_path: path, p_w: w, p_h: h });
  if (error) { box.remove([path]); throw error; }
  if (old) takeDown(old).catch(() => {});
  return data;
}
export async function takeDown(id) {
  if (demo) { dSet(dGet().filter((x) => x.id !== id)); return; }
  const { data: path, error } = await sb.rpc('fridge_take_down', { p_id: id }); if (error) throw error;
  if (path) await sb.storage.from('playroom').remove([path]);
}
