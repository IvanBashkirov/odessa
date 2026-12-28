// Public interface of the `audio` service. Import TYPES from here; get the instance with ctx.use<AudioApi>('audio').
import type * as THREE from 'three';

/** Mixer buses. `radio` is the in-car radio / title theme path that follows the user's "music" volume. */
export type BusName = 'master' | 'ambience' | 'sfx' | 'music' | 'voice';

/** Anything with a place: an Object3D, a live position getter, or a fixed point. */
export type Anchor = THREE.Object3D | THREE.Vector3 | (() => THREE.Vector3 | { x: number; y: number; z: number });

/** Continuous (looping / parametric) sounds. */
export type EmitterKind =
  | 'engine' | 'tram' | 'trolley' | 'fountain' | 'crowd' | 'market' | 'cafe' | 'children' | 'musician' | 'music' | 'radio'
  | 'generator' | 'transformer' | 'fridge' | 'grill' | 'waves' | 'quay' | 'crickets' | 'leaves' | 'flag' | 'pigeons' | 'loop';

export type EngineClass = 'zhiguli' | 'modern' | 'electric' | 'marshrutka' | 'bus' | 'truck' | 'moto' | 'scooter' | 'boat';
export type SurfaceName = 'asphalt' | 'sett' | 'tiles' | 'sand' | 'dirt' | 'grass' | 'wood' | 'water' | 'gravel' | 'metal' | 'stone';
export type MusicianPiece = 'accordion' | 'klezmer' | 'violin' | 'guitar';
export type SpaceName = 'street' | 'courtyard' | 'arch' | 'open' | 'beach' | 'hall' | 'underpass' | 'interior';

export interface EmitterParams {
  /** linear loudness multiplier, default 1 */
  gain?: number;
  /** metres at which the sound is at full level / beyond which it is not rendered */
  ref?: number; range?: number;
  // engine
  cls?: EngineClass;
  /** revs per minute. Omit it and pass `speed` (m/s) + `throttle`: an automatic gearbox works the revs out. */
  rpm?: number;
  /** 0..1 */
  throttle?: number;
  /** m/s, along the vehicle; also drives tyre roll, tram rumble */
  speed?: number;
  surface?: SurfaceName | string;
  /** 0..1 lateral slip → skid */
  skid?: number;
  /** false = engine off (tyres still roll) */
  running?: boolean;
  /** the listener is inside this vehicle: closer, boomier, no distance loss */
  inside?: boolean;
  // tram
  /** track curvature 1/r in 1/m (0.04 = a tight 25 m street corner) → flange squeal */
  curve?: number;
  // musician / music / radio
  piece?: MusicianPiece | string;
  // loop: the name of any looping recipe in the bank (see AudioApi.kinds())
  name?: string;
}

export interface Emitter {
  set(p: EmitterParams): void;
  /** fade out (seconds, default 0.3) and release */
  stop(fade?: number): void;
  /** same as stop() */
  remove(): void;
  readonly alive: boolean;
}

export interface OneShotParams {
  gain?: number;
  /** playback-rate multiplier; omitted = small random variation */
  pitch?: number;
  ref?: number; range?: number;
  delay?: number;
  bus?: BusName;
  /** choose a variant; omitted = random, never the same twice running */
  variant?: number;
  surface?: SurfaceName | string;
}

export interface ZoneOverride {
  x: number; z: number;
  /** full effect inside `radius`, fading to none over `falloff` metres (default 15) */
  radius: number; falloff?: number;
  /** forced ambience bed levels 0..1+, e.g. { crowd: 0.8, traffic: 0 } — see docs/contracts/audio.md for bed names */
  beds?: Record<string, number>;
  space?: SpaceName;
}

export interface RadioApi {
  readonly on: boolean;
  /** station id, or null when off */
  readonly station: string | null;
  readonly stations: { id: string; name: string; freq: string; blurb: string }[];
  power(on: boolean): void;
  next(): void;
  tune(id: string): void;
}

export interface AudioApi {
  /** AudioContext is running (after the first user gesture). Every call is safe before that. */
  readonly running: boolean;
  /** Start a continuous sound. Returns a handle at once; far emitters cost nothing. */
  emitter(kind: EmitterKind, at: Anchor, params?: EmitterParams): Emitter;
  /** Fire and forget. `at` = null plays it non-positionally (UI, inside the head). Unknown kinds are ignored. */
  oneShot(kind: string, at: Anchor | null, params?: OneShotParams): void;
  setVolume(bus: BusName, v: number): void;
  getVolume(bus: BusName): number;
  /** Landmark soundscapes. Call again with the same id to change it, with null to remove it. */
  zoneOverride(id: string, o: ZoneOverride | null): void;
  /** 0 = outside, 1 = fully indoors (muffles the world). */
  setIndoors(k: number): void;
  radio: RadioApi;
  /** Non-positional score. 'theme' = title screen, 'discovery' = short phrase of the theme. */
  playMusic(piece: 'theme' | 'discovery' | string, opts?: { fade?: number; gain?: number }): void;
  stopMusic(fade?: number): void;
  /** Ring a clock now: the town hall's waltz (+ hour strokes), or the cathedral. Safe to call from a landmark: the hall refuses to repeat within 90 s. */
  chime(place: 'duma' | 'cathedral', hour?: number): void;
  /** Where the street musicians stand, and when (hours, may wrap past midnight): put a figure there. */
  readonly spots: readonly { id: string; piece: string; x: number; z: number; from: number; to: number; note: string }[];
  /** Names usable with oneShot() and emitter('loop', …, { name }). */
  kinds(): { oneShots: string[]; loops: string[] };
}

declare module '@/core/api' {
  interface Events {
    /** Ask for a sound without holding the service. at: world position, or omit for non-positional. */
    'audio:play': { kind: string; at?: { x: number; y: number; z: number }; gain?: number; pitch?: number; surface?: string };
    'audio:running': Record<string, never>;
    /** emitted by audio when the car radio changes (UI may show a toast) */
    'audio:station': { id: string | null; name: string; freq: string; blurb: string };
    /** emitted by audio when a time signal starts, for UI / NPC reactions */
    'audio:chime': { place: 'cathedral' | 'cityhall'; strikes: number };
  }
}
