// Raster helpers on the terrain grid (row-major, row 0 = north).
import { WORLD_BOUNDS } from '../../../src/shared/coords.ts';

export const CELL = 8;
export const MARGIN = 2000;
const dn = (v: number) => Math.floor(v / 256) * 256, up = (v: number) => Math.ceil(v / 256) * 256;
export const G = (() => {
  const minX = dn(WORLD_BOUNDS.minX - MARGIN), maxX = up(WORLD_BOUNDS.maxX + MARGIN);
  const minZ = dn(WORLD_BOUNDS.minZ - MARGIN), maxZ = up(WORLD_BOUNDS.maxZ + MARGIN);
  const cols = (maxX - minX) / CELL + 1, rows = (maxZ - minZ) / CELL + 1;
  return { minX, minZ, maxX, maxZ, cols, rows, n: cols * rows };
})();
export type Grid = Float32Array;
export const cx = (x: number) => (x - G.minX) / CELL;
export const cz = (z: number) => (z - G.minZ) / CELL;
export const xOf = (c: number) => G.minX + c * CELL;
export const zOf = (r: number) => G.minZ + r * CELL;

/** Even-odd scanline fill of rings (flat [x,z,...]); calls set(index) for every node inside. */
export function fillRings(rings: ArrayLike<number>[], set: (i: number) => void, cell = CELL, cols = G.cols, rows = G.rows) {
  let z0 = Infinity, z1 = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < z0) z0 = r[i]; if (r[i] > z1) z1 = r[i]; }
  const r0 = Math.max(0, Math.ceil((z0 - G.minZ) / cell)), r1 = Math.min(rows - 1, Math.floor((z1 - G.minZ) / cell));
  if (r1 < r0) return;
  const xs: number[][] = Array.from({ length: r1 - r0 + 1 }, () => []);
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      let ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1];
      if (az === bz) continue;
      if (az > bz) { let t = ax; ax = bx; bx = t; t = az; az = bz; bz = t; }
      const a = Math.max(r0, Math.ceil((az - G.minZ) / cell)), b = Math.min(r1, Math.ceil((bz - G.minZ) / cell) - 1);
      for (let k = a; k <= b; k++) { const z = G.minZ + k * cell; xs[k - r0].push(ax + ((z - az) / (bz - az)) * (bx - ax)); }
    }
  }
  for (let k = 0; k < xs.length; k++) {
    const s = xs[k].sort((a, b) => a - b);
    for (let i = 0; i + 1 < s.length; i += 2) {
      const a = Math.max(0, Math.ceil((s[i] - G.minX) / cell)), b = Math.min(cols - 1, Math.floor((s[i + 1] - G.minX) / cell));
      const o = (k + r0) * cols;
      for (let c = a; c <= b; c++) set(o + c);
    }
  }
}

/** Visit nodes within `rad` metres of a polyline: visit(index, distance, t along [m], segIndex, side>0 = right of travel). */
export function nearLine(line: ArrayLike<number>, rad: number, visit: (i: number, d: number, along: number, side: number) => void, cell = CELL, cols = G.cols, rows = G.rows) {
  let acc = 0;
  for (let k = 0; k + 3 < line.length; k += 2) {
    const ax = line[k], az = line[k + 1], bx = line[k + 2], bz = line[k + 3];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz; if (!L2) continue;
    const L = Math.sqrt(L2);
    const c0 = Math.max(0, Math.ceil((Math.min(ax, bx) - rad - G.minX) / cell)), c1 = Math.min(cols - 1, Math.floor((Math.max(ax, bx) + rad - G.minX) / cell));
    const r0 = Math.max(0, Math.ceil((Math.min(az, bz) - rad - G.minZ) / cell)), r1 = Math.min(rows - 1, Math.floor((Math.max(az, bz) + rad - G.minZ) / cell));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = G.minX + c * cell, z = G.minZ + r * cell;
      let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - ax - t * dx, ez = z - az - t * dz, d = Math.sqrt(ex * ex + ez * ez);
      if (d <= rad) visit(r * cols + c, d, acc + t * L, dx * (z - az) - dz * (x - ax));
    }
    acc += L;
  }
}

