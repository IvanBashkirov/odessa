import { pointInRing, ringBounds, type Ring } from '../../../src/shared/geom.ts';

/** Uniform hash grid of items with bounding boxes. */
export class Grid<T> {
  private m = new Map<number, T[]>();
  private s: number;
  constructor(size: number) { this.s = size; }
  private k(a: number, b: number) { return (a + 5000) * 20000 + (b + 5000); }
  add(it: T, minX: number, minZ: number, maxX: number, maxZ: number) {
    for (let a = Math.floor(minX / this.s); a <= Math.floor(maxX / this.s); a++)
      for (let b = Math.floor(minZ / this.s); b <= Math.floor(maxZ / this.s); b++) {
        const k = this.k(a, b); const l = this.m.get(k); if (l) l.push(it); else this.m.set(k, [it]);
      }
  }
  at(x: number, z: number): readonly T[] { return this.m.get(this.k(Math.floor(x / this.s), Math.floor(z / this.s))) ?? EMPTY; }
  near(x: number, z: number, r: number): Set<T> {
    const out = new Set<T>();
    for (let a = Math.floor((x - r) / this.s); a <= Math.floor((x + r) / this.s); a++)
      for (let b = Math.floor((z - r) / this.s); b <= Math.floor((z + r) / this.s); b++) { const l = this.m.get(this.k(a, b)); if (l) for (const t of l) out.add(t); }
    return out;
  }
}
const EMPTY: readonly any[] = [];

export function inPoly(x: number, z: number, outer: Ring, holes?: Ring[]): boolean {
  if (!pointInRing(x, z, outer)) return false;
  if (holes) for (const h of holes) if (pointInRing(x, z, h)) return false;
  return true;
}

/** Oriented bounding box by edge directions: length, width, fill ratio (area / box area), direction of the long axis. */
export function obb(r: Ring, area: number) {
  let best = { a: Infinity, L: 0, W: 0, dx: 1, dz: 0 };
  const n = r.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    let dx = r[j] - r[i], dz = r[j + 1] - r[i + 1];
    const l = Math.hypot(dx, dz); if (l < 1) continue;
    dx /= l; dz /= l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < n; k += 2) { const u = r[k] * dx + r[k + 1] * dz, v = -r[k] * dz + r[k + 1] * dx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const U = u1 - u0, V = v1 - v0;
    if (U * V < best.a - 0.01) best = U >= V ? { a: U * V, L: U, W: V, dx, dz } : { a: U * V, L: V, W: U, dx: -dz, dz: dx };
  }
  if (!isFinite(best.a)) { const b = ringBounds(r); best = { a: 1, L: b.maxX - b.minX, W: b.maxZ - b.minZ, dx: 1, dz: 0 }; }
  return { L: best.L, W: best.W, fill: area / Math.max(1e-6, best.a), dx: best.dx, dz: best.dz };
}
