// Puts the simulation into the game: which cars are where, when they appear, how they look, what they see.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { RoadsApi } from '@/systems/roads/api';
import type { Vehicle, VehiclesApi, VehicleTypeInfo } from '@/systems/vehicles/api';
import type { SignalsApi } from '@/systems/infra/api';
import type { GazetteerApi } from '@/systems/gazetteer/api';
import type { PlayerApi } from '@/systems/player/api';
import { mulberry32 } from '@/shared/rng';
import { ParkedGrid, TILE } from './parked';
import { LaneNet, segAt, type P, type Seg } from './lanes';
import { TrafficSim, type BusRoute, type Obst, type SimVeh } from './sim';
import type { MissionCar, TrafficApi, TrafficVehicle } from './api';

const D2R = Math.PI / 180, CAP = 250;
/** moving vehicles per lane-kilometre at a density of 1 */
const PER_KM: Record<string, number> = { trunk: 14, primary: 13, secondary: 11, link: 5, tertiary: 7, unclassified: 4, residential: 2.4, living_street: 0.4 };
/** share of the daily peak by hour */
const HOURS = [0.2, 0.13, 0.1, 0.08, 0.1, 0.2, 0.42, 0.75, 1, 0.98, 0.86, 0.82, 0.84, 0.84, 0.84, 0.88, 0.96, 1.05, 1.05, 0.95, 0.82, 0.66, 0.5, 0.33];
export interface Tag { veh: Vehicle | null; seed: number; keep: boolean; route?: { number: string; destination: string }; taxi?: boolean; y0: boolean; bus: boolean; mission?: boolean; borrowed?: boolean }
const p: P = { x: 0, z: 0, tx: 1, tz: 0 };
const OUT: { -readonly [K in keyof TrafficVehicle]: TrafficVehicle[K] } = { id: 0, x: 0, z: 0, heading: 0, speed: 0, length: 4, width: 1.8, kind: 'car', vehicle: null };

export class TrafficCore implements TrafficApi {
  sim: TrafficSim; net: LaneNet; density = 1; ms = 0; msMax = 0; want = 0; /** time-lapse while the player skips along on a ride */ warp = 1; /** soak test: seconds the simulation runs ahead of the game clock */ ahead = 0;
  /** transit adds the trams' bodies and the stretch of rail they are about to sweep */
  sources: ((push: (o: Obst) => void) => void)[] = [];
  /** further moving things for near() / clearToCross() */
  others: ((visit: (v: TrafficVehicle) => void) => void)[] = [];
  private rng = mulberry32(48794); private aspects = new Map<number, 'go' | 'yellow' | 'stop'>(); private aStep = -1; private zebra = new Map<number, number>(); private clears = new Set<{ x: number; z: number; r: number }>(); private manual = new Set<{ x: number; z: number; r: number; vx?: number; vz?: number }>();
  private cand: { i: number; d: 1 | -1; k: number; w: number; x: number; z: number }[] = []; private tot = 0; private lanekm = 0; private cx = 1e9; private cz = 1e9; private filled = false; private fru = new THREE.Frustum(); private mat = new THREE.Matrix4(); private v3 = new THREE.Vector3(); private ray = new THREE.Vector3(); private t = 0; private lastFocus = new THREE.Vector3(1e9, 0, 0);
  private sigGrid = new Map<number, SignalsApi['approaches']>(); private hornT = 0; private flow = 6; /** why cars were taken away (debug) */ gone: Record<string, number> = {}; private ease = 1; /** how often the emergency measures against jams were used: stuck cars taken away out of sight, seconds with fewer cars let in */ jamLog = { removedStuck: 0, thinning: 0 }; private obs: Obst[] = []; private mine = new Set<Vehicle>();
  constructor(readonly ctx: GameContext, readonly R: RoadsApi, readonly V: VehiclesApi, cross: ArrayLike<number>, trams: { pts: ArrayLike<number> }[] = []) {
    this.net = new LaneNet(R, cross, trams);
    this.sim = new TrafficSim(this.net, { ease: (i, d) => this.easeOf(i, d), signalOf: (g) => this.signalOf(g), aspect: (id) => this.aspect(id), aspectAt: (id, t) => this.lamp(id, t), cycle: (id) => (id < 0 ? 0 : (this.ctx.use<any>('signals')?.cycleOf?.(id) ?? 0)), strip: (g) => this.parked?.strip(g) ?? null, deck: (e) => { if (!e.ys) return 0; let d = this.decks.get(e.id); if (d === undefined) { d = 0; const n = e.ys.length; for (let i = 0; i < n; i++) d += e.ys[i] - this.ctx.terrain.heightAt(e.pts[i * 2], e.pts[i * 2 + 1]); this.decks.set(e.id, (d /= n)); } return d; }, crossing: (w0, t) => { const w = this.zebraOf(w0); return t - (this.zebra.get(w) ?? -9) < 1.2 || this.onLit(w0, t); }, avoid: (i) => { for (const c of this.clears) { const e = R.graph.edge(i), m = (e.pts.length >> 2) * 2; if (Math.hypot(e.pts[m] - c.x, e.pts[m + 1] - c.z) < c.r) return true; } return false; } });
    this.sim.time = ctx.elapsed; ctx.busy.track(this.openParked().catch((e) => console.warn('[traffic] parked cars', e)), 'traffic:parked');
  }

