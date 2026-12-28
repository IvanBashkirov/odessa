// pnpm exec tsx tools/pipeline/gazetteer/build.ts [districts|places|doc|all]
import fs from 'node:fs';
import { loadOsm, project, toPolygons } from '../../lib/osm.ts';
import { ringCentroid, pointInRing } from '../../../src/shared/geom.ts';
import { WORLD_BOUNDS, geoToWorld } from '../../../src/shared/coords.ts';
import { DistrictIndex, type District, type DistrictFile } from '../../../src/systems/gazetteer/index-lib.ts';
import { buildDistricts } from './districts.ts';
import { KIND, OVERRIDE } from './hints.ts';
import { renderMap } from './debug.ts';

const what = process.argv[2] ?? 'all';
if (what === 'all' || what === 'districts') {
  const raw = buildDistricts();
  const districts: District[] = raw.map((d) => {
    const id0 = d.id.split('~')[0]; let c = ringCentroid(d.ring);
    if (!pointInRing(c.x, c.z, d.ring)) { let best = 0; for (let i = 0; i < d.ring.length; i += 2) if (Math.hypot(d.ring[i] - c.x, d.ring[i + 1] - c.z) < Math.hypot(d.ring[best] - c.x, d.ring[best + 1] - c.z)) best = i; c = { x: d.ring[best], z: d.ring[best + 1] }; }
    return { ...d, holes: d.holes.length ? d.holes : undefined, center: [Math.round(c.x), Math.round(c.z)] as [number, number], hints: { ...KIND[d.kind], ...OVERRIDE[id0] } };
  });
  for (const k of Object.keys(OVERRIDE)) if (!districts.some((d) => d.id === k)) console.log('hint override without district:', k);
  const file: DistrictFile = { version: 1, kinds: KIND, districts };
  fs.writeFileSync('public/data/districts.json', JSON.stringify(file));
  console.log(`districts.json: ${districts.length} polygons, ${(fs.statSync('public/data/districts.json').size / 1024).toFixed(0)} KB`);
}
const index = new DistrictIndex(JSON.parse(fs.readFileSync('public/data/districts.json', 'utf8')));

// ── checks
if (what === 'all' || what === 'districts') {
  let gap = 0, multi = 0, tot = 0;
  for (let x = WORLD_BOUNDS.minX + 13; x < WORLD_BOUNDS.maxX; x += 97) for (let z = WORLD_BOUNDS.minZ + 17; z < WORLD_BOUNDS.maxZ; z += 97) {
    let n = 0; for (const d of index.list) if (pointInRing(x, z, d.ring) && !(d.holes ?? []).some((h) => pointInRing(x, z, h))) n++;
    tot++; if (!n) gap++; if (n > 1) multi++;
  }
  console.log(`grid check: ${tot} points, ${gap} uncovered, ${multi} in more than one`);
  const kinds: Record<string, number> = {}; const per = new Map<string, { n: number; lv: number[] }>(); let none = 0;
  for (const b of loadOsm('buildings') as any[]) {
    if (!b.tags?.building) continue; const p = toPolygons(b)[0]; if (!p) continue; const c = ringCentroid(p.outer); const d = index.at(c.x, c.z);
    if (!d) { none++; continue; } kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
    const q = per.get(d.id) ?? { n: 0, lv: [] }; q.n++; const l = parseFloat(b.tags['building:levels']); if (l) q.lv.push(l); per.set(d.id, q);
  }
  console.log('buildings per kind', kinds, 'outside', none);
  const med = (a: number[]) => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0);
  console.log([...per].map(([id, q]) => { const s = q.lv.sort((a, b) => a - b); return `${id}(${index.byId.get(id)!.kind}) n=${q.n} lv n=${s.length} p10=${s[(s.length * .1) | 0] ?? '-'} med=${med(s) || '-'} p90=${s[(s.length * .9) | 0] ?? '-'}`; }).sort().join('\n'));
  const SPOT: [string, number, number, string][] = [
    ['Duke', 46.48838, 30.7413, 'prymorskyi_bulvar'], ['Opera', 46.4854, 30.7413, 'prymorskyi_bulvar'], ['City Garden', 46.4849, 30.7348, 'deribasivska'], ['Soborka', 46.4833, 30.7312, 'deribasivska'], ['Pryvoz', 46.469, 30.7335, 'pryvoz'],
    ['Vokzal', 46.4674, 30.7405, 'vokzal'], ['Shevchenko stadium', 46.4803, 30.7552, 'park_shevchenka'], ['Arcadia', 46.4305, 30.764, 'arcadia'], ['Filatov institute', 46.4462, 30.7625, 'frantsuzkyi'], ['Miasoidivska', 46.4715, 30.7205, 'moldavanka_heart'],
    ['Tairova Koroliova', 46.402, 30.7238, 'tairova_center'], ['Dobrovolskoho', 46.588, 30.793, 'kotovskoho_north'], ['7km', 46.44, 30.645, 'market_7km'], ['open sea', 46.45, 30.8, 'sea'], ['Kuialnyk liman', 46.61, 30.73, 'liman_kuialnyk'], ['Khadzhybei', 46.6, 30.635, 'liman_khadzhybei']];
  for (const [n, la, lo, want] of SPOT) { const w = geoToWorld(la, lo), g = index.at(w.x, w.z)?.id; console.log(g === want ? '  ok ' : ' BAD ', n, '->', g, g === want ? '' : `(want ${want})`); }
  await renderMap(index, 'shots/gazetteer/districts_all.png');
  await renderMap(index, 'shots/gazetteer/districts_center.png', { s: 46.452, w: 30.695, n: 46.505, e: 30.775 });
  await renderMap(index, 'shots/gazetteer/districts_south.png', { s: 46.365, w: 30.68, n: 46.455, e: 30.775 });
  await renderMap(index, 'shots/gazetteer/districts_north.png', { s: 46.5, w: 30.66, n: 46.6, e: 30.83 });
}
if (what === 'all' || what === 'places') { const m = './places.ts'; if (fs.existsSync(new URL(m, import.meta.url))) await (await import(m)).buildPlaces(index); }
if (what === 'all' || what === 'doc') await (await import('./doc.ts')).buildDoc();
