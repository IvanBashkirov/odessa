// Public types of the `transit` service. Narrative: docs/contracts/traffic.md
import type { Names } from '@/systems/roads/api';
import type { Vehicle } from '@/systems/vehicles/api';

export type TransitMode = 'tram' | 'trolleybus' | 'marshrutka' | 'train';
export interface Arrival { mode: TransitMode; ref: string; dest: Names; /** seconds, estimated */ eta: number; /** metres still to travel */ dist: number }
export interface TransitUnit {
  readonly id: number; readonly mode: TransitMode; readonly ref: string; dest: Names;
  x: number; z: number; speed: number; doorsOpen: boolean; atStop: Names | null; next: Names | null; vehicle: Vehicle | null;
}
export interface TransitApi {
  /** next vehicles to call at the stop(s) within r metres of the point */
  arrivals(x: number, z: number, r?: number, max?: number): Arrival[];
  near(x: number, z: number, r: number): TransitUnit[];
  /** the ride the player is on, or null */
  readonly ride: { unit: TransitUnit; stopsLeft: number; next: Names | null; metresToNext: number } | null;
  /** put the player aboard a unit (missions, photo spots). False when it has no drawn vehicle yet. */
  board(unitId: number, opts?: { drive?: boolean }): boolean;
  /** all lines: number, mode, termini, polyline — for the map */
  readonly lines: { mode: TransitMode; ref: string; from: Names; to: Names; pts: ArrayLike<number> }[];
  /** taxi ride from where the player stands. False when no route. */
  taxi(to: { x: number; z: number; name: string }): boolean;
}
declare module '@/core/api' {
  interface Events {
    'transit:board': { mode: TransitMode; ref: string; dest: Names };
    'transit:stop': { mode: TransitMode; ref: string; stop: Names; next: Names | null };
    'transit:alight': { mode: TransitMode; ref: string; stop: Names | null };
  }
}
