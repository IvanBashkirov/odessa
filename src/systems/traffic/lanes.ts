// The drivable lane network, built lazily from the roads graph: lane segments, junction connectors, which connectors
// cross each other. Pure TypeScript (browser + node soak test).
import type { RoadEdge, RoadsApi } from '@/systems/roads/api';
import { offsetPolyline } from '@/systems/roads/graph';
import type { SimVeh } from './sim';

export const RANK: Record<string, number> = { trunk: 0, primary: 1, link: 2, secondary: 2, tertiary: 3, unclassified: 4, residential: 5, living_street: 6, service: 7, track: 8, pedestrian: 9 };

export interface Seg {
  id: number; conn: boolean;
  edge: number; lane: number; dir: 1 | -1;
  pts: Float32Array; cum: Float32Array; len: number;
  /** comfortable speed limit here, m/s */
  vmax: number;
  /** vehicles whose front is on this segment, front-most first */
  veh: SimVeh[];
  // lanes
  e: RoadEdge; off: number; outs: Seg[];
  /** where to wait for the junction: far enough back not to stand in anybody's way (negative = never stop on this lane) */
  stopS: number;
  /** crossings: [s in travel direction, walkEdge] */
  cross: number[] | null;
  // connectors
  from: Seg | null; to: Seg | null; fromS: number; toS: number; angle: number;
  conf: Seg[]; /** light that rules this lane: approach id + stop line (m along the lane); undefined = not looked up yet */ sig: { id: number; s: number } | null | undefined; rank: number; node: number; /** junction complex this connector / lane is inside of; `enters` = connector leading into it */ cx: Complex | null; enters: boolean; mx: number; mz: number;
  /** where this connector's swept path meets others; who holds it; furthest point (m) at which my tail still matters */ zones: Zone[]; res: Res[]; maxHi: number; /** who is on the way to rest on this lane */ inc: SimVeh[]; /** changing out of this lane, body still partly on it */ leaving: SimVeh[]; appr: SimVeh[]; apprD: number[]; apprT: number;
}
/** x = the other connector; lo…hi = metres along mine, xlo…xhi = along x (negative = still on the lane before, > len = on the lane after) */
export interface Zone { x: Seg; lo: number; hi: number; xlo: number; xhi: number }
/** a reservation: vehicle v reaches the start of c when its odometer shows `at` */
export interface Res { c: Seg; v: SimVeh; at: number }
/** several nodes a few metres apart that work as one crossing; only so many cars fit inside before it locks up */
export interface Complex { nodes: Set<number>; edges: Set<number>; cap: number; n: number; /** step in which n was counted */ stamp: number; /** somebody inside has stood for a while waiting for his way out: nobody new comes in until he is gone */ jam?: boolean; /** arms that lead in (edge*2+dir): when one last asked in vain, when one was last let in */ arms?: Map<number, { ask: number; served: number }> }
export interface P { x: number; z: number; tx: number; tz: number }

