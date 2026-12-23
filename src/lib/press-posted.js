// Is anything in the Press Room yet? Asked once per build: until then its menu tile stays hidden (Header.astro) and the page
// reads "Not open yet". The menu asks again in the browser, so the tile doesn't wait for the next build.
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase-config.js';
let asked = null;
export const pressPosted = () => (asked ??= fetch(`${SUPABASE_URL}/rest/v1/press_conferences?select=id&down=is.false&limit=1`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY }, signal: AbortSignal.timeout(8000) })
  .then(async (r) => r.ok && (await r.json()).length > 0).catch(() => false));
