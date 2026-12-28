// Third person, first person, vehicle chase and the idle "postcard" camera.
import * as THREE from 'three';
import type { DynamicBody, GameContext, RayHit, StaticShape } from '@/core/api';
import type { CollisionApiEx } from '@/systems/collision/api';
import type { InputApiEx } from '@/systems/input/api';
import { mulberry32 } from '@/shared/rng';
import type { Mountable } from './api';
import { angDiff, type Walker } from './controller';

const UP = new THREE.Vector3(0, 1, 0);
const THIN = new Set(['tree', 'lamp', 'pole', 'fence', 'railing', 'bench', 'sign', 'bin', 'wire', 'ladder', 'player', 'gate', 'laundry', 'play', 'sport', 'rack', 'flag', 'table', 'bollard', 'planter', 'hedge', 'pump']);
/** the vehicle we sit in: never an obstacle for its own camera */
let own: unknown = null;
/** things a camera may pass behind without jumping forward (it still never stops inside them, see `clearLens`) */
const ignoreThin = (s: StaticShape | DynamicBody) => {
  if (!('kind' in s)) return s.tag !== 'vehicle' || (own !== null && s.ref === own);
  if (s.tag && THIN.has(s.tag)) return true;
  return (s.kind === 'circle' && s.r < 0.35) || s.y1 - s.y0 < 0.9;
};
const RAY = { skip: ignoreThin, dynamics: true };
/** distance from a point to a static's outline in plan, 0 inside */
const planDist = (s: StaticShape, x: number, z: number): number => {
  if (s.kind === 'circle') return Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r);
  const seg = (ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(ax + dx * t - x, az + dz * t - z); };
  if (s.kind === 'segment') return Math.max(0, seg(s.ax, s.az, s.bx, s.bz) - s.thickness / 2);
  const r = s.ring; let d = Infinity, inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    d = Math.min(d, seg(r[j], r[j + 1], r[i], r[i + 1]));
    if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  }
  return inside ? 0 : d;
};
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
const dirOf = (yaw: number, pitch: number, out: THREE.Vector3) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

export interface CamTarget {
  walker: Walker; mounted: Mountable | null;
  /** interpolated visual feet position */
  feet: THREE.Vector3;
  /** heading of the mounted object, radians */
  mountYaw: number;
}

export class Cameras {
  /** look direction, compass radians / radians up */
  yaw = 0; pitch = -0.12;
  mode: 'third' | 'first' = 'third';
  idle = false;
  /** the body is too close to the lens to be drawn */
  hideBody = false;
  /** base field of view, from the settings menu */
  baseFov = 60;
  private want = 3.7; private dist = 3.7; private room = 1;
  private pivot = new THREE.Vector3(); private pivotV = 0; private has = false;
  private fov = 60; private sinceLook = 9; private offYaw = 0; private chaseYaw = 0; private back = 0; private carDist = 1;
  private shot: Shot | null = null; private shotT = 0; private rnd = mulberry32(20260824); private blend = 0;
  private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion();
  private trees: Crown[] = []; private sheets: { ax: number; az: number; bx: number; bz: number; y: number }[] = []; private treeT = 0; private treeX = 1e9; private treeZ = 1e9; private leaf = 99; private up = 0; private roof = false; private roofT = 0;
  private lastMount: Mountable | null = null; private bobY = 0; private lean = 0;

  constructor(private ctx: GameContext) {
    const d = Number(localStorage.getItem('odessa.camdist')); if (d >= 1.6 && d <= 9) this.want = this.dist = d;
    // the settings screen announces changes on the bus, but its stored value was announced before we existed
    try { const f = Number(JSON.parse(localStorage.getItem('odessa.ui') || '{}').fov); if (f > 30 && f < 110) this.baseFov = this.fov = f; } catch { /* corrupt store */ }
  }
  reset(yaw: number, pitch = -0.1) { this.yaw = this.chaseYaw = yaw; this.pitch = pitch; this.has = false; this.offYaw = 0; this.idle = false; this.shot = null; this.dist = this.want; this.room = 1; this.up = 0; }

  private ray(o: THREE.Vector3, d: THREE.Vector3, max: number): RayHit | null {
    const c = this.ctx.collision as unknown as CollisionApiEx;
    return c.raycastEx ? c.raycastEx(o, d, max, RAY) : c.raycast(o, d, max);
  }

