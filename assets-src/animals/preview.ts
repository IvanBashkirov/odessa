// pnpm exec tsx assets-src/animals/preview.ts <species> <geo> [clip] [t] [lod] → shots/animals/pv_*.png (tiny software renderer, no browser)
import { MeshoptSimplifier } from 'meshoptimizer';
import { render } from '../characters/preview';
import { skinAt, type Geo } from './common';
import { ap, dir } from '../../src/systems/animals/math';
import { SPECIES } from '../../src/systems/animals/species';
export function pv(g: Geo, clip: string, t: number, file: string, views: any[], W = 420, H = 420) {
  const sp = SPECIES[g.species], m = sp.solve(clip, t).m; const n = g.pos.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const S = skinAt(m, g.si.slice(i * 4, i * 4 + 4), g.sw.slice(i * 4, i * 4 + 4)); pos.set(ap(S, g.pos.slice(i * 3, i * 3 + 3) as any), i * 3); nor.set(dir(S, g.nor.slice(i * 3, i * 3 + 3) as any), i * 3); }
  render([{ pos, nor, idx: Uint32Array.from(g.idx), col: (i) => { const mt = g.misc[i * 4], a = 0.35 + 0.65 * g.col[i * 4 + 3] / 255; return mt === 1 ? [0.2, 0.5, 0.2] : mt === 0 ? [0.8 * a, 0.62 * a, 0.42 * a] : [g.col[i * 4] / 255 * a, g.col[i * 4 + 1] / 255 * a, g.col[i * 4 + 2] / 255 * a]; } }], views, W, H, file);
}
export const ready = MeshoptSimplifier.ready;
