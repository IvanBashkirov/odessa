// On-disk format of the buildings layer. Shared by the pipeline (node) and the runtime (main thread + workers).
// No imports from three or the engine here.

export const TILE = 512;        // data tile edge (m): public/data/buildings/t/<tx>_<tz>.json
export const FAR_TILE = 2048;   // far (LOD2) tile edge (m): public/data/buildings/far/<tx>_<tz>.bin
export const MESH_CHUNK = 128;  // near mesh chunk edge (m)

export const FAMILIES = [
  'historic', 'moldavanka', 'stalinka', 'khrushchyovka', 'panel9', 'panel16', 'brick_block', 'modern_tower',
  'private_house', 'dacha', 'garage', 'industrial', 'warehouse', 'port_shed', 'kiosk', 'retail_box',
  'public_soviet', 'church', 'sanatorium', 'shed', 'roof', 'service', 'tank', 'greenhouse', 'ruin', 'chimney', 'office',
  'stadium', 'grandstand', 'sports_hall', 'prayer_house', 'synagogue', 'mosque', 'train_station', // append only: the index is stored in the tiles
] as const;
export type Family = (typeof FAMILIES)[number];
export const FAM: Record<Family, number> = Object.fromEntries(FAMILIES.map((f, i) => [f, i])) as any;

export const ROOFS = ['flat', 'hipped', 'gabled', 'skillion', 'dome', 'pyramidal', 'mansard', 'onion', 'round', 'cone'] as const;
export type RoofShape = (typeof ROOFS)[number];

/**
 * Wall classes, one character per ring edge (edge i goes from vertex i to vertex i+1):
 *  S street-facing · Y yard side with a service road / drive near · C courtyard or open side · P party wall (touches a neighbour)
 */
export type WallClass = 'S' | 'Y' | 'C' | 'P';

export interface TileShop { /** edge index on the outer ring */ e: number; /** metres along the edge */ t: number; /** name on the sign */ n: string; /** kind: shop=*, amenity=* value */ k: string }
export interface TileEntrance { e: number; t: number; /** s staircase, m main, y yes, g garage, h shop, v service */ k: string; /** ref / flats */ r?: string }
export interface TilePassage { /** entry x,z, exit x,z in cm relative to the tile origin */ p: [number, number, number, number]; /** entry edge, exit edge: ring index*1000 + edge (ring 0 = outer) */ e: [number, number]; /** clear width (m) */ w: number }

/** One extruded volume. Coordinates are integer centimetres relative to the tile's min corner. */
export interface TileBuilding {
  i: string;                    // 'w123' | 'r45' (OSM id). building:part volumes carry their own id
  o?: string;                   // id of the owning outline when this is a building:part
  f: number;                    // index into FAMILIES
  r: number[];                  // outer ring, signed area > 0 in (x,z); collinear points are inserted where the wall class changes
  h?: number[][];               // holes (signed area < 0)
  c: string;                    // wall classes of the outer ring
  hc?: string[];                // wall classes of holes (when missing: all C)
  n?: Record<number, number>;   // party edges -> neighbour wall height above ground (dm)
  L: number;                    // storeys
  H: number;                    // wall height above ground to the eaves (dm)
  m?: number;                   // min height above ground (dm) for raised parts / canopies
  s: number;                    // roof shape index into ROOFS
  R: number;                    // roof height (dm)
  d: number;                    // district kind index (see index.json districtKinds)
  wc?: string;                  // wall colour from tags (#rrggbb)
  rc?: string;                  // roof colour from tags
  a?: string;                   // house number
  st?: number;                  // street index (index.json streets) — address street
  fs?: number;                  // street index of the street the main facade faces
  nm?: string;                  // name
  t?: string;                   // useful tag (school, hospital, supermarket, church denomination ...)
  E?: TileEntrance[];
  P?: TilePassage[];
  /** mouths of OTHER buildings' passages right in front of this one's walls: ax, az, bx, bz (cm, wall direction as in a ring). Nothing may hang there */
  Q?: [number, number, number, number][];
  /** walls and first-floor galleries of OTHER buildings close in front of this one's gallery walls: ax, az, bx, bz (cm, ring direction), depth of the gallery (cm, 0 = bare wall). Its outside stair keeps clear of them */
  J?: [number, number, number, number, number][];
  B?: TileShop[];
  y?: number;                   // start_date year
  /** generator hint. prayer_house: 1 steeple, 2 no cross. church: 3 free-standing bell tower. grandstand: outer edge that faces the pitch */
  g?: number;
}
export interface TileFile { v: number; tx: number; tz: number; b: TileBuilding[] }

/** Paving between the mapped footway and a facade: public/data/buildings/a/<tx>_<tz>.json. p = x, z of the wall foot and strip width, repeated (cm, tile-local); n = outward normal x1000; m = index into APRON_MATS; i = building */
export interface Apron { i: string; m: number; n: [number, number]; p: number[] }
export interface ApronFile { v: number; a: Apron[] }
export const APRON_MATS = ['paving_tiles', 'lava_slabs', 'asphalt_patched'] as const;
/** height above the ground: a hair below the footway (0.19), whose edge it runs under */
export const APRON_LIFT = 0.178;

export interface BuildingsIndex {
  /** tiles that have an apron file */ aprons?: string[];
  version: number; tile: number; farTile: number;
  families: readonly string[]; roofs: readonly string[]; districtKinds: string[];
  streets: string[];
  /** 'tx_tz' of existing data tiles */
  tiles: string[];
  far: string[];
  count: number;
}

// ── far tile binary ─────────────────────────────────────────────────────────────────────────────
// u32 magic 'OBF1', u32 nBuildings, u32 nCoordPairs(total), u32 reserved
// u32 id[n]          osmId*2 + (relation ? 1 : 0)
// u32 start[n+1]     first vertex of each ring
// i16 xz[2*total]    1/16 m relative to the tile centre
// u8  cls[total]     (pad to 4) 0 S,1 Y,2 C,3 P-hidden (neighbour at least as tall), 4 P-visible
// u8  rec[n*8]       family, roofShape, levels, roofHeight(dm*?) ... see FAR_REC
export const FAR_MAGIC = 0x3146424f;
export const FAR_REC = 8; // family, roof, levels, roofH (0.2 m), H lo, H hi (dm), min (0.5 m), colour override flag (0/1)
/** 'w123' -> uint32 key used in far tiles */
export function idKey(id: string): number { return (parseInt(id.slice(1), 10) * 2 + (id[0] === 'r' ? 1 : 0)) >>> 0; }
