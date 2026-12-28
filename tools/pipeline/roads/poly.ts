// Polygon toolkit: integer-mm booleans on clipper2-js plus our own buffers, fillets, triangulation and grid clipping.
import type { Path64 as Path64T, Paths64 } from 'clipper2-js';
import { Clipper, Path64, Paths, Point64, FillRule, safe } from './clip.ts';
type Path64 = Path64T;
import fs from 'node:fs';
import earcut from 'earcut';
import { offsetPolyline } from '../../../src/systems/roads/graph.ts';

export type Rings = Paths64; // in millimetres, tile-local
const K = 1000;
let ox = 0, oz = 0;
export function setOrigin(x: number, z: number) { ox = x; oz = z; }
export const empty = () => new Paths();
export function path(p: ArrayLike<number>): Path64 { const o = new Path64(); for (let i = 0; i < p.length; i += 2) o.push(new Point64(Math.round((p[i] - ox) * K), Math.round((p[i + 1] - oz) * K))); return o; }
function areaOf(p: Path64) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y; return a / 2; }
/** add as a positively oriented solid */
export function addSolid(to: Rings, p: ArrayLike<number>) { if (p.length < 6) return; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) { if (TR) console.error('NaN input', new Error().stack?.split('\n').slice(2, 5).join('|'), Array.from(p).join(',').slice(0, 300)); return; } const q = path(p); if (areaOf(q) < 0) q.reverse(); to.push(q); }
export function addPoly(to: Rings, outer: number[], holes: number[][]) { const q = path(outer); if (areaOf(q) < 0) q.reverse(); to.push(q); for (const h of holes) { const r = path(h); if (areaOf(r) > 0) r.reverse(); to.push(r); } }
const chk = (r: Rings, n: string): Rings => {
  let bad = false; for (const p of r) for (const q of p) if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) bad = true;
  if (!bad) return r;
  if (TR) fs.writeSync(2, 'NaN from ' + n + '\n');
  const o = empty(); for (const p of r) { const q = new Path64(); for (const v of p) if (Number.isFinite(v.x) && Number.isFinite(v.y)) q.push(v); if (q.length > 2) o.push(q); } return o;
};
const TR = !!process.env.ROADS_OPS; const tr = (n: string, a: Rings, b?: Rings) => { if (TR) fs.writeSync(2, `${n} ${a.length} ${b?.length ?? ''}\n`); if (TR) fs.writeFileSync(`data/work/roads/op${process.env.ROADS_OPS}.json`, JSON.stringify([n, a.map((p) => p.map((q) => [q.x, q.y])), b?.map((p) => p.map((q) => [q.x, q.y]))])); };
export const union = (a: Rings): Rings => { tr('union', a); return a.length ? chk(safe('union', (x) => Clipper.Union(x, undefined as any, FillRule.NonZero), a, empty()), 'union') : a; };
export const diff = (a: Rings, b: Rings): Rings => { tr('diff', a, b); return a.length && b.length ? chk(safe('diff', (x, y) => Clipper.Difference(x, y, FillRule.NonZero), a, b), 'diff') : a; };
export const inter = (a: Rings, b: Rings): Rings => { tr('inter', a, b); return a.length && b.length ? chk(safe('inter', (x, y) => Clipper.Intersect(x, y, FillRule.NonZero), a, b), 'inter') : empty(); };
export const join = (...l: Rings[]): Rings => { const o = empty(); for (const r of l) for (const p of r) o.push(p); return o; };
export function rect(x0: number, z0: number, x1: number, z1: number): Rings { const o = empty(); addSolid(o, [x0, z0, x1, z0, x1, z1, x0, z1]); return o; }
/** split edges longer than `step` mm */
export function densify(p: Path64, step: number): Path64 { const o = new Path64(); for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], k = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / step)); for (let j = 0; j < k; j++) o.push(new Point64(Math.round(A.x + ((B.x - A.x) * j) / k), Math.round(A.y + ((B.y - A.y) * j) / k))); } return o; }
/** drop slivers */
export function clean(a: Rings, minArea = 0.25): Rings { const o = empty(); for (const p of a) if (p.length > 2 && Math.abs(areaOf(p)) > minArea * K * K) o.push(p); return o; }
export function areaM2(a: Rings) { let s = 0; for (const p of a) s += areaOf(p); return s / K / K; }

