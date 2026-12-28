// Extensions of the core InputApi (the instance behind ctx.input when the input system is loaded).
import type { InputAction, InputApi } from '@/core/api';

/** Actions that are not in the core contract but share the same binding table. */
export type ExtraAction = 'greet' | 'lookBack' | 'autoWalk' | 'unstuck' | 'fwd' | 'back' | 'left' | 'right';
export type AnyAction = InputAction | ExtraAction;
export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

export interface InputScript { moveX?: number; moveY?: number; lookX?: number; lookY?: number; down?: AnyAction[] }

export interface InputApiEx extends InputApi {
  down(a: AnyAction): boolean;
  pressed(a: AnyAction): boolean;
  /** wheel notches this frame (+ = away from the user / zoom in). */
  zoom: number;
  /** last device that produced input: pick glyphs from it. */
  device: InputDevice;
  /** seconds since any input at all (idle camera, screensavers). */
  idle: number;
  /** true while the mouse is captured by the game. */
  locked: boolean;
  /** mouse / stick sensitivity multiplier and Y inversion (persisted). */
  sensitivity: number; invertY: boolean;
  /** short label for a hint on the current device: 'E', 'F', 'Space', 'Ⓧ'. */
  label(a: AnyAction): string;
  /** KeyboardEvent.code list per action. */
  bindings: Record<AnyAction, string[]>;
  rebind(a: AnyAction, codes: string[]): void;
  resetBindings(): void;
  /** Replace all devices with a scripted state (tests, cutscenes). null = back to normal. */
  script(s: InputScript | null): void;
  /** Vibrate the pad / phone, 0..1. */
  rumble(strength: number, ms: number): void;
}
