// Public types of the `animals` service. Docs: docs/contracts/animals.md
import type * as THREE from 'three';

export type Species = 'cat' | 'dog' | 'gull' | 'pigeon' | 'cormorant' | 'crow' | 'sparrow' | 'swift' | 'swan' | 'duck' | 'butterfly' | 'moth' | 'lizard' | 'dolphin';

/** Read-only view of one animal (live object: copy what you keep). */
export interface AnimalInfo {
  readonly id: string; readonly species: Species;
  readonly x: number; readonly y: number; readonly z: number;
  /** what it is doing: a clip name ('loaf', 'walk', 'fly', …) */ readonly doing: string;
  /** coat / plumage name, cats and dogs only */ readonly coat?: string;
  /** known by name to the locals */ readonly name?: string;
}
export type PerchKind = 'gull' | 'pigeon' | 'cormorant' | 'crow' | 'sparrow' | 'cat';
export interface Perch { x: number; y: number; z: number; /** compass degrees the animal faces (birds turn into the wind when omitted) */ heading?: number }

/** A dog on a lead for a walker of the `people` system. */
export interface DogCompanion {
  readonly id: string;
  /** Call every frame (or every few frames) with the walker's feet, compass heading, speed in m/s and, if known, the world position of the hand that holds the lead. */
  follow(x: number, y: number, z: number, heading: number, speed: number, hand?: { x: number; y: number; z: number }): void;
  readonly position: THREE.Vector3;
  /** force an action while the walker stands: 'sit' | 'stand' | 'wag' | 'sniff' | null (own choice) */
  act(a: 'sit' | 'stand' | 'wag' | 'sniff' | null): void;
  remove(): void;
}
/** Somewhere pigeons gather to be fed: put an old man or a child with crumbs there. */
export interface FeedingSpot { id: string; x: number; y: number; z: number; /** compass heading the feeder looks (toward the flock) */ heading: number; place: string; /** set by the consumer while somebody stands here: the flock gathers closer and pecks */ taken?: unknown }

export interface AnimalsApi {
  readonly ready: boolean;
  near(x: number, z: number, r: number, species?: Species | Species[]): AnimalInfo[];
  nearest(x: number, z: number, r: number, species?: Species | Species[]): AnimalInfo | null;
  /** Something frightening happened (firecracker, car, running child). strength 0..1, default 1 */
  scare(x: number, z: number, r: number, strength?: number): void;
  /** Food on the ground: cats and gulls (fish), pigeons and sparrows (bread, seeds) within ~25 m come and eat. */
  feed(x: number, z: number, food?: 'fish' | 'bread' | 'seeds', by?: 'player' | 'npc'): void;
  /** Pet the nearest cat within r (as the player does with E). false = nobody there. */
  pet(x: number, z: number, r?: number): boolean;
  /** Tell cats whether the player carries fish: enables «Нагодувати» and makes cats follow. */
  setCarryingFish(count: number): void;
  /** Named group of perches; the same name replaces, null removes. Used while within ~400 m of the focus. */
  addPerches(group: string, species: PerchKind | PerchKind[], points: Perch[] | null): void;
  readonly feedingSpots: readonly FeedingSpot[];
  /** Dog on a lead. `seed` decides breed colour and size. */
  dogOnLead(seed: number, at: { x: number; y: number; z: number; heading: number }): DogCompanion;
  stats(): Record<string, number>;
}

declare module '@/core/api' {
  interface Events {
    'animals:petted': { id: string; name?: string; coat?: string; count: number };
    'animals:fed': { id: string; species: Species; by: 'player' | 'npc'; name?: string };
    'animals:flush': { species: Species; x: number; z: number; count: number };
    /** a yard dog barks behind a fence as somebody passes */
    'animals:bark': { x: number; y: number; z: number };
    'animals:theft': { x: number; y: number; z: number };
  }
}
