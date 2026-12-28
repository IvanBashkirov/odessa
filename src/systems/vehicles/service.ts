// The `vehicles` service: catalogue, live vehicles, LODs, headlights, getting in.
import { RoadGlow } from './glow';
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { InteractApi, Mountable, PlayerApi } from '@/systems/player/api';
import type { CharactersApi, CrowdHandle } from '@/systems/characters/api';
import type { DynamicLight, LightsApi } from '@/systems/atmosphere/api';
import type { ParkedInfo, SpawnOpts, Vehicle, VehiclesApi, VehicleTypeInfo } from './api';
import type { Fleet } from './fleet';
import { CATALOG } from './catalog';
import { LiveVehicle } from './vehicle';
import type { Parked, ParkedCar } from './parked';
import { mulberry32, weighted } from '@/shared/rng';

const _v = new THREE.Vector3();
const L10N = { uk: ['Сісти за кермо', 'Сісти на', 'Повести'], ru: ['Сесть за руль', 'Сесть на', 'Повести'], en: ['Get in', 'Ride the', 'Drive'] } as const;
const LOCKED = new Set(['covered', 'carriage']);

export class VehicleService implements VehiclesApi {
  readonly ready = Promise.resolve(); readonly catalog: Record<string, VehicleTypeInfo> = {}; readonly set = new Set<LiveVehicle>(); get live(): ReadonlySet<Vehicle> { return this.set; }
  private drivers = new Map<LiveVehicle, CrowdHandle>();
  private beams = new Map<LiveVehicle, DynamicLight>(); private borrowed = new Map<LiveVehicle, ParkedCar>(); private it: InteractApi | null = null; private target: ParkedCar | LiveVehicle | null = null; private seekT = 0; private pos = new THREE.Vector3();
  constructor(private ctx: GameContext, private fleet: Fleet, private parked: Parked) {
    for (const [id, m] of fleet.models) {
      const s = CATALOG[id]; if (!s) continue; const M = m.meta, zs = M.wheels.map((w) => w.z), f = zs.length ? Math.min(...zs) : (M.bogies?.[0] ?? -M.length * 0.3), b = zs.length ? Math.max(...zs) : (M.bogies?.[1] ?? M.length * 0.3);
      this.catalog[id] = { id, name: s.name, cls: s.cls, length: M.length, width: M.width, height: M.height, wheelbase: b - f, track: M.wheels.length ? 2 * Math.abs(M.wheels[0].x) : 1.52, wheelRadius: M.wheels[0]?.r ?? 0.33, frontAxleZ: f, mass: s.mass, topSpeed: s.topSpeed, accel: s.accel, seats: M.seats, doors: M.doors, weights: s.weights, colors: s.colors, rail: s.rail, parkable: !!s.parkable, traffic: !!s.traffic };
    }
    ctx.when<InteractApi>('interact').then((it) => { this.it = it; }).catch(() => {});
  }
  pick(kind: string, rng: () => number, filter?: (t: VehicleTypeInfo) => boolean): string { const w: [string, number][] = []; for (const t of Object.values(this.catalog)) if (!filter || filter(t)) { const k = t.weights[kind] ?? t.weights.default ?? 0; if (k > 0) w.push([t.id, k]); } return w.length ? weighted(rng, w) : 'zhiguli'; }
  spawn(type: string, o: SpawnOpts): LiveVehicle { const i = this.catalog[type]; if (!i) throw new Error(`[vehicles] unknown type "${type}"`); const v = new LiveVehicle(this.ctx, this.fleet, type, i, o, (q) => this.forget(q)); this.set.add(v); this.lod(v); return v; }
  despawn(v: Vehicle) { v.dispose(); }
  private forget(v: LiveVehicle) { if (v === this.cab) this.cab = null; this.set.delete(v); this.beams.get(v)?.remove(); this.beams.delete(v); this.drivers.get(v)?.remove(); this.drivers.delete(v); const c = this.borrowed.get(v); if (c) { this.borrowed.delete(v); this.parked.restore(c); } }
  nearest(x: number, z: number, r: number, filter?: (v: Vehicle) => boolean) { let b: LiveVehicle | null = null, d = r; for (const v of this.set) { const q = Math.hypot(v.x - x, v.z - z); if (q < d && (!filter || filter(v))) { d = q; b = v; } } return b; }
  private tmp: Partial<ParkedInfo> = {};
  parkedNear(x: number, z: number, r: number, visit: (c: ParkedInfo) => void) { this.parked.near(x, z, r, (c) => visit(this.parked.info(c, this.tmp))); }
  takeParked(x: number, z: number, r: number) { let b: ParkedCar | null = null, d = r; this.parked.near(x, z, r, (c) => { const q = Math.hypot(c.x - x, c.z - z); if (q < d && !LOCKED.has(c.type)) { d = q; b = c; } }); return b ? this.promote(b) : null; }
  private promote(c: ParkedCar) { const l = this.parked.take(c); const v = this.spawn(c.type, { x: c.x, z: c.z, y: c.y, heading: (c.h * 180) / Math.PI, mode: 'parked', seed: c.seed, color: l.color, plate: l.plate, dirt: l.dirt, taxi: l.taxi }); this.borrowed.set(v, c); return v; }

