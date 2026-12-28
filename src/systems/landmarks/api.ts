// Public types of the landmarks layer. Import types from here; get the instance with ctx.use<LandmarksApi>('landmarks').
import type * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';

export type OsmRef = { type: 'way' | 'relation' | 'node'; id: number };
/** Layers that honour clear zones. Free-form strings are allowed. */
export type ClearLayer = 'buildings' | 'vegetation' | 'props' | 'roads' | 'vehicles' | 'infra' | 'people' | (string & {});

export interface LandmarkManifest {
  id: string;
  name: string;
  nameEn?: string;
  lat: number; lon: number;
  /** rough radius of the place, metres */
  radius: number;
  suppressOsm?: OsmRef[];
  /** build when ctx.focus is closer than this (metres from the centre). Default 1500 */
  loadDistance?: number;
  /** swap object -> low beyond this distance (metres beyond `radius`, times viewScale). Default 400 */
  lowDistance?: number;
  /** layer -> list of rings [[lat,lon],…] where that layer must place nothing. "*" = every layer */
  clear?: Record<string, [number, number][][]>;
}

export interface LandmarkInstance {
  /** already positioned in WORLD space */
  object: THREE.Object3D;
  /** optional cheap far version */
  low?: THREE.Object3D;
  collision?: { statics?: StaticShape[]; surfaces?: SurfacePatch[] };
  update?(dt: number, ctx: GameContext): void;
  dispose(): void;
}

export interface LandmarkModule { build(ctx: GameContext): Promise<LandmarkInstance> | LandmarkInstance }

export type LandmarkState = 'idle' | 'loading' | 'ready' | 'failed';
export interface LandmarkEntry {
  readonly id: string;
  readonly manifest: LandmarkManifest;
  /** world position of the centre */
  readonly x: number; readonly z: number;
  readonly state: LandmarkState;
  readonly instance: LandmarkInstance | null;
  readonly error?: string;
}

export interface LandmarksApi {
  /** "w123" / "r45" / "n67" */
  readonly suppressed: ReadonlySet<string>;
  /** true when `layer` must place nothing at world x,z */
  cleared(layer: ClearLayer, x: number, z: number): boolean;
  /** convenience: suppressed.has('w'+id) … */
  isSuppressed(type: 'way' | 'relation' | 'node', id: number): boolean;
  readonly list: readonly LandmarkEntry[];
  get(id: string): LandmarkEntry | undefined;
  /** dev: meshes with NaN / Infinity in positions, normals or instance matrices seen so far */
  readonly nan: number;
}

declare module '@/core/api' {
  interface Events {
    'landmark:ready': { id: string };
    'landmark:unloaded': { id: string };
  }
}
