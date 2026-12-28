// Mason: a merged-geometry builder. Pick a material + colour, emit shapes in local metres, call build() -> one mesh per material.
// UVs are generated in metres (box/wall projection) and scaled to the texture at build(). AO is baked into vertex colour.
import * as THREE from 'three';
import earcut from 'earcut';
import type { GameContext } from '@/core/api';
import { landmarkMaterial } from './materials';
import type { Frame } from './frame';

export type V3 = [number, number, number];
export type V2 = [number, number];
export type ShadeFn = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;

class Bucket {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
}
export interface Placement { x?: number; y?: number; z?: number; ry?: number; rx?: number; rz?: number; s?: number; sx?: number; sy?: number; sz?: number }
export interface Opening {
  /** centre x, bottom y, width, total height */
  x: number; y: number; w: number; h: number;
  /** round-arched top (semicircle inside h) */
  arch?: boolean;
  /** segmental arch rise instead of a full semicircle */
  rise?: number;
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();

export class Mason {
  private buckets = new Map<string, Bucket>();
  private b!: Bucket;
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private flip = false;
  private stack: THREE.Matrix4[] = [];
  private r = 1; private g = 1; private bl = 1;
  private shades: ShadeFn[] = [];
  private under = 0.66;

  constructor(material = 'stone', color: THREE.ColorRepresentation = 0xe8dcc0) { this.mat(material, color); }

  // ── state
  mat(name: string, color?: THREE.ColorRepresentation): this {
    let b = this.buckets.get(name);
    if (!b) this.buckets.set(name, (b = new Bucket()));
    this.b = b;
    if (color !== undefined) this.color(color);
    return this;
  }
  /** `mul` brightens/darkens. */
  color(c: THREE.ColorRepresentation, mul = 1): this { const k = new THREE.Color(c); this.r = k.r * mul; this.g = k.g * mul; this.bl = k.b * mul; return this; }
  /** Run fn under a transform (nested). */
  at(t: Placement | THREE.Matrix4, fn: () => void): this {
    this.stack.push(this.m.clone());
    if (t instanceof THREE.Matrix4) this.m.multiply(t);
    else this.m.multiply(placement(t));
    this.sync();
    try { fn(); } finally { this.m.copy(this.stack.pop()!); this.sync(); }
    return this;
  }
  /** Extra AO / tint while fn runs; receives MASON-space position + normal, returns a brightness factor. */
  shade(f: ShadeFn, fn: () => void): this { this.shades.push(f); try { fn(); } finally { this.shades.pop(); } return this; }
  /** Darken toward the ground (contact AO): factor `min` at y0 rising to 1 at y0+h. */
  grounded(y0: number, h: number, min: number, fn: () => void): this {
    return this.shade((_x, y) => { const t = Math.min(1, Math.max(0, (y - y0) / h)); return min + (1 - min) * Math.sqrt(t); }, fn);
  }
  private sync() { this.nm.getNormalMatrix(this.m); this.flip = this.m.determinant() < 0; }

