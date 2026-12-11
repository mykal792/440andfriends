// where: the visitor's ROUGH area for the site's analytics (Settings > Analytics, migration 039).
// Takes the IP the request came from, asks a free look-up service for the city / region / country, and sends back
// only those plus a point rounded to ~10 km. The IP is never stored, logged or sent back.
// Deploy: Supabase > Edge Functions > Deploy a new function > name it `where`, paste this file, and turn OFF
// "Verify JWT" (guests call it too, and all it returns is the caller's own rough area). No secrets needed.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const out = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const r1 = (n: unknown) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Math.round(Number(n) * 10) / 10 : null);
const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null);

async function look(ip: string) {
  // 1st choice: GeoJS (free, no key); 2nd: ipwho.is (free, no key)
  try {
    const r = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) { const j = await r.json(); if (j.country) return { city: s(j.city), region: s(j.region), country: s(j.country), lat: r1(j.latitude), lon: r1(j.longitude) }; }
  } catch (_) { /* next */ }
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country,latitude,longitude`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) { const j = await r.json(); if (j.success) return { city: s(j.city), region: s(j.region), country: s(j.country), lat: r1(j.latitude), lon: r1(j.longitude) }; }
  } catch (_) { /* none */ }
  return {};
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || '';
  if (!ip || /^(10\.|127\.|192\.168\.|::1|fc|fd)/i.test(ip)) return out({});
  return out(await look(ip));
});
