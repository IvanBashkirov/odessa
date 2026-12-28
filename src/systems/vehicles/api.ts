// Public API of the vehicles system. Consumers: import type { VehiclesApi, Vehicle } from '@/systems/vehicles/api';
//   const v = await ctx.when<VehiclesApi>('vehicles');
import type * as THREE from 'three';

export type VehicleClass =
  | 'car' | 'van' | 'truck' | 'bus' | 'marshrutka' | 'trolleybus' | 'tram' | 'scooter' | 'bicycle' | 'kickscooter' | 'carriage' | 'service';

export interface SeatInfo {
  /** 'driver' | 'passenger' | 'standing' */
  role: 'driver' | 'passenger' | 'standing';
  /** hip point in vehicle space (x right, y up from ground, z BACKWARD — forward is -Z), metres */
  x: number; y: number; z: number;
  /** yaw offset in degrees (0 = facing forward) */
  yaw: number;
}
export interface DoorInfo {
  name: string;
  /** outside point where a person stands to use the door (vehicle space) */
  x: number; y: number; z: number;
  side: 'L' | 'R';
}

export interface VehicleTypeInfo {
  id: string;
  name: { uk: string; ru: string; en: string };
  cls: VehicleClass;
  /** metres */
  length: number; width: number; height: number;
  wheelbase: number; track: number; wheelRadius: number;
  /** z of the front axle in vehicle space (negative = ahead of the origin); origin = centre of the footprint, on the ground */
  frontAxleZ: number;
  mass: number;
  /** km/h */
  topSpeed: number;
  /** seconds 0→60 km/h */
  accel: number;
  seats: SeatInfo[];
  doors: DoorInfo[];
  /** relative frequency by district kind ('default' is the fallback); 0 / absent = never picked */
  weights: Record<string, number>;
  /** usual paint colours with weights */
  colors: [string, number][];
  /** follows rails */
  rail?: boolean;
  /** may be parked at a kerb by the parking layer / picked for ordinary traffic */
  parkable: boolean; traffic: boolean;
}

export interface VehicleControls {
  /** -1..1 (negative = reverse when stopped / slow), brake 0..1, steer -1 (left) .. 1 (right) */
  throttle: number; brake: number; steer: number; handbrake: boolean;
}

export type VehicleMode =
  /** full driving model with collisions (player, stunts) */
  | 'physics'
  /** follows setPath() or place(): no physics, correct wheel spin / steer / lean / lights */
  | 'kinematic'
  | 'parked';

export interface PathOpts {
  /** target speed m/s (change later with setSpeed) */
  speed?: number;
  /** start distance along the path */
  s?: number;
  loop?: boolean;
  /** called once when the end is reached (non-loop). Set a new path from here for a seamless hand-over. */
  onEnd?: (v: Vehicle, overshoot: number) => void;
  /** max acceleration / braking m/s² used to approach the target speed (defaults 1.6 / 3) */
  accel?: number; decel?: number;
}

export interface LightState { head: boolean; tail: boolean; brake: boolean; left: boolean; right: boolean; hazard: boolean; reverse: boolean; interior: boolean; beacon: boolean }

export interface Vehicle {
  readonly id: number;
  readonly type: string;
  readonly info: VehicleTypeInfo;
  /** Transform node (add avatars, passengers, sounds as children). Already in the scene. Forward is local -Z, origin on the ground. */
  readonly object: THREE.Object3D;
  mode: VehicleMode;
  /** signed forward speed, m/s */
  speed: number;
  /** compass heading, degrees */
  readonly heading: number;
  setControls(c: Partial<VehicleControls>): void;
  /** Kinematic / rail follower along world XZ [x,z,x,z…] (flat). Switches to kinematic mode (trams keep physics-like inertia). */
  setPath(poly: ArrayLike<number> | null, opts?: PathOpts): void;
  /** target speed (m/s) along the path */
  setSpeed(v: number): void;
  /** distance travelled along the current path, and its length */
  pathS: number; readonly pathLength: number;
  /** Alternative to setPath: drive the pose yourself each frame (kinematic). y is resolved from the ground when omitted. */
  place(x: number, z: number, heading: number, speed?: number, y?: number): void;
  readonly lights: LightState;
  /** route card / number box / destination blind (trams, buses, marshrutkas) */
  setRoute(number: string, destination?: string): void;
  /** 0 closed … 1 open. name omitted = all passenger doors. Animated. */
  setDoors(open: number, name?: string): void;
  horn(on?: boolean): void;
  /** Object3D at seat i of info.seats (origin on the cushion, facing -Z): parent passengers here */
  seat(i: number): THREE.Object3D;
  /** Mountable for the player system (docs/contracts/player.md) */
  readonly mountable: unknown;
  /** Mountable for riding along on seat i (index into info.seats); exit only when (almost) standing still */
  passenger(i?: number): unknown;
  /** true while a driver (player or AI) owns it; parking / despawn code must leave it alone */
  occupied: boolean;
  /** metres added to the height of the wheels: rail head over the road (0.02 street, 0.085 grass, 0.24 ballast with `groundAt` under it). Default 0; ease it yourself */
  groundOffset: number;
  /** height of the surface under a wheel at (x, z); y = where the vehicle is now. undefined = ask the collision world. Set it for bridge decks and flyovers whose surface may not be loaded */
  ground: GroundHook | null;
  dispose(): void;
}
export type GroundHook = (x: number, z: number, y: number) => number | undefined;