  // ── emission
  /** push one vertex; returns its index. u,v in metres. */
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u?: number, v?: number, mul = 1): number {
    const b = this.b, e = this.m.elements, k = this.nm.elements;
    const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    let NX = k[0] * nx + k[3] * ny + k[6] * nz, NY = k[1] * nx + k[4] * ny + k[7] * nz, NZ = k[2] * nx + k[5] * ny + k[8] * nz;
    const l = Math.hypot(NX, NY, NZ); if (l > 0) { NX /= l; NY /= l; NZ /= l; } else { NX = NZ = 0; NY = 1; }
    if (u === undefined || v === undefined) {
      if (Math.abs(NY) > 0.75) { u = X; v = Z; }
      else { const h = Math.hypot(NX, NZ) || 1; u = (X * NZ - Z * NX) / h; v = Y; }
    }
    let f = mul;
    if (NY < -0.3) f *= this.under;
    for (const s of this.shades) f *= s(X, Y, Z, NX, NY, NZ);
    b.p.push(X, Y, Z); b.n.push(NX, NY, NZ); b.uv.push(u, v); b.c.push(this.r * f, this.g * f, this.bl * f);
    return b.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { if (this.flip) this.b.i.push(a, c, b); else this.b.i.push(a, b, c); }
  /** Planar quad, counter-clockwise seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, mul: number | [number, number, number, number] = 1): this {
    // Newell normal: robust when two corners coincide
    const nx = (a[1] - c[1]) * (b[2] - d[2]) - (a[2] - c[2]) * (b[1] - d[1]);
    const ny = (a[2] - c[2]) * (b[0] - d[0]) - (a[0] - c[0]) * (b[2] - d[2]);
    const nz = (a[0] - c[0]) * (b[1] - d[1]) - (a[1] - c[1]) * (b[0] - d[0]);
    if (nx * nx + ny * ny + nz * nz < 1e-18) return this; // no area (repeated profile points): a zero normal turns into NaN sparkles
    const f = typeof mul === 'number' ? [mul, mul, mul, mul] : mul;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, undefined, undefined, f[0]); this.vert(b[0], b[1], b[2], nx, ny, nz, undefined, undefined, f[1]);
    this.vert(c[0], c[1], c[2], nx, ny, nz, undefined, undefined, f[2]); this.vert(d[0], d[1], d[2], nx, ny, nz, undefined, undefined, f[3]);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
    return this;
  }
  /** Any indexed THREE geometry under the current transform. */
  geometry(g: THREE.BufferGeometry): this {
    const p = g.attributes.position, n = g.attributes.normal, base = this.b.count;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    const ix = g.index;
    const cnt = ix ? ix.count : p.count;
    for (let i = 0; i < cnt; i += 3) this.tri(base + (ix ? ix.getX(i) : i), base + (ix ? ix.getX(i + 1) : i + 1), base + (ix ? ix.getX(i + 2) : i + 2));
    return this;
  }

  // ── solids
  /** Axis-aligned box between corners. skip: any of 't','b','n'(-z),'s'(+z),'w'(-x),'e'(+x) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = 'b'): this {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }
  /** Box by centre-x, base-y, centre-z and size, with an optional chamfer that catches light (always worth it on stone). */
  block(cx: number, y0: number, cz: number, w: number, h: number, d: number, bevel = 0, bottom = false): this {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h, b = Math.min(bevel, w / 2.01, d / 2.01, h / 2.01);
    if (b <= 0) return this.box(x0, y0, z0, x1, y1, z1, bottom ? '' : 'b');
    // chamfered vertical edges + top edge
    const ring: V2[] = [[x0 + b, z1], [x1 - b, z1], [x1, z1 - b], [x1, z0 + b], [x1 - b, z0], [x0 + b, z0], [x0, z0 + b], [x0, z1 - b]];
    const k: V2[] = [[x0 + b, z1 - b], [x1 - b, z1 - b], [x1 - b, z1 - b], [x1 - b, z0 + b], [x1 - b, z0 + b], [x0 + b, z0 + b], [x0 + b, z0 + b], [x0 + b, z1 - b]];
    for (let i = 0; i < 8; i++) {
      const p = ring[i], q = ring[(i + 1) % 8], P = k[i], Q = k[(i + 1) % 8];
      this.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1 - b, q[1]], [p[0], y1 - b, p[1]]);
      this.quad([p[0], y1 - b, p[1]], [q[0], y1 - b, q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]]);
    }
    this.quad([x0 + b, y1, z1 - b], [x1 - b, y1, z1 - b], [x1 - b, y1, z0 + b], [x0 + b, y1, z0 + b]);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }
  /** Extruded footprint (flat ring [x,z,…], any orientation). */
  prism(ring: ArrayLike<number>, y0: number, y1: number, o: { holes?: number[][]; top?: boolean; bottom?: boolean; sides?: boolean; topH?: (x: number, z: number) => number } = {}): this {
    const all = [Array.from(ring), ...(o.holes ?? []).map((h) => Array.from(h))];
    const H = o.topH ?? (() => y1);
    if (o.sides !== false) all.forEach((r, k) => {
      let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
      const ccw = (a > 0) === (k === 0); // positive area in (x,z) -> outward = (dz,-dx)
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length;
        const A = ccw ? [r[j], r[j + 1]] : [r[i], r[i + 1]], B = ccw ? [r[i], r[i + 1]] : [r[j], r[j + 1]];
        this.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], H(B[0], B[1]), B[1]], [A[0], H(A[0], A[1]), A[1]]);
      }
    });
    if (o.top !== false) this.cap(all, H, 1);
    if (o.bottom) this.cap(all, () => y0, -1);
    return this;
  }
  /** Horizontal polygon (ring + holes) facing up (dir 1) or down (-1). */
  cap(rings: number[][], y: number | ((x: number, z: number) => number), dir: 1 | -1 = 1): this {
    const flat: number[] = [], holes: number[] = [];
    rings.forEach((r, k) => { if (k) holes.push(flat.length / 2); flat.push(...r); });
    const base = this.b.count, H = typeof y === 'number' ? () => y : y;
    for (let i = 0; i < flat.length; i += 2) this.vert(flat[i], H(flat[i], flat[i + 1]), flat[i + 1], 0, dir, 0);
    const t = earcut(flat, holes);
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
      const area = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]);
      if ((area < 0) === (dir > 0)) this.tri(base + a, base + b, base + c); else this.tri(base + a, base + c, base + b);
    }
    return this;
  }
  /** Smooth surface through a grid of points: rows[j][i]. Faces outward when i runs counter-clockwise seen from above and j upward. */
  grid(rows: V3[][], o: { closed?: boolean; uLen?: number[]; mul?: (j: number, i: number) => number } = {}): this {
    const R = rows.length, C = rows[0].length, base = this.b.count, cols = o.closed ? C + 1 : C;
    const P = (j: number, i: number) => rows[j][o.closed ? ((i % C) + C) % C : Math.min(C - 1, Math.max(0, i))];
    const vl: number[] = [0];
    for (let j = 1; j < R; j++) { const a = rows[j - 1][0], b = rows[j][0]; vl.push(vl[j - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
    for (let j = 0; j < R; j++) {
      let u = 0;
      for (let i = 0; i < cols; i++) {
        const p = P(j, i), l = P(j, i - 1), r = P(j, i + 1), d = rows[Math.max(0, j - 1)][o.closed ? i % C : i], t = rows[Math.min(R - 1, j + 1)][o.closed ? i % C : i];
        if (i) { const q = P(j, i - 1); u += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
        const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2], bx = t[0] - d[0], by = t[1] - d[1], bz = t[2] - d[2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        if (Math.hypot(nx, ny, nz) < 1e-9) { nx = 0; ny = j === 0 ? -1 : 1; nz = 0; }
        this.vert(p[0], p[1], p[2], nx, ny, nz, u, vl[j], o.mul ? o.mul(j, i % C) : 1);
      }
    }
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = base + j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      this.tri(a, b, c); this.tri(a, c, d);
    }
    return this;
  }
  /** Turned form. profile = [radius, y] from bottom to top. Creases sharper than ~35° stay hard. */
  lathe(profile: V2[], segs = 24, o: { phi0?: number; phi1?: number; cx?: number; cz?: number; y?: number } = {}): this {
    const cx = o.cx ?? 0, cz = o.cz ?? 0, oy = o.y ?? 0, full = o.phi0 === undefined;
    const p0 = o.phi0 ?? 0, p1 = o.phi1 ?? Math.PI * 2;
    // segment normals (outward = (dy,-dr))
    const N: V2[] = [];
    for (let k = 0; k < profile.length - 1; k++) { const dr = profile[k + 1][0] - profile[k][0], dy = profile[k + 1][1] - profile[k][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    let vlen = 0;
    for (let k = 0; k < N.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const len = Math.hypot(r1 - r0, y1 - y0);
      if (len < 1e-6) continue;
      const mix = (a: V2 | undefined): V2 => (a && a[0] * N[k][0] + a[1] * N[k][1] > 0.8 ? [a[0] + N[k][0], a[1] + N[k][1]] : N[k]);
      const n0 = mix(N[k - 1]), n1 = mix(N[k + 1]);
      const base = this.b.count, rm = Math.max(r0, r1);
      for (let i = 0; i <= segs; i++) {
        const a = p0 + ((p1 - p0) * i) / segs, s = Math.sin(a), c = Math.cos(a);
        this.vert(cx + r0 * s, oy + y0, cz + r0 * c, n0[0] * s, n0[1], n0[0] * c, a * rm, vlen);
        this.vert(cx + r1 * s, oy + y1, cz + r1 * c, n1[0] * s, n1[1], n1[0] * c, a * rm, vlen + len);
      }
      for (let i = 0; i < segs; i++) {
        const a = base + i * 2;
        if (r0 > 1e-6) this.tri(a, a + 2, a + 3);
        if (r1 > 1e-6) this.tri(a, a + 3, a + 1);
      }
      vlen += len;
    }
    void full;
    return this;
  }
  /** Moulding: sweep profile [out, y][] (bottom -> top) along a horizontal path with mitred corners.
   *  Outward = (dz,-dx) for travel direction (dx,dz): walking toward -x puts the moulding on the +z (front) side.
   *  A closed ring with positive ringArea therefore gets an outward moulding. Set `flip` to use the other side. */
  sweep(profile: V2[], path: ArrayLike<number>, y: number, o: { closed?: boolean; flip?: boolean; caps?: boolean } = {}): this {
    let pts: V2[] = []; for (let i = 0; i < path.length; i += 2) pts.push([path[i], path[i + 1]]);
    if (o.flip) pts.reverse();
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-5);
    const n = pts.length, segN = o.closed ? n : n - 1;
    const nor: V2[] = [];
    for (let i = 0; i < segN; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; nor.push([dz / l, -dx / l]); }
    const miter = (i: number): V2 => {
      const a = o.closed ? nor[(i - 1 + segN) % segN] : nor[Math.max(0, i - 1)], b = o.closed ? nor[i % segN] : nor[Math.min(segN - 1, i)];
      const sx = a[0] + b[0], sz = a[1] + b[1], d = 1 + a[0] * b[0] + a[1] * b[1];
      return d < 0.15 ? b : [sx / d, sz / d];
    };
    for (let i = 0; i < segN; i++) {
      const A = pts[i], B = pts[(i + 1) % n], ma = miter(i), mb = miter(o.closed ? (i + 1) % n : i + 1);
      for (let k = 0; k < profile.length - 1; k++) {
        const [p0, y0] = profile[k], [p1, y1] = profile[k + 1];
        this.quad([B[0] + mb[0] * p0, y + y0, B[1] + mb[1] * p0], [A[0] + ma[0] * p0, y + y0, A[1] + ma[1] * p0],
          [A[0] + ma[0] * p1, y + y1, A[1] + ma[1] * p1], [B[0] + mb[0] * p1, y + y1, B[1] + mb[1] * p1]);
      }
    }
    if (!o.closed && o.caps !== false) for (const e of [0, 1]) {
      const p = e ? pts[n - 1] : pts[0], m = e ? nor[segN - 1] : nor[0], fl: number[] = [];
      const poly: V2[] = [...profile, [0, profile[profile.length - 1][1]], [0, profile[0][1]]];
      for (const q of poly) fl.push(q[0], q[1]);
      const t = earcut(fl), base = this.b.count, tx = e ? -m[1] : m[1], tz = e ? m[0] : -m[0];
      for (const q of poly) this.vert(p[0] + m[0] * q[0], y + q[1], p[1] + m[1] * q[0], tx, 0, tz);
      for (let i = 0; i < t.length; i += 3) {
        const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
        const ar = (fl[b * 2] - fl[a * 2]) * (fl[c * 2 + 1] - fl[a * 2 + 1]) - (fl[c * 2] - fl[a * 2]) * (fl[b * 2 + 1] - fl[a * 2 + 1]);
        // (out,up) x-product direction along the path is +m×up
        if ((ar > 0) === (e === 1)) this.tri(base + a, base + b, base + c); else this.tri(base + a, base + c, base + b);
      }
    }
    return this;
  }
  /** Round bar / limb / rail through points with per-point radius. */
  tube(pts: V3[], radius: number | number[], segs = 8, caps = true): this {
    const R = (i: number) => (typeof radius === 'number' ? radius : radius[Math.min(i, radius.length - 1)]);
    const up = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    const rows: V3[][] = [];
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)];
      t.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      if (prev) up.copy(prev); else up.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
      a.crossVectors(up, t).normalize(); b.crossVectors(t, a).normalize(); prev = b.clone();
      const row: V3[] = [];
      for (let k = 0; k < segs; k++) { const w = (k / segs) * Math.PI * 2, c = Math.cos(w) * R(i), s = Math.sin(w) * R(i); row.push([pts[i][0] + a.x * c + b.x * s, pts[i][1] + a.y * c + b.y * s, pts[i][2] + a.z * c + b.z * s]); }
      rows.push(row);
    }
    if (caps) { rows.unshift(rows[0].map(() => [...pts[0]] as V3)); rows.push(rows[0].map(() => [...pts[pts.length - 1]] as V3)); }
    return this.grid(rows, { closed: true });
  }
  /** Straight square bar between two points (cheap railings). */
  bar(a: V3, b: V3, w: number, h = w): this {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
    if (l < 1e-5) return this;
    const z = d.clone().divideScalar(l), x = new THREE.Vector3(Math.abs(z.y) > 0.99 ? 1 : 0, Math.abs(z.y) > 0.99 ? 0 : 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    return this.at(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a[0], a[1], a[2]), () => { this.box(-w / 2, -h / 2, 0, w / 2, h / 2, l, ''); });
  }
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, segs = 12, rings = 8): this {
    return this.at({ x: cx, y: cy, z: cz, sx: rx, sy: ry, sz: rz }, () => {
      const prof: V2[] = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; prof.push([Math.max(0, Math.cos(a)), Math.sin(a)]); }
      this.lathe(prof, segs);
    });
  }

  // ── walls with openings (local wall plane: x right, y up, facing +z at z)
  /** Wall panel with rectangular / arched openings and reveals of `depth`. */
  wall(x0: number, x1: number, y0: number, y1: number, z: number, openings: Opening[] = [], depth = 0.3): this {
    const fl: number[] = [x0, y0, x1, y0, x1, y1, x0, y1], holes: number[] = [];
    const outs = openings.map((o) => openingOutline(o));
    for (const o of outs) { holes.push(fl.length / 2); for (const p of o) fl.push(p[0], p[1]); }
    const t = earcut(fl, holes), base = this.b.count;
    for (let i = 0; i < fl.length; i += 2) this.vert(fl[i], fl[i + 1], z, 0, 0, 1);
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i], t[i + 1], t[i + 2]];
      const ar = (fl[b * 2] - fl[a * 2]) * (fl[c * 2 + 1] - fl[a * 2 + 1]) - (fl[c * 2] - fl[a * 2]) * (fl[b * 2 + 1] - fl[a * 2 + 1]);
      if (ar > 0) this.tri(base + a, base + b, base + c); else this.tri(base + a, base + c, base + b);
    }
    if (depth > 0) for (const o of outs) for (let i = 0; i < o.length; i++) {
      const p = o[i], q = o[(i + 1) % o.length]; // outline is ccw seen from +z; reveal faces inward
      this.quad([p[0], p[1], z], [q[0], q[1], z], [q[0], q[1], z - depth], [p[0], p[1], z - depth], [0.92, 0.92, 0.6, 0.6]);
    }
    return this;
  }

  // ── output
  get triangles() { let t = 0; for (const b of this.buckets.values()) t += b.i.length / 3; return t; }
  /** Raw geometry of one material bucket (for instancing). */
  bucketGeometry(name: string, repeat = 1): THREE.BufferGeometry | null {
    const b = this.buckets.get(name);
    if (!b || !b.i.length) return null;
    const g = new THREE.BufferGeometry();
    const uv = new Float32Array(b.uv.length); for (let i = 0; i < uv.length; i++) uv[i] = b.uv[i] / repeat;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.c), 3));
    g.setIndex(b.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.i), 1) : new THREE.BufferAttribute(new Uint16Array(b.i), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  /** One mesh per material. Pass a Frame to place it in the world. */
  build(ctx: GameContext, o: { frame?: Frame; name?: string; shadow?: boolean } = {}): THREE.Group {
    const grp = new THREE.Group(); grp.name = o.name ?? 'landmark-part';
    for (const name of this.buckets.keys()) {
      const { mat, repeat } = landmarkMaterial(ctx, name);
      const g = this.bucketGeometry(name, repeat);
      if (!g) continue;
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = `${grp.name}:${name}`;
      mesh.castShadow = o.shadow !== false && !mat.transparent; mesh.receiveShadow = o.shadow !== false;
      grp.add(mesh);
    }
    if (o.frame) { grp.matrix.copy(o.frame.matrix); grp.matrix.decompose(grp.position, grp.quaternion, grp.scale); }
    this.buckets.clear(); this.mat('stone');
    return grp;
  }
  /** Instanced version: this mason holds ONE item; matrices are in the parent's space. One InstancedMesh per material. */
  buildInstanced(ctx: GameContext, matrices: THREE.Matrix4[], o: { frame?: Frame; name?: string; shadow?: boolean } = {}): THREE.Group {
    const src = this.build(ctx, o);
    const grp = new THREE.Group(); grp.name = src.name; grp.position.copy(src.position); grp.quaternion.copy(src.quaternion);
    if (matrices.length) for (const c of src.children as THREE.Mesh[]) {
      const im = new THREE.InstancedMesh(c.geometry, c.material, matrices.length);
      matrices.forEach((m, i) => im.setMatrixAt(i, m));
      im.name = c.name; im.castShadow = c.castShadow; im.receiveShadow = c.receiveShadow; im.computeBoundingSphere();
      grp.add(im);
    }
    return grp;
  }
}

