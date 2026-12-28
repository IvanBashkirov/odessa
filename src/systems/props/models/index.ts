import { STREET } from './street';
import { YARD } from './yard';
import { MONU } from './monument';
import { WALL } from './wall';
import { G, type Model } from '../geo';
import { CATALOG, type PropType } from '../catalog';
import { mulberry32, hashStr } from '../../../shared/rng';

const ALL = { ...STREET, ...YARD, ...MONU, ...WALL };
const cache = new Map<string, Model>();
export function getModel(type: PropType, variant: number, lod: number): Model | null {
  const def = CATALOG[type]; if (!def || lod > def.far) return null;
  const v = ((variant % def.n) + def.n) % def.n, l = Math.min(1, lod), key = type + '|' + v + '|' + l;
  let m = cache.get(key);
  if (!m) {
    const fn = ALL[type]; if (!fn) return null;
    const g = new G(); fn(g, v, l, mulberry32(hashStr(type) + v * 7919)); m = g.done();
    if (l) m.texts = [];
    cache.set(key, m);
  }
  return m;
}
export const missing = () => Object.keys(CATALOG).filter((k) => !ALL[k as PropType]);
