// Pure layout of the New Market: used by the runtime and by hist_lib/export.ts (→ `market` in public/data/landmarks/hist.json, the shape of privoz-stalls.json).
// OSM: the eight roof outlines. Everything that stands under them (rows, trades, prices, closing times) is invented.
import { Frame } from '../../systems/landmarks/kit/frame.ts';
import { rngFor } from '../../shared/rng.ts';
import { KINDS, VARIANTS, itemsOf } from '../privoz/goods.ts';

/** +Z looks at Torhova, origin in the middle of the passage between the two halls */
export const F = new Frame(-1226.4, 0, 91.9, 138.7), SX = 0.87;
type P = [number, number];
interface Row { id: string; area: string; a: P; b: P; kinds: string[]; gap?: number }
export const AREAS: Record<string, { name: string; indoor: boolean; cover: 'hall' | 'tarp' }> = {
  meat: { name: 'М’ясний корпус', indoor: true, cover: 'hall' }, grocery: { name: 'Бакалія', indoor: true, cover: 'hall' }, fish: { name: 'Рибний корпус', indoor: true, cover: 'hall' }, dairy: { name: 'Молочний корпус', indoor: true, cover: 'hall' },
  veg: { name: 'Овочеві ряди', indoor: false, cover: 'tarp' }, fruit: { name: 'Фруктові ряди', indoor: false, cover: 'tarp' }, big: { name: 'Великий навіс', indoor: false, cover: 'tarp' }, flowers: { name: 'Квіти та ягоди', indoor: false, cover: 'tarp' }, goods: { name: 'Господарські ряди', indoor: false, cover: 'tarp' }, sweet: { name: 'Хліб і солодощі', indoor: false, cover: 'tarp' },
};
const MEAT = ['salo', 'salo', 'eggs', 'pickles', 'salo'], GROC = ['honey', 'oil', 'spices', 'nuts', 'halva', 'eggs'], FISH = ['fish_sea', 'fish_flat', 'fish_ice', 'fish_river', 'crayfish', 'dried'], DAIRY = ['dairy', 'dairy', 'eggs', 'honey', 'bread'], VEG = ['tomato', 'aubergine', 'cucumber', 'roots', 'cabbage', 'mixedveg', 'greens', 'garlic'], FRUIT = ['peach', 'grapes', 'plums', 'berries'];
/** a pair of counters back to back along a line; the sellers stand between them */
export const ROWS: Row[] = [
  { id: 'meat-1', area: 'meat', a: [15, -10], b: [112, -10], kinds: MEAT }, { id: 'meat-2', area: 'meat', a: [11, -20.6], b: [92, -20.6], kinds: MEAT },
  { id: 'gro-1', area: 'grocery', a: [98.6, -64], b: [98.6, -34], kinds: GROC }, { id: 'gro-2', area: 'grocery', a: [108.2, -64], b: [108.2, -26], kinds: GROC },
  { id: 'fish-1', area: 'fish', a: [-57, -10.2], b: [-35, -10.2], kinds: FISH }, { id: 'fish-2', area: 'fish', a: [-57, -20.6], b: [-35, -20.6], kinds: FISH }, { id: 'milk-1', area: 'dairy', a: [-31, -10.2], b: [-10, -10.2], kinds: DAIRY }, { id: 'milk-2', area: 'dairy', a: [-31, -20.6], b: [-10, -20.6], kinds: DAIRY },
  { id: 'veg-1', area: 'veg', a: [52.4, -74], b: [51.6, -45], kinds: VEG }, { id: 'veg-2', area: 'veg', a: [65.6, -73], b: [64.6, -44], kinds: VEG },
  { id: 'fru-1', area: 'fruit', a: [28.2, -113], b: [21, -45], kinds: [...FRUIT, ...FRUIT, 'melons'] }, { id: 'fru-2', area: 'fruit', a: [38.3, -111], b: [31, -45], kinds: [...FRUIT, 'greens'] },
  { id: 'big-1', area: 'big', a: [56.6, -138], b: [55, -86], kinds: VEG }, { id: 'big-2', area: 'big', a: [71, -137], b: [69, -86], kinds: [...VEG, 'melons', 'melons'] }, { id: 'big-3', area: 'big', a: [85.2, -136], b: [83.4, -86], kinds: [...VEG, ...FRUIT] },
  { id: 'flo-1', area: 'flowers', a: [6.8, -116], b: [2.9, -55], kinds: ['flowers', 'flowers', 'berries', 'greens', 'flowers'] },
  { id: 'hh-1', area: 'goods', a: [-11.4, -117], b: [-12.9, -80], kinds: ['household', 'brooms', 'socks', 'slippers', 'household'] },
  { id: 'sw-1', area: 'sweet', a: [-37, -47.3], b: [-11, -47.3], kinds: ['bread', 'halva', 'nuts', 'bread', 'pickles'] }, { id: 'sw-2', area: 'sweet', a: [-35.4, -77], b: [-35, -57], kinds: ['bread', 'halva', 'spices', 'nuts'] },
];
export interface Stall { id: string; area: string; row: string; variant: number; kind: string; x: number; z: number; /** rotation about Y, +z towards the customers */ ry: number; w: number; until: number; run: number }
const r2 = (v: number) => +v.toFixed(2), hdg = (ry: number) => r2((540 - (ry * 180) / Math.PI) % 360), OFF = 1.72;
let memo: Stall[] | null = null;
export function stalls(): Stall[] {
  if (memo) return memo; const out: Stall[] = []; let run = 0;
  for (const R of ROWS) {
    const L = Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1]), d: P = [(R.b[0] - R.a[0]) / L, (R.b[1] - R.a[1]) / L];
    for (const s of [-1, 1]) { const n: P = [-d[1] * s, d[0] * s], rng = rngFor('novyi', R.id, s), q = F.toWorld(0, 0), e = F.toWorld(n[0], n[1]), ry = Math.atan2(e.x - q.x, e.z - q.z); let t = 0, k = 0; run++;
      while (true) { const kind = R.kinds[Math.floor(rng() * R.kinds.length)], vs = VARIANTS.map((v, i) => [v, i] as const).filter(([v]) => v.kind === kind), [, variant] = vs[Math.floor(rng() * vs.length)], w = KINDS[kind].w * SX; if (t + w > L) break;
        const c = t + w / 2, p = F.toWorld(R.a[0] + d[0] * c + n[0] * OFF, R.a[1] + d[1] * c + n[1] * OFF); out.push({ id: 'nr' + out.length, area: R.area, row: R.id + (s > 0 ? 'a' : 'b'), variant, kind, x: p.x, z: p.z, ry, w, until: r2(rng() < 0.4 ? 15.5 + rng() : 17.4 + rng() * 0.8), run }); t += w + 0.05; if (++k % 7 === 0) { t += 2.2; run++; } } }
  }
  return (memo = out);
}
/** the same fields as public/data/landmarks/privoz-stalls.json, version 3 */
export function toJson() {
  const S = stalls(), at = (s: Stall, side: number, fwd: number): P => [r2(s.x + Math.cos(s.ry) * side + Math.sin(s.ry) * fwd), r2(s.z - Math.sin(s.ry) * side + Math.cos(s.ry) * fwd)], items = VARIANTS.map((v) => (S.some((s) => VARIANTS[s.variant].kind === v.kind) ? itemsOf(v) : []));
  const areas = Object.fromEntries(Object.entries(AREAS).map(([id, a]) => { const l = S.filter((s) => s.area === id), m = (k: 'x' | 'z') => r2(l.reduce((n, s) => n + s[k], 0) / l.length); return [id, { name: a.name, center: [m('x'), m('z')], indoor: a.indoor }]; }));
  const browse: number[][] = [], aisles: { id: string; width: number; pts: P[] }[] = [];
  for (const s of S) { const r = rngFor('novyi-b', s.id); if (r() < 0.6) browse.push([...at(s, (r() - 0.5) * 1.6, 1.35), Math.round((hdg(s.ry) + 180) % 360)]); }
  for (const R of ROWS) for (const k of ['a', 'b']) { const l = S.filter((s) => s.row === R.id + k); if (l.length > 1) aisles.push({ id: R.id + k, width: 2, pts: [at(l[0], 0, 2), at(l[l.length - 1], 0, 2)] }); }
  return { version: 3, note: 'New Market. Same shape as privoz-stalls.json. OSM: roofs; rows, trades and prices are invented.', areas,
    stalls: S.map((s) => { const r = rngFor('novyi-p', s.id), k = KINDS[s.kind], j = () => (r() - 0.5) * 0.3; return { id: s.id, area: s.area, kind: s.kind, goods: k.goods, uk: k.uk, ru: k.ru, items: items[s.variant], pos: [r2(s.x), r2(s.z)], heading: hdg(s.ry), width: r2(s.w), cover: AREAS[s.area].cover, spill: null, until: s.until, seller: at(s, j(), -1.02), helper: r() < 0.18 ? at(s, 0.75, -1.05) : null, customers: [at(s, j(), 0.98), at(s, -0.72, 1.02 + r() * 0.2), at(s, 0.66, 1.3 + r() * 0.25)] }; }), aisles, browse, kiosks: [], porters: { cries: [], routes: [], paths: [] } };
}