  // ───────────────────────────────────────── cars at the kerb
  parked: ParkedGrid | null = null; private decks = new Map<number, number>(); private parkedIndex: { tiles: Record<string, number> } | null = null; private parkedSeen = new Set<string>();
  private async openParked() {
    const { fetchJson } = await import('@/core/net'); // lazy: this file also runs in node (checks)
    const I = await fetchJson<{ types: string[]; tiles: Record<string, number> }>('data/vehicles/parked/index.json'); if (!I) return; const D: Record<string, [number, number]> = {}; for (const t of I.types) { const c = this.V.catalog[t]; D[t] = c ? [c.length / 2, c.width / 2] : [2.15, 0.87]; }
    this.parked = new ParkedGrid(I.types, D); this.parkedIndex = I; await this.readParked();
  }
  /** every tile within the traffic's reach, once */
  private async readParked() {
    const I = this.parkedIndex, P = this.parked, f = this.ctx.focus, R = 720; if (!I || !P) return; const L = this.ctx.use<{ cleared?(s: string, x: number, z: number): boolean }>('landmarks'); const jobs: Promise<void>[] = []; const { fetchBin } = await import('@/core/net');
    for (let cx = Math.floor((f.x - R) / TILE); cx <= Math.floor((f.x + R) / TILE); cx++) for (let cz = Math.floor((f.z - R) / TILE); cz <= Math.floor((f.z + R) / TILE); cz++) { const k = cx + '_' + cz; if (!I.tiles[k] || this.parkedSeen.has(k)) continue; this.parkedSeen.add(k); jobs.push(fetchBin(`data/vehicles/parked/${k}.bin`).then((b) => { if (b) P.add(cx, cz, b, L?.cleared ? (x, z) => L.cleared!('vehicles', x, z) : undefined); })); }
    if (jobs.length) { await Promise.all(jobs); this.sim.parkedChanged(); }
  }

  // ───────────────────────────────────────── lights
  private signalOf(g: Seg): { id: number; s: number } | null {
    if (g.conn) return null; const S = this.ctx.use<SignalsApi>('signals');
    if (S?.approaches?.length) {
      if (!this.sigGrid.size) for (const a of S.approaches) { const k = Math.floor(a.x / 64) * 65536 + Math.floor(a.z / 64), l = this.sigGrid.get(k); if (l) l.push(a); else this.sigGrid.set(k, [a]); }
      let best: { id: number; s: number } | null = null, bd = 9 + g.e.width / 2; const n = g.pts.length; const cells = new Set<number>(); for (let q = 0; q < n; q += 2) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cells.add((Math.floor(g.pts[q] / 64) + i) * 65536 + Math.floor(g.pts[q + 1] / 64) + j);
      for (const c of cells) for (const a of this.sigGrid.get(c) ?? []) {
        for (let q = 2; q < n; q += 2) { const x0 = g.pts[q - 2], z0 = g.pts[q - 1], dx = g.pts[q] - x0, dz = g.pts[q + 1] - z0, l = Math.hypot(dx, dz) || 1e-3; let t = ((a.x - x0) * dx + (a.z - z0) * dz) / l; if (t < (q === 2 ? -1 : 0) || t > l + (q === n - 2 ? 7 : 0)) continue; const h = (Math.atan2(dx, -dz) / D2R + 360) % 360, dh = Math.abs(((a.heading - h + 540) % 360) - 180); if (dh > 38) continue; const la = Math.abs((-(a.x - x0) * dz + (a.z - z0) * dx) / l); if (la < bd) { bd = la; t = Math.min(l, Math.max(0, t)); best = { id: a.id, s: Math.max(0.5, g.cum[q / 2 - 1] + t - 0.8) }; } }
      }
      return best; // only lamps that stand in the street count: a light nobody can see is no light
    }
    const q = this.R.graph.signalAt(g.edge, g.dir); return q && g.len > 4 ? { id: -(q.junction * 2 + q.phase) - 1, s: g.len } : null;
  }
  private aspect(id: number): 'go' | 'yellow' | 'stop' {
    if (this.aStep !== this.sim.stamp) { this.aStep = this.sim.stamp; this.aspects.clear(); } let a = this.aspects.get(id); if (a) return a; a = this.lamp(id, this.sim.time); this.aspects.set(id, a); return a;
  }
  /** a light at any moment of its cycle */
  private lamp(id: number, t: number): 'go' | 'yellow' | 'stop' { let s: string;
    if (id < 0) { const k = -id - 1; s = this.R.graph.signalState(k >> 1, (k & 1) as 0 | 1, t); } else s = this.ctx.use<SignalsApi>('signals')!.state(id, t - this.ctx.elapsed);
    return s === 'green' || s === 'greenflash' ? 'go' : s === 'yellow' ? 'yellow' : 'stop';
  }

