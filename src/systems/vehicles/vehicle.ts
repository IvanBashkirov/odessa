// A live vehicle: driving model, kinematic path follower, lights, doors, mounting.
import * as THREE from 'three';
import type { DynamicBody, GameContext, InputApi } from '@/core/api';
import type { GroundHook, LightState, PathOpts, SpawnOpts, Vehicle, VehicleControls, VehicleMode, VehicleTypeInfo } from './api';
import type { Fleet, VehicleDraw } from './fleet';
import { LIGHT } from './material';
import { CATALOG, type TypeSpec } from './catalog';
import { surfaceProps, wheelGround, type SurfaceProps } from './ground';
import { odessaPlate, pickColor, sovietPlate } from './util';
import { hash3, mulberry32, rand01 } from '@/shared/rng';

const D2R = Math.PI / 180, G = 9.81;
/** a cab horse waiting in the sun: slow nods, a flicked ear, the tail at the flies. t = seconds, go = 0 standing .. 1 walking */
const NECK = new THREE.Vector3(0, 1.26, -1.59), _h = new THREE.Quaternion(), _he = new THREE.Euler(0, 0, 0, 'YXZ'), _hv = new THREE.Vector3(), _h1 = new THREE.Vector3(1, 1, 1);
const pulse = (t: number, every: number, len: number) => { const q = t % every; return q < len ? Math.sin((q / len) * Math.PI) : 0; };
export function horsePart(n: string, m: THREE.Matrix4, a: THREE.Vector3, t: number, go: number) {
  if (n === 'horseT') { const f = pulse(t + 2, 6.5, 1.2); _h.setFromEuler(_he.set(0.04 + f * 0.12, 0, Math.sin(t * 0.9) * 0.05 + f * Math.sin(t * 9) * 0.45)); m.compose(a, _h, _h1); return; }
  _h.setFromEuler(_he.set(Math.sin(t * 0.55) * 0.035 - pulse(t, 13, 2.6) * 0.17 + go * Math.sin(t * 5) * 0.05, pulse(t + 2, 21, 4) * 0.2 - pulse(t + 9, 29, 5) * 0.17, 0));
  _hv.copy(a); if (n !== 'horseH') { const L = n === 'horseL'; _hv.sub(NECK).applyQuaternion(_h).add(NECK); _h.multiply(_hq.setFromEuler(_he.set(pulse(t + 1, L ? 4.7 : 7.3, 0.35) * 0.5, pulse(t + 3, L ? 7.9 : 5.3, 0.9) * (L ? 0.7 : -0.7), 0))); }
  m.compose(_hv, _h, _h1);
}
const _hq = new THREE.Quaternion();
const _v = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
let nextId = 1;
const SOVIET = new Set(['zhiguli', 'zhiguli_estate', 'zhiguli_lux', 'volga', 'zaporozhets', 'loaf', 'flatbed', 'samara', 'moskvich', 'slavuta', 'gazelle']);

export interface Look { color: string | number; plate: string; plateStyle: number; dirt: number; rust: boolean; seed: number; taxi?: boolean }
/** deterministic look of a car from its seed */
export function lookOf(type: string, seed: number, o: Partial<SpawnOpts> = {}): Look {
  const rng = mulberry32(seed), sp = CATALOG[type];
  const color = o.color ?? pickColor(sp?.colors, rng); const old = SOVIET.has(type);
  const black = old && rng() < 0.14; const plate = o.plate ?? (black ? sovietPlate(rng) : odessaPlate(rng));
  const d = rng(); return { color, plate, plateStyle: black || /ОД$/.test(plate) ? 1 : 0, dirt: o.dirt ?? (old ? 0.12 + d * 0.4 : 0.03 + d * d * 0.4), rust: false, seed, taxi: o.taxi };
}
const _c = new THREE.Color(), _c2 = new THREE.Color();
export function applyLook(d: VehicleDraw, l: Look) {
  const sp = CATALOG[d.model.id]; _c.set(l.color as any); d.setPaint(_c, sp?.paint2 ? _c2.set(sp.paint2) : _c); d.setPlate(l.plate, l.plateStyle);
  d.aux[3] = l.dirt; d.aux[7] = rand01(l.seed, 3); d.aux[14] = l.rust ? 1 : 0; if (l.taxi) d.aux[8] = (d.aux[8] | 0) | LIGHT.taxi;
}

