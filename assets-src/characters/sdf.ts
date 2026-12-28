// Small signed-distance sculpting kit: primitives, smooth booleans, surface-nets meshing, decimation helpers.
import { MeshoptSimplifier } from 'meshoptimizer';

export type F = (x: number, y: number, z: number) => number;

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export const sphere = (cx: number, cy: number, cz: number, r: number): F => (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r;
export function ellip(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, rotX = 0, rotY = 0, rotZ = 0): F {
  const cX = Math.cos(-rotX), sX = Math.sin(-rotX), cY = Math.cos(-rotY), sY = Math.sin(-rotY), cZ = Math.cos(-rotZ), sZ = Math.sin(-rotZ);
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz, t;
    if (rotZ) { t = px * cZ - py * sZ; py = px * sZ + py * cZ; px = t; }
    if (rotY) { t = px * cY + pz * sY; pz = -px * sY + pz * cY; px = t; }
    if (rotX) { t = py * cX - pz * sX; pz = py * sX + pz * cX; py = t; }
    const k0 = Math.hypot(px / rx, py / ry, pz / rz);
    const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
}
export function cone(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): F {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => {
    const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l2);
    return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ra + (rb - ra) * t);
  };
}
export function box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r = 0): F {
  return (x, y, z) => {
    const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}

/** cubic (monotone-ish Catmull-Rom) table: rows [t, ...values] → sampler into `out` */
export class Table {
  n = 160; w: number; t0: number; t1: number; lut: Float64Array;
  constructor(public rows: number[][]) {
    rows = [...rows].sort((a, b) => a[0] - b[0]);
    this.rows = rows;
    this.w = rows[0].length - 1; this.t0 = rows[0][0]; this.t1 = rows[rows.length - 1][0];
    this.lut = new Float64Array((this.n + 1) * this.w);
    for (let i = 0; i <= this.n; i++) {
      const t = this.t0 + ((this.t1 - this.t0) * i) / this.n;
      let k = 0; while (k < rows.length - 2 && rows[k + 1][0] <= t) k++;
      const a = rows[k], b = rows[k + 1], h = b[0] - a[0], u = (t - a[0]) / h;
      const p = rows[k - 1], q = rows[k + 2];
      for (let c = 1; c <= this.w; c++) {
        const d = (b[c] - a[c]) / h;
        let ma = p ? ((a[c] - p[c]) / (a[0] - p[0]) + d) / 2 : d, mb = q ? ((q[c] - b[c]) / (q[0] - b[0]) + d) / 2 : d;
        if (p && (a[c] - p[c]) * d <= 0) ma = 0; if (q && (q[c] - b[c]) * d <= 0) mb = 0;
        const u2 = u * u, u3 = u2 * u;
        this.lut[i * this.w + c - 1] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * ma + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * h * mb;
      }
    }
  }
  at(t: number, c: number): number {
    const f = clamp((t - this.t0) / (this.t1 - this.t0)) * this.n, i = Math.min(f | 0, this.n - 1), u = f - i;
    return this.lut[i * this.w + c] * (1 - u) + this.lut[(i + 1) * this.w + c] * u;
  }
  map(fn: (row: number[]) => number[]): Table { return new Table(this.rows.map((r) => fn([...r]))); }
}

/** column: super-elliptic sections along an axis. table cols: cx, cz, rx, rzFront, rzBack ; hemispherical caps */
export function column(T: Table, n = 2, capR = 1): (a: number, t: number, b: number) => number {
  return (a, t, b) => {
    const tc = clamp(t, T.t0, T.t1), dt = t - tc;
    const rx = T.at(tc, 2), dx = a - T.at(tc, 0), dz = b - T.at(tc, 1);
    const rz = dz > 0 ? T.at(tc, 3) : T.at(tc, 4);
    const q = Math.abs(dx) / rx, r = Math.abs(dz) / rz, s = Math.abs(dt) / (Math.min(rx, rz) * capR);
    const len = Math.hypot(dx, dz, dt);
    const f = n === 2 ? Math.hypot(q, r, s) : Math.pow(Math.pow(q, n) + Math.pow(r, n) + Math.pow(s, n), 1 / n);
    if (f < 0.25) return -Math.min(rx, rz) * (1 - f);
    return len * (1 - 1 / f);
  };
}

// ───────────────────────────────────────────── noise
function h3(i: number, j: number, k: number) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const u = f(x - i), v = f(y - j), w = f(z - k);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h3(i, j, k), h3(i + 1, j, k), u), l(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), l(l(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), l(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
}

// ───────────────────────────────────────────── meshing
export interface Raw { /** 1 = lining / hem facing, 2 = collar or strap sheet: follows the cloth beside it when dressing */ own?: Uint8Array; /** where to ask the paint function, if not at the vertex itself */ at?: Float32Array; pos: Float32Array; nor: Float32Array; idx: Uint32Array }

export function grad(f: F, x: number, y: number, z: number, e: number, out: number[]): number {
  const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1e-9;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  return l / (2 * e);
}

export function meshSDF(f: F, lo: number[], hi: number[], h: number, slack = 1.9): Raw {
  const BS = 8;
  const nx = Math.ceil((hi[0] - lo[0]) / h / BS) * BS, ny = Math.ceil((hi[1] - lo[1]) / h / BS) * BS, nz = Math.ceil((hi[2] - lo[2]) / h / BS) * BS;
  const sx = nx + 1, sy = ny + 1, sz = nz + 1, sxy = sx * sy;
  const val = new Float32Array(sxy * sz).fill(NaN);
  const act: number[] = [];
  const rad = (BS * h * Math.sqrt(3)) / 2;
  for (let bz = 0; bz < nz; bz += BS) for (let by = 0; by < ny; by += BS) for (let bx = 0; bx < nx; bx += BS) {
    const d = f(lo[0] + (bx + BS / 2) * h, lo[1] + (by + BS / 2) * h, lo[2] + (bz + BS / 2) * h);
    if (Math.abs(d) > rad * slack) continue;
    act.push(bx, by, bz);
    for (let k = 0; k <= BS; k++) for (let j = 0; j <= BS; j++) for (let i = 0; i <= BS; i++) {
      const q = bx + i + (by + j) * sx + (bz + k) * sxy;
      if (val[q] !== val[q]) val[q] = f(lo[0] + (bx + i) * h, lo[1] + (by + j) * h, lo[2] + (bz + k) * h);
    }
  }
  const vid = new Map<number, number>();
  const pos: number[] = [], idx: number[] = [];
  const E = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7];
  const c = new Float64Array(8);
  const cell = (i: number, j: number, k: number): number => {
    const q = i + j * sx + k * sxy;
    const e = vid.get(q); if (e !== undefined) return e;
    for (let a = 0; a < 8; a++) c[a] = val[q + (a & 1) + ((a >> 1) & 1) * sx + (a >> 2) * sxy];
    let px = 0, py = 0, pz = 0, n = 0;
    for (let a = 0; a < 24; a += 2) {
      const p = E[a], r = E[a + 1], u = c[p], v = c[r];
      if (u < 0 === v < 0 || u !== u || v !== v) continue;
      const t = u / (u - v);
      px += (p & 1) + ((r & 1) - (p & 1)) * t; py += ((p >> 1) & 1) + (((r >> 1) & 1) - ((p >> 1) & 1)) * t; pz += (p >> 2) + ((r >> 2) - (p >> 2)) * t; n++;
    }
    if (!n) n = 1;
    const id = pos.length / 3;
    pos.push(lo[0] + (i + px / n) * h, lo[1] + (j + py / n) * h, lo[2] + (k + pz / n) * h);
    vid.set(q, id); return id;
  };
  for (let a = 0; a < act.length; a += 3) {
    const bx = act[a], by = act[a + 1], bz = act[a + 2];
    for (let k = bz; k < bz + BS; k++) for (let j = by; j < by + BS; j++) for (let i = bx; i < bx + BS; i++) {
      const q = i + j * sx + k * sxy, v = val[q], s = v < 0;
      const vx = val[q + 1], vy = val[q + sx], vz = val[q + sxy];
      if (j > 0 && k > 0 && vx === vx && s !== vx < 0) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), s);
      if (i > 0 && k > 0 && vy === vy && s !== vy < 0) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), s);
      if (i > 0 && j > 0 && vz === vz && s !== vz < 0) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), s);
    }
  }
  function quad(a: number, b: number, c2: number, d: number, s: boolean) { if (s) idx.push(a, b, c2, a, c2, d); else idx.push(a, c2, b, a, d, c2); }
  // project on the surface + normals
  const P = Float32Array.from(pos), N = new Float32Array(P.length), g = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i], y = P[i + 1], z = P[i + 2];
    const x0 = x, y0 = y, z0 = z;
    for (let it = 0; it < 3; it++) {
      const m = grad(f, x, y, z, h * 0.35, g), d = clamp(f(x, y, z) / Math.max(m, 0.5), -h, h) * 0.9;
      x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    }
    if (Math.hypot(x - x0, y - y0, z - z0) > h * 1.2) { x = x0; y = y0; z = z0; }
    grad(f, x, y, z, Math.max(h * 0.6, 0.0012), g);
    P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = g[0]; N[i + 1] = g[1]; N[i + 2] = g[2];
  }
  return dropIslands({ pos: P, nor: N, idx: Uint32Array.from(idx) });
}

