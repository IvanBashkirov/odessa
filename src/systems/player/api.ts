// PUBLIC API of the player system. Human-readable version: docs/contracts/player.md
import type * as THREE from 'three';
import type { GameContext, InputAction, InputApi, PlayerState } from '@/core/api';

/** Anything the player can get into / onto. */
export interface Mountable {
  kind: 'car' | 'tram' | 'bus' | 'boat' | 'bike' | 'cablecar' | 'funicular' | 'seat';
  /** what the camera follows. Local −Z is the FRONT (rotation.y = −heading) unless `front` says otherwise. */
  object: THREE.Object3D;
  /** where the player's body is placed (origin = seat cushion, same front convention). Body is hidden if absent. */
  seat?: THREE.Object3D;
  camera: { distance: number; height: number; /** eye position in `object` local space */ firstPerson?: THREE.Vector3 };
  /** m/s, for HUD and camera FOV (signed: negative = reversing). */
  speed: number;
  /** present when the player controls it; absent for passengers. Called from player.update (order 200). */
  drive?(dt: number, input: InputApi, ctx: GameContext): void;
  /** safe place to stand on exit, null = cannot exit now */
  exitPoint(): THREE.Vector3 | null;
  onEnter?(ctx: GameContext): void;
  onExit?(ctx: GameContext): void;

  // ── optional extras
  front?: '-z' | '+z';
  /** how the body is posed on `seat`. Default: 'ride' for kind 'bike', else 'drive' when drive() exists, else 'sit'. */
  pose?: 'sit' | 'drive' | 'stand' | 'ride';
  /** shown to the player: "ВАЗ-2101", "Трамвай № 5". */
  label?: string;
  /** toast when exitPoint() returned null. */
  cannotExitText?: string;
  /** your own object, for people who find the mountable through ctx.player.vehicle. */
  ref?: unknown;
}

export interface PlayerApi extends PlayerState {
  mount(m: Mountable): boolean;
  /** Leaves the current mountable (asks exitPoint()). false = could not. */
  unmount(): boolean;
  readonly mounted: Mountable | null;
  /** Sit somewhere: seat cushion position + the direction the sitter faces. Any movement / enterExit stands up. */
  sit(at: THREE.Vector3, heading: number): boolean;
  /** Scripted climb (ladders, quays): moves the body to `to` over `seconds`, then back to normal control. */
  climbTo(to: THREE.Vector3, seconds?: number): void;
  /** Puts the player on the last good ground (or the nearest street) after a short fade. For a menu entry «Я застрял». */
  unstuck(): void;
  emote(name: 'wave' | 'squat' | 'none'): void;
  /** Avatar spec is passed to the `characters` service. Persisted. */
  setAvatar(spec: unknown): void;
  /** Freeze controls (dialogue, cutscene). Nested by key. */
  freeze(key: string, on: boolean): void;
  readonly frozen: boolean;
  /** true while a teleport is fading / waiting for the world to stream in. */
  readonly teleporting: boolean;
  readonly grounded: boolean;
  /** horizontal speed m/s (or the vehicle's speed) */
  readonly speed: number;
  /** what is under the feet: 'asphalt' | 'sett' | 'slabs' | 'tiles' | 'concrete' | 'dirt' | 'gravel' | 'ballast' | 'grass' | 'sand' | 'sand_wet' | 'wood' | 'metal' | 'stone' | 'carpet' | 'water' */
  readonly surface: string;
  readonly cameraMode: 'third' | 'first' | 'chase' | 'idle';
  setCameraMode(m: 'third' | 'first'): void;
  /** camera look direction, compass degrees / degrees up */
  readonly lookHeading: number; readonly lookPitch: number;
  setLook(heading: number, pitch?: number): void;
  /** true if the camera belongs to the player system. Call ctx.claimCamera('you') to borrow it, returnCamera() to give it back. */
  returnCamera(): void;
}

export interface Interaction {
  id: string;
  position: THREE.Vector3 | (() => THREE.Vector3);
  /** metres, measured in the horizontal plane (vertical tolerance 2.2 m) */
  radius: number;
  /** what the hint says: 'Сесть в трамвай' … use the UI language where you can. */
  label: string | ((ctx: GameContext) => string);
  /** default 'interact' (E). Entering vehicles: 'enterExit' (F). */
  action?: InputAction;
  /** higher wins among candidates on the same action. Default 0. */
  priority?: number;
  canUse?(ctx: GameContext): boolean;
  onUse(ctx: GameContext): void;
  /** also offered while the player is inside something. Default false. */
  whileMounted?: boolean;
}

export interface InteractApi {
  /** returns remove() */
  add(i: Interaction): () => void;
  remove(id: string): void;
  readonly current: Interaction | null;
}

declare module '@/core/api' {
  interface Events {
    /** one foot touched the ground. volume 0..1 grows with speed. */
    'player:step': { surface: string; foot: 'L' | 'R'; speed: number; volume: number; x: number; y: number; z: number };
    'player:jump': { surface: string };
    /** impact speed m/s (≥ 6 is a heavy landing) */
    'player:land': { surface: string; speed: number };
    'player:splash': { x: number; y: number; z: number; strength: number };
    /** one swimming stroke */
    'player:stroke': { strength: number };
    'player:mount': { kind: Mountable['kind']; mountable: Mountable };
    'player:unmount': { kind: Mountable['kind']; mountable: Mountable };
    'player:emote': { name: string };
    /** the player was wedged or fell out of the world and has been put back */
    'player:rescued': { why: 'wedged' | 'fell' | 'asked'; x: number; z: number };
    'player:arrived': { x: number; z: number };
  }
}
