// Larger plain buildings: tidied outlines, walls storey by storey round a ring, big attached fronts.
import type { V2 } from '@/systems/landmarks/kit';
import { edges, outward, type Edge, type House, type Op, type WallOpts } from './lib';
/** outline without points that lie on a straight line (tolerance in metres) */
export function tidy(ring: number[], tol = 0.35): number[] {
  let r = outward(ring); for (let again = true; again;) { again = false; const n = r.length / 2; if (n < 5) break; for (let i = 0; i < n; i++) { const p = (i + n - 1) % n, q = (i + 1) % n, ax = r[p * 2], az = r[p * 2 + 1], dx = r[q * 2] - ax, dz = r[q * 2 + 1] - az, L = Math.hypot(dx, dz) || 1; if (Math.abs((r[i * 2] - ax) * dz - (r[i * 2 + 1] - az) * dx) / L < tol) { r = r.filter((_, k) => k !== i * 2 && k !== i * 2 + 1); again = true; break; } } }
  return r;
}
export interface Walls { floors: number[]; base?: number; /** level of the ground floor */ y?: number; gap: number; ops: (e: Edge, f: number, x: number, i: number, y: number, n: number) => Op[]; skin: (f: number, e: Edge) => WallOpts; after?: (e: Edge, n: number) => void }
/** every side of a ring, storeys × bays; `after` draws in the plane of that side */
export async function walls(H: House, ring: number[], o: Walls) {
  for (const e of edges(ring)) { await H.rest(); const n = e.L < 2.4 ? 0 : Math.max(1, Math.round(e.L / (o.gap * (H.lod ? 2.2 : 1)))); H.b.at({ x: e.x, y: o.y ?? 0, z: e.z, ry: e.ry }, () => { H.front(e.L, o.floors, o.base ?? -2.5, n, (f, x, i, y) => (n ? o.ops(e, f, x, i, y, n) : []), (f) => o.skin(f, e)); if (!H.lod) o.after?.(e, n); }); }
}
export const lerp = (e: Edge, t: number): V2 => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t];
/** heading of a facade with rotation ry */
export const hd = (ry: number) => 180 - (ry * 180) / Math.PI;
