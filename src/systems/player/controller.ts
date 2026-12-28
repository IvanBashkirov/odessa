// The walker: a pure, fixed-step kinematic controller (no three.js scene, no input device, no camera),
// so the same code runs in the game and in the ?playertest=1 harness.
import * as THREE from 'three';
import type { CollisionApi, DynamicBody, GameContext, MoveResult } from '@/core/api';
import type { CollisionApiEx, Support } from '@/systems/collision/api';

export const RADIUS = 0.28;
export const HEIGHT = 1.75;
export const STEP_UP = 0.42;
const STEP_DOWN = 0.5;
export const SPEED = { walk: 1.95, jog: 3.9, sprint: 6.7, swim: 1.15, swimFast: 2.0 };
const G = 16, JUMP_V = 5.1;
const FIXED = 1 / 60;
const SWIM_IN = 1.38, SWIM_OUT = 1.2; // metres of water above the bottom
const TAN_SLIDE = Math.tan((45 * Math.PI) / 180), TAN_HOLD = Math.tan((36 * Math.PI) / 180);

/** ledges up to here are climbed by simply walking at them */
export const AUTO_CLIMB = 1.3;
/** statics that count as ground to climb onto by walking; cars, benches, counters and parapets need a deliberate jump */
const LEDGE = new Set(['kerb', 'platform', 'quay', 'granite', 'planter', 'steps', 'stairs', 'deck', 'pier', 'floor', 'low', 'ramp', 'plinth', 'terrace', 'concrete']);

export interface Intent {
  /** wish direction in the world, length 0..1 */
  x: number; z: number;
  sprint: boolean; jump: boolean; jumpHeld: boolean;
  /** compass radians the body must face (first person, talking); null = face the way we go */
  face: number | null;
}
export type WalkEvent =
  | { t: 'jump' } | { t: 'land'; speed: number } | { t: 'splash'; strength: number } | { t: 'stroke'; strength: number }
  | { t: 'step'; foot: 'L' | 'R' } | { t: 'mantle'; height: number };

