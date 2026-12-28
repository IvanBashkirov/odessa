// Public types of the `characters` service. See docs/contracts/characters.md
import type * as THREE from 'three';
import type { Rng } from '@/shared/rng';

export type Sex = 'm' | 'f';
export type Age = 'child' | 'teen' | 'adult' | 'elder';

export type Pattern =
  | 'plain' | 'stripes' | 'sailor' | 'check' | 'floral' | 'dots' | 'sidestripes' | 'gingham' | 'pinstripe' | 'denim' | 'knit' | 'hoops' | 'straw' | 'leopard' | 'placket' | 'hivis';

/** One worn part. `part` is a key of the wardrobe (see `characters.parts`). Colours are sRGB hex numbers. */
export interface Wear { part: string; color?: number; color2?: number; pattern?: Pattern }

/** 0..1 sliders (0 = none). They only change geometry. */
export interface Shape { fat: number; belly: number; muscle: number; bust: number; hips: number }

export interface CharacterSpec {
  archetype: string;
  sex: Sex;
  age: Age;
  /** metres, bare foot, 1.0 … 2.0 */
  height: number;
  shape: Shape;
  skin: number;
  hair: number;
  /** clothes, shoes, hair style, headgear */
  wear: Wear[];
  /** baked-in props (bone attached): 'stick', 'handbag', 'trolley', 'stroller', 'phone' … (see `characters.parts`) */
  props: Wear[];
  /** preferred clips — hints for whoever scripts behaviour */
  style: { idle: ClipName; walk: ClipName; run: ClipName; extra: ClipName[] };
}

export type ClipName = string;

/** a ready-made look for the player: pass `spec` to `ctx.player.setAvatar` (persisted by the player system); `spec.sex` gives the grammatical gender */
export interface PlayerLook { id: string; label: { ru: string; uk: string; en: string }; spec: CharacterSpec }

export interface ClipInfo {
  name: ClipName;
  /** seconds for one loop (or for the one-shot) */
  duration: number;
  loop: boolean;
  /** metres travelled per loop by a 1.75 m adult; 0 = in place. Real stride = `characters.strideOf(spec, clip)`. */
  stride: number;
  /** natural speed = stride / duration (m/s) for a 1.75 m adult */
  speed: number;
  /** what the clip needs from the world */
  tags: ('ground' | 'locomotion' | 'seat' | 'wall' | 'lying' | 'water' | 'vehicle' | 'gesture' | 'prop' | 'rail')[];
  /** seat height (m) the clip assumes, at the model origin, when tags has 'seat' / 'vehicle' (scale-free: hips are put there) */
  seatHeight?: number;
  /** prop part that makes sense with the clip */
  prop?: string;
}

export interface PlayOpts {
  /** cross-fade seconds (default 0.25) */
  fade?: number;
  /** playback rate (default 1) */
  speed?: number;
  /** default: the clip's own */
  loop?: boolean;
  /** start phase 0..1 */
  phase?: number;
  /** 'full' (default) replaces the base; 'upper' overlays spine/arms/head on top of locomotion or a base clip */
  layer?: 'full' | 'upper';
  onEnd?: () => void;
}

export type AttachSlot = 'handL' | 'handR' | 'head' | 'chest' | 'back' | 'hips' | 'footL' | 'footR' | 'ground';

/** Hero tier: an individual skinned mesh. */
export interface Character {
  readonly spec: CharacterSpec;
  /** Put this in the scene. Origin = ground between the feet, +Y up, FACES +Z. rotation.y = Math.PI - headingDeg * DEG */
  readonly object: THREE.Object3D;
  /** true once the mesh has been built (a few ms after create); until then `object` is empty */
  readonly ready: boolean;
  readonly whenReady: Promise<void>;
  /** current base clip */
  readonly clip: ClipName;
  play(clip: ClipName, opts?: PlayOpts): void;
  /** stop the 'upper' overlay */
  stopUpper(fade?: number): void;
  /** Call every frame with metres/second along +Z and turn rate (rad/s). Blends idle → walk → jog → run, stride-matched. */
  setLocomotion(speed: number, turn?: number): void;
  /** Look at a world point with head + a little neck/chest; null releases. */
  lookAt(point: THREE.Vector3 | null): void;
  attach(slot: AttachSlot, object: THREE.Object3D): () => void;
  /** world position of a slot */
  slotPosition(slot: AttachSlot, out: THREE.Vector3): THREE.Vector3;
  /** advance animation; you call it (skip it for far / hidden ones) */
  update(dt: number): void;
  dispose(): void;
}

/** Crowd tier: one instance inside a shared GPU batch. */
export interface CrowdHandle {
  readonly spec: CharacterSpec;
  readonly clip: ClipName;
  /** yaw in radians: 0 faces +Z; use Math.PI - headingDeg * DEG */
  setTransform(x: number, y: number, z: number, yaw: number): void;
  /** GPU cross-fade; speed scales the playback rate */
  play(clip: ClipName, opts?: { fade?: number; speed?: number; phase?: number }): void;
  /** change the playback rate without a restart (match a mover's speed) */
  setSpeed(rate: number): void;
  /** current phase 0..1 of the clip (use it to start a hero at the same phase for an invisible swap) */
  phase(): number;
  setVisible(v: boolean): void;
  remove(): void;
}

export interface CrowdApi {
  add(spec: CharacterSpec, transform: { x: number; y: number; z: number; yaw: number }, clip?: ClipName, phase?: number): CrowdHandle;
  readonly count: number;
  /** last frame: instances per LOD and CPU ms */
  readonly stats: { drawn: number; lod: number[]; ms: number; looks: number };
}

export interface CharactersApi {
  /** 4 looks to choose from; [0] is the player's default */
  readonly playerLooks: readonly PlayerLook[];
  create(spec: CharacterSpec): Character;
  randomSpec(archetype: string, rng: Rng): CharacterSpec;
  readonly archetypes: readonly string[];
  readonly clips: Readonly<Record<ClipName, ClipInfo>>;
  /** every wardrobe / hair / headgear / prop part */
  readonly parts: readonly string[];
  /** metres per loop for this particular body */
  strideOf(spec: CharacterSpec, clip: ClipName): number;
  /** playback rate at which `clip` moves this body at `speed` m/s without foot-slide */
  rateFor(spec: CharacterSpec, clip: ClipName, speed: number): number;
  readonly crowd: CrowdApi;
}
