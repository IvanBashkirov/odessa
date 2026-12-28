// Merged-geometry builder used by the Privoz / station-quarter landmarks.
// Everything is authored in metres; triangles are bucketed by material key; UVs are planar, in metres, from the
// local position (divided by the texture's repeatMeters when the mesh is made), colours are linear vertex colours.
import * as THREE from 'three';

export type V2 = [number, number];
export type Col = number | [number, number, number];
const cache = new Map<number, [number, number, number]>();
export function lin(c: Col, k = 1): [number, number, number] {
  if (typeof c !== 'number') return k === 1 ? c : [c[0] * k, c[1] * k, c[2] * k];
  let v = cache.get(c);
  if (!v) { const t = new THREE.Color(c); cache.set(c, (v = [t.r, t.g, t.b])); }
  return k === 1 ? v : [v[0] * k, v[1] * k, v[2] * k];
}
export function mixc(a: Col, b: Col, t: number): [number, number, number] {
  const p = lin(a), q = lin(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
}

export interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; g: number[]; i: number[] }
const v = new THREE.Vector3(), nn = new THREE.Vector3();
const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

export interface Open { x: number; y: number; w: number; h: number; arch?: boolean; seg?: number }

export class Builder {
  bufs = new Map<string, Buf>();
  m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private stack: THREE.Matrix4[] = [];
  /** 0 = far massing, 1 = full detail */
  detail = 1;
  /** written into the per-vertex gloss attribute */
  gloss = 0;

  buf(mat: string): Buf {
    let b = this.bufs.get(mat);
    if (!b) this.bufs.set(mat, (b = { p: [], n: [], u: [], c: [], g: [], i: [] }));
    return b;
  }
  get tris() { let t = 0; for (const b of this.bufs.values()) t += b.i.length / 3; return t; }

