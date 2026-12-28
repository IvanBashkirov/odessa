// Statues as signed-distance sculptures: blend primitives like clay, mesh them with surface nets.
// Build a figure in metres at its real size; use `sculpt(mason, field, bounds, cell)`; 0.02–0.03 m cells for a 2 m figure.
import type { Mason, V3 } from './mason';

export type Sdf = (x: number, y: number, z: number) => number;
export interface Bounds { min: V3; max: V3 }

export const smin = (a: number, b: number, k: number) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export const S = {
  sphere: (c: V3, r: number): Sdf => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r,
  ellipsoid: (c: V3, r: V3): Sdf => (x, y, z) => {
    const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d);
    const k1 = Math.hypot(a / r[0], b / r[1], d / r[2]);
    return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
  },
  /** tapered limb from a (radius ra) to b (radius rb) */
  limb: (a: V3, b: V3, ra: number, rb = ra): Sdf => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz || 1e-9;
    return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * dx + py * dy + pz * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); };
  },
  /** limb with elliptical section (sx,sz scale the x/z extent) — torsos, skirts, drapery masses */
  loft: (secs: { y: number; x?: number; z?: number; rx: number; rz: number }[]): Sdf => {
    const s = secs.slice().sort((p, q) => p.y - q.y), y0 = s[0].y, y1 = s[s.length - 1].y;
    return (x, y, z) => {
      const yy = y < y0 ? y0 : y > y1 ? y1 : y; let i = 0; while (i < s.length - 2 && yy > s[i + 1].y) i++;
      const a = s[i], b = s[i + 1]; let t = (yy - a.y) / (b.y - a.y || 1); t = t * t * (3 - 2 * t);
      const rx = a.rx + (b.rx - a.rx) * t, rz = a.rz + (b.rz - a.rz) * t, cx = (a.x ?? 0) + ((b.x ?? 0) - (a.x ?? 0)) * t, cz = (a.z ?? 0) + ((b.z ?? 0) - (a.z ?? 0)) * t;
      const k = Math.hypot((x - cx) / rx, (z - cz) / rz), side = (k - 1) * Math.min(rx, rz) * 0.9, cap = Math.abs(y - yy);
      return cap > 0 ? Math.hypot(Math.max(0, side), cap) + Math.min(0, Math.max(side, -cap)) : side;
    };
  },
  box: (c: V3, h: V3, r = 0): Sdf => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; },
  union: (k: number, ...f: Sdf[]): Sdf => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; },
  cut: (a: Sdf, b: Sdf, k = 0.01): Sdf => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k),
  /** add relief: positive amount = outward */
  relief: (a: Sdf, f: (x: number, y: number, z: number) => number): Sdf => (x, y, z) => { const d = a(x, y, z); return d > 0.25 ? d : d - f(x, y, z); },
  move: (a: Sdf, t: V3, ry = 0, s = 1): Sdf => { const c = Math.cos(ry), n = Math.sin(ry); return (x, y, z) => { const X = (x - t[0]) / s, Z = (z - t[2]) / s; return a(X * c - Z * n, (y - t[1]) / s, X * n + Z * c) * s; }; },
  mirrorX: (a: Sdf): Sdf => (x, y, z) => a(Math.abs(x), y, z),
};
/** Folds of cloth: ridges running along `dir` (roughly down the body). Use as S.relief amount. */
export function folds(amp: number, freq: number, twist = 0, y0 = -1e9, y1 = 1e9, phase = 0) {
  return (x: number, y: number, z: number) => {
    if (y < y0 || y > y1) return 0;
    const a = Math.atan2(x, z) * freq + y * twist + phase + Math.sin(y * 3.1 + x * 4) * 0.5, s = Math.sin(a), e = Math.min(1, (y - y0) * 8, (y1 - y) * 8);
    return amp * e * (s * 0.7 + 0.3 * Math.sin(a * 2.3 + 1.3) - 0.2);
  };
}
/** Head of ≈ 0.24 m height centred at c facing +z: planes for brow, nose, chin. Scale with s. */
export function head(c: V3, s = 1, o: { hair?: 'short' | 'curly' | 'long' | 'none'; beard?: boolean; whiskers?: boolean; turn?: number } = {}): Sdf {
  const parts: Sdf[] = [S.ellipsoid([0, 0.03, -0.012], [0.078, 0.098, 0.098]), S.ellipsoid([0, -0.045, 0.018], [0.058, 0.075, 0.07]), S.ellipsoid([0, -0.1, 0.062], [0.024, 0.02, 0.022])];
  const nose = S.limb([0, 0.022, 0.082], [0, -0.028, 0.106], 0.009, 0.015), brow = S.limb([-0.038, 0.036, 0.072], [0.038, 0.036, 0.072], 0.012), lips = S.ellipsoid([0, -0.064, 0.08], [0.024, 0.009, 0.012]);
  const skull = S.union(0.05, ...parts), eyes = S.mirrorX(S.ellipsoid([0.031, 0.014, 0.088], [0.019, 0.011, 0.018]));
  const face = S.union(0.018, skull, nose, brow, lips), ears = S.mirrorX(S.ellipsoid([0.08, -0.005, -0.008], [0.012, 0.03, 0.02]));
  let f = S.union(0.01, S.cut(face, eyes, 0.012), ears);
  if (o.hair !== 'none') {
    const curl = o.hair === 'curly' ? 0.013 : 0.005, hair = S.cut(S.relief(S.ellipsoid([0, 0.05, -0.022], [0.094, 0.098, o.hair === 'long' ? 0.115 : 0.106]), (x, y, z) => curl * (Math.sin(x * 105 + 1) * Math.sin(y * 98) + Math.sin(z * 110 + x * 40)) * 0.6), S.box([0, -0.02, 0.13], [0.075, 0.09, 0.07], 0.03), 0.02);
    f = S.union(0.012, f, hair);
    if (o.whiskers) f = S.union(0.015, f, S.relief(S.mirrorX(S.ellipsoid([0.066, -0.045, 0.02], [0.024, 0.056, 0.034])), (x, y, z) => 0.004 * Math.sin(y * 150 + z * 90)));
    if (o.hair === 'long') f = S.union(0.02, f, S.ellipsoid([0, -0.05, -0.07], [0.08, 0.1, 0.06]));
  }
  if (o.beard) f = S.union(0.02, f, S.relief(S.ellipsoid([0, -0.11, 0.045], [0.055, 0.07, 0.045]), (x, y) => 0.005 * Math.sin(x * 140 + Math.sin(y * 60))));
  return S.move(f, c, o.turn ?? 0, s);
}

