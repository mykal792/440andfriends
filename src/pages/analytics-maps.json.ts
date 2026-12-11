// /analytics-maps.json: the US + world base maps for Settings > Analytics, built once at build time
// (src/lib/analytics-maps.js) and only fetched when the commish opens that tab.
import { analyticsMaps } from '../lib/analytics-maps.js';
export const GET = () => new Response(JSON.stringify(analyticsMaps()), { headers: { 'Content-Type': 'application/json' } });
