// The reporter's sign-off at the end of every press conference ("that's all the time we have for Garrett"), one recording per member.
// They live on the site (league_settings 'press-wraps' = { <member>: { url, dur, name, of } }), apart from the press conferences, so ones posted
// before this get theirs too. Only the commish's device can ask for a voice, so whichever comes first when he opens the
// Press Room or the podium records the missing ones, about 70 letters each. of = the voice + words it was made from (a change = made again).
// None yet = the cameras and the theme still close it.
import { sb } from './supabase.js';
import { PRESS } from '../data/league.js';
import { RATE, decode, level, wav } from './press-sound.js';
import { mp3 } from './press-tape.js';

const { wrap } = PRESS.frame;
export const wraps = async () => (await sb.from('league_settings').select('value').eq('key', 'press-wraps').maybeSingle()).data?.value || {};

// who = [{ key, name }]. Quiet: a voice that fails is tried again next time.
export async function recordWraps(me, who) {
  const { data, error } = await sb.from('league_settings').select('key, value').in('key', ['press-voices', 'press-wraps']); if (error) return null;
  const get = (k) => data.find((r) => r.key === k)?.value || {}, set = get('press-voices'), have = get('press-wraps'), voice = set[wrap.by]?.voice; if (!voice) return have;
  const now = {};
  for (const m of who) {
    const text = wrap.say.replace('{him}', set.sounds?.[m.key] || PRESS.sounds[m.key] || m.name), of = `${voice}|${text}`; if (have[m.key]?.of === of) continue;
    try {
      const said = await sb.functions.invoke('press-voice', { body: { action: 'say', text, voice } }); if (said.error) throw said.error;
      const x = level(await decode(await said.data.arrayBuffer())), path = `${me}/press/wrap-${crypto.randomUUID()}.mp3`;
      const up = await sb.storage.from('uploads').upload(path, await mp3(wav(x), RATE, () => {}), { contentType: 'audio/mpeg', cacheControl: '31536000' }); if (up.error) throw up.error;
      now[m.key] = { url: sb.storage.from('uploads').getPublicUrl(path).data.publicUrl, dur: +(x.length / RATE).toFixed(2), name: set[wrap.by].name, of };
    } catch (e) { console.error('press wrap', m.key, e); break; }
  }
  if (Object.keys(now).length && (await sb.rpc('set_league_setting', { k: 'press-wraps', val: { ...(await wraps()), ...now } })).error) return have;
  return { ...have, ...now };
}