/** remove tiny floating components (< 2 % of the triangles) */
function dropIslands(m: Raw): Raw {
  const n = m.pos.length / 3, par = new Int32Array(n).map((_, i) => i);
  const find = (a: number) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < m.idx.length; i += 3) { const a = find(m.idx[i]); par[find(m.idx[i + 1])] = a; par[find(m.idx[i + 2])] = a; }
  const cnt = new Map<number, number>();
  for (let i = 0; i < m.idx.length; i += 3) { const a = find(m.idx[i]); cnt.set(a, (cnt.get(a) ?? 0) + 1); }
  const lim = (m.idx.length / 3) * 0.015;
  if ([...cnt.values()].every((c) => c >= lim)) return m;
  const out: number[] = [];
  for (let i = 0; i < m.idx.length; i += 3) if (cnt.get(find(m.idx[i]))! >= lim) out.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  return { ...m, idx: Uint32Array.from(out) };
}

/** decimate to ~tris. `dens(x,y,z)` > 1 keeps more detail there (error weighting through normal attributes) */
export function decimate(m: Raw, tris: number, zones?: { in: (x: number, y: number, z: number) => boolean; tris: number }[]): Raw {
  const n = m.pos.length / 3;
  let idx = m.idx;
  const run = (target: number, lock: Uint8Array | null) => {
    const [r] = MeshoptSimplifier.simplifyWithAttributes(idx, m.pos, 3, m.nor, 3, [0.012, 0.012, 0.012], lock, Math.floor(target) * 3, 0.2, ['ErrorAbsolute', 'RegularizeLight']);
    idx = r;
  };
  if (zones) {
    const zone = new Int8Array(n).fill(-1);
    for (let i = 0; i < n; i++) for (let k = 0; k < zones.length; k++) if (zones[k].in(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])) { zone[i] = k; break; }
    const count = (k: number) => { let c = 0; for (let i = 0; i < idx.length; i += 3) if (zone[idx[i]] === k) c++; return c; };
    for (let k = -1; k < zones.length; k++) {
      const have = count(k), want = k < 0 ? tris : zones[k].tris;
      if (have <= want) continue;
      const lock = new Uint8Array(n); for (let i = 0; i < n; i++) lock[i] = zone[i] === k ? 0 : 1;
      run(idx.length / 3 - have + want, lock);
    }
  } else run(tris, null);
  return compact({ pos: m.pos, nor: m.nor, idx });
}
export function compact(m: Raw): Raw {
  const map = new Int32Array(m.pos.length / 3).fill(-1); let n = 0;
  const idx = new Uint32Array(m.idx.length);
  for (let i = 0; i < idx.length; i++) { const v = m.idx[i]; if (map[v] < 0) map[v] = n++; idx[i] = map[v]; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let v = 0; v < map.length; v++) if (map[v] >= 0) for (let c = 0; c < 3; c++) { pos[map[v] * 3 + c] = m.pos[v * 3 + c]; nor[map[v] * 3 + c] = m.nor[v * 3 + c]; }
  return { pos, nor, idx };
}

/** drop triangles whose centroid satisfies `kill` */
export function cull(m: Raw, kill: (x: number, y: number, z: number) => boolean): Raw {
  const out: number[] = [], P = m.pos;
  for (let i = 0; i < m.idx.length; i += 3) {
    const a = m.idx[i] * 3, b = m.idx[i + 1] * 3, c = m.idx[i + 2] * 3;
    if (!kill((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3)) out.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  }
  return { ...m, idx: Uint32Array.from(out) };
}
