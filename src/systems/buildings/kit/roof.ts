// Roof surfaces for every LOD. Emits polygons through a sink so the same shapes go to the near, mid and far buffers.
import type { Bldg } from '../bldg';
import type { Style } from '../style';
import { LY, mixc, type LayerName, type Mat, type RGB, type V3 } from './buf';
import { dropCollinear } from './ring';
import { faceTris, skeleton, triangulate, type RoofFace, type RoofNode, type Skeleton } from './skeleton';

export interface RoofSink { tri(a: V3, b: V3, c: V3, m: Mat, uv: [number, number, number, number, number, number]): void }
export interface RoofInfo { kind: 'pitched' | 'flat' | 'other'; /** ridges and hips: node pairs in mesh space, for ridge caps and chimneys */ ridges: [V3, V3][]; /** eave segments: outer corners a→b plus wall edge index */ eaves: { a: V3; b: V3; wa: V3; wb: V3; edge: number }[]; peak: number; /** height of the roof above a point (approx.) */ slope: number; tMax: number; skel?: Skeleton }

const wallMat = (s: Style): Mat => ({ l: LY[s.wallTex], c: s.wall, w: s.worn });
export function roofMat(s: Style): Mat { return { l: LY[s.roofTex as LayerName], c: s.roof, w: 0.4 }; }

function fan(sink: RoofSink, pts: V3[], tris: number[], m: Mat, uv: (p: V3) => [number, number]) {
  for (let i = 0; i < tris.length; i += 3) {
    let a = pts[tris[i]], b = pts[tris[i + 1]], c = pts[tris[i + 2]];
    // roofs face up: fix winding
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) { const t = b; b = c; c = t; }
    const A = uv(a), B = uv(b), C = uv(c); sink.tri(a, b, c, m, [A[0], A[1], B[0], B[1], C[0], C[1]]);
  }
}

export function flatCap(b: Bldg, y: number, m: Mat, sink: RoofSink, outer = b.outer, holes = b.holes) {
  const { xz, tri } = triangulate(outer, holes); const pts: V3[] = []; for (let i = 0; i < xz.length; i += 2) pts.push([xz[i], y, xz[i + 1]]);
  fan(sink, pts, tri, m, (p) => [p[0], p[2]]);
}