  /** how far the camera can go from `o` along `d`: a fat ray (centre + four corners of the near plane) */
  private free(o: THREE.Vector3, d: THREE.Vector3, max: number): number {
    const right = v1.crossVectors(d, UP).normalize(), up = v2.crossVectors(right, d);
    let best = max;
    const c = this.ray(o, d, max + 0.25); if (c) best = Math.min(best, c.distance - 0.25);
    for (let i = 0; i < 4; i++) {
      const sx = (i & 1 ? 1 : -1) * 0.24, sy = (i & 2 ? 1 : -1) * 0.16;
      const a = v3.copy(o).addScaledVector(right, sx * 0.3).addScaledVector(up, sy * 0.3);
      const to = v4.copy(o).addScaledVector(d, max).addScaledVector(right, sx).addScaledVector(up, sy).sub(a), l = to.length();
      const h = this.ray(a, to.multiplyScalar(1 / l), l + 0.1);
      if (h) best = Math.min(best, (h.distance / l) * max - 0.12);
    }
    return Math.max(0.05, best);
  }

  /** crowns around the player; leaves are not in the collision world */
  private seeTrees(dt: number, x: number, z: number) {
    if ((this.treeT -= dt) > 0 && Math.hypot(x - this.treeX, z - this.treeZ) < 2) return;
    this.treeT = 1; this.treeX = x; this.treeZ = z; this.trees.length = 0;
    this.sheets.length = 0;
    for (const y of this.ctx.use<{ near?(x: number, z: number, r: number): { lines: { a: number[]; b: number[] }[] }[] }>('courtyards')?.near?.(x, z, 6) ?? []) for (const l of y.lines) this.sheets.push({ ax: l.a[0], az: l.a[2], bx: l.b[0], bz: l.b[2], y: Math.max(l.a[1], l.b[1]) });
    this.ctx.use<VegetationLike>('vegetation')?.treesNear?.(x, z, 16, (t) => {
      const lo = t.y + (t.crownBase ?? t.height * 0.3), hi = t.y + t.height;
      if (hi > lo) this.trees.push({ x: t.x, z: t.z, y: (lo + hi) / 2, ry: (hi - lo) / 2 + 0.15, r: t.crownRadius * 0.95 + 0.15 });
    });
  }
  /** how far back from `o` the lens may go before it is among leaves; crowns that already surround `o` do not count */
  private leaves(o: THREE.Vector3, d: THREE.Vector3, max: number, min: number): number {
    let best = max;
    for (const c of this.trees) {
      // ray against an ellipsoid, in the space where it is a unit sphere
      const ex = (o.x - c.x) / c.r, ey = (o.y - c.y) / c.ry, ez = (o.z - c.z) / c.r, ux = d.x / c.r, uy = d.y / c.ry, uz = d.z / c.r;
      const A = ux * ux + uy * uy + uz * uz, B = ex * ux + ey * uy + ez * uz, C0 = ex * ex + ey * ey + ez * ez - 1, D = B * B - A * C0;
      if (C0 <= 0 || D <= 0) continue;
      const t = (-B - Math.sqrt(D)) / A;
      if (t > 0 && t < best) best = t - 0.1;
    }
    for (const l of this.sheets) { // a vertical sheet under a washing line
      const ux = l.bx - l.ax, uz = l.bz - l.az, den = d.x * uz - d.z * ux; if (Math.abs(den) < 1e-6) continue;
      const wx = l.ax - o.x, wz = l.az - o.z, t = (wx * uz - wz * ux) / den, k = (wx * d.z - wz * d.x) / den, y = o.y + d.y * t;
      if (t > 0 && t < best && k > 0 && k < 1 && y < l.y + 0.1 && y > l.y - 1.7) best = t - 0.2;
    }
    return Math.min(max, Math.max(min, best));
  }
  /** shorten the arm until the lens is outside trunks, posts, stalls and their awnings */
  private clearLens(o: THREE.Vector3, d: THREE.Vector3, f: number): number {
    near.length = 0;
    this.ctx.collision.query(o.x + d.x * f, o.z + d.z * f, 1.2, visitNear);
    if (!near.length) return f;
    for (let k = 0; k < 14 && f > 0.35; k++) {
      const x = o.x + d.x * f, y = o.y + d.y * f, z = o.z + d.z * f; let hit = false;
      for (const s of near) {
        const stall = s.tag === 'stall' || s.tag === 'kiosk'; // counters carry an awning that is not in the collision world
        if (y < s.y0 - 0.1 || y > (stall ? Math.max(s.y1, s.y0 + 2.7) : s.y1) + 0.1) continue;
        if (planDist(s, x, z) < (stall ? 0.4 : s.kind === 'circle' ? 0.17 : 0.04)) { hit = true; break; }
      }
      if (!hit) break;
      f -= 0.18;
    }
    return Math.max(0.3, f);
  }
  /** something overhead (arch, gallery, awning, hall)? checked a few times a second */
  private overhead(dt: number): boolean {
    if ((this.roofT -= dt) < 0) { this.roofT = 0.15; const h = this.ray(this.pivot, UP, 2.6); this.roof = !!h && h.normal.y < 0.5; }
    return this.roof;
  }

