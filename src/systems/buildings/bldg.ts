// Runtime view of one building volume: chunk-local coordinates, wall frames, ground heights. Worker-side.
import { FAMILIES, ROOFS, type Family, type RoofShape, type TileBuilding } from './format';
import { Frame } from './kit/buf';
import { hashStr, mulberry32, hash3, type Rng } from '@/shared/rng';

export interface Wall {
  f: Frame; ring: number; e: number; cls: string; /** neighbour wall height above ground, −1 = not a party wall */ nh: number;
  /** ground height at x = 0 and x = len */ g0: number; g1: number;
  /** turn angle to the walls on the left (x<0) and right (x>len) side: >0 convex corner, 0 collinear, <0 reflex */
  tl: number; tr: number; /** classes of the adjacent walls */ cl: string; cr: string; /** previous / next wall index */ il: number; ir: number;
}
export interface Bldg {
  key: string; seed: number; fam: Family; rec: TileBuilding; outer: number[]; holes: number[][]; walls: Wall[];
  gMin: number; gMax: number; /** ground reference; wall top = base + H */ base: number; H: number; top: number; /** bottom of a raised volume, else null */ yMin: number | null;
  L: number; roof: RoofShape; roofH: number; area: number; cx: number; cz: number; kind: string;
}
/** families that get windows above a low neighbour; older houses keep a blind firewall there */
const GLAZED = new Set<Family>(['khrushchyovka', 'panel9', 'panel16', 'brick_block', 'modern_tower', 'office', 'public_soviet', 'sanatorium', 'sports_hall', 'train_station']);
export const seedOf = (key: string) => hashStr(key);
/** independent random stream for one aspect of a building */
export const rngOf = (b: { seed: number }, k: number): Rng => mulberry32(hash3(b.seed % 1000003, k, 17));

/** all ring vertices, outer first: the order in which ground heights are supplied */
export function ringsOf(rec: TileBuilding, ox: number, oz: number): number[][] {
  const f = (r: number[]) => { const o = new Array(r.length); for (let i = 0; i < r.length; i += 2) { o[i] = r[i] / 100 + ox; o[i + 1] = r[i + 1] / 100 + oz; } return o; };
  return [f(rec.r), ...(rec.h ?? []).map(f)];
}

/** ox, oz: offset from tile-local metres to mesh-local metres. ground: heights per vertex in ringsOf order */
export function makeBldg(rec: TileBuilding, ox: number, oz: number, ground: ArrayLike<number>, go: number, kinds: readonly string[]): Bldg {
  const rings = ringsOf(rec, ox, oz);
  let gMin = Infinity, gMax = -Infinity, k = go; const G: number[][] = [];
  for (const r of rings) { const g: number[] = []; for (let i = 0; i < r.length; i += 2) { const h = ground[k++]; g.push(h); if (h < gMin) gMin = h; if (h > gMax) gMax = h; } G.push(g); }
  const base = gMin + (gMax - gMin) * 0.7; const H = rec.H / 10;
  const walls: Wall[] = [];
  let a2 = 0, cx = 0, cz = 0; const o = rings[0];
  for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) { a2 += o[j] * o[i + 1] - o[i] * o[j + 1]; cx += o[i]; cz += o[i + 1]; }
  rings.forEach((r, ri) => {
    const n = r.length / 2, w0 = walls.length; const cls = ri === 0 ? rec.c : rec.hc?.[ri - 1] ?? '';
    for (let e = 0; e < n; e++) {
      const b = (e + 1) % n; const f = new Frame(r[e * 2], r[e * 2 + 1], r[b * 2], r[b * 2 + 1]); let c = cls[e] ?? 'C'; if (c === 'P' && ri === 0 && (rec.n?.[e] ?? 0) < rec.H * 0.55 && GLAZED.has(FAMILIES[rec.f])) c = 'C';
      walls.push({ f, ring: ri, e, cls: c, nh: c === 'P' ? (ri === 0 ? (rec.n?.[e] ?? 0) / 10 : 0) : -1, g0: G[ri][b], g1: G[ri][e], tl: 0, tr: 0, cl: 'C', cr: 'C', il: w0 + b, ir: w0 + ((e - 1 + n) % n) });
    }
    // x = 0 is the end vertex of the edge, so the wall to the left (x<0) is the NEXT edge
    for (let e = 0; e < n; e++) { const w = walls[w0 + e], q = walls[w.il]; const cr = w.f.nx * q.f.nz - w.f.nz * q.f.nx, dt = w.f.nx * q.f.nx + w.f.nz * q.f.nz; const an = Math.atan2(cr, dt); w.tl = an; q.tr = an; w.cl = q.cls; q.cr = w.cls; }
  });
  return { key: rec.i, seed: seedOf(rec.o ?? rec.i), fam: FAMILIES[rec.f], rec, outer: o, holes: rings.slice(1), walls, gMin, gMax, base, H, top: base + H, yMin: rec.m ? base + rec.m / 10 : null, L: rec.L, roof: ROOFS[rec.s], roofH: rec.R / 10, area: Math.abs(a2) / 2, cx: cx / (o.length / 2), cz: cz / (o.length / 2), kind: kinds[rec.d] ?? 'none' };
}
/** ground height below wall position x */
export const gAt = (w: Wall, x: number) => { const t = w.f.len > 0 ? Math.min(1, Math.max(0, x / w.f.len)) : 0; return w.g0 + (w.g1 - w.g0) * t; };
/** extra x per unit of depth so that mouldings meet at the corner; null when the corner is not mitred (square end) */
export function mitre(turn: number): number { return Math.abs(turn) > 2.4 ? 0 : Math.tan(turn / 2); }
