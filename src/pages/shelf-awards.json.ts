// /shelf-awards.json: every trophy shelf award, worked out at build time (src/lib/shelf-awards.js). The database reads it
// every 10 minutes and bells the member who won something new (migration 074), so a notice only goes out once the piece is live.
import { shelfNews } from '../lib/shelf-awards.js';
export const GET = async () => new Response(JSON.stringify({ awards: await shelfNews() }), { headers: { 'Content-Type': 'application/json' } });
