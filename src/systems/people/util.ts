import type { Rng } from '@/shared/rng';
export const DEG = Math.PI / 180;
export const yawOf = (heading: number) => Math.PI - heading * DEG;
export const headingOf = (yaw: number) => (((Math.PI - yaw) / DEG) % 360 + 360) % 360;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const heading = (dx: number, dz: number) => ((Math.atan2(dx, -dz) / DEG) + 360) % 360;
/** local frame of a scene: x = right, z = forward along the compass heading */
export const local = (x: number, z: number, h: number, lx: number, lz: number) => { const s = Math.sin(h * DEG), c = Math.cos(h * DEG); return { x: x + c * lx + s * lz, z: z + s * lx - c * lz }; };
/** is hour h inside [a,b)? b may exceed 24 */
export const within = (h: number, a: number, b: number) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b);
export const inHours = (h: number, w: readonly (readonly [number, number])[]) => w.some(([a, b]) => within(h, a, b));
export const rr = (r: Rng, a: number, b: number) => a + (b - a) * r();
export const ri = (r: Rng, a: number, b: number) => Math.floor(rr(r, a, b + 1 - 1e-9));
export function distSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function inRing(x: number, z: number, r: ArrayLike<number>) {
  let k = false; const n = r.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) k = !k;
  return k;
}
