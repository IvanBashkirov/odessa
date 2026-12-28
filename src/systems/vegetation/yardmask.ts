// What the courtyards layer paves and encloses, read from its tiles: keeps grass out of its drives and paths, and tells
// which trees stand in an enclosed yard (those become high-pruned yard trees).
import { Raster } from '../../../tools/pipeline/vegetation/raster.ts';
import type { YardTile } from '../courtyards/format';

export const YT = 256; // courtyards tile

export const PAVED = 1, ENCLOSED = 2, EARTH = 4;
export interface YardMask { m: Raster; rings: { ring: number[]; gallery: boolean }[] }
const EARTHY = new Set([5, 6]); // layers of courtyards/yard.ts GL: trodden earth, grass; all others are paving

export function rasterYards(t: YardTile, cx: number, cz: number, cell = 0.5): YardMask {
  const ox = cx * YT, oz = cz * YT, m = new Raster(ox - 32, oz - 32, YT + 64, cell), rings: YardMask['rings'] = [];
  for (const y of t.y) {
    const ring = y.p.map((v, i) => (i & 1 ? oz : ox) + v / 100); if (y.k !== 4) { m.fill([ring], ENCLOSED, true); rings.push({ ring, gallery: !!y.G?.length }); }
    if (y.g && !EARTHY.has(y.g.b)) m.fill([ring], PAVED, true);
    for (const p of y.g?.p ?? []) { const pts: number[] = []; for (let i = 4; i + 1 < p.length; i += 2) pts.push(ox + p[i] / 100, oz + p[i + 1] / 100); if (pts.length >= 4) m.line(pts, p[0] / 100 + 0.1, EARTHY.has(p[1]) ? EARTH : PAVED, true); }
  }
  return { m, rings };
}
export function edgeDistance(ring: ArrayLike<number>, x: number, z: number): number {
  let b = 1e9; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return b;
}
export function insideRing(r: ArrayLike<number>, x: number, z: number): boolean { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }
