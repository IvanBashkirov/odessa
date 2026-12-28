// Which water can the camera see at all? Rays over the bare ground (no buildings: errs on the side of "visible") to the first sea sample in sight.
import type * as THREE from 'three';

const N = 48, TAU = Math.PI * 2;
export class Sight {
  /** distance to the nearest visible water per azimuth sector (0 = +x, turning toward +z); Infinity = none */
  readonly dist = new Float32Array(N).fill(0);
  /** bumps whenever `dist` changed */
  version = 0;
  private x = Infinity; private y = 0; private z = 0; private next = N; private ground: (x: number, z: number) => number; private coast: (x: number, z: number) => number;
  constructor(ground: (x: number, z: number) => number, coast: (x: number, z: number) => number) { this.ground = ground; this.coast = coast; }
  reset() { this.x = Infinity; }
  update(c: THREE.Vector3) {
    const m = Math.hypot(c.x - this.x, c.z - this.z) + Math.abs(c.y - this.y) * 4;
    if (m > 12 && this.next >= N) { this.x = c.x; this.y = c.y; this.z = c.z; this.next = 0; if (!(m < 80)) while (this.next < N) this.ray(this.next++); }
    else if (this.next < N) for (let k = 0; k < 8 && this.next < N; k++) this.ray(this.next++);
    else return;
    this.version++;
  }
  private ray(i: number) {
    const a = (i / N) * TAU, ca = Math.cos(a), sa = Math.sin(a), y = Math.max(this.y, 0.5); let top = -Infinity, out = Infinity;
    for (let d = 2; d < 26000; d += Math.max(6, d * 0.05)) {
      const x = this.x + ca * d, z = this.z + sa * d;
      if (this.coast(x, z) > -8) { if (-y / d >= top) { out = d; break; } } // 8 m of slack: wet sand belongs to the sea mesh
      else { const s = (this.ground(x, z) - 1 - y) / d; if (s > top) top = s; }
    }
    this.dist[i] = out;
  }
  /** can something of radius r standing in or at the water at x,z be seen? */
  seen(x: number, z: number, r: number): boolean {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (!(d < 1e9) || d < r * 1.3 + 40) return true;
    const mid = (Math.atan2(dz, dx) / TAU) * N, half = (Math.asin(Math.min(1, r / d)) / TAU) * N + 1;
    for (let i = Math.floor(mid - half); i <= Math.ceil(mid + half); i++) if (this.dist[((i % N) + N) % N] * 0.8 < d + r + 60) return true;
    return false;
  }
  /** nearest water inside the camera's horizontal field of view */
  nearestInView(cam: THREE.PerspectiveCamera): number {
    const e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], h = Math.hypot(fx, fz), tv = Math.tan((cam.fov * Math.PI) / 360), pitch = Math.abs(Math.atan2(fy, h)) + Math.atan(tv);
    let m = Infinity; const all = pitch > 1.1, yaw = Math.atan2(fz, fx), half = Math.atan((tv * cam.aspect) / Math.cos(Math.min(1.1, pitch))) + (1.6 * TAU) / N;
    for (let i = 0; i < N; i++) { let q = (i / N) * TAU - yaw; q -= Math.round(q / TAU) * TAU; if ((all || Math.abs(q) < half) && this.dist[i] < m) m = this.dist[i]; }
    return m;
  }
}
