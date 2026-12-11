// r2-file: short-lived links to the league's Cloudflare R2 bucket (big files that don't fit Supabase's
// free storage). The browser never sees the R2 keys: it asks here, and gets a link that works for a few
// hours (play) or 30 minutes (upload).
//
//   POST { kind: 'podcast', action: 'play',   id }              any signed-in member -> { url }
//   POST { kind: 'podcast', action: 'upload', name, type, size } a host (podcast_is_host) -> { key, url }
//   POST { kind: 'podcast', action: 'delete', key }             a host -> { ok }
//   POST { kind: 'song', action: 'upload', team, name, type, size } the team's owner or the commish -> { key, url, public_url }
//   POST { kind: 'song', action: 'delete', team, key }          the team's owner or the commish -> { ok }
//   POST { kind: 'question', action: 'upload', type, size }    any signed-in member -> { key, type, url }  (a call-in question)
//   POST { kind: 'question', action: 'play', id }               a host, or who sent it -> { url }
//   POST { kind: 'question', action: 'delete', id }             a host, or who sent it -> { ok }  (row + file)
//
// Two buckets: R2_BUCKET is private (podcast/<year>/<uuid>.mp3, played through 'play' links, members only);
// R2_PUBLIC_BUCKET is open to read at R2_PUBLIC_URL (team-songs/<team>/<uuid>.mp3; profiles play them for
// anyone, signed in or not).
//
// Setup (once, by the owner):
//   * Cloudflare R2: a private bucket (e.g. "league-files"), an R2 API token with Object Read & Write on it,
//     and a CORS rule on the bucket letting the site PUT and GET (see docs in the podcast PR / CLAUDE.md).
//   * Supabase > Edge Functions > Secrets: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET,
//     R2_PUBLIC_BUCKET, R2_PUBLIC_URL (the public bucket's https://pub-....r2.dev address).
//     Never in this repo or in chat.
//   * Edge Functions > Deploy a new function > name "r2-file", paste this file, deploy.
import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const ACCOUNT = Deno.env.get('R2_ACCOUNT_ID') || '';
const BUCKET = Deno.env.get('R2_BUCKET') || '';
const PUBLIC_BUCKET = Deno.env.get('R2_PUBLIC_BUCKET') || '';
const PUBLIC_URL = (Deno.env.get('R2_PUBLIC_URL') || '').replace(/\/$/, '');
const r2 = new AwsClient({
  accessKeyId: Deno.env.get('R2_ACCESS_KEY_ID') || '',
  secretAccessKey: Deno.env.get('R2_SECRET_ACCESS_KEY') || '',
  service: 's3',
  region: 'auto',
});
const enc = (key: string) => key.split('/').map(encodeURIComponent).join('/');
const objUrl = (key: string, bucket = BUCKET) => `https://${ACCOUNT}.r2.cloudflarestorage.com/${bucket}/${enc(key)}`;

// a pre-signed link: the signature rides in the query string, good for `secs` seconds
async function presign(method: string, key: string, secs: number, type?: string, bucket = BUCKET) {
  const u = new URL(objUrl(key, bucket));
  u.searchParams.set('X-Amz-Expires', String(secs));
  const req = await r2.sign(new Request(u, { method, headers: type ? { 'Content-Type': type } : {} }), { aws: { signQuery: true } });
  return req.url;
}

