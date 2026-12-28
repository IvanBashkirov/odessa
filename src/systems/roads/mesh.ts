// Pure geometry builders used inside the worker (typed arrays in, typed arrays out).
import { MATS, MAT_SURFACE, Z, ZL, Q, KERB, MARK } from './format';

export interface Job {
  kind: 'near' | 'mid' | 'far';
  buf: ArrayBuffer;
  /** tile origin (world) and size (m) */
  x0: number; z0: number; size: number;
  /** ground heights: n×n samples, spacing `cell`, starting at (x0-cell, z0-cell) */
  h: Float32Array; n: number; cell: number;
  /** world metres per repeat for every material */
  rep: number[];
  /** linear mean colour per material (mid/far) */
  mean: number[];
  /** decal uv rects per MARK kind [u0,v0,u1,v1] */
  decals: Record<number, number[]>;
  clear: number[][];
  suppressed: number[];
  /** ground gaps paved after the fact, near tiles only */
  fill?: Fill;
  /** drawn-rail corrections (tile-local): way id, polyline as stored, where it is drawn */
  fix?: { id: number; o: number[]; m: number[] }[];
}
export interface Geo { pos: Float32Array; nor: Int8Array; uv: Float32Array; col: Uint8Array; idx: Uint32Array }
export interface Out {
  /** minor = drawn as part of `lite` beyond the detail radius; cuts = index count per size tier (mid/far) */
  groups: { mat: number; geo: Geo; minor?: boolean; cuts?: number[] }[];
  /** flat-coloured stand-in for the minor surfaces, kerbs, rails, sleepers and stairs of a distant near tile */
  lite?: Geo;
  kerb?: Geo; marks?: Geo; steel?: Geo; stone?: Geo;
  sleepers?: Float32Array; // x,y,z,heading,kind
  raster?: Uint8Array;
  steps?: { id: number; ring: number[]; line: number[]; ys: number[]; half: number }[];
  plats?: { ring: number[]; h: number }[];
}

export class Ground {
  h: Float32Array; n: number; cell: number;
  constructor(h: Float32Array, n: number, cell: number) { this.h = h; this.n = n; this.cell = cell; }
  /** tile-local coordinates */
  at(x: number, z: number): number {
    const fx = x / this.cell + 1, fz = z / this.cell + 1; const m = this.n - 2;
    const c = Math.max(0, Math.min(m, Math.floor(fx))), r = Math.max(0, Math.min(m, Math.floor(fz))); const tx = fx - c, tz = fz - r, h = this.h, n = this.n;
    const a = h[r * n + c], b = h[r * n + c + 1], d = h[r * n + n + c], e = h[r * n + n + c + 1];
    return (a + (b - a) * tx) * (1 - tz) + (d + (e - d) * tx) * tz;
  }
  nor(x: number, z: number, o: number[]) { const e = this.cell * 0.75; const dx = (this.at(x + e, z) - this.at(x - e, z)) / (2 * e), dz = (this.at(x, z + e) - this.at(x, z - e)) / (2 * e); const l = 1 / Math.hypot(dx, 1, dz); o[0] = -dx * l; o[1] = l; o[2] = -dz * l; }
}

export class Buf {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  get count() { return this.p.length / 3; }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r = 1, g = r, b = r): number {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(r, g, b); return this.p.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, a, c, d); }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  done(): Geo | undefined {
    if (!this.i.length) return undefined;
    const N = new Int8Array(this.n.length); for (let k = 0; k < N.length; k++) N[k] = Math.max(-127, Math.min(127, Math.round(this.n[k] * 127)));
    const C = new Uint8Array(this.c.length); for (let k = 0; k < C.length; k++) C[k] = Math.max(0, Math.min(255, Math.round(this.c[k] * 200))); // 200 = 1.0, headroom to 1.27 (material colour compensates)
    return { pos: Float32Array.from(this.p), nor: N, uv: Float32Array.from(this.u), col: C, idx: Uint32Array.from(this.i) };
  }
}
const hash = (x: number, z: number) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pip = (x: number, z: number, r: number[]) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
/** smooth value noise for macro tint */
const vnoise = (x: number, z: number) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v; };

/** append geometry as flat colour (gamma-2 encoded linear mean, see the flat materials) */
export function addFlat(to: Buf, b: Buf, mean: number[], m: number, dy = 0) {
  const o = to.count, e = (k: number, i: number) => (Math.sqrt(Math.max(0, mean[m * 3 + k] * b.c[i * 3 + k])) * 255) / 200;
  for (let i = 0; i < b.count; i++) to.v(b.p[i * 3], b.p[i * 3 + 1] + dy, b.p[i * 3 + 2], b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2], 0, 0, e(0, i), e(1, i), e(2, i));
  for (const i of b.i) to.i.push(o + i);
}
/** indices of the extra means after MATS */
export const MEAN_KERB = MATS.length, MEAN_STONE = MATS.length + 1;
export const TINT: Record<string, [number, number, number]> = { paving_tiles: [0.50, 0.47, 0.41] };

