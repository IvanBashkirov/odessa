// Public types of the atmosphere + post systems. Import TYPES from here; get instances with ctx.use(...).
import type * as THREE from 'three';

export type LampKind = 'street' | 'bulb' | 'sign' | 'glow' | 'facade' | 'shop';
export type LampRole = 'heritage' | 'park' | 'arterial' | 'street' | 'lane' | 'yard' | 'entrance';
export interface Lamp {
  /** position of the light source itself (the lantern), world metres */
  x: number; y: number; z: number;
  /** sRGB hex / css / THREE.Color. Sodium 0xffb46b, warm LED 0xffd9a8, cold LED 0xe4eeff */
  color: THREE.ColorRepresentation;
  /** metres at which the light has faded to nothing (street lamp 16–26, avenue mast 30–38) */
  range: number;
  /** 1 = a normal street lamp */
  intensity: number;
  /** street (default): lit downward + glow. bulb: omnidirectional + glow. sign, shop: soft spill, small glow. facade: hidden floodlight, no visible glow.
   *  glow: only a sprite, no light. Anything else is treated as `bulb` and named once in the console */
  kind?: LampKind;
  /** public lighting only: `role` and `led` choose the colour (see the contract) and override `color` */
  role?: LampRole; led?: boolean;
  /** glow sprite diameter in metres (default by kind) */
  size?: number;
  /** false = also lit by day (default true: follows uNight, each lamp switching on at its own moment) */
  nightOnly?: boolean;
}

/** One moving light (headlight pair, tram lamp, torch, fire). Mutate the fields in place each frame. */
export interface DynamicLight {
  position: THREE.Vector3;
  /** unit direction of the beam; ignored when cone = 0 */
  direction: THREE.Vector3;
  color: THREE.Color;
  /** 0 = off */
  intensity: number;
  range: number;
  /** half angle in radians; 0 = omnidirectional */
  cone: number;
  remove(): void;
}

export interface LightsApi {
  /** Register the lamps of one chunk. Calling again with the same key replaces them. */
  addGroup(group: string, lamps: Lamp[]): void;
  removeGroup(group: string): void;
  /** Cheap (deferred) moving light; hundreds are fine. */
  dynamic(init?: Partial<Omit<DynamicLight, 'remove'>>): DynamicLight;
  /** Makes material.emissiveIntensity follow the night factor: day → `day` (default 0), night → `night` (default 1). */
  nightEmissive<T extends THREE.Material>(m: T, night?: number, day?: number): T;
  readonly lampCount: number;
}

export type WeatherName = 'clear' | 'hazy' | 'overcast' | 'storm';
export interface WeatherState {
  /** multiplies haze density (1 = clear August day) */
  haze: number;
  /** 0..1 cloud cover */
  cloud: number;
  /** 0..1 how dark / thick the clouds are */
  gloom: number;
  /** 0..1 rain amount (for others: wet roads, rain particles) */
  rain: number;
  /** m/s-ish */
  wind: number;
}

/** service name: 'sky' */
export interface SkyApi {
  weather: WeatherState;
  setWeather(name: WeatherName, seconds?: number): void;
  /** true sun direction even at night (unit vector, y < 0 below the horizon) */
  sun: THREE.Vector3;
  moon: THREE.Vector3;
  /** sun elevation in degrees */
  elevation: number;
  /** GLSL to paste into a ShaderMaterial: declares uAtmo/uSkyLut/uCloudMap and
   *  vec3 atmoSky(vec3 worldDir) — sky + clouds, no sun disc; vec3 atmoFog(vec3 color, vec3 viewDirWorld, float dist, float camY) */
  glsl: string;
  /** uniforms that go with `glsl` — spread the object, sharing the references */
  uniforms: Record<string, THREE.IUniform>;
}

/** service name: 'post' (absent with ?nosys=post or before it loads) */
export interface PostApi {
  dof: { enabled: boolean; /** metres */ focus: number; /** 0..1 blur strength */ aperture: number };
  /** -2..2 stops, photo mode */
  exposureBias: number;
  /** 0..1 */
  vignette: number;
  saturation: number;
  /** <0 cooler, >0 warmer (-1..1) */
  warmth: number;
  bloom: number;
  grain: number;
  /** Compile everything `object` needs (shadow variants too) without blocking; resolves when it can be shown. Call before scene.add. */
  warm(object: THREE.Object3D): Promise<void>;
}
