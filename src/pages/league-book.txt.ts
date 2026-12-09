// The league book as plain text (/league-book.txt), for "Ask the Football Gods" on the home page: the
// Supabase Edge Function ask-league reads it and gives it to Claude with each question. Built at build time
// (every 30 minutes) from the synced 440-data files plus records.json and the weekly player points, which
// are fetched here. If 440-data can't be reached those parts are left out, the rest still builds.
import matchups from '../data/live/matchups.json';
import seasons from '../data/live/seasons.json';
import drafts from '../data/live/drafts.json';
import pastBank from '../data/live/past-bank.json';
import scoreboard from '../data/live/scoreboard.json';
import season from '../data/live/season.json';
import { leagueBook } from '../lib/league-book.js';

const RAW = 'https://raw.githubusercontent.com/mykal792/440-data/main/docs/';
async function get(path: string) {
  try {
    const r = await fetch(RAW + path, { signal: AbortSignal.timeout(15000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

export async function GET() {
  const done = (seasons as any).seasons.filter((s: any) => s.finished).map((s: any) => s.season);
  const [records, ...weeks] = await Promise.all([get('records.json'), ...done.map((y: number) => get(`history/weekly/${y}.json`))]);
  const weekly: Record<string, unknown> = {};
  done.forEach((y: number, i: number) => { if (weeks[i]) weekly[y] = weeks[i]; });
  const text = leagueBook({ matchups, seasons, drafts, records, weekly, pastBank, scoreboard, season });
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
