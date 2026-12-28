// Every tram of the city runs all the time: one number (distance along its circuit) per tram, stepped rarely when far away.
import type { GameContext } from '@/core/api';
import type { Names, RoadsApi } from '@/systems/roads/api';
import type { Vehicle, VehiclesApi } from '@/systems/vehicles/api';
import type { SignalsApi } from '@/systems/infra/api';
import type { TrafficCore } from '../traffic/core';
import type { Obst, SimVeh } from '../traffic/sim';
import { segAt } from '../traffic/lanes';
import type { TramLine } from './derive';
import type { Unit } from './unit';

const D2R = Math.PI / 180, CELL = 8, STEP = 4, GAPCAR = 1.2, /** a switch needs this many metres until the two tracks are a tram apart */ CLEAR = 18; const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface Pt { x: number; z: number; tx: number; tz: number }
const p: Pt = { x: 0, z: 0, tx: 1, tz: 0 }, p2: Pt = { x: 0, z: 0, tx: 1, tz: 0 };

/** the map joins some rails with a sideways step of half a metre: a tram would jerk there. Lay an easy S-curve over it (heading in ≈ heading out, a kink between). */
const CAP = 0.6;
/** distance from a point to the stretch a..b of a polyline */
const off = (p: number[], a: number, b: number, x: number, z: number) => { let m = 1e9; for (let i = a * 2; i < b * 2 && i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z)); } return m; };
/** a curve that would leave the map by more than CAP is a real turnout, not a splice, and stays (same rule as tools/pipeline/roads/railfix.ts) */
function ease(q: number[]): number[] {
  const n = q.length / 2, c = [0]; for (let i = 1; i < n; i++) c.push(c[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1])); const h = (i: number) => Math.atan2(q[i * 2 + 2] - q[i * 2], q[i * 2 + 1] - q[i * 2 + 3]); const W = 11, o: number[] = []; let i = 0;
  const at = (s: number, from: number) => { let k = from; while (k < n - 2 && c[k + 1] < s) k++; const t = (s - c[k]) / (c[k + 1] - c[k] || 1); return { k, x: q[k * 2] + (q[k * 2 + 2] - q[k * 2]) * t, z: q[k * 2 + 1] + (q[k * 2 + 3] - q[k * 2 + 1]) * t, h: h(k) }; };
  while (i < n) {
    const kink = i > 0 && i < n - 1 && c[i] > W + 1 && c[i] < c[n - 1] - 2 * W && Math.abs(wrap(h(i) - h(i - 1))) > 0.12; let done = false;
    if (kink) { let a = i; while (a > 0 && c[a] > c[i] - W) a--; const A = at(c[i] - W, a); let last = i; for (let j = i + 1; j < n - 1 && c[j] < c[i] + 9; j++) if (Math.abs(wrap(h(j) - h(j - 1))) > 0.12) last = j; const B = at(c[last] + W, last);
      if (last > i && Math.abs(wrap(B.h - A.h)) < 0.2 && o.length > 4) { let keep = o.length; while (keep > 4 && Math.hypot(o[keep - 2] - q[i * 2], o[keep - 1] - q[i * 2 + 1]) < W && (o[keep - 2] - A.x) * Math.sin(A.h) - (o[keep - 1] - A.z) * Math.cos(A.h) > -0.1) keep -= 2; const l = Math.hypot(B.x - A.x, B.z - A.z), ax = Math.sin(A.h) * l, az = -Math.cos(A.h) * l, bx = Math.sin(B.h) * l, bz = -Math.cos(B.h) * l; const cur: number[] = []; let worst = 0; const N = Math.ceil(l / 1.5); for (let k = 0; k <= N; k++) { const t = k / N, u = t * t, w = u * t, e = 2 * w - 3 * u + 1, f = w - 2 * u + t, g = 3 * u - 2 * w, m = w - u; cur.push(e * A.x + f * ax + g * B.x + m * bx, e * A.z + f * az + g * B.z + m * bz); } for (let k = 0; k < cur.length; k += 2) worst = Math.max(worst, off(q, a, B.k + 1, cur[k], cur[k + 1])); if (worst <= CAP) { o.length = keep; o.push(...cur); i = B.k + 1; done = true; } } }
    if (!done) { o.push(q[i * 2], q[i * 2 + 1]); i++; }
  }
  return o;
}
export { ease };
export class Line {
  cum: Float64Array; vmax: Float32Array; sig: [number, number][] = []; /** where the rails cut the way behind somebody else's light and the tram has none of its own: here it simply goes first */ free: number[] = []; /** stretches where trams also come the other way on the same rails: [s0, s1, block, direction] */ single: [number, number, number, number][] = []; stops: TramLine['stops']; length: number; street: Uint8Array; private bend: Float32Array;
  readonly L: TramLine;
  constructor(L0: TramLine, R: RoadsApi, S: SignalsApi | undefined, tracks: TrackGrid) {
    const L = (this.L = { ...L0, pts: ease(L0.pts) });
    const q = L.pts, n = q.length / 2; this.cum = new Float64Array(n); for (let i = 1; i < n; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]); this.length = this.cum[n - 1];
    this.stops = L.stops.filter((s, i) => !(i > 0 && i === L.stops.length - 1 && s.s > this.length - 30 && L.stops[0].s < 30)); const m = Math.ceil(this.length / STEP); const v = (this.vmax = new Float32Array(m)); this.street = new Uint8Array(m); this.bend = new Float32Array(m); let bed = 1; const seen = new Set<number>(); const ap = new Map<number, NonNullable<SignalsApi['approaches']>>();
    for (const a of S?.approaches ?? []) { const k = Math.floor(a.x / 16) * 65536 + Math.floor(a.z / 16), l = ap.get(k); if (l) l.push(a); else ap.set(k, [a]); }
    for (let i = 0; i < m; i++) {
      const s = i * STEP; this.at(s, p); const t = tracks.bed(p.x, p.z); if (t >= 0) bed = t; this.street[i] = bed; this.at(s - 7, p2); const h0 = Math.atan2(p2.tx, -p2.tz); this.at(s + 7, p2); const d = Math.abs(wrap(Math.atan2(p2.tx, -p2.tz) - h0)); this.bend[i] = Math.min(1.1, 1.35 * Math.abs(d)); v[i] = Math.min(bed === 1 ? 10 : 13.6, Math.max(3, Math.sqrt(0.62 * (14 / Math.max(d, 1e-3)))));
      const h = (Math.atan2(p.tx, -p.tz) / D2R + 360) % 360; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const g of ap.get((Math.floor(p.x / 16) + a) * 65536 + Math.floor(p.z / 16) + b) ?? []) { const dx = g.x - p.x, dz = g.z - p.z, al = dx * p.tx + dz * p.tz, la = Math.abs(-dx * p.tz + dz * p.tx); if (al < 0 || al >= STEP || la > 10 || Math.abs(((g.heading - h + 540) % 360) - 180) > 30 || seen.has(g.id)) continue; seen.add(g.id); this.sig.push([s + al - 1, g.id]); }
    }
    // the body turns with its bogies: how fast it swings round within 3 m of rail decides what is comfortable
    const yaw = (f: number) => { this.at(f - 3.5, p); this.at(f - 10.5, p2); return Math.atan2(p.x - p2.x, p2.z - p.z); }; for (let i = 0; i < m; i++) for (let k = 0; k < STEP; k += 1.5) { const f = i * STEP + k, d = Math.abs(wrap(yaw(f + 1.5) - yaw(f - 1.5))) / 3; if (d > 0.012) v[i] = Math.min(v[i], Math.max(2.4, Math.sqrt(1.15 / d))); }
    this.sig.sort((a, b) => a[0] - b[0]); this.sig = this.sig.filter((a, i) => !i || a[0] - this.sig[i - 1][0] > 3); // one light per stop line
    const far = new Map<number, NonNullable<SignalsApi['approaches']>>(); for (const a of S?.approaches ?? []) { const k = Math.floor(a.x / 32) * 65536 + Math.floor(a.z / 32), l = far.get(k); if (l) l.push(a); else far.set(k, [a]); }
    if (far.size) for (let s = 0; s < this.length; s += 2) { this.at(s, p); let hit = false; const cx = Math.floor(p.x / 32), cz = Math.floor(p.z / 32); for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const g of far.get((cx + a) * 65536 + cz + b) ?? []) { const vx = Math.sin(g.heading * D2R), vz = -Math.cos(g.heading * D2R), wx = p.x - g.x, wz = p.z - g.z, f = wx * vx + wz * vz; if (f > 0 && f < 28 && Math.abs(wx * vz - wz * vx) < 1.5 && Math.abs(vx * p.tx + vz * p.tz) < 0.7) { hit = true; break; } }
      if (hit && !this.sig.some(([q]) => s - q > -1 && s - q < 62) && !(this.free.length && s - this.free[this.free.length - 1] < 5)) this.free.push(s); }
    for (let r = 0; r < 2; r++) for (let i = m - 1; i >= 0; i--) { const nx = v[(i + 1) % m]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * 0.8 * STEP)); } void R;
  }
  norm(s: number) { const L = this.length; return ((s % L) + L) % L; }
  at(s: number, o: Pt): Pt { s = this.norm(s); const c = this.cum; let lo = 1, hi = c.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < s) lo = m + 1; else hi = m; } const q = this.L.pts, k = lo * 2, dx = q[k] - q[k - 2], dz = q[k + 1] - q[k - 1], l = c[lo] - c[lo - 1] || 1e-3, t = (s - c[lo - 1]) / l; o.x = q[k - 2] + dx * t; o.z = q[k - 1] + dz * t; o.tx = dx / l; o.tz = dz / l; return o; }
  /** how far the ends of a car swing out beyond the straight envelope here, m */
  bendAt(s: number) { return this.bend[Math.min(this.bend.length - 1, Math.floor(this.norm(s) / STEP))]; }
  speedAt(s: number) { return this.vmax[Math.min(this.vmax.length - 1, Math.floor(this.norm(s) / STEP))]; }
  leg(s: number) { s = this.norm(s); for (const g of this.L.legs) if (s >= g.s0 - 1 && s < g.s1) return g; let b = this.L.legs[0], d = 1e9; for (const g of this.L.legs) { const q = this.norm(g.s0 - s); if (q < d) { d = q; b = g; } } return b; }
}
/** which bed is under a point of the rails: 1 = flush in the street, 0 = own bed; also the height of tracks on bridges */
export class TrackGrid {
  private g = new Map<number, [number, number, number, number, number, number, number][]>();
  constructor(R: RoadsApi) { for (const e of R.tracks.edges) { if (e.kind !== 'tram') continue; for (let k = 2, j = 1; k < e.pts.length; k += 2, j++) { const s: [number, number, number, number, number, number, number] = [e.pts[k - 2], e.pts[k - 1], e.pts[k], e.pts[k + 1], e.bed === 'street' ? 1 : e.bed === 'grass' ? 2 : 0, e.ys ? e.ys[j - 1] : NaN, e.ys ? e.ys[j] : NaN]; const l = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.ceil(l / 8) + 1; let last = -1; for (let q = 0; q <= n; q++) { const c = Math.floor((s[0] + ((s[2] - s[0]) * q) / n) / 12) * 65536 + Math.floor((s[1] + ((s[3] - s[1]) * q) / n) / 12); if (c === last) continue; last = c; const a = this.g.get(c); if (a) a.push(s); else this.g.set(c, [s]); } } } }
  private find(x: number, z: number) { let b: [number, number, number, number, number, number, number] | null = null, bd = 1, bt = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.g.get((Math.floor(x / 12) + i) * 65536 + Math.floor(z / 12) + j) ?? []) { const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l)), d = Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z); if (d < bd) { bd = d; b = s; bt = t; } } this.gap = bd; return b ? { b, t: bt } : null; }
  /** how far the last looked-up point was from the rail centre */ gap = 0;
  bed(x: number, z: number) { const f = this.find(x, z); return f ? f.b[4] : -1; }
  /** the piece of rail under a point and which way (x, z tangent) one runs along it */
  seg(x: number, z: number, tx: number, tz: number): [object, 1 | -1] | null { const f = this.find(x, z); return f ? [f.b, (f.b[2] - f.b[0]) * tx + (f.b[3] - f.b[1]) * tz >= 0 ? 1 : -1] : null; }
  y(x: number, z: number): number | undefined { const f = this.find(x, z); if (!f) return undefined; const y = f.b[5] * (1 - f.t) + f.b[6] * f.t; return Number.isFinite(y) ? y : undefined; }
}

