// Public interface of the `gameplay` service. See docs/contracts/gameplay.md
import type { GameContext } from '@/core/api';

/** Interface text in the three UI languages. */
export interface Tx { en: string; uk: string; ru: string }
/** A spoken line: the original (Odessa Russian or Ukrainian) and its English gloss. */
export type Line = readonly [text: string, gloss: string];

export type ItemId = string;
export interface ItemDef { name: Tx; /** shown in the pockets page */ note?: Tx; /** disappears when used */ use?: 'eat' | 'drink' | 'wear'; glyph: string }

export type PinKind = 'home' | 'school' | 'grandma' | 'kiss' | 'yard' | 'other';
/** One of "my places". This is also the exchange format (see exportPins). */
export interface Pin {
  id: string; kind: PinKind; name: string; note: string;
  x: number; z: number; /** compass heading the player looked when pinning */ h: number;
  street?: string; at: number;
  /** the remembered window: floor (1 = ground) and metres along the facade */
  window?: { floor: number; along: number };
}

export interface ActivityInfo { id: string; name: Tx; blurb: Tx; x: number; z: number; played: number; best?: number }

export interface GameplayApi {
  /** hryvnias in the pocket */
  readonly money: number;
  /** false = not enough; nothing is taken then */
  pay(amount: number, why?: string): boolean;
  earn(amount: number, why?: string): void;
  count(item: ItemId): number;
  give(item: ItemId, n?: number): void;
  /** false = the player does not have that many */
  take(item: ItemId, n?: number): boolean;
  /** add your own kind of item before you give it */
  defineItem(id: ItemId, def: ItemDef): void;

  readonly activities: readonly ActivityInfo[];
  /** id of the running activity or null */
  readonly active: string | null;
  /** starts it from anywhere; the activity guides the player to its place. false = another one is running */
  start(id: string, args?: unknown): boolean;
  stop(): void;

  readonly pins: readonly Pin[];
  addPin(p: Partial<Pin> & { x: number; z: number; name: string }): Pin;
  removePin(id: string): void;
  exportPins(): string;
  /** returns how many were added; throws on a file that is not ours */
  importPins(json: string): number;
  /** the camera rises to the remembered window at dusk */
  lookAtWindow(pinId: string): Promise<void>;

  discovered(placeId: string): boolean;
  /** leave a postcard now (tests, landmarks with their own trigger) */
  discover(placeId: string): boolean;
  /** open the notebook: 'cards' | 'places' | 'todo' | 'pockets' */
  openNotebook(tab?: string): void;
  /** reputation counters: 'yard' (lads), 'pryvoz' (sellers) */
  respect(who: string): number;
}

declare module '@/core/api' {
  interface Events {
    'gameplay:money': { money: number; delta: number };
    'gameplay:discover': { id: string; total: number };
    'gameplay:start': { id: string };
    'gameplay:end': { id: string; done: boolean };
    'gameplay:pin': { id: string; removed?: boolean };
    /** wants somebody else's help: people may gather, cheer, look */
    'gameplay:moment': { kind: string; x: number; z: number };
  }
}
export type Ctx = GameContext;
