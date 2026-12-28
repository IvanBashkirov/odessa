// Street / walking / transit graphs. Pure TypeScript: runs in the browser, in workers and in node pipelines.
import { unzlibSync } from 'fflate';
import { ROAD_CLASSES, SURFACES } from './api';
import type {
  GraphFilter, Junction, Names, PathResult, RoadEdge, Sample, TrackEdge, TransitRoute, Turn, WalkEdge, WalkKind,
} from './api';

export const WALK_KINDS: WalkKind[] = ['sidewalk', 'footway', 'steps', 'crossing', 'plaza', 'corner', 'street'];
export const TRACK_KINDS = ['tram', 'rail', 'funicular', 'disused'] as const;
export const BEDS = ['street', 'ballast', 'grass', 'plates'] as const;
export const PARK_LANE = 2.1;

// edge flag bits
export const F_ONEWAY = 1, F_BRIDGE = 2, F_TUNNEL = 4, F_PASSAGE = 8, F_TRAM = 16, F_TROLLEY = 32, F_LIT = 64, F_RESTRICTED = 128, F_PARKL = 256, F_PARKR = 512;

export interface GraphHeader {
  version: number;
  /** graph.bin is zlib-deflated */
  z?: boolean;
  arrays: { name: string; type: 'f32' | 'u32' | 'i32' | 'u16' | 'u8' | 'i8'; offset: number; length: number }[];
  names: (Names | null)[];
  junctions: Junction[];
  routes: (Omit<TransitRoute, 'pts'> & { p0: number; p1: number })[];
  trackServices: (string | null)[];
}

const TYPES: Record<string, any> = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
export function decodeArrays(h: GraphHeader, bin: ArrayBuffer): Record<string, any> {
  const o: Record<string, any> = {};
  for (const a of h.arrays) o[a.name] = new TYPES[a.type](bin, a.offset, a.length);
  return o;
}

/** Grid index over polyline segments. */
class SegGrid {
  private cell = 64; private cols: number; private rows: number; private minX: number; private minZ: number;
  private start: Uint32Array; private items: Uint32Array; // edge index
  private g: Float32Array; private p0: Uint32Array;
  constructor(g: Float32Array, p0: Uint32Array, n: number) {
    this.g = g; this.p0 = p0;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < g.length; i += 2) { if (g[i] < a) a = g[i]; if (g[i] > c) c = g[i]; if (g[i + 1] < b) b = g[i + 1]; if (g[i + 1] > d) d = g[i + 1]; }
    if (!g.length) { a = b = c = d = 0; }
    this.minX = a; this.minZ = b;
    this.cols = Math.floor((c - a) / this.cell) + 1; this.rows = Math.floor((d - b) / this.cell) + 1;
    const cnt = new Uint32Array(this.cols * this.rows + 1);
    const last = new Int32Array(this.cols * this.rows);
    const visit = (fn: (cell: number, e: number) => void) => {
      last.fill(-1);
      for (let e = 0; e < n; e++) for (let i = p0[e]; i + 1 < p0[e + 1]; i++) {
        const x0 = g[i * 2], z0 = g[i * 2 + 1], x1 = g[i * 2 + 2], z1 = g[i * 2 + 3];
        const c0 = this.c(Math.min(x0, x1)), c1 = this.c(Math.max(x0, x1)), r0 = this.r(Math.min(z0, z1)), r1 = this.r(Math.max(z0, z1));
        for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) { const k = r * this.cols + q; if (last[k] !== e) { last[k] = e; fn(k, e); } }
      }
    };
    visit((k) => cnt[k + 1]++);
    for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
    this.start = cnt.slice(); this.items = new Uint32Array(cnt[cnt.length - 1]);
    const w = cnt.slice();
    visit((k, e) => { this.items[w[k]++] = e; });
  }
  private c(x: number) { const v = Math.floor((x - this.minX) / this.cell); return v < 0 ? 0 : v >= this.cols ? this.cols - 1 : v; }
  private r(z: number) { const v = Math.floor((z - this.minZ) / this.cell); return v < 0 ? 0 : v >= this.rows ? this.rows - 1 : v; }
  within(x: number, z: number, rad: number): Set<number> {
    const out = new Set<number>();
    for (let r = this.r(z - rad); r <= this.r(z + rad); r++) for (let c = this.c(x - rad); c <= this.c(x + rad); c++) {
      const k = r * this.cols + c;
      for (let i = this.start[k]; i < this.start[k + 1]; i++) out.add(this.items[i]);
    }
    return out;
  }
  nearest(x: number, z: number, maxDist: number, ok: (e: number) => boolean): { e: number; s: number; dist: number; x: number; z: number; side: number } | null {
    let best = maxDist * maxDist, be = -1, bs = 0, bx = 0, bz = 0, side = 1;
    for (const e of this.within(x, z, maxDist)) {
      if (!ok(e)) continue;
      let s = 0;
      for (let i = this.p0[e]; i + 1 < this.p0[e + 1]; i++) {
        const ax = this.g[i * 2], az = this.g[i * 2 + 1], dx = this.g[i * 2 + 2] - ax, dz = this.g[i * 2 + 3] - az;
        const L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
        let t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + dx * t, qz = az + dz * t, d = (qx - x) ** 2 + (qz - z) ** 2;
        if (d < best) { best = d; be = e; bs = s + L * t; bx = qx; bz = qz; side = (x - ax) * -dz + (z - az) * dx >= 0 ? 1 : -1; }
        s += L;
      }
    }
    return be < 0 ? null : { e: be, s: bs, dist: Math.sqrt(best), x: bx, z: bz, side };
  }
}

