// Public types of the sea system. Get the instance with ctx.use<SeaApi>('sea') / await ctx.when<SeaApi>('sea').
import type * as THREE from 'three';

export interface SeaApi {
  /** Water surface height (incl. waves right now) if there is water at x,z — sea, liman, pond — else null. */
  levelAt(x: number, z: number): number | null;
  /** Metres of water below the still surface (0 on land). */
  depthAt(x: number, z: number): number;
  /** Unit surface normal of the swell at x,z right now (0,1,0 where there is no water). */
  waveNormalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3;
  /** Signed metres to the coastline: positive on the water, negative on land. Clamped to about ±1500. */
  coastDistance(x: number, z: number): number;
  /** 0 = behind the moles, flat water … 1 = open sea. */
  exposureAt(x: number, z: number): number;
  /** false when the ground certainly hides whatever stands in the water at x,z (radius r) from the camera. Ignores buildings. */
  seen(x: number, z: number, r?: number): boolean;
  /** changes whenever the answer of `seen` may have changed */
  readonly sightVersion: number;
  /** any sea in the picture right now? */
  readonly inView: boolean;
  /** 0 = morning glass, ~0.35 = usual breeze, 1 = storm. Follows wind and time of day; override with setState. */
  readonly state: number;
  /** Pin the sea state (null = automatic). */
  setState(v: number | null): void;
  /** true while the camera is under the surface */
  readonly underwater: boolean;
}

declare module '@/core/api' {
  interface Events { 'sea:underwater': { under: boolean } }
}
