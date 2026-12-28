// Offline step for the centre landmarks (Garden, Soborna, Deribasivska). Re-run after OSM or outline changes:
//   pnpm exec tsx src/landmarks/centre_lib/build.ts
// Writes ground.json (paving between the mapped lawns), spans.json (facade-to-facade garland spans) and terrain cover edits.
import fs from 'node:fs';
import pc from 'polygon-clipping';
import earcut from 'earcut';
import { loadOsm, toPolygons, type OsmWay } from '../../../tools/lib/osm.ts';
import { ringArea } from '../../shared/geom.ts';

type P2 = [number, number];
const areas = loadOsm('areas'), blds = loadOsm('buildings');
const byId = new Map<string, number[]>();
for (const e of [...areas, ...blds]) if (e.type !== 'node') { const p = toPolygons(e as OsmWay); if (p.length) byId.set((e.type === 'way' ? 'w' : 'r') + e.id, p[0].outer); }
const pairs = (r: ArrayLike<number>): P2[] => { const o: P2[] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const centre = (r: number[]) => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / (r.length / 2), z / (r.length / 2)]; };
const lawnsIn = (x0: number, z0: number, x1: number, z1: number) => areas.filter((e) => e.type === 'way' && e.tags?.landuse === 'grass').map((e) => ({ id: 'w' + e.id, ring: byId.get('w' + e.id)! })).filter((l) => { if (!l.ring) return false; const [x, z] = centre(l.ring); return x > x0 && x < x1 && z > z0 && z < z1; });

function ground(name: string, region: P2[], lawns: { id: string; ring: number[] }[], extra: string[], level: { id: string; ring: P2[]; feather: number }[] = []) {
  const holes = [...lawns.map((l) => l.ring), ...extra.map((k) => byId.get(k)!)].map((r) => [pairs(r)] as P2[][]);
  const poly = pc.difference([region], ...(holes as any)); const C = 4, v: number[] = [], ix: number[] = [], at = new Map<string, number>();
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of region) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const vid = (x: number, z: number) => { const X = Math.round(x * 100), Z = Math.round(z * 100), k = X + ',' + Z; let i = at.get(k); if (i === undefined) { at.set(k, (i = v.length / 2)); v.push(X / 100, Z / 100); } return i; };
  for (let c = Math.floor(x0 / C); c * C < x1; c++) for (let r = Math.floor(z0 / C); r * C < z1; r++) {
    const a = c * C, b = r * C, cell: any = pc.intersection(poly, [[[a, b], [a + C, b], [a + C, b + C], [a, b + C]]]);
    for (const pg of cell) { const flat: number[] = [], h: number[] = []; pg.forEach((ring: P2[], k: number) => { if (k) h.push(flat.length / 2); for (const p of ring.slice(0, -1)) flat.push(...p); }); const t = earcut(flat, h); for (let i = 0; i < t.length; i += 3) { const q = [t[i], t[i + 1], t[i + 2]].map((j) => vid(flat[j * 2], flat[j * 2 + 1])); const [A, B, D] = q.map((j) => [v[j * 2], v[j * 2 + 1]]); const ar = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1]); if (Math.abs(ar) < 1e-4) continue; if (ar < 0) ix.push(...q); else ix.push(q[0], q[2], q[1]); } }
  }
  const ccw = (r: number[]) => (ringArea(r) > 0 ? r : pairs(r).reverse().flat());
  fs.writeFileSync(`src/landmarks/${name}/ground.json`, JSON.stringify({ v, i: ix, region: region.flat().map(r2), lawns: lawns.map((l) => ({ id: l.id, ring: ccw(l.ring).map(r2) })) }));
  fs.writeFileSync(`data/terrain-edits/${name}.json`, JSON.stringify({ edits: [...level.map((l) => ({ id: l.id, op: 'flatten', space: 'world', ring: l.ring, height: 'auto', feather: l.feather })), { id: name + '-paved', op: 'cover', space: 'world', ring: region, cover: 'concrete' }, ...lawns.map((l) => ({ id: 'lawn-' + l.id, op: 'cover', space: 'world', ring: pairs(l.ring).map((p) => p.map(r2)), cover: 'lawn' }))] }));
  console.log(name, 'verts', v.length / 2, 'tris', ix.length / 3, 'lawns', lawns.length);
}
ground('gorsad', pairs(byId.get('w571805946')!), lawnsIn(-590, 255, -405, 400), [], [{ id: 'gorsad-plaza', ring: [[-515, 339], [-507, 327], [-507, 315], [-492, 315], [-492, 327], [-488.5, 339], [-491, 350], [-500, 355], [-510, 352]], feather: 9 }]);
ground('soborna', [[-760, 388], [-745, 383], [-665, 393.5], [-658, 397], [-674, 604], [-676, 605], [-812, 591], [-814, 575], [-821, 550], [-818, 510], [-822, 505], [-815, 498], [-800, 472], [-784, 440], [-769, 408]], lawnsIn(-812, 385, -665, 600), ['w387072757'], [{ id: 'cathedral-platform', ring: [[-820.5, 521], [-815, 552], [-723, 566], [-718.5, 535], [-728, 512], [-800, 512]], feather: 8 }]);

// garland spans: walk the centreline of the street, shoot at right angles, keep the nearest facade each side
const LINE: P2[] = [[-628, 386.4], [-400, 411.2], [-178, 432.4]], isB = new Set(blds.map((b) => (b.type === 'way' ? 'w' : 'r') + b.id)), rings = [...byId.entries()].filter(([k]) => isB.has(k)).map(([, r]) => r).filter((r) => { const [x, z] = centre(r); return x > -720 && x < -100 && z > 280 && z < 540; });
const hit = (x: number, z: number, dx: number, dz: number) => { let b = Infinity; for (const r of rings) for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n, ex = r[j] - r[i], ez = r[j + 1] - r[i + 1], det = ex * dz - ez * dx; if (Math.abs(det) < 1e-9) continue; const qx = r[i] - x, qz = r[i + 1] - z, t = (ex * qz - ez * qx) / det, u = (dx * qz - dz * qx) / det; if (t > 0 && t < b && u >= 0 && u <= 1) b = t; } return b; };
const spans: number[][] = [], trees: number[][] = JSON.parse(fs.readFileSync('data/work/deribas/trees.json', 'utf8'));
for (let s = 0; s < 2; s++) { const [a, b] = [LINE[s], LINE[s + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; for (let w = 2; w < L - 6; w += 13) {
  // inside every 13 m window hang the string where the crowns leave the widest gap
  let d = w, best = -1; for (let e = w; e < Math.min(L - 3, w + 10); e += 0.5) { const x = a[0] + tx * e, z = a[1] + tz * e; let c = 99; for (const [qx, qz] of trees) if (Math.abs((qz - z) * tx - (qx - x) * tz) < 17) c = Math.min(c, Math.abs((qx - x) * tx + (qz - z) * tz)); if (c > best) { best = c; d = e; } }
  const x = a[0] + tx * d, z = a[1] + tz * d, n = hit(x, z, tz, -tx), q = hit(x, z, -tz, tx); spans.push([x, z, tx, tz, n, q].map((v) => (v === Infinity ? -1 : r2(v)))); } }
fs.writeFileSync('src/landmarks/deribasivska/spans.json', JSON.stringify(spans));
for (const s of spans) console.log(s.join(' '));