/** Polyline with arc-length lookup; tolerates s < 0 and s > length by extrapolation. */
class Path {
  readonly p: Float64Array; readonly s: Float64Array; readonly length: number; private i = 1;
  constructor(pts: ArrayLike<number>) {
    const q: number[] = [];
    for (let i = 0; i + 1 < pts.length; i += 2) { const n = q.length; if (n >= 2 && Math.hypot(pts[i] - q[n - 2], pts[i + 1] - q[n - 1]) < 0.02) continue; q.push(pts[i], pts[i + 1]); }
    if (q.length < 4) q.push(q[0] ?? 0, (q[1] ?? 0) - 0.1);
    this.p = Float64Array.from(q); this.s = new Float64Array(q.length / 2);
    for (let i = 1; i < this.s.length; i++) this.s[i] = this.s[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]);
    this.length = this.s[this.s.length - 1];
  }
  at(d: number, o: { x: number; z: number; tx: number; tz: number }) {
    const s = this.s, n = s.length; let i = this.i;
    while (i < n - 1 && s[i] < d) i++; while (i > 1 && s[i - 1] > d) i--; this.i = i;
    const l = s[i] - s[i - 1], t = (d - s[i - 1]) / l, p = this.p, dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1];
    o.x = p[i * 2 - 2] + dx * t; o.z = p[i * 2 - 1] + dz * t; o.tx = dx / l; o.tz = dz / l; return o;
  }
  /** points between two distances (for the tail kept across hand-overs) */
  slice(a: number, b: number): number[] { const o = { x: 0, z: 0, tx: 0, tz: 0 }, r: number[] = []; this.at(a, o); r.push(o.x, o.z); for (let i = 0; i < this.s.length; i++) if (this.s[i] > a + 0.05 && this.s[i] < b - 0.05) r.push(this.p[i * 2], this.p[i * 2 + 1]); this.at(b, o); r.push(o.x, o.z); return r; }
}
const A = { x: 0, z: 0, tx: 0, tz: 0 }, B = { x: 0, z: 0, tx: 0, tz: 0 };

export class LiveVehicle implements Vehicle {
  readonly id = nextId++; readonly object = new THREE.Group(); mode: VehicleMode; speed = 0; occupied = false;
  readonly lights: LightState = { head: false, tail: false, brake: false, left: false, right: false, hazard: false, reverse: false, interior: false, beacon: false };
  /** null = automatic by night */
  headMode: boolean | null = null;
  x: number; z: number; y: number; h: number; // h: radians, compass
  private vx = 0; private vz = 0; yawRate = 0; private steerA = 0;
  private ctl: VehicleControls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  private wy: number[] = []; private wv: number[] = []; private roll = 0; private rollV = 0; private pitch = 0; private pitchV = 0; private yv = 0; private accelLong = 0;
  private path: Path | null = null; private pathBase = 0; private popt: PathOpts = {}; private target = 0; pathS = 0; private ended = false;
  groundOffset = 0; ground: GroundHook | null = null; private deckY: number | undefined;
  private placed = false; private lastV = 0; private ext: { speed: number } | null = null; private gy: number[] = []; private gx: number[] = [];
  bodies: DynamicBody[] = []; draw: VehicleDraw | null = null; look: Look; private spec: TypeSpec; private meta: any;
  private doorT = 0; private doorTimer = 0; private paxDoors = 0; private paxT: Record<string, number> = {}; private paxTarget: Record<string, number> = {};
  private skidOn = false; private bumpT = 0; gear = 1; rpm = 800; surface: SurfaceProps = { kind: 'asphalt', mu: 1, rough: 0.1, roll: 0.012 };
  private route: [string, string] | null = null; private seatObjs: THREE.Object3D[] = []; private _mount: any = null; slip = 0; lodNow = -1; dist = 0; frameSkip = 0; hornOn = false;
  constructor(private ctx: GameContext, private fleet: Fleet, readonly type: string, readonly info: VehicleTypeInfo, o: SpawnOpts, private onDispose: (v: LiveVehicle) => void) {
    this.spec = CATALOG[type]; this.x = o.x; this.z = o.z; this.h = o.heading * D2R; this.mode = o.mode ?? (o.ai ? 'kinematic' : 'physics');
    this.y = o.y ?? wheelGround(ctx, o.x, o.z); this.look = lookOf(type, o.seed ?? hash3(o.x, o.z, 7), o);
    if (o.route) this.route = [o.route.number, o.route.destination ?? ''];
    this.object.name = 'vehicle:' + type; ctx.scene.add(this.object);
    const W = info.width, L = info.length, r = Math.max(0.28, W * 0.48), n = L / W < 1.3 ? 1 : Math.max(2, Math.ceil(L / (W * 1.05)));
    for (let i = 0; i < n; i++) { const b: DynamicBody & { off?: number } = { x: this.x, z: this.z, r, y0: this.y, y1: this.y + info.height, tag: 'vehicle', ref: this, solid: true }; (b as any).off = n === 1 ? 0 : (L / 2 - r) * (1 - (2 * i) / (n - 1)); this.bodies.push(b); ctx.collision.addDynamic(b); }
    this.attachModel(); this.settle();
  }
  attachModel() {
    const m = this.fleet.models.get(this.type); if (!m || this.draw) return; this.meta = m.meta; const d = (this.draw = this.fleet.draw(this.type)); applyLook(d, this.look); if (this.route) this.setRoute(...this.route);
    d.partHook = (n, mat, a) => this.partHook(n, mat, a); this.lodNow = -1; this.wy = m.meta.wheels.map(() => this.y); this.wv = this.wy.map(() => 0);
    this.settle();
  }
  get heading() { return (((this.h / D2R) % 360) + 360) % 360; }
  get pathLength() { return this.path ? this.path.length - this.pathBase : 0; }
  setControls(c: Partial<VehicleControls>) { Object.assign(this.ctl, c); if (this.mode === 'parked') this.mode = 'physics'; if (this.mode === 'kinematic' && !this.path && !this.info.rail) { this.mode = 'physics'; this.vx = Math.sin(this.h) * this.speed; this.vz = -Math.cos(this.h) * this.speed; } }
  setSpeed(v: number) { this.target = v; }
  setPath(poly: ArrayLike<number> | null, o: PathOpts = {}) {
    if (!poly) { this.path = null; return; }
    let pts: ArrayLike<number> = poly, base = 0;
    if (this.path) { // keep the travelled tail so the rear axle does not jump
      const cur = this.pathS + this.pathBase; const t = this.path.slice(Math.max(0, cur - this.info.length), Math.max(0.01, cur - (o.s ?? 0))); const k = t.length;
      if (Math.hypot(t[k - 2] - poly[0], t[k - 1] - poly[1]) < 4) { const m = t.concat(Array.from(poly)); const tp = new Path(t.concat([poly[0], poly[1]])); base = tp.length; pts = m; }
    }
    this.path = new Path(pts); this.pathBase = base; this.popt = o; this.pathS = o.s ?? 0; this.ended = false; if (o.speed !== undefined) this.target = o.speed; this.mode = 'kinematic'; this.ext = null;
  }
  place(x: number, z: number, heading: number, speed = this.speed, y?: number) {
    const h = heading * D2R; let dh = h - this.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.yawRate = dh * 60; this.x = x; this.z = z; this.h = h; this.speed = speed; this.mode = 'kinematic'; this.path = null; this.ext = { speed }; this.deckY = y; if (y !== undefined) this.y = y; else if (!this.placed) this.y = wheelGround(this.ctx, x, z); this.placed = true;
  }
  setRoute(num: string, dest = '') { this.route = [num, dest]; const d = this.draw; if (!d) return; const m = this.type === 'marshrutka' || this.type === 'minibus'; d.aux[12] = this.fleet.atlas.card(num, m ? 'card' : 'led', 2); d.aux[13] = dest ? this.fleet.atlas.card(dest, m ? 'white' : 'led') : -1; d.pushAux(); }
  setDoors(open: number, name?: string) {
    if (!name && this.info.doors.every((d) => /^cab|^door/.test(d.name))) { this.doorT = open; return; }
    for (const d of this.info.doors) if (!/^cab|^door/.test(d.name) && (!name || d.name === name)) { if ((this.paxTarget[d.name] ?? 0) !== open) this.ctx.bus.emit('vehicle:door', { vehicle: this, open: open > 0.5, kind: this.meta?.doorKind ?? 'folding' }); this.paxTarget[d.name] = open; }
  }
  horn(on = true) { this.hornOn = on; if (this.spec.rail) { if (on) this.ctx.bus.emit('tram:bell', { vehicle: this }); } else this.ctx.bus.emit('vehicle:horn', { vehicle: this, on }); }
  seat(i: number) { let o = this.seatObjs[i]; if (!o) { const s = this.info.seats[i] ?? this.info.seats[0] ?? { x: 0, y: 0.6, z: 0, yaw: 0 }; o = this.seatObjs[i] = new THREE.Object3D(); const low = this.info.cls === 'car' || this.info.cls === 'service' || this.info.cls === 'van'; // keep heads under the roof lining
      o.position.set(s.x, low ? Math.min(s.y, (this.meta?.roofY ?? this.info.height) - 1.03) : s.y, s.z); o.rotation.y = -s.yaw * D2R; this.object.add(o); } return o; }

