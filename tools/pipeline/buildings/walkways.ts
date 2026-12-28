// People walk here: footprints that a mapped walkway runs through are cut open before anything else looks at them.
//   pedestrian street under a low commercial volume   -> its full width is taken out of the footprint (Arcadia alley)
//   passage that ends inside the volume (a T junction) -> cut out, open to the sky
//   plain footway across a house of some size          -> becomes an ordinary passage (returned)
//   plain footway across a shed or a corner            -> the shed loses that strip
// Bridge piers get the same treatment.
import { loadOsm, parseLength, project, type OsmWay, type Tags } from '../../lib/osm.ts';
import { distToSegSq, ringArea, ringBounds } from '../../../src/shared/geom.ts';
import * as P from '../roads/poly.ts';
import { Grid, inPoly } from './spatial.ts';

interface B { key: string; t: Tags; outer: number[]; holes: number[][]; area: number; bb: ReturnType<typeof ringBounds>; part: boolean; hidden?: boolean }
type Rings = { outer: number[]; holes: number[][] };
/** where the legs of landmark bridges stand: line + half width (src/landmarks/teshchyn-bridge: feet at 40 m and 91 m of the span) */
const PIERS: { pts: number[]; hw: number }[] = (() => { const A = [-216.71, -279.32], Z = [-351.87, -273.62], L = Math.hypot(Z[0] - A[0], Z[1] - A[1]), u = [(Z[0] - A[0]) / L, (Z[1] - A[1]) / L]; return [[36, 52], [80, 95]].map(([a, b]) => ({ pts: [A[0] + u[0] * a, A[1] + u[1] * a, A[0] + u[0] * b, A[1] + u[1] * b], hw: 2.7 })); })();
const WALK = new Set(['pedestrian', 'footway', 'path', 'steps', 'cycleway']);
const pos = (r: number[]) => { if (ringArea(r) >= 0) return r; const o: number[] = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; };
const neg = (r: number[]) => { const p = pos(r), o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };

const deep = (b: B, [x, z]: [number, number]) => { let d = Infinity; for (const r of [b.outer, ...b.holes]) for (let i = 0; i < r.length; i += 2) d = Math.min(d, distToSegSq(x, z, r[i], r[i + 1], r[(i + 2) % r.length], r[(i + 3) % r.length]).d2); return Math.sqrt(d); };
export function cutWalkways<T extends B>(all: T[], piece: (b: T, r: Rings, n: number) => T | null, log: (...a: any[]) => void): { pts: number[]; w: number }[] {
  const G = new Grid<T>(32); for (const b of all) if (!b.part && !['roof', 'carport'].includes(b.t.building) && b.t.amenity !== 'shelter' && !b.t.min_height && !b.t['building:min_level']) G.add(b, b.bb.minX, b.bb.minZ, b.bb.maxX, b.bb.maxZ);
  const cuts = new Map<T, { pts: number[]; hw: number; why: string }[]>(), pass: { pts: number[]; w: number }[] = []; const add = (b: T, pts: number[], hw: number, why: string) => { let l = cuts.get(b); if (!l) cuts.set(b, (l = [])); l.push({ pts, hw, why }); };
  for (const w of loadOsm('highways') as OsmWay[]) {
    const t = w.tags; if (!t?.highway || !w.geometry) continue; const bp = t.tunnel === 'building_passage'; if (!WALK.has(t.highway) && !bp) continue; if (t.area === 'yes' || (t.tunnel && !bp) || t.indoor === 'yes' || t.bridge || (Number(t.layer) && !bp) || (t.covered === 'yes' && !bp)) continue;
    const p = project(w.geometry); const S: [number, number][] = []; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3)); for (let q = 0; q < n; q++) S.push([p[i - 2] + (dx * q) / n, p[i - 1] + (dz * q) / n]); } S.push([p[p.length - 2], p[p.length - 1]]);
    const near = new Set<T>(); for (const [x, z] of S) for (const b of G.at(x, z)) near.add(b);
    for (const b of near) { const levels = Number(b.t['building:levels']) || 1;
      for (let i = 0; i < S.length; ) { if (!inPoly(S[i][0], S[i][1], b.outer, b.holes)) { i++; continue; } let j = i; while (j + 1 < S.length && inPoly(S[j + 1][0], S[j + 1][1], b.outer, b.holes)) j++; const len = (j - i) * 0.3, a = i > 0, c = j < S.length - 1; const run = S.slice(Math.max(0, i - 7), j + 8).flat(); i = j + 1; if (len < 1.5) continue;
        if (t.highway === 'pedestrian' && levels <= 2) { const q = p.slice(), n = q.length, e = (u: number, v: number, d: number) => { const l = Math.hypot(q[u] - q[v], q[u + 1] - q[v + 1]) || 1, ux = (q[u] - q[v]) / l, uz = (q[u + 1] - q[v + 1]) / l; q[u] += ux * d; q[u + 1] += uz * d; }; e(0, 2, 9); e(n - 2, n - 4, 9); add(b, q, Math.max(15, parseLength(t.width) ?? 0) / 2, w.id + ' pedestrian'); }
        else if (bp) { if (a !== c && len > 6 && levels <= 2 && (b.t.shop || /retail|commercial|supermarket|parking/.test(b.t.building)) && deep(b, a ? S[S.length - 1] : S[0]) > 3) add(b, run, 1.6, w.id + ' ends inside'); }
        else if (a && c) { if (b.area > 60 && len > 5) pass.push({ pts: run, w: 2.2 }); else add(b, run, 1.1, w.id + ' ' + t.highway); } }
    }
  }
  for (const q of PIERS) for (let f = 0; f <= 1; f += 0.02) { const x = q.pts[0] + (q.pts[2] - q.pts[0]) * f, z = q.pts[1] + (q.pts[3] - q.pts[1]) * f; for (const b of G.at(x, z)) if (inPoly(x, z, b.outer, b.holes) && !cuts.get(b)?.some((c) => c.pts === q.pts)) add(b, q.pts, q.hw, 'bridge pier'); }
  const done: string[] = [];
  for (const [b, l] of cuts) { P.setOrigin(b.bb.minX, b.bb.minZ); const body = P.empty(), knife = P.empty(); P.addPoly(body, b.outer, b.holes); for (const c of l) P.ribbon(knife, c.pts, -c.hw, c.hw, false, false);
    const out = P.toPolys(P.clean(P.diff(P.union(body), P.union(knife)), 5)).map((q) => { const w = (r: number[]) => r.map((v, i) => v + (i & 1 ? b.bb.minZ : b.bb.minX)); return { outer: pos(w(q.outer)), holes: q.holes.map((h) => neg(w(h))) }; }).sort((x, y) => Math.abs(ringArea(y.outer)) - Math.abs(ringArea(x.outer)));
    const made = out.map((r, i) => piece(b, r, i)).filter((x): x is T => !!x); const at = all.indexOf(b); all.splice(at, 1, ...made); done.push(`${b.key}(${l.map((c) => c.why).join(', ')}; ${b.area.toFixed(0)} m2 -> ${made.map((m) => m.area.toFixed(0)).join('+') || 'gone'})`); }
  log(`walkways: ${cuts.size} footprints cut, ${pass.length} more passages\n    ` + done.join('\n    ')); return pass;
}