/** The ground is bilinear inside an 8 m cell; a flat triangle over a twisted cell leaves it. Error of the straight line a→b at its middle. */
const SAG = 0.04;
const sag = (G: Ground, ax: number, az: number, bx: number, bz: number) => Math.abs(G.at((ax + bx) / 2, (az + bz) / 2) - (G.at(ax, az) + G.at(bx, bz)) / 2);
/** split a surface mesh where it leaves the ground. Decided per edge from its two ends only, so neighbours split alike and no cracks open. `lift` = height above ground per vertex. */
function drape(b: Buf, G: Ground, lift: number[]) {
  const mid = new Map<number, number>(), N = [0, 1, 0];
  const half = (i: number, j: number): number => {
    const k = i < j ? i * 4194304 + j : j * 4194304 + i; let m = mid.get(k); if (m !== undefined) return m;
    const p = b.p, ax = p[i * 3], az = p[i * 3 + 2], bx = p[j * 3], bz = p[j * 3 + 2]; m = -1;
    if ((ax - bx) ** 2 + (az - bz) ** 2 > 0.7 && sag(G, ax, az, bx, bz) > SAG) {
      const x = (ax + bx) / 2, z = (az + bz) / 2, l = (lift[i] + lift[j]) / 2, a = (s: number[], w: number, o: number) => (s[i * w + o] + s[j * w + o]) / 2; G.nor(x, z, N);
      m = b.v(x, G.at(x, z) + l, z, N[0], N[1], N[2], a(b.u, 2, 0), a(b.u, 2, 1), a(b.c, 3, 0), a(b.c, 3, 1), a(b.c, 3, 2)); lift[m] = l;
    }
    mid.set(k, m); return m;
  };
  const o: number[] = [], st = b.i.slice();
  while (st.length) {
    const c = st.pop()!, q = st.pop()!, a = st.pop()!, d = half(a, q), e = half(q, c), f = half(c, a), n = (d >= 0 ? 1 : 0) + (e >= 0 ? 1 : 0) + (f >= 0 ? 1 : 0);
    if (!n) o.push(a, q, c);
    else if (n === 3) st.push(a, d, f, d, q, e, f, e, c, d, e, f);
    else if (n === 1) d >= 0 ? st.push(a, d, c, d, q, c) : e >= 0 ? st.push(a, q, e, a, e, c) : st.push(a, q, f, f, q, c);
    else if (d < 0) st.push(a, q, e, a, e, f, f, e, c);
    else if (e < 0) st.push(a, d, f, d, q, c, d, c, f);
    else st.push(d, q, e, a, d, e, a, e, c);
  }
  b.i = o;
}
/** the same splits along a line: calls put(x, z, i, t) for every point, t = share of the way from point i to i + 1 */
function drapeLine(G: Ground, p: ArrayLike<number>, s: number, n: number, put: (x: number, z: number, i: number, t: number) => void) {
  const cut = (ax: number, az: number, bx: number, bz: number, i: number, t0: number, t1: number) => { if ((ax - bx) ** 2 + (az - bz) ** 2 <= 0.7 || sag(G, ax, az, bx, bz) <= SAG) return; const x = (ax + bx) / 2, z = (az + bz) / 2, t = (t0 + t1) / 2; cut(ax, az, x, z, i, t0, t); put(x, z, i, t); cut(x, z, bx, bz, i, t, t1); };
  for (let i = 0; i < n; i++) { const k = (s + i) * 2; put(p[k], p[k + 1], i, 0); if (i + 1 < n) cut(p[k], p[k + 1], p[k + 2], p[k + 3], i, 0, 1); }
}
/** pieces a strip of half length hl needs to stay within a centimetre of the ground */
const pieces = (G: Ground, x: number, z: number, dx: number, dz: number, hl: number, k: number) => { for (; k < 24; k *= 2) { let ok = true; for (let i = 0; i < k && ok; i++) { const a = -hl + (2 * hl * i) / k, b = -hl + (2 * hl * (i + 1)) / k; ok = sag(G, x + dx * a, z + dz * a, x + dx * b, z + dz * b) < 0.012; } if (ok) break; } return k; };
/** the paved surface exactly as it is drawn: height and lift above the ground at a point */
class Skin {
  private c = new Map<number, number[]>(); private t: { b: Buf; lift: number[] }[] = []; y = 0; lift = 0;
  add(b: Buf, lift: number[]) { const k = this.t.push({ b, lift }) - 1, p = b.p; for (let i = 0; i < b.i.length; i += 3) { const A = b.i[i] * 3, B = b.i[i + 1] * 3, C = b.i[i + 2] * 3; const x0 = Math.floor(Math.min(p[A], p[B], p[C]) / 4), x1 = Math.floor(Math.max(p[A], p[B], p[C]) / 4), z0 = Math.floor(Math.min(p[A + 2], p[B + 2], p[C + 2]) / 4), z1 = Math.floor(Math.max(p[A + 2], p[B + 2], p[C + 2]) / 4); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const q = z * 256 + x, l = this.c.get(q); if (l) l.push(k, i); else this.c.set(q, [k, i]); } } }
  /** true when paved; the answer is in y and lift */
  hit(x: number, z: number): boolean {
    let ok = false; const l = this.c.get(Math.floor(z / 4) * 256 + Math.floor(x / 4)); if (!l) return false;
    for (let j = 0; j < l.length; j += 2) { const { b, lift } = this.t[l[j]], p = b.p, a = b.i[l[j + 1]], q = b.i[l[j + 1] + 1], r = b.i[l[j + 1] + 2]; const ax = p[a * 3], az = p[a * 3 + 2], ux = p[q * 3] - ax, uz = p[q * 3 + 2] - az, wx = p[r * 3] - ax, wz = p[r * 3 + 2] - az, D = ux * wz - wx * uz; if (Math.abs(D) < 1e-7) continue;
      const u = ((x - ax) * wz - wx * (z - az)) / D, w = (ux * (z - az) - (x - ax) * uz) / D; if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue; const y = p[a * 3 + 1] + u * (p[q * 3 + 1] - p[a * 3 + 1]) + w * (p[r * 3 + 1] - p[a * 3 + 1]); if (!ok || y > this.y) { this.y = y; this.lift = lift[a] + u * (lift[q] - lift[a]) + w * (lift[r] - lift[a]); ok = true; } }
    return ok;
  }
  /** on the carriageway itself */
  road(x: number, z: number) { return this.hit(x, z) && this.lift < ZL[1] + 0.006; }
}
/** kerb lines without the pieces that no longer part anything: carriageway on both sides (seams where two mapped roads merge), or a filled gap level with the paving beyond.
 *  A kerb that held back the earth of a gap turns round and becomes the edge of the new paving. */
