// Does a circle on the ground touch a static shape?
import { distSeg, inRing } from './util';
import type { StaticShape } from '@/core/api';
export function touches(h: StaticShape, x: number, z: number, R: number): boolean {
  if (h.kind === 'circle') return Math.hypot(x - h.x, z - h.z) < h.r + R; if (h.kind === 'segment') return distSeg(x, z, h.ax, h.az, h.bx, h.bz) < h.thickness / 2 + R;
  const r = h.ring, holes = (h as { holes?: ArrayLike<number>[] }).holes; if (inRing(x, z, r) && !holes?.some((k) => inRing(x, z, k))) return true; for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if (distSeg(x, z, r[b], r[b + 1], r[a], r[a + 1]) < R) return true; return false;
}
