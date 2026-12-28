// Tiny SDF sculptor: smooth-blended primitives -> surface nets -> meshopt simplify -> baked normals + AO.
import { MeshoptSimplifier } from 'meshoptimizer';

export type V3 = [number, number, number];
export const v = (x: number, y: number, z: number): V3 => [x, y, z];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

type F = (x: number, y: number, z: number) => number;
interface Prim { f: F; k: number; c: V3; r: number; op: 'u' | 's' }

export class Sculpt {
  prims: Prim[] = [];
  /** current transform: rotY, then scale, then translate */
  private T = { o: [0, 0, 0] as V3, ry: 0, s: 1, mx: 1 };
  at(o: V3, ry = 0, s = 1, mirrorX = false, fn?: () => void) {
    const old = this.T; const p = this.fwd(o);
    this.T = { o: p, ry: old.mx * ry + old.ry, s: s * old.s, mx: old.mx * (mirrorX ? -1 : 1) };
    if (fn) { fn(); this.T = old; }
    return this;
  }
  private fwd(p: V3): V3 {
    const t = this.T, x = p[0] * t.mx, c = Math.cos(t.ry), s = Math.sin(t.ry);
    return [t.o[0] + t.s * (x * c + p[2] * s), t.o[1] + t.s * p[1], t.o[2] + t.s * (-x * s + p[2] * c)];
  }
  push(f: F, c: V3, r: number, k = 0.02, op: 'u' | 's' = 'u') {
    const t = this.T, co = Math.cos(t.ry), si = Math.sin(t.ry), { o, s, mx } = t;
    const g: F = (x, y, z) => { const dx = (x - o[0]) / s, dy = (y - o[1]) / s, dz = (z - o[2]) / s; return s * f((dx * co - dz * si) * mx, dy, dx * si + dz * co); };
    this.prims.push({ f: g, k: k * s, c: this.fwd(c), r: r * s, op });
  }
  /** round cone */
  cap(a: V3, b: V3, ra: number, rb = ra, k = 0.025) {
    const ba = sub(b, a), l2 = dot(ba, ba) || 1e-9;
    this.push((x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      let h = (px * ba[0] + py * ba[1] + pz * ba[2]) / l2; h = h < 0 ? 0 : h > 1 ? 1 : h;
      return Math.hypot(px - ba[0] * h, py - ba[1] * h, pz - ba[2] * h) - (ra + (rb - ra) * h);
    }, mix(a, b, 0.5), Math.sqrt(l2) / 2 + Math.max(ra, rb), k);
    return this;
  }
  /** chain of round cones */
  tube(pts: V3[], r: number | number[], k = 0.02) {
    for (let i = 0; i + 1 < pts.length; i++) this.cap(pts[i], pts[i + 1], Array.isArray(r) ? r[i] : r, Array.isArray(r) ? r[i + 1] : r, k);
    return this;
  }
  /** ellipsoid with optional axis frame (ax = direction of the first radius) */
  ell(c: V3, r: V3, k = 0.025, up?: V3, fwdv?: V3, op: 'u' | 's' = 'u') {
    const Y = norm(up ?? [0, 1, 0]); let X = norm(cross(Y, fwdv ?? [0, 0, 1])); if (len(cross(Y, fwdv ?? [0, 0, 1])) < 1e-4) X = [1, 0, 0]; const Z = cross(X, Y);
    this.push((x, y, z) => {
      const p: V3 = [x - c[0], y - c[1], z - c[2]];
      const a = dot(p, X), b = dot(p, Y), d = dot(p, Z);
      const k0 = Math.hypot(a / r[0], b / r[1], d / r[2]), k1 = Math.hypot(a / (r[0] * r[0]), b / (r[1] * r[1]), d / (r[2] * r[2]));
      return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    }, c, Math.max(...r), k, op);
    return this;
  }
  box(c: V3, h: V3, round = 0.02, k = 0.01, ry = 0, op: 'u' | 's' = 'u') {
    const co = Math.cos(ry), si = Math.sin(ry);
    this.push((x, y, z) => {
      const dx = x - c[0], dz = z - c[2];
      const qx = Math.abs(dx * co - dz * si) - h[0] + round, qy = Math.abs(y - c[1]) - h[1] + round, qz = Math.abs(dx * si + dz * co) - h[2] + round;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
    }, c, Math.hypot(...h), k, op);
    return this;
  }
  torus(c: V3, R: number, r: number, axis: V3 = [0, 1, 0], k = 0.01) {
    const A = norm(axis);
    this.push((x, y, z) => { const p: V3 = [x - c[0], y - c[1], z - c[2]]; const h = dot(p, A); const q = Math.sqrt(Math.max(0, dot(p, p) - h * h)) - R; return Math.hypot(q, h) - r; }, c, R + r, k);
    return this;
  }
  disc(c: V3, R: number, h: number, axis: V3 = [0, 1, 0], round = 0.01, k = 0.01) {
    const A = norm(axis);
    this.push((x, y, z) => { const p: V3 = [x - c[0], y - c[1], z - c[2]]; const u = dot(p, A); const q = Math.sqrt(Math.max(0, dot(p, p) - u * u)) - R + round, w = Math.abs(u) - h + round; return Math.hypot(Math.max(q, 0), Math.max(w, 0)) + Math.min(Math.max(q, w), 0) - round; }, c, Math.hypot(R, h), k);
    return this;
  }
  /** pleated cloth tube along a->b, elliptical (rx,rz at both ends), folds deepen toward b */
  cloth(a: V3, b: V3, ra: [number, number], rb: [number, number], folds = 9, amp = 0.03, k = 0.03, phase = 0, side: V3 = [1, 0, 0]) {
    const ax = sub(b, a), L = len(ax), Y = mul(ax, 1 / L); let Z = norm(cross(side, Y)); const X = cross(Y, Z); if (Z[2] < 0) Z = mul(Z, -1);
    this.push((x, y, z) => {
      const p: V3 = [x - a[0], y - a[1], z - a[2]];
      const t0 = dot(p, Y) / L, t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
      const u = dot(p, X), w = dot(p, Z), th = Math.atan2(w, u);
      const rx = ra[0] + (rb[0] - ra[0]) * t, rz = ra[1] + (rb[1] - ra[1]) * t;
      const fold = Math.sin(folds * th + phase + 0.9 * Math.sin(2 * th + phase) + 1.1 * t * Math.sin(th + phase));
      const sharp = fold > 0 ? Math.pow(fold, 0.7) : -Math.pow(-fold, 1.4);
      const A = amp * (0.25 + 0.75 * t);
      const er = 1 / Math.hypot(Math.cos(th) / rx, Math.sin(th) / rz);
      const q = Math.hypot(u, w) - er - A * sharp, h = (Math.abs(t0 - 0.5) - 0.5) * L;
      return 0.62 * (h > 0 ? Math.hypot(Math.max(q, 0), h) : Math.max(q, h));
    }, mix(a, b, 0.5), L / 2 + Math.max(...ra, ...rb) + amp, k);
    return this;
  }
  /** ribbon of cloth following points: flattened, rippled */
  scarf(pts: V3[], w: number, th = 0.018, normalV: V3 = [0, 0, 1], ripples = 5, amp = 0.02, k = 0.02) {
    const N = pts.length - 1;
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1], d = sub(b, a), L = len(d), T = mul(d, 1 / L); const B = norm(cross(T, normalV)); const M = cross(B, T);
      this.push((x, y, z) => {
        const p: V3 = [x - a[0], y - a[1], z - a[2]]; const s = dot(p, T), u = dot(p, B), sg = s / L + i, wv = (u / w) * ripples * 0.55, m = dot(p, M) + amp * 1.5 * Math.sin(wv + 1.7 * Math.sin(sg * 1.1 + u * 5) + 0.6 * Math.sin(wv * 1.9 + sg * 2.3));
        const qs = Math.abs(s - L / 2) - L / 2 - 0.015, qu = Math.abs(u) - w * (0.72 + 0.28 * Math.cos((sg / N - 0.4) * 3.0) + 0.05 * Math.sin(sg * 5 + i)), qm = Math.abs(m) - th;
        return 0.55 * (Math.hypot(Math.max(qs, 0), Math.max(qu, 0), Math.max(qm, 0)) + Math.min(Math.max(qs, qu, qm), 0) - 0.008);
      }, mix(a, b, 0.5), L / 2 + w + amp + th, k);
    }
    return this;
  }
  eval(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const p of this.prims) {
      const lb = Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.r;
      if (p.op === 'u') {
        if (lb > d + p.k) continue;
        const e = p.f(x, y, z), k = p.k * 2; const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25;
      } else { if (lb > p.k + 0.02 && lb > -d) continue; const e = -p.f(x, y, z), k = p.k * 2 + 1e-6; const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.max(d, e) + h * h * k * 0.25; }
    }
    return d;
  }
  bounds() {
    const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (const p of this.prims) if (p.op === 'u') for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.c[i] - p.r); hi[i] = Math.max(hi[i], p.c[i] + p.r); }
    return { lo, hi };
  }
  async mesh(cell: number, targetTris: number, aoScale = 0.25, floor?: number): Promise<Mesh> {
    await MeshoptSimplifier.ready;
    const { lo, hi } = this.bounds();
    const m = cell * 2, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i] + 2 * m) / cell) + 1), o = lo.map((q) => q - m);
    const [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    // coarse-to-fine: evaluate on 4x blocks first
    const B = 4, diag = B * cell * 0.9;
    g.fill(1);
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const c = this.eval(o[0] + (i + B / 2) * cell, o[1] + (j + B / 2) * cell, o[2] + (k + B / 2) * cell);
      const far = Math.abs(c) > diag * 1.9;
      for (let c2 = k; c2 < Math.min(k + B, nz); c2++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++)
        g[id(a, b, c2)] = far ? c : this.eval(o[0] + a * cell, o[1] + b * cell, o[2] + c2 * cell);
    }
    if (floor !== undefined) for (let j = 0; j < ny; j++) { const y = o[1] + j * cell; if (y < floor + cell) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) g[id(i, j, k)] = Math.max(g[id(i, j, k)], floor - y); }
    const vi = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], I: number[] = [];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let sx = 0, sy = 0, sz = 0, c = 0;
      const e = (a: number, b: number, d: number, a2: number, b2: number, d2: number) => {
        const p = g[id(i + a, j + b, k + d)], q = g[id(i + a2, j + b2, k + d2)];
        if (p < 0 !== q < 0) { const t = p / (p - q); sx += a + (a2 - a) * t; sy += b + (b2 - b) * t; sz += d + (d2 - d) * t; c++; }
      };
      e(0, 0, 0, 1, 0, 0); e(0, 1, 0, 1, 1, 0); e(0, 0, 1, 1, 0, 1); e(0, 1, 1, 1, 1, 1);
      e(0, 0, 0, 0, 1, 0); e(1, 0, 0, 1, 1, 0); e(0, 0, 1, 0, 1, 1); e(1, 0, 1, 1, 1, 1);
      e(0, 0, 0, 0, 0, 1); e(1, 0, 0, 1, 0, 1); e(0, 1, 0, 0, 1, 1); e(1, 1, 0, 1, 1, 1);
      if (c) { vi[id(i, j, k)] = P.length / 3; P.push(o[0] + (i + sx / c) * cell, o[1] + (j + sy / c) * cell, o[2] + (k + sz / c) * cell); }
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = g[id(i, j, k)] < 0;
      if (s !== g[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
      if (s !== g[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s);
      if (s !== g[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
    }
    const [idx] = MeshoptSimplifier.simplify(new Uint32Array(I), new Float32Array(P), 3, targetTris * 3, 0.05, []);
    const map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], ao: number[] = [], ind: number[] = [];
    const h = cell * 0.8;
    for (const q of idx) {
      let w = map.get(q);
      if (w === undefined) {
        w = pos.length / 3; map.set(q, w);
        const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2]; pos.push(x, y, z);
        const N = norm([this.eval(x + h, y, z) - this.eval(x - h, y, z), this.eval(x, y + h, z) - this.eval(x, y - h, z), this.eval(x, y, z + h) - this.eval(x, y, z - h)]);
        nor.push(...N);
        let occ = 0, tw = 0;
        for (const [f, wt] of [[0.12, 1], [0.35, 0.8], [0.8, 0.6]] as const) { const s = aoScale * f; const dd = this.eval(x + N[0] * s, y + N[1] * s, z + N[2] * s); occ += wt * Math.max(0, 1 - Math.max(0, dd) / s); tw += wt; }
        ao.push(Math.max(0.35, 1 - 0.85 * (occ / tw)) * (0.9 + 0.1 * Math.max(-1, N[1])));
      }
      ind.push(w);
    }
    return { pos, nor, ao, ind };
  }
}
export interface Mesh { pos: number[]; nor: number[]; ao: number[]; ind: number[] }