  private lod(v: LiveVehicle) {
    const f = this.ctx.camera.position, vs = this.ctx.settings.viewScale; const big = v.info.length > 6.5 ? 1.7 : 1; const d = (v.dist = Math.hypot(v.x - f.x, v.y + 1 - f.y, v.z - f.z)); const h = v.lodNow; const D0 = (v.info.length > 6.5 ? 30 : 17) * vs * (h === 0 ? 1.12 : 1), D1 = 42 * big * vs * (h >= 0 && h < 2 ? 1.08 : 1), D2 = 460 * vs * (h === 2 ? 1.04 : 1);
    v.setLod(v.occupied || d < D0 ? 0 : d < D1 ? 1 : d < D2 ? 2 : -1, d < 60 * big);
  }
  update(dt: number) {
    const ctx = this.ctx; let i = 0; for (const v of [...this.set]) { try { const detail = v.occupied || v.dist < 55; if (v.mode === 'parked' && !v.occupied && !(v.dist < 45 && v.info.cls === 'carriage') && ((ctx.frame + v.id) & 7)) continue; v.update(Math.min(dt, 0.05), detail); if (v.occupied || ((ctx.frame + i++) & 3) === 0) this.lod(v); } catch (e) { console.error('[vehicles] ' + v.type, e); v.dispose(); } }
    for (const [v] of this.borrowed) if (!v.occupied && Math.abs(v.speed) < 0.2 && v.dist > 260 * ctx.settings.viewScale) v.dispose();
    this.lights(); this.people(); if (ctx.frame % 60 === 7) this.stand(); this.seekT -= dt; if (this.seekT <= 0) { this.seekT = 0.12; this.seek(); }
  }
  /** somebody at the wheel of every AI vehicle near the camera (crowd tier) */
  private people() {
    const ch = this.ctx.use<CharactersApi>('characters'); if (!ch?.crowd) return; const vs = this.ctx.settings.viewScale;
    for (const v of this.set) {
      let h = this.drivers.get(v); const want = (v.mode === 'kinematic' || v === this.cab) && !v.occupied && !!v.draw && v.dist < (h ? 48 : 42) * vs;
      if (!want) { if (h) { h.remove(); this.drivers.delete(v); } continue; }
      const c = v.info.cls, clip = c === 'bicycle' ? 'cycle' : c === 'kickscooter' ? 'idle' : c === 'tram' && ch.clips.tramDrive ? 'tramDrive' : 'drive'; const C = ch.clips[clip]; if (!C) continue;
      const seat = v.seat(0); seat.updateWorldMatrix(true, false); const yaw = Math.PI - v.h; const stand = c === 'kickscooter'; seat.localToWorld(_v.set(0, stand ? 0 : -(C.seatHeight ?? 0.45), stand ? 0 : c === 'bicycle' ? 0 : -0.3));
      if (!h) { const r = mulberry32(v.look.seed ^ 0x51ed), A = ch.archetypes; const pick = c === 'marshrutka' || c === 'bus' || c === 'tram' || c === 'trolleybus' || c === 'truck' ? /driver|marshrut|uncle|dyad|worker/i : /driver|uncle|dyad|man|woman|office|student|tourist|gopnik|girl|guy/i; const l = A.filter((a) => pick.test(a)); const L = l.length ? l : A; try { h = ch.crowd.add(ch.randomSpec(L[Math.floor(r() * L.length)], r), { x: _v.x, y: _v.y, z: _v.z, yaw }, clip, r()); } catch { continue; } this.drivers.set(v, h); }
      h.setTransform(_v.x, _v.y, _v.z, yaw);
    }
  }
  /** the cab horse waits at the kerb by the Opera's portico, on Lanzheronivska */
  private cab: LiveVehicle | null = null;
  private stand() { const f = this.ctx.focus, d = Math.hypot(f.x + 14, f.z - 335), R = 260 * this.ctx.settings.viewScale; if (!this.cab && d < R && this.ctx.terrain.ready && this.fleet.models.has('carriage')) this.cab = this.spawn('carriage', { x: -14, z: 335, heading: 276, mode: 'parked', seed: 1887 }); else if (this.cab && d > R + 60) { this.cab.dispose(); this.cab = null; } }
  private glow: RoadGlow | null = null;
  /** a real shader light only for the vehicle the player is in; everybody else has decals on the road */
  private lights() {
    (this.glow ??= new RoadGlow(this.ctx, this.fleet.group)).update(this.set);
    const L = this.ctx.use<LightsApi>('lights'); if (!L?.dynamic) return; for (const v of this.set) {
      const on = v.occupied && v.lights.head && v.dist < 170 && this.ctx.time.night > 0.2 && !!v.draw; let b = this.beams.get(v); if (!on) { if (b) { b.remove(); this.beams.delete(v); } continue; }
      if (!b) { b = L.dynamic({ color: new THREE.Color(v.look.seed % 5 < 2 ? 0xeaf1ff : 0xffe6b8), range: v.info.cls === 'tram' ? 34 : 42, cone: 0.44, intensity: 0 }); this.beams.set(v, b); }
      const p = v.info; v.object.localToWorld(b.position.set(0, 0.72, -p.length / 2 - 0.1)); b.direction.set(0, -0.075, -1).applyQuaternion(v.object.quaternion).normalize(); b.intensity = 1.25;
    }
  }
  /** offer the nearest car the player could get into */
  private seek() {
    if (!this.it) return; const P = this.ctx.player as PlayerApi, p = P.position; let best: ParkedCar | LiveVehicle | null = null, d = 2.1;
    if (P.mode === 'foot' && !P.mounted) {
      const near = (x: number, z: number, h: number, t: VehicleTypeInfo | undefined) => { if (!t) return 9; let m = 9; const s = Math.sin(h), c = Math.cos(h); const sides = t.doors.length ? t.doors : [{ x: -1.2, z: 0 }]; for (const q of sides) for (const k of [1, -1]) { const lx = q.x * k; m = Math.min(m, Math.hypot(x + lx * c - q.z * s - p.x, z + lx * s + q.z * c - p.z)); } return m; };
      this.parked.near(p.x, p.z, 6, (c) => { if (LOCKED.has(c.type) || c.flags & 4) return; const q = near(c.x, c.z, c.h, this.catalog[c.type]); if (q < d) { d = q; best = c; } });
      for (const v of this.set) if (v.dist < 24 && !v.occupied && (v.mode !== 'kinematic' || (v.info.cls === 'scooter' && v.speed < 0.3)) && !LOCKED.has(v.type) && Math.abs(v.speed) < 1.5) { const q = near(v.x, v.z, v.h, v.info); if (q < d) { d = q; best = v; } }
    }
    if (best === this.target) return; this.target = best; this.it.remove('vehicles:enter'); if (!best) return; const c = best as ParkedCar | LiveVehicle, t = this.catalog[c.type], T = L10N[this.ctx.settings.lang] ?? L10N.en; const two = /scooter|bicycle/.test(t.cls);
    this.it.add({ id: 'vehicles:enter', position: () => this.pos.copy(P.position), radius: 2, action: 'enterExit', priority: 2, label: `${two ? T[1] : T[0]} · ${t.name[this.ctx.settings.lang] ?? t.name.en}`, onUse: () => { if (this.target !== c) return; const v = c instanceof LiveVehicle ? c : this.promote(c); this.target = null; this.it!.remove('vehicles:enter'); if (!P.mount(v.mountable as Mountable)) v.mode = 'parked'; } });
  }
  stats() { const k = [0, 0, 0, 0]; for (const v of this.set) k[v.lodNow < 0 ? 3 : v.lodNow]++; const S: any = this.fleet.shadow; return { live: this.set.size, live0: k[0], live1: k[1], live2: k[2], beams: this.beams.size, instances: this.fleet.opaque.instanceCount, shadowInstances: S.instanceCount, shadowPasses: this.fleet.shadowPass.passes, shadowTris: Math.round(this.fleet.shadowPass.tris), opaqueDraws: (this.fleet.opaque as any)._multiDrawCount, tris: this.tris(), ...this.parked.stats() }; }
  /** triangles submitted in the last colour pass */
  private tris() { let n = 0; for (const m of [this.fleet.opaque, this.fleet.glass] as any[]) for (let i = 0; i < m._multiDrawCount; i++) n += m._multiDrawCounts[i] / 3; return Math.round(n); }
}
