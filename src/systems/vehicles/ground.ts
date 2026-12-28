// Ground sampling for wheels: collision surfaces (bridges, stairs, piers) win over the road-lifted terrain.
import type { GameContext } from '@/core/api';
interface RoadsLite { groundHeight(x: number, z: number): number; surfaceAt(x: number, z: number): { kind: string | null; zone: string; lift: number } }
export function roadsOf(ctx: GameContext): RoadsLite | undefined { return ctx.use<RoadsLite>('roads'); }
/** height under a wheel; yRef = current wheel height (keeps us on or under bridges correctly) */
export function wheelGround(ctx: GameContext, x: number, z: number, yRef?: number): number {
  return yRef === undefined ? ctx.collision.groundAt(x, z) : ctx.collision.groundAt(x, z, yRef, 0.55); // already includes the road / sidewalk lift
}
export interface SurfaceProps { kind: string; mu: number; rough: number; roll: number }
const S: Record<string, [number, number, number]> = {
  asphalt: [1, 0.1, 0.012], concrete: [0.98, 0.16, 0.013], tiles: [0.9, 0.18, 0.015], slabs: [0.82, 0.35, 0.018], sett: [0.68, 0.8, 0.022], gravel: [0.62, 0.7, 0.035], dirt: [0.6, 0.65, 0.045], ballast: [0.55, 1.3, 0.08], grass: [0.5, 0.6, 0.06], sand: [0.45, 0.5, 0.14],
};
export function surfaceProps(ctx: GameContext, x: number, z: number): SurfaceProps {
  let k: string | null = null;
  const R = roadsOf(ctx); try { k = R ? R.surfaceAt(x, z).kind ?? null : 'asphalt'; } catch { /* */ }
  const kind = k ?? 'dirt'; const p = S[kind] ?? S.dirt; return { kind, mu: p[0], rough: p[1], roll: p[2] };
}