function samplePts(g: Float32Array, ys: Float32Array | null, i0: number, i1: number, s: number, out: Sample): Sample {
  for (let i = i0; i + 1 < i1; i++) {
    const ax = g[i * 2], az = g[i * 2 + 1], dx = g[i * 2 + 2] - ax, dz = g[i * 2 + 3] - az, l = Math.hypot(dx, dz);
    if (s <= l || i + 2 >= i1) {
      const t = l > 0 ? Math.max(0, Math.min(1, s / l)) : 0;
      out.x = ax + dx * t; out.z = az + dz * t; out.tx = l > 0 ? dx / l : 1; out.tz = l > 0 ? dz / l : 0;
      out.y = ys ? ys[i] + (ys[i + 1] - ys[i]) * t : NaN;
      return out;
    }
    s -= l;
  }
  out.x = g[i0 * 2]; out.z = g[i0 * 2 + 1]; out.tx = 1; out.tz = 0; out.y = ys ? ys[i0] : NaN;
  return out;
}
const S = (): Sample => ({ x: 0, y: NaN, z: 0, tx: 1, tz: 0 });

/** offset polyline to the right (+) / left (−) with mitred joints */
export function offsetPolyline(p: ArrayLike<number>, off: number): number[] {
  const n = p.length / 2, o: number[] = [];
  for (let i = 0; i < n; i++) {
    let nx = 0, nz = 0, k = 1;
    const seg = (a: number, b: number) => { const dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    if (i === 0) [nx, nz] = seg(0, 1);
    else if (i === n - 1) [nx, nz] = seg(n - 2, n - 1);
    else {
      const a = seg(i - 1, i), b = seg(i, i + 1); nx = a[0] + b[0]; nz = a[1] + b[1];
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      k = 1 / Math.max(0.45, nx * a[0] + nz * a[1]);
    }
    o.push(p[i * 2] + nx * off * k, p[i * 2 + 1] + nz * off * k);
  }
  return o;
}

class CSR {
  start: Uint32Array; items: Uint32Array;
  constructor(n: number, a: Uint32Array, b: Uint32Array) {
    this.start = new Uint32Array(n + 1);
    const m = a.length;
    for (let i = 0; i < m; i++) { this.start[a[i] + 1]++; if (b[i] !== a[i]) this.start[b[i] + 1]++; }
    for (let i = 1; i <= n; i++) this.start[i] += this.start[i - 1];
    this.items = new Uint32Array(this.start[n]); const w = this.start.slice();
    for (let i = 0; i < m; i++) { this.items[w[a[i]]++] = i; if (b[i] !== a[i]) this.items[w[b[i]]++] = i; }
  }
  at(n: number) { return this.items.subarray(this.start[n], this.start[n + 1]); }
}

const CYCLE = 52; // s: phase 0 green 0–22, yellow –25, red; phase 1 green 26–48, yellow –51

export class RoadGraph {
  readonly nodeCount: number; readonly edgeCount: number;
  readonly nodeX: Float32Array; readonly nodeZ: Float32Array;
  /** junction id of the signal cluster a node belongs to, or -1 */
  readonly nodeSignal: Int32Array;
  private A: Record<string, any>; private H: GraphHeader;
  private csr: CSR; private cache: (RoadEdge | undefined)[]; private _grid: SegGrid | null = null;
  constructor(h: GraphHeader, a: Record<string, any>) {
    this.H = h; this.A = a;
    this.nodeX = a.nx; this.nodeZ = a.nz; this.nodeCount = a.nx.length; this.edgeCount = a.ea.length; this.nodeSignal = a.nsig;
    this.csr = new CSR(this.nodeCount, a.ea, a.eb);
    this.cache = new Array(this.edgeCount);
  }
  private get grid() { return (this._grid ??= new SegGrid(this.A.eg, this.A.ep, this.edgeCount)); }

  edge(i: number): RoadEdge {
    const c = this.cache[i]; if (c) return c;
    const a = this.A, f = a.ef[i], p0 = a.ep[i], p1 = a.ep[i + 1];
    const yo = a.eyo[i];
    return (this.cache[i] = {
      id: i, a: a.ea[i], b: a.eb[i], osmId: a.eid[i], cls: ROAD_CLASSES[a.ec[i]], names: this.H.names[a.en[i]] ?? null,
      width: a.ew[i], lanesF: a.elf[i], lanesB: a.elb[i], oneway: !!(f & F_ONEWAY), speed: a.es[i], surface: SURFACES[a.esu[i]],
      bridge: !!(f & F_BRIDGE), tunnel: !!(f & F_TUNNEL), passage: !!(f & F_PASSAGE), layer: a.ely[i],
      tram: !!(f & F_TRAM), trolley: !!(f & F_TROLLEY), lit: !!(f & F_LIT), restricted: !!(f & F_RESTRICTED),
      parkL: !!(f & F_PARKL), parkR: !!(f & F_PARKR), walkL: a.ewl[i], walkR: a.ewr[i], length: a.el[i],
      pts: a.eg.subarray(p0 * 2, p1 * 2), ys: yo >= 0 ? a.ey.subarray(yo, yo + p1 - p0) : null,
    });
  }
  edgesAt(n: number): Uint32Array { return this.csr.at(n); }
  isDrivable(e: RoadEdge) { return e.cls !== 'pedestrian' && !e.restricted; }
  laneCount(i: number) { return this.A.elf[i] + this.A.elb[i]; }
  laneDir(i: number, lane: number): 1 | -1 { return lane < this.A.elf[i] ? 1 : -1; }

  sample(i: number, s: number, out: Sample = S()): Sample {
    const a = this.A, yo = a.eyo[i], p0 = a.ep[i], p1 = a.ep[i + 1];
    const ys = yo >= 0 ? a.ey.subarray(yo, yo + p1 - p0) : null;
    if (!ys) return samplePts(a.eg, null, p0, p1, s, out);
    return samplePts(a.eg.subarray(p0 * 2, p1 * 2), ys, 0, p1 - p0, s, out);
  }
  /** signed offset of a lane centre from the centreline, + = right of a→b */
  laneOffset(i: number, lane: number): number {
    const e = this.edge(i), pr = e.parkR ? PARK_LANE : 0, pl = e.parkL ? PARK_LANE : 0;
    const gut = e.width > 5 ? 0.25 : 0;
    const r = e.width / 2 - pr - gut, l = -(e.width / 2 - pl - gut), n = e.lanesF + e.lanesB;
    if (n === 2 && !e.oneway && e.width - pr - pl < 4.4) return ((r + l) / 2) + (lane === 0 ? 0.5 : -0.5) * Math.max(0, (e.width - 3) / 2);
    const w = (r - l) / n;
    return lane < e.lanesF ? r - (lane + 0.5) * w : l + (lane - e.lanesF + 0.5) * w;
  }
  laneAt(i: number, lane: number, s: number, out: Sample = S()): Sample {
    const dir = this.laneDir(i, lane), L = this.A.el[i];
    this.sample(i, dir > 0 ? s : L - s, out);
    const off = this.laneOffset(i, lane);
    out.x += -out.tz * off; out.z += out.tx * off;
    if (dir < 0) { out.tx = -out.tx; out.tz = -out.tz; }
    return out;
  }
  sideAt(i: number, side: 'L' | 'R', s: number, off: number, out: Sample = S()): Sample {
    this.sample(i, s, out);
    const o = (this.A.ew[i] / 2 + off) * (side === 'R' ? 1 : -1);
    out.x += -out.tz * o; out.z += out.tx * o;
    return out;
  }
  openSpans(i: number, side: 'L' | 'R'): Float32Array {
    const a = this.A, k = i * 2 + (side === 'R' ? 1 : 0);
    return a.spans.subarray(a.spanp[k], a.spanp[k + 1]);
  }
  trim(i: number, end: 'a' | 'b'): number { return end === 'a' ? this.A.eta[i] : this.A.etb[i]; }

  turns(i: number, dir: 1 | -1): Turn[] {
    const e = this.edge(i), n = dir > 0 ? e.b : e.a, L = e.length;
    const p = this.sample(i, dir > 0 ? Math.max(0, L - 1) : Math.min(1, L));
    const ix = p.tx * dir, iz = p.tz * dir, out: Turn[] = [];
    for (const j of this.edgesAt(n)) {
      const o = this.edge(j);
      if (!this.isDrivable(o)) continue;
      for (const d of [1, -1] as const) {
        if ((d > 0 ? o.a : o.b) !== n || (d > 0 ? o.lanesF : o.lanesB) === 0) continue;
        if (j === i && d === -dir) continue; // U-turn handled below
        const q = this.sample(j, d > 0 ? Math.min(1, o.length) : Math.max(0, o.length - 1));
        const ox = q.tx * d, oz = q.tz * d;
        out.push({ edge: j, dir: d, angle: (Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz) * 180) / Math.PI });
      }
    }
    if (!out.length && (dir > 0 ? e.lanesB : e.lanesF) > 0) out.push({ edge: i, dir: -dir as 1 | -1, angle: 180 });
    return out;
  }
  connector(i: number, li: number, j: number, lj: number): Float32Array {
    const di = this.laneDir(i, li), dj = this.laneDir(j, lj), Li = this.A.el[i], Lj = this.A.el[j];
    const a = this.laneAt(i, li, Math.max(0, Li - Math.min(this.trim(i, di > 0 ? 'b' : 'a'), Li * 0.45)));
    const b = this.laneAt(j, lj, Math.min(Lj, Math.min(this.trim(j, dj > 0 ? 'a' : 'b'), Lj * 0.45)));
    const d = Math.hypot(b.x - a.x, b.z - a.z), k = d * 0.42, n = Math.max(3, Math.ceil(d / 1.5));
    const o = new Float32Array((n + 1) * 2);
    for (let t = 0; t <= n; t++) {
      const u = t / n, v = 1 - u, c0 = v * v * v, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u * u * u;
      o[t * 2] = c0 * a.x + c1 * (a.x + a.tx * k) + c2 * (b.x - b.tx * k) + c3 * b.x;
      o[t * 2 + 1] = c0 * a.z + c1 * (a.z + a.tz * k) + c2 * (b.z - b.tz * k) + c3 * b.z;
    }
    return o;
  }
  signalAt(i: number, dir: 1 | -1): { junction: number; phase: 0 | 1 } | null {
    const v = dir > 0 ? this.A.esf[i] : this.A.esb[i];
    return v < 0 ? null : { junction: v >> 1, phase: (v & 1) as 0 | 1 };
  }
  signalState(junction: number, phase: 0 | 1, time: number): 'green' | 'yellow' | 'red' {
    const t = (time + (junction * 17.3) % CYCLE + (phase ? CYCLE / 2 : 0)) % CYCLE;
    return t < 22 ? 'green' : t < 25 ? 'yellow' : 'red';
  }
  edgesIn(x: number, z: number, r: number): number[] { return [...this.grid.within(x, z, r)]; }

  nearest(x: number, z: number, maxDist = 60, f: GraphFilter = {}) {
    const h = this.grid.nearest(x, z, maxDist, (i) => {
      const e = this.edge(i);
      if (f.drivable && !this.isDrivable(e)) return false;
      if (f.named && !e.names) return false;
      if (f.noService && (e.cls === 'service' || e.cls === 'track')) return false;
      return true;
    });
    return h && { edge: this.edge(h.e), s: h.s, dist: h.dist, x: h.x, z: h.z, side: (h.side > 0 ? 'R' : 'L') as 'L' | 'R' };
  }

  route(from: { x: number; z: number }, to: { x: number; z: number }): PathResult | null {
    const a = this.nearest(from.x, from.z, 400, { drivable: true }), b = this.nearest(to.x, to.z, 400, { drivable: true });
    if (!a || !b) return null;
    const vmax = 70;
    return astar(this.nodeCount, this.nodeX, this.nodeZ, (n) => this.edgesAt(n),
      (i) => { const e = this.edge(i); return { a: e.a, b: e.b, len: e.length, cost: e.length * (vmax / Math.max(8, e.speed)) * (e.restricted ? 6 : 1), f: e.lanesF > 0 && e.cls !== 'pedestrian', r: e.lanesB > 0 && e.cls !== 'pedestrian', pts: e.pts }; },
      { e: a.edge.id, s: a.s, x: a.x, z: a.z }, { e: b.edge.id, s: b.s, x: b.x, z: b.z });
  }
}

