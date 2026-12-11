// Build-time base maps for Settings > Analytics (src/lib/analytics.js puts the visitor dots on them).
// US = the 50 states (us-atlas, already in the Albers USA shape: scale 1300, middle [487.5, 305], 975 x 610);
// World = countries (world-atlas 110m) in Natural Earth, 960 wide. The browser projects each dot the same way,
// with the numbers in `proj`.
import { geoPath, geoNaturalEarth1 } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import usTopo from 'us-atlas/states-albers-10m.json';
import worldTopo from 'world-atlas/countries-110m.json';

export function analyticsMaps() {
  const p = geoPath().digits(1);
  const us = {
    w: 975, h: 610, proj: { kind: 'albersUsa', scale: 1300, translate: [487.5, 305] },
    land: p(feature(usTopo, usTopo.objects.nation)),
    lines: p(mesh(usTopo, usTopo.objects.states, (a, b) => a !== b)),
  };
  const W = 960, H = 500;
  const pr = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: 'Sphere' });
  const wp = geoPath(pr).digits(1);
  const countries = feature(worldTopo, worldTopo.objects.countries).features.filter((f) => f.properties?.name !== 'Antarctica');
  const world = {
    w: W, h: H, proj: { kind: 'naturalEarth1', scale: pr.scale(), translate: pr.translate() },
    land: wp({ type: 'FeatureCollection', features: countries }),
    lines: wp(mesh(worldTopo, worldTopo.objects.countries, (a, b) => a !== b)),
  };
  return { us, world };
}
