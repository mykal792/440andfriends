// where: the visitor's ROUGH area for the site's analytics (Settings > Analytics, migration 039).
// Takes the IP the request came from, asks a free look-up service for the city / region / country, and sends back
// only those plus a point rounded to ~10 km. The IP is never stored, logged or sent back.
// Owner: rather no place than a guess. Nothing comes back when the look-up has no town, or when the address belongs to a
// data center / hosting / VPN company (the place would be the server's, not the person's).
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

// network owners that are servers or VPNs, not homes or phone carriers
const HOSTING = /amazon|aws|google|microsoft|azure|digitalocean|linode|akamai|ovh|hetzner|vultr|oracle|cloudflare|fastly|m247|datacamp|choopa|leaseweb|contabo|hostinger|ionos|scaleway|zenlayer|cdn77|psychz|quadranet|colocrossing|hosting|datacenter|data center|server|vpn|proxy|mullvad|nord|surfshark|express ?vpn|private internet|proton|tefincom|packethub|clouvider|g-core|gcore|tzulo|performive/i;
const sure = (o: { city: string | null; region: string | null; country: string | null; lat: number | null; lon: number | null }, org: string) =>
  (o.city && o.region && o.country && o.lat !== null && o.lon !== null && !HOSTING.test(org || '')) ? o : {};

async function look(ip: string) {
  // 1st choice: GeoJS (free, no key); 2nd: ipwho.is (free, no key)
  try {
    const r = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) { const j = await r.json(); if (j.country) return sure({ city: s(j.city), region: s(j.region), country: s(j.country), lat: r1(j.latitude), lon: r1(j.longitude) }, `${j.organization_name || ''} ${j.organization || ''}`); }
  } catch (_) { /* next */ }
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country,latitude,longitude,connection`, { signal: AbortSignal.timeout(2500) });
    if (r.ok) { const j = await r.json(); if (j.success) return sure({ city: s(j.city), region: s(j.region), country: s(j.country), lat: r1(j.latitude), lon: r1(j.longitude) }, `${j.connection?.org || ''} ${j.connection?.isp || ''}`); }
  } catch (_) { /* none */ }
  return {};
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || '';
  if (!ip || /^(10\.|127\.|192\.168\.|::1|fc|fd)/i.test(ip)) return out({});
  return out(await look(ip));
});