export interface SpawnOpts {
  x: number; z: number; heading: number; y?: number;
  /** css / hex colour; default = deterministic pick from the type's colours */
  color?: string | number;
  /** e.g. 'ВН 4821 КА'; default = deterministic Odessa plate */
  plate?: string;
  /** starting mode; default 'physics' ('kinematic' when ai) */
  mode?: VehicleMode;
  /** starts in kinematic mode */
  ai?: boolean;
  /** determinism key (default: position hash) */
  seed?: number;
  route?: { number: string; destination?: string };
  taxi?: boolean;
  /** 0 clean … 1 filthy */
  dirt?: number;
}

export interface ParkedInfo { x: number; y: number; z: number; heading: number; type: string; length: number; width: number; height: number; abandoned: boolean;
  /** a point where something can lie, in the world, with the surface normal (the tilt of the street and the kerb included); null = this body has no such place. Heights are exact once the car has been drawn within 130 m of the camera. Reused objects: copy what you keep */
  bonnet: Perch | null; roof: Perch | null }
export interface Perch { x: number; y: number; z: number; nx: number; ny: number; nz: number }

export interface VehiclesApi {
  /** already resolved when the service appears: it is provided once the models are loaded */
  ready: Promise<void>;
  catalog: Record<string, VehicleTypeInfo>;
  /** weighted deterministic pick for a district kind */
  pick(kind: string, rng: () => number, filter?: (t: VehicleTypeInfo) => boolean): string;
  /** throws on an unknown type id */
  spawn(type: string, opts: SpawnOpts): Vehicle;
  /** same as v.dispose() */
  despawn(v: Vehicle): void;
  /** parked cars near a point (reused object: copy what you keep) */
  parkedNear(x: number, z: number, r: number, visit: (c: ParkedInfo) => void): void;
  /** turn the parked car nearest to (x,z) into a live vehicle, or null when none within r */
  takeParked(x: number, z: number, r: number): Vehicle | null;
  /** live vehicles (parked instances are not in here) */
  readonly live: ReadonlySet<Vehicle>;
  nearest(x: number, z: number, r: number, filter?: (v: Vehicle) => boolean): Vehicle | null;
  stats(): Record<string, number>;
}

declare module '@/core/api' {
  interface Events {
    /** continuous engine state of the vehicle the player is in (every frame while mounted) */
    'vehicle:engine': { vehicle: Vehicle; rpm: number; load: number; speed: number; cls: VehicleClass; gear: number };
    'vehicle:start': { vehicle: Vehicle };
    'vehicle:stop': { vehicle: Vehicle };
    /** 0..1 tyre slip, emitted while slipping, and once with 0 when it ends */
    'vehicle:skid': { vehicle: Vehicle; amount: number; surface: string };
    'vehicle:horn': { vehicle: Vehicle; on: boolean };
    'vehicle:impact': { vehicle: Vehicle; x: number; y: number; z: number; force: number; tag?: string };
    'vehicle:door': { vehicle: Vehicle; open: boolean; kind: 'car' | 'folding' | 'sliding' };
    'vehicle:bump': { vehicle: Vehicle; force: number };
    'tram:bell': { vehicle: Vehicle };
  }
}
