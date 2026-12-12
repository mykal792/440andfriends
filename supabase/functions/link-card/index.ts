// link-card: reads the preview tags (og:title, og:image, ...) of an Airbnb or VRBO listing, for the Draft Weekend
// "Houses to consider" cards (migration 045). The browser can't read another site's page, so this does it.
// Only Airbnb and VRBO addresses are read (not an open proxy). Nothing is stored here: the site saves what comes back
// with the house. A site that blocks the read just returns {} and the card uses what the member typed.
// Deploy: Supabase > Edge Functions > Deploy a new function > name it `link-card`, paste this file. Leave "Verify JWT"
// ON (members only). No secrets needed.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const UAS = [
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Twitterbot/1.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
];
const OK = /(^|\.)(airbnb\.[a-z.]{2,6}|abnb\.me|vrbo\.com|homeaway\.com)$/i;
const source = (h: string) => /airbnb|abnb/i.test(h) ? 'airbnb' : /vrbo|homeaway/i.test(h) ? 'vrbo' : 'link';
const dec = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
function meta(html: string, name: string) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0]; if (!tag) return null;
  const c = tag.match(/content=["']([^"']*)["']/i)?.[1];
  return c ? dec(c).slice(0, 1500) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  let url = '';
  try { url = String((await req.json()).url || ''); } catch (_) { return out({}); }
  let u: URL; try { u = new URL(url); } catch (_) { return out({}); }
  if (u.protocol !== 'https:' || !OK.test(u.hostname)) return out({ source: 'link' });
  // Vrbo (Expedia) turns away most robots but lets link-preview crawlers read its share tags, so try as one of those first
  for (const ua of UAS) {
    try {
      const r = await fetch(u.href, {
        redirect: 'follow', signal: AbortSignal.timeout(6000),
        headers: { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
      });
      const end = new URL(r.url || u.href);
      if (!OK.test(end.hostname) || !r.ok) continue;
      const html = (await r.text()).slice(0, 600000);
      const img = meta(html, 'og:image') || meta(html, 'twitter:image');
      const title = meta(html, 'og:title') || meta(html, 'twitter:title') || html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() || null;
      if (!img && !title) continue;
      return out({
        source: source(end.hostname),
        url: end.href.split('?')[0],
        title,
        description: meta(html, 'og:description'),
        image: img && /^https:\/\//i.test(img) ? img : null,
      });
    } catch (_) { /* next */ }
  }
  return out({ source: source(u.hostname) });
});
