// Extensions of the core CollisionApi (the instance behind ctx.collision when the collision system is loaded).
import type * as THREE from 'three';
import type { CollisionApi, DynamicBody, RayHit, StaticShape } from '@/core/api';

/** A 'poly' StaticShape may carry holes (courtyards). Cast to StaticShape when registering. */
export type PolyWithHoles = Extract<StaticShape, { kind: 'poly' }> & { holes?: ArrayLike<number>[] };

export interface RayOpts {
  terrain?: boolean; surfaces?: boolean; statics?: boolean;
  /** test solid dynamics (cars, people) too. Default false. */
  dynamics?: boolean;
  /** return true to ignore a static / dynamic */
  skip?(s: StaticShape | DynamicBody): boolean;
}

export interface Support { y: number; kind: 'terrain' | 'surface' | 'static'; tag?: string }

export interface CollisionApiEx extends CollisionApi {
  raycastEx(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, opts?: RayOpts): RayHit | null;
  /** Like groundAt, but also counts the flat tops of statics (low walls, car roofs, kiosks) and says what it found. The object is reused. */
  supportAt(x: number, z: number, yRef?: number, stepUp?: number): Support;
  /** true when a capsule standing here touches nothing solid. */
  isClear(x: number, z: number, r: number, y0: number, y1: number, self?: DynamicBody): boolean;
  /** Nearest clear standing spot around (x,z), or null within maxR. */
  findClear(x: number, z: number, r: number, maxR: number): { x: number; z: number } | null;
  stats(): { statics: number; surfaces: number; dynamics: number; groups: number; cells: number };
}
