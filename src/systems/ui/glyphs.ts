// Which key or button to show for an action. The input system's own labels win when it is loaded.
import type { GameContext, InputAction } from '@/core/api';
import type { InputApiEx } from '@/systems/input/api';
import { h } from './dom';
import { t } from './i18n';
const KEYS: Record<InputAction, string> = {
  interact: 'E', jump: 'Space', sprint: 'Shift', crouch: 'C', enterExit: 'F', brake: 'Space', horn: 'H', lights: 'L',
  map: 'M', menu: 'Esc', photo: 'P', camera: 'V', radioNext: 'R', phone: 'T', confirm: 'Enter', cancel: 'Esc',
};
const PAD: Record<InputAction, string> = {
  interact: 'X', jump: 'A', sprint: 'LB', crouch: 'B', enterExit: 'Y', brake: 'RB', horn: 'L3', lights: '▼',
  map: 'Back', menu: 'Start', photo: '', camera: 'R3', radioNext: '◀', phone: '▲', confirm: 'A', cancel: 'B',
};
const ex = (ctx: GameContext) => (ctx.has('input') ? (ctx.input as InputApiEx) : null);
const pad = (ctx: GameContext) => ex(ctx)?.device === 'gamepad';
export function glyphFor(a: InputAction, d: 'keys' | 'pad'): string { const g = (d === 'pad' ? PAD : KEYS)[a]; return g === 'Space' ? t('space') : g; }
export function glyph(ctx: GameContext, a: InputAction): string {
  const l = ex(ctx)?.label?.(a) || glyphFor(a, pad(ctx) ? 'pad' : 'keys');
  return l === 'Space' ? t('space') : l;
}
export function glyphEl(ctx: GameContext, a: InputAction): HTMLElement { return h(pad(ctx) ? 'kbd.pad' : 'kbd', null, glyph(ctx, a)); }
export function watchDevice(ctx: GameContext, changed: () => void) {
  let last = false;
  return () => { const p = pad(ctx); if (p !== last) { last = p; changed(); } };
}
