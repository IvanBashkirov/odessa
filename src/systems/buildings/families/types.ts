// Family module interface.
//
// To improve or add a style family:
//  1. families/<name>.ts exports `build(cx: Cx)`; register it in families/index.ts for one or more FAMILIES entries.
//  2. All decisions that must look the same from far away (colours, storey grid, which bay is a balcony / stair / shop /
//     door) live in style.ts (`styleOf`) and plan.ts (`planOf`) — the far LODs read the same style and plan.
//  3. Draw with the kit: kit/facade.ts (walls with openings, windows, doors, shopfronts, balconies, cornices, pipes…),
//     kit/roof.ts (roofs), and the raw writers cx.S (solid surfaces), cx.G (window panes), cx.I (cut-out ironwork).
//  Coordinates: mesh-local metres, y = world height. Wall space: x to the right seen from outside, z outwards (Frame).
//  Randomness: cx.r (stream of this building) or cx.h(a, b) (hash of position) — never Math.random.
import type { Bldg } from '../bldg';
import type { Plan } from '../plan';
import type { Style } from '../style';
import type { Buf, Mat, Solid } from '../kit/buf';
import type { Rng } from '@/shared/rng';

export interface Sign { x: number; y: number; z: number; rx: number; rz: number; nx: number; nz: number; /** height (m) */ h: number; maxW: number; text: string; style: string; glow: number }
export interface Cx {
  b: Bldg; s: Style; P: Plan; S: Solid; /** panes: aux = [cellX, cellY, seed, window style], ext = opening size (m) */ G: Buf; /** ironwork: aux.x = pattern (materials.ts IRON) */ I: Buf;
  signs: Sign[]; r: Rng; h(a: number, b?: number, c?: number): number;
  /** ready-made materials */ m: { wall: Mat; ground: Mat; plinth: Mat; trim: Mat; roof: Mat; concrete: Mat; tin: Mat; wood: Mat; white: Mat; dark: Mat };
}
export type Builder = (cx: Cx) => void;
