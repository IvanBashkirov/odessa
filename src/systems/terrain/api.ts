import type { TerrainApi } from '@/core/api';
import type { Heightfield } from '@/shared/heightfield';
export { COVER, COVER_NAMES } from './classes';

export interface WaterBody {
  id: string; name?: string; kind: string;
  /** water surface height (m) */
  level: number;
  area: number;
  outer: number[]; holes: number[][];
}
export interface TerrainService extends TerrainApi {
  /** Ground-cover class index (see COVER in classes.ts). 2 m precision near the focus, 8 m elsewhere. */
  coverAt(x: number, z: number): number;
  coverNameAt(x: number, z: number): string;
  waterBodies: WaterBody[];
  /** Water surface height at x,z: 0 on the sea, the body's level on inland water, NaN on land. */
  waterLevelAt(x: number, z: number): number;
  field: Heightfield;
}