  // ───────────────────────────────────────── simulation
  update(dt: number, detail: boolean) {
    if (dt <= 0) return;
    if (this.mode === 'physics') { const n = Math.min(6, Math.ceil(dt / 0.0125)); for (let i = 0; i < n; i++) this.stepPhysics(dt / n); }
    else if (this.mode === 'kinematic') this.stepPath(dt);
    this.ride(dt, detail); this.animate(dt); this.sync();
  }
  private stepPath(dt: number) {
    const v0 = this.speed;
    if (this.path) {
      const a = this.popt.accel ?? 1.6, d = this.popt.decel ?? 3; const e = this.target - this.speed; this.speed += clamp(e, -d * dt, a * dt); this.pathS += this.speed * dt;
      const L = this.pathLength;
      if (this.pathS >= L && !this.ended) { if (this.popt.loop) this.pathS -= L; else { this.ended = true; const over = this.pathS - L; const cb = this.popt.onEnd; if (cb) cb(this, over); if (this.ended) { this.pathS = Math.min(this.pathS, L); this.speed = 0; this.target = 0; } } }
      if (!this.path) return;
      const s = this.pathS + this.pathBase, half = (this.meta?.bogies ? Math.abs(this.meta.bogies[0]) : this.info.wheelbase / 2) || 0.6;
      const fz = this.meta?.bogies ? -this.meta.bogies[0] : -this.info.frontAxleZ || half, bz = this.meta?.bogies ? this.meta.bogies[1] : this.info.wheelbase - fz;
      this.path.at(s + fz, A); this.path.at(s - bz, B); const dx = A.x - B.x, dz = A.z - B.z, l = Math.hypot(dx, dz) || 1; const h = Math.atan2(dx, -dz); let dh = h - this.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.yawRate += (dh / Math.max(dt, 1e-3) - this.yawRate) * Math.min(1, dt * 12); this.h = h;
      const k = bz / (fz + bz); this.x = B.x + dx * k; this.z = B.z + dz * k; const ha = Math.atan2(A.tx, -A.tz), hb = Math.atan2(B.tx, -B.tz); const w = (q: number) => Math.atan2(Math.sin(q), Math.cos(q));
      this.steerA = clamp(w(ha - h), -0.7, 0.7); this.bogF = w(ha - h); this.bogB = w(hb - h); void l;
      if (!this.placed) { this.y = this.ground?.(this.x, this.z, this.y) ?? wheelGround(this.ctx, this.x, this.z); this.placed = true; }
    } else if (this.ext) { const v = Math.abs(this.speed); this.steerA = v > 0.5 ? clamp(Math.atan((this.yawRate * this.info.wheelbase) / this.speed), -0.65, 0.65) : this.steerA * 0.95; }
    else if (this.spec.rail) { const c = this.ctl; this.speed += (c.throttle * 1.3 - Math.sign(this.speed) * c.brake * 2) * dt; }
    const acc = (this.speed - (this.ext ? this.lastV : v0)) / Math.max(dt, 1e-3); this.lastV = this.speed; this.accelLong += (clamp(acc, -8, 5) - this.accelLong) * Math.min(1, dt * 6);
    this.lights.brake = acc < -0.6 || (this.speed < 0.2 && this.target < 0.2 && this.occupiedOrAi); this.slip = 0;
  }
  private get occupiedOrAi() { return this.occupied || this.path !== null || this.ext !== null; }
  bogF = 0; bogB = 0;