export class Tram implements Unit {
  readonly mode = 'tram' as const; cars: Vehicle[] = []; turner = false; rise: number[] = []; x = 0; z = 0; speed = 0; a = 0; doorsOpen = false; atStop: Names | null = null; next: Names | null = null; toNext = 0; stopsLeft = 0; terminal = false; dwell = 0; pinned = false; express = false; drive: { throttle: number; brake: number } | null = null; dest: Names;
  /** the stop it heads for (or stands at) */
  si = 0; at = false; still = 0; bell = 0; acc = 0; far = true; look = 0; gap = 1e9; why = ''; stopped = 0; total: number; blocks = new Map<number, string>(); shown = ''; doorT = 0; /** two trams nose to nose in a loop: this one goes first, through */ ghost = -1; ghostT = 0;
  constructor(readonly id: number, readonly line: Line, /** front */ public s: number, readonly n: number, readonly type: string, readonly len: number, readonly seed: number) { this.total = n * len + (n - 1) * GAPCAR; this.dest = line.leg(s).dest; this.find(); }
  get ref() { return this.line.L.ref; } get vehicle() { return this.cars[0] ?? null; }
  /** where the front stands when the first car is centred on the stop */
  stopS(i = this.si) { return this.line.stops[i].s + this.len / 2; }
  find() { const L = this.line; let b = 0, d = 1e12; L.stops.forEach((_, i) => { const q = L.norm(this.stopS(i) - this.s); if (q < d) { d = q; b = i; } }); this.si = b; }
}

