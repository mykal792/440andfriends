// The Constitution as plain text (/constitution.txt), for "Ask the Constitution": the Supabase Edge
// Function ask-constitution reads it and gives it to Claude with each question. Article and section
// numbers are written out so answers can point at them. Built from the same words as the page.
import { CONSTITUTION, SCORING, buildConstitution, pickMoney } from '../data/constitution.js';
import { fetchPayouts } from '../lib/payouts.js';
import { applyEdits, fetchEdits } from '../lib/constitution-text.js';

const text = (html = '') => html
  .replace(/<span class="cn-no">(\d+)<\/span>/g, '\n[Section $1] ')
  .replace(/<span class="cn-m">([^<]*)<\/span>/g, '$1 ')
  .replace(/<li>/g, '\n- ').replace(/<\/(p|li|div|ol|ul)>/g, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

export async function GET() {
  const C = applyEdits(buildConstitution(pickMoney(await fetchPayouts(), CONSTITUTION.season)), await fetchEdits());
  const out = [`440 & FRIENDS LEAGUE CONSTITUTION (${C.season} season)`, '', 'PREAMBLE', text(C.preamble)];
  for (const a of C.articles) {
    out.push('', `ARTICLE ${a.n}: ${a.title.toUpperCase()}`);
    for (const s of a.sections) {
      if (s.h) out.push(`## ${s.h}`);
      if (s.html) out.push(text(s.html));
      if (s.weeks) out.push(...s.weeks.map(([w, name, what, when]) => `- ${when || `Week ${w}`}: ${name} (${what})`));
      if (s.art === 'scoring') out.push('{{SCORING}}');
    }
  }
  out.push('', C.agreedText + '.');
  // the scoring tables as agreed; the function swaps in the Commissioner's saved version if there is one
  const scoring = SCORING.map((t) => `${t.title}:\n${t.rows.map(([w, v]) => `- ${w}: ${v}`).join('\n')}`).join('\n');
  return new Response(out.join('\n').replace('{{SCORING}}', scoring), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
