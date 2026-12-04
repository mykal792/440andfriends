// The one Supabase client for the whole site (browser only).
// Sessions are kept in this browser's storage and refreshed automatically, so a
// member signs in with an email code once per device and then stays signed in.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: '440-auth' },
});

// The signed-in member's row ({ key, display_name, title, is_commish, ... }),
// or null when nobody is signed in. Cached for the page's lifetime.
let mePromise = null;
export function currentMember({ fresh = false } = {}) {
  if (mePromise && !fresh) return mePromise;
  mePromise = (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const { data: key } = await sb.rpc('my_key');
    if (!key) return null;
    const { data } = await sb.from('members')
      .select('key, display_name, title, first_name, last_name, team_name, is_commish')
      .eq('key', key).maybeSingle();
    return data;
  })();
  return mePromise;
}

// Log out on THIS device only. (Supabase's default is 'global', which also signs the
// member out of every other phone, iPad and computer they're logged in on.)
export async function signOut() {
  await sb.auth.signOut({ scope: 'local' });
  mePromise = null;
}
