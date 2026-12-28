// Geo: a tiny mesh builder without three.js (works in workers). Everything the seaside agent makes is baked with it and drawn
// with ONE material (see material.ts): vertex colour + gloss + glow + flutter + pattern, plus a shared sign atlas (uv 0,0 = plain white).
import earcut from 'earcut';

export type RGB = readonly [number, number, number];
export const hex = (h: number | string): RGB => {
  const n = typeof h === 'string' ? parseInt(h.replace('#', ''), 16) : h;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** surface pattern drawn in the fragment shader */
export const PAT = { plain: 0, wood: 1, stone: 2, plaster: 3, metal: 4, neon: 5, rust: 6, pave: 7, thatch: 8, bulbs: 9, /** canvas: sun shines through, weave up close */ fabric: 10 } as const;

export interface GeoArrays { pos: Float32Array; nor: Int8Array; col: Uint8Array; fx: Uint8Array; uv: Float32Array; idx: Uint32Array; slot: Uint8Array }
export interface AddOpts { sx?: number; sy?: number; sz?: number; tints?: (RGB | null)[]; light?: number; pitch?: number; roll?: number; glow?: number }

type M = number[]; // 3x4 row major
const I: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a: M, b: M): M => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
};
const T = (x: number, y: number, z: number): M => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const RY = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
const RX = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
const RZ = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
const SC = (x: number, y: number, z: number): M => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];

export class Geo {
  n = 0; ni = 0;
  pos = new Float32Array(3072); nor = new Int8Array(4096); col = new Uint8Array(4096); fx = new Uint8Array(4096); uv = new Float32Array(2048);
  slot = new Uint8Array(1024);
  idx = new Uint32Array(6144);
  private m: M = I; private stack: M[] = [];
  // current brush
  c: RGB = [255, 255, 255]; gloss = 0.05; glow = 0; flut = 0; pat = 0; sl = 0;

