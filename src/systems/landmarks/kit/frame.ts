// A Frame is a landmark's local coordinate system: origin + heading.
//   local +Z = the direction the FRONT faces (compass `heading`), local +X = to the right hand of someone standing in front
//   and looking AT the building, +Y up. Units metres.
import * as THREE from 'three';
import { geoToWorld, dirToHeading } from '@/shared/coords';
import type { SurfacePatch, StaticShape } from '@/core/api';

export class Frame {
  readonly x: number; readonly y: number; readonly z: number; readonly heading: number;
  /** local -> world */
  readonly matrix: THREE.Matrix4;
  private c: number; private s: number;
  constructor(x: number, y: number, z: number, heading: number) {
    this.x = x; this.y = y; this.z = z; this.heading = heading;
    const a = Math.PI - (heading * Math.PI) / 180;
    this.c = Math.cos(a); this.s = Math.sin(a);
    this.matrix = new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z);
  }
  static geo(lat: number, lon: number, heading: number, y = 0): Frame { const p = geoToWorld(lat, lon); return new Frame(p.x, y, p.z, heading); }
  /** Frame of a wall edge a->b of a footprint: origin in the middle of the edge, front = outward. `inside` = any point inside. */
  static edge(ax: number, az: number, bx: number, bz: number, inside: { x: number; z: number }, y = 0): Frame & { length: number } {
    let nx = bz - az, nz = -(bx - ax);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (nx * (mx - inside.x) + nz * (mz - inside.z) < 0) { nx = -nx; nz = -nz; }
    return Object.assign(new Frame(mx, y, mz, dirToHeading(nx, nz)), { length: Math.hypot(bx - ax, bz - az) });
  }
  toWorld(lx: number, lz: number): { x: number; z: number } { return { x: this.x + lx * this.c + lz * this.s, z: this.z - lx * this.s + lz * this.c }; }
  toLocal(wx: number, wz: number): { x: number; z: number } { const dx = wx - this.x, dz = wz - this.z; return { x: dx * this.c - dz * this.s, z: dx * this.s + dz * this.c }; }
  /** flat ring/polyline local -> world */
  ring(r: ArrayLike<number>): number[] { const o: number[] = []; for (let i = 0; i < r.length; i += 2) { const p = this.toWorld(r[i], r[i + 1]); o.push(p.x, p.z); } return o; }
  /** flat ring/polyline world -> local */
  ringLocal(r: ArrayLike<number>): number[] { const o: number[] = []; for (let i = 0; i < r.length; i += 2) { const p = this.toLocal(r[i], r[i + 1]); o.push(p.x, p.z); } return o; }

  // ── collision helpers: arguments in LOCAL space, y relative to frame.y
  poly(ring: ArrayLike<number>, y0: number, y1: number, tag = 'landmark'): StaticShape { return { kind: 'poly', ring: this.ring(ring), y0: this.y + y0, y1: this.y + y1, tag }; }
  rect(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tag = 'landmark'): StaticShape { return this.poly([x0, z0, x1, z0, x1, z1, x0, z1], y0, y1, tag); }
  circle(lx: number, lz: number, r: number, y0: number, y1: number, tag = 'landmark'): StaticShape { const p = this.toWorld(lx, lz); return { kind: 'circle', x: p.x, z: p.z, r, y0: this.y + y0, y1: this.y + y1, tag }; }
  segment(ax: number, az: number, bx: number, bz: number, thickness: number, y0: number, y1: number, tag = 'landmark'): StaticShape { const a = this.toWorld(ax, az), b = this.toWorld(bx, bz); return { kind: 'segment', ax: a.x, az: a.z, bx: b.x, bz: b.z, thickness, y0: this.y + y0, y1: this.y + y1, tag }; }
  /** walkable patch; h = constant or function of LOCAL (x,z), relative to frame.y */
  surface(ring: ArrayLike<number>, h: number | ((lx: number, lz: number) => number), thickness = 0.5, tag = 'landmark'): SurfacePatch {
    const at = typeof h === 'number' ? () => this.y + h : (x: number, z: number) => { const p = this.toLocal(x, z); return this.y + h(p.x, p.z); };
    return { ring: this.ring(ring), heightAt: at, thickness, tag };
  }
}
