// Microscopic traffic: every driver follows the one ahead (IDM), picks a way at each junction, looks at the lights, gives way,
// lets people cross, waits behind trams, goes round what is parked in the way. Pure TypeScript: the soak test runs it without a browser.
import { FREE, keepIn, LEAN } from './parked';
import { overlap } from './box';
import { mulberry32, type Rng } from '@/shared/rng';
import { LaneNet, segAt, type P, type Res, type Seg } from './lanes';

export interface Obst { x: number; z: number; r: number; vx: number; vz: number; /** body = solid now; path = will be swept soon (trams) */ soon: boolean; tx: number; tz: number; own?: SimVeh | null; hold?: boolean; /** metres above the ground (a tram on a bridge) */ up?: number; /** nobody going the way (tx, tz) passes here now: a tram is letting people off into the road */ gate?: boolean }
export interface BusRoute { edges: number[]; i: number; stops: { i: number; s: number }[]; next: number; dwell: number; dwellFor: number; onStop?: (v: SimVeh, stop: number) => void; onGo?: (v: SimVeh, stop: number) => void; onEnd?: (v: SimVeh) => void }
export interface SimVeh {
  id: number; type: string; len: number; wid: number; wb: number; fo: number;
  seg: Seg; /** front bumper along seg */ s: number; entry: number; v: number; a: number;
  plan: Seg[]; bSeg: Seg[]; bExit: number[]; bEntry: number[];
  lat: number; latT: number; latR: number;
  aMax: number; bCom: number; v0f: number; T: number; gap0: number;
  res: Res[]; /** lane I have been promised a place on */ rest: Seg | null; /** odometer when it gets there */ restAt: number; /** what holds it right now (debug / soak) */ cause: string; /** odometer where it last came to rest */ from: number; /** side it squeezes to while boxed in */ nud: number; /** metres still to reverse, and seconds until it may do so again */ back: number; backT: number; /** lane being left in a lane change, and how far to the side it is */ old: Seg | null; oldLat: number; wait: number; still: number; red: boolean; blocked: boolean; yielded: boolean;
  route: BusRoute | null; goal: { edges: number[]; i: number; s: number; done: boolean } | null; stopNow: boolean;
  blink: number; lcT: number; byp: number; bypT: number; horn: number; parkT: number; dead: boolean; tag: any;
  x: number; z: number; h: number; dist: number; rng: Rng; off: boolean; near: boolean; /** last reason for waiting at a junction (debug) */ push: number; /** squeezing past this one (its id), and for how long still: slow, and that one body does not count */ thru: number; thruT: number; /** when he began */ thruAt: number; /** m to the one ahead */ gapL: number; /** past a tram: which way I lean */ thruSide: number; /** seconds held up by a tram */ tramT: number; why: string; lead: SimVeh | null;
}
export interface SimHooks {
  /** light for a lane, once per lane */
  signalOf(g: Seg): { id: number; s: number } | null;
  aspect(id: number, time: number): 'go' | 'yellow' | 'stop'; aspectAt?(id: number, time: number): 'go' | 'yellow' | 'stop';
  crossing(walkEdge: number, time: number): boolean;
  avoid?(edge: number): boolean;
  /** share of the usual drivers that choose this link (1 = all) */
  ease?(edge: number, dir: 1 | -1): number;
  /** sideways shift (m, + = right) every 3 m of a lane that keeps clear of tram rails beside it */
  side?(g: Seg): Float32Array | null;
  /** the waiting place of this lane lies across tram rails */
  onRails?(g: Seg): boolean;
  /** metres of a bridge deck above the ground, 0 on the ground */
  deck?(e: Seg['e']): number;
  /** free strip between parked cars (parked.ts) */
  strip?(g: Seg): Float32Array | null;
  /** seconds of a light's full cycle */
  cycle?(id: number): number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const CW: Record<string, number> = { trunk: 7, primary: 6, secondary: 4.4, link: 3, tertiary: 2.6, unclassified: 1, residential: 0.7, living_street: 0.12 };
const pa: P = { x: 0, z: 0, tx: 1, tz: 0 }, pb: P = { x: 0, z: 0, tx: 1, tz: 0 }, pc: P = { x: 0, z: 0, tx: 1, tz: 0 };
const CELL = 6;

/** standing on a short link inside a square: in everybody's way */
const inRing = (v: SimVeh) => !!v.seg.cx && !v.seg.conn && v.seg.len < 22;
export class TrafficSim {
  veh: SimVeh[] = []; time = 0; stamp = 1; nextId = 1; rng = mulberry32(794);
  obst: Obst[] = []; private grid = new Map<number, Obst[]>(); private coarse = new Set<number>(); private pool: Obst[][] = [];
  /** debug: called for each pair that ended nose to nose */ trace?: (v: SimVeh, o: SimVeh) => void; events: { t: 'horn'; v: SimVeh }[] = []; log = { other: 0, spawned: 0, removed: 0, laneChanges: 0, bypass: 0, /** fallbacks: gave up waiting and squeezed through; stopped dead by the body guard; let through a tram's body */ squeeze: 0, hardStop: 0, /** steps in which a boxed-in driver steered aside */ nudge: 0, /** two cars nose to nose: one reversed a few metres to let the other out */ reverse: 0 };
  constructor(readonly net: LaneNet, readonly hook: SimHooks) {}

  // ───────────────────────────────────────── life
  private lanePos(g: Seg, front: number, len: number): number { // index to insert at, or −1 when there is no room
    let i = 0; for (; i < g.veh.length; i++) { const o = g.veh[i]; if (o.s <= front) break; if (o.s - o.len < front + 2) return -1; }
    const b = g.veh[i]; if (b && b.s > front - len - 3 - b.v * 0.9) return -1; return i;
  }
  add(type: string, dim: { len: number; wid: number; wb: number; fo: number }, g: Seg, s: number, seed: number, kind: 'car' | 'heavy' | 'bus' = 'car'): SimVeh | null {
    if (g.conn || s > g.len || s < dim.len) return null; const lat0 = this.side(g, s, dim.len, dim.wid); if (kind === 'car' && Math.abs(lat0) > 0.7) return null; /* no room beside a parked car */ const at = this.lanePos(g, s, dim.len); if (at < 0) return null;
    { const A = this.bumpA; segAt(g, s - dim.len / 2, pa); A.x = pa.x; A.z = pa.z; A.h = Math.atan2(pa.tx, -pa.tz); A.len = dim.len + 1; A.wid = dim.wid + 0.4; for (const o of this.veh) if (Math.abs(o.x - A.x) < 14 && Math.abs(o.z - A.z) < 14 && Math.abs(this.deckOf(g) - this.deckOf(o.seg)) < 3.5 && overlap(A, o) > 0) return null; }
    const rng = mulberry32(seed), k = rng();
    const v: SimVeh = { id: this.nextId++, type, ...dim, seg: g, s, entry: 0, v: 0, a: 0, plan: [], bSeg: [], bExit: [], bEntry: [], lat: lat0, latT: 0, latR: lat0, aMax: kind === 'heavy' ? 0.9 + k * 0.3 : kind === 'bus' ? 1.15 + k * 0.3 : 1.5 + k * 1.1, bCom: 2 + k * 0.8, v0f: kind === 'heavy' ? 0.82 : 0.9 + k * 0.32, T: 0.85 + rng() * 0.6, gap0: 1.3 + rng() * 1.1, res: [], rest: null, restAt: 0, cause: '', from: 0, nud: 0, back: 0, backT: 0, old: null, oldLat: 0, wait: 0, still: 0, red: false, blocked: false, yielded: false, route: null, goal: null, stopNow: false, blink: 0, lcT: rng() * 6, byp: 0, bypT: 0, horn: 5 + rng() * 40, parkT: 0, dead: false, tag: null, x: 0, z: 0, h: 0, dist: 0, rng, off: false, near: false, push: 0, thru: -1, thruT: 0, thruAt: 0, gapL: 1e9, thruSide: 1, tramT: 0, why: '', lead: null };
    g.veh.splice(at, 0, v); this.veh.push(v); this.log.spawned++; this.extend(v); const lead = this.leadIn(g, at); v.v = Math.min(g.vmax * 0.7, lead < 12 ? 0 : lead * 0.25); this.pose(v); return v;
  }
  /** the shift a body standing at s needs to be clear of parked cars */
  private side(g: Seg, s: number, len: number, wid: number, ahead = 0): number { if (!this.hook.strip) return 0; this.pLo = -FREE; this.pHi = FREE; for (let x = s - len; x <= s + ahead + 2.9; x += 3) if (x <= g.len) this.narrow(g, Math.max(0, x), 0); return keepIn(this.pLo, this.pHi, wid, 0, 0.15); }
  private leadIn(g: Seg, at: number) { const o = g.veh[at - 1]; return o ? o.s - o.len - g.veh[at].s : 99; }
  remove(v: SimVeh) { if (v.dead) return; v.dead = true; this.release(v, true); this.leaveOld(v); const i = v.seg.veh.indexOf(v); if (i >= 0) v.seg.veh.splice(i, 1); const j = this.veh.indexOf(v); if (j >= 0) { this.veh[j] = this.veh[this.veh.length - 1]; this.veh.pop(); } this.log.removed++; }

