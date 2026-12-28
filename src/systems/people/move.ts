// How people get about: lanes on the pavement, crossings on green, steering round each other, straight walks to a bench or a counter.
import type { GameContext, StaticShape } from '@/core/api';
import type { RoadsApi, WalkEdge } from '@/systems/roads/api';
import type { SignalsApi } from '@/systems/infra/api';
import type { TrafficApi } from '@/systems/traffic/api';
import type { Rng } from '@/shared/rng';
import type { Range } from './bake';
import { along, type EdgeField, Fields, laneOf, laneOff, type Net, type Pt, levelOf } from './net';
import type { Person } from './person';
import { clamp, inRing, wrap } from './util';

/** a place walkers keep out of: a capsule */
export interface Keep { ax: number; az: number; bx: number; bz: number; r: number; until: number }
const G: Range = { lo: 0, hi: 0, road: false, shut: false }, C = { x: 0, z: 0, d: 0 };
/** nearest point of the capsule's axis */
function axis(k: Keep, x: number, z: number) { const dx = k.bx - k.ax, dz = k.bz - k.az, l = dx * dx + dz * dz, t = l > 1e-6 ? clamp(((x - k.ax) * dx + (z - k.az) * dz) / l, 0, 1) : 0; C.x = k.ax + dx * t; C.z = k.az + dz * t; C.d = Math.hypot(x - C.x, z - C.z); return C; }

/** ground, walls and edges: the pavement data keeps people off those */
/** a zebra is claimed only this near the player (120 m), squared: beyond, nobody sees a near miss and the cars should flow */
const CLAIM2 = 14400;
const SOFT = /building|water|quay|kerb|steps|stairs|ramp|floor|deck|bridge|platform|terminal|low|window|liftgate/;
const N = { d: 0, x: 0, z: 0, nx: 0, nz: 0 };
/** distance to a shape (negative inside), the nearest point of its outline and the way out */
export function outline(o: StaticShape, x: number, z: number) {
  if (o.kind === 'circle') { let dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (l < 1e-3) { dx = 1; dz = 0; l = 1; N.d = -o.r; } else N.d = l - o.r; N.nx = dx / l; N.nz = dz / l; N.x = o.x + N.nx * o.r; N.z = o.z + N.nz * o.r; return N; }
  if (o.kind === 'segment') { const ex = o.bx - o.ax, ez = o.bz - o.az, k = ex * ex + ez * ez, t = k > 1e-9 ? clamp(((x - o.ax) * ex + (z - o.az) * ez) / k, 0, 1) : 0, cx = o.ax + ex * t, cz = o.az + ez * t, h = o.thickness / 2; let dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz); N.d = l - h; if (l < 1e-3) { l = Math.sqrt(k) || 1; dx = -ez; dz = ex; } N.nx = dx / l; N.nz = dz / l; N.x = cx + N.nx * h; N.z = cz + N.nz * h; return N; }
  const r = o.ring; let b = 1e9, bx = 0, bz = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], k = ex * ex + ez * ez, t = k > 1e-9 ? clamp(((x - r[j]) * ex + (z - r[j + 1]) * ez) / k, 0, 1) : 0, cx = r[j] + ex * t, cz = r[j + 1] + ez * t, l = Math.hypot(x - cx, z - cz); if (l < b) { b = l; bx = cx; bz = cz; } }
  const s = inRing(x, z, r) ? -1 : 1; N.d = b * s; N.x = bx; N.z = bz; if (b < 1e-3) { N.nx = 1; N.nz = 0; } else { N.nx = ((x - bx) / b) * s; N.nz = ((z - bz) / b) * s; } return N;
}
const BODY = 0.27;

const q: Pt = { x: 0, z: 0, tx: 1, tz: 0 }, q2: Pt = { x: 0, z: 0, tx: 1, tz: 0 };
/** near people in a flat hash: rebuilt every other frame */
export class Near {
  private cells = new Map<number, Person[]>(); private pool: Person[][] = [];
  clear() { for (const c of this.cells.values()) { c.length = 0; this.pool.push(c); } this.cells.clear(); }
  private key(x: number, z: number) { return Math.floor(x / 2) * 65536 + Math.floor(z / 2); }
  add(p: Person) { const k = this.key(p.x, p.z); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = this.pool.pop() ?? [])); c.push(p); }
  each(x: number, z: number, fn: (p: Person) => void) { const kx = Math.floor(x / 2), kz = Math.floor(z / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = this.cells.get((kx + a) * 65536 + kz + b); if (c) for (let i = 0; i < c.length; i++) fn(c[i]); } }
}