  // ───────────────────────────────────────── how many, where
  private hour() { const h = this.ctx.time.hours, i = Math.floor(h) % 24, f = h - Math.floor(h); return HOURS[i] * (1 - f) + HOURS[(i + 1) % 24] * f; }
  private radius() { return Math.min(620, 470 + Math.max(0, this.ctx.focus.y - this.ctx.terrain.heightAt(this.ctx.focus.x, this.ctx.focus.z)) * 0.8); }
  /** approaches whose mouth lets out less than the street would bring: fewer drivers choose them. By place, not by id: [x, z of the middle, heading x, z, share] */
  private static EASE = [[-271, 2035, 1, 0.1, 0.15]] as const; // Panteleimonivska towards the station: two lanes into one, across the tram's turn
  private easeOf(i: number, d: 1 | -1): number {
    const e = this.R.graph.edge(i), p = e.pts, n = p.length, x = (p[0] + p[n - 2]) / 2, z = (p[1] + p[n - 1]) / 2;
    for (const q of TrafficCore.EASE) if (Math.abs(x - q[0]) < 20 && Math.abs(z - q[1]) < 12 && ((p[n - 2] - p[0]) * q[2] + (p[n - 1] - p[1]) * q[3]) * d > 0) return q[4];
    return 1;
  }
  private candidates() {
    void this.readParked().catch(() => { /* a missing tile is no reason to stop */ });
    const f = this.ctx.focus, R = this.radius(); this.cx = f.x; this.cz = f.z; this.cand.length = 0; this.tot = 0; this.lanekm = 0; const gaz = this.ctx.use<GazetteerApi>('gazetteer'); const h = this.ctx.time.hours, eve = h > 17 && h < 24; const kind = gaz?.districtAt?.(f.x, f.z)?.kind as string | undefined; const resort = eve && kind && /resort|arcad|beach/.test(kind) ? 1.35 : 1;
    for (const i of this.R.graph.edgesIn(f.x, f.z, R)) {
      const e = this.R.graph.edge(i); if (!this.net.usable(e) || e.length < 9) continue; const m = (e.pts.length >> 2) * 2, x = e.pts[m], z = e.pts[m + 1], d = Math.hypot(x - f.x, z - f.z); if (d > R) continue; if ((PER_KM[e.cls] ?? 1) < 5 && d > 430) continue; const inside = this.net.complex(e.a)?.edges.has(i);
      for (const dir of [1, -1] as const) { const n = this.net.laneCount(i, dir); if (!n || this.net.deadEnd(i, dir)) continue; for (let k = 0; k < n; k++) { const w = ((PER_KM[e.cls] ?? 1) * e.length) / 1000 * (k ? 0.8 : 1) * resort * this.easeOf(i, dir); this.lanekm += w; if (inside || e.length < 48) continue; /* not on a short link: somebody may be turning through it already */ this.tot += w; this.cand.push({ i, d: dir, k, w, x, z }); } }
    }
  }
  private visible(x: number, z: number, maxD: number): boolean {
    const c = this.ctx.camera.position, y = this.ctx.terrain.heightAt(x, z) + 1, d = Math.hypot(x - c.x, z - c.z, y - c.y); if (d > maxD) return false; if (d < 45) return true; this.v3.set(x, y, z); this.fru.planes.length; const s = new THREE.Sphere(this.v3, 6); if (!this.fru.intersectsSphere(s)) return d < 60;
    this.ray.copy(this.v3).sub(c).normalize(); try { const h = this.ctx.collision.raycast(c, this.ray, d - 4); if (h && h.distance < d - 6) return false; } catch { /* stub */ } return true;
  }
  private kindAt(x: number, z: number): string { return (this.ctx.use<GazetteerApi>('gazetteer')?.districtAt?.(x, z)?.kind as string) ?? 'default'; }
  dims(t: VehicleTypeInfo) { return { len: t.length, wid: t.width, wb: Math.max(0.8, t.wheelbase), fo: Math.max(0.2, t.length / 2 + t.frontAxleZ) }; }
  private spawnOne(fill: boolean): boolean {
    if (!this.cand.length) return false; let r = this.rng() * this.tot, j = 0; for (; j < this.cand.length - 1; j++) { r -= this.cand[j].w; if (r <= 0) break; } const c = this.cand[j]; const e = this.R.graph.edge(c.i); for (const q of this.clears) if (Math.hypot(c.x - q.x, c.z - q.z) < q.r + 20) return false;
    const big = (PER_KM[e.cls] ?? 1) >= 8, rng = this.rng, kind = this.kindAt(c.x, c.z); const id = this.V.pick(kind, rng, (t) => t.traffic && !t.rail && (t.cls === 'car' || t.cls === 'van' || t.cls === 'service' || (t.cls === 'truck' && big))); const t = this.V.catalog[id]; if (!t) return false;
    const g = this.net.lane(c.i, c.d, c.k), s = t.length + rng() * Math.max(0, Math.min(g.len, g.stopS) - t.length - 14); if (s > g.len) return false; segAt(g, s, p); if (Math.hypot(p.x - this.ctx.focus.x, p.z - this.ctx.focus.z) > this.radius() + 10) return false; /* the far end of a long street */ if (!fill && this.visible(p.x, p.z, 455 * this.ctx.settings.viewScale)) return false; if (this.blocked(p.x, p.z, t.length)) return false;
    const seed = (rng() * 0x7fffffff) | 0; const v = this.sim.add(id, this.dims(t), g, s, seed, t.cls === 'truck' ? 'heavy' : 'car'); if (!v) return false; v.tag = { veh: null, seed, keep: false, y0: false, bus: false, taxi: /lanos|saloon|zhiguli_lux|hybrid$/.test(id) && rng() < (id === 'lanos' ? 0.24 : 0.07) } satisfies Tag; return true;
  }
  private blocked(x: number, z: number, len: number) { for (const o of this.obs) if (!o.soon && Math.hypot(o.x - x, o.z - z) < o.r + len) return true; return false; }

