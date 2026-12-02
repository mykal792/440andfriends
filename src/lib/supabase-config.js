// Public connection details for the league's Supabase project (auth, posts,
// polls, comments, likes, chat). Both values are meant to be public: what each
// signed-in member can read or write is enforced by Row Level Security rules
// in the database, not by hiding these. NEVER put the secret / service_role
// key in this repo.
export const SUPABASE_URL = 'https://aeftwauvssvbiqpxnkdc.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fC9n-WiA8gLwxaOEPH7WKA_sAj8FDQx';