export const angDiff = (a: number, b: number) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Walker {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** compass radians */
  yaw = 0;
  yawRate = 0;
  grounded = false; swimming = false; sliding = false;
  /** depth of water over the ground when wading */
  wade = 0;
  support: Support = { y: 0, kind: 'terrain' };
  /** visual y = pos.y + yOff: hides kerbs, treads and mode changes */
  yOff = 0;
  /** climb in progress 0..1, or -1 */
  climb = -1;
  climbFrom = new THREE.Vector3(); climbTo = new THREE.Vector3(); private climbDur = 1; private climbLow = false;
  /** knee dip after a landing, metres */
  dip = 0;
  /** in the water against something too high to climb by itself: Space hauls us up */
  canHaul = false;
  /** what we last bumped into (debug, tests) */
  get touching() { return this.lastHit?.tag ?? (this.lastHit ? '?' : null); }
  /** metres between footfalls; the body sets it from the clip in use */
  stepLength = 0;
  /** 0..2: phase of the gait, a foot lands at each integer */
  gait = 0;
  /** the animated body reports footfalls itself */
  externalGait = false;
  readonly body: DynamicBody = { x: 0, z: 0, r: RADIUS, y0: 0, y1: 0, tag: 'player', solid: true };
  events: WalkEvent[] = [];

  private acc = 0; private air = 0; private jumpBuf = 0; private sprintT = 0; private noSnap = 0;
  private bobV = 0; private bob = 0; private stroke = 0; private landSlow = 0; private wallT = 0; private pushT = 0;
  private lastHit: MoveResult | null = null;

  constructor(private ctx: GameContext, private waterLevel: (x: number, z: number, ground: number) => number | null) {}

  private get col(): CollisionApi & Partial<CollisionApiEx> { return this.ctx.collision as any; }
  private sup(x: number, z: number, yRef: number, step: number): Support {
    const c = this.col;
    if (c.supportAt) { const s = c.supportAt(x, z, yRef, step); return { y: s.y, kind: s.kind, tag: s.tag }; }
    return { y: c.groundAt(x, z, yRef, step), kind: 'terrain' };
  }
  private clear(x: number, z: number, y: number): boolean { return this.col.isClear?.(x, z, RADIUS * 0.85, y + 0.15, y + HEIGHT - 0.15, this.body) ?? true; }

  place(x: number, y: number, z: number, yaw?: number) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.yaw = yaw;
    this.yOff = this.dip = this.bob = this.bobV = 0; this.climb = -1; this.swimming = this.sliding = false; this.grounded = true; this.air = 0; this.acc = 0; this.sprintT = this.wade = this.landSlow = this.jumpBuf = 0;
    this.syncBody();
  }
  syncBody() {
    const b = this.body; b.x = this.pos.x; b.z = this.pos.z;
    b.y0 = this.swimming ? this.pos.y - 0.5 : this.pos.y; b.y1 = b.y0 + (this.swimming ? 0.8 : HEIGHT);
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  startClimb(to: THREE.Vector3, dur: number, low = false) {
    this.climbFrom.copy(this.pos); this.climbTo.copy(to); this.climbDur = Math.max(0.1, dur); this.climb = 0; this.climbLow = low;
    this.vel.set(0, 0, 0); this.sliding = false;
    const dx = to.x - this.pos.x, dz = to.z - this.pos.z;
    if (Math.hypot(dx, dz) > 0.05) this.yaw = Math.atan2(dx, -dz);
  }

  update(dt: number, it: Intent) {
    this.acc = Math.min(this.acc + dt, 0.12);
    if (it.jump) this.jumpBuf = 0.13;
    while (this.acc >= FIXED - 1e-9) { this.acc -= FIXED; this.tick(FIXED, it); }
  }
  /** fraction of a tick not simulated yet: draw position = pos + vel * lead, so motion is smooth at any refresh rate */
  get lead() { return this.climb >= 0 ? 0 : this.acc; }

  tick(dt: number, it: Intent) {
    this.jumpBuf -= dt; this.noSnap -= dt; this.landSlow = Math.max(0, this.landSlow - dt);
    this.yOff *= Math.exp(-dt * 14); if (Math.abs(this.yOff) < 1e-4) this.yOff = 0;
    this.dip *= Math.exp(-dt * 9);
    if (this.climb >= 0) this.tickClimb(dt); else if (this.swimming) this.tickSwim(dt, it); else this.tickFoot(dt, it);
    this.syncBody();
  }

  private tickClimb(dt: number) {
    this.climb += dt / this.climbDur;
    const k = Math.min(1, this.climb), a = this.climbFrom, b = this.climbTo;
    const e = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const up = e(k / 0.75), fw = this.climbLow ? e(k) : e((k - 0.45) / 0.55);
    this.pos.set(a.x + (b.x - a.x) * fw, a.y + (b.y - a.y) * up, a.z + (b.z - a.z) * fw);
    if (k >= 1) { this.climb = -1; this.swimming = false; this.grounded = true; this.vel.set(0, 0, 0); this.wade = 0; this.support = this.sup(this.pos.x, this.pos.z, this.pos.y, 0.3); }
  }

  /** Something to pull ourselves onto, right in front? */
  private tryMantle(dx: number, dz: number, maxH: number, dur?: number, auto = false): boolean {
    const l = Math.hypot(dx, dz); if (l < 0.1) return false;
    dx /= l; dz /= l;
    let best: { x: number; y: number; z: number } | null = null;
    for (const d of [RADIUS + 0.12, RADIUS + 0.3, RADIUS + 0.5]) {
      const x = this.pos.x + dx * d, z = this.pos.z + dz * d, s = this.sup(x, z, this.pos.y + maxH, 0);
      const h = s.y - this.pos.y;
      if (h < STEP_UP * 0.8 || h > maxH || (best && s.y <= best.y + 0.02)) continue;
      if (auto) { // walked into, not jumped at: only onto real ground with room to stand, never onto the top of a thin wall
        if (s.kind === 'static' && !LEDGE.has(s.tag ?? '')) continue;
        const f = this.sup(this.pos.x + dx * 1.15, this.pos.z + dz * 1.15, s.y + 0.45, 0);
        if (Math.abs(f.y - s.y) > 0.5) continue;
      }
      if (this.clear(x, z, s.y)) best = { x, y: s.y, z };
    }
    if (!best) return false;
    const h = best.y - this.pos.y;
    this.startClimb(new THREE.Vector3(best.x, best.y, best.z), dur ?? 0.28 + h * 0.3, h < 0.8);
    this.events.push({ t: 'mantle', height: h });
    return true;
  }

  private turnTo(target: number, rate: number, dt: number) {
    const d = angDiff(target, this.yaw), s = d * (1 - Math.exp(-dt * rate));
    this.yaw += s; this.yawRate += (s / dt - this.yawRate) * Math.min(1, dt * 12);
  }

  private slope(x: number, z: number) {
    const T = this.ctx.terrain, e = 0.8;
    return { gx: (T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), gz: (T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e) };
  }

  private tickFoot(dt: number, it: Intent) {
    const p = this.pos, v = this.vel;
    let wish = Math.hypot(it.x, it.z); const wx = wish > 1e-3 ? it.x / wish : 0, wz = wish > 1e-3 ? it.z / wish : 0; wish = Math.min(1, wish);

    // ── how fast do we want to go
    this.sprintT = it.sprint && wish > 0.5 ? this.sprintT + dt : 0;
    let target = wish * (it.sprint ? (this.sprintT > 0.9 ? SPEED.sprint : SPEED.jog) : SPEED.walk);
    if (this.wade > 0.15) target *= 1 - 0.74 * Math.min(1, (this.wade - 0.15) / 0.85);
    if (this.landSlow > 0) target *= 0.35;

    const onTerrain = this.grounded && this.support.kind === 'terrain';
    let g = { gx: 0, gz: 0 }, steep = 0;
    if (onTerrain) { g = this.slope(p.x, p.z); steep = Math.hypot(g.gx, g.gz); }
    this.sliding = onTerrain && steep > (this.sliding ? TAN_HOLD : TAN_SLIDE);

    if (this.grounded && !this.sliding) {
      if (wish > 0) { // hills and stairs: slower up, a little slower down when steep
        const a = 0.45, rise = onTerrain ? g.gx * wx + g.gz * wz
          : (this.sup(p.x + wx * a, p.z + wz * a, p.y, STEP_UP).y - this.sup(p.x - wx * a, p.z - wz * a, p.y, STEP_UP).y) / (2 * a);
        const s = Math.max(-1.2, Math.min(1.2, rise));
        target *= s > 0.06 ? 1 / (1 + 0.95 * (s - 0.06)) : s < -0.3 ? 1 / (1 + 0.5 * (-s - 0.3)) : 1;
      }
      const tx = wx * target, tz = wz * target, dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
      const cur = Math.hypot(v.x, v.z), braking = target < cur - 0.1;
      const a = (braking ? 13 : 9 + 2 * Math.min(1, cur)) * dt;
      if (d <= a) { v.x = tx; v.z = tz; } else { v.x += (dx / d) * a; v.z += (dz / d) * a; }
      v.y = 0;
    } else if (this.sliding) { // steep clay: gravity along the slope against friction, some steering, no climbing
      const n2 = 1 + steep * steep, k = (G * 0.8) / n2;
      v.x += (-g.gx * k + wx * wish * 2.2) * dt; v.z += (-g.gz * k + wz * wish * 2.2) * dt;
      const up = (v.x * g.gx + v.z * g.gz) / (steep || 1);
      if (up > 0) { v.x -= (g.gx / steep) * up * Math.min(1, dt * 10); v.z -= (g.gz / steep) * up * Math.min(1, dt * 10); }
      const s = Math.hypot(v.x, v.z), f = Math.exp(-dt * (s > 7 ? 3 : 0.9)); v.x *= f; v.z *= f; v.y = 0;
    } else { // air
      const a = 4.5 * dt, tx = wx * Math.max(target, Math.min(Math.hypot(v.x, v.z), SPEED.sprint) * wish), tz = wz * Math.max(target, Math.min(Math.hypot(v.x, v.z), SPEED.sprint) * wish);
      if (wish > 0) { const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz); if (d <= a) { v.x = tx; v.z = tz; } else { v.x += (dx / d) * a; v.z += (dz / d) * a; } }
      v.y -= G * (v.y > 0 && !it.jumpHeld ? 1.7 : 1) * dt; // short tap = short hop
      if (v.y < -45) v.y = -45;
      this.air += dt;
    }

    // ── jump / climb
    if (this.jumpBuf > 0 && (this.grounded || this.air < 0.12) && v.y <= 0.01 && !this.sliding && this.wade < 0.9) {
      this.jumpBuf = 0;
      const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      if ((this.lastHit || wish > 0) && this.tryMantle(wish > 0 ? wx : fx, wish > 0 ? wz : fz, 1.35)) return;
      v.y = JUMP_V; this.grounded = false; this.air = 1; this.noSnap = 0.12; this.events.push({ t: 'jump' });
    }

    // ── horizontal move
    const ox = p.x, oz = p.z, oy = p.y;
    const low = this.grounded ? STEP_UP : 0.22;
    const m = this.col.moveCircle(p.x, p.z, p.x + v.x * dt, p.z + v.z * dt, RADIUS, p.y + low, p.y + HEIGHT, this.body);
    p.x = m.x; p.z = m.z;
    this.lastHit = m.hit ? m : null;
    this.pushT = m.hit && this.grounded && wish > 0.3 && wx * m.nx + wz * m.nz < -0.5 ? this.pushT + dt * 2 : wish > 0.3 && this.grounded ? Math.max(0, this.pushT - dt * 0.1) : 0; // contact flickers from tick to tick
    if (m.hit && this.pushT > 0.25 && this.tryMantle(-m.nx, -m.nz, AUTO_CLIMB, undefined, true)) { this.pushT = 0; return; }
    if (m.hit) {
      const into = v.x * m.nx + v.z * m.nz; // drop only the part of the velocity that points into the wall
      if (into < 0) { v.x -= m.nx * into; v.z -= m.nz * into; }
      const real = Math.hypot(p.x - ox, p.z - oz) / dt, s = Math.hypot(v.x, v.z); // corners: never faster than we really move
      if (s > real + 0.3) { const k = (real + 0.3) / s; v.x *= k; v.z *= k; }
      if (!this.grounded && v.y < 3.5 && wish > 0.3 && wx * m.nx + wz * m.nz < -0.4 && this.tryMantle(-m.nx, -m.nz, 1.35)) return;
    }

    // ── vertical
    const s = this.sup(p.x, p.z, p.y, this.grounded ? STEP_UP : 0.12);
    if (this.grounded) {
      if (s.y > p.y + STEP_UP + 0.05) { // a wall of terrain
        p.x = ox; p.z = oz; v.x *= 0.2; v.z *= 0.2;
        if (wish > 0.3 && this.tryMantle(wx, wz, AUTO_CLIMB, undefined, true)) return;
      } else if (s.y >= p.y - STEP_DOWN) { this.yOff += p.y - s.y; p.y = s.y; this.support = s; } else { this.grounded = false; this.air = 0; this.noSnap = 0; v.y = 0; }
      if (onTerrain && s.kind === 'terrain') this.yOff *= 0.6; // terrain is smooth already; do not lag on hills
      this.yOff = Math.max(-0.45, Math.min(0.45, this.yOff));
    }
    if (!this.grounded) {
      let ny = p.y + v.y * dt;
      if (v.y > 0 && this.col.raycastEx) {
        const h = this.col.raycastEx(tmpO.set(p.x, p.y + 1, p.z), UP, 1.05 + v.y * dt, NOTERRAIN);
        if (h) { v.y = 0; ny = p.y; }
      }
      const f = v.y <= 0 && this.noSnap <= 0 ? this.sup(p.x, p.z, oy, 0.12) : null;
      if (f && ny <= f.y && f.y <= oy + 0.12) {
        const impact = -v.y;
        p.y = f.y; v.y = 0; this.grounded = true; this.support = f; this.air = 0;
        if (impact > 1.6) { this.events.push({ t: 'land', speed: impact }); this.dip = Math.min(0.3, impact * 0.025); this.gait = Math.ceil(this.gait); }
        if (impact > 9) { this.landSlow = 0.55; v.x *= 0.3; v.z *= 0.3; }
      } else p.y = ny;
    }

    // ── facing
    const sp = Math.hypot(v.x, v.z);
    if (it.face !== null) this.turnTo(it.face, 18, dt);
    else if (this.sliding && sp > 1) this.turnTo(Math.atan2(v.x, -v.z), 5, dt);
    else if (wish > 0.05) this.turnTo(Math.atan2(wx, -wz), this.grounded ? 11 - Math.min(4, sp * 0.7) : 3, dt);
    else this.yawRate *= Math.exp(-dt * 12);

    // ── water
    const lvl = this.waterLevel(p.x, p.z, s.y), depth = lvl === null ? 0 : lvl - (this.grounded ? p.y : s.y);
    const was = this.wade;
    this.wade = lvl === null ? 0 : Math.max(0, lvl - p.y);
    if (lvl !== null && depth > SWIM_IN && p.y < lvl - (this.grounded ? 0 : 0.9)) {
      const fall = Math.max(0, -v.y);
      this.events.push({ t: 'splash', strength: Math.min(1, 0.2 + fall / 12) });
      this.swimming = true; this.grounded = false; this.sliding = false;
      this.yOff = this.wade < 1.5 && fall < 1 ? -0.2 : -0.6; this.bob = 0; this.bobV = -Math.min(3, fall * 0.35); p.y = lvl; v.y = 0; this.wade = depth;
      return;
    }
    if (this.grounded && this.wade > 0.25 && was <= 0.25 && sp > 1) this.events.push({ t: 'splash', strength: 0.15 + sp * 0.03 });

    // ── footfalls
    if (!this.externalGait && this.grounded && !this.sliding && sp > 0.35) {
      const len = this.stepLength || 0.42 + sp * 0.21, before = Math.floor(this.gait);
      this.gait += (sp * dt) / len;
      if (Math.floor(this.gait) !== before) this.events.push({ t: 'step', foot: before & 1 ? 'R' : 'L' });
    }
  }

  private tickSwim(dt: number, it: Intent) {
    const p = this.pos, v = this.vel;
    const wish = Math.min(1, Math.hypot(it.x, it.z)), l = Math.hypot(it.x, it.z) || 1, wx = it.x / l, wz = it.z / l;
    // strokes: speed pulses, more so in a relaxed breaststroke
    this.stroke += dt * (wish > 0.1 ? (it.sprint ? 1.05 : 0.62) : 0.25);
    if (this.stroke >= 1) { this.stroke -= 1; if (wish > 0.1) this.events.push({ t: 'stroke', strength: it.sprint ? 0.8 : 0.4 }); }
    const pulse = 0.72 + 0.56 * Math.max(0, Math.sin(this.stroke * Math.PI * 2)) ** 1.5;
    const tgt = wish * (it.sprint ? SPEED.swimFast : SPEED.swim) * pulse;
    const k = 1 - Math.exp(-dt * (wish > 0 ? 1.9 : 0.9));
    v.x += (wx * tgt - v.x) * k; v.z += (wz * tgt - v.z) * k; v.y = 0;
    if (it.face !== null) this.turnTo(it.face, 5, dt); else if (wish > 0.05) this.turnTo(Math.atan2(wx, -wz), 2.6, dt); else this.yawRate *= Math.exp(-dt * 4);

    const m = this.col.moveCircle(p.x, p.z, p.x + v.x * dt, p.z + v.z * dt, RADIUS + 0.1, p.y - 0.35, p.y + 0.35, this.body);
    p.x = m.x; p.z = m.z; this.lastHit = m.hit ? m : null; this.canHaul = false;
    if (m.hit) {
      const into = v.x * m.nx + v.z * m.nz;
      if (into < 0) { v.x -= m.nx * into; v.z -= m.nz * into; }
      const facing = wish > 0.3 ? wx * m.nx + wz * m.nz < -0.3 : it.jump || it.jumpHeld;
      this.wallT = facing ? this.wallT + dt : 0;
      if (facing) {
        this.canHaul = this.wallT > 0.3;
        const ladder = m.tag === 'ladder';
        if (this.wallT > 0.15 && this.tryMantle(-m.nx, -m.nz, ladder ? 6 : 1.1, ladder ? 1.8 : undefined)) return;
        // higher quays: haul yourself up the tyre fenders, but you have to ask for it (Space) and it takes a while
        if ((this.jumpBuf > 0 || it.jumpHeld) && this.tryMantle(-m.nx, -m.nz, 4.5, 2.1)) return;
      }
    } else this.wallT = 0;
    // no wall geometry but a deck / quay slab right ahead (surface patch above the water)
    if (!m.hit && wish > 0.3 && this.tryMantleDeck(wx, wz, it)) return;

    const s = this.sup(p.x, p.z, p.y, 0.1);
    const lvl = this.waterLevel(p.x, p.z, Math.min(s.y, p.y - 0.01));
    if (lvl === null || lvl - s.y < SWIM_OUT) {
      this.swimming = false; this.grounded = true; this.support = s;
      this.yOff = -0.25; // rise out of the water instead of popping up
      p.y = s.y; this.wade = Math.max(0, (lvl ?? s.y) - s.y);
      return;
    }
    // float: spring to the (waving) surface
    this.bobV += (-this.bob * 14 - this.bobV * 3.2) * dt; this.bob += this.bobV * dt;
    p.y += (lvl - p.y) * (1 - Math.exp(-dt * 6));
    this.wade = lvl - s.y;
  }
  private tryMantleDeck(wx: number, wz: number, it: Intent): boolean {
    const x = this.pos.x + wx * 0.6, z = this.pos.z + wz * 0.6, s = this.sup(x, z, this.pos.y + (it.jumpHeld ? 4.5 : 1.05), 0);
    if (s.kind === 'terrain' || s.y < this.pos.y + 0.05) return false;
    return this.tryMantle(wx, wz, it.jumpHeld ? 4.5 : 1.1, it.jumpHeld && s.y - this.pos.y > 1.1 ? 2.1 : undefined);
  }
  /** vertical displacement of the floating body */
  get floatOffset() { return this.bob; }
}
const UP = new THREE.Vector3(0, 1, 0), tmpO = new THREE.Vector3(), NOTERRAIN = { terrain: false };
