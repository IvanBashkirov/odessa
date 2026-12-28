// Near LOD: runs the family builder of every building in a chunk and packs the buffers.
import { Buf, hex, LY, NOZONE, Solid, type BufData, type Mat } from './kit/buf';
import { rngOf, type Bldg } from './bldg';
import { planOf } from './plan';
import { styleOf } from './style';
import { builderFor } from './families/index';
import { buildAprons } from './apron';
import type { Apron } from './format';
import { decayOf, plasterOf } from './skin';
import type { Cx, Sign } from './families/types';
import { rand01 } from '@/shared/rng';

export type { Sign };
export interface NearOut { solid: BufData | null; glass: BufData | null; iron: BufData | null; signs: Sign[]; /** triangles per family (debug) */ tris: Record<string, [number, number]> }

export function buildNear(list: Bldg[], ox: number, oz: number, streets: (string | undefined)[] = [], lite = false, aprons: Apron[] = [], aground: ArrayLike<number> = []): NearOut {
  const S = new Solid(1 << 15), G = new Buf(1 << 13, true), I = new Buf(1 << 11); S.lite = lite; const signs: Sign[] = []; const tris: NearOut['tris'] = {};
  list.forEach((b, i) => {
    const s = styleOf(b), P = planOf(b, s, ox, oz); const M = (l: string, c: any, w = s.worn, g = 0): Mat => ({ l: LY[l as keyof typeof LY], c, w, g });
    const cx: Cx = { b, s, P, S, G, I, signs, r: rngOf(b, 3), h: (a, c = 0, d = 0) => rand01(b.seed % 99991 + a * 7.13, c + 0.37, d + 1.7),
      m: { wall: { ...M(plasterOf(s.wallTex), s.wall), d: decayOf(b, s, s.wallTex) }, ground: { ...M(plasterOf(s.groundTex), s.wall), d: decayOf(b, s, s.groundTex) }, plinth: M(s.plinthTex, s.plinthC, 0.6), trim: M('stucco_white', s.trim, s.worn * 0.6), roof: M(s.roofTex, s.roof, 0.35), concrete: M('concrete', hex('#B5AFA2'), 0.7), tin: M('metal_painted', hex('#8C9196'), 0.4, 0.2), wood: M('wood_planks', s.door, 0.3), white: M('stucco_white', hex('#F0ECE2'), 0.2), dark: M('metal_painted', hex('#2A2C2C'), 0.1, 0.3) } };
    const n0 = S.b.ni + G.ni + I.ni; const snap = [S.b.nv, S.b.ni, G.nv, G.ni, I.nv, I.ni];
    S.b.zone = NOZONE; try { builderFor(b.fam)(cx, streets[i]); } catch (e) { [S.b.nv, S.b.ni, G.nv, G.ni, I.nv, I.ni] = snap; console.warn('[buildings] near', b.key, b.fam, e); }
    const t = (tris[b.fam] ??= [0, 0]); t[0]++; t[1] += (S.b.ni + G.ni + I.ni - n0) / 3;
  });
  if (aprons.length) { S.b.zone = NOZONE; buildAprons(aprons, aground, ox, oz, (a, b, c, d, m, uv, ao) => S.quad(a, b, c, d, m, uv, ao)); }
  return { solid: S.b.done(), glass: G.done(), iron: I.done(), signs, tris };
}