const AUDIO: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };
const MAX = 600 * 1024 * 1024;     // 600 MB: a long episode in good quality, with room to spare
const SONG_MAX = 30 * 1024 * 1024; // 30 MB a song
const Q_MAX = 15 * 1024 * 1024;    // 15 MB: a call-in question is a couple of minutes at most
// what a browser's recorder makes: Chrome/Firefox webm or ogg (Opus), Safari mp4 (AAC)
const Q_TYPES: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!ACCOUNT || !BUCKET) return json({ error: 'File storage is not set up yet.' }, 503);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* empty body */ }
  if (b.kind !== 'podcast' && b.kind !== 'song' && b.kind !== 'question') return json({ error: 'Unknown kind.' }, 400);

  const { data: me } = await sb.rpc('my_key');
  if (!me) return json({ error: 'Log in first.' }, 401);

  const fileType = (name: unknown) => {
    const ext = String(name || '').toLowerCase().split('.').pop() || '';
    return AUDIO[ext] ? { ext, type: AUDIO[ext] } : null;
  };

  if (b.kind === 'song') {
    if (!PUBLIC_BUCKET || !PUBLIC_URL) return json({ error: 'Song storage is not set up yet.' }, 503);
    const team = String(b.team || '');
    const { data: boss } = await sb.rpc('is_commish');
    if (!/^[a-z0-9_-]+$/.test(team) || (team !== me && !boss)) return json({ error: 'Not your team.' }, 403);
    if (b.action === 'upload') {
      const f = fileType(b.name);
      if (!f) return json({ error: 'Use an MP3 or M4A file.' }, 400);
      if (Number(b.size) > SONG_MAX) return json({ error: 'That file is over 30 MB.' }, 400);
      const key = `team-songs/${team}/${crypto.randomUUID()}.${f.ext}`;
      return json({ key, type: f.type, url: await presign('PUT', key, 1800, f.type, PUBLIC_BUCKET), public_url: `${PUBLIC_URL}/${enc(key)}` });
    }
    if (b.action === 'delete') {
      const key = String(b.key || '');
      if (!key.startsWith(`team-songs/${team}/`) || !/^[\w\/.-]+$/.test(key)) return json({ error: 'Bad key.' }, 400);
      const r = await r2.fetch(objUrl(key, PUBLIC_BUCKET), { method: 'DELETE' });
      return json({ ok: r.ok || r.status === 404 });
    }
    return json({ error: 'Unknown action.' }, 400);
  }

  if (b.kind === 'question') {
    if (b.action === 'upload') {
      const base = String(b.type || '').split(';')[0].trim().toLowerCase();
      const ext = Q_TYPES[base];
      if (!ext) return json({ error: 'That recording format is not supported.' }, 400);
      if (!(Number(b.size) > 0) || Number(b.size) > Q_MAX) return json({ error: 'That recording is too long.' }, 400);
      const key = `podcast/questions/${crypto.randomUUID()}.${ext}`;
      return json({ key, type: base, url: await presign('PUT', key, 1800, base) });
    }
    // RLS shows a question only to a host or the member who sent it
    const { data: q } = await sb.from('podcast_questions').select('id, file_key').eq('id', String(b.id || '')).maybeSingle();
    if (!q) return json({ error: 'No such question.' }, 404);
    if (b.action === 'play') return json({ url: await presign('GET', q.file_key, 3600) });
    if (b.action === 'delete') {
      const { error } = await sb.from('podcast_questions').delete().eq('id', q.id);
      if (error) return json({ error: error.message }, 403);
      await r2.fetch(objUrl(q.file_key), { method: 'DELETE' });
      return json({ ok: true });
    }
    return json({ error: 'Unknown action.' }, 400);
  }

  if (b.action === 'play') {
    // RLS lets any member read the episode; the file key comes from the database, never the browser
    const { data: ep } = await sb.from('podcast_episodes').select('file_key').eq('id', String(b.id || '')).maybeSingle();
    if (!ep) return json({ error: 'No such episode.' }, 404);
    return json({ url: await presign('GET', ep.file_key, 6 * 3600) });
  }

  const { data: host } = await sb.rpc('podcast_is_host');
  if (!host) return json({ error: 'Only the hosts can do that.' }, 403);

  if (b.action === 'upload') {
    const f = fileType(b.name);
    if (!f) return json({ error: 'Use an MP3 or M4A file.' }, 400);
    if (Number(b.size) > MAX) return json({ error: 'That file is over 600 MB.' }, 400);
    const key = `podcast/${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${f.ext}`;
    return json({ key, type: f.type, url: await presign('PUT', key, 1800, f.type) });
  }

  if (b.action === 'delete') {
    const key = String(b.key || '');
    if (!/^podcast\/\d{4}\/[\w-]+\.\w+$/.test(key)) return json({ error: 'Bad key.' }, 400);
    // only a file no episode points at any more (delete the episode row first)
    const { data: still } = await sb.from('podcast_episodes').select('id').eq('file_key', key).limit(1);
    if (still?.length) return json({ error: 'An episode still uses that file.' }, 409);
    const r = await r2.fetch(objUrl(key), { method: 'DELETE' });
    return json({ ok: r.ok || r.status === 404 });
  }

  return json({ error: 'Unknown action.' }, 400);
});