export function placement(t: Placement): THREE.Matrix4 {
  const s = t.s ?? 1;
  return new THREE.Matrix4().compose(_v.set(t.x ?? 0, t.y ?? 0, t.z ?? 0), _q.setFromEuler(_e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ')), _s.set(t.sx ?? s, t.sy ?? s, t.sz ?? s));
}
/** Outline of an opening, counter-clockwise seen from the front. */
export function openingOutline(o: Opening, grow = 0, segs = 12): V2[] {
  const w = o.w / 2 + grow, b = o.y - grow, top = o.y + o.h + grow;
  if (!o.arch && !o.rise) return [[o.x - w, b], [o.x + w, b], [o.x + w, top], [o.x - w, top]];
  const rise = o.rise ? o.rise : w, out: V2[] = [[o.x - w, b], [o.x + w, b]];
  const R = (w * w + rise * rise) / (2 * rise), cy = top - R, a0 = Math.asin(Math.min(1, w / R)) * (rise > w ? -1 : 1);
  for (let i = 0; i <= segs; i++) { const a = a0 - (2 * a0 * i) / segs; out.push([o.x + Math.sin(a) * R, cy + Math.cos(a) * R]); }
  return out;
}
/** Dispose every geometry (materials are shared and stay). */
export function disposeTree(o: THREE.Object3D | undefined) {
  o?.traverse((c: any) => { if (c.geometry) c.geometry.dispose(); if (c.isInstancedMesh) c.dispose(); });
}
/** Triangles / draw calls of an object, for reporting. */
export function stats(o: THREE.Object3D) {
  let tris = 0, calls = 0;
  o.traverse((c: any) => { if (c.isMesh) { calls++; tris += ((c.geometry.index?.count ?? c.geometry.attributes.position.count) / 3) * (c.isInstancedMesh ? c.count : 1); } });
  return { tris: Math.round(tris), calls };
}