  push(m: THREE.Matrix4) { this.stack.push(this.m.clone()); this.m.multiply(m); this.nm.getNormalMatrix(this.m); }
  pop() { this.m.copy(this.stack.pop()!); this.nm.getNormalMatrix(this.m); }
  at(x: number, y: number, z: number, ry: number, fn: () => void, s = 1) {
    this.push(new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z)); fn(); this.pop();
  }
  atE(x: number, y: number, z: number, rx: number, ry: number, rz: number, fn: () => void, sx = 1, sy = 1, sz = 1) {
    this.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
    fn(); this.pop();
  }
  /** Frame of a wall whose outer side is to the right of A→B (footprint rings with positive signed area in x,z).
   *  x runs 0..L to the right for someone facing the wall, y up from y0, z = out of the wall. */
  onWall(a: V2, b: V2, y0: number, fn: (L: number) => void) {
    const L = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const rx = (a[0] - b[0]) / L, rz = (a[1] - b[1]) / L;
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(rx, 0, rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-rz, 0, rx)).setPosition(b[0], y0, b[1]);
    this.push(m); fn(L); this.pop();
  }

  /** onWall whose body may yield: the frame stays set while the generator is parked (one generator per builder at a time) */
  *onWallG(a: V2, b: V2, y0: number, fn: (L: number) => Generator<void, void>): Generator<void, void> {
    const L = Math.hypot(a[0] - b[0], a[1] - b[1]), rx = (a[0] - b[0]) / L, rz = (a[1] - b[1]) / L;
    this.push(new THREE.Matrix4().makeBasis(new THREE.Vector3(rx, 0, rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-rz, 0, rx)).setPosition(b[0], y0, b[1])); yield* fn(L); this.pop();
  }

  vert(b: Buf, x: number, y: number, z: number, nx: number, ny: number, nz: number, c: [number, number, number], uu?: number, vv?: number): number {
    v.set(x, y, z).applyMatrix4(this.m); nn.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    const id = b.p.length / 3;
    b.p.push(v.x, v.y, v.z); b.n.push(nn.x, nn.y, nn.z);
    if (uu === undefined) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay > ax && ay > az) { uu = x; vv = z; } else if (ax > az) { uu = z; vv = y; } else { uu = x; vv = y; }
    }
    b.u.push(uu, vv!); b.c.push(c[0], c[1], c[2]); b.g.push(this.gloss);
    return id;
  }

  /** a,b,c,d counter-clockwise seen from the front. */
  quad(mat: string, col: Col, a: number[], b: number[], c: number[], d: number[], uv?: number[], cTop?: Col) {
    const B = this.buf(mat);
    e1.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); e2.set(d[0] - b[0], d[1] - b[1], d[2] - b[2]); e1.cross(e2).normalize();
    const [nx, ny, nz] = [e1.x, e1.y, e1.z]; const k = lin(col), kt = cTop === undefined ? k : lin(cTop);
    const i0 = this.vert(B, a[0], a[1], a[2], nx, ny, nz, k, uv?.[0], uv?.[1]);
    this.vert(B, b[0], b[1], b[2], nx, ny, nz, k, uv?.[2], uv?.[3]);
    this.vert(B, c[0], c[1], c[2], nx, ny, nz, kt, uv?.[4], uv?.[5]);
    this.vert(B, d[0], d[1], d[2], nx, ny, nz, kt, uv?.[6], uv?.[7]);
    B.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  tri(mat: string, col: Col, a: number[], b: number[], c: number[]) {
    const B = this.buf(mat);
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); e1.cross(e2).normalize();
    const [nx, ny, nz] = [e1.x, e1.y, e1.z]; const k = lin(col);
    const i0 = this.vert(B, a[0], a[1], a[2], nx, ny, nz, k); this.vert(B, b[0], b[1], b[2], nx, ny, nz, k); this.vert(B, c[0], c[1], c[2], nx, ny, nz, k);
    B.i.push(i0, i0 + 1, i0 + 2);
  }
  /** Box centred on x,z standing on y0. `skip`: any of 'b' bottom,'t' top,'k' back(-z),'f' front,'l','r'. shade darkens the bottom. */
  box(mat: string, col: Col, x: number, y0: number, z: number, sx: number, sy: number, sz: number, skip = 'b', shade = 1) {
    const X0 = x - sx / 2, X1 = x + sx / 2, Z0 = z - sz / 2, Z1 = z + sz / 2, Y1 = y0 + sy;
    const lo = shade === 1 ? col : lin(col, shade);
    if (!skip.includes('f')) this.quad(mat, lo, [X0, y0, Z1], [X1, y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], undefined, col);
    if (!skip.includes('k')) this.quad(mat, lo, [X1, y0, Z0], [X0, y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], undefined, col);
    if (!skip.includes('r')) this.quad(mat, lo, [X1, y0, Z1], [X1, y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], undefined, col);
    if (!skip.includes('l')) this.quad(mat, lo, [X0, y0, Z0], [X0, y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], undefined, col);
    if (!skip.includes('t')) this.quad(mat, col, [X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0]);
    if (!skip.includes('b')) this.quad(mat, lo, [X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1]);
  }
  /** Surface of revolution, profile = [r, y][] bottom → top. ribs>0 adds raised meridian ribs. */
  lathe(mat: string, col: Col, x: number, y: number, z: number, prof: V2[], seg = 16, opts: { a0?: number; a1?: number; ribs?: number; ribH?: number; ribCol?: Col; cols?: Col[] } = {}) {
    const B = this.buf(mat); const a0 = opts.a0 ?? 0, a1 = opts.a1 ?? Math.PI * 2;
    const base = B.p.length / 3; const n = prof.length;
    const ns: V2[] = prof.map((_, i) => {
      const p = prof[Math.max(0, i - 1)], q = prof[Math.min(n - 1, i + 1)];
      const dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l];
    });
    for (let s = 0; s <= seg; s++) {
      const a = a0 + (a1 - a0) * s / seg, ca = Math.cos(a), sa = Math.sin(a);
      const rib = opts.ribs ? (s % Math.round(seg / opts.ribs) === 0 ? 1 : 0) : 0;
      for (let i = 0; i < n; i++) {
        const r = prof[i][0] + rib * (opts.ribH ?? 0) * Math.min(1, prof[i][0]);
        const c = opts.cols ? lin(opts.cols[i]) : rib && opts.ribCol !== undefined ? lin(opts.ribCol) : lin(col);
        this.vert(B, x + r * ca, y + prof[i][1], z + r * sa, ns[i][0] * ca, ns[i][1], ns[i][0] * sa, c, a * Math.max(prof[0][0], prof[i][0]), prof[i][1]);
      }
    }
    for (let s = 0; s < seg; s++) for (let i = 0; i < n - 1; i++) {
      const p = base + s * n + i, q = p + n;
      if (prof[i][0] > 1e-5) B.i.push(p, p + 1, q);
      if (prof[i + 1][0] > 1e-5) B.i.push(p + 1, q + 1, q);
    }
  }
  cyl(mat: string, col: Col, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 10, cap = true) {
    this.lathe(mat, col, x, y, z, [[r0, 0], [r1, h]], seg);
    if (cap) { const r: number[] = []; for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; r.push(x + Math.cos(a) * r1, z + Math.sin(a) * r1); } this.poly(mat, col, r, y + h); }
  }
  /** thin bar between two points (square section) */
  bar(mat: string, col: Col, a: number[], b: number[], t: number, t2 = t) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = d.length(); if (L < 1e-4) return; d.divideScalar(L);
    const up = Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(up, d).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    this.push(new THREE.Matrix4().makeBasis(x, y, d).setPosition(a[0], a[1], a[2]));
    const h = t / 2, k = t2 / 2;
    this.quad(mat, col, [h, -k, L], [h, -k, 0], [h, k, 0], [h, k, L]);
    this.quad(mat, col, [-h, -k, 0], [-h, -k, L], [-h, k, L], [-h, k, 0]);
    this.quad(mat, col, [-h, k, L], [h, k, L], [h, k, 0], [-h, k, 0]);
    this.quad(mat, col, [-h, -k, 0], [h, -k, 0], [h, -k, L], [-h, -k, L]);
    this.pop();
  }
  /** flat polygon facing up (or down) */
  poly(mat: string, col: Col, ring: ArrayLike<number>, y: number | ((x: number, z: number) => number), down = false) {
    const c: THREE.Vector2[] = []; for (let i = 0; i < ring.length; i += 2) c.push(new THREE.Vector2(ring[i], ring[i + 1]));
    const t = THREE.ShapeUtils.triangulateShape(c, []); const B = this.buf(mat); const k = lin(col); const b0 = B.p.length / 3;
    for (const p of c) this.vert(B, p.x, typeof y === 'number' ? y : y(p.x, p.y), p.y, 0, down ? -1 : 1, 0, k);
    for (const [a, b, d] of t) {
      const area = (c[b].x - c[a].x) * (c[d].y - c[a].y) - (c[b].y - c[a].y) * (c[d].x - c[a].x);
      if (area < 0 !== down) B.i.push(b0 + a, b0 + b, b0 + d); else B.i.push(b0 + a, b0 + d, b0 + b);
    }
  }
  /** vertical polygon in the XY plane (front = +z) */
  polyXY(mat: string, col: Col, pts: V2[], z: number, holes: V2[][] = []) {
    const c = pts.map((p) => new THREE.Vector2(p[0], p[1])), hs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const t = THREE.ShapeUtils.triangulateShape(c, hs); const all = [c, ...hs].flat(); const B = this.buf(mat); const k = lin(col); const b0 = B.p.length / 3;
    for (const p of all) this.vert(B, p.x, p.y, z, 0, 0, 1, k);
    for (const [a, b, d] of t) {
      const area = (all[b].x - all[a].x) * (all[d].y - all[a].y) - (all[b].y - all[a].y) * (all[d].x - all[a].x);
      if (area > 0) B.i.push(b0 + a, b0 + b, b0 + d); else B.i.push(b0 + a, b0 + d, b0 + b);
    }
  }
  /** XY outline extruded from z0 to z1 (z1 = front). Outline counter-clockwise. */
  extrudeXY(mat: string, col: Col, pts: V2[], z0: number, z1: number, back = false) {
    this.polyXY(mat, col, pts, z1);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.quad(mat, col, [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }
    if (back) { this.at(0, 0, 0, Math.PI, () => this.polyXY(mat, col, pts.map(([x, y]) => [-x, y] as V2), -z0)); }
  }
  /** Moulding swept along a horizontal path; profile = [out, y][] from bottom to top; out is to the right of travel. */
  sweep(mat: string, col: Col, path: V2[], prof: V2[], y: number, closed = false) {
    const n = path.length; const off: V2[] = [];
    for (let i = 0; i < n; i++) {
      const p = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], c = path[i], q = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let ax = c[0] - p[0], az = c[1] - p[1], bx = q[0] - c[0], bz = q[1] - c[1]; let la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 1e-6) { ax = bx; az = bz; la = lb; } if (lb < 1e-6) { bx = ax; bz = az; lb = la; }
      const n1: V2 = [az / la, -ax / la], n2: V2 = [bz / lb, -bx / lb]; const mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const k = 2 / Math.max(0.3, mx * mx + mz * mz);
      off.push([mx * k, mz * k]);
    }
    const E = closed ? n : n - 1;
    for (let i = 0; i < E; i++) {
      const j = (i + 1) % n; let acc = 0; const L = Math.hypot(path[j][0] - path[i][0], path[j][1] - path[i][1]);
      for (let k = 0; k < prof.length - 1; k++) {
        const [o0, y0] = prof[k], [o1, y1] = prof[k + 1]; const h = Math.hypot(o1 - o0, y1 - y0);
        const P = (a: number, o: number, yy: number) => [path[a][0] + off[a][0] * o, y + yy, path[a][1] + off[a][1] * o];
        this.quad(mat, col, P(j, o0, y0), P(i, o0, y0), P(i, o1, y1), P(j, o1, y1), [L, acc, 0, acc, 0, acc + h, L, acc + h]); acc += h;
      }
    }
  }

  // ───────────────────────────── facade panels (call inside onWall)
  static outline(o: Open): V2[] {
    if (!o.arch) return [[o.x - o.w / 2, o.y], [o.x + o.w / 2, o.y], [o.x + o.w / 2, o.y + o.h], [o.x - o.w / 2, o.y + o.h]];
    const r = o.w / 2, n = o.seg ?? 10, ys = o.y + o.h - r; const p: V2[] = [[o.x - r, o.y], [o.x + r, o.y]];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push([o.x + Math.cos(a) * r, ys + Math.sin(a) * r]); }
    return p;
  }
  /** wall rectangle x0..x1,y0..y1 at z=0 with openings cut out and reveals going back `depth` */
  panel(mat: string, col: Col, x0: number, x1: number, y0: number, y1: number, opens: Open[], depth = 0.3, revealCol: Col = col) {
    if (!this.detail) { this.quad(mat, col, [x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]); return; }
    // openings that touch the bottom edge become notches so earcut stays happy
    const outer: V2[] = [[x0, y0]]; const holes: V2[][] = [];
    for (const o of [...opens].sort((a, b) => a.x - b.x)) {
      const l = Builder.outline(o);
      if (o.y <= y0 + 1e-3) { outer.push([l[0][0], y0]); for (let i = l.length - 1; i >= 2; i--) outer.push(l[i]); outer.push([l[1][0], y0]); } else holes.push(l);
      for (let i = o.y <= y0 + 1e-3 ? 1 : 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; this.quad(mat, revealCol, [b[0], b[1], 0], [b[0], b[1], -depth], [a[0], a[1], -depth], [a[0], a[1], 0]); }
    }
    outer.push([x1, y0], [x1, y1], [x0, y1]);
    this.polyXY(mat, col, outer, 0, holes);
  }
  /** raised band around an opening (sides + head) */
  surround(mat: string, col: Col, o: Open, t = 0.18, d = 0.07, bottom = false) {
    if (!this.detail) return;
    const g = (k: number): V2[] => { const q = Builder.outline({ ...o, x: o.x, y: o.y, w: o.w + 2 * k, h: o.h + k }); return [...q.slice(1), q[0]]; };
    const a = g(0), b = g(t);
    for (let i = 0; i < a.length - 1; i++) {
      const p = a[i], q = a[i + 1], r = b[i + 1], s = b[i];
      this.quad(mat, col, [p[0], p[1], d], [s[0], s[1], d], [r[0], r[1], d], [q[0], q[1], d]);
      this.quad(mat, col, [s[0], s[1], d], [s[0], s[1], 0], [r[0], r[1], 0], [r[0], r[1], d]);
      this.quad(mat, col, [p[0], p[1], 0], [p[0], p[1], d], [q[0], q[1], d], [q[0], q[1], 0]);
    }
    if (bottom) this.box(mat, col, o.x, o.y - 0.12, d * 0.8, o.w + 2 * t + 0.1, 0.12, d * 1.6 + 0.1, 'k');
  }
  /** glass + frame filling an opening, set back by depth */
  window(o: Open, depth: number, frame: Col, glassMat = 'glass', glassCol: Col = 0x9fb2ba, nx = 2, ny = 3, t = 0.07) {
    if (!this.detail) { this.polyXY(glassMat, glassCol, Builder.outline(o), 0.03); return; }
    const l = Builder.outline(o); this.polyXY(glassMat, glassCol, l, -depth);
    const z = -depth + 0.03; const r = o.w / 2; const ys = o.arch ? o.y + o.h - r : o.y + o.h;
    const bar = (xa: number, ya: number, xb: number, yb: number) => this.box('paint', frame, (xa + xb) / 2, ya, z, Math.max(t, xb - xa), Math.max(t, yb - ya), 0.06, 'bk');
    for (let i = 0; i <= nx; i++) { const x = o.x - r + o.w * i / nx; const top = o.arch ? ys + Math.sqrt(Math.max(0, r * r - (x - o.x) ** 2)) : ys; bar(x, o.y, x, top); }
    for (let j = 0; j <= ny; j++) { const y = o.y + (ys - o.y) * j / ny - (j === ny && !o.arch ? t : 0); bar(o.x - r, y, o.x + r, y); }
    if (o.arch) { const q = l.slice(2); for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1], f = 1 - t * 1.4 / r; const A = [o.x + (a[0] - o.x) * f, ys + (a[1] - ys) * f], C = [o.x + (b[0] - o.x) * f, ys + (b[1] - ys) * f]; this.quad('paint', frame, [A[0], A[1], z + 0.03], [a[0], a[1], z + 0.03], [b[0], b[1], z + 0.03], [C[0], C[1], z + 0.03]); } }
  }

  // ───────────────────────────── output
  geometry(mat: string, repeat = 1, withGloss = false): THREE.BufferGeometry {
    const b = this.bufs.get(mat) ?? { p: [], n: [], u: [], c: [], g: [], i: [] }; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    if (withGloss) g.setAttribute('gloss', new THREE.Float32BufferAttribute(b.g, 1));
    else { const u = new Float32Array(b.u.length); for (let i = 0; i < u.length; i++) u[i] = b.u[i] / repeat; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    g.setIndex(b.p.length / 3 > 65535 || withGloss ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
    return g;
  }
}

/** Local plan frame (u,v) → world; u ≈ east, v ≈ south, rotated by the street grid. */
export class Frame {
  ca: number; sa: number;
  constructor(public ox: number, public oz: number, public ang: number) { this.ca = Math.cos(ang); this.sa = Math.sin(ang); }
  toWorld(u: number, w: number): V2 { return [this.ox + u * this.ca - w * this.sa, this.oz + u * this.sa + w * this.ca]; }
  toLocal(x: number, z: number): V2 { const dx = x - this.ox, dz = z - this.oz; return [dx * this.ca + dz * this.sa, -dx * this.sa + dz * this.ca]; }
  /** world ring → local ring */
  ring(r: ArrayLike<number>): number[] { const o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(...this.toLocal(r[i], r[i + 1])); return o; }
  ringW(r: ArrayLike<number>): number[] { const o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(...this.toWorld(r[i], r[i + 1])); return o; }
  /** rotation.y of an object authored in this frame */
  get ry() { return -this.ang; }
}
export function rectRing(u0: number, v0: number, u1: number, v1: number): number[] { return [u0, v0, u1, v0, u1, v1, u0, v1]; }
export function pts(r: ArrayLike<number>): V2[] { const o: V2[] = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; }
