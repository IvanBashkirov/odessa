// What the plaster is like: how much of it has fallen, and the poor side of the old houses that faces the yard.
// Shared by near and mid meshes, so a wall keeps its patches when you walk up to it.
import { rand01 } from '@/shared/rng';
import type { Bldg, Wall } from './bldg';
import { hex, LY, mixc, mul, type LayerName, type Mat, type Zone } from './kit/buf';
import type { Plan, WallPlan } from './plan';
import type { Style } from './style';

/** the shader breaks the plaster itself, so walls start from the sound texture */
export const plasterOf = (l: LayerName): LayerName => (l === 'plaster_worn' ? 'plaster' : l);

/** 0..1 share of fallen plaster of a street wall */
export function decayOf(b: Bldg, s: Style, tex: LayerName): number {
  if (tex !== 'plaster' && tex !== 'plaster_worn' && tex !== 'whitewash' && tex !== 'stone_rusticated') return 0;
  const h = rand01(b.seed, 77), worn = tex === 'plaster_worn' || s.wallTex === 'plaster_worn';
  switch (b.fam) {
    case 'historic': return worn ? 0.52 + h * 0.2 : 0.1 + h * h * 0.4;
    case 'moldavanka': return worn ? 0.6 + h * 0.2 : 0.3 + h * 0.3;
    case 'stalinka': return 0.08 + h * h * 0.35;
    case 'industrial': case 'service': case 'shed': return 0.55 + h * 0.2;
    case 'private_house': case 'public_soviet': return h > 0.7 ? 0.3 : 0.05;
    default: return 0;
  }
}
const WASH = ['#D8CDB0', '#CDBB93', '#C9C2A6', '#BFC7B0', '#B7C1C5', '#D9B97E', '#CFA98E'].map(hex);
/** Yard side of the old town: nobody painted it for the street. null = same as the front */
export function yardSkin(b: Bldg, s: Style, i: number, w: Wall): Mat | null {
  if (w.cls === 'S' || (b.fam !== 'historic' && b.fam !== 'moldavanka') || s.wallTex === 'brick_red') return null;
  const t = rand01(b.seed, 71) * 0.7 + rand01(b.seed, i, 72) * 0.3, h = rand01(b.seed, i, 73); const c = mul(mixc(s.wall, WASH[Math.floor(rand01(b.seed, 74) * WASH.length)], 0.55), 0.9);
  if (t < 0.24) return { l: LY.limestone_blocks, c: [0.93, 0.89, 0.82], w: 1, d: 0 };
  if (t > 0.74) return { l: LY.whitewash, c: mul(c, 0.96), w: 1, d: 0.62 + h * 0.2 };
  return { l: LY.plaster, c, w: 1, d: 0.62 + h * 0.33 };
}
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
export const zoneOf = (p: WallPlan, P: Plan, s: Style): Zone => [u8(p.bw * 25), u8(p.n), u8(p.col.length ? Math.min(s.winW, p.bw - 0.45) * 50 : 0), u8(s.sill * 50), u8(s.h0 * 25), u8(s.hs * 25), u8(P.L), p.seed];
