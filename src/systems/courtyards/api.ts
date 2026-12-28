// Public types of the courtyards layer. ctx.use<CourtyardsApi>('courtyards'); see docs/contracts/courtyards.md.
import type { SurfacePatch } from '@/core/api';
import type { YardKind } from './format';
/** x, y, z in world metres; y is where feet, cushion or paws go. heading = compass degrees the person faces. */
export interface YardSpot { x: number; y: number; z: number; heading: number; /** `ride` only, m */ radius?: number; /** a person of the `people` layer is on it now (read when needed, not every frame) */ readonly occupied: boolean }
export interface YardMouth { x: number; z: number; /** compass heading when walking OUT to the street */ out: number; width: number; kind: 'arch' | 'gap'; /** tunnel length, m */ tunnel: number }
export interface Gallery { /** walkable centre line [x,y,z] a → b */ a: [number, number, number]; b: [number, number, number]; depth: number; storey: number; /** outward (yard side) unit normal */ nx: number; nz: number; /** drawn by courtyards (else by buildings) */ own: boolean }
export interface YardStair { top: [number, number, number]; foot: [number, number, number]; width: number }
export interface Yard {
  id: string; kind: YardKind; /** [x,z,…] */ ring: Float32Array; area: number; center: [number, number, number];
  address: { street: string; number: string } | null;
  mouths: YardMouth[]; galleries: Gallery[]; stairs: YardStair[]; /** washing lines a → b */ lines: { a: [number, number, number]; b: [number, number, number] }[];
  /** seat (at the table) · bench · window (on the gallery, facing the yard) · cat · dog · pigeon · play · squat (in the arch) · gossip · pump · bicycle · table · enter */
  spots(kind: YardSpotKind): YardSpot[];
}
export type YardSpotKind = 'seat' | 'bench' | 'window' | 'cat' | 'dog' | 'pigeon' | 'play' | 'squat' | 'gossip' | 'pump' | 'bicycle' | 'table' | 'enter'
  /** hang: at a washing line · water: in front of a flower bed · sweep: with a broom · call: at a gallery rail · ride: centre of a ring a child can cycle round (`radius`) · radio: the wireless on a sill */
  | 'hang' | 'water' | 'sweep' | 'call' | 'ride' | 'radio';
export interface CourtyardsApi {
  /** loaded yards (≈ 350 m around the focus) whose outline is within r of the point, nearest first */
  near(x: number, z: number, r: number): Yard[];
  at(x: number, z: number): Yard | null;
  /** bumps when yards load or unload: rescan when it changes */
  readonly version: number;
  readonly stats: Record<string, number>;
}
export type { SurfacePatch };
declare module '@/core/api' { interface Events { 'courtyards:enter': { yard: Yard }; 'courtyards:leave': { yard: Yard } } }
