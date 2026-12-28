// Public types of the `traffic` service. Narrative: docs/contracts/traffic.md
import type { Vehicle } from '@/systems/vehicles/api';

export interface TrafficVehicle {
  readonly id: number;
  x: number; z: number;
  /** compass degrees */
  heading: number;
  /** m/s */
  speed: number;
  length: number; width: number;
  kind: 'car' | 'bus' | 'tram' | 'train' | 'other';
  /** drawn vehicle, null while only simulated */
  vehicle: Vehicle | null;
}
export interface TrafficApi {
  /** visit moving vehicles (cars, buses, trams) whose centre is within r. The object is reused: copy what you keep. */
  near(x: number, z: number, r: number, visit: (v: TrafficVehicle) => void): void;
  /**
   * May somebody who needs `seconds` to cross step onto the road at (x, z)? False when a vehicle that is not already yielding would arrive
   * within that time. Signals are not considered: ask `signals.walk` first.
   */
  clearToCross(x: number, z: number, seconds?: number): boolean;
  /** Somebody stands on / wants the zebra `walkEdge` (index into roads.walk): cars yield for the next ~1.2 s. Call again while on it. */
  claimCrossing(walkEdge: number): void;
  /** The clock of a zebra without lights, shared by walkers and drivers. true = people may step off now. Either half of the zebra gives the same answer. Only reads. */
  zebraOpen(walkEdge: number): boolean;
  /** the zebra (group id) a walk edge belongs to: both halves give the same number */
  zebraOf(walkEdge: number): number;
  /** Put something solid on the road for the drivers (a person, a cart, a stage). Returns remove(). Update x, z in place. */
  addObstacle(o: { x: number; z: number; r: number; vx?: number; vz?: number }): () => void;
  /** Keep random traffic out of a circle (cutscenes, races). Cars inside drive out; none are spawned or routed in. Returns release(). */
  requestClear(x: number, z: number, r: number): () => void;
  /** Mission car: joins traffic at the nearest lane and drives to `to` (null = wanders). null when no lane or room is found. */
  spawn(type: string, at: { x: number; z: number }, opts?: { to?: { x: number; z: number }; seed?: number; taxi?: boolean; onArrive?: () => void; speedFactor?: number }): MissionCar | null;
  /** 0 = no cars … 1 = normal … 2. Multiplies the hour / settings density. */
  density: number;
  /** last frame */
  stats(): Record<string, number>;
}
export interface MissionCar { readonly vehicle: Vehicle; readonly remaining: number; readonly arrived: boolean; stop(): void; go(): void; dispose(): void }
declare module '@/core/api' { interface Events { 'traffic:horn': { x: number; y: number; z: number } } }
