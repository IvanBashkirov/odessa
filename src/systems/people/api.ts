// Public types of the `people` service. Docs: docs/contracts/people.md
import type { CharacterSpec } from '@/systems/characters/api';

/** What somebody does when nobody scripts them. */
export type Behavior =
  /** joins the pavement network and strolls off */
  | 'walk'
  /** stays put and cycles through `clips` */
  | 'stay'
  /** joins the pavement network and heads for `goal`; then stays there */
  | 'goto';

export interface SpawnOpts {
  x: number; z: number;
  /** reference height for bridges / decks; default = topmost floor */
  y?: number;
  /** compass degrees */
  heading?: number;
  behavior?: Behavior;
  /** clips to cycle through while staying (default: the archetype's own idles) */
  clips?: string[];
  /** seat height above the floor when the clips are seated (default 0.45) */
  seat?: number;
  goal?: { x: number; z: number };
  /** name shown over subtitles, e.g. «Тётя Циля» */
  name?: string;
  /** phrase group from gazetteer/phrases.ts for barks and small talk; null = silent */
  group?: string | null;
  /** seed for looks when an archetype name is given (default: position) */
  seed?: number;
  /** never recycled by the ambient system (default true) */
  persistent?: boolean;
  /** replaces small talk: called when the player presses «Поговорить». Mission givers live here. */
  onTalk?: (p: PersonHandle) => void;
  /** label of the interact hint (default «Поговорить») */
  talkLabel?: string;
}

export interface PersonHandle {
  readonly id: number;
  readonly spec: CharacterSpec;
  readonly archetype: string;
  readonly x: number; readonly y: number; readonly z: number;
  /** compass degrees */
  readonly heading: number;
  readonly alive: boolean;
  /** name in subtitles */
  name: string;
  /** change what they do */
  stay(clips?: string[], heading?: number): void;
  walk(): void;
  /** on foot along pavements and crossings; resolves true on arrival, false if it cannot be reached or they are removed */
  goTo(x: number, z: number, opts?: { run?: boolean }): Promise<boolean>;
  /** follow the player (or stop following) */
  follow(on: boolean): void;
  /** one gesture clip on top of whatever they do (greet, point, shrug, laugh, …) */
  gesture(clip: string): void;
  /** follow a point with the head; 'player' tracks the player; null releases */
  look(at: { x: number; y: number; z: number } | 'player' | null): void;
  /** subtitle spoken by this person */
  say(text: string, gloss?: string, ms?: number): void;
  /** take over «Поговорить» (null = ordinary small talk again) */
  onTalk(fn: ((p: PersonHandle) => void) | null, label?: string): void;
  remove(): void;
}

export interface VignetteHandle { readonly id: string; readonly kind: string; readonly people: readonly PersonHandle[]; readonly alive: boolean; remove(): void }

export interface PeopleApi {
  /** `who` = archetype name or a full CharacterSpec */
  spawn(who: string | CharacterSpec, at: SpawnOpts): PersonHandle;
  /** One of `vignettes`; ignores opening hours. */
  vignette(kind: string, at: { x: number; z: number; heading: number; y?: number; seed?: number }): VignetteHandle | null;
  readonly vignettes: readonly string[];
  /** nearest first */
  near(x: number, z: number, r: number, archetype?: string): PersonHandle[];
  /** Dialogue, haggling, cards: for `ms` (default 5000) passers-by go round the circle and loiterers in it step aside. People you
   *  spawned, seated people, sellers and set pieces stay. Returns release(). Call again to prolong. */
  keepClear(x: number, z: number, r?: number, ms?: number): () => void;
  /** The same for a strip, e.g. from the camera to the two who talk (`r` = half width, default 0.7). The strip camera → player on foot is always kept clear. */
  keepClearLine(a: { x: number; z: number }, b: { x: number; z: number }, r?: number, ms?: number): () => void;
  /** nobody appears here while set (cutscenes, landmarks). Returns remove(). */
  exclude(x: number, z: number, r: number): () => void;
  /** Transit: `n` people waiting within 14 m of (x,z) walk to the door and vanish into it. Returns how many go. */
  board(x: number, z: number, door: { x: number; z: number }, n: number): number;
  /** Transit: `n` people step out at the door and walk away. */
  alight(door: { x: number; z: number; heading: number }, n: number): void;
  readonly stats: { total: number; walkers: number; staying: number; heroes: number; scenes: number; ms: number };
}

declare module '@/core/api' {
  interface Events {
    /** somebody said a line to / near the player */
    'people:say': { id: number; archetype: string; x: number; y: number; z: number; text: string };
    /** the player pressed «Поговорить» */
    'people:talk': { id: number; archetype: string; x: number; z: number };
  }
}
