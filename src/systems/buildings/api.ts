// Public types of the buildings layer. Get the instance with ctx.use<BuildingsApi>('buildings').
import type { Family } from './format';

export interface BuildingInfo {
  /** OSM id 'w123' / 'r45' */ id: string; family: Family; levels: number; /** wall height above ground, m */ height: number;
  houseNumber?: string; street?: string; name?: string; /** shop / amenity / building use tag */ use?: string; /** district kind */ district: string; year?: number;
  /** centroid */ x: number; z: number; /** ground at the building, wall top (absolute m) */ baseY: number; topY: number;
  /** businesses on the ground floor */ shops: { name: string; kind: string }[];
}
export interface AddressIndex { streets: string[]; /** x, z, street index (−1 unknown), house number, building id */ items: [number, number, number, string, string][]; /** x, z, name, id, kind */ names: [number, number, string, string, string][] }
/** middle of the top of a ground-floor window sill; y absolute, heading = compass direction the window looks */
export interface Sill { x: number; y: number; z: number; heading: number }
export interface WallPoint { x: number; /** ground there */ y: number; z: number }
/** an exposed wall that does not face a street */
export interface YardWall {
  /** building */ id: string; /** ring * 1000 + edge, as in the tile */ wall: number; /** ends on the ground, left to right seen from the yard */ a: WallPoint; b: WallPoint;
  /** compass direction the wall looks */ heading: number; /** absolute floor height of each storey, ground floor first */ storeys: number[]; /** absolute height of the wall top */ eave: number;
  doors: (WallPoint & { kind: 'door' | 'shop' | 'garage' })[]; /** carriage arches: middle of the mouth */ arches: (WallPoint & { width: number; height: number })[];
}
export interface YardPassage { id: string; /** x0, z0, x1, z1 */ line: [number, number, number, number]; width: number; /** what each end opens onto */ ends: ['street' | 'yard', 'street' | 'yard'] }
export interface BuildingsApi {
  /** ground-floor window sills within r of a point (needs loaded data tiles; cached per building) */
  sillsNear(x: number, z: number, r: number): Sill[];
  /** yard-side walls with an end or the middle within r */
  yardWallsNear(x: number, z: number, r: number): YardWall[];
  /** carriage passages with a mouth within r */
  passagesNear(x: number, z: number, r: number): YardPassage[];
  at(x: number, z: number): BuildingInfo | null;
  near(x: number, z: number, r: number): BuildingInfo[];
  addressIndex(): Promise<AddressIndex | null>;
  /** true once the building walls around this point are in the collision world (≈420 m around ctx.focus) */
  collisionReady(x: number, z: number): boolean;
  /** what this layer drew last, per render pass: 'main', 'shadow18', 'shadow62'… (number = cascade radius, m) */
  readonly draws: Record<string, { calls: number; tris: number }>;
  readonly stats: { near: number; mid: number; far: number; tris: number };
}