const disc = (x: number, z: number, r: number) => { const n = r < 1.5 ? 10 : r < 4 ? 16 : 24, o: number[] = []; for (let i = 0; i < n; i++) o.push(x + Math.cos((i / n) * 2 * Math.PI) * r, z + Math.sin((i / n) * 2 * Math.PI) * r); return o; };
export { disc };
/** ribbon between offsets lo..hi (right positive) */
export function ribbon(to: Rings, pts: ArrayLike<number>, lo: number, hi: number, capA = false, capB = false) {
  // split where the bend is too sharp for a mitre
  const n = pts.length / 2, half = Math.max(Math.abs(lo), Math.abs(hi));
  let s = 0;
  const emit = (a: number, b: number) => {
    const p = Array.prototype.slice.call(pts, a * 2, b * 2 + 2) as number[];
    if (p.length < 4) return;
    const R = offsetPolyline(p, hi), L = offsetPolyline(p, lo), o = R.slice();
    for (let i = L.length - 2; i >= 0; i -= 2) o.push(L[i], L[i + 1]);
    addSolid(to, o);
  };
  for (let i = 1; i < n - 1; i++) {
    const ax = pts[i * 2] - pts[i * 2 - 2], az = pts[i * 2 + 1] - pts[i * 2 - 1], bx = pts[i * 2 + 2] - pts[i * 2], bz = pts[i * 2 + 3] - pts[i * 2 + 1];
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), cos = (ax * bx + az * bz) / (la * lb || 1), turn = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (turn > 0.9 || Math.tan(turn / 2) * half > Math.min(la, lb) * 0.8) { emit(s, i); s = i; const r = lo < 0 && hi > 0 ? Math.min(-lo, hi) : 0; if (r > 0) addSolid(to, disc(pts[i * 2], pts[i * 2 + 1], r)); else sector(to, pts, i, lo, hi); }
  }
  emit(s, n - 1);
  const r = Math.min(-lo, hi);
  if (capA && r > 0) addSolid(to, disc(pts[0], pts[1], r));
  if (capB && r > 0) addSolid(to, disc(pts[n * 2 - 2], pts[n * 2 - 1], r));
}
/** outer wedge of a one-sided band at a sharp bend */
function sector(to: Rings, p: ArrayLike<number>, i: number, lo: number, hi: number) {
  const far = Math.abs(hi) > Math.abs(lo) ? hi : lo;
  const a = Math.atan2(p[i * 2 + 1] - p[i * 2 - 1], p[i * 2] - p[i * 2 - 2]), b = Math.atan2(p[i * 2 + 3] - p[i * 2 + 1], p[i * 2 + 2] - p[i * 2]);
  let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  if (d * far > 0) return; // inner side
  const o = [p[i * 2], p[i * 2 + 1]]; const n = 5;
  for (let k = 0; k <= n; k++) { const t = a + (d * k) / n; o.push(p[i * 2] - Math.sin(t) * far, p[i * 2 + 1] + Math.cos(t) * far); }
  addSolid(to, o);
}

/** Round concave corners (kerb returns). radius(x,z) in metres gives the wanted tangent length; 0 = leave. World coordinates in callback. */
export function fillet(a: Rings, radius: (x: number, z: number) => number): Rings {
  const out = empty();
  for (const p of a) {
    const n = p.length;
    if (n < 4) { out.push(p); continue; }
    const cuts: { i: number; t: number }[] = [];
    for (let i = 0; i < n; i++) {
      const A = p[(i + n - 1) % n], B = p[i], C = p[(i + 1) % n];
      const ax = B.x - A.x, ay = B.y - A.y, bx = C.x - B.x, by = C.y - B.y, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 1 || lb < 1) continue;
      const crs = (ax * by - ay * bx) / (la * lb), cos = (ax * bx + ay * by) / (la * lb);
      if (crs > -0.42 || cos < -0.95) continue; // positive orientation: concave = right turn
      const r = radius(B.x / K + ox, B.y / K + oz) * K;
      if (r > 0) cuts.push({ i, t: r });
    }
    if (!cuts.length) { out.push(p); continue; }
    // walk along the ring from each cut vertex
    const drop = new Uint8Array(n), ins = new Map<number, InstanceType<typeof Point64>[]>();
    for (const c of cuts) {
      if (drop[c.i]) continue;
      const walk = (dir: number) => {
        let rest = c.t, i = c.i; const seen: number[] = [];
        for (let k = 0; k < 14; k++) {
          const j = (i + dir + n) % n; const l = Math.hypot(p[j].x - p[i].x, p[j].y - p[i].y);
          if (drop[j] || j === c.i) return { x: p[i].x, y: p[i].y, seen };
          if (l >= rest * 1.02) { const f = rest / l; return { x: p[i].x + (p[j].x - p[i].x) * f, y: p[i].y + (p[j].y - p[i].y) * f, seen }; }
          rest -= l; i = j; seen.push(j);
        }
        return null;
      };
      const u = walk(-1), v = walk(1); if (!u || !v) continue;
      const B = p[c.i], pts: InstanceType<typeof Point64>[] = [];
      for (let k = 0; k <= 7; k++) { const t = k / 7, s = 1 - t; pts.push(new Point64(Math.round(s * s * u.x + 2 * s * t * B.x + t * t * v.x), Math.round(s * s * u.y + 2 * s * t * B.y + t * t * v.y))); }
      drop[c.i] = 1; for (const q of [...u.seen, ...v.seen]) drop[q] = 1;
      ins.set(c.i, pts);
    }
    const q = new Path64();
    for (let i = 0; i < n; i++) { const m = ins.get(i); if (m) for (const s of m) q.push(s); else if (!drop[i]) q.push(p[i]); }
    if (TR && q.some((v) => !Number.isFinite(v.x))) console.error('NaN fillet', cuts.length);
    if (q.length > 2) out.push(q);
  }
  return out;
}

