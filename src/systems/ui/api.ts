// Public interface of the `ui` service (superset of core UiApi). See docs/contracts/ui.md.
import type { InputAction, UiApi } from '@/core/api';
import type { CharacterSpec } from '@/systems/characters/api';
export type Lang = 'en' | 'uk' | 'ru';

export interface PlaceNames { uk?: string; ru?: string; en?: string; old?: string }

export interface ScreenDef {
  /** Build the screen inside `el` (a full-viewport div). Return a cleanup function. */
  mount(el: HTMLElement, args: any): void | (() => void);
  /** default true: input.captured while open, pointer lock released */
  modal?: boolean;
  /** default true: quiet HUD hidden while open */
  hideHud?: boolean;
  /** handle Escape yourself: return true when consumed */
  onEscape?(): boolean;
}

export interface UiService extends UiApi {
  /** Discovery card: a postcard with title, place line and a paragraph. Never steals input. */
  postcard(o: { title: string; subtitle?: string; body?: string; ms?: number; stamp?: string }): void;
  /** Current objective, top-left. Pass null to clear. */
  objective(o: { title: string; detail?: string; progress?: string } | null): void;
  /** Dialogue choice list (modal). Resolves with the index, or -1 when dismissed. */
  choices(speaker: string, line: string, gloss: string | undefined, options: { text: string; gloss?: string }[]): Promise<number>;
  registerScreen(id: string, def: ScreenDef): void;
  openScreen(id: string, args?: any): void;
  closeScreen(): void;
  /** id of the open screen or null */
  readonly screen: string | null;
  /** interface string */
  t(key: string): string;
  /** Real place name + gloss for the current language. */
  names(n: PlaceNames): { title: string; sub: string };
  /** keyboard / gamepad label for an action */
  glyph(a: InputAction): string;
}

declare module '@/core/api' {
  interface Events {
    /** the player chose a look on the title screen; spec.sex gives the grammatical gender */
    'player:look': { id: string; spec: CharacterSpec };
    'ui:start': Record<string, never>;
    'ui:screen': { id: string | null };
    'ui:volume': { bus: 'master' | 'music' | 'ambience' | 'sfx' | 'voice'; value: number };
    'ui:lang': { lang: Lang };
    'ui:waypoint': { x: number; z: number; name?: string } | { x: null; z: null };
    'ui:postcard': { title: string };
    'ui:title': Record<string, never>;
    'ui:discovery': Record<string, never>;
    'ui:click': Record<string, never>;
    'ui:banner': Record<string, never>;
    'ui:open': Record<string, never>;
    'ui:close': Record<string, never>;
    'photo:shutter': Record<string, never>;
    'ui:camera': { sensitivity: number; invertY: boolean; fov: number };
  }
}
