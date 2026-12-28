// Facade floodlights for landmarks that do not light themselves: a wash along every long edge of the surveyed footprint.
import { loadOsm } from '../../lib/osm.ts';
import { lonToX, latToZ } from '../../../src/shared/coords.ts';
import { ringArea } from '../../../src/shared/geom.ts';
import { atomic } from './out.ts';
/** id, OSM element, wall height. Opera, Duma and the Vorontsov colonnade register their own lamps in src/landmarks. */
const WASH: [string, string, number, number][] = [['philharmonic', 'r5758629', 14, 1], ['cathedral', 'w187922260', 17, 1], ['vokzal', 'w391034396', 13, 0.9], ['vorontsov', 'w1044305432', 10, 0.8], ['duma', 'w187865612', 11, 0.8]];
const out: { id: string; p: number[][] }[] = [];
for (const [id, osm, h, k] of WASH) {
  const e = (loadOsm('buildings') as any[]).find((q) => q.id === +osm.slice(1) && q.type[0] === osm[0]); if (!e) { console.log('[floods] missing', id, osm); continue; }
  const g = e.type === 'way' ? e.geometry : e.members.filter((m: any) => m.role === 'outer').sort((a: any, b: any) => b.geometry.length - a.geometry.length)[0].geometry;
  const r: number[] = g.flatMap((q: any) => [lonToX(q.lon), latToZ(q.lat)]); if (Math.hypot(r[0] - r[r.length - 2], r[1] - r[r.length - 1]) < 0.01) r.length -= 2;
  const sg = ringArea(r) > 0 ? 1 : -1, p: number[][] = [];
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1], l = Math.hypot(dx, dz); if (l < 3.5) continue; const n = Math.max(1, Math.round(l / 6.5)); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n; for (const [o, y, w] of [[2.4, 0.5, 1], [2.8, h * 0.55, 0.85]]) p.push([r[j] + dx * t + dz / l * sg * o, r[j + 1] + dz * t - dx / l * sg * o, y, h * 0.8, k * w].map((v) => +v.toFixed(2))); } }
  out.push({ id, p }); console.log('[floods]', id, p.length);
}
atomic('public/data/infra/floods.json', JSON.stringify(out));