export interface PolyT { outer: number[]; holes: number[][] }
/** clipper output → outer/holes in tile-local metres */
export function toPolys(a: Rings): PolyT[] {
  const outs: { r: number[]; a: number; holes: number[][]; b: number[] }[] = [], holes: { r: number[]; a: number }[] = [];
  for (const p of a) {
    if (p.length < 3) continue; const ar = areaOf(p); if (Math.abs(ar) < 0.02 * K * K) continue;
    const r: number[] = []; for (const q of p) r.push(q.x / K, q.y / K);
    if (ar > 0) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } outs.push({ r, a: ar, holes: [], b: [x0, z0, x1, z1] }); } else holes.push({ r, a: ar });
  }
  outs.sort((x, y) => x.a - y.a);
  for (const h of holes) {
    // holes may touch the outer ring in a point, so vote with all vertices and edge midpoints
    const r = h.r, n = r.length / 2, st = Math.max(1, Math.floor(n / 24)); let host: (typeof outs)[number] | null = null, best = 0;
    for (const o of outs) {
      if (o.a <= -h.a || r[0] < o.b[0] - 0.05 || r[0] > o.b[2] + 0.05 || r[1] < o.b[1] - 0.05 || r[1] > o.b[3] + 0.05) continue;
      let c = 0, k = 0; for (let i = 0; i < n; i += st) { const j = (i + 1) % n; k += 2; if (pip(r[i * 2], r[i * 2 + 1], o.r)) c++; if (pip((r[i * 2] + r[j * 2]) / 2, (r[i * 2 + 1] + r[j * 2 + 1]) / 2, o.r)) c++; }
      if (c / k > 0.75) { host = o; break; } if (c / k > best) { best = c / k; host = o; }
    }
    if (host) host.holes.push(r);
  }
  return outs.map((o) => ({ outer: o.r, holes: o.holes }));
}
export function pip(x: number, z: number, r: number[]) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }

/** Inside test against a set of rings (even-odd over all rings; valid for clean clipper output). Bucketed by z. */
export class Inside {
  private b: number[][]; private n = 128; private z0 = 0; private h = 1;
  constructor(a: Rings, z0 = -4, z1 = 260) {
    this.z0 = z0; this.h = (z1 - z0) / this.n; this.b = Array.from({ length: this.n }, () => []);
    for (const p of a) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const x0 = p[j].x / K, y0 = p[j].y / K, x1 = p[i].x / K, y1 = p[i].y / K; if (y0 === y1) continue;
      const k0 = Math.max(0, Math.floor((Math.min(y0, y1) - z0) / this.h)), k1 = Math.min(this.n - 1, Math.floor((Math.max(y0, y1) - z0) / this.h));
      for (let k = k0; k <= k1; k++) this.b[k].push(x0, y0, x1, y1);
    }
  }
  at(x: number, z: number) { const k = Math.floor((z - this.z0) / this.h); if (k < 0 || k >= this.n) return false; const e = this.b[k]; let c = false; for (let i = 0; i < e.length; i += 4) if ((e[i + 1] > z) !== (e[i + 3] > z) && x < ((e[i + 2] - e[i]) * (z - e[i + 1])) / (e[i + 3] - e[i + 1]) + e[i]) c = !c; return c; }
}