/** Upper deck of the Sea Terminal: its footways are mapped as plain ways, but the floor is the port landmark's deck (port_lib/mole.ts DECK_RING, DECK). Service roads below stay on the quay. */
const DECK8 = { y: 8, ring: [264.5, -195.7, 273.3, -216.7, 282.8, -223.2, 507.5, -510.9, 566.6, -464.7, 343.8, -179.4, 331.1, -177.9, 323.4, -173.7, 306.1, -175.9, 286.5, -178.5] };
const onDeck8 = (x: number, z: number) => { const r = DECK8.ring; let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };

/**
 * `walkfix.json` (tools/pipeline/roads/walkfix.ts): sidewalk vertices the pipeline pushed 2.2 times too far out, into a house, as [edge, vertex, x, z] with the right
 * position, and edges that foot routes must not use. `edges` / `points` name the graph it was made for; any other graph is left alone.
 */
export interface WalkFix { edges: number; points: number; spikes: [number, number, number, number][]; skip: number[] }

export class WalkGraph {
  readonly nodeCount: number; readonly edgeCount: number; readonly nodeX: Float32Array; readonly nodeZ: Float32Array;
  private A: Record<string, any>; private csr: CSR; private cache: (WalkEdge | undefined)[]; private _grid: SegGrid | null = null;
  constructor(_h: GraphHeader, a: Record<string, any>) {
    this.A = a; this.nodeX = a.wnx; this.nodeZ = a.wnz; this.nodeCount = a.wnx.length; this.edgeCount = a.wa.length;
    this.csr = new CSR(this.nodeCount, a.wa, a.wb); this.cache = new Array(this.edgeCount);
  }
  private skip = new Set<number>();
  /** before anybody has read an edge */
  applyFix(f: WalkFix | null | undefined): boolean {
    const a = this.A, g = a.wg as Float32Array; if (!f || f.edges !== this.edgeCount || f.points !== g.length / 2) return false;
    const seen = new Set<number>(); for (const [i, k, x, z] of f.spikes) { const q = (a.wp[i] + k) * 2; g[q] = x; g[q + 1] = z; seen.add(i); }
    for (const i of seen) { let l = 0; for (let q = a.wp[i] + 1; q < a.wp[i + 1]; q++) l += Math.hypot(g[q * 2] - g[q * 2 - 2], g[q * 2 + 1] - g[q * 2 - 1]); a.wl[i] = l; }
    this.skip = new Set(f.skip); this.cache.fill(undefined); this._grid = null; return true;
  }
  private get grid() { return (this._grid ??= new SegGrid(this.A.wg, this.A.wp, this.edgeCount)); }
  edge(i: number): WalkEdge {
    const c = this.cache[i]; if (c) return c;
    const a = this.A, p0 = a.wp[i], p1 = a.wp[i + 1], yo = a.wyo[i];
    return (this.cache[i] = {
      id: i, a: a.wa[i], b: a.wb[i], kind: WALK_KINDS[a.wk[i]], width: a.ww[i], length: a.wl[i], road: a.wr[i], junction: a.wj[i],
      pts: a.wg.subarray(p0 * 2, p1 * 2), ys: this.deck8(i, yo >= 0 ? a.wy.subarray(yo, yo + p1 - p0) : null),
    });
  }
  private deck8(i: number, ys: Float32Array | null): Float32Array | null {
    const a = this.A, p0 = a.wp[i], n = a.wp[i + 1] - p0; if (WALK_KINDS[a.wk[i]] !== 'footway') return ys; let o: Float32Array | null = null;
    for (let k = 0; k < n; k++) { const x = a.wg[(p0 + k) * 2], z = a.wg[(p0 + k) * 2 + 1]; if (x < 200 || x > 620 || z < -560 || z > -150) return ys; if (!(ys && ys[k] >= DECK8.y) && onDeck8(x, z)) (o ??= ys ? ys.slice() : new Float32Array(n).fill(NaN))[k] = DECK8.y; }
    return o ?? ys;
  }
  edgesAt(n: number): Uint32Array { return this.csr.at(n); }
  edgesIn(x: number, z: number, r: number): number[] { return [...this.grid.within(x, z, r)]; }
  sample(i: number, s: number, out: Sample = S()): Sample { const e = this.edge(i); return samplePts(e.pts, e.ys, 0, e.pts.length / 2, s, out); }
  nearest(x: number, z: number, maxDist = 60, routable = false) {
    const h = this.grid.nearest(x, z, maxDist, (i) => !routable || !this.skip.has(i));
    return h && { edge: this.edge(h.e), s: h.s, dist: h.dist, x: h.x, z: h.z, side: (h.side > 0 ? 'R' : 'L') as 'L' | 'R' };
  }
  route(from: { x: number; z: number }, to: { x: number; z: number }): PathResult | null {
    const a = this.nearest(from.x, from.z, 400, true), b = this.nearest(to.x, to.z, 400, true);
    if (!a || !b) return null;
    const K: Record<WalkKind, number> = { sidewalk: 1, corner: 1, footway: 1, plaza: 1, crossing: 1.3, steps: 1.4, street: 1.8 };
    return astar(this.nodeCount, this.nodeX, this.nodeZ, (n) => this.edgesAt(n),
      (i) => { const e = this.edge(i); return { a: e.a, b: e.b, len: e.length, cost: e.length * K[e.kind], f: !this.skip.has(i), r: !this.skip.has(i), pts: e.pts }; },
      { e: a.edge.id, s: a.s, x: a.x, z: a.z }, { e: b.edge.id, s: b.s, x: b.x, z: b.z });
  }
}

