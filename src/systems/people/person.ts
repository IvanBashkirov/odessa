// A person: who they are, where they stand, and what they are up to. Movement lives in Mover (move.ts).
import type * as THREE from 'three';
import type { DynamicBody, GameContext, StaticShape } from '@/core/api';
import type { CharactersApi, CharacterSpec } from '@/systems/characters/api';
import { Body } from './body';
import type { Net } from './net';
import { yawOf } from './util';

/** a step of a playlist: clip, shortest and longest seconds */
export type Step = [string, number, number];
export type Mode = 'walk' | 'goto' | 'stay' | 'follow';
/** why somebody is in the world: decides who may recycle them */
export type Origin = 'ambient' | 'scene' | 'spot' | 'api';

let NEXT = 1;
export class Person {
  readonly id = NEXT++; body: Body; alive = true; origin: Origin = 'ambient';
  x: number; y: number; z: number; yaw: number; d2 = 1e9; vis = false; acc = 0; /** seconds squeezed between others, neighbours touching */ crush = 0; touch = 0; /** single file until */ file = 0;
  mode: Mode = 'stay'; v = 1.3; speed = 0;
  // on a network
  net: Net | null = null; edge = -1; dir: 1 | -1 = 1; s = 0; lane = 0; want = 0; pref = 0.5; dodge = 0; route: { edge: number; dir: 1 | -1 }[] | null = null; goal: { x: number; z: number } | null = null; arrived: ((ok: boolean) => void) | null = null;
  lastG: number | null = null; back = 0; /** seconds spent before something that must stay clear */ hold2 = 0; /** order counter: a newer order voids the older one */ gone2 = 0; readonly v2 = ((this.id * 7919) % 97) / 97; waitT = 0; pauseIn = 20; hurry = 0; leaving = false; turned = 0; kerb: { id: number; dir: 1 | -1 } | null = null;
  // straight line to a spot
  gx = 0; gz = 0; gy: number | undefined; gt = 0; then: (() => void) | null = null;
  // standing about
  list: Step[] = []; li = 0; lt = 0; hold = 0; until = Infinity; seat = 0; face: number; fixedY = false; after: (() => void) | null = null;
  leader: Person | null = null; mates: Person[] = []; side = 1;
  // talk
  name: string | null = null; group: string | null = null; tag = ''; scene: unknown = null; saidAt = -1e9; talkFn: ((p: Person) => void) | null = null; talkLabel: string | null = null; watch: 'player' | THREE.Vector3 | null = null; busyTalk = 0;
  walkClip: string | undefined; dyn: DynamicBody | null = null; solid = false; onGone: (() => void) | null = null; push = 0;
  /** trunks, posts, tables around: refreshed as they walk */ obs: StaticShape[] = []; /** how many of them are within reach (they come first) */ obn = 0; /** not before this may they change clothes again */ mixT = 0; obx = 1e9; obz = 1e9; obt = 0; /** stands in something: works free */ pinned = false; /** seconds pressed against it */ jam = 0; /** who they were before any change of clothes */ readonly base: CharacterSpec;
  constructor(private ctx: GameContext, private ch: CharactersApi, public spec: CharacterSpec, x: number, y: number, z: number, heading: number, clip: string, phase: number) {
    this.base = spec; this.x = x; this.y = y; this.z = z; this.yaw = this.face = yawOf(heading); this.body = new Body(ctx, ch, spec, clip, phase, x, y, z, this.yaw);
  }
  /** another human being of the same trade takes the place; only for those nobody is looking at */
  restyle(spec: CharacterSpec) { const b = this.body, clip = b.clip, ph = b.phase, v = b.gait; b.dispose(); this.spec = spec; this.body = new Body(this.ctx, this.ch, spec, clip, ph, this.x, this.y, this.z, this.yaw); if (v !== null) this.body.move(v, this.walkClip); }
  get arch() { return this.spec.archetype; }
}
