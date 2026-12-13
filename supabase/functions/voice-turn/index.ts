// voice-turn: hands a logged-in member short-lived Cloudflare TURN relay logins for Hold'em voice chat (src/lib/poker-voice.js).
// Phones talk straight to each other; some cell / work networks block that, and the relay carries the audio for them.
// Deploy: Supabase > Edge Functions > Deploy a new function > name it `voice-turn`, paste this file. Leave "Verify JWT" ON (members only).
// Secrets (Supabase > Edge Functions > Secrets; the owner sets them, never in chat or the repo):
//   CF_TURN_KEY_ID     = the TURN key's ID (Cloudflare dashboard > Realtime > TURN Server > Create)
//   CF_TURN_API_TOKEN  = that key's API token
// No secrets = it answers with Cloudflare's free STUN only, and voice still works on most networks.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const id = Deno.env.get('CF_TURN_KEY_ID'), token = Deno.env.get('CF_TURN_API_TOKEN');
  if (!id || !token) return out({ iceServers: STUN, turn: false });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 6 * 3600 }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return out({ iceServers: STUN, turn: false });
    const j = await r.json();
    // browsers refuse port 53, so drop those addresses
    const ice = (j.iceServers || []).map((s: { urls: string | string[] }) => ({ ...s, urls: [].concat(s.urls as never).filter((u: string) => !/:53(\?|$)/.test(u)) }));
    return out({ iceServers: ice.length ? ice : STUN, turn: true });
  } catch (_) {
    return out({ iceServers: STUN, turn: false });
  }
});