/** Mesh a field with naive surface nets into the mason (current transform, material, colour). Returns triangle count.
 *  Cavities are darkened by sampling the field along the normal (sculptural AO). */
export function sculpt(b: Mason, f: Sdf, bounds: Bounds, cell: number, o: { ao?: number; mul?: number } = {}): number {
  const key = fieldKey(f, bounds, cell, o.ao ?? 1); let m = baked.get(key);
  if (!m) { m = carve(f, bounds, cell, o.ao ?? 1); (globalThis as any).__carved?.set(key, { m, bounds }); }
  const { P, N, A, I } = m, id = new Int32Array(A.length), mul = o.mul ?? 1;
  for (let i = 0, t = 0; i < id.length; i++, t += 3) id[i] = b.vert(P[t], P[t + 1], P[t + 2], N[t], N[t + 1], N[t + 2], undefined, undefined, A[i] * mul);
  for (let i = 0; i < I.length; i += 3) b.tri(id[I[i]], id[I[i + 1]], id[I[i + 2]]);
  return I.length / 3;
}

// ── Carving takes 0.1 to 0.5 s a figure on the main thread, so finished figures ship in public/assets/models/landmarks-sculpt.bin.gz, found by a hash of
// the field itself: change a figure and it is simply carved live again until the file is rebuilt (data/work/primorsky/sculpt-pack.sh).
interface Carved { P: ArrayLike<number>; N: ArrayLike<number>; A: ArrayLike<number>; I: ArrayLike<number> }
const baked = new Map<string, Carved>();
function fieldKey(f: Sdf, { min, max }: Bounds, cell: number, ao: number): string {
  let h = 0x811c9dc5, g = 0x9e3779b9; const add = (v: number) => { const q = Math.round(v * 2000) | 0; h = Math.imul(h ^ q, 0x01000193); g = Math.imul(g ^ (q + (h >>> 15)), 0x85ebca6b); };
  for (const v of [...min, ...max, cell * 100, ao]) add(v);
  for (let k = 0; k < 9; k++) for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) add(f(min[0] + (max[0] - min[0]) * (i + 0.5) / 9, min[1] + (max[1] - min[1]) * (j + 0.5) / 9, min[2] + (max[2] - min[2]) * (k + 0.5) / 9));
  return (h >>> 0).toString(36) + (g >>> 0).toString(36);
}
/** File: u32 count, then per figure: key (16 bytes), u32 vertices, u32 indices, 6 floats of bounds, u16 positions ×3, i16 normals ×3, u8 ao, pad to 4, u32 indices. */
export async function loadCarved(url: string): Promise<void> {
  try {
    const r = await fetch(url); if (!r.ok || !r.body) return;
    const raw = new Uint8Array(await r.arrayBuffer()), zip = raw[0] === 0x1f && raw[1] === 0x8b; // a server may already have unpacked it
    const buf = zip ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer, d = new DataView(buf); let o = 4;
    for (let n = d.getUint32(0, true); n--;) {
      const key = String.fromCharCode(...new Uint8Array(buf, o, 16)).replace(/ +$/, ''), nv = d.getUint32(o + 16, true), ni = d.getUint32(o + 20, true), b = new Float32Array(buf, o + 24, 6); o += 48;
      const p = new Uint16Array(buf, o, nv * 3); o += nv * 6; const q = new Int16Array(buf, o, nv * 3); o += nv * 6; const a = new Uint8Array(buf, o, nv); o = (o + nv + 3) & ~3; const I = new Uint32Array(buf, o, ni); o += ni * 4;
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv); for (let i = 0; i < nv * 3; i++) { P[i] = b[i % 3] + (p[i] / 65535) * (b[3 + (i % 3)] - b[i % 3]); N[i] = q[i] / 32767; } for (let i = 0; i < nv; i++) A[i] = a[i] / 255;
      baked.set(key, { P, N, A, I });
    }
  } catch (e) { console.warn('[landmarks] sculpt.bin', e); }
}
/** the file's bytes from what this page has carved so far (tool only) */
export function packCarved(all: Map<string, { m: Carved; bounds: Bounds }>): Uint8Array {
  let size = 4; for (const { m } of all.values()) size += 48 + m.A.length * 12 + ((m.A.length + 3) & ~3) + m.I.length * 4;
  const buf = new ArrayBuffer(size), d = new DataView(buf); d.setUint32(0, all.size, true); let o = 4;
  for (const [key, { m, bounds: { min, max } }] of all) { const nv = m.A.length, ni = m.I.length; new Uint8Array(buf, o, 16).set([...key.padEnd(16)].map((c) => c.charCodeAt(0))); d.setUint32(o + 16, nv, true); d.setUint32(o + 20, ni, true);
    // half a cell of slack: a vertex may sit on the very edge
    const lo = [0, 1, 2].map((c) => min[c] - 0.5), hi = [0, 1, 2].map((c) => max[c] + 0.5); new Float32Array(buf, o + 24, 6).set([...lo, ...hi]); o += 48;
    const p = new Uint16Array(buf, o, nv * 3); o += nv * 6; const q = new Int16Array(buf, o, nv * 3); o += nv * 6; const a = new Uint8Array(buf, o, nv); o = (o + nv + 3) & ~3; const I = new Uint32Array(buf, o, ni); o += ni * 4;
    for (let i = 0; i < nv * 3; i++) { const c = i % 3; p[i] = Math.round(((m.P[i] - lo[c]) / (hi[c] - lo[c])) * 65535); q[i] = Math.round(m.N[i] * 32767); } for (let i = 0; i < nv; i++) a[i] = Math.round(m.A[i] * 255); I.set(m.I as any); }
  return new Uint8Array(buf);
}