declare module '@/systems/roads/api' { interface WalkEdge { /** people: light that rules this crossing: [junction, phase], approach id, -1 none */ signal?: number | [number, number]; /** people: a corner link that runs over the roadway */ cuts?: boolean; /** people: a pedestrian street, walked over its whole width */ prom?: boolean } }
/** single file: the second companion walks behind the first */
const q3p: Pt = { x: 0, z: 0, tx: 1, tz: 0 };
const q3 = (l: Person, p: Person) => 0.95 + 0.85 * Math.max(0, l.mates.indexOf(p));
export class Mover {
  readonly near = new Near(); /** walkers on each piece of way, counted once a second */ readonly load = new Map<number, number>();
  private odd = new Map<number, boolean>();
  /** a way whose published level contradicts the floor: the data puts it on the ground, but a deck lies above most of it (the Sea Terminal). A short underpass is fine */
  offLevel(id: number, e: WalkEdge, d2: number) {
    const k = this.odd.get(id); if (k !== undefined) return k; if (e.ys || e.kind === 'crossing' || e.kind === 'sidewalk' || d2 > 48000) return false; const c = this.ctx.collision, T = this.ctx.terrain; let n = 0; for (let i = 0; i < 5; i++) { along(e.pts, (e.length * (i + 0.5)) / 5, q3p); if (c.groundAt(q3p.x, q3p.z) > T.heightAt(q3p.x, q3p.z) + 1.5) n++; }
    const r = n >= 3; if (r || this.ctx.busy.count === 0) this.odd.set(id, r); return r;
  }
  /** a narrow path has room for so many */
  full(id: number, e: WalkEdge) { return e.width < 4 && e.kind !== 'crossing' && (this.load.get(id) ?? 0) > 2 + (e.length * e.width) / 10; }
  /** the player on foot, or their car */
  px = 1e9; pz = 1e9; pvx = 0; pvz = 0; pr = 0.4; pfoot = true;
  /** the sight line from the camera to the player; idle when the camera is far or free */
  readonly sight: Keep = { ax: 1e9, az: 1e9, bx: 1e9, bz: 1e9, r: 0.85, until: -1 }; /** the player's car while it stands or crawls */ readonly car: Keep = { ax: 1e9, az: 1e9, bx: 1e9, bz: 1e9, r: 1.35, until: -1 }; keeps: Keep[] = [];
  /** who stepped onto a crossing with a light: on walk / against it with an empty road */
  readonly crossed = { walk: 0, jay: 0, unlit: 0, late: 0 };
  private range(p: { net: Net | null }, e: WalkEdge, s: number): Range | null { return p.net!.street && this.fields.bake ? this.fields.bake.at(e, s, G) : null; }
  /** where across the pavement this person likes to walk, metres to the right of a→b */
  private aim(p: Person, e: WalkEdge, s: number, r: Range | null) { const nar = e.width < 3.6 && !e.prom || (!!r && r.hi - r.lo < 2.4), u = p.dir * (nar ? 0.45 + 0.5 * Math.abs(p.pref) : p.pref); if (r) return r.lo + ((u + 1) / 2) * (r.hi - r.lo); void s; return u * Math.max(0, (e.width - 0.75) / 2); }
  onCarriageway(p: Person) { if (!p.net || p.edge < 0) return false; const e = p.net.edge(p.edge); return !!p.net.street && (e.kind === 'crossing' || (e.kind === 'street' && !e.prom) || !!this.range(p, e, p.s)?.road); }
  constructor(private ctx: GameContext, readonly fields: Fields, readonly rng: Rng, private roads: () => RoadsApi | undefined, private hooks: { atNode(p: Person, node: number): boolean; bias(p: Person, x: number, z: number): number }) {}

