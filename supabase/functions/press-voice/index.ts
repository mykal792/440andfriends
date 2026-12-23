// press-voice: the reporter's voice at the press conference (src/lib/press-lab.js). Turns a question into speech with
// ElevenLabs, so the ElevenLabs key never reaches a browser. Commish only while the page is a test.
//
//   POST { action: 'voices' }             -> { voices: [{ id, name, about }] }  the voices saved in his ElevenLabs account
//   POST { action: 'say', text, voice }   -> the question as an MP3 (sent as plain bytes)
//
// Setup (once, by the owner):
//   * ElevenLabs > Developers > API Keys: a key with Text to Speech (access) + Voices (read), nothing else, and a credit limit.
//   * Supabase > Edge Functions > Secrets: ELEVENLABS_API_KEY. Never in this repo or in chat.
//   * Edge Functions > Deploy a new function > name "press-voice", paste this file, deploy. Leave "Verify JWT" ON.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const API = 'https://api.elevenlabs.io', MODEL = 'eleven_v4', MAX = 400; // characters a question may run
const KEY = Deno.env.get('ELEVENLABS_API_KEY') || '';

// ElevenLabs' own words for what went wrong (only the commish sees them)
async function why(r: Response) {
  const d = (await r.json().catch(() => null))?.detail;
  const said = typeof d === 'string' ? d : d?.message;
  return `ElevenLabs said no (${r.status})${said ? `: ${String(said).slice(0, 240)}` : '.'}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  });
  const { data: boss } = await sb.rpc('is_commish');
  if (boss !== true) return json({ error: 'Commissioner only.' }, 403);
  if (!KEY) return json({ error: 'The ElevenLabs key isn’t in Supabase yet.' }, 503);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* empty body */ }

  try {
    if (b.action === 'voices') {
      const r = await fetch(`${API}/v2/voices?page_size=100`, { headers: { 'xi-api-key': KEY }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return json({ error: await why(r) }, 502);
      type V = { voice_id: string; name?: string; category?: string; labels?: Record<string, string> };
      const all: V[] = (await r.json()).voices || [];
      // the ones he saved himself first, then ElevenLabs' stock voices
      all.sort((x, y) => Number(x.category === 'premade') - Number(y.category === 'premade') || (x.name || '').localeCompare(y.name || ''));
      return json({ voices: all.map((v) => ({ id: v.voice_id, name: v.name || 'No name', about: [v.labels?.gender, v.labels?.accent].filter(Boolean).join(', ') })) });
    }
    if (b.action === 'say') {
      const text = String(b.text || '').replace(/\s+/g, ' ').trim(), voice = String(b.voice || '');
      if (!text) return json({ error: 'Write a question first.' }, 400);
      if (text.length > MAX) return json({ error: `Keep the question under ${MAX} letters.` }, 400);
      if (!/^[A-Za-z0-9]{8,40}$/.test(voice)) return json({ error: 'Pick a voice first.' }, 400);
      // no voice_settings: the voice speaks the way he set it up in ElevenLabs
      const r = await fetch(`${API}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: MODEL }),
        signal: AbortSignal.timeout(45000),
      });
      if (!r.ok) return json({ error: await why(r) }, 502);
      return new Response(await r.arrayBuffer(), { headers: { ...CORS, 'Content-Type': 'application/octet-stream' } });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch {
    return json({ error: 'ElevenLabs didn’t answer. Try again in a minute.' }, 504);
  }
});
