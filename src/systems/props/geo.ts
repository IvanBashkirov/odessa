// Tiny procedural mesh builder used inside the props worker (no three.js dependency except polygon triangulation).
// Every vertex carries: position, normal, colour (gamma-2 encoded linear), uv in texture-array space and
// "mat" = (texture layer, roughness, metalness, fx).  fx: 0..127 = night emission, 128..255 = wind sway weight.
import { ShapeUtils, Vector2 } from 'three';

/** Texture-array layers (textures.ts paints them, material.ts samples them) and the metres covered by one repeat. */
export const L = {
  plain: 0, concrete: 1, limestone: 2, brick: 3, wood: 4, paint: 5, corrugated: 6, chain: 7,
  fabric: 8, granite: 9, rust: 10, plaster: 11, slate: 12, pickets: 13, po2: 14, melon: 15,
} as const;
export const REP: number[] = [2, 2, 1.6, 1, 1, 2, 1, 0.4, 0.5, 1, 1.5, 3, 1, 1, 4, 0.3];

export type RGB = [number, number, number];
const hexCache = new Map<string, RGB>();
/** '#rrggbb' → sqrt(linear) */
export function hex(c: string): RGB {
  let r = hexCache.get(c);
  if (!r) {
    const n = parseInt(c.slice(1), 16);
    const f = (v: number) => Math.sqrt(Math.pow((v / 255 + 0.055) / 1.055, 2.4));
    r = [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
    hexCache.set(c, r);
  }
  return r;
}
export const mixc = (a: string, b: string, t: number): RGB => {
  const x = hex(a), y = hex(b);
  return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
};

export interface Mesh {
  pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array; mat: Uint8Array; idx: Uint32Array;
}

/** Growable output arrays. */
export class Buf {
  nv = 0; ni = 0; private cv: number; private ci: number;
  pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array; mat: Uint8Array; idx: Uint32Array;
  constructor(cv = 512, ci = 1024) {
    this.cv = cv; this.ci = ci;
    this.pos = new Float32Array(cv * 3); this.nor = new Int8Array(cv * 4); this.col = new Uint8Array(cv * 4);
    this.uv = new Float32Array(cv * 2); this.mat = new Uint8Array(cv * 4); this.idx = new Uint32Array(ci);
  }
  reserve(v: number, i: number) {
    if (this.nv + v > this.cv) {
      while (this.nv + v > this.cv) this.cv *= 2;
      const g = <T extends { set(a: any): void }>(old: T, n: T) => { n.set(old); return n; };
      this.pos = g(this.pos, new Float32Array(this.cv * 3)); this.nor = g(this.nor, new Int8Array(this.cv * 4));
      this.col = g(this.col, new Uint8Array(this.cv * 4)); this.uv = g(this.uv, new Float32Array(this.cv * 2));
      this.mat = g(this.mat, new Uint8Array(this.cv * 4));
    }
    if (this.ni + i > this.ci) {
      while (this.ni + i > this.ci) this.ci *= 2;
      const n = new Uint32Array(this.ci); n.set(this.idx); this.idx = n;
    }
  }
  /** Append a mesh with yaw + scale + translation, brightness jitter and an optional shear that follows the ground slope. */
  add(m: Mesh, x: number, y: number, z: number, rot = 0, s = 1, bright = 1, slopeX = 0, slopeZ = 0) {
    const n = m.pos.length / 3;
    this.reserve(n, m.idx.length);
    const c = Math.cos(rot), sn = Math.sin(rot), b = this.nv;
    const { pos, nor, col } = this;
    for (let i = 0; i < n; i++) {
      const px = m.pos[i * 3] * s, py = m.pos[i * 3 + 1] * s, pz = m.pos[i * 3 + 2] * s;
      const o = (b + i) * 3, q = (b + i) * 4;
      const wx = px * c + pz * sn, wz = -px * sn + pz * c;
      pos[o] = x + wx; pos[o + 1] = y + py + wx * slopeX + wz * slopeZ; pos[o + 2] = z + wz;
      const nx = m.nor[i * 4], nz = m.nor[i * 4 + 2];
      nor[q] = nx * c + nz * sn; nor[q + 1] = m.nor[i * 4 + 1]; nor[q + 2] = -nx * sn + nz * c;
      col[q] = Math.min(255, m.col[i * 4] * bright); col[q + 1] = Math.min(255, m.col[i * 4 + 1] * bright);
      col[q + 2] = Math.min(255, m.col[i * 4 + 2] * bright); col[q + 3] = m.col[i * 4 + 3];
    }
    this.uv.set(m.uv, b * 2); this.mat.set(m.mat, b * 4);
    for (let i = 0; i < m.idx.length; i++) this.idx[this.ni + i] = m.idx[i] + b;
    this.nv += n; this.ni += m.idx.length;
  }
  finish(): Mesh | null {
    if (!this.ni) return null;
    return {
      pos: this.pos.slice(0, this.nv * 3), nor: this.nor.slice(0, this.nv * 4), col: this.col.slice(0, this.nv * 4),
      uv: this.uv.slice(0, this.nv * 2), mat: this.mat.slice(0, this.nv * 4), idx: this.idx.slice(0, this.ni),
    };
  }
}

export interface Style {
  /** texture layer */ l?: number;
  /** colour */ c?: string | RGB;
  /** roughness 0..1 */ r?: number;
  /** metalness 0..1 */ m?: number;
  /** night emission 0..1 */ e?: number;
  /** route to the cut-out mesh (chain link, pickets) or the glass mesh */ to?: 'solid' | 'cut' | 'glass';
  /** opacity for glass */ a?: number;
}

type V3 = [number, number, number];
type M34 = number[]; // row-major 3x4

const mul = (a: M34, b: M34): M34 => {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  }
  return o;
};

