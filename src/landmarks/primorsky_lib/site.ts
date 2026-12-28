// Shared frame of the Primorsky Boulevard ensemble. Local +z = toward the sea (down the stairs), +x = along the boulevard to the north-west.
// (0,0) = the Duke, on the axis of the Potemkin Stairs. Generic content is cleared by the manifests; terrain by data/terrain-edits/primorsky.json.
import { Frame } from '@/systems/landmarks/kit';
import type { GameContext } from '@/core/api';
import { worldToGeo } from '@/shared/coords';

const V = { x: 0.790, z: -0.613 };
/** heading of the sea side */
export const SEAWARD = (Math.atan2(V.x, -V.z) * 180) / Math.PI;
/** OSM centre of the monument (13.7,-12.3) moved 1.85 m on to the axis given by the surveyed stairs outline */
export const DUKE = { x: 13.7 - 0.613 * 1.85, z: -12.3 - 0.790 * 1.85 };
/** local z of the first riser and geometry of the flights, measured from OSM (steps ways w715780224…242) */
export const STAIR = { z0: 17.8, flights: [20, 19, 19, 19, 19, 19, 19, 19, 19, 20], run: 6.77, landing: 6.755, riser: 27 / 192, halfTop: 6.7, halfBottom: 10.8, wallTop: 2.15, wallBottom: 1.6 };
export const STAIR_Z1 = STAIR.z0 + 10 * STAIR.run + 9 * STAIR.landing;
export function dukeFrame(ctx: GameContext, dy = 0): Frame { return new Frame(DUKE.x, ctx.terrain.heightAt(DUKE.x, DUKE.z) + dy, DUKE.z, SEAWARD); }
export const halfWidth = (z: number) => STAIR.halfTop + (STAIR.halfBottom - STAIR.halfTop) * Math.min(1, Math.max(0, (z - STAIR.z0) / (STAIR_Z1 - STAIR.z0)));
/** tread height below the top landing at local z */
export function stairDrop(z: number): number {
  let y = 0, zz = STAIR.z0;
  if (z < zz) return 0;
  for (let f = 0; f < 10; f++) {
    const n = STAIR.flights[f];
    if (z < zz + STAIR.run) return y + (Math.floor(((z - zz) / STAIR.run) * n) + 1) * STAIR.riser;
    y += n * STAIR.riser; zz += STAIR.run;
    if (z < zz + STAIR.landing) return y;
    zz += STAIR.landing;
  }
  return y;
}
/** lat/lon ring for manifests (used by the generator script only) */
export const geoRing = (f: Frame, r: number[][]) => r.map(([x, z]) => { const p = f.toWorld(x, z), g = worldToGeo(p.x, p.z); return [+g.lat.toFixed(7), +g.lon.toFixed(7)]; });

export const STONE = 0xd9cbaa, LIME = 0xe4d8bb, GRANITE = 0x8f8d86, TRIM = 0xf1ebdc, IRON = 0x1f2a27, BRONZE = 0x4c5a48;
