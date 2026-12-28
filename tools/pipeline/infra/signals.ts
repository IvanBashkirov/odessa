// Traffic lights: OSM signal nodes → junction clusters → approaches → posts, arms, heads, pedestrian heads.
import fs from 'node:fs';
import { loadOsm } from '../../lib/osm.ts';
import { lonToX, latToZ, dirToHeading } from '../../../src/shared/coords.ts';
import { roadSeg, validPole, SegIndex, PointGrid } from './world.ts';
import { put, atomic, T } from './out.ts';
import { arms, inbound, out, nodeWays } from './net.ts';
import { contacts } from './ohl.ts';
import { onWay, offWay } from './levels.ts';
import { hash3 } from '../../../src/shared/rng.ts';

const nodes = (loadOsm('nodes') as any[]).filter((n) => n.tags);
const sig = nodes.filter((n) => n.tags.highway === 'traffic_signals' && nodeWays.has(n.id)).map((n) => ({ id: n.id as number, x: lonToX(n.lon), z: latToZ(n.lat), t: n.tags }));
const wireSeg = new SegIndex<number>(); for (const c of contacts) if (c.kind !== 'rail') for (let i = 1; i < c.cum.length; i++) wireSeg.add(c.pts[i * 2 - 2], c.pts[i * 2 - 1], c.pts[i * 2], c.pts[i * 2 + 1], 1); wireSeg.finish();

export interface Approach { j: number; node: number; x: number; z: number; hdg: number; axis: number; major: boolean }
export interface Junction { id: number; x: number; z: number; nodes: number[]; cycle: number; offset: number; ped: boolean }
export const junctions: Junction[] = []; export const approaches: Approach[] = [];
const sigIds = new Set(sig.map((s) => s.id));

// cluster (single link, 38 m)
const comp = sig.map((_, i) => i); const find = (i: number): number => (comp[i] === i ? i : (comp[i] = find(comp[i])));
for (let i = 0; i < sig.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(sig[i].x - sig[j].x, sig[i].z - sig[j].z) < 38) comp[find(i)] = find(j);
const groups = new Map<number, typeof sig>(); sig.forEach((s, i) => { const k = find(i); (groups.get(k) ?? groups.set(k, []).get(k)!).push(s); });

const zebra = new PointGrid<number>(16); for (const n of nodes) if (n.tags.highway === 'crossing' && nodeWays.has(n.id)) zebra.add(lonToX(n.lon), latToZ(n.lat), 1);
let nBack = 0;
/** cars wait before the zebra, not on it: metres to pull the stop line back */
function pullBack(x: number, z: number, tx: number, tz: number): number { let m = 0; for (const q of zebra.near(x, z, 11)) { const s = (q.x - x) * tx + (q.z - z) * tz, l = Math.abs((q.x - x) * -tz + (q.z - z) * tx); if (l < 3 && s < 9 && s - 3.8 < -m) m = 3.8 - s; } return Math.min(m, 11); }
const drivableDeg = (n: number) => arms(n).filter((a) => a.r.cls !== 'service').length;
function mkApproach(j: number, node: number, x: number, z: number, tx: number, tz: number, r: any) {
  { const m = pullBack(x, z, tx, tz); if (m > 0) { x -= tx * m; z -= tz * m; nBack++; } }
  const hdg = dirToHeading(tx, tz);
  if (approaches.some((a) => a.j === j && Math.abs(((a.hdg - hdg + 540) % 360) - 180) < 35 && Math.hypot(a.x - x, a.z - z) < 16)) return;
  const id = approaches.length; const a: Approach = { j, node, x: +x.toFixed(2), z: +z.toFixed(2), hdg: +hdg.toFixed(1), axis: 0, major: /primary|secondary|trunk/.test(r.cls) }; approaches.push(a);
  onWay(x, z, tx, tz); try {
  const rx = -tz, rz = tx; const inLanes = r.oneway ? r.lanes : Math.max(1, Math.round(r.lanes / 2)); const inW = r.oneway ? r.hw : r.hw / 2;
  let P: { x: number; z: number; d: number } | null = null;
  for (const back of [0, 1.5, -1.5, 3, 5]) { for (let d = r.hw * 0.6; d < r.hw + 7 && !P; d += 0.25) { const px = x + rx * d - tx * back, pz = z + rz * d - tz * back; if (validPole(px, pz, { road: 0.4, occ: 0.9 })) P = { x: px, z: pz, d }; } if (P) break; }
  if (!P) return;
  let wires = false; wireSeg.near(x + rx * inW, z + rz * inW, 4.5, () => { wires = true; });
  const arm = inLanes >= 2 && a.major && !wires; const face = hdg + 180;
  put(T.SIG_POST, P.x, P.z, face, { v: arm ? 1 : 0, p: arm ? 6.4 : 3.6 });
  put(T.SIG_HEAD, P.x - tx * 0.22, P.z - tz * 0.22, face, { y: 2.75, e: id });
  if (arm) { const len = Math.max(2.5, P.d - inW * 0.9); put(T.SIG_ARM, P.x, P.z, dirToHeading(-rx, -rz), { p: len, y: 6.2 }); put(T.SIG_HEAD, P.x - rx * (len - 0.3) - tx * 0.2, P.z - rz * (len - 0.3) - tz * 0.2, face, { y: 5.55, e: id }); }
  // repeater on the left for wide one-way streets
  if (r.oneway && inLanes >= 2) for (let d = r.hw * 0.6; d < r.hw + 6; d += 0.25) { const px = x - rx * d, pz = z - rz * d; if (validPole(px, pz, { road: 0.4, occ: 0.9 })) { put(T.SIG_POST, px, pz, face, { p: 3.6 }); put(T.SIG_HEAD, px - tx * 0.22, pz - tz * 0.22, face, { y: 2.75, e: id }); break; } }
  } finally { offWay(); }
}
for (const g of groups.values()) {
  const cx = g.reduce((s, n) => s + n.x, 0) / g.length, cz = g.reduce((s, n) => s + n.z, 0) / g.length;
  const j = junctions.length; const h = hash3(g[0].id % 100000, g.length);
  junctions.push({ id: j, x: +cx.toFixed(1), z: +cz.toFixed(1), nodes: g.map((n) => n.id), cycle: 64 + (h % 5) * 4, offset: h % 60, ped: false });
  let any = false;
  for (const n of g) {
    const A = arms(n.id).filter((a) => a.r.cls !== 'service'), deg = A.length;
    if (deg >= 3) {
      for (const a of A) { if (!inbound(a)) continue; const o0 = out(a, 26); if (o0.nodes.slice(1).some((q) => sigIds.has(q) || (drivableDeg(q) >= 3 && Math.hypot(o0.x - cx, o0.z - cz) < 30 && g.length > 1))) continue;
        const wid = Math.max(...A.filter((q) => q.r !== a.r || A.length === 3).map((q) => q.r.hw), 3); const o = out(a, wid + 4.5); if (o.tx || o.tz) { mkApproach(j, n.id, o.x, o.z, o.tx, o.tz, a.r); any = true; } }
    } else for (const a of A) {
      if (!inbound(a)) continue; const dirTag = n.t['traffic_signals:direction'] || n.t.direction; // arm a leaves the node backwards along the traffic flow
      const flow = -a.step; if (!a.r.oneway && (dirTag === 'forward' || dirTag === 'backward') && (dirTag === 'forward' ? 1 : -1) !== flow) continue;
      if (!a.r.oneway && !dirTag && g.length > 1) { const o = out(a, 6); if ((cx - n.x) * o.tx + (cz - n.z) * o.tz < -2) continue; }
      const o = out(a, 1.5); if (o.tx || o.tz) { mkApproach(j, n.id, o.x, o.z, o.tx, o.tz, a.r); any = true; }
    }
  }
  void any; phase(j);
}
function phase(j: number) { const L = approaches.filter((a) => a.j === j); if (!L.length) return; const ref = (L.find((a) => a.major) ?? L[0]).hdg; for (const a of L) { const d = Math.abs((((a.hdg - ref) % 180) + 180) % 180); a.axis = d < 45 || d > 135 ? 0 : 1; } junctions[j].ped = L.every((a) => a.axis === 0); }