  private stepPhysics(dt: number) {
    const S = this.spec, c = this.ctl, ctx = this.ctx; const sin = Math.sin(this.h), cos = Math.cos(this.h); const fx = sin, fz = -cos, rx = cos, rz = sin;
    let vl = this.vx * fx + this.vz * fz, vs = this.vx * rx + this.vz * rz; const v = Math.abs(vl);
    const sf = (this.surface = surfaceProps(ctx, this.x, this.z)); const vmax = (S.topSpeed / 3.6) * (sf.roll > 0.03 ? 0.72 : 1); const two = this.info.cls === 'scooter' || this.info.cls === 'bicycle' || this.info.cls === 'kickscooter';
    const mu = S.grip * sf.mu; const grip = mu * G;
    // steering: lock falls with speed so a tap is always controllable
    const lock = (S.lock * D2R) / (1 + (v / 9.5) ** 1.55 * 0.62); const want = c.steer * lock; const rate = (Math.abs(want) > Math.abs(this.steerA) ? 2.2 : 3.4) * (two ? 1.6 : 1); this.steerA += clamp(want - this.steerA, -rate * dt, rate * dt);
    // drive
    let a = 0; const a0 = (16.7 / S.accel) * 1.28; const thr = c.throttle;
    if (thr > 0.01) { if (vl < -0.6) a += 6.5 * thr * sf.mu; else a += thr * a0 * Math.max(0, 1 - (v / vmax) ** 1.7) * Math.min(1, 0.55 + v / 3); }
    else if (thr < -0.01) { if (vl > 0.6) a += Math.min(grip * 0.95, 8.2) * thr; else a += thr * Math.min(a0, 2.6) * Math.max(0, 1 - v / (two ? 1.6 : 8.5)); }
    else a -= Math.sign(vl) * Math.min(v / dt, 0.35 + v * 0.045); // engine braking
    a -= Math.sign(vl) * Math.min(v / dt, sf.roll * G);
    if (c.brake > 0.01 && !c.handbrake) a -= Math.sign(vl) * Math.min(v / dt, c.brake * Math.min(grip, 9));
    if (c.handbrake) a -= Math.sign(vl) * Math.min(v / dt, grip * 0.42);
    // hills
    const e = 1.2; const gh = (wheelGround(ctx, this.x + fx * e, this.z + fz * e, this.y) - wheelGround(ctx, this.x - fx * e, this.z - fz * e, this.y)) / (2 * e); const sl = clamp(gh, -0.7, 0.7);
    if (v > 0.15 || Math.abs(thr) > 0.05 || Math.abs(sl) > 0.25) if (!(c.brake > 0.3 || c.handbrake) || v > 0.4) a -= (G * sl) / Math.sqrt(1 + sl * sl) * 0.75;
    a = clamp(a, -grip * 1.05, grip); const vl0 = vl; vl += a * dt; if (Math.abs(vl) < 0.06 && Math.abs(thr) < 0.02 && Math.abs(sl) < 0.25) vl = 0;
    // yaw: kinematic bicycle, limited by available lateral grip; the handbrake lets the tail go
    const wb = Math.max(0.9, this.info.wheelbase); let yaw = (vl * Math.tan(this.steerA)) / wb; const latMax = grip * (c.handbrake ? 1.5 : 1.0); const ym = latMax / Math.max(v, 1); const over = Math.abs(yaw) > ym; if (over) yaw = Math.sign(yaw) * ym;
    this.yawRate += (yaw - this.yawRate) * Math.min(1, dt * (two ? 14 : c.handbrake ? 5 : 9)); this.h += this.yawRate * dt;
    // tyres pull the velocity back in line with the car, at most by grip
    const s2 = Math.sin(this.h), c2 = Math.cos(this.h); const wx = fx * vl + rx * vs, wz = fz * vl + rz * vs; vl = wx * s2 - wz * c2; vs = wx * c2 + wz * s2;
    const latG = grip * (c.handbrake ? 0.38 : 1) * dt; const latA = clamp(vs, -latG, latG); vs -= latA; if (c.handbrake || Math.abs(vs) > 0.8) this.slip = clamp(Math.abs(vs) / 4 + (c.handbrake && v > 3 ? 0.35 : 0), 0, 1); else this.slip = over && v > 6 ? 0.25 : Math.abs(a) > grip * 0.93 && v > 4 ? 0.3 : 0;
    this.vx = s2 * vl + c2 * vs; this.vz = -c2 * vl + s2 * vs;
    this.accelLong += ((vl - vl0) / dt - this.accelLong) * Math.min(1, dt * 14); this.latAcc += (this.yawRate * vl - this.latAcc) * Math.min(1, dt * 14);
    this.collide(this.vx * dt, this.vz * dt); this.speed = this.vx * Math.sin(this.h) - this.vz * Math.cos(this.h);
    this.lights.brake = c.brake > 0.05 || (thr < -0.05 && this.speed > 0.6); this.lights.reverse = this.speed < -0.1 || (thr < -0.05 && this.speed < 0.6 && v < 0.6);
    // gearbox for the ear
    const vk = Math.abs(this.speed) * 3.6, top = S.topSpeed; const g = [0, 0.2, 0.38, 0.58, 0.8, 1.05]; if (vk > g[this.gear] * top && this.gear < 5) this.gear++; else if (this.gear > 1 && vk < g[this.gear - 1] * top * 0.78) this.gear--; const lo = g[this.gear - 1] * 0.55, f = clamp((vk / top - lo) / (g[this.gear] - lo), 0, 1); this.rpm += (850 + f * 4300 + Math.abs(thr) * 350 - this.rpm) * Math.min(1, dt * 7);
  }
  latAcc = 0;