  // ───────────────────────────────────────── route
  private extend(v: SimVeh) {
    let len = v.seg.len - v.s, lanes = 0; let last: Seg = v.seg; for (const p of v.plan) { len += p.conn ? p.len : p.len; if (!p.conn) lanes++; last = p; }
    if (last.conn) { last = last.to!; }
    while ((len < 110 || lanes < 2 || last.len < 26) && lanes < 24) { // never a plan that ends on a short link inside a square
      const c = this.choose(v, last, lanes); if (!c) break; v.plan.push(c, c.to!); len += c.len + c.to!.len; lanes++; last = c.to!;
    }
  }
  private choose(v: SimVeh, g: Seg, ahead: number): Seg | null {
    const N = this.net; const fixed = v.route ? v.route.edges[v.route.i + ahead + 1] : v.goal && !v.goal.done ? v.goal.edges[v.goal.i + ahead + 1] : undefined;
    if (fixed !== undefined) { const j = Math.abs(fixed) - 1, d = fixed > 0 ? 1 : -1; const t = N.R.graph.turns(g.edge, g.dir).find((q) => q.edge === j && q.dir === d); return N.connector(g, j, d, N.targetLane(g, j, d, t?.angle ?? 0)); }
    if (v.route || v.goal) return null;
    const T = N.turns(g.edge, g.dir); if (!T.length) return this.uturn(g); const n = N.laneCount(g.edge, g.dir);
    const X = g.cx && g.len < 22 ? g.cx : null; // inside a square made of short links: the way out is the point, nobody drives laps
    let tot = 0; const w: number[] = [];
    for (const t of T) {
      const e = N.R.graph.edge(t.edge), a = Math.abs(t.angle); let k = (CW[e.cls] ?? 0.5) * (a < 25 ? 2.6 : a < 60 ? 1.4 : a < 125 ? 1 : 0.06);
      if (!X && e.names && e.names === g.e.names) k *= 1.8; if (X) { if (!X.edges.has(t.edge)) k *= 2.5; else if (v.seg.edge === t.edge || v.bSeg.some((q) => !q.conn && q.edge === t.edge) || v.plan.some((q) => !q.conn && q.edge === t.edge)) k *= 1e-6; } if (N.deadEnd(t.edge, t.dir)) k *= 0.015; if (this.hook.avoid?.(t.edge)) k *= 0.001; if (this.hook.ease) k *= this.hook.ease(t.edge, t.dir);
      if (X) { w.push(k); tot += k; continue; } /* which lane one is in counts for nothing on links of a few metres */
      if (n > 1) { if (t.angle < -35 && g.lane !== n - 1) k *= 0.03; else if (t.angle > 35 && g.lane !== 0) k *= 0.02; }
      else if (t.angle < -35) k *= 0.75;
      if (t.angle < -45 && e.length < 36 && N.complex(g.dir > 0 ? g.e.b : g.e.a)?.edges.has(t.edge)) k *= 0.06; // back round the square across the rails: hardly anybody
      w.push(k); tot += k;
    }
    let r = v.rng() * tot, i = 0; for (; i < w.length - 1; i++) { r -= w[i]; if (r <= 0) break; }
    const t = T[i]; return N.connector(g, t.edge, t.dir, N.targetLane(g, t.edge, t.dir, t.angle));
  }
  /** the turn I wanted has been shut for a long time: take another way out (nobody with a route or a passenger does) */
  private otherWay(v: SimVeh, k: number): boolean {
    if (v.why === 'long' && !v.route && !v.goal) { v.lcT = 1; let q = k; while (q < v.plan.length && (!v.plan[q].conn || this.holds(v, v.plan[q]))) q++; if (v.plan.length > q) { v.plan.length = q; this.extend(v); this.log.other++; return true; } }
    v.lcT = 8 + v.rng() * 4; const c = v.plan[k]; if (v.route || v.goal || v.rest || !c?.conn || v.stopNow) return false; const g = c.from!, N = this.net; for (let q = k; q < v.plan.length; q++) if (v.plan[q].conn && this.holds(v, v.plan[q])) return false;
    const T = N.turns(g.edge, g.dir).filter((t) => t.edge !== c.to!.edge && Math.abs(t.angle) < 125 && !N.deadEnd(t.edge, t.dir) && !this.hook.avoid?.(t.edge)); if (!T.length) return false; const t = T[Math.floor(v.rng() * T.length)], n = N.connector(g, t.edge, t.dir, N.targetLane(g, t.edge, t.dir, t.angle));
    v.plan.length = k; v.plan.push(n, n.to!); this.extend(v); this.log.other++; return true;
  }
  private uturn(g: Seg): Seg | null { const n = this.net.laneCount(g.edge, -g.dir as 1); return n ? this.net.connector(g, g.edge, -g.dir as 1, n - 1) : null; }
  replan(v: SimVeh) { let k = 0; for (let i = 0; i < v.plan.length; i++) if (v.plan[i].conn && this.holds(v, v.plan[i])) k = i + 2; if (!k && v.seg.conn) k = 1; v.plan.length = Math.min(v.plan.length, k); if (!v.plan.length && v.seg.conn) v.plan.push(v.seg.to!); this.extend(v); }

  // ───────────────────────────────────────── reservations
  holds(v: SimVeh, c: Seg) { for (const r of v.res) if (r.c === c) return true; return false; }
  private reserve(v: SimVeh, c: Seg, d: number) { if (this.holds(v, c)) return; const r = { c, v, at: v.dist + d }; v.res.push(r); c.res.push(r); }
  /** give back what my tail has left behind (or everything) */
  private release(v: SimVeh, all = false) {
    for (let i = v.res.length - 1; i >= 0; i--) { const r = v.res[i]; if (!all && v.dist - r.at - v.len <= r.c.maxHi) continue; v.res.splice(i, 1); const q = r.c.res.indexOf(r); if (q >= 0) r.c.res.splice(q, 1); }
    if (v.rest && (all || v.seg === v.rest || v.dist >= v.restAt)) { const q = v.rest.inc.indexOf(v); if (q >= 0) v.rest.inc.splice(q, 1); v.rest = null; }
  }
  private leaveOld(v: SimVeh) { if (!v.old) return; const l = v.old.leaving, i = l.indexOf(v); if (i >= 0) l.splice(i, 1); v.old = null; }

  // ───────────────────────────────────────── geometry
  /** point `d` metres behind the front */
  behind(v: SimVeh, d: number, o: P): P {
    let s = v.s - d; if (s >= v.entry || !v.bSeg.length) return segAt(v.seg, s, o); let r = v.entry - s;
    for (let i = 0; i < v.bSeg.length; i++) { s = v.bExit[i] - r; if (s >= v.bEntry[i] || i === v.bSeg.length - 1) return segAt(v.bSeg[i], s, o); r = v.bEntry[i] - s; }
    return o;
  }
  exitOf(v: SimVeh, k: number): number { const g = k < 0 ? v.seg : v.plan[k], c = v.plan[k + 1]; return g.conn ? g.len : c && c.conn ? c.fromS : g.len; }
  pose(v: SimVeh) {
    this.behind(v, v.fo, pa); this.behind(v, v.fo + v.wb, pb);
    const ax = pa.x - pa.tz * v.lat, az = pa.z + pa.tx * v.lat, bx = pb.x - pb.tz * v.latR, bz = pb.z + pb.tx * v.latR, dx = ax - bx, dz = az - bz, l = Math.hypot(dx, dz);
    if (l > 0.2) v.h = Math.atan2(dx, -dz); const c = v.fo + v.wb - v.len / 2; // centre ahead of the rear axle
    v.x = bx + Math.sin(v.h) * c; v.z = bz - Math.cos(v.h) * c;
  }

