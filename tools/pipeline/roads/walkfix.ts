// Repairs for the walking graph that need no rebuild → public/data/roads/walkfix.json, applied on load by WalkGraph.applyFix().
// spikes: graphout.ts repeats a centreline point where a cut falls on a vertex; offsetPolyline() then sees a zero-length segment and offsets that point by 1/0.45 = 2.2
//         times the sidewalk's distance. Listed where the point stands (or its two legs run) more than 1 m deep in a house, with the position it should have had.
// skip:   generated sidewalks / corners / crossings that lie wholly in a house away from any mapped passage; only where a way round of at most DETOUR metres stays.
// Run after every graph rebuild: pnpm exec tsx tools/pipeline/roads/walkfix.ts [--dry]
import fs from 'node:fs';
import { loadOsm, toPolygons } from '../../lib/osm.ts';
import { pointInRing } from '../../../src/shared/geom.ts';
import type { WalkFix } from '../../../src/systems/roads/graph.ts';
import { loadRoads } from './lib.ts';

const OUT = 'public/data/roads/walkfix.json', C = 32, DETOUR = 250, r2 = (v: number) => Math.round(v * 100) / 100;
type P = ArrayLike<number>;
export function segDist(p: P, x: number, z: number, close = false) {
  let b = 1e9, fx = 0, fz = 0; const n = p.length;
  for (let i = 0; i < (close ? n : n - 2); i += 2) { const j = (i + 2) % n, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z); if (d < b) { b = d; fx = p[i] + dx * t; fz = p[i + 1] + dz * t; } }
  return { d: b, x: fx, z: fz };
}
const cells = new Map<string, { o: number[]; h: number[][] }[]>();
for (const e of loadOsm('buildings') as any[]) {
  const t = e.tags ?? {}; if (t.building === 'roof' || t.building === 'no' || +t.min_level > 0 || +t.min_height > 0 || t['building:part']) continue;
  for (const g of toPolygons(e)) {
    const xs = g.outer.filter((_, i) => !(i & 1)), zs = g.outer.filter((_, i) => i & 1), o = { o: g.outer, h: g.holes };
    for (let i = Math.floor(Math.min(...xs) / C); i <= Math.floor(Math.max(...xs) / C); i++) for (let j = Math.floor(Math.min(...zs) / C); j <= Math.floor(Math.max(...zs) / C); j++) { const k = i + '_' + j; cells.get(k)?.push(o) ?? cells.set(k, [o]); }
  }
}
const passages: number[][] = JSON.parse(fs.readFileSync('public/data/roads/passages.json', 'utf8')).passages.map((p: any) => p.pts);
/** metres inside a house, 0 outside, in its courtyard or at a mapped passage */
export function depth(x: number, z: number): number {
  let d = 0; for (const b of cells.get(Math.floor(x / C) + '_' + Math.floor(z / C)) ?? []) if (pointInRing(x, z, b.o) && !b.h.some((h) => pointInRing(x, z, h))) d = Math.max(d, Math.min(segDist(b.o, x, z, true).d, ...b.h.map((h) => segDist(h, x, z, true).d)));
  return d && passages.some((p) => Math.abs(p[0] - x) < 200 && Math.abs(p[1] - z) < 200 && segDist(p, x, z).d < 4) ? 0 : d;
}
/** every 0.5 m: samples, inside at all, deeper than 1 m */
export function probe(p: P) {
  let n = 0, any = 0, deep = 0; for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), m = Math.max(1, Math.ceil(l / 0.5)); for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, d = depth(p[i] + (p[i + 2] - p[i]) * t, p[i + 1] + (p[i + 3] - p[i + 1]) * t); n++; if (d > 0) any++; if (d > 1) deep++; } }
  return { n, any, deep };
}

