// CORE CONTRACTS. Every system codes against these interfaces.
// Core ships safe stubs for every service so a system can be developed and screenshotted in isolation;
// the owning system replaces the stub with ctx.provide(name, impl).
//
// RULE: always read services through ctx (ctx.terrain, ctx.gfx, ...) at call time — never cache a service
// in a field at init, because the stub may be replaced later by the real implementation.

import type * as THREE from 'three';

// ───────────────────────────────────────────────────────────── systems

export interface System {
  /** Must equal the folder name under src/systems/. */
  name: string;
  /**
   * Init + update order, ascending.
   *   0–99   services (gfx/atmosphere, textures, terrain, collision, input, ui shell)
   *   100–199 static world layers (ground, roads, buildings, vegetation, props, landmarks, sea)
   *   200–299 living things (player, vehicles, traffic, transit, people, animals)
   *   300–399 gameplay, audio, HUD, map
   */
  order?: number;
  /** Must return quickly. Kick off heavy loading in the background (use ctx.busy) — do not await it here. */
  init(ctx: GameContext): void | Promise<void>;
  /** Every frame. dt in seconds, clamped to 0.1. */
  update?(dt: number, ctx: GameContext): void;
  /** After every system's update (cameras, things that follow other things). */
  lateUpdate?(dt: number, ctx: GameContext): void;
  dispose?(): void;
}

// ───────────────────────────────────────────────────────────── services

export interface TerrainApi {
  /** false while the stub (flat y=0) is in place. Listen for bus 'terrain:ready'. */
  ready: boolean;
  /** Bare-ground height in metres above sea level at world x,z. Sea floor is negative. */
  heightAt(x: number, z: number): number;
  normalAt(x: number, z: number, out?: THREE.Vector3): THREE.Vector3;
  /** 0 = land, 1 = sea, 2 = inland water (limans, ponds). */
  waterAt(x: number, z: number): number;
}

export interface TimeApi {
  /** 0..24 local solar-ish hours. */
  hours: number;
  /** game-minutes per real second (default 1 → a day lasts 24 real minutes). 0 = frozen. */
  speed: number;
  /** 0 = full day, 1 = full night (smooth through dusk/dawn). Drive lamps and lit windows from this. */
  night: number;
  /** Unit vector pointing FROM the scene TOWARD the sun (or the moon at night). */
  sunDir: THREE.Vector3;
  set(hours: number): void;
}

/** A tileable PBR texture set. UVs are expected in metres / repeatMeters. */
export interface TexSet {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  /** World size (m) of one repeat of the texture. */
  repeatMeters: number;
}

export interface GfxApi {
  /**
   * Call ONCE on every material you create (before first render). Hooks it into sun shadow cascades,
   * aerial-perspective fog and other global shader features. Returns the same material.
   */
  prepMaterial<T extends THREE.Material>(m: T): T;
  /** Shared tileable texture library (see docs/contracts/textures.md for names). Unknown names return a neutral grey set. */
  tex(name: string): TexSet;
  /** Global uniforms for custom shaders; values are updated every frame. Share the objects, do not copy. */
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uAmbientColor: { value: THREE.Color };
    uNight: { value: number };
    uWind: { value: THREE.Vector2 };
  };
  /** If set, the core loop calls this instead of renderer.render(scene, camera) (post-processing owner sets it). */
  render: ((dt: number) => void) | null;
}

/** Static obstacle for the 2.5D collision world. */
export type StaticShape =
  | { kind: 'poly'; ring: ArrayLike<number>; y0: number; y1: number; tag?: string; ref?: unknown }
  | { kind: 'circle'; x: number; z: number; r: number; y0: number; y1: number; tag?: string; ref?: unknown }
  | { kind: 'segment'; ax: number; az: number; bx: number; bz: number; thickness: number; y0: number; y1: number; tag?: string; ref?: unknown };

/** A walkable / drivable surface that is not the terrain: bridge deck, stairs, pier, platform, tram floor. */
export interface SurfacePatch {
  /** footprint ring [x,z,...] */
  ring: ArrayLike<number>;
  /** surface height at a point inside the ring */
  heightAt(x: number, z: number): number;
  /** solid thickness below the surface (m). Things below (surface - thickness) pass underneath. Default 0.5 */
  thickness?: number;
  tag?: string;
}

export interface MoveResult { x: number; z: number; hit: boolean; nx: number; nz: number; tag?: string; ref?: unknown }
export interface RayHit { point: THREE.Vector3; normal: THREE.Vector3; distance: number; tag?: string; ref?: unknown }

export interface DynamicBody {
  /** circle in XZ; update x/z in place every frame */
  x: number; z: number; r: number; y0: number; y1: number;
  tag: string; ref?: unknown;
  /** if true other movers are pushed out of it (vehicles, people). */
  solid?: boolean;
}

export interface CollisionApi {
  /** Register obstacles under a group key (e.g. `buildings:12_-4`) so they can be removed when the chunk unloads. */
  addStatic(group: string, shapes: StaticShape[]): void;
  addSurfaces(group: string, patches: SurfacePatch[]): void;
  removeGroup(group: string): void;
  /**
   * Height of the highest walkable surface at (x,z) that is at or below yRef + stepUp.
   * Considers terrain + surface patches. With yRef omitted returns the topmost surface.
   */
  groundAt(x: number, z: number, yRef?: number, stepUp?: number): number;
  /** Slide a vertical capsule (radius r, spanning y0..y1) from (fx,fz) toward (tx,tz) against statics and solid dynamics. */
  moveCircle(fx: number, fz: number, tx: number, tz: number, r: number, y0: number, y1: number, self?: DynamicBody): MoveResult;
  /** Ray against terrain, surfaces and statics. For cameras, line of sight, placing things. */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): RayHit | null;
  /** Visit statics + dynamics overlapping a circle. */
  query(x: number, z: number, r: number, visit: (s: StaticShape | DynamicBody) => void): void;
  addDynamic(b: DynamicBody): void;
  removeDynamic(b: DynamicBody): void;
}

