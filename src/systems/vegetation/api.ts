// Public types of the vegetation layer. Get the instance with ctx.use<VegetationApi>('vegetation').
import type { SpeciesName } from './species';

export interface TreeInfo {
  x: number; y: number; z: number;
  species: SpeciesName;
  /** metres */
  height: number; crownRadius: number; trunkRadius: number;
  /** height of the lowest leaves above the ground */
  crownBase: number;
}
export interface Planting {
  x: number; z: number; species: SpeciesName;
  /** 1 = nominal size of the species */
  scale?: number;
  /** radians; ivy: the wall normal is rotated from +z by this angle about Y; hedge: length runs along the rotated +x */
  rot?: number;
  /** ground height override (terraces, planters); default = terrain */
  y?: number;
  /** shape variant 0..3 (default: from position) */
  variant?: number;
  whitewash?: boolean; pit?: boolean; grate?: boolean;
  /** narrow crown (×0.68), for a tree between walls */
  slim?: boolean;
}
export interface VegetationApi {
  /** Visit loaded trees (not shrubs or flowers) within r metres. Allocation-free: copy what you keep. */
  treesNear(x: number, z: number, r: number, visit: (t: TreeInfo) => void): void;
  nearestTree(x: number, z: number, maxDist?: number): TreeInfo | null;
  /** 0 = open sky … 1 = under dense canopy. */
  canopyAt(x: number, z: number): number;
  /** 0..1 how green the surroundings are within ~60 m (for ambience: cicadas, birds). */
  greeneryAt(x: number, z: number): number;
  /** Add or replace a named set of plants (landmark avenues, planters…). Streams with every LOD and gets collision. */
  addPlanting(group: string, plants: Planting[]): void;
  removePlanting(group: string): void;
  readonly species: readonly SpeciesName[];
}
