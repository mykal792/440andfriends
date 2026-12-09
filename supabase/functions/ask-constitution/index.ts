// Ask the Constitution: a signed-in member asks a question about the league rules and Claude answers
// from the Constitution's text, pointing at the article + section it used.
//
// Setup (once, by the owner, in the Supabase dashboard):
//   * Edge Functions > Secrets: ANTHROPIC_API_KEY = the key from the Claude Console. Never in this repo.
//   * Edge Functions > Deploy a new function > name "ask-constitution", paste this file, deploy.
//   * Run migrations 028 + 029 (Database update > apply). 029 = the league's monthly question pool.
// Optional secret SITE_URL (default: the GitHub Pages address); the Constitution text is read from
// SITE_URL/constitution.txt (src/pages/constitution.txt.ts), so an edit to the page reaches here on its own.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = (Deno.env.get('SITE_URL') || 'https://mykal792.github.io/440andfriends').replace(/\/$/, '');
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const client = new Anthropic(); // reads ANTHROPIC_API_KEY

// the Constitution text, kept for 10 minutes between calls
let DOC = '', DOC_AT = 0;
// deno-lint-ignore no-explicit-any
async function constitution(sb: any) {
  if (DOC && Date.now() - DOC_AT < 600_000) return DOC;
  const r = await fetch(`${SITE}/constitution.txt`);
  if (!r.ok) throw new Error('constitution text not found');
  let doc = await r.text();
  // the Commissioner's current scoring, if he has changed it on the site
  const { data } = await sb.from('league_settings').select('value').eq('key', 'scoring').maybeSingle();
  if (Array.isArray(data?.value)) {
    doc += '\n\nCURRENT SCORING (the Commissioner\'s latest version of Article 3, Section 4; this wins over the tables above):\n' +
      data.value.map((t: { title: string; rows: [string, string][] }) => `${t.title}:\n${(t.rows || []).map(([w, v]) => `- ${w}: ${v}`).join('\n')}`).join('\n');
  }
  DOC = doc; DOC_AT = Date.now();
  return doc;
}

const SYSTEM = `You answer questions from members of the 440 & Friends fantasy football league about their league Constitution.
Answer only from the Constitution text below. Keep it short and plain: one to four sentences, the way a friend who knows the rules would say it.
If the Constitution does not cover the question, say so in one sentence and suggest asking the Commissioner. Never invent a rule.
When two parts seem to conflict, say so and name both.
List every article and section your answer relies on in "cites" (section 0 when the part has no section number, e.g. the weekly bonus list or the scoring tables of Article 3 use section 4).`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answer', 'cites'],
  properties: {
    answer: { type: 'string' },
    cites: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['article', 'section'],
        properties: { article: { type: 'integer' }, section: { type: 'integer' } },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // the member's own session: the database decides who they are and whether they have questions left
  const auth = req.headers.get('Authorization') || '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  let q = '';
  try { q = String((await req.json())?.q || '').trim().slice(0, 400); } catch { /* empty body */ }
  if (q.length < 2) return json({ error: 'Ask a question.' }, 400);

  const { data: qid, error: qerr } = await sb.rpc('ai_ask', { q, feat: 'constitution' });
  if (qerr) {
    if (/monthly pool/.test(qerr.message)) return json({ error: 'The league has used this month\'s questions. More on the 1st.' }, 429);
    if (/daily limit/.test(qerr.message)) return json({ error: 'You have used today\'s questions. Try again tomorrow.' }, 429);
    return json({ error: 'Log in to ask a question.' }, 401);
  }

  try {
    const doc = await constitution(sb);
    const res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      // the Constitution is the same for every question, so it is cached
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: `THE CONSTITUTION:\n\n${doc}`, cache_control: { type: 'ephemeral' } },
      ],
      messages: [{ role: 'user', content: q }],
    });
    if (res.stop_reason === 'refusal') return json({ error: 'The football gods have no answer for that one. Try asking it another way.' }, 200);
    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const out = JSON.parse(text) as { answer: string; cites: { article: number; section: number }[] };
    await sb.rpc('ai_answered', { qid, a: out.answer });
    return json(out);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Too many questions right now. Try again in a minute.' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'Ask is not set up yet (no API key).' }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: 'The football gods are busy. Try again in a minute.' }, 502);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});