export function segAt(g: Seg, s: number, o: P): P {
  const c = g.cum, n = c.length; let i = 1;
  if (n > 8) { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < s) lo = m + 1; else hi = m; } i = lo; } else while (i < n - 1 && c[i] < s) i++;
  const p = g.pts, k = i * 2, dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = c[i] - c[i - 1] || 1e-3, t = (s - c[i - 1]) / l;
  o.x = p[k - 2] + dx * t; o.z = p[k - 1] + dz * t; o.tx = dx / l; o.tz = dz / l; return o;
}
function sub(p: ArrayLike<number>, a: number, b: number): number[] {
  const o: number[] = []; let s = 0;
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue;
    if (!o.length && s + l >= a) { const t = Math.max(0, (a - s) / l); o.push(p[i - 2] + dx * t, p[i - 1] + dz * t); }
    if (o.length) { if (s + l >= b) { const t = Math.min(1, (b - s) / l); o.push(p[i - 2] + dx * t, p[i - 1] + dz * t); return o; } o.push(p[i], p[i + 1]); }
    s += l;
  }
  return o;
}
const PRE = 14, POST = 13;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class LaneNet {
  segs: Seg[] = []; private lanes = new Map<number, Seg>(); private conns = new Map<number, Seg>(); private cells = new Map<number, Seg[]>();
  crossByEdge = new Map<number, number[]>(); private deadMemo = new Map<number, boolean>();
  /** the way the trams run, so that no car is sent up a lane where they come head-on */
  private rail = new Map<number, number[]>(); private openMemo = new Map<number, number>();
  constructor(readonly R: Pick<RoadsApi, 'graph' | 'walk'>, cross: ArrayLike<number> = [], trams: { pts: ArrayLike<number> }[] = []) {
    for (const t of trams) for (let i = 0; i + 3 < t.pts.length; i += 2) { const x = t.pts[i], z = t.pts[i + 1], dx = t.pts[i + 2] - x, dz = t.pts[i + 3] - z, L = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.ceil(L / 3)); for (let q = 0; q < n; q++) { const X = x + (dx * q) / n, Z = z + (dz * q) / n, k = Math.floor(X / 8) * 65536 + Math.floor(Z / 8); const l = this.rail.get(k); if (l) l.push(X, Z, dx / L, dz / L); else this.rail.set(k, [X, Z, dx / L, dz / L]); } }
    for (let i = 0; i < cross.length; i += 3) { const l = this.crossByEdge.get(cross[i]); if (l) l.push(cross[i + 1], cross[i + 2]); else this.crossByEdge.set(cross[i], [cross[i + 1], cross[i + 2]]); }
  }
  usable(e: RoadEdge) { return !e.restricted && !e.passage && e.cls !== 'pedestrian' && e.cls !== 'track' && e.cls !== 'service'; }
  private mk(conn: boolean, pts: ArrayLike<number>, e: RoadEdge): Seg {
    const n = pts.length / 2, cum = new Float32Array(n); for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.max(1e-4, Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]));
    const g: Seg = { id: this.segs.length, conn, edge: e.id, lane: 0, dir: 1, pts: Float32Array.from(pts), cum, len: cum[n - 1], vmax: 10, veh: [], e, off: 0, outs: [], stopS: cum[n - 1], cross: null, from: null, to: null, fromS: 0, toS: 0, angle: 0, conf: [], sig: undefined, rank: 0, node: -1, cx: null, enters: false, mx: 0, mz: 0, zones: [], res: [], maxHi: 0, inc: [], leaving: [], appr: [], apprD: [], apprT: 0 };
    this.segs.push(g); return g;
  }
  /** lanes in the direction `dir` of edge i, numbered from the right kerb */
  private cxMemo = new Map<number, Complex | null>();
  complex(node: number): Complex | null {
    const m = this.cxMemo.get(node); if (m !== undefined) return m; const G = this.R.graph; const nodes = new Set([node]), edges = new Set<number>(), q = [node]; let len = 0;
    while (q.length && nodes.size < 24) { const n = q.pop()!; for (const i of G.edgesAt(n)) { const e = G.edge(i); if (edges.has(i) || !this.usable(e) || e.length > 34) continue; const o = e.a === n ? e.b : e.a; let deg = 0; for (const j of G.edgesAt(o)) if (this.usable(G.edge(j))) deg++; if (deg < 3) continue; edges.add(i); len += e.length; if (!nodes.has(o)) { nodes.add(o); q.push(o); } } }
    /* close the ring: links whose two ends are in already, also those with a kink or two on the way */
    const uses = (n: number) => { const l: number[] = []; for (const j of G.edgesAt(n)) if (this.usable(G.edge(j))) l.push(j); return l; };
    if (nodes.size >= 3) for (const n of [...nodes]) for (const i0 of uses(n)) { if (edges.has(i0)) continue; const way: number[] = [], mid: number[] = []; let i = i0, at = n, sum = 0, ok = false; while (sum <= 45 && way.length < 5) { const e = G.edge(i); way.push(i); sum += e.length; at = e.a === at ? e.b : e.a; if (nodes.has(at)) { ok = sum <= 45 && at !== n; break; } const l = uses(at); if (l.length !== 2) break; mid.push(at); i = l[0] === i ? l[1] : l[0]; } if (ok) { for (const w of way) if (!edges.has(w)) { edges.add(w); len += G.edge(w).length; } for (const m of mid) nodes.add(m); } }
    let own = 0; for (const j of G.edgesAt(node)) if (this.usable(G.edge(j))) own++; /* a kink in an arm is no part of the square: one square, one count */
    const c = nodes.size < 3 || own < 3 ? null : { nodes, edges, cap: Math.max(2, Math.floor(len / 7) - 1), n: 0, stamp: -1 }; if (c) for (const n of nodes) this.cxMemo.set(n, c); else this.cxMemo.set(node, null); return c;
  }
  /** lanes a car may use: the leftmost ones are not counted where the track of oncoming trams lies in them */
  laneCount(i: number, dir: 1 | -1): number {
    const e = this.R.graph.edge(i), n = dir > 0 ? e.lanesF : e.lanesB; if (n < 2 || !this.rail.size) return n; const key = i * 2 + (dir > 0 ? 1 : 0); let m = this.openMemo.get(key); if (m !== undefined) return m;
    this.openMemo.set(key, n); m = 1; while (m < n && !this.headOn(this.lane(i, dir, m))) m++; /* nor what lies to the left of such a track */ this.openMemo.set(key, m); return m;
  }
  private headOn(g: Seg): boolean {
    const p: P = { x: 0, z: 0, tx: 0, tz: 0 }; let hit = 0, all = 0; for (let s = 0.5; s < g.len; s += 3) { all++; segAt(g, s, p); const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8); let on = false; for (let a = -1; a <= 1 && !on; a++) for (let b = -1; b <= 1 && !on; b++) { const l = this.rail.get((cx + a) * 65536 + cz + b); if (l) for (let q = 0; q < l.length; q += 4) { const dx = p.x - l[q], dz = p.z - l[q + 1]; if (l[q + 2] * p.tx + l[q + 3] * p.tz < -0.8 && Math.abs(dx * p.tx + dz * p.tz) < 2.5 && Math.abs(-dx * p.tz + dz * p.tx) < 1.7) { on = true; break; } } } if (on) hit++; }
    return hit > all * 0.4;
  }
  lane(i: number, dir: 1 | -1, k: number): Seg {
    const G = this.R.graph, e = G.edge(i), lane = dir > 0 ? k : e.lanesF + k, key = i * 16 + lane; let g = this.lanes.get(key); if (g) return g;
    const L = e.length, ta = Math.min(G.trim(i, 'a'), L * 0.42), tb = Math.min(G.trim(i, 'b'), L * 0.42);
    let c = sub(e.pts, ta, L - tb); if (c.length < 4) c = Array.from(e.pts);
    const off0 = G.laneOffset(i, lane) * dir, off = (e.lanesF && e.lanesB ? Math.max(1.35 + 2.7 * ((dir > 0 ? e.lanesF : e.lanesB) - 1 - k), off0) : off0) * dir; // two directions never closer than two cars are wide
    if (Math.hypot(e.pts[0] + 107, e.pts[1] - 2185) < 3 && e.oneway && dir > 0) { const o = offsetPolyline(c, -2.4); c = o; } // this one-way slip by the station is mapped on top of the kerb lane that comes the other way: keep to its own side
    let o = offsetPolyline(c, off);
    if (dir < 0) { const r: number[] = []; for (let q = o.length - 2; q >= 0; q -= 2) r.push(o[q], o[q + 1]); o = r; }
    g = this.mk(false, o, e); g.lane = k; g.dir = dir; g.off = off * dir; g.rank = RANK[e.cls] ?? 5;
    const p = g.pts; let vc = 40; for (let q = 2; q + 3 < p.length; q += 2) { const a = Math.atan2(p[q] - p[q - 2], p[q + 1] - p[q - 1]), b = Math.atan2(p[q + 2] - p[q], p[q + 3] - p[q + 1]), d = Math.abs(wrap(a - b)); if (d > 0.12) vc = Math.min(vc, Math.sqrt(2.6 * Math.max(4, Math.min(14, (g.cum[q / 2 + 1] - g.cum[q / 2 - 1]) / 2) / d))); }
    const lim = ({ trunk: 70, primary: 58, secondary: 50, tertiary: 46, link: 42, unclassified: 40, residential: 33, living_street: 18 } as Record<string, number>)[e.cls] ?? 30;
    g.vmax = Math.max(3, Math.min(vc, (Math.min(lim, Math.max(20, e.speed)) / 3.6) * (e.surface === 'sett' ? 0.72 : e.surface === 'dirt' || e.surface === 'gravel' ? 0.5 : 1)));
    const cr = this.crossByEdge.get(i); if (cr) { g.cross = []; for (let q = 0; q < cr.length; q += 2) { const s = dir > 0 ? cr[q] - ta : L - tb - cr[q]; /* below 0: inside the crossing, just before this lane begins; whoever turns in stops for it too */ if (s > -14 && s < g.len + 4) g.cross.push(Math.min(s, g.len), cr[q + 1]); } if (!g.cross.length) g.cross = null; }
    this.lanes.set(key, g); return g;
  }
  hasLane(i: number, dir: 1 | -1, k: number) { return k >= 0 && k < this.laneCount(i, dir); }
  /** a street that only leads back out of itself */
  deadEnd(i: number, dir: 1 | -1): boolean {
    const k = i * 2 + (dir > 0 ? 1 : 0); const m = this.deadMemo.get(k); if (m !== undefined) return m; this.deadMemo.set(k, false);
    const t = this.turns(i, dir); let r = !t.length; if (t.length === 1 && !r) r = this.R.graph.edge(i).length < 400 && this.deadEnd(t[0].edge, t[0].dir); this.deadMemo.set(k, r); return r;
  }
  turns(i: number, dir: 1 | -1) { return this.R.graph.turns(i, dir).filter((t) => t.edge !== i && this.usable(this.R.graph.edge(t.edge))); }
  targetLane(from: Seg, j: number, dj: 1 | -1, angle: number) { const n = this.laneCount(from.edge, from.dir), m = this.laneCount(j, dj); return angle < -35 ? m - 1 - Math.min(n - 1 - from.lane, m - 1) : Math.min(from.lane, m - 1); }

  private built = new Set<number>();
  /** every way through a crossing (and its neighbours a few metres on) exists before anybody uses it: stop lines and conflicts must not change under the cars */
  private build(node: number) {
    const G = this.R.graph, q = [node], seen = new Set(q); while (q.length && seen.size < 30) { const n = q.pop()!; for (const i of G.edgesAt(n)) { const e = G.edge(i), o = e.a === n ? e.b : e.a; if (this.usable(e) && e.length < 45 && !seen.has(o)) { seen.add(o); q.push(o); } } }
    const todo = [...seen].filter((n) => !this.built.has(n)); for (const n of todo) this.built.add(n);
    for (const n of todo) for (const i of G.edgesAt(n)) { const e = G.edge(i); if (!this.usable(e)) continue; const d: 1 | -1 = e.b === n ? 1 : -1; for (let k = 0; k < this.laneCount(i, d); k++) { const g = this.lane(i, d, k); for (const t of this.turns(i, d)) { if (Math.abs(t.angle) > 150) continue; this.connector(g, t.edge, t.dir, this.targetLane(g, t.edge, t.dir, t.angle)); } } }
  }
  connector(from: Seg, j: number, dj: 1 | -1, lj: number): Seg {
    const nd = from.dir > 0 ? from.e.b : from.e.a; if (!this.built.has(nd)) this.build(nd);
    const to = this.lane(j, dj, lj), key = from.id * 100003 + to.id; let c = this.conns.get(key); if (c) return c;
    const a: P = { x: 0, z: 0, tx: 0, tz: 0 }, b: P = { x: 0, z: 0, tx: 0, tz: 0 }; segAt(from, from.len, a); segAt(to, 0, b);
    let ang = wrap(Math.atan2(b.tx, -b.tz) - Math.atan2(a.tx, -a.tz)); const A = Math.abs(ang), D0 = Math.hypot(b.x - a.x, b.z - a.z);
    // leave the lane earlier / join later when the kerb trim alone is too tight for the turn
    const jog = A < 0.5 ? Math.abs(-(b.x - a.x) * a.tz + (b.z - a.z) * a.tx) : 0; // lanes that do not line up: drift across, no twist
    const need = jog > 0.25 && A < 0.35 ? Math.min(13, jog * 3.2) : A < 0.06 ? 0 : A > 2.6 ? 7 : Math.min(11, 1.5 + 6 * Math.tan(Math.min(1.2, A / 2))); const have = D0 / 2; const cut = Math.max(0, need - have);
    const fs = from.len - Math.min(cut, from.len * 0.4), ts = Math.min(cut, to.len * 0.4);
    segAt(from, fs, a); segAt(to, ts, b); const d = Math.hypot(b.x - a.x, b.z - a.z); const o: number[] = [];
    if (d < 0.25) o.push(a.x, a.z, a.x + a.tx * 0.05, a.z + a.tz * 0.05); else {
      ang = wrap(Math.atan2(b.tx, -b.tz) - Math.atan2(a.tx, -a.tz)); const k = A > 2.6 ? Math.max(6, d * 1.2) : A < 0.06 && d < 3 ? d / 3 : d * (0.36 + 0.05 * A), n = A < 0.05 && d < 6 && jog < 0.25 ? 1 : Math.max(4, Math.min(16, Math.ceil(d / 1.4)));
      for (let q = 0; q <= n; q++) { const u = q / n, v = 1 - u, c0 = v * v * v, c1 = 3 * v * v * u, c2 = 3 * v * u * u, c3 = u * u * u; o.push(c0 * a.x + c1 * (a.x + a.tx * k) + c2 * (b.x - b.tx * k) + c3 * b.x, c0 * a.z + c1 * (a.z + a.tz * k) + c2 * (b.z - b.tz * k) + c3 * b.z); }
    }
    c = this.mk(true, o, to.e); c.from = from; c.to = to; c.fromS = fs; c.toS = ts; c.angle = (ang * 180) / Math.PI; c.rank = from.rank;
    c.node = from.dir > 0 ? from.e.b : from.e.a; c.cx = this.complex(c.node); c.enters = !!c.cx && !c.cx.edges.has(from.edge) && c.cx.edges.has(to.edge); if (c.cx && c.cx.edges.has(to.edge)) to.cx = c.cx;
    const r = A < 0.08 ? 200 : c.len / A; c.vmax = Math.max(A > 2.6 ? 2.2 : 3, Math.min(Math.max(from.vmax, to.vmax), Math.sqrt(2.3 * r)));
    from.outs.push(c); this.conns.set(key, c);
    // big crossings are several graph nodes: look at every connector nearby, not only at this node
    const m = c.pts.length >> 1 & ~1; c.mx = c.pts[m]; c.mz = c.pts[m + 1]; const gx = Math.floor(c.mx / 32), gz = Math.floor(c.mz / 32);
    for (let i = -1; i <= 1; i++) for (let q = -1; q <= 1; q++) for (const x of this.cells.get((gx + i) * 65536 + gz + q) ?? []) { if (Math.hypot(x.mx - c.mx, x.mz - c.mz) > (x.len + c.len) / 2 + 16) continue; if (x.from!.e.layer !== c.from!.e.layer) continue; this.zone(c, x); }
    const ck = gx * 65536 + gz, l = this.cells.get(ck); if (l) l.push(c); else this.cells.set(ck, [c]);
    return c;
  }
  /** how far a car in this lane may shift without getting in the way of the lanes beside it: [left (≤ 0), right (≥ 0)] */
  play(g: Seg): [number, number] { const n = this.laneCount(g.edge, g.dir), opp = this.laneCount(g.edge, -g.dir as 1), half = g.e.width / 2 - 0.95; return [g.lane < n - 1 ? -0.3 : opp ? Math.min(0, 1.3 - g.off) : Math.min(0, -half - g.off), g.lane > 0 ? 0.3 : Math.max(0, half - g.off)]; }
  /** OSM draws some carriageways closer together than their lanes are wide: sideways shift (m, + = right) every 3 m that shares the difference */
  apart(g: Seg): Float32Array | null {
    const n = Math.max(1, Math.round(g.len / 3)), o = new Float32Array(n + 1), q: P = { x: 0, z: 0, tx: 0, tz: 0 }; let any = false; const near = new Set<number>(); for (let s = 0; s <= g.len + 11; s += 12) { segAt(g, Math.min(s, g.len), q); for (const i of this.R.graph.edgesIn(q.x, q.z, 14)) if (i !== g.edge) near.add(i); }
    const L: Seg[] = []; for (const i of near) { const e = this.R.graph.edge(i); if (!this.usable(e) || e.layer !== g.e.layer) continue; for (const d of [1, -1] as const) for (let k = 0; k < this.laneCount(i, d); k++) L.push(this.lane(i, d, k)); } if (!L.length) return null;
    for (let i = 0; i <= n; i++) { segAt(g, Math.min(g.len, i * 3), q); let w = 0; for (const l of L) { const P = l.pts; for (let k = 2; k < P.length; k += 2) { const dx = P[k] - P[k - 2], dz = P[k + 1] - P[k - 1], c = Math.hypot(dx, dz) || 1e-3, rx = q.x - P[k - 2], rz = q.z - P[k - 1], t = (rx * dx + rz * dz) / c; if (t < 0.2 || t > c - 0.2 || Math.abs(dx * q.tx + dz * q.tz) / c < 0.9) continue; const la = -(P[k - 2] + (dx * t) / c - q.x) * q.tz + (P[k - 1] + (dz * t) / c - q.z) * q.tx, a = Math.abs(la); if (a < 2.6) w -= Math.sign(la || (g.id < l.id ? 1 : -1)) * (2.6 - a) * 0.5; } } w *= Math.min(1, Math.min(i * 3, g.len - i * 3) / 9 + 0.05); o[i] = Math.max(-1.2, Math.min(1.2, w)); if (Math.abs(w) > 0.04) any = true; }
    return any ? o : null;
  }
  private sweepMemo = new Map<Seg, Float32Array>();
  /** points every metre along the way through: the last PRE m of the lane before, the connector, the first POST m of the lane after */
  private sweep(c: Seg): Float32Array {
    let o = this.sweepMemo.get(c); if (o) return o; const n = Math.ceil(c.len) , a = -Math.min(PRE, Math.floor(c.fromS)), b = Math.min(POST, Math.floor(c.to!.len - c.toS)); const l: number[] = []; const p: P = { x: 0, z: 0, tx: 0, tz: 0 };
    for (let q = a; q < 0; q++) { segAt(c.from!, c.fromS + q, p); l.push(p.x, p.z, q); } for (let q = 0; q <= n; q++) { const s = Math.min(c.len, q); segAt(c, s, p); l.push(p.x, p.z, s); } for (let q = 1; q <= b; q++) { segAt(c.to!, c.toS + q, p); l.push(p.x, p.z, c.len + q); }
    o = Float32Array.from(l); this.sweepMemo.set(c, o); return o;
  }
  /** do the swept paths of two connectors touch, and from where to where on each */
  private zone(a: Seg, b: Seg) {
    const af = a.from!, bf = b.from!, at = a.to!, bt = b.to!; if (af === bf || at === bf || bt === af) return; const merge = at === bt;
    const sideIn = af.edge === bf.edge, sideOut = at.edge === bt.edge, ab = af.edge === bt.edge, ba = at.edge === bf.edge; // lanes of one street lie side by side: only the junction itself counts there
    const lim = ((sideIn && af.dir === bf.dir) || (sideOut && !merge)) && Math.abs(a.angle) < 12 && Math.abs(b.angle) < 12 ? 1.95 : sideIn || sideOut ? ((Math.abs(a.angle) > 35 && Math.abs(b.angle) > 35) || (Math.min(af.len, bf.len, at.len, bt.len) < 12 && Math.max(Math.abs(a.angle), Math.abs(b.angle)) > 20) ? 3.6 : 2.7) : 2.4, A = this.sweep(a), C = this.sweep(b); let lo = 1e9, hi = -1e9, xlo = 1e9, xhi = -1e9;
    for (let i = 0; i < A.length; i += 3) { const s = A[i + 2], sa = s < 0 ? -1 : s > a.len ? 1 : 0; if (sa > 0 && merge) break;
      for (let j = 0; j < C.length; j += 3) { const dx = A[i] - C[j], dz = A[i + 1] - C[j + 1], d2 = dx * dx + dz * dz; if (d2 >= lim * lim) { if (d2 > 900) j += 57; else if (d2 > 200) j += 24; continue; } const q = C[j + 2], sb = q < 0 ? -1 : q > b.len ? 1 : 0;
        if (sb > 0 && merge) continue; if (sa < 0 && sb < 0 && sideIn || sa > 0 && sb > 0 && sideOut || sa < 0 && sb > 0 && ab || sa > 0 && sb < 0 && ba) continue; if (s < lo) lo = s; if (s > hi) hi = s; if (q < xlo) xlo = q; if (q > xhi) xhi = q; } }
    if (merge) { hi = a.len + 0.5; xhi = b.len + 0.5; if (lo > 1e8) { lo = a.len - 1; xlo = b.len - 1; } } if (lo > 1e8) return;
    this.put(a, { x: b, lo: lo - 0.5, hi: hi + 0.5, xlo: xlo - 0.5, xhi: xhi + 0.5 }); this.put(b, { x: a, lo: xlo - 0.5, hi: xhi + 0.5, xlo: lo - 0.5, xhi: hi + 0.5 });
  }
  private put(c: Seg, z: Zone) { c.zones.push(z); c.conf.push(z.x); c.maxHi = Math.max(c.maxHi, z.hi); const f = c.from!; f.stopS = Math.max(-1, Math.min(f.stopS, c.fromS + z.lo - 0.6)); }
}
