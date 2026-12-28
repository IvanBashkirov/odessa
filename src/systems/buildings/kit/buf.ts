// Growable vertex buffers used by every builder. No three.js: runs in workers.
export type V3 = [number, number, number];
export type RGB = [number, number, number]; // sRGB 0..1

/** Texture array layers (order = LAYER_TEX in materials.ts). */
export const LAYERS = ['plaster', 'plaster_worn', 'limestone_blocks', 'whitewash', 'stucco_white', 'stone_rusticated', 'brick_red', 'brick_silicate', 'panel_gravel', 'concrete', 'tile_mosaic', 'corrugated_metal', 'wood_planks', 'metal_painted', 'roof_tin', 'roof_slate_wavy', 'roof_tile', 'roof_bitumen', 'rusty_metal', 'ivy', 'paving_tiles', 'lava_slabs', 'asphalt_patched'] as const;
export type LayerName = (typeof LAYERS)[number];
export const LY = Object.fromEntries(LAYERS.map((n, i) => [n, i])) as Record<LayerName, number>;

/** Surface: texture layer + tint + weathering amount (0..1: streaks, dirt, fallen plaster) */
export interface Mat { l: number; c: RGB; w?: number; /** 0..1 extra gloss */ g?: number; /** 0..1 fallen plaster (drawn by the shader: see DECAY in materials.ts) */ d?: number }

/** bay width x25, bays, window width x50, sill x50, ground storey x25, storey x25, storeys, seed */
export type Zone = readonly number[];
export const NOZONE: Zone = [0, 0, 0, 0, 0, 0, 0, 0];