if (process.argv[1]?.endsWith('roads/walkfix.ts')) {
  const { walk: W, graph: G } = loadRoads(true), fix: WalkFix = { edges: W.edgeCount, points: (W as any).A.wg.length / 2, spikes: [], skip: [] };
  let all = 0, vertexIn = 0; const fixed = new Set<number>(), pts = (i: number) => { const p = Array.from(W.edge(i).pts); for (const s of fix.spikes) if (s[0] === i) { p[s[1] * 2] = s[2]; p[s[1] * 2 + 1] = s[3]; } return p; };
  for (let i = 0; i < W.edgeCount; i++) {
    const e = W.edge(i), n = e.pts.length / 2; if (e.kind !== 'sidewalk' || e.road < 0 || n < 3) continue;
    const c = G.edge(e.road).pts, d1 = segDist(c, e.pts[n * 2 - 2], e.pts[n * 2 - 1]).d, d0 = segDist(c, e.pts[0], e.pts[1]).d;
    for (let k = 1; k < n - 1; k++) {
      const x = e.pts[k * 2], z = e.pts[k * 2 + 1], f = segDist(c, x, z), off = Math.min(d0, d1); if (off < 1 || Math.abs(f.d * 0.45 - off) > 0.12 * off) continue; all++;
      const legs = probe(Array.from(e.pts).slice(k * 2 - 2, k * 2 + 4)), inV = depth(x, z) > 1; if (!inV && !legs.deep) continue; if (inV) vertexIn++;
      fix.spikes.push([i, k, r2(f.x + (x - f.x) * 0.45), r2(f.z + (z - f.z) * 0.45)]); fixed.add(i);
    }
  }
  const deepBefore: number[] = [], cand: number[] = []; let deepAfter = 0; const by: Record<string, number> = {};
  for (let i = 0; i < W.edgeCount; i++) {
    const e = W.edge(i), a = probe(e.pts); if (a.deep) deepBefore.push(i); if (!a.any) continue; const b = fixed.has(i) ? probe(pts(i)) : a; if (!b.deep) continue; deepAfter++; by[e.kind] = (by[e.kind] ?? 0) + 1;
    if (b.any >= b.n * 0.95 && (e.kind === 'corner' || ((e.kind === 'sidewalk' || e.kind === 'crossing') && e.road >= 0))) cand.push(i);
  }
  const skip = new Set<number>(), round = (id: number) => { // shortest way between the ends without `id` and the skipped edges
    const e = W.edge(id), D = new Map([[e.a, 0]]), done = new Set<number>(); for (;;) { let v = -1, b = DETOUR + e.length; for (const [n, d] of D) if (!done.has(n) && d <= b) { b = d; v = n; } if (v < 0) return Infinity; if (v === e.b) return b; done.add(v); for (const j of W.edgesAt(v)) { if (j === id || skip.has(j)) continue; const q = W.edge(j), w = q.a === v ? q.b : q.a, d = b + q.length; if (d < (D.get(w) ?? Infinity)) D.set(w, d); } }
  };
  for (const i of cand) if (round(i) < Infinity) skip.add(i);
  let worst = [0, -1]; for (const i of skip) { const d = round(i) - W.edge(i).length; if (d > worst[0]) worst = [d, i]; }
  fix.skip = [...skip];
  console.log(`spikes city-wide ${all}; repaired ${fix.spikes.length} on ${fixed.size} edges (${vertexIn} with the vertex itself > 1 m inside)`);
  console.log(`edges > 1 m deep in a house: ${deepBefore.length} -> ${deepAfter}`, by, `| wholly inside ${cand.length}, skipped ${skip.size}, largest detour ${worst[0].toFixed(0)} m (edge ${worst[1]})`);
  if (!process.argv.includes('--dry')) { fs.writeFileSync(OUT + '.tmp', JSON.stringify(fix)); fs.renameSync(OUT + '.tmp', OUT); console.log(OUT, (fs.statSync(OUT).size / 1024).toFixed(1), 'KB'); }
}