/** triangulate and split along a square grid; calls emit for every convex piece (tile-local metres) */
export function gridTriangles(polys: PolyT[], cell: number, emit: (piece: number[]) => void) {
  for (const p of polys) {
    const flat = p.outer.slice(), hi: number[] = [];
    for (const h of p.holes) { hi.push(flat.length / 2); for (const v of h) flat.push(v); }
    const t = earcut(flat, hi.length ? hi : undefined, 2);
    for (let i = 0; i < t.length; i += 3) {
      const T = [flat[t[i] * 2], flat[t[i] * 2 + 1], flat[t[i + 1] * 2], flat[t[i + 1] * 2 + 1], flat[t[i + 2] * 2], flat[t[i + 2] * 2 + 1]];
      const x0 = Math.min(T[0], T[2], T[4]), x1 = Math.max(T[0], T[2], T[4]);
      const c0 = Math.floor(x0 / cell + 1e-6), c1 = Math.max(c0, Math.ceil(x1 / cell - 1e-6) - 1);
      for (let c = c0; c <= c1; c++) {
        let q = T; if (c0 !== c1) { q = half(q, 0, c * cell, 1); q = half(q, 0, (c + 1) * cell, -1); }
        if (q.length < 6) continue;
        let z0 = 1e9, z1 = -1e9; for (let k = 1; k < q.length; k += 2) { if (q[k] < z0) z0 = q[k]; if (q[k] > z1) z1 = q[k]; }
        const r0 = Math.floor(z0 / cell + 1e-6), r1 = Math.max(r0, Math.ceil(z1 / cell - 1e-6) - 1);
        for (let r = r0; r <= r1; r++) { let s = q; if (r0 !== r1) { s = half(s, 1, r * cell, 1); s = half(s, 1, (r + 1) * cell, -1); } if (s.length >= 6) emit(s); }
      }
    }
  }
}
function half(p: number[], ax: 0 | 1, v: number, sgn: number): number[] {
  const o: number[] = [], n = p.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const a = (p[j + ax] - v) * sgn, b = (p[i + ax] - v) * sgn;
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      // interpolate in a canonical direction so both neighbours get the identical point
      const fwd = p[j] < p[i] || (p[j] === p[i] && p[j + 1] < p[i + 1]); const A = fwd ? j : i, B = fwd ? i : j;
      const t = (v - p[A + ax]) / (p[B + ax] - p[A + ax]);
      const q = [p[A] + (p[B] - p[A]) * t, p[A + 1] + (p[B + 1] - p[A + 1]) * t]; q[ax] = v; o.push(q[0], q[1]);
    }
    if (b >= 0) o.push(p[i], p[i + 1]);
  }
  return o;
}
/** insert vertices where a polyline crosses the grid */
export function gridPolyline(p: number[], cell: number): number[] {
  const o = [p[0], p[1]];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, ts: number[] = [];
    for (const [a, d] of [[ax, dx], [az, dz]]) if (Math.abs(d) > 1e-6) { const lo = Math.min(a, a + d), hi = Math.max(a, a + d); for (let g = Math.floor(lo / cell) + 1; g * cell < hi - 1e-4; g++) { const t = (g * cell - a) / d; if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); } }
    ts.sort((x, y) => x - y);
    for (const t of ts) o.push(ax + dx * t, az + dz * t);
    o.push(p[i + 2], p[i + 3]);
  }
  return o;
}
export function simplify(a: Rings, eps: number): Rings {
  const o = empty();
  for (const p of a) {
    const n = p.length; if (n < 8) { o.push(p); continue; }
    const keep = new Uint8Array(n); const e2 = (eps * K) ** 2; const m = n >> 1; keep[0] = keep[m] = 1;
    const st: [number, number][] = [[0, m], [m, n]];
    while (st.length) { const [s, e] = st.pop()!; const A = p[s], B = p[e % n]; const dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1; let bd = e2, bi = -1; for (let i = s + 1; i < e; i++) { let t = ((p[i].x - A.x) * dx + (p[i].y - A.y) * dy) / l2; t = Math.max(0, Math.min(1, t)); const d = (A.x + dx * t - p[i].x) ** 2 + (A.y + dy * t - p[i].y) ** 2; if (d > bd) { bd = d; bi = i; } } if (bi >= 0) { keep[bi] = 1; st.push([s, bi], [bi, e]); } }
    const q = new Path64(); for (let i = 0; i < n; i++) if (keep[i]) q.push(p[i]); if (q.length > 2) o.push(q);
  }
  return o;
}