// pedestrian heads
let peds = 0;
for (const n of nodes) {
  if (n.tags.highway !== 'crossing' || !(n.tags.crossing === 'traffic_signals' || n.tags['crossing:signals'] === 'yes')) continue;
  const x = lonToX(n.lon), z = latToZ(n.lat); let best: any = null; roadSeg.near(x, z, 2.5, (r, d, i) => { if (r.cls !== 'service' && (!best || d < best.d)) best = { r, d, i }; }); if (!best) continue;
  let tx = roadSeg.bx[best.i] - roadSeg.ax[best.i], tz = roadSeg.bz[best.i] - roadSeg.az[best.i]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const hd = dirToHeading(tx, tz);
  let ap = -1, bd = 48; approaches.forEach((a, k) => { const d = Math.hypot(a.x - x, a.z - z); const q = Math.abs((((a.hdg - hd) % 180) + 180) % 180); if (d < bd && (q < 30 || q > 150)) { bd = d; ap = k; } });
  if (ap < 0) { // stand-alone pelican crossing
    const j = junctions.length; junctions.push({ id: j, x, z, nodes: [n.id], cycle: 60, offset: hash3(x, z) % 60, ped: true });
    for (const s of [1, -1]) if (!best.r.oneway || s === best.r.oneway) { ap = approaches.length; mkApproach(j, n.id, x - tx * s * 3.5, z - tz * s * 3.5, tx * s, tz * s, best.r); } if (approaches.length <= ap || ap < 0) continue;
  }
  onWay(x, z, tx, tz);
  for (const s of [1, -1]) for (let d = best.r.hw * 0.5; d < best.r.hw + 7; d += 0.25) { let done = false; for (const o of [1.9, -1.9, 2.6, -2.6, 3.3, -3.3]) { const px = x - tz * s * d + tx * o, pz = z + tx * s * d + tz * o; if (!validPole(px, pz, { road: 0.4, occ: 0.6 })) continue; put(T.SIG_PED, px, pz, dirToHeading(tz * s, -tx * s), { e: ap }); peds++; done = true; break; } if (done) break; }
  offWay();
}
fs.mkdirSync('public/data/infra', { recursive: true });
atomic('public/data/infra/signals.json', JSON.stringify({ junctions, approaches }));
console.log(`[signals] junctions ${junctions.length} approaches ${approaches.length} ped heads ${peds}, stop lines moved behind a zebra ${nBack}`);