  // ───────────────────────────────────────── choosing the way
  start(p: Person, net: Net, edge: number, s: number, dir: 1 | -1, lane?: number) {
    const e = net.edge(edge), f = this.fields.get(net, edge); p.net = net; p.edge = edge; p.dir = dir; p.s = clamp(s, 0, e.length); p.mode = 'walk'; p.waitT = 0;
    p.want = lane ?? this.aim(p, e, p.s, this.range(p, e, p.s)); p.lane = p.want; if (f) p.lane = p.want = this.clear(f, p.s, dir, p.want) ?? p.want;
  }
  private kindW(p: Person, k: string, width: number) { return k === 'sidewalk' ? 1 : k === 'plaza' ? 3 : k === 'footway' ? (width < 1.5 ? 0.35 : 0.8) : k === 'corner' ? 1 : k === 'crossing' ? 0.55 : k === 'steps' ? (p.spec.props.some((w) => w.part === 'stroller' || w.part === 'trolley' || w.part === 'bicycle') ? 0.02 : 0.6) : 0.10; }
  /** some corner links cut across a wide junction: people from here would not */
  private onRoad(n: WalkEdge) { if (n.cuts === undefined) { n.cuts = false; const R = this.roads(); if (R && n.length > 5) for (const t of [0.3, 0.5, 0.7]) { along(n.pts, n.length * t, q3p); const z = R.surfaceAt(q3p.x, q3p.z).zone; if (z === 'carriageway' || z === 'tracks') { n.cuts = true; break; } } } return n.cuts; }
  next(p: Person): boolean {
    const net = p.net!, e = net.edge(p.edge), node = p.dir > 0 ? e.b : e.a;
    if (p.route) {
      const r = p.route.shift(); if (r) { this.enter(p, r.edge, r.dir); return true; }
      const a = p.arrived; p.route = null; p.arrived = null; if (a) { a(true); return true; }
    }
    if (this.hooks.atNode(p, node)) return true;
    along(e.pts, p.dir > 0 ? e.length : 0, q); const ix = q.tx * p.dir, iz = q.tz * p.dir, ids = net.edgesAt(node); let tot = 0; const w: number[] = [], D: (1 | -1)[] = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]; if (id === p.edge && ids.length > 1) { w.push(0); D.push(1); continue; }
      const n = net.edge(id), d: 1 | -1 = n.a === node ? 1 : -1; along(n.pts, d > 0 ? 0 : n.length, q2); const c = (q2.tx * ix + q2.tz * iz) * d, f = this.fields.get(net, id);
      let k = id === p.edge ? 0.01 : this.kindW(p, n.prom ? 'plaza' : n.kind, n.width) * (0.12 + Math.pow((1 + c) / 2, 2) * 1.4); if (f?.blocked || (net.street && this.fields.bake?.isBlocked(id))) k *= 0.002; if (net.street && n.kind === 'corner' && this.onRoad(n)) k *= 0.03;
      // look past little connecting pieces so that people do not dither at corners
      if (net.street && e.kind === 'street' && n.kind === 'street' && !n.prom) k = 0.6 * (0.1 + (1 + c) / 2);
      if (net.street && this.full(id, n)) k *= 0.08; if (net.street && this.offLevel(id, n, p.d2)) k *= 0.0005; along(n.pts, d > 0 ? n.length : 0, q2); k *= this.hooks.bias(p, q2.x, q2.z);
      w.push(k); D.push(d); tot += k;
    }
    if (tot <= 0) { p.dir = -p.dir as 1 | -1; return true; }
    let r = this.rng() * tot; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0 && w[i] > 0) { this.enter(p, ids[i], D[i]); return true; } }
    p.dir = -p.dir as 1 | -1; return true;
  }
  private enter(p: Person, id: number, d: 1 | -1) {
    const n = p.net!.edge(id), half = Math.max(0, (n.width - 0.75) / 2); if (id === p.edge && d !== p.dir) p.turned++; p.edge = id; p.dir = d; p.s = d > 0 ? 0 : n.length; p.waitT = 0;
    // start from where we stand: no sideways jump at corners, no walk back to the middle of a square
    along(n.pts, p.s, q); if (n.prom) { const f = ((p.x - q.x) * q.tx + (p.z - q.z) * q.tz) * d; if (f > 0) { p.s += d * Math.min(f, 14, n.length * 0.6); along(n.pts, p.s, q); } }
    const r = this.range(p, n, p.s); p.want = this.aim(p, n, p.s, r); p.lane = clamp((p.x - q.x) * -q.tz + (p.z - q.z) * q.tx, r ? r.lo - 0.3 : -half, r ? r.hi + 0.3 : half);
  }
  /** closest free lane to `off` around s; null = no way through */
  private clear(f: EdgeField, s: number, dir: number, off: number): number | null {
    let m = (1 << f.L) - 1; const i0 = Math.round(s); for (let k = 0; k < 4; k++) { const i = i0 + k * dir; if (i < 0 || i >= f.n) break; const v = f.mask[i]; if (v) { const j = m & v; if (!j) break; m = j; } else if (k > 1 || (i > 0 && i < f.n - 1)) { if (k === 0) return null; if (k <= 1) return null; break; } }
    const w = laneOf(f, off); for (let d = 0; d < f.L; d++) { if (w - d >= 0 && m & (1 << (w - d))) return d === 0 ? off : laneOff(f, w - d); if (w + d < f.L && m & (1 << (w + d))) return laneOff(f, w + d); }
    return null;
  }
  free(f: EdgeField, s: number, off: number) { const m = f.mask[clamp(Math.round(s), 0, f.n - 1)]; return !m || (m & (1 << laneOf(f, off))) !== 0; }

  // ───────────────────────────────────────── crossings
  /** the approach whose traffic runs across this crossing; the nearest one unless that drives alongside the walkers */
  private lamp(S: SignalsApi, m: Pt, r: number): number {
    const cross = (h: number) => { const a = (h * Math.PI) / 180; return Math.abs(Math.sin(a) * m.tz + Math.cos(a) * m.tx) > 0.6; }, n = S.crossingNear(m.x, m.z, 10); if (n && cross(n.heading)) return n.id;
    let id = -1, bd = r; for (const a of S.approaches) { const d = Math.hypot(a.x - m.x, a.z - m.z); if (d < bd && cross(a.heading)) { bd = d; id = a.id; } } return id;
  }
  mayCross(p: Person, id: number): boolean {
    const r = this.roads(), e = p.net!.edge(id), T = this.ctx.use<TrafficApi>('traffic'); if (!r) return true; along(e.pts, e.length / 2, q); const need = e.length / 1.35;
    // the lamps are right, the graph is a fallback: it gives crossing movements the same phase at some junctions
    const S = this.ctx.use<SignalsApi>('signals'); if (e.signal === undefined && S) { const g = this.lamp(S, q, e.junction >= 0 ? 18 : 10); if (g >= 0) e.signal = g; else if (e.junction >= 0) { const k = e.road >= 0 ? r.graph.signalAt(e.road, 1) ?? r.graph.signalAt(e.road, -1) : null; e.signal = k ? [k.junction, k.phase] : -1; } else e.signal = -1; }
    const g = e.signal; if (g !== undefined && g !== -1) {
      let ok: boolean; if (Array.isArray(g)) { const t = this.ctx.elapsed; ok = r.graph.signalState(g[0], g[1] as 0 | 1, t) === 'red' && r.graph.signalState(g[0], g[1] as 0 | 1, t + need * 0.9) === 'red'; } else ok = !!S && S.walk(g) && S.walkLeft(g) > need * 0.9;
      if (ok) { this.crossed.walk++; return true; }
      // one in fourteen will not wait for a lamp when the road is empty
      if ((p.v2 > 0.93 && p.waitT > 6) || p.waitT > 75) { if (T && p.d2 < CLAIM2) T.claimCrossing(id); if (T && p.d2 < CLAIM2 && T.clearToCross(q.x, q.z, need + 2.5)) { this.crossed.jay++; return true; } } return false;
    }
    // claim, then ask in the same breath: the answer carries traffic's zebra clock (groups, then the cars' turn)
    if (p.d2 > CLAIM2) return true; T?.claimCrossing(id); if (!T || T.clearToCross(q.x, q.z, need)) { this.crossed.unlit++; return true; } return false;
  }

  // ───────────────────────────────────────── stepping
  /** returns false when the person has nowhere to go */
  walk(p: Person, dt: number) {
    const net = p.net!; let e = net.edge(p.edge), f = this.fields.get(net, p.edge); const near = p.d2 < 4900;
    let v = p.hurry > 0 ? Math.max(p.v * 1.9, 2.9) : p.v; p.hurry = Math.max(0, p.hurry - dt);
    if (e.kind === 'crossing' && net.street) { v *= 1.18; if (p.d2 < CLAIM2 && (this.ctx.frame + p.id) % (p.d2 < 19600 ? 24 : 12) < (p.d2 < 3600 ? 1 : p.d2 < 19600 ? 2 : 4)) this.ctx.use<TrafficApi>('traffic')?.claimCrossing(p.edge); } else if (e.kind === 'steps') v *= 0.62;
    const rg = this.range(p, e, p.s + p.dir * 1.2), lo = rg ? rg.lo : 0, hi = rg ? rg.hi : 0, road = !!rg?.road && e.kind !== 'crossing' && e.kind !== 'street'; if (road) v = Math.max(v * 1.25, 1.35); p.want = this.aim(p, e, p.s, rg);
    // free lane ahead
    if (f && f.solid && (p.d2 < 40000)) { const c = this.clear(f, p.s, p.dir, p.want); if (c === null) { if (p.d2 < 10000 || p.turned < 3) { p.dir = -p.dir as 1 | -1; p.turned++; p.route = null; if (p.arrived) { const a = p.arrived; p.arrived = null; a(false); } if (p.turned > 6) p.leaving = true; } } else p.lane += clamp(c - p.lane, -1.1 * dt, 1.1 * dt); }
    else p.lane += clamp(p.want - p.lane, -0.9 * dt, 0.9 * dt);
    if (near) v = this.avoid(p, v, dt); else p.dodge *= Math.max(0, 1 - dt * 2);
    // carrot a little way ahead, body follows
    along(e.pts, p.s, q); let lim = Math.max(0.05, (e.width - 0.6) / 2); if (near && !rg && p.crush > 0.3 && e.kind === 'footway') { const o = clamp(p.lane + p.dodge, -lim - 1.2, lim + 1.2); if (Math.abs(o) > lim && this.free2(q.x - q.tz * o, q.z + q.tx * o)) lim += 1.2; } else if (near && !rg && p.obn > 0 && (e.kind === 'footway' || e.kind === 'steps')) lim += 0.9; const off = rg ? clamp(p.lane + p.dodge, lo - 0.2, hi + 0.2) : clamp(p.lane + p.dodge, -lim, lim); const tx = q.x - q.tz * off, tz = q.z + q.tx * off;
    let dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (v > 0) p.s += p.dir * v * dt * clamp(1.65 - d, 0.1, 1.65);
    if (v === 0) { if (d > 0.35) v = Math.min(0.8, d); }
    const step = Math.min(d, v * dt); if (d > 1e-4) { dx /= d; dz /= d; p.x += dx * step; p.z += dz * step; if (step > 1e-4) this.turn(p, Math.atan2(dx, dz), dt, p.d2 < 8000 ? 5 : 20); }
    p.speed += ((dt > 0 ? step / dt : 0) - p.speed) * Math.min(1, dt * 8);
    if (near) this.apart(p, dt); else if (p.d2 < 14400) this.unhit(p, dt);
    // squeezed among several: step aside first, then go back the way we came
    if (near && p.touch >= 2 && p.speed < 0.45) { p.crush += dt; if (p.crush > 2 + 2 * p.v2) { p.crush = 0.4; p.dir = -p.dir as 1 | -1; p.dodge = -p.dodge; p.turned++; p.route = null; if (p.arrived) { const a = p.arrived; p.arrived = null; a(false); } } } else p.crush = Math.max(0, p.crush - dt * 0.4);
    if (p.speed < 0.25 && p.mode === 'walk' && this.tight(p)) { p.jam += dt; if (p.jam > 1.4) { p.jam = -2; p.dir = -p.dir as 1 | -1; p.route = null; p.dodge = 0; p.turned++; if (p.turned > 6) p.leaving = true; if (p.arrived) { const a = p.arrived; p.arrived = null; a(false); } } } else if (p.jam > 0) p.jam = 0; this.ground(p, f, dt);
    if (p.speed > 0.12) p.body.move(Math.max(0.35, p.speed), p.walkClip); else { p.body.play(this.standClip(p)); p.waitT += dt; }
    p.body.place(p.x, p.y, p.z, p.yaw);
    if (p.dir > 0 ? p.s >= e.length : p.s <= 0) this.onward(p);
  }
  /** the next piece of the way; a crossing only when it may be crossed */
  private onward(p: Person) { const from = p.edge; this.next(p); if (!p.alive || p.mode !== 'walk') return; if (p.net!.street && p.net!.edge(p.edge).kind === 'crossing') { if (this.halfway(p, from) || this.mayCross(p, p.edge)) p.waitT = 0; else { p.mode = 'stay'; this.wait(p); } } }
  /** on the second half of the zebra he is already on: whoever has started finishes, nobody is asked again in the middle of the road */
  private halfway(p: Person, from: number) {
    const N = p.net!, a = N.edge(from), b = N.edge(p.edge); if (from === p.edge || a.kind !== 'crossing' || a.signal !== -1 || b.junction >= 0 || (b.signal !== undefined && b.signal !== -1)) return false;
    const T = this.ctx.use<TrafficApi & { zebraOf?(w: number): number }>('traffic'); if (!T?.zebraOf || T.zebraOf(from) !== T.zebraOf(p.edge)) return false; if (p.d2 < CLAIM2) T.claimCrossing(p.edge); return true;
  }
  /** stand at the kerb until the light allows */
  private wait(p: Person) {
    const id = p.edge, dir = p.dir; along(p.net!.edge(id).pts, dir > 0 ? 0 : p.net!.edge(id).length, q); p.face = Math.atan2(q.tx * dir, q.tz * dir); p.list = [[this.standClip(p), 6, 12]]; p.li = 0; p.lt = 0; p.hold = 5; p.waitT = 0; p.until = Infinity; p.seat = 0;
    p.after = null; p.kerb = { id, dir }; const z = this.roads()?.surfaceAt(p.x, p.z).zone; p.back = z === 'carriageway' || z === 'tracks' ? 0.9 : 0.25 + 0.5 * p.v2;
  }
  kerb(p: Person, dt: number) { p.waitT += dt; if (p.d2 < 1600 && p.back <= 0) { const x = p.x, z = p.z; this.apart(p, dt * 0.4); if (p.x !== x || p.z !== z) { if (this.free2(p.x, p.z)) p.body.place(p.x, p.y, p.z, p.yaw); else { p.x = x; p.z = z; } } } if (p.back > 0) { const k = Math.min(p.back, dt * 0.6); p.back -= k; p.x -= Math.sin(p.face!) * k; p.z -= Math.cos(p.face!) * k; const sd = (p.v2 - 0.5) * 2.4 * k; if (this.free2(p.x + Math.cos(p.face!) * sd * 4, p.z - Math.sin(p.face!) * sd * 4)) { p.x += Math.cos(p.face!) * sd; p.z -= Math.sin(p.face!) * sd; } p.lastG = null; this.ground(p, undefined, dt); p.body.place(p.x, p.y, p.z, p.yaw); } const k = p.kerb!; if (!this.mayCross(p, k.id)) { if (p.waitT > 110) { p.kerb = null; p.mode = 'walk'; p.dir = -k.dir as 1 | -1; p.edge = k.id; p.s = k.dir > 0 ? 0 : p.net!.edge(k.id).length; p.waitT = 0; this.onward(p); } return; } p.waitT = 0; p.kerb = null; p.mode = 'walk'; p.edge = k.id; p.dir = k.dir; }
  private free2(x: number, z: number) { let ok = true; this.ctx.collision.query(x, z, 0.25, (o) => { if ('kind' in o) ok = false; }); const u = this.roads()?.surfaceAt(x, z).zone; return ok && u !== 'carriageway' && u !== 'tracks'; }
  standClip(p: Person) { const w = p.body.clip; if (p.arch === 'cyclist') return 'cycle'; if (w === 'walkPhone' || p.walkClip === 'walkPhone') return 'idlePhone'; if (p.walkClip === 'walkTalkPhone') return 'phoneCall'; return p.spec.style.idle; }

  /** go round people; slow down behind a slower one */
  private avoid(p: Person, v: number, dt: number) {
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = -fz, rz = fx; let side = 0, slow = 1; const sgn = p.dir;
    const see = (ox: number, oz: number, os: number, oyaw: number, r: number) => {
      const dx = ox - p.x, dz = oz - p.z, a = dx * fx + dz * fz, b = dx * rx + dz * rz; if (a < -0.45 || a > 2.6 || Math.abs(b) > r + 0.75) return;
      const w = 1 - Math.max(0, a) / 2.8, meet = a > 0 && Math.sin(oyaw) * fx + Math.cos(oyaw) * fz < -0.3 && Math.abs(b) < 0.45; side += (meet ? 1 : b >= 0 ? -1 : 1) * w * (r + 0.75 - Math.abs(b)) * 2.2;
      if (a > 0 && a < 1.25 && Math.abs(b) < 0.5) { const same = Math.sin(oyaw) * fx + Math.cos(oyaw) * fz; slow = Math.min(slow, same > 0.4 ? clamp((os * same) / Math.max(0.3, v) + (a - 0.7) * 0.8, 0.12, 1) : clamp(0.35 + (a - 0.5), 0.3, 1)); }
    };
    this.near.each(p.x + fx * 0.8, p.z + fz * 0.8, (o) => { if (o !== p && o.leader !== p && p.leader !== o && Math.abs(o.y - p.y) < 1.5) see(o.x, o.z, o.speed, o.yaw, 0.32); });
    if (Math.abs(this.px - p.x) < 4.6 && Math.abs(this.pz - p.z) < 4.6 && this.pfoot) { const dx = this.px - p.x, dz = this.pz - p.z, a = dx * fx + dz * fz, b = dx * rx + dz * rz, w = 1.25 - Math.abs(b); if (a > -0.6 && a < 4.5 && w > 0) { side += (Math.abs(b) < 0.2 ? 1 : b >= 0 ? -1 : 1) * (1.15 - Math.max(0, a) / 4.8) * w * 4; if (a > 0 && a < 1.5 && Math.abs(b) < 0.7) slow = Math.min(slow, clamp((a - 0.75) * 0.9, 0.05, 1)); } }
    // the player's view of himself, and places kept clear: go round, or wait, or turn back
    for (let i = -2; i < this.keeps.length; i++) { const k = i === -2 ? this.car : i < 0 ? this.sight : this.keeps[i]; if (k.until < this.ctx.elapsed) continue; const c = axis(k, p.x, p.z); if (c.d > k.r + 2.2) continue; const hx = p.x + fx * 0.9, hz = p.z + fz * 0.9, d0 = c.d, d1 = axis(k, hx, hz).d; if (d1 < d0 && d1 < k.r + 0.35) { p.hold2 += dt; slow = Math.min(slow, d0 < k.r + 0.3 ? 0 : 0.35); if (p.hold2 > 1.6) { p.hold2 = 0; p.dir = -p.dir as 1 | -1; p.route = null; p.turned++; } } see(C.x, C.z, 0, p.yaw, k.r); }
    // trunks, posts, benches, tables, beds: round them, on the side nearer to the way, always the same one
    if (p.net) for (const o of this.solids(p)) { let ox: number, oz: number, r: number; if (o.kind === 'circle') { ox = o.x; oz = o.z; r = o.r; } else { outline(o, p.x + fx * 0.5, p.z + fz * 0.5); ox = N.x; oz = N.z; r = 0.08; } const dx = ox - p.x, dz = oz - p.z, a = dx * fx + dz * fz, b = dx * rx + dz * rz, m = r + 0.52; if (a < -0.2 || a > 2.7 + r || Math.abs(b) > m) continue; const s = Math.abs(b) < 0.1 ? (p.v2 < 0.5 ? 1 : -1) : b >= 0 ? -1 : 1; side += s * (1 - Math.max(0, a - r) / 3) * (m - Math.abs(b)) * 3.4; }
    // `side` is to the walker's right; lanes are measured to the right of a→b
    p.dodge += clamp(side * sgn, -1.5, 1.5) * dt * 1.5; p.dodge *= Math.max(0, 1 - dt * (Math.abs(side) > 0.05 ? 0.4 : 1.3)); p.dodge = clamp(p.dodge, -1.3, 1.3);
    if (slow < 0.35 && this.waited(p, dt)) slow = 0.6; return v * slow;
  }
  /** what stands about here that one can walk into */
  solids(p: Person): StaticShape[] {
    if (Math.abs(p.x - p.obx) + Math.abs(p.z - p.obz) < 0.9 && this.ctx.elapsed < p.obt) return p.obs; p.obx = p.x; p.obz = p.z; p.obt = this.ctx.elapsed + 2 + p.v2; p.obs.length = p.obn = 0; const y = p.y;
    this.ctx.collision.query(p.x, p.z, 3.4, (o) => { if ('kind' in o && o.y1 > y + 0.3 && o.y0 < y + 1.5 && !(o.tag && SOFT.test(o.tag))) { const d = outline(o, p.x, p.z).d; if (d < 1.25) { p.obs.splice(p.obn++, 0, o); } else if (p.obs.length < 24) p.obs.push(o); } }); return p.obs;
  }
  private tight(p: Person) { for (let i = 0; i < p.obn; i++) if (outline(p.obs[i], p.x, p.z).d < BODY + 0.05) return true; return false; }
  /** a loiterer the player walks up to gives a step, if there is room behind */
  yieldTo(p: Person, dt: number) { if (!this.pfoot) return; let dx = p.x - this.px, dz = p.z - this.pz, d = Math.hypot(dx, dz), R = 0.75; if (d > 0.72 || this.pvx * dx + this.pvz * dz < 0.05) { const S = this.sight; if (S.until < this.ctx.elapsed) return; dx = p.x - S.ax; dz = p.z - S.az; d = Math.hypot(dx, dz); R = 0.85; } if (d > R - 0.03 || d < 0.01) return; const s = Math.min(R - d, 3.2 * dt), x = p.x + (dx / d) * s, z = p.z + (dz / d) * s; let hit = false; this.ctx.collision.query(x, z, BODY, (o) => { if ('kind' in o && o.y1 > p.y + 0.3 && o.y0 < p.y + 1.5 && outline(o, x, z).d < BODY) hit = true; }); if (hit) return; p.x = x; p.z = z; p.body.place(x, p.y, z, p.yaw); }
  /** nobody stands in a tree. Returns how deep they were */
  unhit(p: Person, dt: number, rate = 2.6): number {
    let deep = 0; const L = this.solids(p); for (let k = 0; k < 2 && (k === 0 || deep > 0); k++) for (let i = 0; i < p.obn; i++) { const n = outline(L[i], p.x, p.z); if (n.d >= BODY) continue; const w = BODY - n.d, st = Math.min(w, rate * dt * (w > 0.3 ? 2.5 : 1)); deep = Math.max(deep, w); p.x += n.nx * st; p.z += n.nz * st; if (p.mode === 'walk' && p.net) { along(p.net.edge(p.edge).pts, p.s, q3p); p.dodge = clamp(p.dodge + (n.nx * -q3p.tz + n.nz * q3p.tx) * st, -1.3, 1.3); } }
    return deep;
  }
  /** bodies never share a place: whoever walks gives way, to standers fully, to walkers by half; everybody to the player and to what must stay clear */
  apart(p: Person, dt: number) {
    let mx = 0, mz = 0, tc = 0; const y = p.y, from = (x: number, z: number, r: number, k: number) => { let dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= r) return; if (d < 0.02) { const a = p.v2 * 6.283; dx = Math.sin(a); dz = Math.cos(a); d = 1; mx += dx * r * k; mz += dz * r * k; return; } mx += (dx / d) * (r - d) * k; mz += (dz / d) * (r - d) * k; };
    this.near.each(p.x, p.z, (o) => { if (o !== p && Math.abs(o.y - y) < 1.2) { if (o.leader !== p && p.leader !== o && Math.abs(o.x - p.x) < 0.75 && Math.abs(o.z - p.z) < 0.75) tc++; from(o.x, o.z, o.leader === p || p.leader === o || (p.leader && p.leader === o.leader) ? 0.46 : p.crush > 0.8 ? 0.42 : 0.56, o.mode === 'stay' ? 1 : 0.5); } }); p.touch = tc;
    let quick = 1.8; if (this.pfoot && Math.abs(this.px - p.x) < 1 && Math.abs(this.pz - p.z) < 1) { from(this.px, this.pz, 0.95, 1); quick = 6.5; } for (let i = -2; i < this.keeps.length; i++) { const k = i === -2 ? this.car : i < 0 ? this.sight : this.keeps[i]; if (k.until < this.ctx.elapsed) continue; const c = axis(k, p.x, p.z); if (c.d < k.r) { from(c.x, c.z, k.r, 1); if (i === -1) quick = Math.max(quick, 4); } }
    const m = Math.hypot(mx, mz); if (m < 1e-4) { this.unhit(p, dt); return; } const st = Math.min(m, quick * dt) / m; p.x += mx * st; p.z += mz * st; if (p.mode === 'walk') { const e = p.net!.edge(p.edge); along(e.pts, p.s, q3p); p.dodge = clamp(p.dodge + (mx * -q3p.tz + mz * q3p.tx) * st, -1.3, 1.3); }
    this.unhit(p, dt);
  }
  /** may somebody stand here: nobody within r, not where it must stay clear */
  roomy(x: number, z: number, r: number, me?: Person, lead?: Person) { let ok = true; this.near.each(x, z, (o) => { if (o !== me && !(lead && (o === lead || o.leader === lead)) && Math.hypot(o.x - x, o.z - z) < r) ok = false; }); return ok && !this.kept(x, z, 0.3); }
  kept(x: number, z: number, pad = 0) { if (Math.hypot(x - this.px, z - this.pz) < 0.9 + pad) return true; for (const k of this.keeps) if (k.until > this.ctx.elapsed && axis(k, x, z).d < k.r + pad) return true; return false; }
  private waited(p: Person, dt: number) { p.push += dt; if (p.push > 2.5) { if (p.push > 5) p.push = 0; return true; } return false; }

  turn(p: Person, yaw: number, dt: number, rate: number) { p.yaw = wrap(p.yaw + clamp(wrap(yaw - p.yaw) * Math.min(1, dt * 9), -rate * dt, rate * dt)); }
  private top = (x: number, z: number) => this.ctx.collision.groundAt(x, z);
  ground(p: Person, f: EdgeField | undefined, dt: number) {
    // a deck that streamed in after us, or has not come yet: where the way publishes a level, that level holds
    let lv = NaN; const l = p.leader && p.mode === 'follow' ? p.leader : p; if (l !== p) { if (l.mode === 'walk' && Math.abs(l.y - p.y) > 2.2) p.y = l.y; } else if (p.mode === 'walk' && p.net && p.edge >= 0) { const e = p.net.edge(p.edge); if (e.ys) { lv = levelOf(e, p.s, p.x, p.z, this.top); if (Math.abs(lv - p.y) > 1.6) { p.y = lv; p.lastG = null; } } }
    const was = p.y; this.level(p, f, dt); if (!Number.isNaN(lv) && was - p.y > 1) p.y = was;
  }
  private level(p: Person, f: EdgeField | undefined, dt: number) {
    let y: number;
    if (p.d2 < 16000 || !f) { if (p.d2 >= 1100 && (this.ctx.frame + p.id) % 12 > 3 && (this.ctx.frame + p.id) % 36) { if (p.lastG !== null && Math.abs(p.lastG - p.y) < 2.5) p.y += (p.lastG - p.y) * Math.min(1, dt * 14); return; } y = this.ctx.collision.groundAt(p.x, p.z, p.y + 0.35, 0.45); p.lastG = y; }
    else { const s = clamp(p.s - p.dir * 0.6, 0, f.n - 1), i = Math.min(f.n - 1, Math.floor(s)), j = Math.min(f.n - 1, i + 1); y = f.y[i] + (f.y[j] - f.y[i]) * (s - i); }
    // a pavement that streamed in after us may lie above our feet: nobody fits under 1.2 m of it
    if (p.d2 < 40000 && (this.ctx.frame + p.id) % 36 === 0) { const u = this.ctx.collision.groundAt(p.x, p.z, p.y + 1.25, 0); if (u > y + 0.4) { p.lastG = y = u; p.y = u; } }
    if (Math.abs(y - p.y) > 2.5) p.y = y; else p.y += (y - p.y) * Math.min(1, dt * 14);
  }

  /** straight walk to (gx,gz), sliding round obstacles */
  go(p: Person, dt: number) {
    const dx = p.gx - p.x, dz = p.gz - p.z, d = Math.hypot(dx, dz); p.gt += dt; const v = p.hurry > 0 ? 3 : Math.min(p.v, 0.35 + d * 1.2); p.hurry = Math.max(0, p.hurry - dt);
    if (d < 0.12 || p.gt > 40) { p.speed = 0; const t = p.then; p.then = null; p.mode = 'stay'; t?.(); return; }
    let nx = p.x + (dx / d) * Math.min(d, v * dt), nz = p.z + (dz / d) * Math.min(d, v * dt);
    if (p.d2 < 6400 && d > 0.7) { const m = this.ctx.collision.moveCircle(p.x, p.z, nx, nz, 0.24, p.y + 0.45, p.y + 1.6, p.dyn ?? undefined); if (m.hit) p.push += dt; nx = m.x; nz = m.z; if (p.push > 4) { p.push = 0; p.gt = 99; } }
    if (p.d2 < 4900) { const ox = p.x, oz = p.z; p.x = nx; p.z = nz; this.apart(p, dt); nx = p.x; nz = p.z; p.x = ox; p.z = oz; } const mx = nx - p.x, mz = nz - p.z, st = Math.hypot(mx, mz); p.x = nx; p.z = nz; if (st > 1e-4) this.turn(p, Math.atan2(mx, mz), dt, 5); p.speed += (st / Math.max(dt, 1e-3) - p.speed) * Math.min(1, dt * 8);
    this.ground(p, undefined, dt); if (p.speed > 0.1) p.body.move(Math.max(0.35, p.speed), p.walkClip); else p.body.play(p.spec.style.idle); p.body.place(p.x, p.y, p.z, p.yaw);
  }

  /** walk beside the leader, or behind when it gets narrow */
  follow(p: Person, dt: number) {
    const l = p.leader!; if (!l.alive) { p.leader = null; if (l.net && l.edge >= 0) this.start(p, l.net, l.edge, l.s, l.dir); else p.leaving = true; return; }
    if (l.mode === 'stay' && !l.kerb) return;
    const fx = Math.sin(l.yaw), fz = Math.cos(l.yaw); let gap = (0.62 + 0.14 * p.v2) * p.side, back = 0.02 + 0.32 * p.v2;
    if (l.net && l.edge >= 0 && l.mode === 'walk') { const f = this.fields.get(l.net, l.edge), off = l.lane + l.dodge, right = l.dir; if (f && f.L > 1) { const a = off + right * gap, half = laneOff(f, f.L - 1); if (Math.abs(a) > half + 0.25 || !this.free(f, l.s, a)) { const b = off - right * gap; if (Math.abs(b) <= half + 0.25 && l.mates.length < 2 && this.free(f, l.s, b)) p.side = -p.side; else { gap = 0.1 * p.side; back = q3(l, p); } } } else { gap = 0.1; back = q3(l, p); } }
    if (l.net && l.edge >= 0 && l.mode === 'walk') { const e = l.net.edge(l.edge), r = this.range(l, e, l.s); if (r) { const a = l.lane + l.dodge + l.dir * gap; if (a < r.lo - 0.25 || a > r.hi + 0.25) { const b = l.lane + l.dodge - l.dir * gap; if (l.mates.length < 2 && b > r.lo - 0.25 && b < r.hi + 0.25) { p.side = -p.side; gap = -gap; } else { gap = 0.1 * p.side; back = q3(l, p); } } } }
    // a busy narrow path: one behind the other
    if (l.net && l.edge >= 0 && l.mode === 'walk') { const e = l.net.edge(l.edge); if (l.touch > 0) p.file = this.ctx.elapsed + 5; if (p.file > this.ctx.elapsed || (e.width < 3.6 && !e.prom && (this.load.get(l.edge) ?? 0) > 1 + (e.length * e.width) / 40)) { gap = 0.1 * p.side; back = q3(l, p); } }
    const tx = l.x - fz * gap - fx * back, tz = l.z + fx * gap - fz * back, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > 9) { p.x = tx; p.z = tz; p.y = l.y; }
    const v = clamp(l.speed + (dx * fx + dz * fz) * 1.4 + Math.min(0.5, d * 0.3), 0, l.speed + 1.3), st = Math.min(d, v * dt);
    if (d > 0.02) { p.x += (dx / d) * st; p.z += (dz / d) * st; } p.speed += (st / Math.max(dt, 1e-3) - p.speed) * Math.min(1, dt * 7);
    if (p.d2 < 4900) this.apart(p, dt); else if (p.d2 < 14400) this.unhit(p, dt); this.turn(p, p.speed > 0.3 && d > 0.3 ? Math.atan2(dx / d * 0.5 + fx, dz / d * 0.5 + fz) : l.yaw, dt, 5); this.ground(p, undefined, dt); 
    if (p.speed > 0.15) p.body.move(Math.max(0.35, p.speed), p.walkClip); else p.body.play(this.standClip(p)); p.body.place(p.x, p.y, p.z, p.yaw);
  }
}