  brush(c: RGB | number | string, o: { gloss?: number; glow?: number; flut?: number; pat?: number; slot?: number } = {}) {
    this.c = typeof c === 'object' ? c : hex(c);
    this.gloss = o.gloss ?? 0.05; this.glow = o.glow ?? 0; this.flut = o.flut ?? 0; this.pat = o.pat ?? 0; this.sl = o.slot ?? 0;
    return this;
  }
  at(x: number, y: number, z: number, yaw: number, fn: () => void, pitch = 0, roll = 0, s = 1) {
    this.stack.push(this.m);
    let m = mul(this.m, T(x, y, z));
    if (yaw) m = mul(m, RY(yaw)); if (pitch) m = mul(m, RX(pitch)); if (roll) m = mul(m, RZ(roll)); if (s !== 1) m = mul(m, SC(s, s, s));
    this.m = m; fn(); this.m = this.stack.pop()!;
    return this;
  }
  private growV(k: number) {
    if ((this.n + k) * 3 <= this.pos.length) return;
    let cap = this.pos.length / 3; while (cap < this.n + k) cap *= 2;
    const g = <A extends Float32Array | Int8Array | Uint8Array>(a: A, s: number): A => { const b = new (a.constructor as any)(cap * s); b.set(a); return b; };
    this.pos = g(this.pos, 3); this.nor = g(this.nor, 4); this.col = g(this.col, 4); this.fx = g(this.fx, 4); this.uv = g(this.uv, 2); this.slot = g(this.slot, 1);
  }
  private growI(k: number) {
    if (this.ni + k <= this.idx.length) return;
    let cap = this.idx.length; while (cap < this.ni + k) cap *= 2;
    const b = new Uint32Array(cap); b.set(this.idx); this.idx = b;
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, k = 1, u = 0, w = 0): number {
    this.growV(1);
    const m = this.m, i = this.n++;
    this.pos[i * 3] = m[0] * x + m[1] * y + m[2] * z + m[3];
    this.pos[i * 3 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
    this.pos[i * 3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    const ax = m[0] * nx + m[1] * ny + m[2] * nz, ay = m[4] * nx + m[5] * ny + m[6] * nz, az = m[8] * nx + m[9] * ny + m[10] * nz;
    const l = 127 / (Math.hypot(ax, ay, az) || 1);
    this.nor[i * 4] = ax * l; this.nor[i * 4 + 1] = ay * l; this.nor[i * 4 + 2] = az * l;
    this.col[i * 4] = Math.min(255, this.c[0] * k); this.col[i * 4 + 1] = Math.min(255, this.c[1] * k); this.col[i * 4 + 2] = Math.min(255, this.c[2] * k); this.col[i * 4 + 3] = this.gloss * 255;
    this.fx[i * 4] = Math.min(255, this.glow * 255); this.fx[i * 4 + 1] = this.flut * 255; this.fx[i * 4 + 2] = this.pat * 16; this.fx[i * 4 + 3] = 0;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = w; this.slot[i] = this.sl;
    return i;
  }
  tri(a: number, b: number, c: number) { this.growI(3); this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }

  /** Flat quad, corners counter-clockwise seen from the front. uv = [u0,v0,u1,v1] with a = (u0,v0), c = (u1,v1). */
  quad(a: number[], b: number[], c: number[], d: number[], two = false, uv?: number[], k = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const [u0, v0, u1, v1] = uv ?? [0, 0, 0, 0];
    const i = this.v(a[0], a[1], a[2], n[0], n[1], n[2], k, u0, v0); this.v(b[0], b[1], b[2], n[0], n[1], n[2], k, u1, v0);
    this.v(c[0], c[1], c[2], n[0], n[1], n[2], k, u1, v1); this.v(d[0], d[1], d[2], n[0], n[1], n[2], k, u0, v1);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
    if (two) this.quad(d, c, b, a, false, uv ? [u0, v1, u1, v0] : undefined, k);
    return this;
  }
  /** Box centred in x,z with its base at y. skip: letters of faces to omit (b bottom, t top) */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { skip?: string; ao?: number; yaw?: number } = {}) {
    const go = () => {
      const X = w / 2, Z = d / 2, s = o.skip ?? '', k = 1 - (o.ao ?? 0);
      const face = (p: number[][], n: number[]) => {
        const i = this.n; for (const q of p) this.v(q[0], q[1], q[2], n[0], n[1], n[2], q[1] < h * 0.5 ? k : 1);
        this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
      };
      face([[-X, 0, Z], [X, 0, Z], [X, h, Z], [-X, h, Z]], [0, 0, 1]);
      face([[X, 0, -Z], [-X, 0, -Z], [-X, h, -Z], [X, h, -Z]], [0, 0, -1]);
      face([[X, 0, Z], [X, 0, -Z], [X, h, -Z], [X, h, Z]], [1, 0, 0]);
      face([[-X, 0, -Z], [-X, 0, Z], [-X, h, Z], [-X, h, -Z]], [-1, 0, 0]);
      if (!s.includes('t')) face([[-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]], [0, 1, 0]);
      if (!s.includes('b')) face([[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]], [0, -1, 0]);
    };
    this.at(x, y, z, o.yaw ?? 0, go);
    return this;
  }
  /** Surface of revolution. profile = [r,y, r,y, ...] bottom to top. Sharp edges where a point is repeated. */
  lathe(x: number, y: number, z: number, prof: number[], seg = 12, o: { a0?: number; a1?: number; ao?: number; wob?: (a: number, y: number) => number } = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, n = prof.length / 2;
    this.at(x, y, z, 0, () => {
      const top = prof[prof.length - 1] || 1;
      for (let j = 0; j < n - 1; j++) {
        const r0 = prof[j * 2], y0 = prof[j * 2 + 1], r1 = prof[j * 2 + 2], y1 = prof[j * 2 + 3];
        if (r0 === r1 && y0 === y1) continue;
        const N = (r00: number, y00: number, r11: number, y11: number) => { const l = Math.hypot(r11 - r00, y11 - y00) || 1; return [(y11 - y00) / l, -(r11 - r00) / l]; };
        const cur = N(r0, y0, r1, y1);
        const smooth = (q: number[] | null) => { if (!q) return cur; const d = q[0] * cur[0] + q[1] * cur[1]; if (d < 0.5) return cur; const s = [q[0] + cur[0], q[1] + cur[1]]; const l = Math.hypot(s[0], s[1]); return [s[0] / l, s[1] / l]; };
        const nb = smooth(j > 0 ? N(prof[j * 2 - 2], prof[j * 2 - 1], r0, y0) : null), nt = smooth(j < n - 2 ? N(r1, y1, prof[j * 2 + 4], prof[j * 2 + 5]) : null);
        const base = this.n;
        for (let i = 0; i <= seg; i++) {
          const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a);
          const w0 = o.wob ? o.wob(a, y0) : 1, w1 = o.wob ? o.wob(a, y1) : 1;
          this.v(c * r0 * w0, y0, s * r0 * w0, c * nb[0], nb[1], s * nb[0], o.ao && y0 < top * 0.3 ? 1 - o.ao : 1);
          this.v(c * r1 * w1, y1, s * r1 * w1, c * nt[0], nt[1], s * nt[0], 1);
        }
        for (let i = 0; i < seg; i++) { const q = base + i * 2; if (r0 > 1e-4) this.tri(q, q + 1, q + 2); if (r1 > 1e-4) this.tri(q + 1, q + 3, q + 2); }
      }
    });
    return this;
  }
  cyl(x: number, y: number, z: number, r: number, h: number, seg = 8, r1 = r, o: { cap?: boolean; ao?: number } = {}) {
    return this.lathe(x, y, z, o.cap === false ? [r, 0, r1, h] : [r, 0, r1, h, r1, h, 0, h], seg, o);
  }
  sphere(x: number, y: number, z: number, r: number, seg = 14, rings = 8, sy = 1) {
    const p: number[] = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + Math.PI * i / rings; p.push(Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy); }
    return this.lathe(x, y, z, p, seg);
  }
  /** Tube through points [[x,y,z],...]. */
  tube(pts: number[][], r: number | ((t: number) => number), seg = 6, closed = false) {
    const n = pts.length, R = typeof r === 'number' ? () => r : r;
    let ref = [0, 1, 0]; const base = this.n;
    const total = closed ? n + 1 : n;
    for (let i = 0; i < total; i++) {
      const p = pts[i % n], a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)], b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(t[0], t[1], t[2]) || 1; t = [t[0] / l, t[1] / l, t[2] / l];
      if (i === 0 && Math.abs(t[1]) > 0.9) ref = [1, 0, 0];
      const d = ref[0] * t[0] + ref[1] * t[1] + ref[2] * t[2];
      let u = [ref[0] - t[0] * d, ref[1] - t[1] * d, ref[2] - t[2] * d]; const ul = Math.hypot(u[0], u[1], u[2]) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
      ref = u;
      const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      const rr = R(i / Math.max(1, total - 1));
      for (let j = 0; j <= seg; j++) {
        const q = j / seg * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), nx = u[0] * c + w[0] * s, ny = u[1] * c + w[1] * s, nz = u[2] * c + w[2] * s;
        this.v(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz);
      }
    }
    for (let i = 0; i < total - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; this.tri(q, q + 1, q + seg + 1); this.tri(q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r = 0.02, seg = 5) { return this.tube([[ax, ay, az], [bx, by, bz]], r, seg); }
  /** Extruded ring [x,z,...] (any winding); y1 may be a function for sloped tops. */
  prism(ring: ArrayLike<number>, y0: number, y1: number | ((x: number, z: number) => number), o: { top?: boolean; sides?: boolean; ao?: number; holes?: number[][]; smooth?: boolean } = {}) {
    const top = typeof y1 === 'number' ? () => y1 : y1;
    const doRing = (r: ArrayLike<number>, flip: boolean) => {
      const n = r.length / 2; let A = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) A += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
      const ccw = (A > 0) !== flip;
      const nr = (i: number) => { const a = (i + n) % n, b = (i + 1) % n; let x = r[b * 2 + 1] - r[a * 2 + 1], z = -(r[b * 2] - r[a * 2]); if (!ccw) { x = -x; z = -z; } const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
        const m = nr(i); let na = m, nb = m;
        if (o.smooth) { const p = nr(i - 1), q = nr(i + 1); if (p[0] * m[0] + p[1] * m[1] > 0.6) na = [p[0] + m[0], p[1] + m[1]]; if (q[0] * m[0] + q[1] * m[1] > 0.6) nb = [q[0] + m[0], q[1] + m[1]]; }
        const k = 1 - (o.ao ?? 0), i0 = this.v(ax, y0, az, na[0], 0, na[1], k); this.v(bx, y0, bz, nb[0], 0, nb[1], k);
        this.v(bx, top(bx, bz), bz, nb[0], 0, nb[1]); this.v(ax, top(ax, az), az, na[0], 0, na[1]);
        if (ccw) { this.tri(i0, i0 + 2, i0 + 1); this.tri(i0, i0 + 3, i0 + 2); } else { this.tri(i0, i0 + 1, i0 + 2); this.tri(i0, i0 + 2, i0 + 3); }
      }
    };
    if (o.sides !== false) { doRing(ring, false); for (const h of o.holes ?? []) doRing(h, true); }
    if (o.top !== false) {
      const flat = Array.from(ring), hi: number[] = [];
      for (const h of o.holes ?? []) { hi.push(flat.length / 2); flat.push(...h); }
      const t = earcut(flat, hi.length ? hi : undefined), b = this.n;
      for (let i = 0; i < flat.length; i += 2) this.v(flat[i], top(flat[i], flat[i + 1]), flat[i + 1], 0, 1, 0);
      for (let i = 0; i < t.length; i += 3) {
        const p = t[i], q = t[i + 1], s = t[i + 2];
        const cr = (flat[q * 2] - flat[p * 2]) * (flat[s * 2 + 1] - flat[p * 2 + 1]) - (flat[q * 2 + 1] - flat[p * 2 + 1]) * (flat[s * 2] - flat[p * 2]);
        if (cr > 0) this.tri(b + p, b + s, b + q); else this.tri(b + p, b + q, b + s);
      }
    }
    return this;
  }
  /** Sweep a vertical band along a polyline: offset l0..l1 to the left, heights from fn. Used for walls, decks, kerbs. */
  ribbon(line: number[][], halfW: number, thick: number, two = false) {
    // line points [x,y,z] = top centre
    const n = line.length;
    const L: number[][] = [], R: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)]; const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      const px = -dz / l * halfW, pz = dx / l * halfW, p = line[i];
      L.push([p[0] - px, p[1], p[2] - pz]); R.push([p[0] + px, p[1], p[2] + pz]);
    }
    const dn = (p: number[]) => [p[0], p[1] - thick, p[2]];
    for (let i = 0; i < n - 1; i++) {
      this.quad(R[i], R[i + 1], L[i + 1], L[i]);
      if (thick > 0) {
        this.quad(dn(R[i]), dn(R[i + 1]), R[i + 1], R[i]); this.quad(dn(L[i + 1]), dn(L[i]), L[i], L[i + 1]);
        if (two) this.quad(dn(L[i]), dn(L[i + 1]), dn(R[i + 1]), dn(R[i]));
      }
    }
    if (thick > 0) { this.quad(dn(L[0]), dn(R[0]), R[0], L[0]); this.quad(dn(R[n - 1]), dn(L[n - 1]), L[n - 1], R[n - 1]); }
    return this;
  }
  /** Copy a template in (through the current transform). Vertices with slot k>0 are multiplied by tints[k-1]. */
  add(t: Geo, x: number, y: number, z: number, yaw = 0, o: AddOpts = {}) {
    this.at(x, y, z, yaw, () => {
      if (o.sx || o.sy || o.sz) this.m = mul(this.m, SC(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
      const m = this.m, b = this.n, n = t.n, li = o.light ?? 1;
      this.growV(n); this.growI(t.ni);
      const isx = 1 / (o.sx ?? 1), isy = 1 / (o.sy ?? 1), isz = 1 / (o.sz ?? 1);
      for (let i = 0; i < n; i++) {
        const px = t.pos[i * 3], py = t.pos[i * 3 + 1], pz = t.pos[i * 3 + 2], q = b + i;
        this.pos[q * 3] = m[0] * px + m[1] * py + m[2] * pz + m[3]; this.pos[q * 3 + 1] = m[4] * px + m[5] * py + m[6] * pz + m[7]; this.pos[q * 3 + 2] = m[8] * px + m[9] * py + m[10] * pz + m[11];
        const nx = t.nor[i * 4] * isx * isx, ny = t.nor[i * 4 + 1] * isy * isy, nz = t.nor[i * 4 + 2] * isz * isz;
        const ax = m[0] * nx + m[1] * ny + m[2] * nz, ay = m[4] * nx + m[5] * ny + m[6] * nz, az = m[8] * nx + m[9] * ny + m[10] * nz, l = 127 / (Math.hypot(ax, ay, az) || 1);
        this.nor[q * 4] = ax * l; this.nor[q * 4 + 1] = ay * l; this.nor[q * 4 + 2] = az * l;
        const s = t.slot[i], tn = s && o.tints ? o.tints[s - 1] : null;
        for (let c = 0; c < 3; c++) this.col[q * 4 + c] = Math.min(255, t.col[i * 4 + c] * li * (tn ? tn[c] / 255 : 1));
        this.col[q * 4 + 3] = t.col[i * 4 + 3];
        this.fx[q * 4] = o.glow === undefined ? t.fx[i * 4] : t.fx[i * 4] * o.glow; this.fx[q * 4 + 1] = t.fx[i * 4 + 1]; this.fx[q * 4 + 2] = t.fx[i * 4 + 2]; this.fx[q * 4 + 3] = t.fx[i * 4 + 3];
        this.uv[q * 2] = t.uv[i * 2]; this.uv[q * 2 + 1] = t.uv[i * 2 + 1];
      }
      for (let i = 0; i < t.ni; i++) this.idx[this.ni + i] = t.idx[i] + b;
      this.n += n; this.ni += t.ni;
    }, o.pitch ?? 0, o.roll ?? 0);
    return this;
  }
  /** Darken vertices near y0 (template local space): cheap contact AO. */
  ao(y0: number, y1: number, k: number, from = 0) {
    for (let i = from; i < this.n; i++) {
      const y = this.pos[i * 3 + 1], t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))), f = 1 - k * (1 - t) * (1 - t);
      for (let c = 0; c < 3; c++) this.col[i * 4 + c] *= f;
    }
    return this;
  }
  get tris() { return this.ni / 3; }
  arrays(): GeoArrays {
    return { pos: this.pos.slice(0, this.n * 3), nor: this.nor.slice(0, this.n * 4), col: this.col.slice(0, this.n * 4), fx: this.fx.slice(0, this.n * 4), uv: this.uv.slice(0, this.n * 2), idx: this.idx.slice(0, this.ni), slot: this.slot.slice(0, this.n) };
  }
}
export const tmpl = (fn: (g: Geo) => void): Geo => { const g = new Geo(); fn(g); return g; };
export const transferables = (a: GeoArrays): Transferable[] => [a.pos.buffer, a.nor.buffer, a.col.buffer, a.fx.buffer, a.uv.buffer, a.idx.buffer, a.slot.buffer] as Transferable[];

