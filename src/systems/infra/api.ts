// Public types of the infra layer. Docs: docs/contracts/infra.md
export type Aspect = 'red' | 'redyellow' | 'yellow' | 'green' | 'greenflash';
export interface SignalApproach { /** index */ id: number; junction: number; node: number; /** stop line, world metres */ x: number; z: number; /** compass heading of travel toward the junction */ heading: number }
/** service `signals` */
export interface SignalsApi {
  /** What a driver arriving at this OSM signal node with this compass heading sees. null = no light for that direction. */
  stateAt(nodeId: number, approachHeading: number): Aspect | null;
  /** Same by position: the approach whose stop line is within `r` metres and whose heading matches within 45°. */
  approachNear(x: number, z: number, heading: number, r?: number): SignalApproach | null;
  /** aspect now, or `ahead` seconds from now */
  state(approachId: number, ahead?: number): Aspect;
  /** may a pedestrian start crossing the road that approach `approachId` drives on? */
  walk(approachId: number): boolean;
  /** seconds until `walk` ends (0 when it is not on) */
  walkLeft(approachId: number): number;
  /** The approach whose stop line is nearest to a crossing point, whatever its heading (for pedestrians). */
  crossingNear(x: number, z: number, r?: number): SignalApproach | null;
  /** how many approaches belong to a way through several lights */
  readonly linkedCount: number;
  readonly approaches: SignalApproach[];
}
export interface PoleInfo { x: number; z: number; y: number; type: number; lamp: boolean; heading: number }
/** service `infra` */
export interface InfraApi {
  /** Poles, posts, boards standing within r metres (loaded tiles only, ~1.7 km around the focus). */
  polesNear(x: number, z: number, r: number): PoleInfo[];
  readonly stats: { tiles: number; instances: number; wires: number; faces: number; refreshMs: number };
}
