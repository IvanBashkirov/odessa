// Thin adapter to the atmosphere `lights` service. Safe before it exists.
import type { GameContext } from '@/core/api';
export interface LampDef { x: number; y: number; z: number; color?: number; range?: number; intensity?: number; kind?: string }
interface Lights { addGroup(k: string, l: LampDef[]): void; removeGroup(k: string): void }
/** Registers lamps; returns the remover. */
export function addLamps(ctx: GameContext, key: string, lamps: LampDef[]): () => void {
  let dead = false;
  void ctx.when<Lights>('lights').then((l) => { if (!dead) l.addGroup(key, lamps.map((q) => ({ color: 0xffb46b, range: 16, intensity: 0.7, kind: 'street', ...q }))); }).catch(() => {});
  return () => { dead = true; ctx.use<Lights>('lights')?.removeGroup(key); };
}
