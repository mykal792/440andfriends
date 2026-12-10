// Ask the Football Gods (home page): a signed-in member asks about league stats, history, records, drafts or
// a fantasy football question tied to the league, and Claude answers from the league book.
//
// Setup (once, by the owner, in the Supabase dashboard):
//   * Uses the same Edge Functions secret as ask-constitution: ANTHROPIC_API_KEY (already set). Never in this repo.
//   * Edge Functions > Deploy a new function > name "ask-league", paste this file, deploy.
//   * Questions are logged in ai_questions (migration 028) with feature 'league' and come out of the league's
//     monthly pool (migration 029, 'ai-monthly-pool', 600 by default), shared with the Constitution's box.
// The league book is read from SITE_URL/league-book.txt (src/pages/league-book.txt.ts, rebuilt every 30
// minutes from 440-data), so new games and records reach here on their own.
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

// the league book, kept for 10 minutes between calls (the site rebuilds it every 30)
let BOOK = '', BOOK_AT = 0;
async function book() {
  if (BOOK && Date.now() - BOOK_AT < 600_000) return BOOK;
  const r = await fetch(`${SITE}/league-book.txt`);
  if (!r.ok) throw new Error('league book not found');
  BOOK = await r.text(); BOOK_AT = Date.now();
  return BOOK;
}

const SYSTEM = `You are "the Football Gods" on the 440 & Friends fantasy football league's website. Members ask about league stats, history, records, head-to-head results, drafts, money won, NFL players' fantasy points in the league, and general fantasy football questions that relate back to the league.
Answer from THE LEAGUE BOOK below; it is the league's own data. Work out counts, totals and rankings carefully from it before answering (check every relevant line, e.g. every manager's record against the person asked about), and give the numbers.
Keep it short and plain: one to four sentences. Refer to managers by their league nickname (SCHILLING, HAYDEN, ...) in normal capitalization (Schilling, Hayden).
Voice: you're the friend in the group chat who knows every stat and can't resist a jab. Dry and a little snarky: slip in one quick dig at the managers when the numbers give you one (a bad record, a draft bust, a long title drought, a lopsided head-to-head), the way buddies rib each other. Deadpan beats jokey: no puns, no exclamation points, no "Oh boy", no emoji, never more than one dig per answer. Punch at their fantasy results, never at anything personal (looks, family, job, money outside the league). The facts and numbers come first and stay exact; the joke rides on them.
If the book doesn't have what's needed (e.g. a stat the league doesn't keep, a season not in the book, who started a player in a given week), say so in one sentence and answer the part you can. Never invent a number.
General NFL or fantasy football questions (player bios, colleges, career history, all-time NFL records, strategy) are fine: answer briefly from what you know, tie it back to the league when you can (e.g. who in the league drafted him), and in "source" say "General NFL knowledge". You have no live data: for live scores, news, injuries or very recent games, say you can't see those. Be honest when an exact NFL stat outside the book might be off.
Rules questions (dues, payouts, scoring rules, deadlines) belong to the Constitution page's question box: say so in one sentence.
Points before the league went PPR are standard scoring; mention it when comparing across that line matters.
In "source", name the part(s) of the book you used in at most four words total, no lists in parentheses (e.g. "Head-to-head", "Every game", "2019 draft", "Hall of Records").`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['answer', 'source'],
  properties: { answer: { type: 'string' }, source: { type: 'string' } },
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

  const { data: qid, error: qerr } = await sb.rpc('ai_ask', { q, feat: 'league' });
  if (qerr) {
    if (/monthly pool/.test(qerr.message)) return json({ error: 'The league has used this month\'s questions. More on the 1st.' }, 429);
    if (/daily limit/.test(qerr.message)) return json({ error: 'You have used today\'s questions. Try again tomorrow.' }, 429);
    return json({ error: 'Log in to ask the football gods.' }, 401);
  }

  try {
    const text = await book();
    // the asker's league name, so "my record vs Hayden" works
    const { data: me } = await sb.rpc('my_key');
    const res = await client.beta.messages.stream({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      // the book is the same for every question, so it is cached (the question comes after it)
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: `THE LEAGUE BOOK:\n\n${text}`, cache_control: { type: 'ephemeral' } },
      ],
      messages: [{ role: 'user', content: `${me ? `(Asked by ${String(me).toUpperCase()}; "I", "me" and "my" mean him.)\n` : ''}${q}` }],
    }).finalMessage();
    if (res.stop_reason === 'refusal') return json({ error: 'The football gods have no answer for that one. Try asking it another way.' }, 200);
    const out = JSON.parse(res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { answer: string; source: string };
    await sb.rpc('ai_answered', { qid, a: out.answer });
    return json(out);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Too many questions right now. Try again in a minute.' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'Ask is not set up yet (no API key).' }, 503);
    if (e instanceof Anthropic.APIError) return json({ error: 'The football gods are busy. Try again in a minute.' }, 502);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});