/** Euclidean distance (metres) to the nearest node where mask is true. Exact (Felzenszwalb). */
export function edt(inside: (i: number) => boolean, cols = G.cols, rows = G.rows, cell = CELL): Float32Array {
  const INF = 1e12, n = Math.max(cols, rows);
  const out = new Float32Array(cols * rows);
  for (let i = 0; i < out.length; i++) out[i] = inside(i) ? 0 : INF;
  const f = new Float64Array(n), v = new Int32Array(n), zz = new Float64Array(n + 1);
  const pass = (len: number, off: number, step: number) => {
    for (let q = 0; q < len; q++) f[q] = out[off + q * step];
    let k = 0; v[0] = 0; zz[0] = -INF; zz[1] = INF;
    for (let q = 1; q < len; q++) {
      let s: number;
      for (;;) { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); if (s <= zz[k] && k > 0) k--; else break; }
      if (s <= zz[k]) { v[0] = q; zz[1] = INF; k = 0; continue; }
      k++; v[k] = q; zz[k] = s; zz[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (zz[k + 1] < q) k++; const d = q - v[k]; out[off + q * step] = d * d + f[v[k]]; }
  };
  for (let c = 0; c < cols; c++) pass(rows, c, cols);
  for (let r = 0; r < rows; r++) pass(cols, r * cols, 1);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1e6, Math.sqrt(out[i]) * cell);
  return out;
}

/** Separable gaussian (3 box passes) with optional weights (normalised convolution). */
export function blur(src: Float32Array, sigma: number, w?: Float32Array, cols = G.cols, rows = G.rows, cell = CELL): Float32Array {
  const s = sigma / cell;
  const rad = Math.max(1, Math.round((Math.sqrt(4 * s * s + 1) - 1) / 2));
  let a: Float32Array = new Float32Array(src.length);
  if (w) for (let i = 0; i < a.length; i++) a[i] = src[i] * w[i]; else a.set(src);
  let b: Float32Array | null = w ? new Float32Array(w) : null;
  for (let k = 0; k < 3; k++) { a = box(a, rad, cols, rows); if (b) b = box(b, rad, cols, rows); }
  if (b) for (let i = 0; i < a.length; i++) a[i] = b[i] > 1e-5 ? a[i] / b[i] : src[i];
  return a;
}
function box(src: Float32Array, R: number, cols: number, rows: number): Float32Array {
  const t = new Float32Array(src.length), o = new Float32Array(src.length), k = 1 / (2 * R + 1);
  for (let r = 0; r < rows; r++) {
    const q = r * cols; let s = src[q] * (R + 1);
    for (let i = 1; i <= R; i++) s += src[q + Math.min(cols - 1, i)];
    for (let c = 0; c < cols; c++) { t[q + c] = s * k; s += src[q + Math.min(cols - 1, c + R + 1)] - src[q + Math.max(0, c - R)]; }
  }
  const sum = new Float64Array(cols);
  for (let c = 0; c < cols; c++) { sum[c] = t[c] * (R + 1); for (let i = 1; i <= R; i++) sum[c] += t[Math.min(rows - 1, i) * cols + c]; }
  for (let r = 0; r < rows; r++) {
    const ad = Math.min(rows - 1, r + R + 1) * cols, su = Math.max(0, r - R) * cols, q = r * cols;
    for (let c = 0; c < cols; c++) { o[q + c] = sum[c] * k; sum[c] += t[ad + c] - t[su + c]; }
  }
  return o;
}

/** Sliding min (sign=1) or max (sign=-1) over a (2R+1)² square. */
export function erode(src: Float32Array, R: number, sign = 1, cols = G.cols, rows = G.rows): Float32Array {
  const t = new Float32Array(src.length), o = new Float32Array(src.length), dq = new Int32Array(Math.max(cols, rows));
  const line = (inp: Float32Array, out: Float32Array, off: number, step: number, len: number) => {
    let h = 0, e = 0;
    for (let q = 0; q < len + R; q++) {
      if (q < len) { const v = inp[off + q * step] * sign; while (e > h && inp[off + dq[e - 1] * step] * sign >= v) e--; dq[e++] = q; }
      const c = q - R; if (c >= 0) { while (dq[h] < c - R) h++; out[off + c * step] = inp[off + dq[h] * step]; }
    }
  };
  for (let r = 0; r < rows; r++) line(src, t, r * cols, 1, cols);
  for (let c = 0; c < cols; c++) line(t, o, c, cols, rows);
  return o;
}
export const smooth01 = (t: number) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