  // ───────────────────────────────────────── what drivers see besides each other
  private ob(x: number, z: number, r: number, vx = 0, vz = 0, hold = false): Obst { return { x, z, r, vx, vz, soon: false, tx: 0, tz: 0, hold }; }
  private collect() {
    const L = this.obs; L.length = 0; const P = this.ctx.player as PlayerApi;
    if (!this.ctx.debug.freeCam && P.mode === 'foot' && !P.mounted) L.push(this.ob(P.position.x, P.position.z, 0.45, P.velocity.x, P.velocity.z));
    for (const o of this.manual) L.push(this.ob(o.x, o.z, o.r, o.vx, o.vz));
    for (const v of this.V.live) { if (this.mine.has(v) || v.info.rail) continue; const h = v.heading * D2R, s = Math.sin(h), c = -Math.cos(h), r = v.info.width / 2, n = Math.max(1, Math.ceil(v.info.length / (r * 1.7))); for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : (i / (n - 1) - 0.5) * (v.info.length - 2 * r); L.push(this.ob(v.object.position.x + s * o, v.object.position.z + c * o, r, s * v.speed, c * v.speed)); } }
    for (const f of this.sources) f((o) => L.push(o)); this.sim.setObstacles(L);
  }

  /** one step of the page soak: like a frame, but everything that is mine runs on simulated time (people and the player stay on real time) */
  soakStep(dt: number, n: number) { this.ahead += dt; if (n % 3 === 0) this.collect(); if (n % 8 === 0) this.populate(); this.sim.step(dt); }
  // ───────────────────────────────────────── frame
  update(dt: number) {
    const t0 = performance.now(), ctx = this.ctx, f = ctx.focus; if (dt <= 0) return;
    if (this.lastFocus.distanceTo(f) > 220) { this.filled = false; this.t = 0; } this.lastFocus.copy(f); this.mat.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); this.fru.setFromProjectionMatrix(this.mat);
    this.collect(); this.t -= dt;
    if (this.t <= 0) { this.t = 0.25; if (Math.hypot(f.x - this.cx, f.z - this.cz) > 60 || !this.cand.length || !this.filled) this.candidates(); this.populate(); }
    const now = ctx.elapsed + this.ahead; if (Math.abs(this.sim.time - now) > 0.5) this.sim.time = now - dt; const n = dt > 0.055 ? 2 : 1; for (let i = 0; i < n * this.warp; i++) this.sim.step(dt / n); this.sim.time = now;
    this.draw(); for (const e of this.sim.events) this.honk(e.v); this.sim.events.length = 0; this.hornT -= dt;
    const ms = performance.now() - t0; this.ms += (ms - this.ms) * 0.05; this.msMax = Math.max(this.msMax * 0.995, ms);
  }
  /** an ordinary queue: somebody ahead waits at a red light, lets people on, or the car itself has only just stopped behind a moving one */
  private queued(v: SimVeh): boolean { let o: SimVeh | null = v; for (let i = 0; o && i < 14; i++) { if (o.red || o.stopNow || o.why === 'inner red' || o.route?.dwell) return true; o = o.lead; if (o && o.still < 6) return true; } return false; }
  private populate() {
    const f = this.ctx.focus, R = this.radius(), S = this.sim, view = 455 * this.ctx.settings.viewScale; const cap = CAP * Math.min(1.2, Math.max(0.3, this.ctx.settings.density)); this.want = Math.min(cap, this.lanekm * this.hour() * this.density * Math.max(0.35, this.ctx.settings.density));
    // inflow follows what the crossings really let through: below 21 km/h on average fewer cars are sent in, above it the street fills up again
    let sum = 0, cnt = 0; for (const v of S.veh) if (v.parkT <= 0 && !v.route?.dwell) { sum += v.v; cnt++; } if (cnt > 15) { this.flow += (sum / cnt - this.flow) * 0.02; this.ease = Math.max(0.45, Math.min(1, this.ease + (this.flow / 5.8 - 1) * 0.02)); } this.want *= this.ease; if (this.ease < 0.95) this.jamLog.thinning += 0.25; const patience = 90;
    let n = 0, cars = 0; for (const v of S.veh) { const T = v.tag as Tag; if (!T.keep && !T.bus) cars++; } for (const v of [...S.veh]) { const T = v.tag as Tag; if (T.keep) continue; const d = Math.hypot(v.x - f.x, v.z - f.z); if (d > R + 120 || v.off || (v.still > patience && (v.still > 180 || !this.queued(v)) && !this.visible(v.x, v.z, view) && (this.jamLog.removedStuck++, true)) || (((cars > this.want * 1.12 + 6 && !T.bus) || d > R + 30) && d > 90 && !this.visible(v.x, v.z, view))) { const w = T.bus ? 'bus' : v.off ? 'off' : d > R + 30 ? 'far' : v.still > patience ? 'stuck' : 'many'; this.gone[w] = (this.gone[w] ?? 0) + 1; if (!T.bus) cars--; this.drop(v); } else if (!T.bus) n++; }
    if (!this.filled) { this.filled = true; for (let i = 0; i < this.want * 5 && n < this.want; i++) if (this.spawnOne(true)) n++; for (let i = 0; i < 240; i++) S.step(1 / 20); return; }
    let tries = Math.min(10, Math.ceil((this.want - n) * 0.5)); while (tries-- > 0) if (this.spawnOne(false)) n++;
  }
  drop(v: SimVeh) { const T = v.tag as Tag; if (T?.veh) { this.mine.delete(T.veh); T.veh.dispose(); T.veh = null; } this.sim.remove(v); }
  private draw() {
    const c = this.ctx.camera.position, vs = this.ctx.settings.viewScale; let made = 0;
    for (const v of this.sim.veh) {
      const T = v.tag as Tag | null; if (!T) continue; const d = Math.hypot(v.x - c.x, v.z - c.z); v.near = d < 120;
      if (!T.veh) { if (d > 480 * vs || made > 5 && this.filled && d > 60) continue; made++; try { T.veh = this.V.spawn(v.type, { x: v.x, z: v.z, heading: v.h / D2R, y: this.yOf(v) ?? this.R.groundHeight(v.x, v.z), ai: true, seed: T.seed, taxi: T.taxi, route: T.route }); this.mine.add(T.veh); T.y0 = true; } catch (e) { console.error('[traffic]', e); this.sim.remove(v); return; } }
      else if (d > 540 * vs && !T.keep) { this.mine.delete(T.veh); T.veh.dispose(); T.veh = null; continue; }
      const q = T.veh; q.place(v.x, v.z, v.h / D2R, v.v, this.yOf(v)); const L = q.lights; L.left = v.blink < 0; L.right = v.blink > 0; L.hazard = v.parkT > 0 && !T.bus;
    }
  }
  /** deck height on bridges and ramps; undefined = the ground is the only surface */
  private yOf(v: SimVeh): number | undefined {
    const e = v.seg.e; let ys = e.ys, g: Seg | null = v.seg; if (g.conn) { if (g.from!.e.ys) { g = g.from!; ys = g.e.ys; } else if (g.to!.e.ys) { g = g.to!; ys = g.e.ys; } } if (!ys) return undefined;
    const P = g!.e.pts; let bd = 1e9, y = NaN; for (let k = 1; k < ys.length; k++) { const x0 = P[k * 2 - 2], z0 = P[k * 2 - 1], dx = P[k * 2] - x0, dz = P[k * 2 + 1] - z0, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((v.x - x0) * dx + (v.z - z0) * dz) / l2)), d = (x0 + dx * t - v.x) ** 2 + (z0 + dz * t - v.z) ** 2; if (d < bd) { bd = d; y = ys[k - 1] * (1 - t) + ys[k] * t; } }
    if (!Number.isFinite(y)) return undefined; const h = this.ctx.collision.groundAt(v.x, v.z, y + 0.9, 0.6); return Math.abs(h - y) < 2.5 ? h : y + 0.05; // the deck that is really there
  }
  private honk(v: SimVeh) { const T = v.tag as Tag | null; if (!T?.veh || this.hornT > 0 || !v.near) return; this.hornT = 9; T.veh.horn(true); const q = T.veh; setTimeout(() => { try { q.horn(false); } catch { /* gone */ } }, 240 + (v.id % 5) * 90); this.ctx.bus.emit('traffic:horn', { x: v.x, y: q.object.position.y, z: v.z }); }

  // ───────────────────────────────────────── service
  private each(fn: (v: TrafficVehicle) => void) { for (const v of this.sim.veh) { const T = v.tag as Tag | null; OUT.id = v.id; OUT.x = v.x; OUT.z = v.z; OUT.heading = (v.h / D2R + 360) % 360; OUT.speed = v.v; OUT.length = v.len; OUT.width = v.wid; OUT.kind = T?.bus ? 'bus' : 'car'; OUT.vehicle = T?.veh ?? null; fn(OUT); } for (const f of this.others) f(fn); }
  near(x: number, z: number, r: number, visit: (v: TrafficVehicle) => void) { this.each((v) => { if ((v.x - x) ** 2 + (v.z - z) ** 2 < r * r) visit(v); }); }
  clearToCross(x: number, z: number, seconds = 5) {
    const m = this.claim; if (m.w >= 0 && m.frame === this.ctx.frame) { const w = m.w; m.w = -1; if (!this.isOpen(w)) { this.zebra.set(w, m.before); const c = this.pulse.get(w); if (c) c.last = m.last; return false; } } // asked right after claiming: still on the kerb
    let ok = true; for (const v of this.sim.veh) { if (Math.abs(v.x - x) > 110 || Math.abs(v.z - z) > 110) continue; const s = Math.sin(v.h), c = -Math.cos(v.h), dx = x - v.x, dz = z - v.z, al = dx * s + dz * c - v.len / 2, la = Math.abs(-dx * c + dz * s); if (la > 5.5 || al < -v.len - 0.5) continue; if (v.v < 0.4 && al > 0.4) continue; if (v.yielded && v.a < -0.3) continue; if (al < (v.v + 0.5) * seconds + 1) { ok = false; break; } }
    if (ok) for (const f of this.others) f((v) => { const h = v.heading * D2R, s = Math.sin(h), c = -Math.cos(h), dx = x - v.x, dz = z - v.z, al = dx * s + dz * c - v.length / 2; if (Math.abs(-dx * c + dz * s) < 3 && al > -v.length - 1 && al < v.speed * seconds + 1.5 && (v.speed > 0.3 || al < 0.5)) ok = false; });
    return ok;
  }
  /** The one clock of a zebra without lights, for walkers and drivers alike. Open: people may step off, for 10 s from the first claim. Then shut: nobody new steps off
   *  until the zebra has been empty for 12 s (whoever is on it finishes; 45 s at the most, should somebody never leave). An idle zebra is open. */
  private pulse = new Map<number, { since: number; last: number; shut: number }>(); private claim = { w: -1, before: -9, last: -9, frame: -1 };
  /** A crossing with lights: who turns in on his own green gives way to whoever is really walking there, claimed or not, however far from the player. */
  private lit = new Map<number, { head: number; t: number; on: boolean }>();
  private onLit(w: number, t: number): boolean {
    const S = this.ctx.use<SignalsApi>('signals'); if (!S?.crossingNear || !this.R.walk) return false; const e = this.R.walk.edge(w), p = e.pts, n = p.length, ax = p[0], az = p[1], dx = p[n - 2] - ax, dz = p[n - 1] - az, L = Math.hypot(dx, dz) || 1; let c = this.lit.get(w);
    if (!c) { const a = S.crossingNear(ax + dx / 2, az + dz / 2, 14); this.lit.set(w, (c = { head: a ? a.id : -1, t: -9, on: false })); } if (c.head < 0) return false; if (t - c.t < 0.35 && t >= c.t) return c.on; c.t = t; c.on = false;
    const P = this.ctx.use<{ near(x: number, z: number, r: number): readonly { x: number; z: number }[] }>('people'); if (!P?.near) return false;
    for (const q of P.near(ax + dx / 2, az + dz / 2, L / 2 + 1.5)) { const al = ((q.x - ax) * dx + (q.z - az) * dz) / L, la = Math.abs((q.x - ax) * dz - (q.z - az) * dx) / L; if (la < 2.4 && al > 0.5 && al < L - 0.5) { c.on = true; break; } } return c.on;
  }
  zebraOpen(w0: number): boolean { return this.isOpen(this.zebraOf(w0)); }
  private isOpen(w: number): boolean { const c = this.pulse.get(w), t = this.sim.time; if (!c || c.since > t) return true; if (c.shut < 0) { if (t - c.last <= 3 && t - c.since < 10) return true; c.shut = t; } /* empty, or ten seconds are over: the cars' turn, counted from the last walker's last step */ if (t - c.last > 13.2 || t - c.shut > 45) { this.pulse.delete(w); return true; } return false; }
  /** a zebra is mapped as two walk edges, one to the middle of the road and one from it: both halves are one crossing with one clock */
  private crossGroup: Map<number, number> | null = null;
  zebraOf(w: number): number { let G = this.crossGroup; if (!G) { G = this.crossGroup = new Map(); for (const l of this.net.crossByEdge.values()) for (let i = 1; i < l.length; i += 2) for (let j = 1; j < i; j += 2) if (Math.abs(l[i - 1] - l[j - 1]) < 3) { const a = G.get(l[i]) ?? l[i], b = G.get(l[j]) ?? l[j], m = Math.min(a, b), M = Math.max(a, b); if (m !== M) { G.set(l[i], m); G.set(l[j], m); for (const [k, v] of G) if (v === M) G.set(k, m); G.set(M, m); } } } return G.get(w) ?? w; }
  claimCrossing(w0: number) {
    const w = this.zebraOf(w0), t = this.sim.time; this.isOpen(w); let c = this.pulse.get(w); if (!c || c.since > t) { c = { since: t, last: -9, shut: -1 }; this.pulse.set(w, c); }
    this.claim.w = w; this.claim.before = this.zebra.get(w) ?? -9; this.claim.last = c.last; this.claim.frame = this.ctx.frame; c.last = t; this.zebra.set(w, t);
    if (this.zebra.size > 400) for (const [k, q] of this.zebra) if (t - q > 3) this.zebra.delete(k); if (this.pulse.size > 400) for (const [k, q] of this.pulse) if (t - q.last > 60) this.pulse.delete(k);
  }
  addObstacle(o: { x: number; z: number; r: number }) { this.manual.add(o); return () => { this.manual.delete(o); }; }
  requestClear(x: number, z: number, r: number) { const c = { x, z, r }; this.clears.add(c); for (const v of [...this.sim.veh]) if (!(v.tag as Tag)?.keep && !v.route && Math.hypot(v.x - x, v.z - z) < r + 150 && !this.visible(v.x, v.z, 455)) this.drop(v); return () => { this.clears.delete(c); }; }
  /** nearest usable lane, with the distance along it */
  laneAt(x: number, z: number, heading?: number, max = 60): { g: Seg; s: number; d: number } | null {
    let best: { g: Seg; s: number; d: number } | null = null; for (const i of this.R.graph.edgesIn(x, z, max)) { const e = this.R.graph.edge(i); if (!this.net.usable(e)) continue; for (const d of [1, -1] as const) { if (!this.net.laneCount(i, d)) continue; const g = this.net.lane(i, d, 0); for (let q = 2; q < g.pts.length; q += 2) { const x0 = g.pts[q - 2], z0 = g.pts[q - 1], dx = g.pts[q] - x0, dz = g.pts[q + 1] - z0, l = Math.hypot(dx, dz) || 1e-3, t = Math.max(0, Math.min(l, ((x - x0) * dx + (z - z0) * dz) / l)); let D = Math.hypot(x0 + (dx * t) / l - x, z0 + (dz * t) / l - z); if (heading !== undefined && Math.cos(Math.atan2(dx, -dz) - heading * D2R) < 0) D += 14; if (g.len < 9) D += 8; if (D < (best?.d ?? max)) best = { g, s: g.cum[q / 2 - 1] + t, d: D }; } } } return best;
  }
  spawn(type: string, at: { x: number; z: number }, o: { to?: { x: number; z: number }; seed?: number; taxi?: boolean; onArrive?: () => void; speedFactor?: number; from?: Vehicle } = {}): (MissionCar & { sim: SimVeh; length: number }) | null {
    const t = this.V.catalog[type]; if (!t) return null; const L = this.laneAt(at.x, at.z, o.from?.heading); if (!L) return null; const seed = o.seed ?? 1; let v: SimVeh | null = null; const s0 = Math.min(L.g.len, Math.max(t.length, L.s + t.length / 2)); if (L.g.len < t.length) return null;
    for (const s of [s0, s0 - 9, s0 + 9, s0 - 18, s0 + 18]) if (s >= t.length && s <= L.g.len && (v = this.sim.add(type, this.dims(t), L.g, s, seed))) break; if (!v) return null;
    v.tag = { veh: null, seed, keep: true, y0: false, bus: false, taxi: o.taxi, mission: true } satisfies Tag; if (o.speedFactor) v.v0f *= o.speedFactor; v.v = 0; let length = 0;
    if (o.from) { segAt(L.g, v.s - t.length / 2, p); const la = -(at.x - p.x) * p.tz + (at.z - p.z) * p.tx; v.lat = v.latR = Math.max(-5, Math.min(5, la)); v.latT = 0; this.sim.pose(v); (v.tag as Tag).veh = o.from; this.mine.add(o.from); }
    if (o.to) { const D = this.laneAt(o.to.x, o.to.z, undefined, 160); const ed = D && this.path(L.g, D.g); if (!ed || !D) { (v.tag as Tag).veh = null; if (o.from) this.mine.delete(o.from); this.sim.remove(v); return null; } v.goal = { edges: ed, i: 0, s: D.s, done: false }; for (const q of ed) length += this.R.graph.edge(Math.abs(q) - 1).length; this.sim.replan(v); }
    const self = this, car = v; const m = { sim: car, length, get vehicle() { return (car.tag as Tag).veh!; }, get remaining() { const G = car.goal; if (!G || G.done) return 0; let l = car.seg.conn ? 0 : car.seg.len - car.s; for (let i = G.i + 1; i < G.edges.length; i++) l += self.R.graph.edge(Math.abs(G.edges[i]) - 1).length; return l; }, get arrived() { return !!car.goal?.done; }, stop() { car.stopNow = true; }, go() { car.stopNow = false; }, dispose() { self.drop(car); } };
    if (o.onArrive) { const h = setInterval(() => { if (car.dead) clearInterval(h); else if (car.goal?.done) { clearInterval(h); o.onArrive!(); } }, 200); } this.draw(); return m;
  }
  /** the nearest place to (x, z) a car coming from lane `from` can really drive to: yards and park roads cut off from the streets are passed over */
  reach(from: Seg, x: number, z: number, max = 700): { s: number; edges: number[] } | null {
    const c: { g: Seg; s: number; d: number }[] = []; for (const i of this.R.graph.edgesIn(x, z, max)) { const e = this.R.graph.edge(i); if (!this.net.usable(e) || e.length < 12) continue; for (const d of [1, -1] as const) { if (!this.net.laneCount(i, d)) continue; const g = this.net.lane(i, d, 0); let b = 1e9, at = 0; for (let q = 0; q < g.pts.length; q += 2) { const D = Math.hypot(g.pts[q] - x, g.pts[q + 1] - z); if (D < b) { b = D; at = g.cum[q / 2]; } } c.push({ g, s: Math.max(6, Math.min(g.len - 2, at)), d: b }); } } c.sort((p1, p2) => p1.d - p2.d);
    const prev = new Map<number, number>(); this.path(from, null, prev); const a0 = (from.edge + 1) * from.dir; // everywhere one can drive to from here
    for (const o of c) { let k = (o.g.edge + 1) * o.g.dir; if (k !== a0 && !prev.has(k)) continue; const e = [k]; while (k !== a0) { k = prev.get(k)!; e.push(k); } return { s: o.s, edges: e.reverse() }; }
    return null;
  }
  /** edges from lane a to lane b through the turns that are really allowed (time-weighted A*) */
  path(a: Seg, b: Seg | null, all?: Map<number, number>): number[] | null {
    const G = this.R.graph, code = (g: Seg) => (g.edge + 1) * g.dir, goal = b ? code(b) : 0, gx = b ? b.e.pts[0] : 0, gz = b ? b.e.pts[1] : 0; const cost = new Map<number, number>([[code(a), 0]]), prev = all ?? new Map<number, number>(), heap: [number, number][] = [[0, code(a)]]; const done = new Set<number>(); const SP: Record<string, number> = { trunk: 15, primary: 13.5, secondary: 12, tertiary: 10.5, link: 9, unclassified: 8, residential: 6, living_street: 3 };
    const push = (x: [number, number]) => { heap.push(x); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } }; const pop = () => { const r = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const c = i * 2 + 1; if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (c + 1 < heap.length && heap[c + 1][0] < heap[m][0]) m = c + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
    if (code(a) === goal) return [goal];
    while (heap.length && done.size < (b ? 60000 : 160000)) { const [, c] = pop(); if (done.has(c)) continue; done.add(c); if (c === goal) { const o = [c]; let q = c; while (prev.has(q)) { q = prev.get(q)!; o.push(q); } return o.reverse(); } const i = Math.abs(c) - 1, d = c > 0 ? 1 : -1; const g0 = cost.get(c)!; for (const t of this.net.turns(i, d)) { const e = G.edge(t.edge), n = (t.edge + 1) * t.dir, A = Math.abs(t.angle), k = g0 + e.length / (SP[e.cls] ?? 6) + (A > 125 ? 40 : t.angle < -35 ? 7 : t.angle > 35 ? 3 : 0.6); if (k < (cost.get(n) ?? 1e12)) { cost.set(n, k); prev.set(n, c); push([k + (b ? Math.hypot(e.pts[0] - gx, e.pts[1] - gz) / 15 : 0), n]); } } }
    return null;
  }
  /** a bus on its line; transit keeps the timetable */
  addBus(type: string, route: BusRoute, s: number, tag: Partial<Tag>, seed: number): SimVeh | null {
    const t = this.V.catalog[type], c = route.edges[route.i]; if (!t || !c) return null; const i = Math.abs(c) - 1, d = c > 0 ? 1 : -1; if (!this.net.laneCount(i, d)) return null; const g = this.net.lane(i, d, 0); if (g.len < t.length + 1) return null;
    const v = this.sim.add(type, this.dims(t), g, Math.max(t.length, Math.min(g.len - 0.5, s)), seed, 'bus'); if (!v) return null; v.route = route; v.tag = { veh: null, seed, keep: true, y0: false, bus: true, ...tag } satisfies Tag; this.sim.replan(v); return v;
  }
  seen(x: number, z: number) { return this.visible(x, z, 455 * this.ctx.settings.viewScale); }
  stats() { const jam = { ...this.jamLog, squeeze: this.sim.log.squeeze, hardStop: this.sim.log.hardStop, nudge: this.sim.log.nudge, reverse: this.sim.log.reverse }; let drawn = 0, moving = 0, bus = 0; for (const v of this.sim.veh) { const T = v.tag as Tag; if (T?.veh) drawn++; if (v.v > 0.5) moving++; if (T?.bus) bus++; } return { ...jam, vehicles: this.sim.veh.length, buses: bus, want: Math.round(this.want), drawn, moving, ms: +this.ms.toFixed(2), msMax: +this.msMax.toFixed(2), segs: this.net.segs.length, ...this.sim.log }; }
}
