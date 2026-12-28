// Small procedural mesh builder used by all port landmarks: accumulate boxes / beams / trusses / lathes per material, then merge.
import * as THREE from 'three';

export type V3 = [number, number, number];
interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const colCache = new Map<number, [number, number, number]>();
function lin(hex: number): [number, number, number] {
  let c = colCache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; colCache.set(hex, c); }
  return c;
}

export class MB {
  bufs = new Map<string, Buf>();
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private cur!: Buf;
  private r = 1; private g = 1; private b = 1;
  constructor(key = 'paint') { this.mat(key); }

  mat(key: string, hex?: number, mul = 1): this {
    let b = this.bufs.get(key);
    if (!b) this.bufs.set(key, (b = { p: [], n: [], u: [], c: [], i: [] }));
    this.cur = b;
    if (hex !== undefined) this.color(hex, mul);
    return this;
  }
  color(hex: number, mul = 1): this { const c = lin(hex); this.r = c[0] * mul; this.g = c[1] * mul; this.b = c[2] * mul; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): this {
    this.stack.push(this.m.clone());
    const t = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    this.m.multiply(t);
    return this;
  }
  scale(x: number, y: number, z: number): this { this.m.scale(_a.set(x, y, z)); return this; }
  pop(): this { this.m = this.stack.pop()!; return this; }
  at(x: number, y: number, z: number, ry: number, fn: () => void): this { this.push(x, y, z, ry); fn(); return this.pop(); }
  matrix() { return this.m; }
  raw() { return this.cur; }
  /** transform a local point to builder space (for lights etc.) */
  pt(x: number, y: number, z: number): THREE.Vector3 { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, k = 1): number {
    const b = this.cur, e = this.m.elements;
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    let a = e[0] * nx + e[4] * ny + e[8] * nz, c = e[1] * nx + e[5] * ny + e[9] * nz, d = e[2] * nx + e[6] * ny + e[10] * nz;
    const l = Math.hypot(a, c, d) || 1; a /= l; c /= l; d /= l;
    b.n.push(a, c, d); b.u.push(u, v); b.c.push(this.r * k, this.g * k, this.b * k);
    return b.p.length / 3 - 1;
  }
  private tri(a: number, b: number, c: number) { this.cur.i.push(a, b, c); }