function trimKerbs(S: Skin, p: number[], ks: number[], kk: ArrayLike<number>, F: Skin | null) {
  const P: number[] = [], K = [0], T: number[] = [], DROP = 1, TURN = 2;
  for (let l = 0; l < kk.length; l++) {
    const s = ks[l], e = ks[l + 1]; const X: number[] = [], bad: number[] = [], own: boolean[] = []; let any = false;
    for (let i = s; i + 1 < e; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, L = Math.hypot(dx, dz), k = Math.max(1, Math.ceil(L / 0.8)), nx = dz / (L || 1), nz = -dx / (L || 1);
      for (let j = 0; j < k; j++) { const t = (j + 0.5) / k, x = ax + dx * t, z = az + dz * t, ra = S.road(x + nx * 0.3, z + nz * 0.3), rb = S.road(x - nx * 0.3, z - nz * 0.3); let b = ra && rb ? DROP : 0;
        if (F && !b) { const fa = F.hit(x + nx * 0.3, z + nz * 0.3), fb = F.hit(x - nx * 0.3, z - nz * 0.3); if (fa && rb && kk[l] === KERB.free) b = TURN; else if ((fa && !rb && S.hit(x - nx * 0.3, z - nz * 0.3)) || (fb && !ra && S.hit(x + nx * 0.3, z + nz * 0.3))) b = DROP; }
        X.push(ax + (dx * j) / k, az + (dz * j) / k); own.push(!j); bad.push(b); any ||= b > 0; } }
    if (!any) { for (let i = s; i < e; i++) P.push(p[i * 2], p[i * 2 + 1]); K.push(P.length / 2); T.push(kk[l]); continue; }
    X.push(p[e * 2 - 2], p[e * 2 - 1]);
    // a single bad piece is noise; what is left between two cuts must be worth drawing
    for (let i = 0; i < bad.length; i++) if (bad[i] === DROP && !bad[i - 1] && !bad[i + 1] && bad.length > 1) bad[i] = 0;
    for (let i = 0; i < bad.length; ) { const b = bad[i]; if (b === DROP) { i++; continue; } let j = i; while (j < bad.length && bad[j] === b) j++; if (j - i >= 3 || (i === 0 && j === bad.length) || b === TURN) { const put = (k: number) => { if (k === i || k === j || own[k]) P.push(X[k * 2], X[k * 2 + 1]); }; if (b === TURN) for (let k = j; k >= i; k--) put(k); else for (let k = i; k <= j; k++) put(k); K.push(P.length / 2); T.push(b === TURN ? KERB.kerb : kk[l]); } i = j; }
  }
  return { kp: P, ks: K, kk: T };
}
/** rail lines with the drawn-rail corrections laid in and split over twisted ground */
function prepRails(a: Record<string, any>, G: Ground, fix: Job['fix']) {
  const rp: Float32Array = a.rp, rs: Uint32Array = a.rs, rb: Uint8Array | undefined = a.rb; if (!rs || rs.length < 2) return a;
  const P: number[] = [], S = [0], B: number[] = [];
  for (let l = 0; l + 1 < rs.length; l++) {
    let q: number[] = Array.from(rp.subarray(rs[l] * 2, rs[l + 1] * 2)), b: number[] = rb ? Array.from(rb.subarray(rs[l], rs[l + 1])) : q.slice(0, q.length / 2).map(() => 255);
    const F = fix?.filter((f) => f.id === a.rid?.[l]);
    if (F?.length) {
      // place of a point on a stored correction line: its shift there, or null off it
      const at = (x: number, z: number): [number, number] | null => { for (const f of F) for (let i = 0; i + 3 < f.o.length; i += 2) { const dx = f.o[i + 2] - f.o[i], dz = f.o[i + 3] - f.o[i + 1], t = Math.max(0, Math.min(1, ((x - f.o[i]) * dx + (z - f.o[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if ((f.o[i] + dx * t - x) ** 2 + (f.o[i + 1] + dz * t - z) ** 2 < 0.0025) { const s = (k: number) => f.m[i + k] - f.o[i + k]; return [s(0) + (s(2) - s(0)) * t, s(1) + (s(3) - s(1)) * t]; } } return null; };
      const q2: number[] = [], b2: number[] = []; const put = (x: number, z: number, v: number) => { const d = at(x, z); q2.push(x + (d?.[0] ?? 0), z + (d?.[1] ?? 0)); b2.push(v); };
      for (let i = 0; i < b.length; i++) { const x = q[i * 2], z = q[i * 2 + 1]; put(x, z, b[i]); if (i + 1 === b.length) break; const dx = q[i * 2 + 2] - x, dz = q[i * 2 + 3] - z, k = Math.ceil(Math.hypot(dx, dz) / 0.9); let any = false; for (let j = 0; j <= k && !any; j++) any = !!at(x + (dx * j) / k, z + (dz * j) / k); if (any) for (let j = 1; j < k; j++) put(x + (dx * j) / k, z + (dz * j) / k, b[i] + ((b[i + 1] - b[i]) * j) / k); }
      q = q2; b = b2;
    }
    drapeLine(G, q, 0, b.length, (x, z, i, t) => { P.push(x, z); B.push(t ? Math.round(b[i] + (b[i + 1] - b[i]) * t) : b[i]); }); S.push(P.length / 2);
  }
  return { ...a, rp: Float32Array.from(P), rs: Uint32Array.from(S), rb: Uint8Array.from(B) };
}

/** ground gaps paved after the fact (public/data/roads/fill.json), quantised like the tile itself */
export interface Fill { /** low = sunk a little below the footway beside it, inside its old edges */ g: [mat: number, angle: number, xzZone: number[], idx: number[], low: number][]; k: [kind: number, xz: number[]][] }
/** lay the fill into the tile's own arrays, one run of indices per material, and return its bare triangles */
function addFill(a: Record<string, any>, meta: any, f: Fill): { a: Record<string, any>; meta: any; tri: Buf } {
  const n0 = a.va.length, nv = f.g.reduce((s, g) => s + g[2].length / 3, 0), ni = f.g.reduce((s, g) => s + g[3].length, 0), O = a.idx.length;
  const vx = new Uint16Array((n0 + nv) * 2), va = new Uint8Array(n0 + nv), vz = new Uint8Array(n0 + nv), idx = new Uint32Array(O + ni); vx.set(a.vx.subarray(0, n0 * 2)); va.set(a.va); vz.set(a.vz);
  const own = new Map<number, number[]>(), tri = new Buf(); let v = n0;
  for (const [m, ang, p, ix, low] of f.g) { const t0 = tri.p.length / 3; for (let i = 0; i < p.length; i += 3) { const k = v + i / 3; vx[k * 2] = p[i]; vx[k * 2 + 1] = p[i + 1]; vz[k] = p[i + 2]; va[k] = ang; if (!low) tri.p.push(p[i] / Q, 0, p[i + 1] / Q); } const l = own.get(m) ?? own.set(m, []).get(m)!; for (const i of ix) { l.push(i + v); if (!low) tri.i.push(i + t0); } v += p.length / 3; }
  const groups: number[][] = []; let o = 0; const put = (m: number, old: ArrayLike<number> | null) => { const s = o; if (old) { idx.set(old, o); o += old.length; } const l = own.get(m); if (l) { idx.set(l, o); o += l.length; own.delete(m); } groups.push([m, s, o - s]); };
  for (const [m, i0, c] of meta.groups as number[][]) put(m, a.idx.subarray(i0, i0 + c)); for (const m of [...own.keys()]) put(m, null);
  const kp: number[] = Array.from(a.kp as Float32Array), ks: number[] = Array.from(a.ks as Uint32Array), kk: number[] = Array.from(a.kk as Uint8Array); for (const [t, p] of f.k) { for (const q of p) kp.push(q / Q); ks.push(kp.length / 2); kk.push(t); }
  return { a: { ...a, vx, va, vz, idx, kp: Float32Array.from(kp), ks: Uint32Array.from(ks), kk: Uint8Array.from(kk) }, meta: { ...meta, groups }, tri };
}

export function buildNear(job: Job, a: Record<string, any>, meta: any): Out {
  let filled: Skin | null = null; if (job.fill) { const f = addFill(a, meta, job.fill); a = f.a; meta = f.meta; filled = new Skin(); filled.add(f.tri, new Array(f.tri.p.length / 3).fill(0)); }
  const G = new Ground(job.h, job.n, job.cell), { x0, z0, size } = job;
  const out: Out = { groups: [] };
  const clear = job.clear.map((r) => r.map((v, i) => (i & 1 ? v - z0 : v - x0)));
  const gone = (x: number, z: number) => clear.some((r) => pip(x, z, r));
  const sup = new Set(job.suppressed);
  const N = [0, 1, 0];
  const vx: Uint16Array = a.vx, va: Uint8Array = a.va, vz: Uint8Array = a.vz, idx = a.idx;
  const raster = new Uint8Array(size * size);
  let asphalt: Buf | null = null; const bufs: { mat: number; b: Buf }[] = []; const skin = new Skin();

  for (const [mat, i0, cnt] of meta.groups as number[][]) {
    const b = new Buf(), lift: number[] = []; const name = MATS[mat], rep = job.rep[mat]; const map = new Map<number, number>();
    if (name === 'asphalt') asphalt = b;
    const tint = TINT[name];
    for (let i = i0; i < i0 + cnt; i += 3) {
      const A = idx[i], B = idx[i + 1], C = idx[i + 2];
      const ax = vx[A * 2] / Q, az = vx[A * 2 + 1] / Q, bx = vx[B * 2] / Q, bz = vx[B * 2 + 1] / Q, cx = vx[C * 2] / Q, cz = vx[C * 2 + 1] / Q;
      if (clear.length && gone((ax + bx + cx) / 3, (az + bz + cz) / 3)) continue;
      const ids = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const v = idx[i + k]; let q = map.get(v);
        if (q === undefined) {
          const x = vx[v * 2] / Q, z = vx[v * 2 + 1] / Q, zn = vz[v]; G.nor(x, z, N);
          const wx = x + x0, wz = z + z0; const th = (va[v] * Math.PI) / 180, ct = Math.cos(th), st = Math.sin(th);
          // u across the street, v along it
          const ou = (-st * x0 + ct * z0) / rep, ov = (ct * x0 + st * z0) / rep;
          const u = (-st * x + ct * z) / rep + (ou - Math.floor(ou)), w = (ct * x + st * z) / rep + (ov - Math.floor(ov));
          const m = 0.93 + 0.14 * vnoise(wx / 23, wz / 23);
          let r = m, g = m, bl = m;
          if (tint) { const warm = vnoise(wx / 90 + 40, wz / 90); r = tint[0] * m * (0.98 + warm * 0.08); g = tint[1] * m; bl = tint[2] * m * (1.03 - warm * 0.08); }
          q = b.v(x, G.at(x, z) + ZL[zn], z, N[0], N[1], N[2], u, w, r, g, bl); lift[q] = ZL[zn]; map.set(v, q);
        }
        ids[k] = q;
      }
      b.tri(ids[0], ids[1], ids[2]);
      rasterTri(raster, size, ax, az, bx, bz, cx, cz, (MAT_SURFACE[mat] + 1) | (vz[A] << 4));
    }
    drape(b, G, lift); skin.add({ p: b.p, i: b.i.slice() } as Buf, lift);
    if (name !== 'asphalt') bufs.push({ mat, b });
  }

  // ── markings and decals
  const mk = new Buf(), M: Float32Array = a.marks;
  const patch = asphalt ?? new Buf();
  for (let i = 0; i < M.length; i += 7) {
    const x = M[i], z = M[i + 1], dx = M[i + 2], dz = M[i + 3], hw = M[i + 4], hl = M[i + 5], kind = M[i + 6];
    if (clear.length && gone(x, z)) continue;
    if (kind === MARK.patchD || kind === MARK.patchL) {
      // irregular tarred rectangle in the asphalt material itself
      const c = kind === MARK.patchD ? 0.62 : 1.13, rep = job.rep[0], seg = pieces(G, x, z, dx, dz, hl, Math.max(1, Math.ceil((hl * 2) / 4))); let p0 = -1, p1 = -1;
      const h1 = hash(x * 10, z * 10);
      for (let s = 0; s <= seg; s++) { const l = -hl + (2 * hl * s) / seg; const e = [0, 0]; for (const sd of [0, 1]) { const o = (sd ? 1 : -1) * (hw + (hash(x * 9 + s, z * 7 + sd) - 0.5) * 0.12 * Math.min(1, hw)); const px = x + dx * l - dz * o, pz = z + dz * l + dx * o; G.nor(px, pz, N); e[sd] = patch.v(px, G.at(px, pz) + ZL[1] + 0.008 + h1 * 0.004, pz, N[0], N[1], N[2], px / rep + h1, pz / rep, c, c, c * 1.01); } if (s) patch.quad(p0, p1, e[1], e[0]); p0 = e[0]; p1 = e[1]; }
      continue;
    }
    const d = job.decals[kind]; if (!d) continue;
    const seg = pieces(G, x, z, dx, dz, hl, Math.max(1, Math.ceil((hl * 2) / 4.1))); let p0 = -1, p1 = -1; const lift = ZL[1] + (kind === MARK.puddle || kind === MARK.oil || kind === MARK.crack ? 0.014 : 0.018) + (kind === MARK.manhole || kind === MARK.manhole2 || kind === MARK.manhole3 || kind === MARK.manholeOld || kind === MARK.drain ? 0.004 : 0);
    const wear = 0.82 + 0.25 * hash(x * 3, z * 3);
    let v0 = d[1], v1 = d[3]; if (kind === MARK.line) { const f = Math.min(1, (hl * 2) / 3); const o = hash(x * 7, z * 5) * (1 - f); const D = d[3] - d[1]; v0 = d[1] + D * o; v1 = v0 + D * f; }
    for (let s = 0; s <= seg; s++) { const t = s / seg, l = -hl + 2 * hl * t; const e = [0, 0]; for (const sd of [0, 1]) { const o = (sd ? 1 : -1) * hw; const px = x + dx * l - dz * o, pz = z + dz * l + dx * o; G.nor(px, pz, N); e[sd] = mk.v(px, G.at(px, pz) + lift, pz, N[0], N[1], N[2], sd ? d[2] : d[0], v0 + (v1 - v0) * t, wear); } if (s) mk.quad(p0, p1, e[1], e[0]); p0 = e[0]; p1 = e[1]; }
  }
  bufs.push({ mat: 0, b: patch });
  // the three largest surfaces keep their texture at any distance
  const lite = new Buf(); const size2 = (b: Buf) => { let s = 0; for (let i = 0; i < b.i.length; i += 3) { const A = b.i[i] * 3, B = b.i[i + 1] * 3, C = b.i[i + 2] * 3; s += Math.abs((b.p[B] - b.p[A]) * (b.p[C + 2] - b.p[A + 2]) - (b.p[B + 2] - b.p[A + 2]) * (b.p[C] - b.p[A])); } return s; };
  bufs.map((q) => ({ ...q, s: size2(q.b) })).sort((x, y) => y.s - x.s).forEach((q, i) => { if (i > 2) addFlat(lite, q.b, job.mean, q.mat); const geo = q.b.done(); if (geo) out.groups.push({ mat: q.mat, geo, minor: i > 2 }); });
  out.marks = mk.done();

  // ── kerbs
  const kb = new Buf(), kl = new Buf(), k0: Uint8Array = a.kk; const kq: number[] = [], kr = [0];
  for (let l = 0; l < k0.length; l++) { drapeLine(G, a.kp, a.ks[l], a.ks[l + 1] - a.ks[l], (x, z) => { kq.push(x, z); }); kr.push(kq.length / 2); }
  const { kp, ks, kk } = trimKerbs(skin, kq, kr, k0, filled);
  for (let l = 0; l < kk.length; l++) {
    const s = ks[l], e = ks[l + 1], type = kk[l], n = e - s; if (n < 2) continue;
    if (clear.length && gone(kp[s * 2], kp[s * 2 + 1])) continue;
    const closed = Math.hypot(kp[s * 2] - kp[e * 2 - 2], kp[s * 2 + 1] - kp[e * 2 - 1]) < 0.001 && n > 3;
    // profile across the kerb: (offset outward from the raised side, height above ground, normalOut, normalUp, v)
    const top = type === KERB.low ? ZL[Z.low] : ZL[Z.walk];
    const prof = type === KERB.skirt ? [[0, top, 1, 0, 0.2], [0, -0.3, 1, 0, 0]]
      : type === KERB.free ? [[0, ZL[1] - 0.06, -1, 0, 0], [0, 0.15, -1, 0, 0.1], [0.02, 0.17, -0.5, 0.86, 0.12], [0.15, 0.17, 0, 1, 0.2], [0.15, -0.25, 1, 0, 0.02]]
      : type === KERB.low ? [[-0.16, top + 0.012, 0, 1, 0.2], [-0.01, top + 0.012, 0.3, 0.95, 0.12], [0.02, ZL[1] - 0.03, 1, 0.2, 0]]
      : [[-0.155, top - 0.004, -0.4, 0.9, 0.22], [-0.15, top + 0.014, 0, 1, 0.21], [-0.025, top + 0.014, 0, 1, 0.12], [0, top - 0.012, 0.8, 0.6, 0.1], [0.004, ZL[1] - 0.06, 1, 0, 0]];
    let d = hash(kp[s * 2] * 10, kp[s * 2 + 1] * 10) * 2, prev = -1, pl = -1; const m = prof.length;
    // two faces are enough from 60 m
    const simple = type === KERB.free ? [prof[0], prof[2], prof[3]] : type === KERB.kerb ? [prof[1], prof[3], prof[4]] : type === KERB.low ? [prof[0], prof[1]] : prof;
    for (let i = 0; i < n; i++) {
      const x = kp[(s + i) * 2], z = kp[(s + i) * 2 + 1];
      const pi = i > 0 ? i - 1 : closed ? n - 2 : -1, ni = i < n - 1 ? i + 1 : closed ? 1 : -1;
      let nx = 0, nz = 0; const seg = (p: number, q: number) => { const ex = kp[(s + q) * 2] - kp[(s + p) * 2], ez = kp[(s + q) * 2 + 1] - kp[(s + p) * 2 + 1], L = Math.hypot(ex, ez) || 1; return [ez / L, -ex / L]; };
      let k = 1; const A = pi >= 0 ? seg(pi, i) : null, B = ni >= 0 ? seg(i, ni) : null;
      if (A && B) { nx = A[0] + B[0]; nz = A[1] + B[1]; const L = Math.hypot(nx, nz); if (L < 0.2) { nx = B[0]; nz = B[1]; } else { nx /= L; nz /= L; k = 1 / Math.max(0.5, nx * A[0] + nz * A[1]); } } else { nx = (A ?? B)![0]; nz = (A ?? B)![1]; }
      if (i) d += Math.hypot(x - kp[(s + i) * 2 - 2], z - kp[(s + i) * 2 - 1]);
      const y = G.at(x, z); const base = kb.count; const sh = 0.95 + 0.1 * hash(x, z);
      for (const q of prof) { const ao = q[1] < 0.08 && type !== KERB.low ? 0.55 : 1; kb.v(x + nx * q[0] * k, y + q[1], z + nz * q[0] * k, nx * q[2], q[3], nz * q[2], d / 2, q[4] / 0.5, sh * ao); }
      if (i) for (let q = 0; q + 1 < m; q++) type === KERB.free || type === KERB.kerb || type === KERB.low ? kb.i.push(prev + q, base + q, base + q + 1, prev + q, base + q + 1, prev + q + 1) : kb.i.push(prev + q, base + q, base + q + 1, prev + q, base + q + 1, prev + q + 1);
      const bl = kl.count; for (const q of simple) kl.v(x + nx * q[0] * k, y + q[1], z + nz * q[0] * k, nx * q[2], q[3], nz * q[2], 0, 0, sh * (q[1] < 0.08 && type !== KERB.low ? 0.7 : 1));
      if (i) for (let q = 0; q + 1 < simple.length; q++) kl.i.push(pl + q, bl + q, bl + q + 1, pl + q, bl + q + 1, pl + q + 1); pl = bl;
      prev = base;
    }
  }
  addFlat(lite, kl, job.mean, MEAN_KERB);
  out.kerb = kb.done();

  rails(job, G, prepRails(a, G, job.fix), out, sup, gone, lite, skin);
  stairs(job, G, meta, out, sup, gone, lite, skin);
  out.lite = lite.done();
  out.raster = raster;
  return out;
}

function rasterTri(R: Uint8Array, S: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number, v: number) {
  const r0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)), r1 = Math.min(S - 1, Math.floor(Math.max(az, bz, cz) - 0.5));
  for (let r = r0; r <= r1; r++) {
    const z = r + 0.5; let lo = 1e9, hi = -1e9;
    const e = (x0: number, z0: number, x1: number, z1: number) => { if ((z0 <= z) === (z1 <= z)) return; const x = x0 + ((x1 - x0) * (z - z0)) / (z1 - z0); if (x < lo) lo = x; if (x > hi) hi = x; };
    e(ax, az, bx, bz); e(bx, bz, cx, cz); e(cx, cz, ax, az);
    for (let c = Math.max(0, Math.ceil(lo - 0.5)); c <= Math.min(S - 1, Math.floor(hi - 0.5)); c++) R[r * S + c] = v;
  }
}

const GAUGE = 1.524, /** rail top above the paving it lies in */ FLUSH = 0.014;
function rails(job: Job, G: Ground, a: Record<string, any>, out: Out, sup: Set<number>, gone: (x: number, z: number) => boolean, lite: Buf, skin: Skin) {
  const rp: Float32Array = a.rp, rs: Uint32Array = a.rs, rk: Int32Array = a.rk, rid = a.rid, rb: Uint8Array | undefined = a.rb; if (!rs || rs.length < 2) return;
  const st = new Buf(), sl: number[] = [];
  for (let l = 0; l + 1 < rs.length; l++) {
    if (rid && sup.has(rid[l])) continue;
    const s = rs[l], n = rs[l + 1] - s, kind = rk[l * 2] & 7, bed = rk[l * 2] >> 3, d0 = rk[l * 2 + 1] / 10; const street = bed === 1;
    if (gone(rp[s * 2], rp[s * 2 + 1])) continue;
    const rust = kind === 3, high = street ? FLUSH : bed === 2 ? 0.03 : 0.24, base0 = street ? ZL[1] : ZL[5];
    // sample the drawn surface under both rails every half metre: rails lie on it, flush in anything paved, and rise to their bed over a few metres
    const X: number[] = [], Z2: number[] = [], Y: number[][] = [[], []], H: number[] = [], D: number[] = [], must: boolean[] = [];
    { let d = 0; for (let i = 0; i < n; i++) { const ax = rp[(s + i) * 2], az = rp[(s + i) * 2 + 1], last = i === n - 1, bx = last ? ax : rp[(s + i) * 2 + 2], bz = last ? az : rp[(s + i) * 2 + 3], L = Math.hypot(bx - ax, bz - az), k = last ? 1 : Math.max(1, Math.ceil(L * 2)); const p = i && L < 1e-3 ? i - 1 : i, tx = rp[(s + Math.min(n - 1, p + 1)) * 2] - rp[(s + Math.min(n - 2, p)) * 2], tz = rp[(s + Math.min(n - 1, p + 1)) * 2 + 1] - rp[(s + Math.min(n - 2, p)) * 2 + 1], l1 = Math.hypot(tx, tz) || 1;
      const b0 = rb && !street ? rb[s + i] : 255, b1 = rb && !street && !last ? rb[s + i + 1] : b0;
      for (let j = 0; j < k; j++) { const x = ax + ((bx - ax) * j) / k, z = az + ((bz - az) * j) / k, b = b0 + ((b1 - b0) * j) / k; let h = b >= 254.5 ? high : Math.max(FLUSH, high * (b / 255)); const mid = G.at(x, z) + base0, y = [0, 0];
        for (const q of [0, 1]) { const o = (q ? 1 : -1) * (GAUGE / 2 + 0.036), px = Math.max(0, Math.min(job.size, x - (tz / l1) * o)), pz = Math.max(0, Math.min(job.size, z + (tx / l1) * o)); if (skin.hit(px, pz)) { y[q] = skin.y; if (Math.abs(skin.lift - ZL[5]) > 0.004) h = FLUSH; } else y[q] = G.at(px, pz) + base0; }
        X.push(x); Z2.push(z); H.push(h); D.push(d + (L * j) / k); must.push(j === 0); Y[0].push(y[0]); Y[1].push(y[1]); Y[2] ??= []; Y[2].push(mid); }
      d += L; } }
    const m = X.length; { let lim = 1e9, d = 0; for (let i = 0; i < m; i++) { if (H[i] <= FLUSH + 1e-6) { lim = FLUSH; d = D[i]; } H[i] = Math.min(H[i], lim + 0.07 * Math.max(0, D[i] - d - 0.8)); } lim = 1e9; for (let i = m - 1; i >= 0; i--) { if (H[i] <= FLUSH + 1e-6) { lim = FLUSH; d = D[i]; } H[i] = Math.min(H[i], lim + 0.07 * Math.max(0, d - D[i] - 0.8)); } }
    // a raised track is level across, a flush one follows the street
    for (let i = 0; i < m; i++) { const w = Math.max(0, Math.min(1, (H[i] - 0.03) / 0.1)); for (const q of [0, 1]) Y[q][i] = Math.max(Y[q][i] + (Y[2][i] - Y[q][i]) * w, Y[q][i] + Math.min(0.04, H[i]) - H[i]); }
    // keep only the samples a straight rail would miss
    const keep = must.slice(); keep[0] = keep[m - 1] = true; const cut = (a0: number, b0: number) => { let w = 0.006, at = -1; for (let i = a0 + 1; i < b0; i++) { const t = (D[i] - D[a0]) / (D[b0] - D[a0] || 1); for (const q of [0, 1]) { const e = Math.abs(Y[q][i] + H[i] - (Y[q][a0] + H[a0]) * (1 - t) - (Y[q][b0] + H[b0]) * t); if (e > w) { w = e; at = i; } } } if (at < 0) return; keep[at] = true; cut(a0, at); cut(at, b0); };
    { let p = 0; for (let i = 1; i < m; i++) if (keep[i] && must[i] || i === m - 1) { cut(p, i); p = i; } } const V: number[] = []; for (let i = 0; i < m; i++) if (keep[i]) V.push(i); const nv = V.length;
    // profile per rail: offset from the head centre, height below the top, normal, shade (1 = the band the wheels polish)
    const prof: number[][] = street
      ? [[-0.035, 0, 0, 1, 0.2], [-0.02, 0, 0, 1, 1], [0.02, 0, 0, 1, 1], [0.035, 0, 0, 1, 0.2]]
      : [[-0.036, -0.17, -1, 0.1, 0.3], [-0.036, -0.004, -0.9, 0.4, 0.5], [-0.022, 0, 0, 1, 1], [0.022, 0, 0, 1, 1], [0.036, -0.004, 0.9, 0.4, 0.5], [0.036, -0.17, 1, 0.1, 0.3]];
    for (const side of [-1, 1]) {
      let prev = -1, pg = -1, pt = -1;
      for (let i = 0; i < nv; i++) {
        const x = X[V[i]], z = Z2[V[i]]; const p = V[Math.max(0, i - 1)], q = V[Math.min(nv - 1, i + 1)];
        const tx = X[q] - X[p], tz = Z2[q] - Z2[p], L = Math.hypot(tx, tz) || 1, nx = -tz / L, nz = tx / L;
        const c = side * (GAUGE / 2 + 0.036); const base = st.count; const y = Y[side > 0 ? 1 : 0][V[i]] + H[V[i]]; const sp = kind === 3 ? 0.35 : 1;
        for (const v of prof) { const o = c + v[0]; const w = v[4] * sp; const shiny = v[4] === 1 && !rust; st.v(x + nx * o, y + v[1], z + nz * o, nx * v[2], v[3], nz * v[2], 0, 0, shiny ? 0.3 : street ? 0.075 : 0.36 * (0.7 + w * 0.6), shiny ? 0.3 : street ? 0.07 : 0.23 * (0.7 + w * 0.6), shiny ? 0.31 : street ? 0.07 : 0.16 * (0.7 + w * 0.6)); }
        if (i) for (let k = 0; k + 1 < prof.length; k++) st.i.push(prev + k, base + k + 1, base + k, prev + k, prev + k + 1, base + k + 1);
        prev = base;
        const lt = lite.count; for (const o of [c - 0.05, c + 0.05]) lite.v(x + nx * o, y + 0.004, z + nz * o, 0, 1, 0, 0, 0, 0.36, 0.35, 0.34); if (i) lite.i.push(pt, lt + 1, lt, pt, pt + 1, lt + 1); pt = lt;
        if (street) { const o1 = side * (GAUGE / 2), o2 = side * (GAUGE / 2 - 0.05); const g0 = st.count; for (const o of [Math.min(o1, o2), Math.max(o1, o2)]) st.v(x + nx * o, y - 0.004, z + nz * o, 0, 1, 0, 0, 0, 0.09, 0.08, 0.075); if (i) st.i.push(pg, g0 + 1, g0, pg, pg + 1, g0 + 1); pg = g0; }
      }
    }
    if (bed === 0) { // sleepers every 0.6 m, phase-locked to the way so tiles join
      let d = d0; const step = kind === 0 ? 0.65 : 0.58; let next = Math.ceil(d0 / step) * step;
      for (let i = 0; i + 1 < nv; i++) { const ax = X[V[i]], az = Z2[V[i]], dx = X[V[i + 1]] - ax, dz = Z2[V[i + 1]] - az, L = Math.hypot(dx, dz); if (L < 1e-4) continue; while (next < d + L) { const t = (next - d) / L; if (H[V[i]] < high - 0.03 || H[V[i + 1]] < high - 0.03) { next += step; continue; } const x = ax + dx * t, z = az + dz * t; sl.push(x, G.at(x, z) + ZL[5] + 0.035, z, Math.atan2(dx, dz), kind === 1 ? 1 : 0); next += step; } d += L; }
    }
  }
  for (let i = 0; i < sl.length; i += 5) { const s = Math.sin(sl[i + 3]), c = Math.cos(sl[i + 3]), q = lite.count, g = sl[i + 4] ? 0.66 : 0.38; for (const [u, w] of [[-1.3, -0.12], [-1.3, 0.12], [1.3, 0.12], [1.3, -0.12]]) lite.v(sl[i] + c * u + s * w, sl[i + 1] + 0.09, sl[i + 2] - s * u + c * w, 0, 1, 0, 0, 0, g, g * 0.95, g * 0.88); lite.i.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  out.steel = st.done(); if (sl.length) out.sleepers = Float32Array.from(sl);
}

function stairs(job: Job, G: Ground, meta: any, out: Out, sup: Set<number>, gone: (x: number, z: number) => boolean, lite: Buf, skin: Skin) {
  const b = new Buf(); out.steps = []; out.plats = []; const rep = 3;
  for (const w of meta.steps ?? []) {
    if (sup.has(w.id)) continue;
    const p: number[] = w.pts.map((v: number, i: number) => (i & 1 ? v - job.z0 : v - job.x0)); if (gone(p[0], p[1])) continue;
    // profile every 0.33 m, quantised to risers of ~0.155
    const xa: number[] = [], za: number[] = [], ya: number[] = [], txa: number[] = [], tza: number[] = [], Da: number[] = []; let d = 0;
    for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz); if (L < 0.01) continue; const k = Math.max(1, Math.round(L / 0.32)); const last = i + 5 >= p.length; for (let j = 0; j < k + (last ? 1 : 0); j++) { const t = j / k; xa.push(p[i] + dx * t); za.push(p[i + 1] + dz * t); txa.push(dx / L); tza.push(dz / L); Da.push(d + L * t); const y0 = w.ys?.[i / 2], y1 = w.ys?.[i / 2 + 1]; const gx = G.at(p[i] + dx * t, p[i + 1] + dz * t); if (y0 != null || y1 != null) { const A = y0 ?? G.at(p[i], p[i + 1]), B = y1 ?? G.at(p[i + 2], p[i + 3]); ya.push(Math.max(gx, A + (B - A) * t)); } else ya.push(gx); } d += L; }
    // steps stop where they reach a street or path: no treads or cheek walls lying across it
    const over = xa.map((x, k) => skin.hit(x, za[k])), few = over.filter(Boolean).length < over.length * 0.5;
    const flight = (xs: number[], zs: number[], ys: number[], tx: number[], tz: number[], D: number[]) => {
    const n = xs.length; if (n < 3) return;
    // highest ground across the width so the hill never pokes through
    const H = w.w / 2;
    for (let i = 0; i < n; i++) for (const o of [-H, H]) ys[i] = Math.max(ys[i], G.at(xs[i] - tz[i] * o, zs[i] + tx[i] * o) - 0.05);
    const lo = Math.min(...ys), R = 0.155; const q = ys.map((y) => lo + Math.ceil((y - lo) / R - 0.02) * R + 0.07);
    let i = 0; const T: number[] = [];
    while (i < n - 1) { let j = i + 1; while (j < n - 1 && Math.abs(q[j] - q[i]) < 0.01) j++; T.push(i, j); i = j; }
    const at = (k: number, o: number): [number, number] => [xs[k] - tz[k] * o, zs[k] + tx[k] * o];
    for (let t = 0; t < T.length; t += 2) {
      const A = T[t], B = T[t + 1], y = q[A];
      for (let k = A; k < B; k++) { const [a0, a1] = at(k, -H), [b0, b1] = at(k, H), [c0, c1] = at(k + 1, H), [d0, d1] = at(k + 1, -H); const s = 0.92 + 0.14 * hash(xs[A] * 13, zs[A] * 13); const v = [b.v(a0, y, a1, 0, 1, 0, 0, D[k] / rep, s), b.v(b0, y, b1, 0, 1, 0, w.w / rep, D[k] / rep, s), b.v(c0, y, c1, 0, 1, 0, w.w / rep, D[k + 1] / rep, s), b.v(d0, y, d1, 0, 1, 0, 0, D[k + 1] / rep, s)]; b.quad(v[0], v[1], v[2], v[3]); }
      if (t + 2 < T.length) { const y2 = q[T[t + 2]], [a0, a1] = at(B, -H), [b0, b1] = at(B, H), up = y2 > y, sx = up ? -tx[B] : tx[B], sz = up ? -tz[B] : tz[B]; const s = 0.72; const v = [b.v(a0, y, a1, sx, 0, sz, 0, 0, s), b.v(b0, y, b1, sx, 0, sz, w.w / rep, 0, s), b.v(b0, y2, b1, sx, 0, sz, w.w / rep, 0.05, s), b.v(a0, y2, a1, sx, 0, sz, 0, 0.05, s)]; up ? b.quad(v[0], v[1], v[2], v[3]) : b.quad(v[0], v[1], v[2], v[3]); }
    }
    // cheek walls following the slope
    for (const sd of [-1, 1]) { const o0 = sd * H, o1 = sd * (H + 0.22); let pr: number[] | null = null; for (let k = 0; k < n; k += k + 3 < n ? 3 : Math.max(1, n - 1 - k)) { const y = Math.max(q[k], q[Math.min(n - 1, k + 2)], q[Math.max(0, k - 2)]) + 0.12, [a0, a1] = at(k, o0), [b0, b1] = at(k, o1), g = Math.min(G.at(b0, b1), y) - 0.4; const nx = -tz[k] * sd, nz = tx[k] * sd, u = D[k] / rep; const c = [b.v(a0, y - 0.5, a1, -nx, 0, -nz, u, 0, 0.7), b.v(a0, y, a1, -nx, 0, -nz, u, 0.15, 0.95), b.v(a0, y, a1, 0, 1, 0, u, 0.15), b.v(b0, y, b1, 0, 1, 0, u, 0.25), b.v(b0, y, b1, nx, 0, nz, u, 0.25, 0.95), b.v(b0, g, b1, nx, 0, nz, u, 0.6, 0.6)]; if (pr) for (const e of [0, 2, 4]) b.quad(pr[e], c[e], c[e + 1], pr[e + 1]); pr = c; if (k === n - 1) break; } }
    const ring: number[] = []; for (let k = 0; k < n; k += 4) ring.push(...at(k, H)); ring.push(...at(n - 1, H)); ring.push(...at(n - 1, -H)); for (let k = n - 1 - ((n - 1) % 4); k >= 0; k -= 4) ring.push(...at(k, -H));
    out.steps!.push({ id: w.id, ring: ring.map((v, i) => (i & 1 ? v + job.z0 : v + job.x0)), line: xs.flatMap((x, k) => [x + job.x0, zs[k] + job.z0]), ys: q, half: H });
    };
    for (let i = 0; i < xa.length; ) { if (few && over[i]) { i++; continue; } let j = i; while (j < xa.length && !(few && over[j])) j++; const c = (a: number[]) => a.slice(i, j); if (j - i > 3) flight(c(xa), c(za), c(ya), c(txa), c(tza), c(Da)); i = j; }
  }
  // platforms
  for (const pf of meta.plat ?? []) {
    const r: number[] = pf.ring.map((v: number, i: number) => (i & 1 ? v - job.z0 : v - job.x0)); if (gone(r[0], r[1]) || sup.has(Number(String(pf.id).slice(1)))) continue;
    let gm = -1e9; for (let i = 0; i < r.length; i += 2) gm = Math.max(gm, G.at(r[i], r[i + 1])); const y = gm + (pf.rail ? 0.9 : 0.24);
    const tri = ear(r); const base = b.count; for (let i = 0; i < r.length; i += 2) b.v(r[i], y, r[i + 1], 0, 1, 0, r[i] / rep, r[i + 1] / rep, 1.02);
    for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [tri[i], tri[i + 1], tri[i + 2]]; const cr = (r[B * 2] - r[A * 2]) * (r[C * 2 + 1] - r[A * 2 + 1]) - (r[B * 2 + 1] - r[A * 2 + 1]) * (r[C * 2] - r[A * 2]); cr > 0 ? b.tri(base + A, base + C, base + B) : b.tri(base + A, base + B, base + C); }
    let u = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], L = Math.hypot(dx, dz); if (L < 0.05) continue; const nx = dz / L, nz = -dx / L; const v = [b.v(r[i], gm - 1.5, r[i + 1], nx, 0, nz, u / rep, 0, 0.6), b.v(r[i], y, r[i + 1], nx, 0, nz, u / rep, 0.5, 0.9), b.v(r[j], y, r[j + 1], nx, 0, nz, (u + L) / rep, 0.5, 0.9), b.v(r[j], gm - 1.5, r[j + 1], nx, 0, nz, (u + L) / rep, 0, 0.6)]; b.quad(v[0], v[1], v[2], v[3]); u += L; }
    out.plats.push({ ring: pf.ring, h: y });
  }
  addFlat(lite, b, job.mean, MEAN_STONE); out.stone = b.done();
}
let ear: (r: number[]) => number[] = () => [];
export function setEarcut(f: (r: number[]) => number[]) { ear = f; }

