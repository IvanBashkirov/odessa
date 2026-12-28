// Decoded instance sets. A PlantSet is one streamed tile (or one addPlanting group): arrays in world metres.
import type { GameContext, StaticShape } from '@/core/api';
import { REC, SCALE_MIN, SCALE_MAX, SPECIES, SP, TILE, FAR_TILE, FLAG, STORY } from './species';

export interface PlantSet {
  key: string; n: number; nTrees: number;
  x: Float32Array; y: Float32Array; z: Float32Array; s: Float32Array; rot: Float32Array; tint: Float32Array;
  sp: Uint8Array; va: Uint8Array; fl: Uint8Array;
  minX: number; minZ: number; maxX: number; maxZ: number;
}

export function emptySet(key: string, n: number): PlantSet {
  return { key, n, nTrees: n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), s: new Float32Array(n), rot: new Float32Array(n), tint: new Float32Array(n), sp: new Uint8Array(n), va: new Uint8Array(n), fl: new Uint8Array(n), minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
}

/** header: u32 count, u32 trees-and-shrubs count (the rest is small stuff); then REC bytes each. */
export function decodeTile(ctx: GameContext, buf: ArrayBuffer, cx: number, cz: number, far: boolean): PlantSet {
  const dv = new DataView(buf); const N = dv.getUint32(0, true), NT = dv.getUint32(4, true); const size = far ? FAR_TILE : TILE, q = size / 65536, ox = cx * size, oz = cz * size;
  const lm = ctx.use<{ cleared(l: string, x: number, z: number): boolean }>('landmarks'); const t = ctx.terrain;
  const r = emptySet((far ? 'f' : 'n') + cx + '_' + cz, N); let k = 0, trees = 0;
  for (let i = 0; i < N; i++) {
    const p = 8 + i * REC; const x = ox + (dv.getUint16(p, true) + 0.5) * q, z = oz + (dv.getUint16(p + 2, true) + 0.5) * q; if (lm?.cleared('vegetation', x, z) || STORY.some((q) => (x - q[0]) ** 2 + (z - q[1]) ** 2 < q[2] * q[2])) continue;
    r.x[k] = x; r.z[k] = z; r.y[k] = t.heightAt(x, z); r.sp[k] = dv.getUint8(p + 4); const vf = dv.getUint8(p + 5); r.va[k] = vf & 3; r.fl[k] = vf >> 2;
    r.s[k] = SCALE_MIN + (dv.getUint8(p + 6) / 255) * (SCALE_MAX - SCALE_MIN); r.rot[k] = (dv.getUint8(p + 7) / 256) * Math.PI * 2; r.tint[k] = dv.getUint8(p + 8) / 255;
    k++; if (i < NT) trees = k;
  }
  r.n = k; r.nTrees = trees; r.minX = ox; r.minZ = oz; r.maxX = ox + size; r.maxZ = oz + size; return r;
}

const HARD = new Set<number>([SP.ivy, SP.reed, SP.scrub, SP.undergrowth, SP.lilac, SP.tamarisk, SP.privet, SP.rose, SP.canna, SP.petunia, SP.marigold, SP.salvia]);
export function collisionOf(set: PlantSet): StaticShape[] {
  const out: StaticShape[] = [];
  for (let i = 0; i < set.nTrees; i++) {
    const id = set.sp[i]; if (HARD.has(id)) continue; const x = set.x[i], y = set.y[i], z = set.z[i], s = set.s[i], c = Math.cos(set.rot[i]), sn = Math.sin(set.rot[i]);
    if (id === SP.hedge) out.push({ kind: 'segment', ax: x - c * 0.75 * s, az: z + sn * 0.75 * s, bx: x + c * 0.75 * s, bz: z - sn * 0.75 * s, thickness: 0.55, y0: y - 0.5, y1: y + 1 * s, tag: 'hedge' });
    else if (id === SP.pergola) { for (const px of [-2, 2]) for (const pz of [-1.5, 1.5]) out.push({ kind: 'circle', x: x + (c * px + sn * pz) * s, z: z + (-sn * px + c * pz) * s, r: 0.06, y0: y - 0.5, y1: y + 2.4, tag: 'pole' }); }
    else out.push({ kind: 'circle', x, z, r: Math.max(0.09, SPECIES[id].trunk * s * 1.05), y0: y - 1, y1: y + 5 * s, tag: 'tree' });
  }
  return out;
}
export const isPit = (f: number) => (f & (FLAG.pit | FLAG.grate)) !== 0;