/** eave: overhang beyond the wall (0 = none). cornice: extra overhang where a cornice sits below */
export function buildRoof(b: Bldg, s: Style, sink: RoofSink, eave: number, top = b.top): RoofInfo {
  const m = roofMat(s); const info: RoofInfo = { kind: 'flat', ridges: [], eaves: [], peak: top, slope: 0, tMax: 0 };
  const shape = b.roof;
  const flat = () => { flatCap(b, top, m, sink); return info; };
  if (shape === 'flat' || b.roofH < 0.15) return flat();
  const { ring, src } = dropCollinear(b.outer); const nR = ring.length / 2;
  if (shape === 'dome' || shape === 'onion' || shape === 'cone' || shape === 'pyramidal' || shape === 'round' && nR > 8) {
    info.kind = 'other'; let cx = 0, cz = 0; for (let i = 0; i < nR; i++) { cx += ring[i * 2] / nR; cz += ring[i * 2 + 1] / nR; }
    const prof: [number, number][] = shape === 'dome' || shape === 'round' ? [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (i / 6) * Math.PI * 0.5; return [Math.cos(a), Math.sin(a)]; }) : shape === 'onion' ? [[0.9, 0], [1.12, 0.14], [1.15, 0.26], [1, 0.42], [0.7, 0.56], [0.38, 0.68], [0.16, 0.8], [0.05, 0.92], [0, 1]] : [[1, 0], [0, 1]];
    const R = Math.hypot(ring[0] - cx, ring[1] - cz);
    for (let k = 0; k + 1 < prof.length; k++) for (let i = 0; i < nR; i++) {
      const j = (i + 1) % nR; const P = (q: number, [r, h]: [number, number]): V3 => [cx + (ring[q * 2] - cx) * r, top + h * b.roofH, cz + (ring[q * 2 + 1] - cz) * r];
      const a = P(i, prof[k]), bb = P(j, prof[k]), c = P(j, prof[k + 1]), d = P(i, prof[k + 1]); const u0 = (i / nR) * R * 6.28, u1 = ((i + 1) / nR) * R * 6.28, v0 = k * 0.8, v1 = v0 + 0.8;
      sink.tri(a, c, bb, m, [u0, v0, u1, v1, u1, v0]); if (prof[k + 1][0] > 0) sink.tri(a, d, c, m, [u0, v0, u0, v1, u1, v1]);
    }
    info.peak = top + b.roofH; if (b.holes.length || shape === 'onion') flatCap(b, top - 0.02, m, sink); return info;
  }
  if (shape === 'skillion') {
    // low side = longest wall without neighbour
    let bi = 0, bl = -1; for (let i = 0; i < nR; i++) { const j = (i + 1) % nR; const l = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]) * (b.walls[src[i]].nh >= 0 ? 0.4 : 1); if (l > bl) { bl = l; bi = i; } }
    const j = (bi + 1) % nR; let dx = ring[j * 2] - ring[bi * 2], dz = ring[j * 2 + 1] - ring[bi * 2 + 1]; const l = Math.hypot(dx, dz); dx /= l; dz /= l; const nx = -dz, nz = dx; let dm = 0.1;
    const D = (x: number, z: number) => (x - ring[bi * 2]) * nx + (z - ring[bi * 2 + 1]) * nz; for (let i = 0; i < nR; i++) dm = Math.max(dm, D(ring[i * 2], ring[i * 2 + 1]));
    const Y = (x: number, z: number) => top + (Math.max(0, D(x, z)) / dm) * b.roofH; const { xz, tri } = triangulate(b.outer, b.holes); const pts: V3[] = []; for (let i = 0; i < xz.length; i += 2) pts.push([xz[i], Y(xz[i], xz[i + 1]), xz[i + 1]]);
    fan(sink, pts, tri, m, (p) => [(p[0] - ring[bi * 2]) * dx + (p[2] - ring[bi * 2 + 1]) * dz, D(p[0], p[2])]);
    const wm = wallMat(s); for (const w of b.walls) { const f = w.f; const a: V3 = [f.X(0, 0), top, f.Z(0, 0)], c: V3 = [f.X(f.len, 0), top, f.Z(f.len, 0)]; const ya = Y(a[0], a[2]), yc = Y(c[0], c[2]); if (yc > top + 0.02) sink.tri(a, c, [c[0], yc, c[2]], wm, [0, 0, f.len, 0, f.len, yc - top]); if (ya > top + 0.02) sink.tri(a, [c[0], yc, c[2]], [a[0], ya, a[2]], wm, [0, 0, f.len, yc - top, 0, ya - top]); }
    info.kind = 'other'; info.peak = top + b.roofH; return info;
  }
  // ── pitched: straight skeleton with vertical gables on party walls
  if (nR > 90) return flat();
  const hs = b.holes.map((h) => dropCollinear(h)); const rings = [ring, ...hs.map((h) => h.ring)];
  const w0 = b.walls.length - b.holes.reduce((q, h) => q + h.length / 2, 0); void w0;
  const offs: number[] = [0]; { let k = b.outer.length / 2; for (const h of b.holes) { offs.push(k); k += h.length / 2; } }
  const wallIdx = (ri: number, e: number) => offs[ri] + (ri ? hs[ri - 1].src[e] : src[e]);
  const gable = new Set<string>();
  const historicLike = b.fam === 'historic' || b.fam === 'moldavanka' || b.fam === 'stalinka';
  rings.forEach((r, ri) => { for (let e = 0; e < r.length / 2; e++) { const w = b.walls[wallIdx(ri, e)]; if (w.nh >= 0 && historicLike && w.nh > b.H * 0.4) gable.add(ri + ':' + e); } });
  const total = rings.reduce((q, r) => q + r.length / 2, 0); if (gable.size > total - 2) gable.clear();
  const W = (ri: number, e: number) => (gable.has(ri + ':' + e) ? 0 : 1);
  let sk = skeleton(rings, W); if ((!sk || sk.tMax > 30) && gable.size) { gable.clear(); sk = skeleton(rings, W); }
  if (sk && shape === 'gabled') {
    const tri = sk.faces.filter((f) => f.w > 0 && f.pts.length === 3 && Math.hypot(f.pts[1].x - f.pts[0].x, f.pts[1].z - f.pts[0].z) < 16);
    if (tri.length && tri.length + gable.size <= total - 2) { const keep = new Set(gable); for (const f of tri) gable.add(f.ring + ':' + f.edge); const g = skeleton(rings, W); if (g && g.tMax < sk.tMax * 2.2) sk = g; else { gable.clear(); keep.forEach((k) => gable.add(k)); } }
  }
  if (!sk) return flat();
  info.kind = 'pitched'; info.skel = sk; info.tMax = sk.tMax; const slope = b.roofH / sk.tMax; info.slope = slope; info.peak = top + b.roofH;
  const mansard = shape === 'mansard'; const t1 = sk.tMax * 0.28;
  const Y = (t: number) => mansard ? top + (t < t1 ? (t / t1) * b.roofH * 0.68 : b.roofH * 0.68 + ((t - t1) / (sk!.tMax - t1)) * b.roofH * 0.32) : top + t * slope;
  const edgeOf = (ri: number, e: number) => { const r = rings[ri], n = r.length / 2, j = (e + 1) % n; let dx = r[j * 2] - r[e * 2], dz = r[j * 2 + 1] - r[e * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; return { nx: -dz, nz: dx, c: -dz * r[e * 2] + dx * r[e * 2 + 1], g: gable.has(ri + ':' + e), dx, dz }; };
  const outBy = (q: ReturnType<typeof edgeOf>, w: number) => (q.g ? (b.walls[w].nh >= 0 ? 0 : eave * 0.8) : eave);
  const wm = wallMat(s);
  for (const f of sk.faces) {
    const r = rings[f.ring], n = r.length / 2; const A = f.pts[0]; const e = edgeOf(f.ring, f.edge); const wi = wallIdx(f.ring, f.edge);
    const U = (p: V3) => (p[0] - A.x) * e.dx + (p[2] - A.z) * e.dz;
    if (f.w === 0) { // vertical gable
      const pts: V3[] = f.pts.map((p) => [p.x, Y(p.t), p.z]); const w = b.walls[wi]; const tris = faceTris(f);
      for (let i = 0; i < tris.length; i += 3) { let a = pts[tris[i]], c = pts[tris[i + 1]], d = pts[tris[i + 2]]; // outward winding
        const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx; if (nx * w.f.nx + nz * w.f.nz < 0) { const t = c; c = d; d = t; }
        const uv = (p: V3): [number, number] => [w.f.len - U(p), p[1] - top + b.H]; const q0 = uv(a), q1 = uv(c), q2 = uv(d); sink.tri(a, c, d, wm, [...q0, ...q1, ...q2] as any); }
      continue;
    }
    let pts: RoofNode[] = f.pts; let cor: [V3, V3] | null = null;
    if (eave > 0) {
      const pe = edgeOf(f.ring, (f.edge - 1 + n) % n), ne = edgeOf(f.ring, (f.edge + 1) % n); const o = eave;
      const corner = (q: ReturnType<typeof edgeOf>, oq: number, v: RoofNode): V3 => { const det = e.nx * q.nz - e.nz * q.nx; let x: number, z: number; if (Math.abs(det) < 0.05) { x = v.x - e.nx * o; z = v.z - e.nz * o; } else { const c0 = e.c - o, c1 = q.c - oq; x = (c0 * q.nz - e.nz * c1) / det; z = (e.nx * c1 - c0 * q.nx) / det; const d = Math.hypot(x - v.x, z - v.z); if (d > o * 3) { x = v.x + ((x - v.x) / d) * o * 3; z = v.z + ((z - v.z) / d) * o * 3; } } return [x, top - o * slope, z]; };
      const ca = corner(pe, outBy(pe, wallIdx(f.ring, (f.edge - 1 + n) % n)), f.pts[0]), cb = corner(ne, outBy(ne, wallIdx(f.ring, (f.edge + 1) % n)), f.pts[1]); cor = [ca, cb];
      info.eaves.push({ a: ca, b: cb, wa: [f.pts[0].x, top, f.pts[0].z], wb: [f.pts[1].x, top, f.pts[1].z], edge: wi });
      sinkEave(sink, ca, cb, [f.pts[0].x, top, f.pts[0].z], [f.pts[1].x, top, f.pts[1].z], m, U, eave);
      // rake overhang beyond a free gable: extend the slope sideways
      for (const [q, idx, at] of [[pe, wallIdx(f.ring, (f.edge - 1 + n) % n), 0], [ne, wallIdx(f.ring, (f.edge + 1) % n), 1]] as const) if (q.g && b.walls[idx].nh < 0 && outBy(q, idx) > 0) {
        const g = b.walls[idx].f, ov = outBy(q, idx); const apex = at === 0 ? f.pts[f.pts.length - 1] : f.pts[2]; const c = at === 0 ? ca : cb; const ap: V3 = [apex.x, Y(apex.t), apex.z], ao: V3 = [apex.x + g.nx * ov, Y(apex.t), apex.z + g.nz * ov]; const base = f.pts[at]; const wb: V3 = [base.x, top, base.z];
        const low: V3 = [base.x - e.nx * eave, top - eave * slope, base.z - e.nz * eave]; for (const [p0, p1, p2] of [[low, c, ao], [low, ao, ap]] as V3[][]) up(sink, p0, p1, p2, m, U, (p) => (p[0] - A.x) * e.nx + (p[2] - A.z) * e.nz); void wb;
      }
    }
    void cor;
    const V = (p: V3) => ((p[0] - A.x) * e.nx + (p[2] - A.z) * e.nz) * Math.hypot(1, slope);
    if (!mansard) { const v3 = pts.map((p) => [p.x, Y(p.t), p.z] as V3); fan(sink, v3, faceTris(f), m, (p) => [U(p), V(p)]); }
    else for (const part of splitAt(pts, t1)) { const ff: RoofFace = { ...f, pts: part }; const v3 = part.map((p) => [p.x, Y(p.t), p.z] as V3); fan(sink, v3, triPoly(ff, e), m, (p) => [U(p), p[1] - top + V(p)]); }
    for (let i = 2; i + 1 < f.pts.length; i++) info.ridges.push([[f.pts[i].x, Y(f.pts[i].t), f.pts[i].z], [f.pts[i + 1].x, Y(f.pts[i + 1].t), f.pts[i + 1].z]]);
    if (f.pts.length > 2) info.ridges.push([[f.pts[1].x, Y(0), f.pts[1].z], [f.pts[2].x, Y(f.pts[2].t), f.pts[2].z]]);
  }
  return info;
}
function up(sink: RoofSink, a: V3, b: V3, c: V3, m: Mat, U: (p: V3) => number, V: (p: V3) => number) { const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) { const t = b; b = c; c = t; } sink.tri(a, b, c, m, [U(a), V(a), U(b), V(b), U(c), V(c)]); }
function sinkEave(sink: RoofSink, ca: V3, cb: V3, wa: V3, wb: V3, m: Mat, U: (p: V3) => number, eave: number) { up(sink, ca, cb, wb, m, U, (p) => (p === wb ? 0 : -eave)); up(sink, ca, wb, wa, m, U, (p) => (p === ca ? -eave : 0)); }
function splitAt(pts: RoofNode[], t: number): RoofNode[][] {
  const lo: RoofNode[] = [], hi: RoofNode[] = []; const n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (a.t <= t) lo.push(a); if (a.t >= t) hi.push(a); if ((a.t < t) !== (b.t < t) && a.t !== b.t) { const k = (t - a.t) / (b.t - a.t); const p = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, t }; lo.push(p); hi.push(p); } }
  return [lo, hi].filter((q) => q.length > 2);
}
function triPoly(f: RoofFace, e: { dx: number; dz: number }): number[] { const { tri } = triangulate(f.pts.flatMap((p) => [p.x * e.dx + p.z * e.dz, p.t])); return tri; }
export const shade = (c: RGB, k: number) => mixc([0, 0, 0], c, k);