export interface TextSlot { p: V3; rot: number; w: number; h: number; text: string; style: string; tilt?: number }

export class G {
  solid = new Buf(); cut = new Buf(64, 128); glass = new Buf(64, 128);
  texts: TextSlot[] = [];
  private s: Required<Omit<Style, 'c'>> & { c: RGB } = { l: 0, c: hex('#ffffff'), r: 0.85, m: 0, e: 0, to: 'solid', a: 1 };
  private m: M34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  private stack: M34[] = [];
  private seed = 1;
  /** Ground AO: darken the lowest `aoH` metres. Set 0 to disable. */
  aoH = 0.55; aoK = 0.36;

  st(s: Style): this {
    if (s.c !== undefined) this.s.c = typeof s.c === 'string' ? hex(s.c) : s.c;
    this.s.l = s.l ?? this.s.l; this.s.r = s.r ?? 0.85; this.s.m = s.m ?? 0; this.s.e = s.e ?? 0; this.s.to = s.to ?? 'solid'; this.s.a = s.a ?? 1;
    return this;
  }
  /** set layer+colour quickly */
  mat(l: number, c: string | RGB, r = 0.85, m = 0): this { return this.st({ l, c, r, m }); }
  rnd() { this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }

  push(): this { this.stack.push(this.m); return this; }
  pop(): this { this.m = this.stack.pop()!; return this; }
  move(x: number, y: number, z: number): this { this.m = mul(this.m, [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); return this; }
  rotY(a: number): this { const c = Math.cos(a), s = Math.sin(a); this.m = mul(this.m, [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); return this; }
  rotX(a: number): this { const c = Math.cos(a), s = Math.sin(a); this.m = mul(this.m, [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); return this; }
  rotZ(a: number): this { const c = Math.cos(a), s = Math.sin(a); this.m = mul(this.m, [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); return this; }
  scale(x: number, y = x, z = x): this { this.m = mul(this.m, [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); return this; }
  /** run fn inside a saved transform */
  at(x: number, y: number, z: number, fn: () => void, ry = 0): this { this.push().move(x, y, z); if (ry) this.rotY(ry); fn(); return this.pop(); }

  private buf(): Buf { return this.s.to === 'cut' ? this.cut : this.s.to === 'glass' ? this.glass : this.solid; }

  /** Raw vertex. Returns its index. `sh` multiplies brightness (hand-placed AO), `sway` 0..1. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, vv: number, sh = 1, sway = 0): number {
    const b = this.buf(); b.reserve(1, 0);
    const i = b.nv++, m = this.m, s = this.s;
    const py = m[4] * x + m[5] * y + m[6] * z + m[7];
    b.pos[i * 3] = m[0] * x + m[1] * y + m[2] * z + m[3]; b.pos[i * 3 + 1] = py; b.pos[i * 3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    // normals: rotation + (inverse) scale approximated by dividing with squared column length
    const c0 = m[0] * m[0] + m[4] * m[4] + m[8] * m[8], c1 = m[1] * m[1] + m[5] * m[5] + m[9] * m[9], c2 = m[2] * m[2] + m[6] * m[6] + m[10] * m[10];
    const ax = nx / c0, ay = ny / c1, az = nz / c2;
    let ox = m[0] * ax + m[1] * ay + m[2] * az, oy = m[4] * ax + m[5] * ay + m[6] * az, oz = m[8] * ax + m[9] * ay + m[10] * az;
    const l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l;
    b.nor[i * 4] = Math.round(ox * 127); b.nor[i * 4 + 1] = Math.round(oy * 127); b.nor[i * 4 + 2] = Math.round(oz * 127);
    let k = sh;
    if (this.aoH > 0) {
      const t = Math.min(1, Math.max(0, py / this.aoH));
      k *= 1 - this.aoK * (1 - t) * (1 - t);
      if (oy < -0.5) k *= 0.72;
    }
    const q = i * 4;
    b.col[q] = Math.max(0, Math.min(255, s.c[0] * k * 255)); b.col[q + 1] = Math.max(0, Math.min(255, s.c[1] * k * 255));
    b.col[q + 2] = Math.max(0, Math.min(255, s.c[2] * k * 255)); b.col[q + 3] = s.a * 255;
    const rep = REP[s.l];
    b.uv[i * 2] = u / rep; b.uv[i * 2 + 1] = vv / rep;
    b.mat[q] = s.l; b.mat[q + 1] = s.r * 255; b.mat[q + 2] = s.m * 255;
    b.mat[q + 3] = sway > 0 ? 128 + Math.min(127, sway * 127) : Math.min(127, s.e * 127);
    return i;
  }
  tri(a: number, b: number, c: number) { const f = this.buf(); f.reserve(0, 3); f.idx[f.ni++] = a; f.idx[f.ni++] = b; f.idx[f.ni++] = c; }
  quadI(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Flat quad a,b,c,d counter-clockwise seen from the front. uv follow edges ab (u) and ad (v) in metres. */
  quad(a: V3, b: V3, c: V3, d: V3, o: { sh?: [number, number, number, number]; uv?: number[]; two?: boolean; swap?: boolean } = {}) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = Math.hypot(ux, uy, uz), W = Math.hypot(wx, wy, wz);
    const ou = o.uv ? 0 : this.rnd() * 7, ov = o.uv ? 0 : this.rnd() * 7;
    let uv = o.uv ?? [ou, ov, ou + U, ov, ou + U, ov + W, ou, ov + W];
    if (o.swap) uv = [uv[1], uv[0], uv[3], uv[2], uv[5], uv[4], uv[7], uv[6]];
    const sh = o.sh ?? [1, 1, 1, 1];
    const f = (s: number) => {
      const i0 = this.v(a[0], a[1], a[2], nx * s, ny * s, nz * s, uv[0], uv[1], sh[0]);
      const i1 = this.v(b[0], b[1], b[2], nx * s, ny * s, nz * s, uv[2], uv[3], sh[1]);
      const i2 = this.v(c[0], c[1], c[2], nx * s, ny * s, nz * s, uv[4], uv[5], sh[2]);
      const i3 = this.v(d[0], d[1], d[2], nx * s, ny * s, nz * s, uv[6], uv[7], sh[3]);
      if (s > 0) this.quadI(i0, i1, i2, i3); else this.quadI(i3, i2, i1, i0);
    };
    f(1); if (o.two) f(-1);
  }
  triangle(a: V3, b: V3, c: V3, sh = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(a[0], a[1], a[2], nx, ny, nz, a[0] + a[2], a[1], sh), j = this.v(b[0], b[1], b[2], nx, ny, nz, b[0] + b[2], b[1], sh), k = this.v(c[0], c[1], c[2], nx, ny, nz, c[0] + c[2], c[1], sh);
    this.tri(i, j, k);
  }

  /**
   * Box centred at (x,z) in plan with its BASE at y (not centre). w=x, h=y, d=z. ch = chamfer (m).
   * o.no = faces to skip: any of 'xXyYzZ' (lower = negative side).
   */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { ch?: number; no?: string; shTop?: number; shBot?: number } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const c = o.ch ?? 0, no = o.no ?? '';
    const T = o.shTop ?? 1, B = o.shBot ?? 1;
    const wood = this.s.l === L.wood; // grain runs along the longest side
    const big = Math.max(w, h, d);
    const sw = (u: number, _v: number) => wood && Math.abs(u - big) > 1e-6;
    const cx = Math.min(c, w / 2 - 1e-4), cy = Math.min(c, h / 2 - 1e-4), cz = Math.min(c, d / 2 - 1e-4);
    const q = (a: V3, b: V3, cc: V3, dd: V3, u: number, v: number, s0: number, s1: number) => this.quad(a, b, cc, dd, { sh: [s0, s0, s1, s1], swap: sw(u, v) });
    if (!no.includes('Z')) q([x0 + cx, y0 + cy, z1], [x1 - cx, y0 + cy, z1], [x1 - cx, y1 - cy, z1], [x0 + cx, y1 - cy, z1], w, h, B, T);
    if (!no.includes('z')) q([x1 - cx, y0 + cy, z0], [x0 + cx, y0 + cy, z0], [x0 + cx, y1 - cy, z0], [x1 - cx, y1 - cy, z0], w, h, B, T);
    if (!no.includes('X')) q([x1, y0 + cy, z1 - cz], [x1, y0 + cy, z0 + cz], [x1, y1 - cy, z0 + cz], [x1, y1 - cy, z1 - cz], d, h, B, T);
    if (!no.includes('x')) q([x0, y0 + cy, z0 + cz], [x0, y0 + cy, z1 - cz], [x0, y1 - cy, z1 - cz], [x0, y1 - cy, z0 + cz], d, h, B, T);
    if (!no.includes('Y')) q([x0 + cx, y1, z1 - cz], [x1 - cx, y1, z1 - cz], [x1 - cx, y1, z0 + cz], [x0 + cx, y1, z0 + cz], w, d, T, T);
    if (!no.includes('y')) q([x0 + cx, y0, z0 + cz], [x1 - cx, y0, z0 + cz], [x1 - cx, y0, z1 - cz], [x0 + cx, y0, z1 - cz], w, d, B, B);
    if (c > 0) {
      const hi = T * 1.06;
      // vertical edges
      q([x1 - cx, y0 + cy, z1], [x1, y0 + cy, z1 - cz], [x1, y1 - cy, z1 - cz], [x1 - cx, y1 - cy, z1], cx, h, B, T);
      q([x1, y0 + cy, z0 + cz], [x1 - cx, y0 + cy, z0], [x1 - cx, y1 - cy, z0], [x1, y1 - cy, z0 + cz], cx, h, B, T);
      q([x0 + cx, y0 + cy, z0], [x0, y0 + cy, z0 + cz], [x0, y1 - cy, z0 + cz], [x0 + cx, y1 - cy, z0], cx, h, B, T);
      q([x0, y0 + cy, z1 - cz], [x0 + cx, y0 + cy, z1], [x0 + cx, y1 - cy, z1], [x0, y1 - cy, z1 - cz], cx, h, B, T);
      if (!no.includes('Y')) {
        q([x0 + cx, y1 - cy, z1], [x1 - cx, y1 - cy, z1], [x1 - cx, y1, z1 - cz], [x0 + cx, y1, z1 - cz], w, cy, hi, hi);
        q([x1 - cx, y1 - cy, z0], [x0 + cx, y1 - cy, z0], [x0 + cx, y1, z0 + cz], [x1 - cx, y1, z0 + cz], w, cy, hi, hi);
        q([x1, y1 - cy, z1 - cz], [x1, y1 - cy, z0 + cz], [x1 - cx, y1, z0 + cz], [x1 - cx, y1, z1 - cz], d, cy, hi, hi);
        q([x0, y1 - cy, z0 + cz], [x0, y1 - cy, z1 - cz], [x0 + cx, y1, z1 - cz], [x0 + cx, y1, z0 + cz], d, cy, hi, hi);
        this.triangle([x1 - cx, y1 - cy, z1], [x1, y1 - cy, z1 - cz], [x1 - cx, y1, z1 - cz], hi);
        this.triangle([x1, y1 - cy, z0 + cz], [x1 - cx, y1 - cy, z0], [x1 - cx, y1, z0 + cz], hi);
        this.triangle([x0 + cx, y1 - cy, z0], [x0, y1 - cy, z0 + cz], [x0 + cx, y1, z0 + cz], hi);
        this.triangle([x0, y1 - cy, z1 - cz], [x0 + cx, y1 - cy, z1], [x0 + cx, y1, z1 - cz], hi);
      }
      if (!no.includes('y') && y0 > 0.02) {
        q([x1 - cx, y0 + cy, z1], [x0 + cx, y0 + cy, z1], [x0 + cx, y0, z1 - cz], [x1 - cx, y0, z1 - cz], w, cy, B, B);
        q([x0 + cx, y0 + cy, z0], [x1 - cx, y0 + cy, z0], [x1 - cx, y0, z0 + cz], [x0 + cx, y0, z0 + cz], w, cy, B, B);
        q([x1, y0 + cy, z0 + cz], [x1, y0 + cy, z1 - cz], [x1 - cx, y0, z1 - cz], [x1 - cx, y0, z0 + cz], d, cy, B, B);
        q([x0, y0 + cy, z1 - cz], [x0, y0 + cy, z0 + cz], [x0 + cx, y0, z0 + cz], [x0 + cx, y0, z1 - cz], d, cy, B, B);
      }
    }
  }

  /** Straight bar between two points: round-ish prism with `n` sides (n=4 → square bar of side ~2r). */
  bar(a: V3, b: V3, r: number, n = 5, r1 = r, caps = false) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-6;
    const d: V3 = [dx / len, dy / len, dz / len];
    const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
    const sl = Math.hypot(...s); s = [s[0] / sl, s[1] / sl, s[2] / sl];
    const t: V3 = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
    const off = n === 4 ? Math.PI / 4 : 0, k = n === 4 ? Math.SQRT2 : 1;
    const flat = n <= 4;
    const uo = this.rnd() * 5;
    const ring = (i: number, sh: number) => {
      const an = off + (i / n) * Math.PI * 2, c = Math.cos(an), q = Math.sin(an);
      return [s[0] * c + t[0] * q, s[1] * c + t[1] * q, s[2] * c + t[2] * q, sh];
    };
    for (let i = 0; i < n; i++) {
      const p0 = ring(i, 1), p1 = ring(i + 1, 1);
      let n0 = p0, n1 = p1;
      if (flat) { const m = [p0[0] + p1[0], p0[1] + p1[1], p0[2] + p1[2]]; const l = Math.hypot(m[0], m[1], m[2]); n0 = n1 = [m[0] / l, m[1] / l, m[2] / l, 1]; }
      const u0 = (i / n) * 6.28 * r, u1 = ((i + 1) / n) * 6.28 * r;
      const vtx = (p: number[], nn: number[], e: V3, rr: number, u: number, v: number) => this.v(e[0] + p[0] * rr * k, e[1] + p[1] * rr * k, e[2] + p[2] * rr * k, nn[0], nn[1], nn[2], v + uo, u);
      const A = vtx(p0, n0, a, r, u0, 0), B = vtx(p1, n1, a, r, u1, 0), C = vtx(p1, n1, b, r1, u1, len), D = vtx(p0, n0, b, r1, u0, len);
      this.quadI(D, C, B, A);
    }
    if (caps) for (const [e, sg, rr] of [[a, -1, r], [b, 1, r1]] as [V3, number, number][]) {
      const c0 = this.v(e[0], e[1], e[2], d[0] * sg, d[1] * sg, d[2] * sg, 0, 0); const rr2: number[] = [];
      for (let i = 0; i < n; i++) { const p = ring(i, 1); rr2.push(this.v(e[0] + p[0] * rr * k, e[1] + p[1] * rr * k, e[2] + p[2] * rr * k, d[0] * sg, d[1] * sg, d[2] * sg, p[0] * rr, p[2] * rr)); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (sg > 0) this.tri(c0, rr2[j], rr2[i]); else this.tri(c0, rr2[i], rr2[j]); }
    }
  }
  /** Bent tube through points. */
  tube(pts: V3[], r: number, n = 5, closed = false) {
    const N = pts.length, m = closed ? N : N - 1;
    for (let i = 0; i < m; i++) this.bar(pts[i], pts[(i + 1) % N], r, n);
  }
  /** Arc in the XY plane helper → points. */
  static arc(cx: number, cy: number, r: number, a0: number, a1: number, n: number, z = 0, ry = r): V3[] {
    const o: V3[] = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry, z]); } return o;
  }

  /** Surface of revolution about Y. profile = [r, y] bottom→top (outside surface). smooth joins normals along the profile. */
  lathe(profile: [number, number][], n = 12, o: { smooth?: boolean; a0?: number; a1?: number; sh?: number[] } = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, P = profile.length;
    const segN: [number, number][] = [];
    for (let i = 0; i < P - 1; i++) { const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1; segN.push([dy / l, -dr / l]); }
    let v0 = 0;
    for (let i = 0; i < P - 1; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
      const l = Math.hypot(r1 - r0, y1 - y0);
      let nA = segN[i], nB = segN[i];
      if (o.smooth) {
        const pr = segN[Math.max(0, i - 1)], nx = segN[Math.min(P - 2, i + 1)];
        nA = [segN[i][0] + pr[0], segN[i][1] + pr[1]]; nB = [segN[i][0] + nx[0], segN[i][1] + nx[1]];
      }
      const rm = Math.max(r0, r1), s0 = o.sh?.[i] ?? 1, s1 = o.sh?.[i + 1] ?? 1;
      let pa = -1, pb = -1;
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n, c = Math.cos(a), s = Math.sin(a), u = (a - a0) * rm;
        const A = this.v(c * r0, y0, s * r0, c * nA[0], nA[1], s * nA[0], u, v0, s0), B = this.v(c * r1, y1, s * r1, c * nB[0], nB[1], s * nB[0], u, v0 + l, s1);
        if (k > 0) { if (r0 > 1e-5) this.tri(pa, B, A); if (r1 > 1e-5) this.tri(pa, pb, B); }
        pa = A; pb = B;
      }
      v0 += l;
    }
  }
  cyl(x: number, y: number, z: number, r: number, h: number, n = 12, o: { r1?: number; cap?: boolean; smooth?: boolean } = {}) {
    this.push().move(x, y, z);
    const r1 = o.r1 ?? r;
    this.lathe(o.cap === false ? [[r, 0], [r1, h]] : [[r, 0], [r1, h], [0, h]], n);
    this.pop();
  }
  ball(x: number, y: number, z: number, rx: number, ry = rx, rz = rx, w = 10, h = 7, o: { y0?: number; sh?: number } = {}) {
    this.push().move(x, y, z).scale(rx, ry, rz);
    const lo = o.y0 ?? -1, p: [number, number][] = [];
    for (let i = 0; i <= h; i++) { const a = Math.asin(lo) + ((Math.PI / 2 - Math.asin(lo)) * i) / h; p.push([Math.max(0, Math.cos(a)), Math.sin(a)]); }
    p[h][0] = 0; if (lo === -1) p[0][0] = 0;
    this.lathe(p, w, { smooth: true, sh: o.sh ? p.map(() => o.sh!) : undefined });
    this.pop();
  }
  /** Extrude a simple polygon [x,y] (CCW) along z from z0 to z1. */
  extrude(poly: [number, number][], z0: number, z1: number, o: { smooth?: boolean; back?: boolean; sh?: number } = {}) {
    const c = poly.map((p) => new Vector2(p[0], p[1]));
    if (ShapeUtils.area(c) < 0) { c.reverse(); }
    const f = ShapeUtils.triangulateShape(c, []), sh = o.sh ?? 1;
    const cap = (z: number, s: number) => {
      const ids = c.map((p) => this.v(p.x, p.y, z, 0, 0, s, p.x, p.y, sh));
      for (const t of f) if (s > 0) this.tri(ids[t[0]], ids[t[1]], ids[t[2]]); else this.tri(ids[t[2]], ids[t[1]], ids[t[0]]);
    };
    cap(z1, 1); if (o.back !== false) cap(z0, -1);
    const n = c.length;
    const en = c.map((p, i) => { const q = c[(i + 1) % n], l = p.distanceTo(q) || 1; return [(q.y - p.y) / l, -(q.x - p.x) / l]; });
    let u = 0;
    for (let i = 0; i < n; i++) {
      const p = c[i], q = c[(i + 1) % n], l = p.distanceTo(q);
      let a = en[i], b = en[i];
      if (o.smooth) {
        const pr = en[(i + n - 1) % n], nx = en[(i + 1) % n];
        if (pr[0] * a[0] + pr[1] * a[1] > 0.6) a = [a[0] + pr[0], a[1] + pr[1]];
        if (nx[0] * b[0] + nx[1] * b[1] > 0.6) b = [b[0] + nx[0], b[1] + nx[1]];
      }
      const A = this.v(p.x, p.y, z0, a[0], a[1], 0, u, z0, sh), B = this.v(p.x, p.y, z1, a[0], a[1], 0, u, z1, sh), C = this.v(q.x, q.y, z1, b[0], b[1], 0, u + l, z1, sh), D = this.v(q.x, q.y, z0, b[0], b[1], 0, u + l, z0, sh);
      this.quadI(A, D, C, B); u += l;
    }
  }
  /** Parametric grid surface; fn(u,v) in 0..1 → position. Normals by differences. */
  grid(nu: number, nv: number, fn: (u: number, v: number) => V3, o: { two?: boolean; uv?: (u: number, v: number) => [number, number]; sway?: (u: number, v: number) => number; sh?: (u: number, v: number) => number } = {}) {
    const e = 1e-3;
    const side = (sg: number) => {
      const ids: number[] = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = fn(u, v), a = fn(u + e, v), b = fn(u, v + e), a2 = fn(u - e, v), b2 = fn(u, v - e);
        const ux = a[0] - a2[0], uy = a[1] - a2[1], uz = a[2] - a2[2], wx = b[0] - b2[0], wy = b[1] - b2[1], wz = b[2] - b2[2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = (Math.hypot(nx, ny, nz) || 1) * sg;
        const t = o.uv ? o.uv(u, v) : [p[0] + p[2], p[1]];
        ids.push(this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, t[0], t[1], o.sh?.(u, v) ?? 1, o.sway?.(u, v) ?? 0));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1;
        if (sg > 0) this.quadI(ids[a], ids[b], ids[c], ids[d]); else this.quadI(ids[d], ids[c], ids[b], ids[a]);
      }
    };
    side(1); if (o.two !== false) side(-1);
  }

  /** Text on a surface: centre p, facing local +Z rotated by rot (rad about Y). The runtime renders it from the text atlas. */
  text(p: V3, w: number, h: number, text: string, style = 'plain', rot = 0) {
    const m = this.m;
    const P: V3 = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
    // yaw of the current transform's +Z
    const yaw = Math.atan2(m[2], m[10]);
    this.texts.push({ p: P, rot: yaw + rot, w, h, text, style });
  }

  done(): Model { return { solid: this.solid.finish(), cut: this.cut.finish(), glass: this.glass.finish(), texts: this.texts }; }
}

export interface Model { solid: Mesh | null; cut: Mesh | null; glass: Mesh | null; texts: TextSlot[] }
