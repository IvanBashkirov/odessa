// What the animals know about the world: ground, walls, threats, sounds. All services are optional and read at call time.
import type { GameContext } from '@/core/api';
import * as THREE from 'three';
import { mulberry32, hashStr, type Rng } from '@/shared/rng';
import type { Body, Herd } from './herd';

export interface Threat { x: number; z: number; r: number; /** strength 0..1 */ k: number; until: number; car?: boolean }
export const DEG = Math.PI / 180;
export const yawOf = (heading: number) => Math.PI - heading * DEG;
export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const rngOf = (s: string): Rng => mulberry32(hashStr(s));
const O = new THREE.Vector3(), V = new THREE.Vector3();

export class World {
  threats: Threat[] = []; pspeed = 0; still = 0; squat = false; px = 0; py = 0; pz = 0; h = 12; night = 0; private squatT = 0; private carT = 0; onFoot = true;
  constructor(public ctx: GameContext, public herd: Herd) { (ctx.bus as any).on('player:emote', (e: any) => { this.squatT = (e?.name ?? e?.emote ?? e) === 'squat' ? 1e9 : 0; }); }
  tick(dt: number) {
    const c = this.ctx, p = c.player; this.h = c.time.hours; this.night = c.time.night; const free = c.debug.freeCam || !p.object; const q = free ? c.camera.position : p.position, sp = free ? 0 : Math.hypot(p.velocity.x, p.velocity.z);
    this.pspeed += (sp - this.pspeed) * Math.min(1, dt * 8); this.px = q.x; this.py = free ? q.y - 1.7 : q.y; this.pz = q.z; this.onFoot = !free && p.mode === 'foot'; this.still = sp < 0.35 ? this.still + dt : 0; if (sp > 0.8) this.squatT = 0; this.squat = this.squatT > 0;
    const t = c.elapsed; this.threats = this.threats.filter((q) => q.until > t); this.carT -= dt;
    if (this.carT <= 0) { this.carT = 0.2; this.threats = this.threats.filter((q) => !q.car); const v = c.use<any>('vehicles'); if (v?.live) for (const a of v.live) { if (Math.abs(a.speed) < 1.5) continue; const o = a.object.position; if (Math.abs(o.x - c.focus.x) + Math.abs(o.z - c.focus.z) > 180) continue; this.threats.push({ x: o.x, z: o.z, r: 4.5 + Math.min(5, Math.abs(a.speed) * 0.35), k: 0.8, until: t + 0.25, car: true }); } }
  }
  scare(x: number, z: number, r: number, k = 1) { this.threats.push({ x, z, r, k, until: this.ctx.elapsed + 0.35 }); }
  /** nearest scary thing covering the point, else null. `nerve` 0..1: distance at which the running player counts */
  threat(x: number, z: number, y: number, playerR: number): Threat | null {
    let b: Threat | null = null; for (const t of this.threats) if (Math.hypot(t.x - x, t.z - z) < t.r) b = t; if (b) return b;
    if (playerR > 0 && this.onFoot && Math.abs(this.py - y) < 5 && Math.hypot(this.px - x, this.pz - z) < playerR) return { x: this.px, z: this.pz, r: playerR, k: 0.6, until: 0 }; return null;
  }
  dPlayer(b: { x: number; z: number }) { return Math.hypot(b.x - this.px, b.z - this.pz); }
  ground(x: number, z: number, y?: number, step = 0.5) { return y === undefined ? this.ctx.collision.groundAt(x, z) : this.ctx.collision.groundAt(x, z, y, step); }
  inside(x: number, z: number) { return !!this.ctx.use<any>('buildings')?.at?.(x, z); }
  /** free ground: no building, no car, nothing solid */
  open(x: number, z: number, r: number, y?: number) { if (this.inside(x, z)) return false; const g = y ?? this.ground(x, z); let hit = false; this.ctx.collision.query(x, z, r, (s) => { if ('y0' in s && s.y1 > g + 0.12 && s.y0 < g + 0.6) hit = true; }); return !hit; }
  /** distance to a wall along compass-free direction (dx,dz); r when none */
  wall(x: number, y: number, z: number, dx: number, dz: number, r: number) { const h = this.ctx.collision.raycast(O.set(x, y, z), V.set(dx, 0, dz), r); return h ? h.distance : r; }
  sound(kind: string, b: { x: number; y: number; z: number }, gain = 1, pitch = 1) { const d = Math.hypot(b.x - this.ctx.focus.x, b.z - this.ctx.focus.z); if (d < 220) try { this.ctx.use<any>('audio')?.oneShot(kind, new THREE.Vector3(b.x, b.y + 0.2, b.z), { gain, pitch }); } catch { /* audio is optional */ } }
  /** walk a body toward a point; returns metres left. Clip speed follows the feet. */
  go(b: Body, tx: number, tz: number, speed: number, dt: number, o: { turn?: number; r?: number; ghost?: boolean } = {}): number {
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); if (d < 0.03) return 0; const a = wrap(Math.atan2(dx, dz) - b.yaw), tr = (o.turn ?? 5) * dt; b.yaw = wrap(b.yaw + Math.max(-tr, Math.min(tr, a))); const v = speed * Math.max(0.15, 1 - Math.abs(a) * 0.55), st = Math.min(d, v * dt);
    const nx = b.x + Math.sin(b.yaw) * st, nz = b.z + Math.cos(b.yaw) * st; if (o.ghost) { b.x = nx; b.z = nz; } else { const m = this.ctx.collision.moveCircle(b.x, b.z, nx, nz, o.r ?? 0.12, b.y + 0.22, b.y + 0.4); b.x = m.x; b.z = m.z; (b as any).hit = m.hit; }
    b.rate = b.clip.stride ? (speed * b.clip.dur) / (b.clip.stride * b.scale) : 1; const g = this.ground(b.x, b.z, b.y + 0.1); b.y += (g - b.y) * Math.min(1, dt * 14); return d;
  }
}