/** Logical input actions, already merged from keyboard / mouse / gamepad / touch. */
export type InputAction =
  | 'interact' | 'jump' | 'sprint' | 'crouch' | 'enterExit' | 'brake' | 'horn' | 'lights'
  | 'map' | 'menu' | 'photo' | 'camera' | 'radioNext' | 'phone' | 'confirm' | 'cancel';
export interface InputApi {
  /** -1..1. On foot: strafe / forward. In vehicles: steer / throttle. */
  moveX: number; moveY: number;
  /** look deltas for this frame (radians-ish, already scaled). */
  lookX: number; lookY: number;
  down(a: InputAction): boolean;
  /** true only on the frame the action went down. */
  pressed(a: InputAction): boolean;
  /** When a UI owns input (menus, map, dialogue) gameplay systems must ignore movement. */
  captured: boolean;
}

export interface UiApi {
  /** Small transient message. */
  toast(text: string, opts?: { icon?: string; ms?: number }): void;
  /** Big location banner, e.g. banner('вул. Дерибасівська', 'Deribasivska Street · Приморський район'). */
  banner(title: string, subtitle?: string): void;
  /** Contextual key hint ("E — сесть в трамвай"). Returns a function that removes it. */
  hint(action: InputAction, text: string): () => void;
  /** Speech line with original (Odessa Russian / Ukrainian) + English gloss. */
  subtitle(speaker: string, text: string, gloss?: string, ms?: number): void;
  /** Root element for systems that add their own DOM (must set pointer-events themselves). */
  root: HTMLElement;
}

export type PlayerMode = 'foot' | 'vehicle' | 'transit' | 'swim' | 'boat' | 'cutscene';
export interface PlayerState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** compass heading in degrees (0 = north, clockwise) */
  heading: number;
  mode: PlayerMode;
  /** the Object3D to follow (character or vehicle) */
  object: THREE.Object3D | null;
  /** set by the vehicle/transit system while the player is inside something */
  vehicle: unknown | null;
  /** Teleport (e.g. fast travel, address search). y is resolved from the ground when omitted. */
  teleport(x: number, z: number, heading?: number, y?: number): void;
}

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  quality: Quality;
  /** multiplies every layer's LOD distances (0.5 low … 1 high … 1.5 ultra) */
  viewScale: number;
  /** multiplies counts of ambient things: people, parked cars, clutter (0.4 low … 1 high) */
  density: number;
  shadows: boolean;
  post: boolean;
  lang: 'en' | 'uk' | 'ru';
  /** in-world sign language follows reality (Ukrainian); UI language follows `lang`. */
  hud: boolean;
  set<K extends keyof Settings>(k: K, v: Settings[K]): void;
}

// ───────────────────────────────────────────────────────────── bus

/** Extend via declaration merging from your system:  declare module '@/core/api' { interface Events { 'x:y': Payload } } */
export interface Events {
  'terrain:ready': TerrainApi;
  'settings:changed': { key: string };
  'time:set': { hours: number };
  'player:teleport': { x: number; z: number };
  'player:mode': { mode: PlayerMode };
  'resize': { width: number; height: number };
  'service:provided': { name: string };
}

export interface Bus {
  on<K extends keyof Events>(type: K, fn: (p: Events[K]) => void): () => void;
  emit<K extends keyof Events>(type: K, payload: Events[K]): void;
}

// ───────────────────────────────────────────────────────────── context

export interface Busy {
  /** number of in-flight loading jobs; the screenshot tool waits for 0. */
  count: number;
  begin(label?: string): void;
  end(label?: string): void;
  /** wrap a promise */
  track<T>(p: Promise<T>, label?: string): Promise<T>;
}

export interface DebugState {
  /** true when ?cam= / ?camw= pins a free camera: nobody else may move ctx.camera. */
  freeCam: boolean;
  /** true when ?shot=1: hide HUD, intro, menus; skip onboarding. */
  shot: boolean;
  params: URLSearchParams;
}

export interface GameContext {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  bus: Bus;
  settings: Settings;
  busy: Busy;
  debug: DebugState;
  /** Point the world streams around (defaults to the camera position; core keeps it updated). */
  focus: THREE.Vector3;
  /** Seconds since boot (unscaled). */
  elapsed: number;
  frame: number;

  // core-defined services (stubbed until provided)
  readonly terrain: TerrainApi;
  readonly time: TimeApi;
  readonly gfx: GfxApi;
  readonly collision: CollisionApi;
  readonly input: InputApi;
  readonly ui: UiApi;
  readonly player: PlayerState;

  /** Register / replace a service. Core names: terrain, time, gfx, collision, input, ui, player. Add your own freely. */
  provide<T>(name: string, impl: T): void;
  /** Current implementation or undefined (stubs count as defined for core names). */
  use<T>(name: string): T | undefined;
  /** Resolves when a non-stub implementation of the service has been provided. */
  when<T>(name: string): Promise<T>;
  /** true once a real (non-stub) implementation exists */
  has(name: string): boolean;

  /** Camera ownership: the last claimant drives ctx.camera. Returns true if you own it now. Ignored while debug.freeCam. */
  claimCamera(owner: string): boolean;
  cameraOwner: string | null;
}