interface Mark { t: Tram; body: boolean; x: number; z: number; d: number; tx: number; tz: number }
export class Trams {
  list: Tram[] = []; lines: Line[]; readonly tracks: TrackGrid; core: TrafficCore | null = null; /** the tram the player is on: always simulated in full, never waits for unseen trams */ guard: Tram | null = null; ms = 0; private grid = new Map<number, Mark[]>(); private pool: Mark[][] = []; private free: Mark[] = []; private used: Mark[] = []; private holders = new Map<number, Map<Tram, string>>(); private frame = 0; time = 0; private queue = new Map<number, Map<Tram, number>>();
  readonly log = { overlaps: 0, worst: '', minGap: 1e9, stuck: 0, longest: 0, /** fallback: went through a car that would not move (steps) */ through: 0 };
  constructor(readonly ctx: GameContext, readonly R: RoadsApi, readonly V: VehiclesApi, trams: TramLine[]) {
    const S = ctx.use<SignalsApi>('signals'); this.tracks = new TrackGrid(R); this.lines = trams.filter((t) => t.pts.length > 8 && t.stops.length > 1).map((t) => new Line(t, R, S, this.tracks)); this.shared(); let id = 1; const t3 = V.catalog.tram_t3, mod = V.catalog.tram_modern ?? t3;
    for (const L of this.lines) { const ref = L.L.ref, busy = /^(5|28|17)$/.test(ref); const n = Math.max(2, Math.round(L.length / (busy ? 1500 : ref === '18' ? 4200 : 2300))), two = /^(7|18|5)$/.test(ref); for (let i = 0; i < n; i++) { const modern = !two && (i * 7 + ref.length * 3 + Number(ref)) % 9 === 0; let s = (L.length * (i + 0.37)) / n; for (const [a, b] of L.single) if (s > a - 40 && s < b + 45) s = b + 46; const t = new Tram(id, L, L.norm(s), two && i % 3 !== 2 ? 2 : 1, modern ? 'tram_modern' : 'tram_t3', (modern ? mod : t3).length, 7000 + id * 131); id++; L.at(t.s, p); if (this.list.some((o) => { o.line.at(o.s - o.total / 2, p2); return Math.hypot(p.x - p2.x, p.z - p2.z) < 55; })) continue; t.x = p.x; t.z = p.z; this.list.push(t); } }
  }
  /** rails used in both directions, by any lines: only one direction at a time may be on them */
  private shared() {
    const use = new Map<object, number>(), row: [object, 1 | -1][][] = []; for (const L of this.lines) { const r: [object, 1 | -1][] = []; row.push(r); for (let s = 1; s < L.length; s += 2) { L.at(s, p); const g = this.tracks.seg(p.x, p.z, p.tx, p.tz); if (!g) { r.push([L, 1]); continue; } r.push(g); use.set(g[0], (use.get(g[0]) ?? 0) | (g[1] > 0 ? 1 : 2)); } }
    // union-find that also remembers which way each rail points relative to its group, so both directions get opposite signs
    const up = new Map<object, [object, 1 | -1]>(); const root = (o: object): [object, 1 | -1] => { let r = o, sg: 1 | -1 = 1; for (let u = up.get(r); u && u[0] !== r; u = up.get(r)) { sg = (sg * u[1]) as 1 | -1; r = u[0]; } up.set(o, [r, sg]); return [r, sg]; }; const spans: [Line, number, number, object, 1 | -1][] = [];
    this.lines.forEach((L, li) => { let a = -1, last = -1, rep: [object, 1 | -1] | null = null; const end = () => { if (a >= 0 && rep && last - a > 1) spans.push([L, a * 2, last * 2 + 3, rep[0], rep[1]]); a = -1; rep = null; }; row[li].forEach(([g, d], i) => { if (use.get(g) === 3) { if (a >= 0 && i - last > 9) end(); if (a < 0) { a = i; rep = [g, d]; } else if (rep) { const [r1, s1] = root(g), [r2, s2] = root(rep[0]); if (r1 !== r2) up.set(r1, [r2, (s1 * d * s2 * rep[1]) as 1 | -1]); } last = i; } }); end(); });
    const ids = new Map<object, number>(); for (const [L, a, b, g, d] of spans) { const [q, sg] = root(g); if (!ids.has(q)) ids.set(q, ids.size + 1); L.single.push([a, b, ids.get(q)!, d * sg]); }
  }
  // ───────────────────────────────────────── who is where on the rails
  private put(t: Tram, body: boolean, x: number, z: number, d: number) { const m = this.free.pop() ?? { t, body, x, z, d, tx: 0, tz: 0 }; m.tx = p.tx; m.tz = p.tz; m.t = t; m.body = body; m.x = x; m.z = z; m.d = d; this.used.push(m); const k = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = this.pool.pop() ?? [])); l.push(m); }
  private map() {
    for (const l of this.grid.values()) { l.length = 0; this.pool.push(l); } this.grid.clear(); for (const m of this.used) this.free.push(m); this.used.length = 0;
    for (const t of this.list) { for (let d = 1; d < t.total; d += 3) { t.line.at(t.s - d, p); this.put(t, true, p.x, p.z, -d); } if (t.doorsOpen || t.dwell > 4) continue; const c = Math.min(t.gap - 1, t.speed * t.speed / 1.9 + 7); for (let d = 1.5; d < c; d += 2.5) { t.line.at(t.s + d, p); this.put(t, false, p.x, p.z, d); } }
  }
  /** distance to the first thing on the rails */
  private scan(t: Tram, look: number): number {
    const cars = !t.far && this.core ? this.core.sim : null; const near: SimVeh[] = []; const obs: Obst[] = [];
    if (cars) { t.line.at(t.s + look / 2, p); const r = look / 2 + 10; for (const v of cars.veh) if (Math.abs(v.x - p.x) < r && Math.abs(v.z - p.z) < r) near.push(v); for (const o of cars.obst) if (!o.hold && !o.soon && Math.abs(o.x - p.x) < r && Math.abs(o.z - p.z) < r) obs.push(o); }
    for (let d = 0.8; d < look; d += 2) {
      t.line.at(t.s + d, p); const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of this.grid.get((cx + i) * 65536 + cz + j) ?? []) { if (m.t === t) continue; const q = (m.x - p.x) ** 2 + (m.z - p.z) ** 2; if (q > 5.1 || m.tx * p.tx + m.tz * p.tz < -0.95) continue; if (m.body) { if (t === this.guard && t.still > 35 && !m.t.at) continue; if (t.ghost === m.t.id && t.ghostT > this.time) continue; if (t.still > 40 && m.t.still > 30 && t.id < m.t.id && m.t.why === 'tram' + t.id) { t.ghost = m.t.id; t.ghostT = this.time + 30; this.log.stuck++; continue; } t.why = 'tram' + m.t.id; return Math.max(0, d - 2); } if (m.d + (m.t.id < t.id ? -0.6 : 0.6) < d && d > 2.5) { t.why = 'claim' + m.t.id; return Math.max(0, d - 4.5); } }
      const bend = t.line.bendAt(t.s + d); for (const v of near) { const s = Math.sin(v.h), c = -Math.cos(v.h), dx = p.x - v.x, dz = p.z - v.z; if (Math.abs(dx * s + dz * c) < v.len / 2 + 1 && Math.abs(-dx * c + dz * s) < v.wid / 2 + (t.still > 12 ? 1.28 : 1.42) + bend) { t.why = 'car' + v.id; t.turner = v.seg.conn && Math.abs(v.seg.angle) > 35 && !v.off; if (t.still > (t === this.guard ? 60 : 150) && v.still > 60) { this.log.through++; continue; } return Math.max(0, d - 1.6); } }
      for (const o of obs) if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < (o.r + 1.25) ** 2) { t.why = 'body'; return Math.max(0, d - 1.6); }
    }
    return 1e9;
  }
  /** single track: trams of one direction at a time */
  private block(t: Tram, look: number): number {
    const L = t.line; let stop = 1e9; for (const [id, dir] of [...t.blocks]) { const still = L.single.some((b) => b[2] === id && this.key(L, b) === dir && (L.norm(t.s - b[0]) < b[1] - b[0] + t.total + CLEAR - 2 || L.norm(b[0] - t.s) < 60)); if (!still) { t.blocks.delete(id); this.holders.get(id)?.delete(t); } }
    const need: Line['single'] = []; let end = -1; // consecutive blocks with no loop between them are taken together
    for (const b of L.single) { const d = L.norm(b[0] - t.s); if (d < look + CLEAR + 3 && !t.blocks.has(b[2])) { need.push(b); end = Math.max(end, b[1]); } }
    for (let g = 0; g < 8 && need.length; g++) { const nx = L.single.find((b) => !need.includes(b) && b[0] >= end - 1 && b[0] - end < 36 && !t.blocks.has(b[2])); if (!nx) break; need.push(nx); end = nx[1]; }
    if (!need.length) return stop; let ok = true; for (const b of need) { const h = this.holders.get(b[2]), k = this.key(L, b); let q = this.queue.get(b[2]); if (!q) this.queue.set(b[2], (q = new Map())); if (!q.has(t)) q.set(t, this.time); if (h) for (const [o, ok2] of h) if (o !== t && ok2 !== k) ok = false; for (const [o, since] of q) if (o !== t && this.time - since > 45 && since < (q.get(t) ?? 0) && !o.blocks.has(b[2]) && o.at === false && this.key2.get(o.id * 1000 + b[2]) !== k) ok = false; this.key2.set(t.id * 1000 + b[2], k); }
    if (!ok && t === this.guard) { // the player is aboard: whoever comes the other way far out of sight has passed already
      ok = true; for (const b of need) for (const [o, k] of [...(this.holders.get(b[2]) ?? [])]) { if (o === t || k === this.key(L, b)) continue; const sp = o.line.single.find((q) => q[2] === b[2] && this.key(o.line, q) === k); if (o.cars.length || !sp || o === this.guard) { ok = false; continue; } o.s = o.line.norm(sp[1] + o.total + 5); o.at = false; o.dwell = 0; o.find(); o.blocks.delete(b[2]); this.holders.get(b[2])!.delete(o); } }
    if (ok) for (const b of need) { let h = this.holders.get(b[2]); if (!h) this.holders.set(b[2], (h = new Map())); h.set(t, this.key(L, b)); t.blocks.set(b[2], this.key(L, b)); this.queue.get(b[2])?.delete(t); } else { t.why = 'single'; for (const b of need) stop = Math.min(stop, Math.max(0, L.norm(b[0] - t.s) - CLEAR)); }
    return stop;
  }
  private key2 = new Map<number, string>();
  /** the direction in which one runs through the block */
  private key(_: Line, b: Line['single'][number]) { return b[3] > 0 ? '+' : '-'; }

  private step(t: Tram, dt: number) {
    const L = t.line, S = this.ctx.use<SignalsApi>('signals'); t.why = '';
    if (t.at) { // standing at a stop
      t.speed = 0; t.a = 0; t.stopped += dt; t.dwell -= dt; /* the end of the line: one tram always stands there with the doors open, until the next one wants the place */ if (t.terminal && t.dwell < 4 && t.doorsOpen && t.stopped < 150 && t !== this.guard && !t.drive && Math.abs(t.x - this.ctx.focus.x) + Math.abs(t.z - this.ctx.focus.z) < 240 && !this.list.some((o) => o.why === 'tram' + t.id)) t.dwell = 4; if (t.pinned && t.dwell < 3) t.dwell = 3; if (!t.doorsOpen && t.stopped > 0.7 && t.dwell > 2.4) t.doorsOpen = true; if (t.doorsOpen && t.dwell < 2.4) { t.doorsOpen = false; this.ring(t); }
      if (t.dwell <= 0) { t.at = false; t.atStop = null; t.stopped = 0; t.si = (t.si + 1) % L.stops.length; } this.info(t); if (!t.drive || t.at) return;
    }
    let ds = L.norm(t.stopS() - t.s); if (ds > L.length - 40) ds = t.drive ? 1e9 : 0; const look = Math.min(95, (t.speed * t.speed) / 1.7 + 12);
    let vt = L.speedAt(t.s + t.speed * 0.4); const bl = this.block(t, look); const lim = (d: number, a = 0.85) => { vt = Math.min(vt, d <= 0.05 ? 0 : Math.sqrt(2 * a * d)); };
    if (t.drive) { // the player is the driver; the rails keep him from the worst
      t.gap = this.scan(t, look); const c = t.drive; t.a = c.brake > 0 ? -2.4 * c.brake : c.throttle > 0 ? 1.15 * c.throttle * Math.max(0, 1 - t.speed / 16.5) : c.throttle < 0 ? 1.8 * c.throttle : -0.06; if (t.doorsOpen) t.a = Math.min(t.a, -2); if (Math.min(t.gap, bl) < (t.speed * t.speed) / 4.4 + 1) t.a = -3; const v = Math.max(0, t.speed + t.a * dt); t.s = L.norm(t.s + ((t.speed + v) / 2) * dt); t.speed = v; const n = L.norm(t.stopS() - t.s); if (n > L.length - 60 && n < L.length - 12) t.si = (t.si + 1) % L.stops.length; const o = L.norm(t.stopS() - t.s + 6); t.atStop = t.speed < 0.2 && (o < 12) ? L.stops[t.si].names : null; this.info(t); return;
    }
    lim(ds); lim(bl); let sigStop = 1e9;
    if (!t.far && !t.express && S) for (const [s, id] of L.sig) { const d = L.norm(s - t.s); if (d > look || d < 0.2) continue; const a = S.state(id, this.core ? this.core.sim.time - this.ctx.elapsed : 0); if ((a === 'red' || a === 'redyellow' || a === 'yellow') && d > (t.speed * t.speed) / 3 + 0.5) { sigStop = Math.min(sigStop, d); t.why = 'red'; } }
    lim(sigStop); t.gap = this.scan(t, look); if (t.gap < 1e8) lim(t.gap - (t.why.startsWith('car') ? (t.turner ? 7 : 2.8) : 1.2), 0.9); /* a car in the middle of its turn still needs room to swing round */ if (t.why.startsWith('car') && t.gap < 14 && t.speed > 1.5) this.ring(t);
    const hard = t.gap < (t.speed * t.speed) / 2.2 + 1.5 ? 3.2 : 1.25; t.a = Math.max(-hard, Math.min(0.95, (vt - t.speed) / Math.max(0.3, dt))); const v = Math.max(0, t.speed + t.a * dt); let mv = ((t.speed + v) / 2) * dt; if (ds < 1e8 && mv > ds) mv = ds; t.s = L.norm(t.s + mv); t.speed = v;
    if (ds - mv < 0.25 && t.speed < 0.7) { t.speed = 0; t.at = true; t.stopped = 0; const st = L.stops[t.si], last = this.isEnd(t.line, t.si); t.atStop = st.names; t.terminal = last; t.dwell = last ? 26 + this.hold(t) : 12 + ((t.si * 7 + t.id * 3) % 7); }
    if (t.speed < 0.05 && !t.at) t.still += dt; else t.still = 0; this.info(t);
  }
  /** bring a tram that nobody sees to another place on its line */
  bring(t: Tram, s: number) { t.s = t.line.norm(s); t.at = false; t.speed = 6; t.doorsOpen = false; t.dwell = 0; t.find(); t.line.at(s, p); t.x = p.x; t.z = p.z; }
  isEnd(L: Line, i: number) { const s = L.stops[i].s; return L.L.legs.some((g) => Math.abs(g.s1 - s) < 25 || Math.abs(L.norm(g.s0 - s)) < 25); }
  /** wait at the terminus for the interval to even out */
  private hold(t: Tram) { const mates = this.list.filter((o) => o !== t && o.line === t.line); if (!mates.length) return 0; const want = t.line.length / (mates.length + 1); let g = 1e9; for (const o of mates) g = Math.min(g, t.line.norm(o.s - t.s)); return Math.max(0, Math.min(45, ((want * 0.75 - g) / want) * 90)); }
  private info(t: Tram) { const L = t.line; const n = t.at ? (t.si + 1) % L.stops.length : t.si; t.next = L.stops[n].names; t.toNext = L.norm(t.stopS(n) - t.s); const lg = L.leg(t.s - t.total / 2 + (t.at ? 30 : 0)); if (lg.dest !== t.dest) t.dest = lg.dest; let k = 0, i = n; for (; k < L.stops.length; k++) { if (this.isEnd(L, i)) break; i = (i + 1) % L.stops.length; } t.stopsLeft = k + 1; L.at(t.s - t.len / 2, p); t.x = p.x; t.z = p.z; }
  private ring(t: Tram) { if (t.bell > this.time) return; t.bell = this.time + 7; t.cars[0]?.horn(true); }

  // ───────────────────────────────────────── frame
  update(dt: number, warp = 1) {
    const t0 = performance.now(), f = this.ctx.focus; this.frame++; for (let k = 0; k < warp; k++) { this.time += dt; this.map(); for (const t of this.list) { const d = Math.hypot(t.x - f.x, t.z - f.z); t.far = d > 750 && !t.pinned; t.acc += dt; if (d > 1100 && ((this.frame + t.id) & 7) && !t.pinned) continue; let q = Math.min(1, t.acc); t.acc = 0; while (q > 1e-6) { const h = Math.min(0.12, q); this.step(t, h); q -= h; } } } this.draw(dt); this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
  private draw(dt: number) {
    const c = this.ctx.camera.position, f = this.ctx.focus, vs = this.ctx.settings.viewScale; let made = 0;
    for (const t of this.list) {
      const d = Math.min(Math.hypot(t.x - c.x, t.z - c.z), Math.hypot(t.x - f.x, t.z - f.z)); if (!t.cars.length) { if (d > 500 * vs || made++ > 1 && d > 80) continue; try { for (let i = 0; i < t.n; i++) { const s = t.line.norm(t.s - t.len / 2 - i * (t.len + GAPCAR)); t.line.at(s, p); const v = this.V.spawn(t.type, { x: p.x, z: p.z, heading: Math.atan2(p.tx, -p.tz) / D2R, y: this.tracks.y(p.x, p.z) ?? this.R.groundHeight(p.x, p.z), ai: true, seed: t.seed, route: { number: t.ref, destination: t.dest.uk } }); this.lift(v); v.setPath(t.line.L.pts, { s, loop: true, accel: 100, decel: 100, speed: 0 }); t.cars.push(v); } t.shown = t.dest.uk ?? ''; t.doorT = 0; } catch (e) { console.error('[transit] tram', e); t.cars.forEach((v) => v.dispose()); t.cars = []; continue; } }
      else if (d > 560 * vs && !t.pinned) { for (const v of t.cars) v.dispose(); t.cars = []; continue; }
      if ((t.dest.uk ?? '') !== t.shown) { t.shown = t.dest.uk ?? ''; for (const v of t.cars) v.setRoute(t.ref, t.shown); }
      const open = t.doorsOpen ? 1 : 0; t.cars.forEach((v, i) => { v.setSpeed(t.speed); if (t.speed > 0.05 && t.speed * dt < 3) { if ((this.frame + i + t.id) % 6 === 0) t.rise[i] = this.rise(v); const g = (t.rise[i] ?? v.groundOffset) - v.groundOffset, m = t.speed * dt * 0.058; v.groundOffset += Math.max(-m, Math.min(m, g)); } v.pathS = t.line.norm(t.s - t.len / 2 - i * (t.len + GAPCAR)) - t.speed * Math.min(dt, 0.05); if (open !== t.doorT) v.setDoors(open); v.lights.interior = this.ctx.time.night > 0.25; }); t.doorT = open;
    }
  }
  /** Rail heads stand 0.064 m (street), 0.13 m (grass) or 0.34 m (ballast) above the ground, but the vehicle samples the ground: groundOffset makes up the
   *  difference, eased along the way. On bridges the wheels ask for the deck the rails lie on. */
  private lift(v: Vehicle) { v.ground = (x, z) => { const y = this.tracks.y(x, z); if (y === undefined) return undefined; const h = this.ctx.collision.groundAt(x, z, y + 0.9, 0.6); return Math.abs(h - y) < 0.9 ? h : y; }; v.groundOffset = this.rise(v); }
  private rise(v: Vehicle) { const { x, z } = v.object.position, b = this.tracks.bed(x, z); return this.tracks.y(x, z) !== undefined || b === 1 || b < 0 || this.R.surfaceAt(x, z).zone === 'carriageway' ? 0.02 : b === 2 ? 0.085 : 0.24; }
  /** for the drivers of cars: bodies, and the rails a moving tram is about to take */
  obstacles(push: (o: Obst) => void) {
    const f = this.ctx.focus; for (const t of this.list) { if (Math.abs(t.x - f.x) > 700 || Math.abs(t.z - f.z) > 700) continue; const dy = this.tracks.y(t.x, t.z), up = dy === undefined || !this.ctx.terrain ? 0 : Math.max(0, dy - this.ctx.terrain.heightAt(t.x, t.z)); for (let i = 0; i < t.n; i++) { t.line.at(t.s - t.len / 2 - i * (t.len + GAPCAR), p); for (let w = 1.2 - t.len / 2; w < t.len / 2; w += 2.05) push({ x: p.x + p.tx * w, z: p.z + p.tz * w, r: 1.28, vx: p.tx * t.speed, vz: p.tz * t.speed, soon: false, tx: p.tx, tz: p.tz, hold: true, up }); } 
      // the Odessa rule: at a stop in the roadway people step off into the road, so whoever comes up behind on the right waits
      if (t.at && t.stopped < 40 && (t.doorsOpen || t.stopped < 2) && this.tracks.bed(t.x, t.z) === 1) { t.line.at(t.s - t.total - 0.8, p); for (let w = 1.6; w < 6.2; w += 1.5) push({ x: p.x - p.tz * w, z: p.z + p.tx * w, r: 0.8, vx: 0, vz: 0, soon: false, tx: p.tx, tz: p.tz, hold: true, up, gate: true }); }
      if (t.speed < 1) continue; const c = Math.min(t.gap - 1, t.speed * 2.8 + 5);
      for (const q of t.line.free) { const d = t.line.norm(q - t.s); if (d >= c && d < t.speed * 5.5 && d < t.gap && !(t.line.norm(t.stopS() - t.s) < d)) for (const w of [-2.4, 0, 2.4]) { t.line.at(q + w, p); push({ x: p.x, z: p.z, r: 1.35, vx: 0, vz: 0, soon: true, tx: p.tx, tz: p.tz, hold: true, up }); } } // no light for the tram here: whoever crosses lets it by, green or not
 for (let d = 2; d < c; d += 2.6) { t.line.at(t.s + d, p); push({ x: p.x, z: p.z, r: 1.35 + t.line.bendAt(t.s + d), vx: 0, vz: 0, soon: true, tx: p.tx, tz: p.tz, hold: true, up }); } }
  }
  /** sideways shift for the cars of a lane that runs beside (not on) the rails, so that a tram has its 1.25 m + air on each side */
  sideOf(g: { pts: Float32Array; cum: Float32Array; len: number; off: number; e: { width: number }; conn: boolean }): Float32Array | null {
    const n = Math.max(1, Math.round(g.len / 3)), o = new Float32Array(n + 1), q = { x: 0, z: 0, tx: 0, tz: 0 }; let any = false;
    for (let i = 0; i <= n; i++) { segAt(g as never, Math.min(g.len, i * 3), q); let w = 0; for (const s of [-1, 1]) for (let d = 1.1; d <= 2.65; d += 0.15) if (this.tracks.bed(q.x - q.tz * d * s, q.z + q.tx * d * s) >= 0 && this.tracks.gap < 0.12) { w -= s * (2.65 - d); break; } const half = g.e.width / 2 - 1.05; if (g.off + w > half) w = Math.max(0, half - g.off); if (g.off + w < -half) w = Math.min(0, -half - g.off); o[i] = Math.max(-1.1, Math.min(1.1, w)); if (Math.abs(w) > 0.05) any = true; }
    if (!any) return null; const m = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n, i + 2); j++) { a += o[j]; c++; } m[i] = a / c; } return m;
  }
  /** would a car waiting at the end of this lane stand across the rails? */
  acrossRails(g: { pts: Float32Array; cum: Float32Array; len: number; stopS: number }): boolean {
    const q = { x: 0, z: 0, tx: 0, tz: 0 }; for (let s = Math.max(0, g.stopS); s > g.stopS - 6; s -= 1.5) { segAt(g as never, Math.max(0, s), q); for (const w of [0, -1.6, 1.6]) { const r = this.tracks.seg(q.x - q.tz * w, q.z + q.tx * w, q.tx, q.tz); if (!r || this.tracks.gap > 0.9) continue; const b = r[0] as unknown as number[], dx = b[2] - b[0], dz = b[3] - b[1]; if (Math.abs(dx * q.tx + dz * q.tz) / (Math.hypot(dx, dz) || 1) < 0.85) return true; } if (s <= 0) break; } return false;
  }
  eachVehicle(fn: (v: any) => void) { for (const t of this.list) { if (Math.abs(t.x - this.ctx.focus.x) > 700) continue; for (let i = 0; i < t.n; i++) { t.line.at(t.s - t.len / 2 - i * (t.len + GAPCAR), p); fn({ id: 100000 + t.id * 4 + i, x: p.x, z: p.z, heading: (Math.atan2(p.tx, -p.tz) / D2R + 360) % 360, speed: t.speed, length: t.len, width: 2.5, kind: 'tram', vehicle: t.cars[i] ?? null }); } } }
  /** soak: all trams at full detail */
  soak(dt: number) { this.time += dt; this.map(); for (const t of this.list) { const d = Math.hypot(t.x - this.ctx.focus.x, t.z - this.ctx.focus.z); t.far = d > 750; this.step(t, dt); if (t.still > this.log.longest) this.log.longest = t.still; } if ((this.frame++ % 30) === 0) for (const m of this.used) if (m.body) for (const o of this.grid.get(Math.floor(m.x / CELL) * 65536 + Math.floor(m.z / CELL)) ?? []) if (o.body && o.t !== m.t && Math.hypot(o.x - m.x, o.z - m.z) < 1.4) { { const k = Math.min(o.t.id, m.t.id) + '/' + Math.max(o.t.id, m.t.id); if (!this.pairs.has(k)) this.first.push(`t${this.time | 0} ${m.t.ref}#${m.t.id} s${m.t.s.toFixed(0)} d${m.d} v${m.t.speed.toFixed(1)} ${m.t.at ? 'stop' : m.t.why} × ${o.t.ref}#${o.t.id} s${o.t.s.toFixed(0)} d${o.d} v${o.t.speed.toFixed(1)} ${o.t.at ? 'stop' : o.t.why} dot${(m.tx * o.tx + m.tz * o.tz).toFixed(2)} @${m.x | 0},${m.z | 0}`); this.pairs.add(k); } this.log.worst ||= `${m.t.ref}#${m.t.id}×${o.t.ref}#${o.t.id} @${m.x | 0},${m.z | 0}`; } }
  private pairs = new Set<string>(); first: string[] = [];
  report() { const stuck = this.list.filter((t) => t.still > 150); let min = 1e9; for (const L of this.lines) { const l = this.list.filter((t) => t.line === L).sort((a, b) => a.s - b.s); if (l.length > 1) for (let i = 0; i < l.length; i++) min = Math.min(min, L.norm(l[(i + 1) % l.length].s - l[i].s)); } return { trams: this.list.length, lines: this.lines.length, moving: this.list.filter((t) => t.speed > 0.3).length, atStops: this.list.filter((t) => t.at).length, overlappingPairs: this.pairs.size, firstOverlap: this.log.worst, minSameLineGap: Math.round(min), longestWait: Math.round(this.log.longest), stuck: stuck.length, untangled: this.log.stuck, stuckList: stuck.slice(0, 12).map((t) => `${t.ref}#${t.id} ${t.why} still${t.still | 0} s${t.s | 0} @${t.x | 0},${t.z | 0}`), ms: +this.ms.toFixed(3) }; }
}