  // ───────────────────────────────────────── obstacles
  setObstacles(list: Obst[]) {
    this.obst = list; for (const l of this.grid.values()) { l.length = 0; this.pool.push(l); } this.grid.clear(); this.coarse.clear();
    for (const o of list) { const k = Math.floor(o.x / CELL) * 65536 + Math.floor(o.z / CELL); let l = this.grid.get(k); if (!l) this.grid.set(k, (l = this.pool.pop() ?? [])); l.push(o); const cx = Math.floor(o.x / 48), cz = Math.floor(o.z / 48); this.coarse.add(cx * 65536 + cz); }
  }
  private hasNear(x: number, z: number) { const cx = Math.floor(x / 48), cz = Math.floor(z / 48); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (this.coarse.has((cx + i) * 65536 + cz + j)) return true; return false; }
  private deckOf(g: Seg) { return this.hook.deck ? this.hook.deck(g.e) : g.e.layer > 0 ? 6 : 0; }
  /** one drives over the other's head */
  overhead(a: SimVeh, b: SimVeh): boolean { const A = a.seg, B = b.seg; if (A === B || Math.abs(this.deckOf(A) - this.deckOf(B)) < 3.5) return false; const n = (g: Seg) => (g.conn ? [g.from!.e.a, g.from!.e.b, g.e.a, g.e.b] : [g.e.a, g.e.b]), q = n(B); return !n(A).some((x) => q.includes(x)); }
  // bodies of our own vehicles, for looking across junctions
  private bgrid = new Map<number, SimVeh[]>(); private bpool: SimVeh[][] = [];
  private bodies() { for (const l of this.bgrid.values()) { l.length = 0; this.bpool.push(l); } this.bgrid.clear(); for (const v of this.veh) { const n = v.len > 7 ? 3 : 1; for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : (v.len / 2 - 2) * (1 - i), k = Math.floor((v.x + Math.sin(v.h) * o) / 8) * 65536 + Math.floor((v.z - Math.cos(v.h) * o) / 8); let l = this.bgrid.get(k); if (!l) this.bgrid.set(k, (l = this.bpool.pop() ?? [])); if (l[l.length - 1] !== v) l.push(v); } } }
  /** distance along my path until I would touch somebody else's body (vehicles of my own lane chain are handled by follow) */
  private touch(v: SimVeh, look: number): SimVeh | null {
    let g = v.seg, k = -1, base = -v.s, d = 0.3; this.tGap = 1e9; const hw = v.wid / 2 + 0.25;
    while (d < look) {
      while (true) { const ex = this.exitOf(v, k); if (base + ex >= d) break; const nx = v.plan[k + 1]; if (!nx) return null; const en = nx.conn ? 0 : g.conn ? g.toS : 0; base += ex - en; g = nx; k++; }
      segAt(g, d - base, pc); const cx = Math.floor(pc.x / 8), cz = Math.floor(pc.z / 8);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.bgrid.get((cx + i) * 65536 + cz + j); if (!l) continue; for (const o of l) { if (o === v || (v.thruT > 0 && this.past(v, o)) || o.seg === g && !g.conn || o.seg === v.seg || this.overhead(v, o)) continue; const s = Math.sin(o.h), c = -Math.cos(o.h), dx = pc.x - o.x, dz = pc.z - o.z, al = dx * s + dz * c, la = -dx * c + dz * s, cr = Math.abs(pc.tx * -c + pc.tz * s), co = Math.abs(pc.tx * s + pc.tz * c); if (Math.abs(al) < o.len / 2 + hw * cr && Math.abs(la) < o.wid / 2 + hw * co) { this.tGap = d - 0.3; return o; } } }
      d += 1.2;
    }
    return null;
  }
  private tGap = 1e9;
  private obGap = 1e9; private obV = 0; private obLat = 0; private obHold = false;
  /** the thing ahead is a tram coming the other way */
  private obFace = false;
  private scan(v: SimVeh, look: number) {
    this.obGap = 1e9; this.obV = 0; this.obHold = false; let g = v.seg, k = -1, base = -v.s, d = 0.6, along = false;
    while (d < look) {
      while (true) { const ex = this.exitOf(v, k); if (base + ex >= d) break; const nx = v.plan[k + 1]; if (!nx) return; const en = nx.conn ? 0 : g.conn ? g.toS : 0; base += ex - en; g = nx; k++; }
      segAt(g, d - base, pc); const lat = v.lat + (v.latT - v.lat) * Math.min(1, d / 14); const cx = Math.floor(pc.x / CELL), cz = Math.floor(pc.z / CELL);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const l = this.grid.get((cx + i) * 65536 + cz + j); if (!l) continue;
        for (const o of l) { if (o.own === v || (o.up !== undefined && Math.abs(o.up - this.deckOf(v.seg)) > 3.5)) continue; const dx = o.x - pc.x, dz = o.z - pc.z, al = dx * pc.tx + dz * pc.tz; if (al < -1.6 || al > 1.6) continue; const la = -dx * pc.tz + dz * pc.tx - lat;
          if (Math.abs(la) > o.r + v.wid / 2 + (!o.hold ? 0.22 : v.still > 4 ? -0.04 : 0.06)) continue; if (o.gate && (o.tx * pc.tx + o.tz * pc.tz < 0.7 || d + al - o.r < 0)) continue;
          if (o.soon) { if (o.tx * pc.tx + o.tz * pc.tz > 0.82) { if (d < 1 || along) { along = true; continue; } } if (d < 1.5 && v.v > 1) continue; }
          const gp = d + al - o.r; if (gp < -1.2) continue; if (gp < this.obGap) { this.obGap = Math.max(0, gp); this.obV = o.soon ? 0 : Math.max(0, o.vx * pc.tx + o.vz * pc.tz); this.obLat = la + lat; this.obHold = !!o.hold; this.obFace = o.tx * pc.tx + o.tz * pc.tz < -0.5; } }
      }
      if (this.obGap < 1e9) return; d += 2.4;
    }
  }

  // ───────────────────────────────────────── junctions
  private red(g: Seg, d: number, v: number): boolean { if (g.sig === undefined) g.sig = this.hook.signalOf(g); if (!g.sig) return false; const a = this.hook.aspect(g.sig.id, this.time); return a === 'stop' || (a === 'yellow' && d > (v * v) / (2 * 3.6) + 1); }
  private precedes(o: SimVeh, x: Seg, c: Seg): boolean { // does somebody taking x go before somebody taking c
    if (x.rank !== c.rank) return x.rank < c.rank; const lc = c.angle < -35, lx = x.angle < -35;
    const n = c.from!.pts.length, m = x.from!.pts.length, A = c.from!.pts, B = x.from!.pts; const ha = Math.atan2(A[n - 2] - A[n - 4], -(A[n - 1] - A[n - 3])), hb = Math.atan2(B[m - 2] - B[m - 4], -(B[m - 1] - B[m - 3])), d = wrap(hb - ha);
    if (Math.abs(d) > 2.3) return lc !== lx ? lc : o.wait > 1; return d < 0; // from the right = heading turned left of mine
  }
  /** room to stand on the lane after connector k without being in the way */
  private hold(v: SimVeh, k: number) { const t = v.plan[k + 1]; return t ? Math.min(this.exitOf(v, k + 1), t.stopS) - v.plan[k].toS : 99; }
  /** free metres at the start of lane t, less what others have been promised; one that drives away counts for what it needs to stop */
  private roomBy = '';
  private room(v: SimVeh, c: Seg): number { const t = c.to!; let free = 1e9; this.roomBy = ''; for (let i = t.veh.length - 1; i >= 0; i--) { const o = t.veh[i]; if (o === v || o.s < c.toS - 0.1) continue; free = o.s - o.len - c.toS + (o.v * o.v) / 6; this.roomBy = ':' + o.id; break; } for (const o of t.inc) if (o !== v) { free -= o.len + 1.5; if (free < 1e8) this.roomBy += '+' + o.id; } for (const o of t.leaving) if (o !== v && o.s > c.toS - 0.1) free = Math.min(free, o.s - o.len - c.toS); return free; }
  private railMemo = new Map<Seg, boolean>();
  private onRails(g: Seg): boolean { if (!this.hook.onRails) return false; let m = this.railMemo.get(g); if (m === undefined) this.railMemo.set(g, (m = this.hook.onRails(g))); return m; }
  private chain: Seg[] = []; private chainD: number[] = []; private chainRest: Seg | null = null;
  /** May v go in? Only when its whole way through, up to a place where it can stand clear of everybody, is free. d = metres to the start of connector k. */
  private may(v: SimVeh, k: number, d: number): boolean {
    const C = this.chain, D = this.chainD; C.length = D.length = 0; this.chainRest = null; const sq = v.push > 0, inside = !!v.seg.cx && v.seg.len < 22, sp = Math.max(2.5, Math.min(v.plan[k].vmax, v.v + 2)); let q = k;
    for (let depth = 0; ; depth++) {
      const c = v.plan[q]; if (!c || !c.conn) break; if (v.thruT > 0 && (v.seg.conn || inside)) { C.push(c); D.push(d); break; } /* squeezing out of a knot: only bodies count */ if (depth > 14) { v.why = 'long'; return false; }
      if (!sq) for (const z of c.zones) {
        for (const r of z.x.res) { const o = r.v; if (o === v) continue; const tail = o.dist - r.at - o.len; if (tail > z.xhi) continue; if (z.x.cx && d < 7 && o.dist < r.at + z.xlo - 10 && (r.at + z.xlo - o.dist) / Math.max(7, o.v + 2) > (d + z.hi + v.len) / sp + 1.8) continue; /* in a square of short links he has booked his whole way round: I am across long before he can be here */ if (v.still > 40 && o.still > 25 && !o.red && o.dist - r.at < z.xlo - 0.4) continue; /* both stuck and it has not reached the spot: go first, bodies are still watched */ if (o.v > 2.5 && o.a > -0.4 && !o.yielded && !o.blocked && (!o.lead || o.lead.v > 2 || o.lead.s - o.lead.len - o.s > z.xhi - tail + 3) && (z.xhi - tail) / o.v + 0.8 < (d + z.lo) / Math.max(4, v.v)) continue; v.why = 'occ:' + o.id; return false; }
        // turns are taken all the way through, not only at the first line: whoever has stood longest at a green light goes before the next one of a stream that cuts his way further in
        if (!inside && !v.res.length && !v.seg.conn && v.wait < 14 && z.x.apprT === this.stamp) for (const o of z.x.appr) if (o !== v && !o.red && o.blocked && o.v < 1 && !o.seg.conn && o.wait > 12 && o.wait > v.wait + 3 && /^(occ|zebra ahead)/.test(o.why)) { v.why = 'fair:' + o.id; return false; }
        if (!inside && depth === 0 && !v.res.length && !v.seg.conn && z.x.apprT === this.stamp && v.wait < 16) for (let i = 0; i < z.x.appr.length; i++) { const o = z.x.appr[i]; if (o === v || o.red || (o.blocked && o.v < 1) || o.still > 3) { if (o !== v && !o.red && o.blocked && o.wait > v.wait + 3 && o.wait > 8 && z.x.apprD[i] < 14 && /^(occ|zebra ahead)/.test(o.why)) { v.why = 'fair:' + o.id; return false; } continue; } if (!this.precedes(o, z.x, c)) continue; const tta = z.x.apprD[i] / Math.max(1.5, o.v + 0.6); if (tta < (d + z.hi + v.len) / sp + 0.7) { v.why = 'prec:' + o.id; return false; } }
      }
      // a square made of short links takes only as many as it can let out again (its rails and lights count against it): the rest wait outside, and it never locks
      if (depth === 0 && c.enters && !sq && !v.res.length && c.cx!.stamp === this.stamp && !this.turn(c)) { v.why = 'full'; return false; }
      if (depth === 0) for (const o of c.from!.outs) if (o !== c) for (const w of o.veh) if (w !== v && w.v < 2 && w.s - w.len < 9 && w.id !== v.id) { v.why = 'occ:' + w.id; return false; } // he turns off just ahead of me and cannot get on
      if (d < 24 && this.tramOn(v, c)) { v.why = 'tram ' + this.tramWhy; return false; }
      C.push(c); D.push(d); const t = c.to!, n = v.plan[q + 2], need = v.len + 0.8 + Math.max(0, c.maxHi - c.len), cap = t.len < 22 || (t.len < 40 && this.onRails(t)) ? -1 : this.hold(v, q); // the short links inside a square are not for waiting on
      if (!n || !n.conn || cap >= need || cap > 26) { if ((c.zones.length || q > k) && this.room(v, c) < need) { v.why = 'room' + this.roomBy; return false; } if (!sq && !inside && t.cross) for (let i = 0; i < t.cross.length; i += 2) if (t.cross[i] - c.toS < v.len + 3 && this.hook.crossing(t.cross[i + 1], this.time)) { v.why = 'zebra ahead'; return false; } /* people on the zebra just beyond: wait at my own line, not in the middle */ this.chainRest = t; break; }
      for (const o of t.veh) if (o !== v && !(v.thruT > 0 && this.past(v, o)) && (o.v < 1.5 || !o.res.some((r) => r.at > o.dist))) { v.why = 'room:' + o.id; return false; } if (!sq && v.wait < 40 && !(v.still > 6 && v.seg.len < 12) /* already inside the square: out of it */ && this.innerRed(v.plan[k].from!, t, (d + c.len) / 6)) { v.why = 'inner red'; return false; }
      d += c.len + this.exitOf(v, q + 1) - c.toS; q += 2;
    }
    return true;
  }
  private greenMemo = new Map<number, boolean>(); private greenT = 0;
  /** a second light a few metres on, inside the same square. It is obeyed (as it will be on arrival) when the two are green together long enough to live with;
   *  where their clocks give the movement less than 8 s a cycle, drivers go by the first light and give way inside. */
  private innerRed(from: Seg, t: Seg, ahead: number): boolean {
    if (t.sig === undefined) t.sig = this.hook.signalOf(t); if (from.sig === undefined) from.sig = this.hook.signalOf(from); if (!t.sig) return false; const at = this.hook.aspectAt; if (!at) return this.red(t, 99, 0);
    if (from.sig) { if (this.time - this.greenT > 60) { this.greenMemo.clear(); this.greenT = this.time; } const key = from.id * 100003 + t.id; let ok = this.greenMemo.get(key); if (ok === undefined) { const C = Math.round(this.hook.cycle?.(from.sig.id) || 100); let n = 0; for (let q = 0; q < C; q++) if (at(from.sig.id, this.time + q) === 'go' && at(t.sig.id, this.time + q + ahead) !== 'stop') n++; ok = n >= 8; this.greenMemo.set(key, ok); } if (!ok) return false; }
    return at(t.sig.id, this.time + ahead) === 'stop';
  }
  /** a tram stands on, or is about to sweep, the way through; or people are getting off one just behind it */
  /** debug */ tramWhy = '';
  /** the arms of a square take turns: one car each while there is room (as many as fit into it 7 m apart, less one) */
  private turn(c: Seg): boolean {
    const x = c.cx!, arms = (x.arms ??= new Map()), k = c.from!.edge * 2 + (c.from!.dir > 0 ? 1 : 0); let a = arms.get(k); if (!a) arms.set(k, (a = { ask: -9, served: -9 }));
    let ok = x.n < x.cap && !x.jam; if (ok) for (const [q, o] of arms) if (q !== k && this.time - o.ask < 0.3 && o.served < a.served) { ok = false; break; }
    a.ask = ok ? -9 : this.time; return ok;
  }
  /** a body I am squeezing past: the one I picked, or another that stands in the same knot */
  private past(v: SimVeh, o: SimVeh) { return o.id === v.thru || ((o.still > 10 || o.thruT > 0) && !o.red && !o.stopNow && !(o.route && o.route.dwell > 0) && o.parkT <= 0 && (o.seg.conn || !!o.seg.cx)); }
  /** who keeps me here */
  private holder(v: SimVeh): SimVeh | null { if (v.lead && v.gapL < 2.5) return v.lead; if (v.blocked || v.yielded || /^b(ump|ody):/.test(v.why)) { const m = /:(\d+)/.exec(v.why); if (m && +m[1] !== v.id) { const o = this.veh.find((q) => q.id === +m[1]); if (o) return o; } } return v.lead; }
  /** standing for more than two minutes with no light, zebra or tram to blame: squeeze through, whoever is watching */
  private free(v: SimVeh, leadGap: number) {
    if (/^(tram|zebra|inner red)/.test(v.why) && v.blocked) return; const o = this.holder(v); let loop = false, top = true; if (o) { let q: SimVeh | null = o; for (let n = 0; q && n < 14; n++) { if (q === v) { loop = true; break; } if (q.red) return; if (q.still > 60 && q.id > v.id) top = false; q = this.holder(q); } }
    const body = !!o && /^b(ump|ody):/.test(v.why); if (loop && !top && v.still < 150) return; // of those who hold each other the one with the highest number goes; the others stand
    if (body && (o !== v.lead || loop)) { if (o!.thruT > 0 && o!.thru === v.id) return; v.thru = o!.id; v.thruT = 14; v.thruAt = this.time; v.push = 10; this.log.squeeze++; return; }
    if (o && (loop || (v.still > 150 && (v.seg.conn || v.seg.cx) && (o.seg.conn || o.seg.cx)))) { v.push = 10; v.thru = o.id; v.thruT = 14; v.thruAt = this.time; this.log.squeeze++; return; }
    if ((v.blocked || v.yielded) && leadGap > 2.5 && (!/^(room|full)/.test(v.why) || v.still > 175 || v.seg.conn)) { v.push = 8; if (o && (v.seg.conn || v.seg.cx)) { v.thru = o.id; v.thruT = 14; v.thruAt = this.time; } this.log.squeeze++; }
  }
  private tramOn(v: SimVeh, c: Seg): boolean {
    if (!this.hasNear(c.mx, c.mz)) return false; const end = c.len + Math.min(v.len + 1, c.to!.len - c.toS);
    for (let s = 0.5; s < end; s += 2) { if (s < c.len) segAt(c, s, pc); else segAt(c.to!, c.toS + s - c.len, pc); const cx = Math.floor(pc.x / CELL), cz = Math.floor(pc.z / CELL); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.grid.get((cx + i) * 65536 + cz + j) ?? []) { if (!o.hold || (o.up !== undefined && Math.abs(o.up - this.deckOf(c)) > 3.5)) continue; const dx = o.x - pc.x, dz = o.z - pc.z; if (dx * dx + dz * dz > (o.r + v.wid / 2 + 0.15) ** 2) continue; const same = o.tx * pc.tx + o.tz * pc.tz; if (o.gate ? same > 0.7 : same < 0.82 || o.vx * o.vx + o.vz * o.vz < 1) { this.tramWhy = `${o.soon ? 'soon' : 'body'}@${o.x | 0},${o.z | 0} same${same.toFixed(1)} c${c.edge}>${c.to!.edge} ds${s}`; return true; } } }
    return false;
  }

  // ───────────────────────────────────────── one step
  step(dt: number) {
    this.time += dt; this.stamp++; const S = this.stamp, V = this.veh; this.bodies();
    for (const v of V) {
      if (v.res.length || v.rest) this.release(v); if (v.old && Math.abs(v.lat - v.oldLat) > (v.wid + 2) / 2 + 0.25) this.leaveOld(v);
      let d = this.exitOf(v, -1) - v.s; for (let k = 0; k < v.plan.length && d < 62; k++) { const g = v.plan[k]; if (g.conn && g.zones.length) { if (g.apprT !== S) { g.apprT = S; g.appr.length = 0; g.apprD.length = 0; } g.appr.push(v); g.apprD.push(d); } d += g.conn ? g.len : this.exitOf(v, k) - (v.plan[k - 1]?.toS ?? 0); }
    }
    for (const v of V) { const x = v.seg.conn ? v.seg.cx : v.seg.cx && v.seg.len < 60 ? v.seg.cx : null; if (x) { if (x.stamp !== S) { x.stamp = S; x.n = 0; x.jam = false; } x.n++; if (v.still > 5 && v.blocked && !v.red && /^(occ|fair|prec|long)/.test(v.why)) x.jam = true; } }
    for (const v of V) this.think(v, dt);
    for (let i = V.length - 1; i >= 0; i--) { const v = V[i]; if (v) this.move(v, dt); }
  }

  private think(v: SimVeh, dt: number) {
    const look = 14 + v.v * 3.2 + (v.v * v.v) / 4; let g = v.seg, v0 = g.vmax * v.v0f; let acc = 1e9; const a = v.aMax, b = v.bCom;
    v.red = false; v.blocked = false; v.yielded = false; let zebra = false; let lead: SimVeh | null = null, leadGap = 1e9;
    const follow = (gap: number, vl: number, s0: number, T = v.T) => { const ss = s0 + Math.max(0, v.v * T + (v.v * (v.v - vl)) / (2 * Math.sqrt(a * b))); const q = ss / Math.max(0.15, gap); const x = a * (1 - (v.v / Math.max(1, v0)) ** 4 - q * q); if (x < acc) acc = x; };
    const stopAt = (d: number) => follow(Math.max(0.12, d), 0, 0.5, 0.25);
    // the one ahead in this lane
    const i = g.veh.indexOf(v); if (i > 0) { lead = g.veh[i - 1]; leadGap = lead.s - lead.len - v.s; }
    let k = -1, d = -v.s; let open = true; // d = distance from my front to the start (s = 0) of g
    for (;;) {
      if (!g.conn) {
        if (g.sig === undefined) g.sig = this.hook.signalOf(g);
        if (g.sig && !(v.plan[k + 1]?.conn && this.holds(v, v.plan[k + 1]))) { const ds = d + Math.min(g.sig.s, g.stopS); if (ds > -0.6 && ds < look && this.red(g, ds, v.v)) { v.red = ds < 25; stopAt(ds); open = false; } }
        if (g.cross) for (let q = 0; q < g.cross.length; q += 2) { const ds = d + g.cross[q] - 2.4; if (ds > -0.4 && ds < look && ds > (v.v * v.v) / 7 - 0.5 && v.still < 60 && this.hook.crossing(g.cross[q + 1], this.time)) { v.yielded = true; zebra = true; stopAt(ds); } }
      }
      const ex = this.exitOf(v, k), end = d + ex; if (!lead && g.conn) for (const o of g.from!.outs) if (o !== g) for (const w of o.veh) if (w !== v && w.s - w.len < 5 && (k >= 0 || w.s > v.s)) { const gp = d + w.s - w.len; if (gp > -3 && gp < leadGap) { lead = w; leadGap = Math.max(0.1, gp); } }
      if (end > look) break; const n = v.plan[++k]; if (!n) { if (!(v.route || v.goal)) stopAt(end); else if (v.goal || v.route) stopAt(end); break; }
      const en = n.conn ? 0 : g.conn ? g.toS : 0;
      // slow down for what is next
      const vm = n.vmax * v.v0f, dv = Math.max(0, end); v0 = Math.min(v0, Math.sqrt(vm * vm + 2 * 1.5 * dv));
      if (n.conn && open && !this.holds(v, n)) {
        const bd = (v.v * v.v) / (2 * 2.4) + 2.5, es = Math.min(end, d + g.stopS);
        if (es < bd + 14) { if (this.may(v, k, end)) { if (es < bd) { for (let q = 0; q < this.chain.length; q++) this.reserve(v, this.chain[q], this.chainD[q]); { const c0 = this.chain[0], m = c0 && c0.enters && c0.cx ? c0.cx.arms?.get(c0.from!.edge * 2 + (c0.from!.dir > 0 ? 1 : 0)) : undefined; if (m) m.served = this.time; } if (this.chainRest && this.chainRest !== v.rest && this.chain[this.chain.length - 1].zones.length) { if (v.rest) { const i = v.rest.inc.indexOf(v); if (i >= 0) v.rest.inc.splice(i, 1); } v.rest = this.chainRest; v.restAt = v.dist + this.chainD[this.chainD.length - 1] + this.chain[this.chain.length - 1].len; v.rest.inc.push(v); } } } else { v.blocked = es < 12; stopAt(es - 0.3); open = false; if (v.still > (v.why === 'long' ? 0.5 : v.why.startsWith('tram') || inRing(v) ? 12 : 40) && es < 4 && v.lcT <= 0 && this.otherWay(v, k)) break; } }
      }
      if (!lead) for (let q = n.veh.length - 1; q >= 0; q--) { const o = n.veh[q]; if (o === v || o.s < en - 0.1) continue; lead = o; leadGap = end + o.s - o.len - en; break; }
      d = end - en; g = n;
    }
    // things on the road that are not ours
    let ob = false; if (this.hasNear(v.x, v.z)) { this.scan(v, look); if (this.obGap < 1e8 && !(v.thruT > 0 && v.thru === -2 && this.obHold && this.obV < 0.3)) { ob = true; if (this.obHold && this.obGap < 5 && v.v < 0.3) v.tramT += dt; follow(Math.max(0.1, this.obGap), this.obV, 1.6); if (this.obV < 0.4 && this.obGap < 9 && v.v < 1.2 && !v.red) this.bypass(v, this.obLat, dt); } }
    let jn = v.seg.conn || v.s - v.entry < v.len + 6 || v.old !== null; if (!jn) { let e = this.exitOf(v, -1) - v.s; for (let q = 0; q < v.plan.length && e < 6 + v.v * 1.5; q++) { const c = v.plan[q]; if (c.conn) { jn = !c.zones.length || this.holds(v, c); break; } e += c.len; } }
    if (jn && !(v.push > 0)) { const o = this.touch(v, 3 + v.v * 1.2 + (v.v * v.v) / 5); if (o && o !== lead && !(o.why === 'body:' + v.id && v.id < o.id && v.still > 1)) { follow(Math.max(0.1, this.tGap), Math.max(0, o.v * Math.cos(wrap(o.h - v.h))), 0.8, 0.4); v.yielded = true; v.why = 'body:' + o.id; } }
    // changing lanes: both lanes count until the body is across
    if (v.old) for (const o of v.old.veh) { if (o === v || o.s <= v.s) continue; const gp = o.s - o.len - v.s; if (gp > -1 && gp < look) follow(Math.max(0.1, gp), o.v, 1); }
    if (!v.seg.conn) for (const o of v.seg.leaving) { if (o === v || o.s <= v.s) continue; const gp = o.s - o.len - v.s; if (gp > -1 && gp < look) follow(Math.max(0.1, gp), o.v, 1); }
    // the next lane: whoever there leans over so far that I would pass with less than a hand's breadth stays ahead of me
    if (!v.seg.conn && !v.old) for (const k of [v.seg.lane - 1, v.seg.lane + 1]) if (this.net.hasLane(v.seg.edge, v.seg.dir, k)) { const t = this.net.lane(v.seg.edge, v.seg.dir, k); for (const o of t.veh) { const gp = o.s - o.len - v.s; if (gp < -0.3 || gp > look) continue; if (Math.abs(v.seg.off + v.lat - t.off - o.lat) - (v.wid + o.wid) / 2 < 0.35 && !(v.thruT > 0 && o.id === v.thru)) { follow(Math.max(0.1, gp), o.v, 1.2); if (gp < 3 && v.v < 0.3 && o.v < 0.3 && !v.blocked && !v.yielded) { v.yielded = true; v.why = 'body:' + o.id; } } } }
    if (lead && v.thruT > 0 && this.past(v, lead)) lead = null;
    if (lead) { follow(Math.max(0.1, leadGap), lead.v, v.gap0); const st = lead.route && lead.route.dwell > 0 || lead.parkT > 0; if (st && leadGap < 14) this.overtake(v, lead, leadGap); }
    if (!lead && !ob && acc > 1e8) follow(1e4, v.v, 1);
    if (this.hook.strip && this.strips.size && this.tight(v, stopAt)) acc = Math.min(acc, (1.8 - v.v) * 1.6);
    this.bus(v, dt, stopAt); if (v.goal) this.arrive(v, stopAt); if (v.stopNow) acc = Math.min(acc, -2.2);
    if (v.parkT > 0) { v.parkT -= dt; acc = -3; }
    v.a = Math.max(-7.5, Math.min(a, acc));
    v.cause = v.red ? 'signal' : zebra ? 'zebra' : v.stopNow ? 'stopNow' : v.route?.dwell ? 'bus stop' : v.backT > 7 ? 'backing' : ob && this.obGap < 4 ? (this.obHold ? 'tram beside' : 'obstacle') : v.blocked ? v.why : v.yielded ? v.why : lead && leadGap < 8 ? 'lead' : '';
    v.lead = lead; v.gapL = lead ? leadGap : 1e9; if (v.tramT > 0 && v.v > 1.5) v.tramT = Math.max(0, v.tramT - dt * 3); // patience
    // nose to nose: one of the two backs up a little and lets the other out, as anybody would
    if (v.still > 10 && v.backT <= 0 && !v.red && !v.stopNow && !v.route?.dwell) { const m = /^b(?:ump|ody):(\d+)/.exec(v.why), o = m && this.veh.find((q) => q.id === +m[1]); if (o && o.still > 8 && !o.red && !(o.back > 0) && !(o.backT > 7) && (v.id > o.id || v.still > 20) && o !== lead && (v.seg.conn || o.seg.conn || v.seg !== o.seg) && (o.why.endsWith(':' + v.id) || (o.still > 45 && (v.seg.conn || o.seg.conn))) && this.askBack(v, 4.5, 0)) { this.log.reverse++; this.trace?.(v, o); } v.why = m ? m[0] : v.why; }
    // last resort when nothing else frees a crossing (counted: must stay rare)
    if (v.tramT > 9 && (v.seg.conn || (v.seg.len < 22 && this.obFace)) && ob && this.obHold && this.obGap < 3.5 && v.v < 0.2 && v.backT <= 0 && !v.route?.dwell && this.askBack(v, 5, 0)) { this.log.reverse++; v.tramT = 0; } // pinned by a tram in mid-turn: back out and let it by
    else if (v.still > 60 && v.tramT > 50 && ob && this.obHold && this.obFace && this.obV < 0.1 && this.obGap < 3.5 && !v.route?.dwell && !(v.thruT > 0) && (v.seg.conn || v.seg.len < 22)) { v.thru = -2; v.thruSide = this.obLat > v.lat ? -1 : 1; v.thruT = 14; v.thruAt = this.time; v.push = 10; this.log.squeeze++; } // no room behind either, and the tram stands waiting for me: past its side at a walk
    if (v.push > 0) { v.push -= dt; if (v.v > 2.2) v.a = Math.min(v.a, 0); } else if (v.still > 120 && !(v.thruT > 0) && !v.red && !v.stopNow && !(v.route && v.route.dwell > 0) && v.parkT <= 0 && !zebra && !ob) this.free(v, leadGap);
    if (v.thruT > 0) v.a = Math.min(v.a, (1.4 - v.v) * 2);
    if (v.still > 5 && v.res.length && !v.seg.conn && v.res[0].at > v.dist && v.s < v.seg.stopS + 0.4 && v.res.every((r) => r.at > v.dist)) this.release(v, true); // did not get away: somebody else may go
    if (v.v < 0.25 && v.still === 0) v.from = v.dist;
    if (v.v < 0.25 || (v.still > 2 && Math.abs(v.dist - v.from) < 1.5)) { /* shuffling on the spot is still standing */ v.still += dt; if (v.blocked) v.wait += dt; if (!v.red && !(lead && lead.red) && v.still > v.horn && !v.stopNow && v.parkT <= 0 && !v.route) { v.horn = v.still + 25 + v.rng() * 60; if (v.rng() < 0.3) this.events.push({ t: 'horn', v }); } } else { v.still = 0; v.nud = 0; if (v.v > 2) { v.wait = 0; v.horn = 6 + v.rng() * 30; } }
    if (v.still > 40 && v.blocked && !v.res.length && !v.route && !v.goal && v.rng() < dt * 0.1) this.replan(v);
    v.lcT -= dt; if (v.lcT < 0 && !v.seg.conn && !v.route && !ob) { v.lcT = 0.8 + v.rng(); if (lead && leadGap < 25 && lead.v < v.v0f * v.seg.vmax * 0.62 && !v.red && v.v > 1) this.change(v, lead); }
    // blinkers
    let bl = 0, dd = this.exitOf(v, -1) - v.s; if (v.seg.conn) bl = Math.abs(v.seg.angle) > 35 ? Math.sign(v.seg.angle) : 0; else if (v.plan[0]) { for (let q = 0; q < v.plan.length && dd < 38; q++) { const c = v.plan[q]; if (c.conn && Math.abs(c.angle) > 35) { bl = Math.sign(c.angle); break; } dd += c.len; } }
    if (!bl && Math.abs(v.latT - v.lat) > 0.5) bl = Math.sign(v.latT - v.lat); v.blink = bl;
  }

  private bus(v: SimVeh, dt: number, stopAt: (d: number) => void) {
    const r = v.route; if (!r) return; const st = r.stops[r.next];
    if (r.dwell > 0) { r.dwell -= dt; stopAt(0.1); v.latT = v.seg.e.parkR && v.seg.dir > 0 || v.seg.e.parkL && v.seg.dir < 0 ? 1.7 : 0.35; if (r.dwell <= 0) { v.latT = 0; r.onGo?.(v, r.next); r.next++; } return; }
    if (!st) return; let d = -v.s, ok = false; if (st.i < r.i || (st.i === r.i && !v.seg.conn && st.s < v.s - 3)) { r.next++; return; }
    let i = r.i; let g = v.seg, k = -1; for (;;) { if (!g.conn && i === st.i) { d += Math.max(v.len * 0.6, Math.min(g.len - 0.5, st.s)); ok = true; break; } const ex = this.exitOf(v, k); d += ex; const n = v.plan[++k]; if (!n || d > 70) break; if (n.conn) { /* */ } else { i++; d -= g.conn ? g.toS : 0; } g = n; }
    if (!ok) return; if (d < 26) v.latT = v.seg.e.parkR && v.seg.dir > 0 || v.seg.e.parkL && v.seg.dir < 0 ? 1.7 : 0.35;
    if (d < 60) stopAt(d); if (d < 1.6 && v.v < 0.3) { r.dwell = r.dwellFor * (0.75 + v.rng() * 0.6); r.onStop?.(v, r.next); }
  }
  private arrive(v: SimVeh, stopAt: (d: number) => void) { const G = v.goal!; if (G.done) { stopAt(0.1); v.latT = 0.5; return; } if (G.i === G.edges.length - 1 && !v.seg.conn) { const d = Math.min(v.seg.len - 0.6, Math.max(v.len, G.s)) - v.s; if (d < 20) v.latT = 0.6; stopAt(Math.max(0.1, d)); if (d < 1.2 && v.v < 0.3) G.done = true; } }

  /** the opposite lane is empty for `dist` metres ahead */
  private oncomingFree(v: SimVeh, dist: number): boolean {
    const g = v.seg; if (g.conn || g.lane !== this.net.laneCount(g.edge, g.dir) - 1) return false; const od = -g.dir as 1; const n = this.net.laneCount(g.edge, od); if (!n) return true;
    const o = this.net.lane(g.edge, od, n - 1), my = g.len - v.s; if (my < dist * 0.45) return false;
    for (const w of o.veh) if (w.s > my - dist - w.v * 5 && w.s - w.len < my + 4) return false; for (const w of o.outs) if (w.veh.length) { /* leaving */ } if (dist + 20 > my) return false;
    const c = this.net.R.graph.edgesAt(g.dir > 0 ? g.e.b : g.e.a); void c; return true;
  }
  private bypass(v: SimVeh, lat: number, _dt: number) { // slowly round something that does not move
    if (v.still < 1.6 || v.seg.conn || this.obHold || v.route?.dwell) return; const need = v.wid + 1.5; const left = lat - need, right = lat + need; const off = v.seg.off; const half = v.seg.e.width / 2;
    if (off + right + v.wid / 2 < half - 0.2 && Math.abs(right) < Math.abs(left)) { v.latT = right; v.bypT = 6; this.log.bypass++; } else if (off + left - v.wid / 2 > -half + 0.3 && (off + left > 0.6 || this.oncomingFree(v, 34))) { v.latT = left; v.bypT = 6; this.log.bypass++; }
  }
  private overtake(v: SimVeh, l: SimVeh, gap: number) {
    if (v.seg.conn || l.seg !== v.seg || v.route && v.seg.lane > 0) return; if (this.change(v, l)) return;
    if (v.v < 3 && gap < 10 && v.still > 1 && v.latT > -1 && this.oncomingFree(v, 30 + l.len)) { const need = (l.lat - (l.wid + v.wid) / 2 - 0.7); if (v.seg.off + need - v.wid / 2 > -v.seg.e.width / 2 + 0.3) { v.latT = Math.min(0, need); v.bypT = 7; v.byp = l.id; this.log.bypass++; } }
  }
  private change(v: SimVeh, l: SimVeh): boolean {
    const g = v.seg; if (g.conn || g.leaving.length || v.s - v.len < v.entry + 0.5 || v.old || Math.abs(v.lat - v.latT) > 1 || v.red || v.res.length) return false; const n = this.net.laneCount(g.edge, g.dir); if (n < 2 || g.len - v.s < 22 + v.v) return false;
    for (const k of [g.lane + 1, g.lane - 1]) {
      if (k < 0 || k >= n) continue; const t = this.net.lane(g.edge, g.dir, k), s = (v.s * t.len) / g.len; if (s < v.len + 1 || t.leaving.length || (s < 40 && t.inc.length)) continue; let ok = !g.leaving.length, at = t.veh.length;
      for (let i = 0; i < t.veh.length; i++) { const o = t.veh[i]; if (o.s > s) { if (o.s - o.len - s < 3 + v.v * 0.7 || o.v < l.v + 0.7) { ok = false; break; } } else { if (s - v.len - o.s < 2.5 + Math.max(0, o.v * 1.1 - v.v * 0.4)) ok = false; at = i; break; } }
      if (!ok || Math.abs(this.side(t, s, v.len, v.wid, 12 + v.v * 3)) > 0.35) continue; const i = g.veh.indexOf(v); g.veh.splice(i, 1); t.veh.splice(at, 0, v); const sh = g.off - t.off; v.old = g; v.oldLat = sh; g.leaving.push(v); v.seg = t; v.s = s; v.lat += sh; v.latR += sh; v.latT = 0; v.bSeg.length = v.bExit.length = v.bEntry.length = 0; v.entry = 0; this.replan(v); v.lcT = 6 + v.rng() * 8; this.log.laneChanges++; return true;
    }
    return false;
  }

  /** may v reverse d metres? Whoever stands right behind is asked to make room first. */
  private askBack(v: SimVeh, d: number, depth: number): boolean {
    if (v.back > 0) return true; if (v.stopNow || v.route?.dwell || (v.s - v.entry < 0.8 && !v.bSeg.length)) return false; const why = v.why; let ok = !this.bump(v, -0.6, 0);
    if (!ok) { const id = +v.why.slice(5), f = this.veh.find((q) => q.id === id); ok = depth < 4 && !!f && f.v < 0.3 && this.askBack(f, d + 1, depth + 1); } v.why = why; if (ok) { v.back = d; v.backT = 24; } return ok;
  }
  /** the step back over the start of a link, into the one it came from */
  private unhop(v: SimVeh): boolean {
    const g = v.bSeg[0]; if (!g || v.old) return false; const n = v.seg; let at = 0; while (at < g.veh.length && g.veh[at].s > v.bExit[0]) at++; const i = n.veh.indexOf(v); if (i >= 0) n.veh.splice(i, 1); g.veh.splice(at, 0, v);
    if (!n.conn) { if (v.route) v.route.i--; if (v.goal && !v.goal.done) v.goal.i--; } v.plan.unshift(n); v.seg = g; v.s = v.bExit.shift()!; v.entry = v.bEntry.shift()!; v.bSeg.shift(); return true;
  }
  private move(v: SimVeh, dt: number) {
    if (v.backT > 0) { v.backT -= dt; if (v.back > 0) { const d = Math.min(v.back, 0.9 * dt); if ((v.s - d > v.entry + 0.02 || this.unhop(v)) && !this.bump(v, -d, 0)) { v.s -= d; v.dist -= d; v.back -= d; v.v = 0; this.pose(v); if (v.back <= 0) v.backT = 16; return; } if (v.backT < 16) { v.back = 0; v.backT = 16; } else { v.v = 0; return; } } if (v.backT > 7) { v.v = 0; return; } }
    let v1 = Math.max(0, v.v + v.a * dt), ds = ((v.v + v1) / 2) * dt; let dl = 0; const want = this.between(v, v.latT + this.base(v));
    if (v.bypT > 0 && !v.route) { v.bypT -= dt * (v.v > 1 ? 1 : 0.15); if (v.bypT <= 0) { v.latT = 0; v.byp = 0; } }
    if (Math.abs(v.lat - want) > 1e-3) { const r = Math.min(1.5, v.v * 0.22) * dt, e = want - v.lat; dl = Math.abs(e) <= r ? e : Math.sign(e) * r; if (this.bump(v, 0, dl * 3, 0.8)) dl = 0; /* never into the air beside somebody: 40 cm stay free */ }
    // whatever the plan was: never drive into a body
    if (v.thruT > 0) { v.thruT -= dt * (v.v > 0.1 ? 1 : 0.3); if (v.thruT < 3 && (v.seg.conn || (v.seg.cx && v.seg.len < 22)) && this.time - v.thruAt < 90) v.thruT = v.push = 3; /* once begun, all the way out of the crossing */ const o = this.veh.find((q) => q.id === v.thru); if (!o) { if (v.thru !== -2) v.thruT = 0; else if ((v.lat - v.latT) * v.thruSide < 1 && !this.bump(v, ds, v.thruSide * ds * 0.4)) dl = v.thruSide * ds * 0.4; } else { if (v.thruT <= 0 && overlap(v, o) > 0) v.thruT = v.push = 3; /* never left standing inside him */ const la = (o.x - v.x) * Math.cos(v.h) + (o.z - v.z) * Math.sin(v.h), e = v.lat - v.latT, t = la > 0 ? -1 : 1; if (Math.abs(la) < 2.2 && e * t < 1.2 && !this.bump(v, ds, t * ds * 0.4)) dl = t * ds * 0.4; /* leaning away from him */ } }
    if (ds > 0 && this.bump(v, ds, dl)) { if (v.push > 0 && v.thruT <= 0) { const o = this.holder(v); if (o && o !== v.lead && o.still > 8 && !o.red && !(o.thruT > 0)) { v.thru = o.id; v.thruT = 14; v.thruAt = this.time; } } const e = v.lat - v.latT; if (dl && !this.bump(v, ds, 0)) dl = 0; else if (v.still > 2 && v.nud >= 0 && e < 1.3 && !this.bump(v, ds, ds * 0.45)) { v.nud = 1; dl = ds * 0.45; this.log.nudge++; } else if (v.still > 2 && v.nud <= 0 && e > -1.3 && !this.bump(v, ds, -ds * 0.45)) { v.nud = -1; dl = -ds * 0.45; this.log.nudge++; } else { if (v.v > 1.5) this.log.hardStop++; v1 = 0; ds = 0; dl = 0; } }
    v.v = v1; v.s += ds; v.dist += ds; v.lat += dl;
    v.latR += (v.lat - v.latR) * Math.min(1, ds / Math.max(1.2, v.wb * 0.7));
    let hop = false;
    for (let guard = 0; guard < 4; guard++) {
      const ex = this.exitOf(v, -1); if (v.s < ex) break; const n = v.plan[0]; if (!n) { v.s = ex; v.v = 0; if (v.route) v.route.onEnd?.(v); else if (!v.goal) v.off = true; break; }
      const over = v.s - ex, g = v.seg, i = g.veh.indexOf(v); if (i >= 0) g.veh.splice(i, 1);
      v.bSeg.unshift(g); v.bExit.unshift(ex); v.bEntry.unshift(v.entry); if (v.bSeg.length > 7) { v.bSeg.pop(); v.bExit.pop(); v.bEntry.pop(); }
      v.entry = n.conn ? 0 : g.conn ? g.toS : 0; v.seg = n; v.s = v.entry + over; v.plan.shift(); if (!g.conn && v.old) this.leaveOld(v); if (n.conn && n.zones.length && !this.holds(v, n)) this.reserve(v, n, -over); /* however it got in: a body in the crossing is known to everybody */
      if (!n.conn) { if (v.route) v.route.i++; if (v.goal && !v.goal.done) v.goal.i++; }
      let at = 0; while (at < n.veh.length && n.veh[at].s > v.s) at++; n.veh.splice(at, 0, v); hop = true;
    }
    if (hop) this.extend(v); else { const l = v.seg.veh, i = l.indexOf(v); if (i > 0 && l[i - 1].s < v.s) { l[i] = l[i - 1]; l[i - 1] = v; } }
    if (ds > 0) this.pose(v);
  }
  private strips = new Map<Seg, Float32Array | null>();
  /** parked cars have come or gone: look again */
  parkedChanged() { this.strips.clear(); }
  private pLo = 0; private pHi = 0;
  /** a parked car sticks out so far that I am not past its side yet: slowly, and if somebody beside me is in the way, wait before it */
  private tight(v: SimVeh, stopAt: (d: number) => void): boolean {
    let g = v.seg, k = -1, base = -v.s; const w = v.wid / 2 + 0.03;
    for (let x = 0.5; x < 14; x += 1.5) {
      for (;;) { const ex = this.exitOf(v, k); if (base + ex >= x) break; const n = v.plan[k + 1]; if (!n) return false; base += ex - (n.conn ? 0 : g.conn ? g.toS : 0); g = n; k++; }
      const m = this.strips.get(g); if (!m) continue; const n = m.length / 2 - 1, i = Math.max(0, Math.min(n, Math.round(((x - base) / g.len) * n))) * 2, a = m[i] + w - v.lat, b = v.lat - (m[i + 1] - w); if (m[i + 1] - m[i] < 2 * w) continue; const def = Math.max(a, b);
      if (def > 0.02 && x < def / 0.2 + 1.5) { if (this.bump(v, 0, a > b ? 0.1 : -0.1, 0.8) && v.still < 45) stopAt(Math.max(0.1, x - 1)); return true; }
    }
    return false;
  }
  private narrow(g: Seg, s: number, ahead: number) { let m = this.strips.get(g); if (m === undefined) this.strips.set(g, (m = this.hook.strip!(g))); if (!m) return; const n = m.length / 2 - 1, i = Math.max(0, Math.min(n, Math.round((s / g.len) * n))) * 2, r = LEAN * ahead; this.pLo = Math.max(this.pLo, m[i] - r); this.pHi = Math.min(this.pHi, m[i + 1] + r); }
  /** keeps the body out of the parked cars on either side: where the front is, where the tail still is, and what comes next */
  private between(v: SimVeh, want: number): number {
    if (!this.hook.strip) return want; this.pLo = -FREE; this.pHi = FREE; const g = v.seg; this.narrow(g, v.s, 0); this.narrow(g, Math.min(g.len, v.s + 3), 0); const back = v.s - v.entry - v.len; if (back >= 0) this.narrow(g, v.s - v.len, 0); else if (v.bSeg[0]) this.narrow(v.bSeg[0], v.bExit[0] + back, 0);
    let d = this.exitOf(v, -1) - v.s, f = g; for (let k = 0; k < 3 && d < 30; k++) { const n = v.plan[k]; if (!n) break; const en = !n.conn && f.conn ? f.toS : 0; this.narrow(n, en, Math.max(0, d - 3)); d += n.len - en; f = n; }
    return this.pLo <= -FREE + 9 && this.pHi >= FREE - 9 ? want : keepIn(this.pLo, this.pHi, v.wid, want, 0.2);
  }
  private sideMemo = new Map<Seg, Float32Array | null>();
  /** standing shift to keep clear of the rails beside the lane */
  private base(v: SimVeh): number { let g = v.seg, s = v.s; if (g.conn) { if (s < g.len * 0.5) { s = g.fromS; g = g.from!; } else { s = g.toS; g = g.to!; } } let m = this.sideMemo.get(g); if (m === undefined) { const a = this.hook.side?.(g) ?? null, b = this.net.apart(g); const [lo, hi] = this.net.play(g); m = a || b ? (a ?? b)!.map((_, i) => Math.max(lo, Math.min(hi, (a?.[i] ?? 0) + (b?.[i] ?? 0)))) : null; this.sideMemo.set(g, m); } return m ? m[Math.min(m.length - 1, Math.max(0, Math.round(s / 3)))] : 0; }
  private close: SimVeh[] = []; private bumpA = { x: 0, z: 0, h: 0, len: 0, wid: 0 };
  /** would this step push my body into (or deeper into) another one? */
  private bump(v: SimVeh, ds: number, dl: number, air = 0): boolean {
    const l0 = this.close; l0.length = 0; const cx = Math.floor(v.x / 8), cz = Math.floor(v.z / 8), R = v.len > 7 ? 2 : 1;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const l = this.bgrid.get((cx + i) * 65536 + cz + j); if (l) for (const o of l) { if (o === v || o.dead || (v.thruT > 0 && this.past(v, o)) || l0.includes(o) || this.overhead(v, o)) continue; const dx = o.x - v.x, dz = o.z - v.z, m = (v.len + o.len) / 2 + 1; if (dx * dx + dz * dz < m * m) l0.push(o); } }
    if (!l0.length) return false; const A = this.bumpA, s0 = v.s, a0 = v.lat, r0 = v.latR, x = v.x, z = v.z, h = v.h; A.len = v.len + (v.still > 3 ? 0.04 : 0.2); A.wid = v.wid + (air || (v.still > 3 ? 0.02 : 0.12));
    v.s += ds; v.lat += dl; v.latR += (v.lat - v.latR) * Math.min(1, ds / Math.max(1.2, v.wb * 0.7)); this.pose(v); const nx = v.x, nz = v.z, nh = v.h; v.s = s0; v.lat = a0; v.latR = r0; v.x = x; v.z = z; v.h = h;
    for (const o of l0) { A.x = nx; A.z = nz; A.h = nh; const q = overlap(A, o); if (q <= 0) continue; A.x = x; A.z = z; A.h = h; if (q > overlap(A, o) + 1e-5) { v.why = 'bump:' + o.id; return true; } }
    return false;
  }
}