interface AE { a: number; b: number; len: number; cost: number; f: boolean; r: boolean; pts: Float32Array }
interface End { e: number; s: number; x: number; z: number }
function cut(p: Float32Array, s0: number, s1: number): number[] {
  // sub-polyline between distances, reversed if s1 < s0
  const rev = s1 < s0; const lo = rev ? s1 : s0, hi = rev ? s0 : s1; const o: number[] = []; let d = 0;
  const q = samplePts(p, null, 0, p.length / 2, lo, S()); o.push(q.x, q.z);
  for (let i = 1; i < p.length / 2; i++) { d += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); if (d > lo + 0.01 && d < hi - 0.01) o.push(p[i * 2], p[i * 2 + 1]); }
  samplePts(p, null, 0, p.length / 2, hi, q); o.push(q.x, q.z);
  if (rev) { const r: number[] = []; for (let i = o.length - 2; i >= 0; i -= 2) r.push(o[i], o[i + 1]); return r; }
  return o;
}
function astar(n: number, nx: Float32Array, nz: Float32Array, at: (n: number) => Uint32Array, E: (i: number) => AE, A: End, B: End): PathResult | null {
  const ea = E(A.e), eb = E(B.e);
  if (A.e === B.e && (B.s >= A.s ? ea.f : ea.r)) {
    const p = cut(ea.pts, A.s, B.s);
    return { pts: Float32Array.from(p), length: Math.abs(A.s - B.s), edges: [{ edge: A.e, dir: B.s >= A.s ? 1 : -1 }] };
  }
  const g = new Map<number, number>(), from = new Map<number, number>(); // node -> signed edge (e+1)*dir
  const heap: number[] = [], key: number[] = [];
  const push = (k: number, v: number) => { let i = heap.length; heap.push(v); key.push(k); while (i) { const p = (i - 1) >> 1; if (key[p] <= key[i]) break; [key[p], key[i]] = [key[i], key[p]]; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const v = heap[0]; const lv = heap.pop()!, lk = key.pop()!; if (heap.length) { heap[0] = lv; key[0] = lk; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && key[l] < key[m]) m = l; if (r < heap.length && key[r] < key[m]) m = r; if (m === i) break; [key[m], key[i]] = [key[i], key[m]]; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return v; };
  const H = (v: number) => Math.hypot(nx[v] - B.x, nz[v] - B.z);
  const ca = ea.cost / Math.max(0.01, ea.len), cb = eb.cost / Math.max(0.01, eb.len);
  const seed = (v: number, c: number, sg: number) => { if (c < (g.get(v) ?? Infinity)) { g.set(v, c); from.set(v, sg); push(c + H(v), v); } };
  if (ea.f) seed(ea.b, (ea.len - A.s) * ca, A.e + 1);
  if (ea.r) seed(ea.a, A.s * ca, -(A.e + 1));
  let best = Infinity, bn = -1, bdir: 1 | -1 = 1;
  const done = new Set<number>();
  while (heap.length) {
    const lk = key[0]; const v = pop();
    if (lk >= best) break;
    if (done.has(v)) continue; done.add(v);
    const gv = g.get(v)!;
    if (v === eb.a && eb.f && gv + B.s * cb < best) { best = gv + B.s * cb; bn = v; bdir = 1; }
    if (v === eb.b && eb.r && gv + (eb.len - B.s) * cb < best) { best = gv + (eb.len - B.s) * cb; bn = v; bdir = -1; }
    for (const i of at(v)) {
      const e = E(i);
      const w = e.a === v && e.f ? e.b : e.b === v && e.r ? e.a : -1;
      if (w < 0 || done.has(w)) continue;
      seed(w, gv + e.cost, e.a === v ? i + 1 : -(i + 1));
    }
  }
  if (bn < 0) return null;
  const edges: { edge: number; dir: 1 | -1 }[] = [{ edge: B.e, dir: bdir }];
  let v = bn;
  for (let guard = 0; guard < 100000; guard++) {
    const f = from.get(v)!; const i = Math.abs(f) - 1, d = (f > 0 ? 1 : -1) as 1 | -1;
    edges.push({ edge: i, dir: d });
    const e = E(i);
    const prev = d > 0 ? e.a : e.b;
    if (i === A.e && Math.abs((g.get(v) ?? 0) - (d > 0 ? (ea.len - A.s) * ca : A.s * ca)) < 1e-6) break;
    v = prev;
  }
  edges.reverse();
  const out: number[] = [];
  const add = (p: ArrayLike<number>) => { for (let i = 0; i < p.length; i += 2) if (!out.length || Math.hypot(p[i] - out[out.length - 2], p[i + 1] - out[out.length - 1]) > 0.05) out.push(p[i], p[i + 1]); };
  edges.forEach((q, k) => {
    const e = E(q.edge);
    if (k === 0) add(cut(e.pts, A.s, q.dir > 0 ? e.len : 0));
    else if (k === edges.length - 1) add(cut(e.pts, q.dir > 0 ? 0 : e.len, B.s));
    else add(cut(e.pts, q.dir > 0 ? 0 : e.len, q.dir > 0 ? e.len : 0));
  });
  let len = 0; for (let i = 2; i < out.length; i += 2) len += Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]);
  return { pts: Float32Array.from(out), length: len, edges };
}