  /** quad a,b,c,d counter-clockwise seen from the front; uv in metres (u along ab, v along ad). ka = shade at a/b, kd = shade at c/d */
  quad(a: V3, b: V3, c: V3, d: V3, ka = 1, kd = ka, uv?: [number, number, number, number]): this {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const w = _a.length(), h = _b.length();
    _n.crossVectors(_a, _b);
    if (_n.lengthSq() < 1e-9) { _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _c.set(d[0] - b[0], d[1] - b[1], d[2] - b[2]); _n.crossVectors(_a, _c); if (_n.lengthSq() < 1e-14) _n.set(0, 1, 0); } // collapsed edge: use the diagonals
    _n.normalize();
    const n = _n, nx = n.x, ny = n.y, nz = n.z;
    const [u0, v0, u1, v1] = uv ?? [0, 0, w, h];
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, u0, v0, ka), i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, u1, v0, ka);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, u1, v1, kd), i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, u0, v1, kd);
    this.tri(i0, i1, i2); this.tri(i0, i2, i3);
    return this;
  }

  /** box centred on x,z standing on y. Options: bottom face, ao = shade multiplier at the bottom edge */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { bottom?: boolean; top?: boolean; ao?: number; sides?: boolean } = {}): this {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, k = o.ao ?? 1;
    if (o.sides !== false) {
      this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], k, 1);
      this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], k, 1);
      this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], k, 1);
      this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], k, 1);
    }
    if (o.top !== false) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (o.bottom) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 0.6);
    return this;
  }

  /** oriented square bar from a to b (w wide, h tall) */
  beam(a: V3, b: V3, w: number, h = w, caps = false): this {
    _z.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _z.length(); if (L < 1e-4) return this; _z.divideScalar(L);
    _x.set(0, 1, 0); if (Math.abs(_z.y) > 0.95) _x.set(1, 0, 0);
    _x.cross(_z).normalize(); _y.crossVectors(_z, _x);
    const hx = _x.clone().multiplyScalar(w / 2), hy = _y.clone().multiplyScalar(h / 2);
    const c = (p: V3, sx: number, sy: number): V3 => [p[0] + hx.x * sx + hy.x * sy, p[1] + hx.y * sx + hy.y * sy, p[2] + hx.z * sx + hy.z * sy];
    const S = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
    for (let i = 0; i < 4; i++) {
      const s = S[i], t = S[(i + 1) % 4];
      this.quad(c(b, s[0], s[1]), c(a, s[0], s[1]), c(a, t[0], t[1]), c(b, t[0], t[1]));
    }
    if (caps) { this.quad(c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)); this.quad(c(a, 1, -1), c(a, -1, -1), c(a, -1, 1), c(a, 1, 1)); }
    return this;
  }

  /** lattice girder with rectangular section from a to b; section w0×h0 at a, w1×h1 at b */
  truss(a: V3, b: V3, w0: number, h0: number, w1: number, h1: number, bays: number, chord: number, brace: number, tri = false): this {
    const za = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const xa = new THREE.Vector3(0, 1, 0); if (Math.abs(za.y) > 0.95) xa.set(1, 0, 0);
    xa.cross(za).normalize(); const ya = new THREE.Vector3().crossVectors(za, xa);
    const corners = tri ? [[-1, -1], [1, -1], [0, 1]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const P = (t: number, k: number): V3 => {
      const [sx, sy] = corners[k], w = (w0 + (w1 - w0) * t) / 2 * sx, h = (h0 + (h1 - h0) * t) / 2 * sy;
      return [a[0] + (b[0] - a[0]) * t + xa.x * w + ya.x * h, a[1] + (b[1] - a[1]) * t + xa.y * w + ya.y * h, a[2] + (b[2] - a[2]) * t + xa.z * w + ya.z * h];
    };
    const n = corners.length;
    for (let k = 0; k < n; k++) this.beam(P(0, k), P(1, k), chord);
    for (let i = 0; i < bays; i++) for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n, t0 = i / bays, t1 = (i + 1) / bays;
      if (i % 2) this.beam(P(t0, k), P(t1, k2), brace); else this.beam(P(t0, k2), P(t1, k), brace);
      if (i > 0 && !tri) this.beam(P(t0, k), P(t0, k2), brace);
    }
    return this;
  }

  /** cone frustum standing on y */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 12, o: { top?: boolean; bottom?: boolean; ao?: number; a0?: number; a1?: number } = {}): this {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, k = o.ao ?? 1;
    const base = this.cur.p.length / 3, sl = (r0 - r1) / (h || 1);
    for (let i = 0; i <= seg; i++) {
      const t = a0 + (a1 - a0) * i / seg, c = Math.cos(t), s = Math.sin(t), u = (a1 - a0) * i / seg * Math.max(r0, r1);
      this.vert(x + c * r0, y, z + s * r0, c, sl, s, u, 0, k); this.vert(x + c * r1, y + h, z + s * r1, c, sl, s, u, h);
    }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; this.tri(q, q + 1, q + 2); this.tri(q + 2, q + 1, q + 3); }
    if (o.top !== false && r1 > 0.001) this.disc(x, y + h, z, r1, seg, a0, a1);
    if (o.bottom) this.disc(x, y, z, r0, seg, a0, a1, true);
    return this;
  }
  disc(x: number, y: number, z: number, r: number, seg = 12, a0 = 0, a1 = Math.PI * 2, down = false): this {
    const ny = down ? -1 : 1, c0 = this.vert(x, y, z, 0, ny, 0, 0, 0), b = this.cur.p.length / 3;
    for (let i = 0; i <= seg; i++) { const t = a0 + (a1 - a0) * i / seg; this.vert(x + Math.cos(t) * r, y, z + Math.sin(t) * r, 0, ny, 0, Math.cos(t) * r, Math.sin(t) * r); }
    for (let i = 0; i < seg; i++) down ? this.tri(c0, b + i, b + i + 1) : this.tri(c0, b + i + 1, b + i);
    return this;
  }
  /** surface of revolution about the local Y axis. profile = [r,y] from bottom to top; smooth normals */
  lathe(x: number, z: number, prof: [number, number][], seg = 16, o: { a0?: number; a1?: number; inside?: boolean } = {}): this {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, n = prof.length, base = this.cur.p.length / 3, s0 = o.inside ? -1 : 1;
    let v = 0;
    for (let j = 0; j < n; j++) {
      const p = prof[Math.max(0, j - 1)], q = prof[Math.min(n - 1, j + 1)];
      const dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
      if (j) v += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      for (let i = 0; i <= seg; i++) {
        const t = a0 + (a1 - a0) * i / seg, c = Math.cos(t), s = Math.sin(t);
        this.vert(x + c * prof[j][0], prof[j][1], z + s * prof[j][0], c * dy / l * s0, -dr / l * s0, s * dy / l * s0, t * prof[j][0], v);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
      const q = base + j * (seg + 1) + i, r = q + seg + 1;
      if (o.inside) { this.tri(q, q + 1, r); this.tri(q + 1, r + 1, r); } else { this.tri(q, r, q + 1); this.tri(q + 1, r, r + 1); }
    }
    return this;
  }
  sphere(x: number, y: number, z: number, r: number, seg = 12, rings = 8, sy = 1): this {
    const p: [number, number][] = [];
    for (let j = 0; j <= rings; j++) { const t = -Math.PI / 2 + Math.PI * j / rings; p.push([Math.max(0, Math.cos(t) * r), y + Math.sin(t) * r * sy]); }
    return this.lathe(x, z, p, seg);
  }
  /** round tube through points */
  tube(pts: V3[], r: number, seg = 6, r1 = r): this {
    const n = pts.length; const rows: number[][] = [];
    for (let j = 0; j < n; j++) {
      const p = pts[Math.max(0, j - 1)], q = pts[Math.min(n - 1, j + 1)];
      const z = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      const x = new THREE.Vector3(0, 1, 0); if (Math.abs(z.y) > 0.95) x.set(1, 0, 0);
      x.cross(z).normalize(); const y = new THREE.Vector3().crossVectors(z, x), row: number[] = [], rr = r + (r1 - r) * j / (n - 1);
      for (let i = 0; i <= seg; i++) {
        const t = Math.PI * 2 * i / seg, c = Math.cos(t), s = Math.sin(t);
        const nx = x.x * c + y.x * s, ny = x.y * c + y.y * s, nz = x.z * c + y.z * s;
        row.push(this.vert(pts[j][0] + nx * rr, pts[j][1] + ny * rr, pts[j][2] + nz * rr, nx, ny, nz, t * rr, j));
      }
      rows.push(row);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1]; this.tri(a, b, c); this.tri(b, d, c); }
    return this;
  }

  /** vertical prism over a ring [x,z,...] (any orientation) */
  prism(ring: ArrayLike<number>, y0: number, y1: number, o: { top?: boolean; sides?: boolean; bottom?: boolean; ao?: number } = {}): this {
    const r = ccw(ring), n = r.length;
    if (o.sides !== false) {
      let u = 0;
      for (let i = 0; i < n; i += 2) {
        const j = (i + 2) % n, L = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]);
        this.quad([r[j], y0, r[j + 1]], [r[i], y0, r[i + 1]], [r[i], y1, r[i + 1]], [r[j], y1, r[j + 1]], o.ao ?? 1, 1, [u + L, 0, u, y1 - y0]);
        u += L;
      }
    }
    if (o.top !== false) this.poly(r, y1);
    if (o.bottom) this.poly(r, y0, true);
    return this;
  }
  /** flat polygon with optional holes, facing up (or down) */
  poly(ring: ArrayLike<number>, y: number | ((x: number, z: number) => number), down = false, holes: ArrayLike<number>[] = []): this {
    const Y = typeof y === 'number' ? () => y : y;
    const toV = (r: ArrayLike<number>) => { const v: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) v.push(new THREE.Vector2(r[i], r[i + 1])); return v; };
    const c = toV(ring), hs = holes.map(toV);
    if (!THREE.ShapeUtils.isClockWise(c)) c.reverse();
    for (const h of hs) if (THREE.ShapeUtils.isClockWise(h)) h.reverse();
    const f = THREE.ShapeUtils.triangulateShape(c, hs), all = [c, ...hs].flat(), b = this.cur.p.length / 3;
    for (const p of all) this.vert(p.x, Y(p.x, p.y), p.y, 0, down ? -1 : 1, 0, p.x, p.y);
    for (const t of f) {
      const [p, q, r] = t.map((k) => all[k]);
      const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); // >0 → clockwise seen from above (y up, z south) needs flip
      const up = area < 0; if (up !== down) this.tri(b + t[0], b + t[1], b + t[2]); else this.tri(b + t[0], b + t[2], b + t[1]);
    }
    return this;
  }
  /** skin between cross-sections, each a list of points of equal length. smooth along the sections, normals computed */
  loft(sections: V3[][], shade?: (i: number, j: number) => number, flip = false): this {
    const ns = sections.length, np = sections[0].length;
    const nor: THREE.Vector3[][] = sections.map((s) => s.map(() => new THREE.Vector3()));
    const V = (i: number, j: number) => new THREE.Vector3(...sections[i][j]);
    for (let i = 0; i < ns - 1; i++) for (let j = 0; j < np - 1; j++) {
      const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
      const n = b.clone().sub(a).cross(d.clone().sub(a)); if (flip) n.negate();
      if (n.lengthSq() < 1e-10) n.copy(c.clone().sub(b).cross(d.clone().sub(b))).multiplyScalar(flip ? -1 : 1);
      nor[i][j].add(n); nor[i + 1][j].add(n); nor[i][j + 1].add(n); nor[i + 1][j + 1].add(n);
    }
    const id = sections.map((s, i) => s.map((p, j) => { const n = nor[i][j]; return this.vert(p[0], p[1], p[2], n.x, n.y, n.z, i * 3, p[1], shade ? shade(i, j) : 1); }));
    for (let i = 0; i < ns - 1; i++) for (let j = 0; j < np - 1; j++) {
      const a = id[i][j], b = id[i + 1][j], c = id[i + 1][j + 1], d = id[i][j + 1];
      if (flip) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
    }
    return this;
  }

  /** railing along a polyline: posts + rails (n rails). y is a constant or a function of (x,z) */
  railing(pl: ArrayLike<number>, y: number | ((x: number, z: number) => number), h = 1.1, step = 2, rails = 3, t = 0.05): this {
    const Y = typeof y === 'number' ? () => y : y;
    for (let i = 2; i < pl.length; i += 2) {
      const ax = pl[i - 2], az = pl[i - 1], bx = pl[i], bz = pl[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step));
      for (let k = 0; k <= n; k++) { const q = k / n, x = ax + (bx - ax) * q, z = az + (bz - az) * q, yy = Y(x, z); this.beam([x, yy, z], [x, yy + h, z], t * 1.2); }
      const ya = Y(ax, az), yb = Y(bx, bz);
      for (let r = 0; r < rails; r++) { const hh = h * (1 - r / rails); this.beam([ax, ya + hh, az], [bx, yb + hh, bz], r ? t * 0.7 : t * 1.4); }
    }
    return this;
  }

  get tris() { let n = 0; for (const b of this.bufs.values()) n += b.i.length / 3; return n; }

  geometry(key: string, uvScale = 1): THREE.BufferGeometry | null {
    const b = this.bufs.get(key); if (!b || !b.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    const n = new Int8Array(b.n.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(b.n[i] * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvScale === 1 ? b.u : b.u.map((v) => v * uvScale), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    g.setIndex(b.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export function ccw(r: ArrayLike<number>): number[] {
  let a = 0; const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  const o = Array.from(r);
  if (a < 0) { for (let i = 0, j = n - 2; i < j; i += 2, j -= 2) { const x = o[i], z = o[i + 1]; o[i] = o[j]; o[i + 1] = o[j + 1]; o[j] = x; o[j + 1] = z; } }
  return o;
}
/** inset (positive) / outset (negative) a ring by d metres (mitred) */
export function inset(ring: ArrayLike<number>, d: number): number[] {
  const r = ccw(ring), n = r.length / 2, o: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n, q = (i + 1) % n;
    let ax = r[i * 2] - r[p * 2], az = r[i * 2 + 1] - r[p * 2 + 1], bx = r[q * 2] - r[i * 2], bz = r[q * 2 + 1] - r[i * 2 + 1];
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
    const n1x = -az, n1z = ax, n2x = -bz, n2z = bx; let mx = n1x + n2x, mz = n1z + n2z; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    const k = d / Math.max(0.35, mx * n1x + mz * n1z);
    o.push(r[i * 2] + mx * k, r[i * 2 + 1] + mz * k);
  }
  return o;
}