/** Cheaper version of a template: vertices snap to a grid, long thin pieces survive. bare = positions only (shadow casters). */
export function coarse(t: Geo, size: number, bare = false): Geo {
  const g = new Geo(), map = new Map<number, number>(), id = new Int32Array(t.n), P = t.pos, own = new Map<number, number>();
  const copy = (i: number) => { const q = g.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], t.nor[i * 4], t.nor[i * 4 + 1], t.nor[i * 4 + 2]); for (let c = 0; c < 4; c++) { g.col[q * 4 + c] = t.col[i * 4 + c]; g.fx[q * 4 + c] = t.fx[i * 4 + c]; } g.uv[q * 2] = t.uv[i * 2]; g.uv[q * 2 + 1] = t.uv[i * 2 + 1]; g.slot[q] = t.slot[i]; return q; };
  for (let i = 0; i < t.n; i++) {
    let k = 0; for (let c = 0; c < 3; c++) k = k * 1024 + ((Math.floor(P[i * 3 + c] / size + 0.31) + 512) & 1023);
    if (!bare) { const x = t.nor[i * 4], y = t.nor[i * 4 + 1], z = t.nor[i * 4 + 2], X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), f = X >= Y && X >= Z ? (x > 0 ? 0 : 1) : Y >= Z ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
      let h = f + t.slot[i] * 8 + (t.col[i * 4] >> 5) * 32 + (t.col[i * 4 + 1] >> 5) * 256 + (t.col[i * 4 + 2] >> 5) * 2048; h = Math.imul(h ^ Math.round(t.uv[i * 2] * 512) * 7919 ^ Math.round(t.uv[i * 2 + 1] * 512) * 104729, 0x9e3779b1) >>> 12; k = k * 1048576 + h; if (k > Number.MAX_SAFE_INTEGER) k = k % 9007199254740881; }
    let q = map.get(k); if (q === undefined) map.set(k, (q = i)); id[i] = q;
  }
  const v = (i: number) => { let q = own.get(i); if (q === undefined) own.set(i, (q = copy(i))); return q; };
  const L = (size * 6) ** 2, d2 = (a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  for (let i = 0; i < t.ni; i += 3) { const a = t.idx[i], b = t.idx[i + 1], c = t.idx[i + 2], A = id[a], B = id[b], C = id[c]; if (A !== B && B !== C && A !== C) g.tri(v(A), v(B), v(C)); else if (Math.max(d2(a, b), d2(b, c), d2(c, a)) > L) g.tri(v(a), v(b), v(c)); }
  return g;
}