  update(dt: number, t: CamTarget) {
    own = t.mounted?.ref ?? null;
    this.seeTrees(dt, t.feet.x, t.feet.z);
    const inp = this.ctx.input as InputApiEx, cam = this.ctx.camera;
    if (inp.lookX || inp.lookY) this.sinceLook = 0; else this.sinceLook += dt;

    // ── idle postcards
    const still = t.mounted ? Math.abs(t.mounted.speed) < 0.4 || !t.mounted.drive : t.walker.speed < 0.1 && t.walker.grounded;
    const force = this.ctx.debug.params.get('idlecam') === '1';
    if (((inp.idle ?? 0) > 60 || force) && still && !inp.captured && !this.idle) { this.idle = true; this.shot = null; this.blend = 0; this.from.copy(cam.position); this.fromQ.copy(cam.quaternion); }
    if (this.idle && !force && ((inp.idle ?? 0) < 0.5 || !still || inp.captured)) { this.idle = false; this.shot = null; this.has = false; }
    if (this.idle) { this.updateIdle(dt, t); return; }

    if (t.mounted !== this.lastMount) {
      if (t.mounted) { this.offYaw = angDiff(this.yaw, t.mountYaw); this.chaseYaw = t.mountYaw; this.sinceLook = 0.6; }
      this.lastMount = t.mounted;
    }
    if (inp.zoom) {
      if (this.mode === 'first' && inp.zoom < 0) { this.mode = 'third'; this.want = 1.8; } else if (this.mode === 'third') {
        this.want *= Math.pow(0.88, inp.zoom);
        if (this.want < 1.4) { this.want = 1.6; this.mode = 'first'; }
        this.want = Math.min(9, this.want);
      }
      try { localStorage.setItem('odessa.camdist', this.want.toFixed(2)); } catch { /* private mode */ }
    }
    if (t.mounted && t.mounted.kind !== 'seat') this.vehicle(dt, t, t.mounted, inp); else this.foot(dt, t, inp);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  // ───────────────────────────────────────────── on foot (and on benches)
  private foot(dt: number, t: CamTarget, inp: InputApiEx) {
    const w = t.walker, cam = this.ctx.camera, seat = t.mounted;
    this.yaw += inp.lookX; this.pitch = Math.max(-1.25, Math.min(1.0, this.pitch - inp.lookY));
    // pads and thumbs: let the view drift behind the walker when it is left alone
    if (inp.device !== 'keyboard' && this.sinceLook > 1.2 && w.speed > 1 && !seat) {
      const d = angDiff(w.yaw, this.yaw);
      if (Math.abs(d) < 2.4) this.yaw += d * (1 - Math.exp(-dt * 0.9 * Math.min(1, w.speed / 3)));
    }
    const eye = seat ? 0.78 : w.swimming ? 0.42 : 1.56 - w.dip;
    const px = t.feet.x, pz = t.feet.z, py = t.feet.y + eye;
    if (!this.has || Math.hypot(px - this.pivot.x, pz - this.pivot.z) > 6) { this.pivot.set(px, py, pz); this.pivotV = 0; this.has = true; } else {
      this.pivot.x = px; this.pivot.z = pz;
      if (w.grounded && dt > 0) { // critically damped spring: stairs become a ramp, landings a curve
        const om = 2 / 0.15, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch = this.pivot.y - py, tmp = (this.pivotV + om * ch) * dt;
        this.pivotV = (this.pivotV - om * tmp) * ex; this.pivot.y = py + (ch + tmp) * ex;
      } else { const y0 = this.pivot.y; this.pivot.y = damp(y0, py, 26, dt); if (dt > 0) this.pivotV = (this.pivot.y - y0) / dt; }
      const c = Math.max(py - 0.7, Math.min(py + 0.7, this.pivot.y));
      if (c !== this.pivot.y) this.pivot.y = c;
    }
    const run = Math.max(0, Math.min(1, (w.speed - 3.5) / 3));
    this.fov = damp(this.fov, this.baseFov + run * 7, 4, dt);
    const d = dirOf(this.yaw, this.pitch, vd);

    if (this.mode === 'first') {
      // a breath of head bob, tied to the actual footfalls
      const b = w.grounded && !seat ? Math.min(1, w.speed / 2) : 0;
      this.bobY = damp(this.bobY, b, 8, dt);
      const s = Math.sin(w.gait * Math.PI);
      cam.position.copy(this.pivot); cam.position.y += (seat ? 0 : 0.06) + Math.abs(s) * 0.028 * this.bobY - 0.014 * this.bobY;
      cam.position.addScaledVector(v1.set(Math.cos(this.yaw), 0, Math.sin(this.yaw)), Math.sin(w.gait * Math.PI) * 0.012 * this.bobY);
      this.lean = damp(this.lean, Math.max(-0.02, Math.min(0.02, -w.yawRate * 0.004)), 6, dt);
      this.aim(cam.position, d, this.lean);
      this.hideBody = true;
      return;
    }

    // over the right shoulder, less so when the walls are close
    const shoulder = 0.34 * Math.min(1, this.dist / 2.4), right = vr.set(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const o = vo.copy(this.pivot);
    // in a tight place raise the pivot slightly so the back of the head does not fill the screen
    o.y += 0.12 * (1 - this.room);
    const side = this.free(o, right, shoulder + 0.01);
    o.addScaledVector(right, Math.min(shoulder, side));
    const back = vb.copy(d).negate();
    if (this.up > 0.01) dirOf(this.yaw, Math.max(-1.25, this.pitch - 0.62 * this.up), back).negate();
    // looking up from the ground: shorten the boom instead of digging into the pavement
    // arches, galleries, market halls: close in over the shoulder
    const roof = this.overhead(dt), reach = roof ? Math.min(this.want, 2.2) : this.want;
    const want = reach * (this.pitch > 0.05 ? 1 - Math.min(0.55, (this.pitch - 0.05) * 0.8) : 1) * (w.swimming ? 1.15 : 1);
    let f = Math.min(want, this.free(o, back, want));
    // our back is against a car, a fence, a wall: look over it from above rather than from inside our own head
    if (f < 1.35 || this.up > 0.01) {
      const low = this.up > 0.01 ? this.free(o, vc.copy(d).negate(), want) : f;
      const high = low < 1.35 && !roof ? this.free(o, dirOf(this.yaw, Math.max(-1.25, this.pitch - 0.62), vc).negate(), want) : 0;
      this.up = damp(this.up, low < 1.35 ? (high > low + 0.35 ? 1 : 0) : low > 1.9 ? 0 : this.up, 5, dt);
      if (this.up < 0.01) this.up = 0;
    }
    this.leaf = damp(Math.min(this.leaf, want + 0.5), this.leaves(o, back, want, 1.3), 7, dt);
    f = this.clearLens(o, back, Math.min(f, this.leaf));
    this.room = damp(this.room, Math.min(1, f / 2.2), 5, dt);
    // pull in at once, ease out
    this.dist = f < this.dist ? damp(this.dist, f, 30, dt) : damp(this.dist, f, 3.2, dt);
    this.dist = this.clearLens(o, back, Math.min(this.dist, f + 0.1)); // `free` keeps some margin: never leave the lens inside a wall
    cam.position.copy(o).addScaledVector(back, this.dist);
    this.lift(cam.position, 0.22);
    if (this.up > 0.01) this.aim(cam.position, vd.lerp(vc.copy(this.pivot).sub(cam.position).normalize(), 0.65 * this.up).normalize(), 0); else this.aim(cam.position, d, 0);
    this.hideBody = this.dist < 0.62;
  }

  private lift(p: THREE.Vector3, m: number) {
    const g = this.ctx.terrain.heightAt(p.x, p.z);
    // only when we are above ground anyway (tunnels, underpasses are below the terrain)
    if (p.y < g + m && p.y > g - 2.5) p.y = g + m;
    const sea = this.ctx.use<{ levelAt(x: number, z: number): number | null }>('sea');
    const l = sea?.levelAt ? sea.levelAt(p.x, p.z) : this.ctx.terrain.waterAt(p.x, p.z) === 1 ? 0 : null;
    if (l !== null && l !== undefined && p.y < l + 0.3 && p.y > l - 3) p.y = l + 0.3;
  }
  private aim(p: THREE.Vector3, d: THREE.Vector3, roll: number) {
    const cam = this.ctx.camera;
    cam.up.copy(UP); cam.lookAt(v1.copy(p).add(d));
    if (roll) cam.rotateZ(roll);
  }

  // ───────────────────────────────────────────── vehicles
  private vehicle(dt: number, t: CamTarget, m: Mountable, inp: InputApiEx) {
    const cam = this.ctx.camera, o = m.object, v = Math.abs(m.speed), rear = inp.down('lookBack');
    this.offYaw += inp.lookX; this.pitch = Math.max(-1.1, Math.min(0.6, this.pitch - inp.lookY));
    const kSpeed = Math.min(1, v / 36);
    this.fov = damp(this.fov, this.baseFov + 17 * Math.pow(kSpeed, 1.3), 3, dt);

    if (this.mode === 'first' && m.camera.firstPerson) {
      if (m.drive && this.sinceLook > 1.6 && v > 2) { this.offYaw = damp(this.offYaw, 0, 2.2, dt); this.pitch = damp(this.pitch, -0.04, 1.2, dt); }
      this.offYaw = Math.max(-2.7, Math.min(2.7, angDiff(this.offYaw, 0)));
      o.updateWorldMatrix(true, false);
      cam.position.copy(m.camera.firstPerson).applyMatrix4(o.matrixWorld);
      this.yaw = t.mountYaw + this.offYaw + (rear ? Math.PI : 0);
      this.aim(cam.position, dirOf(this.yaw, this.pitch, vd), 0);
      this.hideBody = true; this.has = false; return;
    }
    // the chase yaw lags behind the car, more at low speed; when the player looks around it stays put relative to the car
    const reverse = m.speed < -1.5 && !!m.drive;
    this.chaseYaw += angDiff(t.mountYaw, this.chaseYaw) * (1 - Math.exp(-dt * (reverse ? 1.2 : 2.2 + kSpeed * 5)));
    if (m.drive && this.sinceLook > 1.4 && v > 2) { this.offYaw = damp(angDiff(this.offYaw, 0), 0, 2.4, dt); this.pitch = damp(this.pitch, -0.13, 1.1, dt); }
    this.back = rear ? Math.PI : 0;
    this.yaw = this.chaseYaw + this.offYaw + this.back;

    const h = m.camera.height, px = o.matrixWorld.elements[12], py = o.matrixWorld.elements[13], pz = o.matrixWorld.elements[14];
    if (!this.has || Math.hypot(px - this.pivot.x, pz - this.pivot.z) > 12) { this.pivot.set(px, py + h * 0.72, pz); this.has = true; }
    this.pivot.x = px; this.pivot.z = pz; this.pivot.y = damp(this.pivot.y, py + h * 0.72, 9, dt);
    const d = dirOf(this.yaw, this.pitch, vd), back = vb.copy(d).negate();
    const zoom = Math.max(0.7, Math.min(1.8, this.want / 3.7)), want = m.camera.distance * zoom * (1 + 0.16 * kSpeed);
    this.carDist = damp(this.carDist, Math.min(want, this.free(this.pivot, back, want)), 5, dt);
    let f = this.free(this.pivot, back, this.carDist);
    this.leaf = damp(Math.min(this.leaf, want + 1), this.leaves(this.pivot, back, want, Math.min(want, 3.4)), 5, dt);
    f = this.clearLens(this.pivot, back, Math.min(f, this.leaf)); if (f < this.carDist) this.carDist = f;
    cam.position.copy(this.pivot).addScaledVector(back, this.carDist); cam.position.y += h * 0.28;
    this.lift(cam.position, 0.35);
    this.aim(cam.position, vd.copy(this.pivot).addScaledVector(UP, h * 0.12).sub(cam.position).normalize(), 0);
    this.dist = this.want; this.hideBody = false;
  }

  // ───────────────────────────────────────────── idle: slow orbits that show the place off
  private updateIdle(dt: number, t: CamTarget) {
    const cam = this.ctx.camera, head = va.copy(t.feet); head.y += 1.35;
    this.shotT += dt; this.blend = Math.min(1, this.blend + dt / 3.5);
    if (!this.shot || this.shotT > this.shot.dur) { this.shot = this.pickShot(head, t) ?? { az: this.yaw + Math.PI, r: 2.6, h: 0.5, w: 0.04, dur: 6, ahead: 0, fov: 50 }; this.shotT = 0; }
    const s = this.shot, a = s.az + s.w * this.shotT;
    const p = vo.set(head.x + Math.sin(a) * s.r, head.y + s.h, head.z - Math.cos(a) * s.r);
    this.lift(p, 0.4);
    const dir = vb.copy(p).sub(head), L = dir.length(); dir.multiplyScalar(1 / L);
    const f = this.free(head, dir, L);
    if (f < L * 0.7) this.shotT = 1e9; // walked into a wall: cut to another view next frame
    p.copy(head).addScaledVector(dir, f);
    // look past the figure: it sits in the lower third, the city takes the rest
    const tgt = vd.copy(head).addScaledVector(dir, -s.ahead); tgt.y += s.r * 0.1;
    m4.lookAt(p, tgt, UP); q1.setFromRotationMatrix(m4);
    const first = this.blend < 1, e = this.blend * this.blend * (3 - 2 * this.blend);
    if (first) { cam.position.lerpVectors(this.from, p, e); cam.quaternion.slerpQuaternions(this.fromQ, q1, e); } else { cam.position.copy(p); cam.quaternion.copy(q1); }
    this.fov = damp(this.fov, s.fov, first ? 1 : 100, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.hideBody = false;
  }
  /** is the lens, or the last half of its view of the figure, inside a tree crown? (crowns are not in the collision world) */
  private inCrown(head: THREE.Vector3, a: number, r: number, h: number): boolean {
    const veg = this.ctx.use<VegetationLike>('vegetation');
    if (!veg?.treesNear) return false;
    let hit = false;
    for (const f of [0.55, 0.8, 1]) {
      const x = head.x + Math.sin(a) * r * f, y = head.y + h * f, z = head.z - Math.cos(a) * r * f;
      veg.treesNear(x, z, 9, (t) => {
        if (hit || y > t.y + t.height + 0.5 || y < t.y + (t.crownBase ?? t.height * 0.28) - 0.3) return;
        if (Math.hypot(t.x - x, t.z - z) < t.crownRadius + 0.6) hit = true;
      });
      if (hit) return true;
    }
    return false;
  }
  private pickShot(head: THREE.Vector3, t: CamTarget): Shot | null {
    const base = t.mounted ? t.mounted.camera.distance : 0;
    let best: Shot | null = null, bs = -1;
    for (let i = 0; i < 14; i++) {
      const r = base + 3 + this.rnd() ** 1.6 * 22, h = this.rnd() < 0.35 ? -0.7 + this.rnd() * 0.5 : r * (0.08 + this.rnd() * 0.42), az = this.rnd() * Math.PI * 2, w = (this.rnd() < 0.5 ? -1 : 1) * (0.022 + 0.05 / Math.sqrt(r));
      if ([0, 4, 8, 12, 16].some((s) => this.inCrown(head, az + w * s, r, h))) continue;
      const ok = [0, 7, 14].every((s) => { const a = az + w * s, d = va2.set(Math.sin(a) * r, h, -Math.cos(a) * r), L = d.length(); return !this.ray(head, d.multiplyScalar(1 / L), L); });
      if (!ok) continue;
      // prefer long views behind the figure
      const a = az + w * 7, hit = this.ray(head, va2.set(-Math.sin(a), 0.03, Math.cos(a)), 400), score = (hit ? hit.distance : 400) / 400 + r / 40 + this.rnd() * 0.5;
      if (score > bs) { bs = score; best = { az, r, h, w, dur: 13 + this.rnd() * 5, ahead: r * 0.5, fov: r > 12 ? 42 : 50 }; }
    }
    return best;
  }
}
interface VegetationLike { treesNear?(x: number, z: number, r: number, visit: (t: { x: number; y: number; z: number; height: number; crownRadius: number; crownBase?: number }) => void): void }
interface Crown { x: number; z: number; y: number; ry: number; r: number }
const near: StaticShape[] = [], visitNear = (s: StaticShape | DynamicBody) => { if ('kind' in s) near.push(s); };
interface Shot { az: number; r: number; h: number; w: number; dur: number; ahead: number; fov: number }
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), vd = new THREE.Vector3(), vc = new THREE.Vector3(), vr = new THREE.Vector3(), vo = new THREE.Vector3(), vb = new THREE.Vector3(), va = new THREE.Vector3(), va2 = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion();