export function buildFlat(job: Job, a: Record<string, any>): Out {
  const G = new Ground(job.h, job.n, job.cell); const vx: Uint16Array = a.vx, vc: Uint8Array = a.vc; const q = job.kind === 'far' ? 31.9 : Q; const n = vx.length / 2;
  const lift = job.kind === 'far' ? 1.0 : 0.02;
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 3), uv = new Float32Array(0), col = new Uint8Array(n * 3), N = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const x = vx[i * 2] / q, z = vx[i * 2 + 1] / q, m = vc[i] & 15, zn = vc[i] >> 4; pos[i * 3] = x; pos[i * 3 + 1] = G.at(x, z) + ZL[zn] + lift; pos[i * 3 + 2] = z; G.nor(x, z, N); nor[i * 3] = N[0] * 127; nor[i * 3 + 1] = N[1] * 127; nor[i * 3 + 2] = N[2] * 127;
    const t = TINT[MATS[m]]; const s = 0.95 + 0.1 * vnoise((x + job.x0) / 40, (z + job.z0) / 40);
    for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.min(255, Math.sqrt(Math.max(0, job.mean[m * 3 + k] * (t ? t[k] : 1) * s)) * 255); // gamma-2 encoded, squared in the shader
  }
  let idx: Uint32Array = Uint32Array.from(a.idx as ArrayLike<number>);
  if (job.clear.length) { const o: number[] = []; for (let i = 0; i < idx.length; i += 3) { const x = (pos[idx[i] * 3] + pos[idx[i + 1] * 3] + pos[idx[i + 2] * 3]) / 3 + job.x0, z = (pos[idx[i] * 3 + 2] + pos[idx[i + 1] * 3 + 2] + pos[idx[i + 2] * 3 + 2]) / 3 + job.z0; if (!job.clear.some((r) => pip(x, z, r))) o.push(idx[i], idx[i + 1], idx[i + 2]); } idx = Uint32Array.from(o); }
  // biggest triangles first, so a distant tile can draw just the front part of its index
  const T = idx.length / 3, key = new Float32Array(T), order = new Uint32Array(T); const lim = job.kind === 'far' ? [5, 12, 30] : [1.5, 4];
  for (let i = 0; i < T; i++) { const A = idx[i * 3] * 3, B = idx[i * 3 + 1] * 3, C = idx[i * 3 + 2] * 3, m = vc[idx[i * 3]] & 15; key[i] = Math.abs((pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2]) - (pos[B + 2] - pos[A + 2]) * (pos[C] - pos[A])) / 2 * (m === 0 || m === 2 ? 1 : 0.4); order[i] = i; }
  order.sort((x, y) => key[y] - key[x] || x - y); const sorted = new Uint32Array(idx.length); const cuts = [idx.length, ...lim.map(() => 0)];
  order.forEach((t, i) => { for (let k = 0; k < 3; k++) sorted[i * 3 + k] = idx[t * 3 + k]; lim.forEach((l, j) => { if (key[t] >= l) cuts[j + 1] = i * 3 + 3; }); }); idx = sorted;
  const out: Out = { groups: idx.length ? [{ mat: -1, geo: { pos, nor, uv, col, idx }, cuts }] : [] };
  if (job.kind === 'mid' && a.rs?.length > 1) { const st = new Buf(); const rp = a.rp, rs = a.rs, rk = a.rk; for (let l = 0; l + 1 < rs.length; l++) { const s = rs[l], c = rs[l + 1] - s, street = rk[l * 2] >> 3 === 1; for (const sd of [-1, 1]) { let prev = -1; for (let i = 0; i < c; i++) { const x = rp[(s + i) * 2], z = rp[(s + i) * 2 + 1], p = Math.max(0, i - 1), e = Math.min(c - 1, i + 1), tx = rp[(s + e) * 2] - rp[(s + p) * 2], tz = rp[(s + e) * 2 + 1] - rp[(s + p) * 2 + 1], L = Math.hypot(tx, tz) || 1, y = G.at(x, z) + (street ? 0.1 : 0.32); const b = st.count; for (const o of [sd * 0.8 - 0.07, sd * 0.8 + 0.07]) st.v(x - (tz / L) * o, y, z + (tx / L) * o, 0, 1, 0, 0, 0, 0.34, 0.33, 0.32); if (i) st.i.push(prev, b + 1, b, prev, prev + 1, b + 1); prev = b; } } } out.steel = st.done(); }
  return out;
}