  private collide(dx: number, dz: number) {
    const ctx = this.ctx, col = ctx.collision; const y0 = this.y + 0.32, y1 = this.y + Math.min(2.2, this.info.height); let cx = 0, cz = 0, torque = 0, nx = 0, nz = 0, hit = false, tag: string | undefined;
    const s = Math.sin(this.h), c = Math.cos(this.h);
    // remove own circles from the query by telling the mover who we are, and keep them unsolid for ourselves
    for (const b of this.bodies) b.solid = false;
    for (const b of this.bodies as (DynamicBody & { off: number })[]) {
      const ox = this.x + s * b.off, oz = this.z - c * b.off; const r = col.moveCircle(b.x, b.z, ox + dx, oz + dz, b.r, y0, y1, b); const ex = r.x - (ox + dx), ez = r.z - (oz + dz); const m = Math.hypot(ex, ez);
      if (m > 1e-4 && r.hit) { hit = true; tag ??= r.tag; if (Math.abs(ex) > Math.abs(cx)) cx = ex; if (Math.abs(ez) > Math.abs(cz)) cz = ez; torque += (s * b.off) * ez - (-c * b.off) * ex; nx += ex / m; nz += ez / m; }
    }
    for (const b of this.bodies) b.solid = true;
    this.x += dx + cx; this.z += dz + cz;
    // no driving into the sea: treat deep water as a soft wall
    if (ctx.terrain.ready && ctx.terrain.waterAt(this.x, this.z) > 0 && col.groundAt(this.x, this.z, this.y, 0.5) < -0.55) { this.x -= dx + cx; this.z -= dz + cz; this.vx *= -0.1; this.vz *= -0.1; }
    if (hit) {
      const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m; const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) {
        const f = -vn; const rest = f > 2 ? 0.22 : 0; this.vx -= vn * (1 + rest) * nx; this.vz -= vn * (1 + rest) * nz; const fr = clamp(1 - f * 0.035, 0.6, 1); this.vx *= fr; this.vz *= fr;
        this.yawRate += clamp(torque * f * 0.6, -1.6, 1.6); if (f > 1.0) { this.pitchV += clamp(f * 0.03, 0, 0.5); ctx.bus.emit('vehicle:impact', { vehicle: this, x: this.x + s * this.info.length * 0.45, y: this.y + 0.6, z: this.z - c * this.info.length * 0.45, force: f, tag }); }
      }
      this.h += clamp(torque * 0.12, -0.03, 0.03);
    }
  }

  /** wheels on the ground, body on springs */
  private ride(dt: number, detail: boolean) {
    const m = this.meta; const s = Math.sin(this.h), c = Math.cos(this.h), sp = this.spec; const soft = 1 - sp.stiff; const v = Math.abs(this.speed);
    const pts: { x: number; z: number }[] = m?.wheels?.length ? m.wheels : m?.bogies ? [{ x: 0.76, z: m.bogies[0] }, { x: -0.76, z: m.bogies[0] }, { x: 0.76, z: m.bogies[1] }, { x: -0.76, z: m.bogies[1] }] : BOX;
    const n = pts.length; if (this.gy.length !== n) { this.gy = pts.map(() => this.y); this.wv = pts.map(() => 0); }
    let mean = 0;
    for (let i = 0; i < n; i++) {
      if (detail || !this.gy[i] || ((this.ctx.frame + i + this.id) & 3) === 0) { const p = pts[i]; const wx = this.x + p.x * c - p.z * s, wz = this.z + p.x * s + p.z * c; let g = this.ground?.(wx, wz, this.y) ?? wheelGround(this.ctx, wx, wz, this.y + 0.1); if (this.deckY !== undefined && this.mode === 'kinematic' && Math.abs(g - this.deckY) > 0.9) g = this.deckY; /* a deck whose surface is not loaded: the caller knows better */ if (detail && this.mode !== 'parked' && v > 0.4) g += this.rattle(wx, wz, v); this.gx[i] = g; }
      const t = this.gx[i] ?? this.y; const step = t - this.gy[i]; const k = this.mode === 'kinematic' ? 14 : 34; this.gy[i] += step * Math.min(1, dt * k * (1 + v * 0.05)); if (step > 0.07 && v > 2 && this.mode === 'physics' && this.bumpT <= 0) { this.bumpT = 0.18; this.yv += step * Math.min(v, 9) * 0.55; this.ctx.bus.emit('vehicle:bump', { vehicle: this, force: clamp(step * v * 0.8, 0, 1) }); }
      mean += this.gy[i];
    }
    this.bumpT -= dt; mean /= n;
    // plane through the wheels
    let fr = 0, rr = 0, le = 0, ri = 0, nf = 0, nr = 0, nl = 0, nR = 0, zf = 0, zr = 0, xl = 0, xr = 0;
    for (let i = 0; i < n; i++) { const p = pts[i], g = this.gy[i]; if (p.z < 0) { fr += g; nf++; zf += p.z; } else { rr += g; nr++; zr += p.z; } if (p.x < 0) { le += g; nl++; xl += p.x; } else { ri += g; nR++; xr += p.x; } }
    const wbz = nf && nr ? zr / nr - zf / nf : 1, tw = nl && nR ? xr / nR - xl / nl : 1; const gp = nf && nr ? Math.atan((fr / nf - rr / nr) / wbz) : 0; const gr = nl && nR && tw > 0.2 ? Math.atan((ri / nR - le / nl) / tw) : 0;
    // heave
    const targetY = nf && nr ? fr / nf + ((rr / nr - fr / nf) * (0 - zf / nf)) / wbz : mean; if (this.y > targetY + 0.35 && this.mode === 'physics') { this.fall -= G * dt; this.y += this.fall * dt; if (this.y < targetY) { this.y = targetY; this.heaveV -= Math.min(2, -this.fall) * 0.6; this.fall = 0; } } else { this.y += (targetY - this.y) * Math.min(1, dt * 30); this.fall = 0; }
    const w = 7 + sp.stiff * 9, z = 0.28 + sp.stiff * 0.35; this.heaveV += (-w * w * this.heave - 2 * z * w * this.heaveV) * dt + this.yv; this.yv = 0; this.heave = clamp(this.heave + this.heaveV * dt, -0.1, 0.12);
    // roll / pitch springs driven by acceleration
    const two = this.info.cls === 'scooter' || this.info.cls === 'bicycle' || this.info.cls === 'kickscooter'; const lat = this.mode === 'physics' ? this.latAcc : clamp(this.yawRate * this.speed, -6, 6);
    const rt = two ? clamp(Math.atan(lat / G), -0.7, 0.7) : -clamp(lat * (0.006 + soft * 0.0125), -0.14, 0.14), pt = two ? 0 : clamp(this.accelLong * (0.0035 + soft * 0.0085), -0.085, 0.06);
    this.rollV += ((rt - this.roll) * w * w - 2 * (two ? 1 : z) * w * this.rollV) * dt; this.roll += this.rollV * dt; this.pitchV += ((pt - this.pitch) * w * w - 2 * z * w * this.pitchV) * dt; this.pitch += this.pitchV * dt;
    this.pitch = clamp(this.pitch, -0.15, 0.15); if (!two) this.roll = clamp(this.roll, -0.2, 0.2);
    // chassis plane (wheels) and sprung body
    _e.set(gp, -this.h, gr); _q.setFromEuler(_e); this.chassis.compose(_v.set(this.x, this.y + this.groundOffset, this.z), _q, _one);
    _e.set(gp + this.pitch, -this.h, gr - this.roll); _q.setFromEuler(_e); this.object.position.set(this.x, this.y + this.groundOffset + (two ? 0 : this.heave), this.z); this.object.quaternion.copy(_q); this.object.updateMatrix(); this.object.updateMatrixWorld(true);
  }
  private heave = 0; private heaveV = 0; private fall = 0; readonly chassis = new THREE.Matrix4();
  private rattle(x: number, z: number, v: number) { const r = this.surface.rough; if (r < 0.25) return 0; const f = 6.5; const n = Math.sin(x * f + z * 2.1) * Math.sin(z * f - x * 1.7) + 0.6 * Math.sin(x * 13.1 + 1.3) * Math.sin(z * 11.7); return n * 0.007 * r * Math.min(1, v / 5); }
  private settle() { this.gx = []; this.gy = []; this.y = this.placed ? this.y : this.ground?.(this.x, this.z, this.y) ?? wheelGround(this.ctx, this.x, this.z, this.y + 1); for (let i = 0; i < 3; i++) this.ride(1 / 30, true); this.sync(); }

  private animate(dt: number) {
    const night = this.ctx.time.night, d = this.draw; const L = this.lights; const on = this.occupiedOrAi;
    const auto = on && night > 0.25 + 0.3 * rand01(this.look.seed, 9); if (this.headMode === null) { L.head = auto; L.tail = auto; } else { L.head = L.tail = this.headMode; } const pub = this.info.cls === 'bus' || this.info.cls === 'tram' || this.info.cls === 'trolleybus' || this.info.cls === 'marshrutka'; L.interior = pub ? on || this.occupied : this.doorT > 0.3;
    if (!on) L.brake = false; if (this.info.cls === 'service') L.beacon = L.beacon;
    if (d) {
      let b = 0; if (L.head) b |= LIGHT.head; if (L.tail) b |= LIGHT.tail; if (L.brake && on) b |= LIGHT.brake; if (L.left || L.hazard) b |= LIGHT.left; if (L.right || L.hazard) b |= LIGHT.right; if (L.reverse) b |= LIGHT.reverse; if (L.interior) b |= LIGHT.interior; if (L.beacon) b |= LIGHT.beacon; if (this.look.taxi) b |= LIGHT.taxi; d.setBits(b);
      const dl = this.speed * dt; d.spin += dl; d.steer = this.steerA; d.steerWheel += (this.steerA * 9 - d.steerWheel) * Math.min(1, dt * 14);
      if (this.doorTimer > 0) { this.doorTimer -= dt; if (this.doorTimer <= 0) this.doorT = 0; } d.doorL += clamp(this.doorT - d.doorL, -2.6 * dt, 3 * dt);
      for (const k in this.paxTarget) { const c = this.paxT[k] ?? 0; this.paxT[k] = c + clamp(this.paxTarget[k] - c, -dt * 0.9, dt * 0.9); }
      const W = this.meta.wheels; for (let i = 0; i < W.length; i++) d.susp[i] = 0;
    }
    if (this.mode === 'physics' && (this.slip > 0.12) !== this.skidOn) { this.skidOn = this.slip > 0.12; if (!this.skidOn) this.ctx.bus.emit('vehicle:skid', { vehicle: this, amount: 0, surface: this.surface.kind }); } if (this.skidOn) this.ctx.bus.emit('vehicle:skid', { vehicle: this, amount: this.slip, surface: this.surface.kind });
    if (this.occupied && this.mode === 'physics') this.ctx.bus.emit('vehicle:engine', { vehicle: this, rpm: this.rpm, load: Math.abs(this.ctl.throttle), speed: this.speed, cls: this.info.cls, gear: this.gear });
  }
  private partHook(n: string, m: THREE.Matrix4, a: THREE.Vector3): boolean {
    if (n === 'bogieF' || n === 'bogieB') { _e.set(0, -(n === 'bogieF' ? this.bogF : this.bogB), 0); _q.setFromEuler(_e); m.compose(a, _q, _one); return true; }
    if (n.startsWith('horse')) { horsePart(n, m, a, this.ctx.elapsed + (this.id % 17) * 1.7, Math.min(1, Math.abs(this.speed) / 2)); return true; }
    if (n[0] === 'p' && /_[LR]$/.test(n)) { const k = n.slice(1, -2); let key = k, leaf = ''; if (this.paxT[key] === undefined) { leaf = k.slice(-1); key = k.slice(0, -1); } const t = this.paxT[key]; if (t) partDoor(n, t, m, a, this.meta?.doorKind, leaf); return true; }
    return false;
  }
  /** collision circles + instances */
  private sync() {
    const s = Math.sin(this.h), c = Math.cos(this.h); for (const b of this.bodies as (DynamicBody & { off: number })[]) { b.x = this.x + s * b.off; b.z = this.z - c * b.off; b.y0 = this.y; b.y1 = this.y + this.info.height; }
    const d = this.draw; if (d && d.lod >= 0) { d.matrix.copy(this.object.matrixWorld); const two = this.info.cls === 'scooter' || this.info.cls === 'bicycle' || this.info.cls === 'kickscooter'; d.wheelMatrix = two || this.info.cls === 'tram' ? null : this.chassis; d.update(); }
  }
  setLod(l: number, cast = l >= 0 && l < 2) { if (this.draw && (l !== this.lodNow || cast !== this.castNow)) { this.castNow = cast; this.lodNow = l; this.draw.matrix.copy(this.object.matrixWorld); this.draw.setLod(l, cast); } }
  private castNow = false;
  openDoor(hold = 0.9) { this.doorT = 1; this.doorTimer = hold; this.ctx.bus.emit('vehicle:door', { vehicle: this, open: true, kind: 'car' }); }

  // ───────────────────────────────────────── player
  doorPoint(out = new THREE.Vector3()) { const d = this.info.doors.find((q) => q.side === 'L') ?? this.info.doors[0]; out.set(d ? d.x : -(this.info.width / 2 + 0.45), 0, d ? d.z : 0); return this.object.localToWorld(out); }
  get mountable() {
    if (this._mount) return this._mount; const v = this, two = this.info.cls === 'scooter' || this.info.cls === 'bicycle' || this.info.cls === 'kickscooter'; const L = this.info.length, H = this.info.height; const eye = this.meta?.eye ?? [-0.35, 1.2, 0]; const lang = this.ctx.settings.lang;
    this._mount = {
      kind: this.spec.rail ? 'tram' : two ? 'bike' : this.info.cls === 'bus' || this.info.cls === 'trolleybus' ? 'bus' : 'car', object: this.object, seat: this.seat(0), front: '-z', pose: two ? (this.info.cls === 'kickscooter' ? 'stand' : 'ride') : 'drive', ref: this, label: this.info.name[lang], cannotExitText: lang === 'en' ? 'Slow down first' : lang === 'ru' ? 'Сначала притормози' : 'Спершу пригальмуй',
      camera: { distance: Math.max(3.2, L * 0.72 + 2.9), height: Math.max(1.5, H * 0.75 + 0.75), firstPerson: new THREE.Vector3(eye[0], eye[1], eye[2]) },
      get speed() { return v.speed; },
      drive(dt: number, input: InputApi) {
        void dt; const br = input.down('brake'); v.setControls({ throttle: input.moveY, steer: input.moveX, handbrake: br, brake: 0 });
        if (input.pressed('lights')) v.headMode = !(v.headMode ?? v.lights.head); const h = input.down('horn'); if (h !== v.hornOn) v.horn(h);
      },
      exitPoint() { return Math.abs(v.speed) > 3 ? null : v.doorPoint(); },
      onEnter() { v.occupied = true; if (!v.spec.rail) v.mode = 'physics'; v.vx = Math.sin(v.h) * v.speed; v.vz = -Math.cos(v.h) * v.speed; if (!two) v.openDoor(); v.ctx.bus.emit('vehicle:start', { vehicle: v }); },
      onExit() { v.occupied = false; v.setControls({ throttle: 0, steer: 0, brake: 1, handbrake: true }); v.headMode = null; if (v.hornOn) v.horn(false); if (!two) v.openDoor(1.1); v.ctx.bus.emit('vehicle:stop', { vehicle: v }); },
    }; return this._mount;
  }
  /** ride along on a seat (no controls): marshrutkas, trams, buses, the carriage */
  passenger(i = 1) {
    const v = this, st = this.info.seats[i] ?? this.info.seats[0]; const L = this.info.length;
    return {
      kind: this.spec.rail ? 'tram' : this.info.cls === 'car' || this.info.cls === 'service' ? 'car' : 'bus', object: this.object, seat: this.seat(i), front: '-z', pose: st?.role === 'standing' ? 'stand' : 'sit', ref: this, label: this.info.name[this.ctx.settings.lang],
      camera: { distance: Math.max(3.4, L * 0.6 + 3.2), height: Math.max(1.6, this.info.height * 0.7 + 0.8), firstPerson: new THREE.Vector3(st.x, st.y + (st.role === 'standing' ? 1.62 : 0.68), st.z) },
      get speed() { return v.speed; },
      exitPoint() { if (Math.abs(v.speed) > 1.2) return null; const d = v.info.doors.find((q) => q.side === 'R' && !/^cab/.test(q.name)) ?? v.info.doors[0]; const p = new THREE.Vector3(d?.x ?? 1.6, 0, d?.z ?? 0); return v.object.localToWorld(p); },
    };
  }
  private gone = false;
  dispose() { if (this.gone) return; this.gone = true; this.onDispose(this); this.draw?.clear(); this.draw = null; for (const b of this.bodies) this.ctx.collision.removeDynamic(b); this.object.removeFromParent(); }
}
const BOX = [{ x: 0.5, z: -1 }, { x: -0.5, z: -1 }, { x: 0.5, z: 1 }, { x: -0.5, z: 1 }];
/** passenger door leaves: folding leaves swing in, sliding leaves plug out and run along the side */
export function partDoor(n: string, t: number, m: THREE.Matrix4, a: THREE.Vector3, kind: string | undefined, leaf: string) {
  const right = n.endsWith('R') ? 1 : -1;
  if (kind === 'sliding') { const o = Math.min(1, t * 4) * 0.07, w = Math.max(0, t - 0.15) / 0.85; m.makeTranslation(a.x + right * o, a.y, a.z + (leaf === 'a' ? -1 : 1) * w * 0.62); }
  else { const ang = t * 1.42 * (leaf === 'b' ? 1 : -1) * right; _q.setFromAxisAngle(_v.set(0, 1, 0), ang); m.compose(a, _q, _one); }
}
