// Public types of the `roads` service. See docs/contracts/roads.md for the narrative + examples.

/** Road class, ordered by importance (0 = biggest). */
export const ROAD_CLASSES = [
  'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'service', 'track', 'pedestrian', 'link',
] as const;
export type RoadClass = (typeof ROAD_CLASSES)[number];

export const SURFACES = ['asphalt', 'sett', 'slabs', 'tiles', 'concrete', 'dirt', 'gravel', 'ballast', 'grass'] as const;
export type SurfaceKind = (typeof SURFACES)[number];
/** What is underfoot at a point. `kind: null` = not a road surface (terrain). */
export interface SurfaceInfo {
  kind: SurfaceKind | null;
  zone: 'carriageway' | 'sidewalk' | 'path' | 'plaza' | 'tracks' | 'none';
  /** visual height of that surface above the bare terrain (m): 0.05 carriageway, 0.19 sidewalk + plaza (0.075 at dropped kerbs), 0.065 path, 0.1 tracks */
  lift: number;
}

export interface Names { uk?: string; ru?: string; en?: string; old?: string }

export interface RoadEdge {
  /** index in the graph: 0..edgeCount-1 */
  id: number;
  /** end nodes; the centreline runs a → b */
  a: number; b: number;
  osmId: number;
  cls: RoadClass;
  names: Names | null;
  /** full carriageway width, kerb to kerb (m), including kerb-side parking lanes */
  width: number;
  /** travel lanes in direction a→b / b→a (0 on the closed side of a one-way street) */
  lanesF: number; lanesB: number;
  oneway: boolean;
  /** km/h */
  speed: number;
  surface: SurfaceKind;
  bridge: boolean; tunnel: boolean; passage: boolean; layer: number;
  /** tram rails run inside this carriageway */
  tram: boolean;
  /** trolleybus wires above */
  trolley: boolean;
  lit: boolean;
  /** access=private/no — keep random traffic out */
  restricted: boolean;
  /** kerb-side parking lane present (left / right of a→b) */
  parkL: boolean; parkR: boolean;
  /** sidewalk width on the left / right of a→b, 0 = none */
  walkL: number; walkR: number;
  length: number;
  /** centreline [x,z,x,z,…] from a to b */
  pts: Float32Array;
  /** absolute height per centreline point, NaN = lies on the terrain (bridges and their ramps have numbers) */
  ys: Float32Array | null;
}

export interface Sample { x: number; y: number; z: number; /** unit tangent */ tx: number; tz: number }

export interface GraphFilter {
  /** only edges cars may use (default false = everything) */
  drivable?: boolean;
  /** only named edges */
  named?: boolean;
  /** skip service ways / courtyards */
  noService?: boolean;
}

export interface Turn {
  edge: number;
  /** +1 travel a→b, -1 travel b→a */
  dir: 1 | -1;
  /** signed turn angle in degrees, + = right */
  angle: number;
}

/** A signal-controlled junction: several OSM nodes merged. */
export interface Junction { id: number; x: number; z: number; r: number; nodes: number[] }

export interface PathResult {
  /** [x,z,…] */
  pts: Float32Array;
  length: number;
  /** traversed edges with direction (indices into the car graph for mode 'car', walk graph for 'foot') */
  edges: { edge: number; dir: 1 | -1 }[];
}

export type WalkKind = 'sidewalk' | 'footway' | 'steps' | 'crossing' | 'plaza' | 'corner' | 'street';
export interface WalkEdge {
  id: number; a: number; b: number; kind: WalkKind;
  /** usable width (m) */
  width: number;
  length: number;
  pts: Float32Array;
  ys: Float32Array | null;
  /** road edge this sidewalk belongs to / this crossing crosses, or -1 */
  road: number;
  /** signalised crossing: junction id, else -1 */
  junction: number;
}

export interface TransitStop {
  /** distance along the route polyline */
  s: number;
  x: number; z: number;
  /** platform side position where passengers wait */
  px: number; pz: number;
  names: Names;
  osmId: number;
}
export interface TransitRoute {
  id: number;
  mode: 'tram' | 'trolleybus' | 'bus';
  ref: string;
  names: Names;
  from?: string; to?: string;
  colour?: string;
  /** true if the polyline is one continuous line (small gaps are bridged) */
  continuous: boolean;
  /** holes in the OSM relation that were bridged along the street / track network */
  filledGaps?: number;
  /** OSM lists no stops for this route; these are the mapped stops on its right-hand kerb */
  stopsInferred?: boolean;
  length: number;
  /** [x,z,…] in travel order. Trams: the exact track centreline. */
  pts: Float32Array;
  stops: TransitStop[];
}

export interface TrackEdge {
  id: number; a: number; b: number; osmId: number;
  kind: 'tram' | 'rail' | 'funicular' | 'disused';
  service: string | null;
  /** how it is built: rails flush in the street, own ballast bed, or grass bed */
  bed: 'street' | 'ballast' | 'grass' | 'plates';
  electrified: boolean; bridge: boolean; tunnel: boolean; layer: number;
  length: number;
  pts: Float32Array;
  ys: Float32Array | null;
}

export interface RoadsApi {
  /** the car/street graph */
  graph: import('./graph').RoadGraph;
  walk: import('./graph').WalkGraph;
  tracks: { edges: TrackEdge[] };
  routes: TransitRoute[];
  junctions: Junction[];

  nearest(x: number, z: number, maxDist?: number, filter?: GraphFilter): { edge: RoadEdge; s: number; dist: number; x: number; z: number; side: 'L' | 'R' } | null;
  /** localised street name nearest to a point, for the HUD */
  streetName(x: number, z: number, maxDist?: number): Names | null;
  route(from: { x: number; z: number }, to: { x: number; z: number }, mode: 'car' | 'foot'): PathResult | null;
  /** what is underfoot (only precise within ~300 m of ctx.focus, else derived from the graph) */
  surfaceAt(x: number, z: number): SurfaceInfo;
  /** terrain height + the lift of the road surface there. Bridges are collision surface patches, not included. */
  groundHeight(x: number, z: number): number;
}