export interface RoadsData { graph: RoadGraph; walk: WalkGraph; tracks: { edges: TrackEdge[] }; routes: TransitRoute[]; junctions: Junction[] }
export function decodeRoads(h: GraphHeader, bin: ArrayBuffer, fix?: WalkFix | null): RoadsData {
  if (h.z) bin = unzlibSync(new Uint8Array(bin)).slice().buffer as ArrayBuffer;
  const a = decodeArrays(h, bin);
  const edges: TrackEdge[] = [];
  for (let i = 0; i < a.ta.length; i++) {
    const p0 = a.tp[i], p1 = a.tp[i + 1], yo = a.tyo[i], f = a.tf[i];
    edges.push({ id: i, a: a.ta[i], b: a.tb[i], osmId: a.tid[i], kind: TRACK_KINDS[a.tk[i]], service: h.trackServices[a.tsv[i]] ?? null, bed: BEDS[a.tbd[i]],
      electrified: !!(f & 1), bridge: !!(f & 2), tunnel: !!(f & 4), layer: a.tly[i], length: a.tl[i], pts: a.tg.subarray(p0 * 2, p1 * 2), ys: yo >= 0 ? a.ty.subarray(yo, yo + p1 - p0) : null });
  }
  const routes = h.routes.map(({ p0, p1, ...r }) => ({ ...r, pts: a.rg.subarray(p0 * 2, p1 * 2) as Float32Array }));
  const walk = new WalkGraph(h, a); walk.applyFix(fix);
  return { graph: new RoadGraph(h, a), walk, tracks: { edges }, routes, junctions: h.junctions };
}