function carve(f: Sdf, bounds: Bounds, cell: number, aoK: number): Carved {
  const P: number[] = [], N: number[] = [], A: number[] = [], I: number[] = [];
  const { min, max } = bounds, nx = Math.ceil((max[0] - min[0]) / cell) + 1, ny = Math.ceil((max[1] - min[1]) / cell) + 1, nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const D = new Float32Array(nx * ny * nz).fill(1), B = 6, rad = B * cell * 0.87 * 1.7, id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const live: [number, number, number][] = [];
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell);
    const far = Math.abs(d) > rad + cell, i1 = Math.min(nx, i + B), j1 = Math.min(ny, j + B), k1 = Math.min(nz, k + B);
    if (!far) live.push([i, j, k]);
    for (let c = k; c < k1; c++) for (let q = j; q < j1; q++) for (let p = i; p < i1; p++) D[id(p, q, c)] = far ? d : f(min[0] + p * cell, min[1] + q * cell, min[2] + c * cell);
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), e = cell * 0.6;
  const cx = [0, 1, 0, 1, 0, 1, 0, 1], cy = [0, 0, 1, 1, 0, 0, 1, 1], cz = [0, 0, 0, 0, 1, 1, 1, 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const quad = (a: number, q: number, c: number, d: number, flip: boolean) => { if (a < 0 || q < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, q, a, d, c); else I.push(a, q, c, a, c, d); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) if (D[id(i + cx[c], j + cy[c], k + cz[c])] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [p, q] of E) {
      if (((mask >> p) & 1) === ((mask >> q) & 1)) continue;
      const a = D[id(i + cx[p], j + cy[p], k + cz[p])], c = D[id(i + cx[q], j + cy[q], k + cz[q])], t = a / (a - c);
      x += cx[p] + (cx[q] - cx[p]) * t; y += cy[p] + (cy[q] - cy[p]) * t; z += cz[p] + (cz[q] - cz[p]) * t; n++;
    }
    const X = min[0] + (i + x / n) * cell, Y = min[1] + (j + y / n) * cell, Z = min[2] + (k + z / n) * cell;
    let gx = f(X + e, Y, Z) - f(X - e, Y, Z), gy = f(X, Y + e, Z) - f(X, Y - e, Z), gz = f(X, Y, Z + e) - f(X, Y, Z - e);
    if (Math.hypot(gx, gy, gz) < e * 0.02) { // paper-thin sheet: both sides cancel out, take the slope of the cell's corners instead (a zero normal is NaN in the shader)
      gx = gy = gz = 0; for (let c = 0; c < 8; c++) { const v = D[id(i + cx[c], j + cy[c], k + cz[c])]; gx += v * (cx[c] - 0.5); gy += v * (cy[c] - 0.5); gz += v * (cz[c] - 0.5); }
      if (!(Math.hypot(gx, gy, gz) > 1e-9)) gy = -1;
    }
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    const h = 0.05, ao = Math.min(1, Math.max(0.35, 1 - aoK * (1 - Math.min(1, Math.max(0, f(X + gx * h, Y + gy * h, Z + gz * h) / h))) * 0.8));
    V[id(i, j, k)] = A.length; P.push(X, Y, Z); N.push(gx, gy, gz); A.push(ao);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], !s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], !s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], !s);
  }
  return { P, N, A, I };
}
