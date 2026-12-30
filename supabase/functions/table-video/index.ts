// table-video: the go-between for video faces at the card table (src/lib/table-video.js) and Cloudflare's Realtime SFU.
// The pictures never come through here. A phone sends its camera to Cloudflare once and Cloudflare passes it to the others; this
// only carries the set-up notes, so the app's secret stays on the server. Nothing is recorded or stored.
// Deploy: Supabase > Edge Functions > Deploy a new function > name it `table-video`, paste this file. Leave "Verify JWT" ON (members only).
// Secrets (Supabase > Edge Functions > Secrets; the owner sets them, never in chat or the repo):
//   CF_SFU_APP_ID     = the App ID     (Cloudflare dashboard > Realtime > Serverless SFU > Create)
//   CF_SFU_APP_SECRET = that app's App Secret
// Always answers 200; a problem comes back as { error, setup? }.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const ID = /^[\w-]{8,128}$/, MID = /^[\w-]{1,16}$/;
const sdp = (type: string, s: unknown) => ({ type, sdp: String(s || '').slice(0, 200000) });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const app = Deno.env.get('CF_SFU_APP_ID'), secret = Deno.env.get('CF_SFU_APP_SECRET');
  if (!app || !secret) return out({ error: 'Video is not set up yet.', setup: true });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  });
  const { data: me } = await sb.rpc('my_key');
  if (!me) return out({ error: 'Log in first.' });

  // deno-lint-ignore no-explicit-any
  let b: any = {};
  try { b = await req.json(); } catch { /* empty body */ }
  const cf = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/apps/${app}${path}`, {
      method,
      headers: { Authorization: `Bearer ${secret}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.errorCode) {
      console.warn('sfu', path.split('/').pop(), r.status, j.errorCode, j.errorDescription);
      // a wrong App ID or Secret is a set-up problem: say so instead of trying again and again
      return { error: j.errorDescription || `Cloudflare said ${r.status}`, setup: r.status === 401 || r.status === 403 || ['unauthorized', 'not_found'].includes(j.errorCode) };
    }
    return j;
  };

  try {
    if (b.action === 'new') return out(await cf('POST', '/sessions/new'));
    if (!ID.test(b.session || '')) return out({ error: 'Bad session.' });
    const at = `/sessions/${b.session}`;
    if (b.action === 'push') {          // my camera: one video track
      if (!ID.test(b.track || '') || !MID.test(b.mid || '')) return out({ error: 'Bad track.' });
      return out(await cf('POST', `${at}/tracks/new`, { sessionDescription: sdp('offer', b.sdp), tracks: [{ location: 'local', mid: b.mid, trackName: b.track }] }));
    }
    if (b.action === 'pull') {          // the others' cameras
      const want = (Array.isArray(b.tracks) ? b.tracks : []).slice(0, 12);
      if (!want.length || !want.every((t: { s: string; t: string }) => ID.test(t?.s || '') && ID.test(t?.t || ''))) return out({ error: 'Bad tracks.' });
      return out(await cf('POST', `${at}/tracks/new`, { tracks: want.map((t: { s: string; t: string }) => ({ location: 'remote', sessionId: t.s, trackName: t.t })) }));
    }
    if (b.action === 'answer') return out(await cf('PUT', `${at}/renegotiate`, { sessionDescription: sdp('answer', b.sdp) }));
    if (b.action === 'close') {
      const mids = (Array.isArray(b.mids) ? b.mids : []).filter((m: string) => MID.test(m)).slice(0, 12);
      if (!mids.length) return out({ ok: true });
      return out(await cf('PUT', `${at}/tracks/close`, { tracks: mids.map((mid: string) => ({ mid })), force: true }));
    }
    return out({ error: 'Unknown action.' });
  } catch (e) {
    console.warn('sfu', b.action, e);
    return out({ error: 'Cloudflare didn\'t answer.' });
  }
});