export class Buf {
  pos: Float32Array; nor: Int8Array; uv: Float32Array; col: Uint8Array; aux: Uint8Array; idx: Uint32Array; ext: Float32Array | null; /** per vertex: the window grid of the wall it belongs to (Zone) */ zon: Uint8Array | null; zone: Zone = NOZONE;
  nv = 0; ni = 0;
  constructor(cap = 4096, ext = false, zon = false) {
    this.zon = zon ? new Uint8Array(cap * 8) : null;
    this.pos = new Float32Array(cap * 3); this.nor = new Int8Array(cap * 4); this.uv = new Float32Array(cap * 2); this.col = new Uint8Array(cap * 4); this.aux = new Uint8Array(cap * 4); this.idx = new Uint32Array(cap * 2);
    this.ext = ext ? new Float32Array(cap * 2) : null;
  }
  private grow() {
    const g = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(a: T): T => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b; };
    this.pos = g(this.pos); this.nor = g(this.nor); this.uv = g(this.uv); this.col = g(this.col); this.aux = g(this.aux); if (this.ext) this.ext = g(this.ext); if (this.zon) this.zon = g(this.zon);
  }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: RGB, ao: number, a0: number, a1: number, a2: number, a3: number, e0 = 0, e1 = 0): number {
    const i = this.nv; if ((i + 1) * 3 > this.pos.length) this.grow();
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nor[i * 4] = Math.round(nx * 127); this.nor[i * 4 + 1] = Math.round(ny * 127); this.nor[i * 4 + 2] = Math.round(nz * 127);
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    const o = i * 4; this.col[o] = c[0] * 255; this.col[o + 1] = c[1] * 255; this.col[o + 2] = c[2] * 255; this.col[o + 3] = ao < 0 ? 0 : ao > 1 ? 255 : ao * 255;
    this.aux[o] = a0; this.aux[o + 1] = a1; this.aux[o + 2] = a2; this.aux[o + 3] = a3;
    if (this.ext) { this.ext[i * 2] = e0; this.ext[i * 2 + 1] = e1; }
    if (this.zon) this.zon.set(this.zone, i * 8);
    this.nv++; return i;
  }
  tri(a: number, b: number, c: number) { if (this.ni + 3 > this.idx.length) { const b2 = new Uint32Array(this.idx.length * 2); b2.set(this.idx); this.idx = b2; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  q4(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  /** trimmed copies + transfer list */
  done() {
    if (!this.nv) return null;
    return { nv: this.nv, ni: this.ni, pos: this.pos.slice(0, this.nv * 3), nor: this.nor.slice(0, this.nv * 4), uv: this.uv.slice(0, this.nv * 2), col: this.col.slice(0, this.nv * 4), aux: this.aux.slice(0, this.nv * 4), ext: this.ext ? this.ext.slice(0, this.nv * 2) : null, zon: this.zon ? this.zon.slice(0, this.nv * 8) : null, idx: this.nv < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni) };
  }
}
export type BufData = NonNullable<ReturnType<Buf['done']>>;

/**
 * Wall-local frame: x runs to the RIGHT as seen from outside, y is world height, z points outwards.
 * Built from ring edge a→b (outer rings: signed area > 0), so x = len − (distance from a).
 */
export class Frame {
  ox: number; oz: number; rx: number; rz: number; nx: number; nz: number; len: number;
  constructor(ax: number, az: number, bx: number, bz: number) {
    const dx = bx - ax, dz = bz - az; const l = Math.hypot(dx, dz) || 1e-6;
    this.len = l; this.ox = bx; this.oz = bz; this.rx = -dx / l; this.rz = -dz / l; this.nx = dz / l; this.nz = -dx / l;
  }
  X(x: number, z: number) { return this.ox + this.rx * x + this.nx * z; }
  Z(x: number, z: number) { return this.oz + this.rz * x + this.nz * z; }
}

/** Solid-surface writer: aux = [layer, weather, gloss, 0]; uv in metres. */
export class Solid {
  b: Buf; /** second ring (> 60 m): small parts lose their sides, thin things disappear */ lite = false;
  constructor(cap = 16384) { this.b = new Buf(cap, false, true); }
  /** general quad, CCW seen from the front. uv = metres. ao per corner or single */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, m: Mat, uv?: [number, number, number, number, number, number, number, number], ao: number | [number, number, number, number] = 1) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], wx = p3[0] - p0[0], wy = p3[1] - p0[1], wz = p3[2] - p0[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    if (!uv) { const lu = Math.hypot(ux, uy, uz), lw = Math.hypot(wx, wy, wz); uv = [0, 0, lu, 0, lu, lw, 0, lw]; }
    const A = typeof ao === 'number' ? [ao, ao, ao, ao] : ao; const w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255; const b = this.b;
    const i = b.v(p0[0], p0[1], p0[2], nx, ny, nz, uv[0], uv[1], m.c, A[0], m.l, w, g, dc);
    b.v(p1[0], p1[1], p1[2], nx, ny, nz, uv[2], uv[3], m.c, A[1], m.l, w, g, dc);
    b.v(p2[0], p2[1], p2[2], nx, ny, nz, uv[4], uv[5], m.c, A[2], m.l, w, g, dc);
    b.v(p3[0], p3[1], p3[2], nx, ny, nz, uv[6], uv[7], m.c, A[3], m.l, w, g, dc);
    b.q4(i, i + 1, i + 2, i + 3);
  }
  tri(p0: V3, p1: V3, p2: V3, m: Mat, uv: [number, number, number, number, number, number], ao = 1) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], wx = p2[0] - p0[0], wy = p2[1] - p0[1], wz = p2[2] - p0[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255; const b = this.b;
    const i = b.v(p0[0], p0[1], p0[2], nx, ny, nz, uv[0], uv[1], m.c, ao, m.l, w, g, dc); b.v(p1[0], p1[1], p1[2], nx, ny, nz, uv[2], uv[3], m.c, ao, m.l, w, g, dc); b.v(p2[0], p2[1], p2[2], nx, ny, nz, uv[4], uv[5], m.c, ao, m.l, w, g, dc);
    b.tri(i, i + 1, i + 2);
  }
  /** wall-parallel rectangle facing outwards at depth z (v = height above `yv`, so horizontal features line up) */
  face(f: Frame, x0: number, x1: number, y0: number, y1: number, z: number, m: Mat, yv = 0, ao0 = 1, ao1 = 1) {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3) return; const b = this.b, w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255;
    const X0 = f.X(x0, z), Z0 = f.Z(x0, z), X1 = f.X(x1, z), Z1 = f.Z(x1, z);
    const i = b.v(X0, y0, Z0, f.nx, 0, f.nz, x0, y0 - yv, m.c, ao0, m.l, w, g, dc); b.v(X1, y0, Z1, f.nx, 0, f.nz, x1, y0 - yv, m.c, ao0, m.l, w, g, dc); b.v(X1, y1, Z1, f.nx, 0, f.nz, x1, y1 - yv, m.c, ao1, m.l, w, g, dc); b.v(X0, y1, Z0, f.nx, 0, f.nz, x0, y1 - yv, m.c, ao1, m.l, w, g, dc);
    b.q4(i, i + 1, i + 2, i + 3);
  }
  /** same with sloped bottom edge (ground line): y0 at x0, y0b at x1 */
  faceSlope(f: Frame, x0: number, x1: number, y0: number, y0b: number, y1: number, z: number, m: Mat, yv = 0, ao0 = 1, ao1 = 1) {
    const b = this.b, w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255; const X0 = f.X(x0, z), Z0 = f.Z(x0, z), X1 = f.X(x1, z), Z1 = f.Z(x1, z);
    const i = b.v(X0, y0, Z0, f.nx, 0, f.nz, x0, y0 - yv, m.c, ao0, m.l, w, g, dc); b.v(X1, y0b, Z1, f.nx, 0, f.nz, x1, y0b - yv, m.c, ao0, m.l, w, g, dc); b.v(X1, y1, Z1, f.nx, 0, f.nz, x1, y1 - yv, m.c, ao1, m.l, w, g, dc); b.v(X0, y1, Z0, f.nx, 0, f.nz, x0, y1 - yv, m.c, ao1, m.l, w, g, dc);
    b.q4(i, i + 1, i + 2, i + 3);
  }
  /** wall-local point */
  p(f: Frame, x: number, y: number, z: number): V3 { return [f.X(x, z), y, f.Z(x, z)]; }
  /**
   * Box in wall space. sides: any of f(ront) l(eft) r(ight) t(op) b(ottom) k(back); default 'flrtb'.
   */
  box(f: Frame, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Mat, sides = 'flrtb', ao = 1, aoBottom = ao * 0.72) {
    if (this.lite) { const w = x1 - x0, h = y1 - y0, d = Math.abs(z1 - z0); if (w * h < 0.03 && d * Math.max(w, h) < 0.12) return; if (d < 0.2) sides = sides.replace(/[lrk]/g, ''); if (d < 0.1) sides = sides.replace(/[tb]/g, ''); }
    const p = (x: number, y: number, z: number): V3 => [f.X(x, z), y, f.Z(x, z)];
    for (const s of sides) switch (s) {
      case 'f': this.face(f, x0, x1, y0, y1, z1, m, 0, ao * 0.96, ao); break;
      case 'k': this.quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), m, undefined, ao * 0.9); break;
      case 'l': this.quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), m, [z0, y0, z1, y0, z1, y1, z0, y1], [ao * 0.8, ao, ao, ao * 0.8]); break;
      case 'r': this.quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), m, [z1, y0, z0, y0, z0, y1, z1, y1], [ao, ao * 0.8, ao * 0.8, ao]); break;
      case 't': this.quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), m, [x0, z1, x1, z1, x1, z0, x0, z0], ao); break;
      case 'b': this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), m, [x0, z0, x1, z0, x1, z1, x0, z1], [aoBottom * 0.8, aoBottom * 0.8, aoBottom, aoBottom]); break;
    }
  }
  /**
   * Extrude a moulding profile along the wall. pts = [z, y] pairs from bottom to top (outline as seen from the right side).
   * ml / mr: mitre factor at the left / right end (extra x per unit z; 0 = square end). cap ends when requested.
   */
  profile(f: Frame, x0: number, x1: number, y: number, pts: number[], m: Mat, ml = 0, mr = 0, capL = false, capR = false, ao = 1) {
    if (this.lite && pts.length > 8) { let k = 0; for (let i = 0; i < pts.length; i += 2) if (pts[i] > pts[k] + 1e-6) k = i; let e = k; while (e + 2 < pts.length && pts[e + 2] >= pts[k] - 1e-6) e += 2; pts = [pts[0], pts[1], pts[k], pts[k + 1], pts[e], pts[e + 1], pts[pts.length - 2], pts[pts.length - 1]]; if (pts[2] < 0.2) capL = capR = false; if (pts[2] < 0.1) return this.quad(this.p(f, x0 - ml * pts[2], y + pts[1], pts[2]), this.p(f, x1 + mr * pts[2], y + pts[1], pts[2]), this.p(f, x1 + mr * pts[2], y + pts[7], pts[2]), this.p(f, x0 - ml * pts[2], y + pts[7], pts[2]), m, undefined, ao); }
    const n = pts.length / 2; let v = 0;
    for (let i = 0; i + 1 < n; i++) {
      const za = pts[i * 2], ya = pts[i * 2 + 1], zb = pts[i * 2 + 2], yb = pts[i * 2 + 3]; const l = Math.hypot(zb - za, yb - ya); if (l < 1e-4) continue;
      const down = zb > za && Math.abs(yb - ya) < (zb - za) * 1.2; const a0 = down ? ao * 0.62 : ao, a1 = down ? ao * 0.8 : ao;
      this.quad(this.p(f, x0 - ml * za, y + ya, za), this.p(f, x1 + mr * za, y + ya, za), this.p(f, x1 + mr * zb, y + yb, zb), this.p(f, x0 - ml * zb, y + yb, zb), m, [x0, v, x1, v, x1, v + l, x0, v + l], [a0, a0, a1, a1]); v += l;
    }
    const cap = (x: number, right: boolean) => { // fan
      for (let i = 1; i + 1 < n; i++) { const a = this.p(f, x, y + pts[1], pts[0]), b = this.p(f, x, y + pts[i * 2 + 1], pts[i * 2]), c = this.p(f, x, y + pts[i * 2 + 3], pts[i * 2 + 2]); if (right) this.tri(a, c, b, m, [0, 0, .1, .1, 0, .1], ao * 0.9); else this.tri(a, b, c, m, [0, 0, .1, .1, 0, .1], ao * 0.9); } };
    if (capL) cap(x0, false); if (capR) cap(x1, true);
  }
  /** vertical n-gon cylinder / cone frustum around a world-space axis */
  cyl(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, n: number, m: Mat, top = true, ao0 = 0.8, a0 = 0, a1 = Math.PI * 2) {
    if (this.lite) { if (Math.max(r0, r1) < 0.15) return; n = Math.min(n, 8); }
    const s0 = this.b.nv; const w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255; const per = r0 * (a1 - a0), sl = (r0 - r1) / Math.max(0.01, y1 - y0), k = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, c = Math.cos(a), s = Math.sin(a); this.b.v(cx + c * r0, y0, cz + s * r0, c * k, sl * k, s * k, (per * i) / n, y0, m.c, ao0, m.l, w, g, dc); this.b.v(cx + c * r1, y1, cz + s * r1, c * k, sl * k, s * k, (per * i) / n, y1, m.c, 1, m.l, w, g, dc); }
    for (let i = 0; i < n; i++) { const a = s0 + i * 2; this.b.q4(a, a + 1, a + 3, a + 2); }
    if (top && r1 > 0.01) { const c = this.b.v(cx, y1, cz, 0, 1, 0, 0, 0, m.c, 1, m.l, w, g, dc); const s1 = this.b.nv; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; this.b.v(cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1, 0, 1, 0, Math.cos(a) * r1, Math.sin(a) * r1, m.c, 1, m.l, w, g, dc); } for (let i = 0; i < n; i++) this.b.tri(c, s1 + i + 1, s1 + i); }
  }
  /** thin tube between two points (pipes, rails): n-sided, no caps */
  tube(a: V3, c: V3, r: number, m: Mat, n = 5, ao = 1) {
    if (this.lite) { if (r < 0.03) return; n = 3; }
    let dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2]; const l = Math.hypot(dx, dy, dz); if (l < 1e-4) return; dx /= l; dy /= l; dz /= l;
    let ux = Math.abs(dy) > 0.9 ? 1 : 0, uy = Math.abs(dy) > 0.9 ? 0 : 1, uz = 0; const d = ux * dx + uy * dy; ux -= d * dx; uy -= d * dy; uz -= d * dz; const lu = Math.hypot(ux, uy, uz); ux /= lu; uy /= lu; uz /= lu;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux; const w = (m.w ?? 0) * 255, g = (m.g ?? 0) * 255, dc = (m.d ?? 0) * 255; const s0 = this.b.nv;
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t); const nx = ux * cs + vx * sn, ny = uy * cs + vy * sn, nz = uz * cs + vz * sn; this.b.v(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, 0, (i / n) * 6.28 * r, m.c, ao, m.l, w, g, dc); this.b.v(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r, nx, ny, nz, l, (i / n) * 6.28 * r, m.c, ao, m.l, w, g, dc); }
    for (let i = 0; i < n; i++) { const q = s0 + i * 2; this.b.q4(q, q + 2, q + 3, q + 1); }
  }
}
export const hex = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
export const mul = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
