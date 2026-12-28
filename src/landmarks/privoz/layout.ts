// Pure layout of Privoz (no three.js scene objects): used by the runtime and by export.ts (→ public/data/landmarks/privoz-stalls.json).
import { rngFor, pick } from '../../shared/rng';
import { Frame, type V2 } from './builder';
import { itemsOf, KINDS, VARIANTS } from './goods';
import { KIOSKS, SPILLS_FOR } from './spill';
import { FOOTWAYS } from './footways';

/** u ≈ east along вул. Привозна, v ≈ south. Fits every OSM footprint of the market to within ~0.3 m. */
export const F = new Frame(-575, 2112, 6.35 * Math.PI / 180);

export interface Box4 { u0: number; v0: number; u1: number; v1: number }
const bx = (u0: number, u1: number, v0: number, v1: number): Box4 => ({ u0, v0, u1, v1 });
export const FP = {
  pavA: bx(-216.8, -137.6, -30.2, -17.1), pavB: bx(-216.1, -136.9, -12.9, 1.0),
  pavC: bx(-126.1, -44.8, -31.2, -17.8), pavD: bx(-126.1, -44.7, -12.8, 1.0),
  small1: bx(-34.4, 6.3, -29.6, -13.9), small2: bx(-38.8, 4.4, -10.0, 0.6),
  low365: bx(-52.6, 0.9, 8.2, 14.4), low366: bx(11.9, 24.9, -13.2, 6.5), low367: bx(11.1, 41.0, 11.6, 33.3),
  kiosksN1: bx(14.9, 77.5, -34.0, -29.2), kiosksN2: bx(85.5, 135.1, -33.6, -29.0), kiosksN0: bx(14.9, 39.4, -29.0, -20.9),
  shopsS: bx(-154.9, -52.6, 38.1, 46.5), shopsS2: bx(-52.6, -31.4, 36.6, 44.8),
  police: bx(-219.0, -206.4, 11.2, 39.6), stripE: bx(219.4, 227.1, 33.2, 77.6),
  roofE: bx(45.2, 133.4, 7.3, 66.6), roofW: bx(-200.6, -52.6, 3.3, 38.1), parking: bx(93.8, 219.6, -90.3, -53.2),
};
export const FISH_U1 = 80.6;
/** column / valley lines of the two big roofs */
export const VALLEYS_E = [45.2, 56.54, 69.24, 85.06, 98.3, 111.54, 124.78, 133.4];
export const VALLEYS_W = [3.3, 13.23, 28.25, 38.1];

export type Cover = 'hall' | 'tarp' | 'umbrella' | 'open';
export interface Stall { id: string; kind: string; variant: number; u: number; v: number; a: number; w: number; cover: Cover; area: string; /** hour at which this seller starts to pack up */ until: number; front?: { p: string; side: 1 | -1 }; front2?: string; back?: string }
export interface Aisle { id: string; pts: V2[]; width: number }
export interface Island { area: string; axis: 'u' | 'v'; at: number; from: number; to: number; cover: Cover }
export interface Prop { p: string; u: number; v: number; ry: number; r: number }
/** stall geometry is authored wider than the stalls stand: squeezed along the counter by this much */
export const SX = 0.87;
/** half depth of a counter, half distance between the two counters of an island, half width of the finished island */
const HD = 0.56, HI = 1.3;

const VI = new Map<string, number[]>(); VARIANTS.forEach((v, i) => { const l = VI.get(v.kind); if (l) l.push(i); else VI.set(v.kind, [i]); });

/** the way in from the station: the OSM path from the crossing by the tram stop, diagonally through the yard. Kept 3.4 m wide. */
export const MAIN: V2[] = [[224, 82.8], [188.2, 60.9], [165.1, 46.8], [143.6, 33.6]];
const BANDS: number[][] = [...FOOTWAYS, [1.7, ...MAIN.flat()], [2.35, 224, 82.8, 207.5, 72.7]];
export function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); }
/** free of every footway of the street graph by at least r? */
export function offPaths(u: number, v: number, r: number): boolean {
  for (const b of BANDS) for (let i = 3; i < b.length - 1; i += 2) { const h = b[0] + r + 0.03, x0 = b[i - 2], z0 = b[i - 1], x1 = b[i], z1 = b[i + 1]; if (u < Math.min(x0, x1) - h || u > Math.max(x0, x1) + h || v < Math.min(z0, z1) - h || v > Math.max(z0, z1) + h) continue; if (segDist(u, v, x0, z0, x1, z1) < h) return false; }
  return true;
}

/** steel and brick gates: `a` = the way the sign faces (outwards), half = half of the clear width */
export const GATES: { u: number; v: number; a: number; half: number; text: string; big?: boolean }[] = [
  { u: 215.4, v: 77.54, a: 1.0215, half: 2.05, text: 'ПРИВОЗ', big: true }, { u: 219, v: 21.3, a: Math.PI / 2, half: 1.7, text: 'ПРИВОЗ' }, { u: 143.95, v: 78.2, a: 0, half: 1.5, text: 'ПРИВОЗ' }, { u: 188.4, v: 78.2, a: 0, half: 1.5, text: 'ОВОЧІ · ФРУКТИ' }, { u: -48.6, v: 24.3, a: -Math.PI / 2, half: 0, text: '' },
].filter((g) => g.half > 0);

export function buildLayout(): Layout { const it = layoutSteps(); for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** the same in small steps, so that the game can spread it over frames */
export function* layoutSteps() {
  const stalls: Stall[] = [], aisles: Aisle[] = [], islands: Island[] = []; let n = 0;
  const grid = new Map<number, Stall[]>(); const key = (u: number, v: number) => Math.floor(u / 4) * 1000 + Math.floor(v / 4);
  const hitsStall = (u: number, v: number, r: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of grid.get(key(u + i * 4, v + j * 4)) ?? []) { const su = Math.sin(s.a), cu = Math.cos(s.a), du = u - s.u, dv = v - s.v; const f = Math.abs(du * su + dv * cu), t = Math.abs(du * cu - dv * su); if (Math.hypot(Math.max(0, f - HD), Math.max(0, t - s.w / 2)) < r) return true; } return false; };
  const roomFor = (u: number, v: number, a: number, w: number) => { const su = Math.sin(a), cu = Math.cos(a), m = Math.ceil(w / 0.7); for (let i = 0; i <= m; i++) for (const f of [-HD, 0, HD]) { const t = (i / m - 0.5) * w; if (!offPaths(u + su * f + cu * t, v + cu * f - su * t, 0) || hitsStall(u + su * f + cu * t, v + cu * f - su * t, 0)) return false; } return true; };
  /** one line of stalls. `face` is the outward sign along the other axis. kinds come in runs like on a real row. Stalls close up to whatever is in the way. */
  function line(area: string, axis: 'u' | 'v', at: number, from: number, to: number, face: 1 | -1, gaps: V2[], kinds: string[], cover: Cover, run: V2 = [1, 3]) {
    const r = rngFor('privoz-line', area, at, from, face); let p = from, k = Math.floor(r() * kinds.length), left = 0; let kind = kinds[k]; const a = axis === 'v' ? (face > 0 ? Math.PI / 2 : -Math.PI / 2) : (face > 0 ? 0 : Math.PI);
    while (true) {
      if (left <= 0) { let nk = pick(r, kinds); if (nk === kind) nk = kinds[(kinds.indexOf(nk) + 1) % kinds.length]; kind = nk; left = Math.round(run[0] + r() * (run[1] - run[0])); }
      const w = KINDS[kind].w * SX + 0.08; const g = gaps.find(([x, y]) => p + w > x && p < y); if (g) { p = g[1]; continue; }
      if (p + w > to) break;
      const c = p + w / 2; const u = axis === 'v' ? at : c, v = axis === 'v' ? c : at; if (!roomFor(u, v, a, w)) { p += 0.3; continue; }
      const s: Stall = { id: `pz${n++}`, kind, variant: pick(r, VI.get(kind)!), u, v, a, w, cover, area, until: r() < 0.31 ? 16.2 + r() * 0.9 : 18.2 + r() * 0.8 }; stalls.push(s); const q = key(u, v), l = grid.get(q); if (l) l.push(s); else grid.set(q, [s]);
      p += w; left--;
    }
  }
  function island(area: string, axis: 'u' | 'v', at: number, from: number, to: number, gaps: V2[], k1: string[], k2: string[], cover: Cover, half = HI, run?: V2) {
    line(area, axis, at + half, from, to, 1, gaps, k1, cover, run); line(area, axis, at - half, from, to, -1, gaps, k2, cover, run);
    let p = from; for (const g of [...gaps, [to, to] as V2]) { if (g[0] - p > 2) islands.push({ area, axis, at, from: p, to: g[0], cover }); p = g[1]; }
  }
  const aisle = (id: string, axis: 'u' | 'v', at: number, from: number, to: number, width: number) => aisles.push({ id, width, pts: axis === 'v' ? [[at, from], [at, to]] : [[from, at], [to, at]] });

  yield; // ── the fish hall: five double counters, the cross aisle on the OSM path that runs through hall and rows at v ≈ 37
  const fg: V2[] = [[35.3, 38.7]]; const sea = ['fish_sea', 'fish_flat', 'fish_sea', 'crayfish', 'fish_sea'], ice = ['fish_ice', 'fish_river', 'fish_sea'], dry = ['dried', 'crayfish', 'dried'];
  [50.19, 56.54, 62.89, 69.24, 75.59].forEach((c, i) => { island('fish', 'v', c, 10.2, 63.8, fg, [sea, sea, ice, sea, dry][i], [sea, ice, sea, ice, sea][i], 'hall', HI, [1, 3]); });
  [47.0, 53.37, 59.72, 66.07, 72.42, 78.8].forEach((u, i) => aisle(`fish-${i}`, 'v', u, 9, 65, 2.6)); aisle('fish-x', 'u', 37.0, 46, 80, 3.2);
  yield; // ── the vegetable and fruit rows under the same roof
  const T: [string[], string[]][] = [
    [['pickles', 'salo', 'pickles'], ['dairy', 'salo', 'eggs']], [['tomato', 'cucumber', 'mixedveg'], ['garlic', 'pickles', 'greens']], [['tomato', 'aubergine', 'mixedveg'], ['tomato', 'aubergine']], [['roots', 'cabbage', 'mixedveg'], ['tomato', 'greens', 'cucumber']],
    [['peach', 'plums', 'grapes'], ['aubergine', 'mixedveg', 'roots']], [['peach', 'berries', 'grapes'], ['grapes', 'peach', 'plums']], [['melons', 'peach', 'tomato'], ['berries', 'peach', 'grapes']], [['tomato', 'peach', 'mixedveg'], ['melons', 'plums', 'peach']]];
  const vg: V2[] = [[20.7, 23.3], [35.3, 38.9], [50.4, 53.0]]; for (let i = 0; i < 8; i++) { island('veg', 'v', 85.06 + i * 6.62, 9.2, 64.6, vg, T[i][0], T[i][1], 'hall', HI, [1, 4]); aisle(`veg-${i}`, 'v', i ? 81.75 + i * 6.62 : 82.0, 8, 66, i ? 2.9 : 2.3); }
  aisle('veg-x1', 'u', 22, 82, 135, 2.6); aisle('veg-x2', 'u', 37.1, 82, 135, 3.4); aisle('veg-x3', 'u', 51.7, 82, 135, 2.6);
  yield; // ── the long western roof: groceries at the market end, dry goods towards вул. Преображенська. Its south aisle is an OSM street.
  const wg: V2[] = [[-172, -169], [-131.6, -128.4], [-104.9, -101.9], [-84.3, -81.3]]; const food = ['spices', 'nuts', 'honey', 'oil', 'halva', 'bread', 'eggs', 'tomato', 'peach', 'grapes'], dryg = ['household', 'socks', 'slippers', 'brooms', 'socks', 'household'];
  const wl: [number, string[], string[]][] = [[5.72, ['spices', 'nuts', 'halva'], food], [13.23, food, ['honey', 'oil', 'nuts', 'spices']], [20.74, ['mixedveg', 'peach', 'garlic', 'roots'], food], [28.25, ['bread', 'eggs', 'halva', 'oil', 'mixedveg'], ['plums', 'mixedveg', 'greens', 'dried']]];
  for (const [c, a, b] of wl) { island('west', 'u', c, -138.6, -54.0, wg, a, b, 'hall', 1.42, [1, 3]); island('west', 'u', c, -199.4, -138.8, wg, dryg, dryg, 'hall', 1.42, [1, 3]); }
  line('west', 'u', 36.85, -154.2, -54.6, -1, [[-147, -145.4], [-138.6, -137], [-130.6, -129], [-122, -120.4], [-113.6, -112], [-105, -103.4], [-96.6, -95], [-88, -86.4], [-79.6, -78], [-71, -69.4], [-62.6, -61]], ['tomato', 'roots', 'melons', 'household', 'peach', 'flowers', 'socks'], 'hall', [1, 3]);
  aisle('west-0', 'u', 2.35, -204, -45, 2.4); [9.47, 16.98, 24.49].forEach((v, i) => aisle(`west-${i + 1}`, 'u', v, -204, -53.4, 3.5)); aisles.push({ id: 'west-4', width: 3.7, pts: [[-156, 34.1], [-53, 32.3]] }); wg.forEach((g, i) => aisle(`west-x${i}`, 'v', (g[0] + g[1]) / 2, 2.4, i ? 33 : 32, 3));

  yield; // ── the open yard before the dairy hall: tarpaulins laced over the counters, the main way in runs through it diagonally
  const Y: [number, string[], string[], Cover][] = [[138.85, ['bread', 'pickles', 'eggs'], ['flowers', 'greens', 'tomato'], 'tarp'], [147.8, ['tomato', 'mixedveg'], ['greens', 'eggs', 'dairy'], 'tarp'], [154.42, ['aubergine', 'cucumber', 'roots'], ['tomato', 'cucumber'], 'tarp'], [161.04, ['peach', 'grapes', 'plums'], ['mixedveg', 'aubergine'], 'umbrella'], [169.2, ['roots', 'cabbage', 'garlic'], ['peach', 'berries', 'grapes'], 'tarp'], [176.5, ['melons', 'tomato'], ['peach', 'plums', 'grapes'], 'tarp'], [183.8, ['mixedveg', 'peach', 'tomato'], ['roots', 'tomato', 'melons'], 'tarp'], [191.9, ['tomato', 'peach', 'mixedveg'], ['berries', 'peach', 'melons'], 'tarp'], [198.55, ['oil', 'honey', 'nuts', 'bread'], ['grapes', 'aubergine', 'tomato'], 'umbrella'], [205.2, ['socks', 'household', 'slippers'], ['halva', 'spices', 'dried'], 'tarp'], [211.85, ['flowers', 'melons', 'flowers'], ['household', 'socks', 'brooms'], 'tarp']];
  const yg: V2[] = [[39.6, 42.2], [58.4, 61.0]]; for (const [c, a, b, cv] of Y) island('yard', 'v', c, 23, c < 140 ? 72.6 : 74.2, yg, a, b, cv, HI, [1, 3]);
  [135.1, 143.8, 151.11, 157.73, 165.4, 172.85, 180.15, 188.1, 195.22, 201.87, 208.52].forEach((u, i) => aisle(`yard-${i}`, 'v', u, 21.5, 75.4, i === 1 || i === 4 || i === 7 ? 3.6 : 2.9)); aisles.push({ id: 'yard-11', width: 3, pts: [[216.3, 28], [216.3, 70]] }); aisle('yard-x1', 'u', 40.9, 134.5, 217, 2.6); aisle('yard-x2', 'u', 59.7, 134.5, 217, 2.6); aisle('yard-n', 'u', 20.6, 134.5, 218, 4); aisle('yard-s', 'u', 75.6, 143, 212, 2.6);
  aisles.push({ id: 'main', width: 3.4, pts: MAIN }); line('yard', 'u', 17.3, 146, 214, 1, [[163.2, 167], [186, 189], [201, 203.4]], ['potted', 'flowers', 'household', 'melons', 'dairy'].filter((k) => KINDS[k]), 'umbrella', [1, 2]);
  yield; // ── between the meat and dairy halls, and round the meat hall
  const dg: V2[] = [[-9.4, -6.8]]; island('dairy', 'v', 126.7, -21, 4.4, dg, ['dairy', 'eggs', 'dairy'], ['salo', 'dairy'], 'tarp', HI, [1, 2]); island('dairy', 'v', 133.35, -20, 4.4, dg, ['dairy', 'greens', 'eggs'], ['dairy', 'salo', 'honey'], 'tarp', HI, [1, 2]); island('dairy', 'v', 140.0, -20, 11, [...dg, [4.6, 7.3]], ['dairy', 'bread', 'honey'], ['eggs', 'dairy', 'greens'], 'umbrella', HI, [1, 2]); line('dairy', 'v', 146.0, -20, 5.8, -1, dg, ['dairy', 'salo', 'dairy', 'eggs'], 'umbrella', [1, 3]);
  [130.02, 136.68, 143.5].forEach((u, i) => aisle(`dairy-${i}`, 'v', u, -22, 6, 2.9)); aisle('dairy-x', 'u', 5.95, 111, 143.5, 2.6); aisle('dairy-m', 'u', -8.1, 124.5, 143.5, 2.6);
  island('lane', 'u', -1.4, 110.6, 121.4, [], ['salo', 'pickles'], ['garlic', 'eggs'], 'tarp', HI, [1, 2]); island('lane', 'u', 1.1, 43, 62.6, [], ['greens', 'garlic', 'roots'], ['pickles', 'salo'], 'tarp', HI, [1, 2]); aisle('lane-s', 'u', 5.6, 41, 110, 2.8);
  line('lane', 'u', 3.5, 66, 107.6, 1, [[72, 74.4], [84.6, 87], [96.6, 99]], ['potatoes', 'roots', 'cabbage', 'tomato', 'mixedveg'].filter((k) => KINDS[k]), 'umbrella', [1, 3]);
  island('lane', 'v', 29.6, -19.4, 9.6, [[-6, -3.4]], ['eggs', 'greens', 'salo'], ['garlic', 'oil', 'nuts'], 'tarp', HI, [1, 2]); island('lane', 'v', 36.3, -19.4, 9.6, [[-6, -3.4]], ['salo', 'pickles', 'spices'], ['bread', 'honey', 'dried'], 'tarp', HI, [1, 2]); aisle('lane-0', 'v', 26.3, -20, 10.6, 2.6); aisle('lane-1', 'v', 32.95, -20, 10.6, 2.9); aisle('lane-2', 'v', 39.4, -20, 10.6, 2.3);
  yield; // ── between the western roof and the fish hall
  island('mid', 'u', 4.4, -42, 9.4, [[-20, -17.4]], ['bread', 'halva', 'nuts'], ['household', 'socks'], 'tarp', HI, [1, 3]); aisle('mid-0', 'u', 7.25, -44, 11, 1.9); island('mid', 'u', 18.45, -50.6, 7.6, [[-31, -28.4], [-12, -9.6]], ['tomato', 'roots', 'melons', 'peach'], ['spices', 'oil', 'honey'], 'tarp', HI, [1, 3]);
  island('mid', 'u', 26.7, -27, 6.2, [[-12, -9.6]], ['slippers', 'socks', 'household'], ['mixedveg', 'cabbage', 'grapes'], 'tarp', HI, [1, 3]); island('mid', 'u', 26.4, -50.4, -32.4, [], ['brooms', 'household'], ['roots', 'aubergine', 'peach'], 'umbrella', HI, [1, 3]);
  aisle('mid-1', 'u', 15.5, -51.4, 9, 2.1); aisle('mid-2', 'u', 22.5, -51.4, 9, 2.8); aisle('mid-3', 'u', 31.7, -52, 8, 2.6); island('mid', 'v', 40.6, 38.6, 76, [[52, 54.4]], ['dried', 'pickles', 'garlic'], ['flowers', 'melons', 'roots'], 'tarp', HI, [1, 3]); island('mid', 'v', 33.9, 38.6, 70, [[52, 54.4]], ['tomato', 'peach', 'mixedveg'], ['slippers', 'household', 'socks'], 'tarp', HI, [1, 3]); island('mid', 'v', 27.3, 38.6, 51.4, [], ['bread', 'oil', 'nuts'], ['brooms', 'household'], 'umbrella', HI, [1, 2]);
  aisle('mid-4', 'v', 37.25, 38, 73, 2.9); aisle('mid-5', 'v', 30.6, 38, 62, 2.9); aisle('mid-6', 'v', 43.8, 38, 72, 2.3);
  yield; // ── the tram side: a double row along the hall and the mountains of watermelons facing the stop
  island('south', 'u', 71.4, 47.4, 131.6, [[66, 68.6], [93.4, 96], [113.2, 115.8]], ['melons', 'peach', 'tomato', 'roots'], ['greens', 'mixedveg', 'plums', 'dried', 'pickles'], 'tarp', HI, [1, 3]); aisle('south-0', 'u', 68.05, 46, 133.5, 2.9); aisle('south-1', 'u', 74.7, 50, 130, 2.8);
  line('front', 'u', 77.35, 51, 130.9, 1, [[66, 68.6], [93.4, 96], [113.2, 115.8]], ['melons', 'peach', 'melons', 'tomato', 'flowers'], 'umbrella', [2, 4]); line('front', 'u', 78.2, 147, 207.4, 1, [[163.2, 167.4], [186.4, 190]], ['flowers', 'melons', 'flowers', 'peach'], 'umbrella', [2, 5]);
  aisle('front', 'u', 80.4, 145, 212, 3);
  yield; // ── the lane inside the Fruit Passage and the flower gate on its cross street
  line('passage', 'u', -14.35, -213, -140, -1, [[-178.5, -175.5]], ['peach', 'grapes', 'plums', 'nuts', 'berries', 'flowers'], 'umbrella', [1, 2]); line('passage', 'u', -14.3, -122.5, -48.5, -1, [[-87, -84]], ['berries', 'peach', 'grapes', 'halva', 'plums', 'nuts'], 'umbrella', [1, 2]);
  aisle('passage-0', 'u', -16.0, -218, -44, 2); line('passage', 'v', -135.4, -29, -1, 1, [[-17.6, -11.5]], ['flowers'], 'umbrella', [3, 6]); line('passage', 'v', -128.2, -30, -1, -1, [[-17.6, -11.5]], ['flowers', 'peach', 'flowers'], 'umbrella', [2, 3]); aisle('passage-x', 'v', -131.8, -34, 1.6, 4);

  /** a thing of radius r may stand here: off the footways, 1.64 m left free along every aisle, not inside a counter */
  const blockers: number[][] = [...KIOSKS.map((k) => [k.u, k.v, Math.max(k.hw, k.hd)]), ...GATES.map((q) => [q.u, q.v, q.half + 0.6])];
  const offAisles = (u: number, v: number, r: number) => { for (const a of aisles) for (let i = 1; i < a.pts.length; i++) { const p = a.pts[i - 1], q = a.pts[i], h = 0.82 + r; if (u < Math.min(p[0], q[0]) - h || u > Math.max(p[0], q[0]) + h || v < Math.min(p[1], q[1]) - h || v > Math.max(p[1], q[1]) + h) continue; if (segDist(u, v, p[0], p[1], q[0], q[1]) < h) return false; } return true; };
  const free = (u: number, v: number, r: number, stall = true) => offPaths(u, v, r) && offAisles(u, v, r) && blockers.every((b) => Math.hypot(b[0] - u, b[1] - v) > b[2] + r) && !(stall && hitsStall(u, v, r - 0.04));
  // goods that spill on to the ground: in front beside the customers, and stacked behind the seller
  const spills: Prop[] = [], jr = rngFor('pz-spill-jit');
  const near = new Map<number, Prop[]>(); const spillAt = (u: number, v: number, d: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of near.get(key(u + i * 4, v + j * 4)) ?? []) if (Math.hypot(q.u - u, q.v - v) < d) return true; return false; }; let c0 = 0;
  for (const s of stalls) {
    if (++c0 % 60 === 0) yield; const r = rngFor('privoz-spill', s.id, s.kind), l = SPILLS_FOR[s.kind] ?? ['cartons'], k = r(), e = r(), k2 = r(), both = r(); const fu = Math.sin(s.a), fv = Math.cos(s.a);
    const put = (name: string, z: number, x: number, rad: number) => { const u = s.u + fu * z + fv * x, v = s.v + fv * z - fu * x; if (rad && (!free(u, v, rad) || spillAt(u, v, 0.6))) return false; const q: Prop = { p: name + (jr() < 0.5 ? 0 : 1), u, v, ry: s.a + (jr() - 0.5) * 0.4, r: rad }; spills.push(q); if (rad) { const g = key(u, v), l = near.get(g); if (l) l.push(q); else near.set(g, [q]); } return true; };
    const side = e < 0.5 ? 1 : -1; if (s.kind !== 'oil') { const p = l[Math.floor(k * l.length)]; if (put(p, 0.87, side * (s.w / 2 - 0.3), 0.3)) s.front = { p, side }; if (both < 0.55) { const p2 = l[Math.floor(r() * l.length)]; if (put(p2, 0.87, -side * (s.w / 2 - 0.3), 0.3)) s.front2 = p2; } }
    if (s.area !== 'passage' && k2 < 0.6) { s.back = s.area === 'fish' ? 'foam' : k2 < 0.4 ? 'stack' : 'cartons'; put(s.back, -0.92, -(s.w / 2 - 0.35), 0); }
  }
  // litter in the aisles
  const litter: Prop[] = []; for (const a of aisles) { const r = rngFor('privoz-litter', a.id); const [p, q] = a.pts, len = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let d = 3 + r() * 6; d < len - 3; d += 2.5 + r() * 5) { const o = (r() - 0.5) * a.width * 0.6, t = d / len, dx = (q[0] - p[0]) / len, dz = (q[1] - p[1]) / len; litter.push({ u: p[0] + (q[0] - p[0]) * t - dz * o, v: p[1] + (q[1] - p[1]) * t + dx * o, ry: r() * 6.28, p: (r() < 0.62 ? 'leaves' : 'card') + (r() < 0.5 ? 0 : 1), r: 0 }); } }
  // dressing where nobody walks: along walls, at the ends of the islands, in every leftover corner
  const dress: Prop[] = [], r = rngFor('pz-dress'); const put = (u: number, v: number, p: string, rad: number, ry = r() * 6.28) => { if (!free(u, v, rad)) return; blockers.push([u, v, rad]); dress.push({ p, u, v, ry, r: rad }); };
  for (const is of islands) for (const e of [is.from - 0.62, is.to + 0.62]) for (const o of [-1.25, 0, 1.25]) { const u = is.axis === 'v' ? is.at + o : e, v = is.axis === 'v' ? e : is.at + o; put(u, v, is.area === 'fish' ? 'foam1' : pick(r, ['crates1', 'sacks1', 'crates1', 'cart1', 'crates1']), 0.42); }
  for (const s of stalls) if (r() < 0.3) { if (++c0 % 40 === 0) yield; const f = 1.0, side = r() < 0.5 ? 1 : -1; const u = s.u + Math.sin(s.a) * f + Math.cos(s.a) * side * (s.w / 2 + 0.4), v = s.v + Math.cos(s.a) * f - Math.sin(s.a) * side * (s.w / 2 + 0.4); put(u, v, 'crates1', 0.36); }
  for (let v = 34; v < 77; v += 2.3) put(218.5, v, pick(r, ['crates', 'cardboard', 'sacks', 'crates', 'cart']), 0.75, Math.PI / 2);
  for (const [u0, u1, v] of [[-50, 8, 15.0], [42, 64, -3.8], [11, 40, 34.1], [-150, -56, 37.6], [-31, 8, 34.6]]) for (let u = u0; u < u1; u += 2.4) put(u, v, pick(r, ['crates', 'cardboard', 'sacks', 'crates']), 0.6, 0);
  for (const s of stalls) if (r() < 0.045) dress.push({ p: r() < 0.5 ? 'cat' : 'greycat', u: s.u - Math.sin(s.a) * 0.1 + Math.cos(s.a) * (s.w / 2 - 0.35), v: s.v - Math.cos(s.a) * 0.1 - Math.sin(s.a) * (s.w / 2 - 0.35), ry: r() * 6.28, r: 0 });
  // where people browse: along both margins of every aisle, facing the goods
  const browse: { u: number; v: number; a: number; aisle: string }[] = [];
  for (const a of aisles) for (let i = 1; i < a.pts.length; i++) { yield; const p = a.pts[i - 1], q = a.pts[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), du = (q[0] - p[0]) / len, dv = (q[1] - p[1]) / len; let side = 1; for (let d = 0.8; d < len - 0.5; d += 1.15) { side = -side; for (const off of [a.width / 2 - 0.3, a.width / 2 - 0.55]) { const o = side * off, u = p[0] + du * d - dv * o, v = p[1] + dv * d + du * o; if (hitsStall(u, v, 0.24) || !hitsStall(u - dv * side * 0.7, v + du * side * 0.7, 0.2) || spillAt(u, v, 0.5) || blockers.some((b) => Math.hypot(b[0] - u, b[1] - v) < b[2] + 0.2)) continue; browse.push({ u, v, a: Math.atan2(-dv * side, du * side), aisle: a.id }); break; } } }
  return { stalls, aisles, islands, litter, spills, dress, browse };
}
export type Layout = ReturnType<typeof layoutSteps> extends Generator<unknown, infer T> ? T : never;

const PORTER = ['Ножки! Ножки!', 'Па-а-сторонись!', 'Поберегись!'];
export function toJson(L: Layout) {
  const R = (v: number) => Math.round(v * 100) / 100; const W = (u: number, v: number) => F.toWorld(u, v).map(R);
  const head = (a: number) => { const du = Math.sin(a), dv = Math.cos(a); const p = F.toWorld(0, 0), q = F.toWorld(du, dv); return R(((Math.atan2(q[0] - p[0], -(q[1] - p[1])) * 180 / Math.PI) + 360) % 360); };
  const items = VARIANTS.map((v) => itemsOf(v)); const byId = new Map(L.aisles.map((a) => [a.id, a]));
  const routes = ['main', 'veg-x2', 'yard-1', 'yard-4', 'yard-s', 'fish-x', 'west-1', 'west-3', 'west-4'];
  return {
    version: 3, note: 'world metres, headings compass degrees; y = ground. prices in hryvnia; sellers face `heading`, customers face heading+180',
    areas: {
      fish: { name: 'Рибний корпус', center: W(63, 37), indoor: true }, veg: { name: 'Овочеві та фруктові ряди', center: W(107, 37), indoor: true }, west: { name: 'Криті ряди', center: W(-126, 20), indoor: true },
      yard: { name: 'Ряди просто неба', center: W(178, 43), indoor: false }, mid: { name: 'Середні ряди', center: W(-10, 22), indoor: false }, south: { name: 'Ряди біля трамвая', center: W(90, 71), indoor: false }, dairy: { name: 'Молочні ряди', center: W(135, -8), indoor: false }, front: { name: 'Квіти й кавуни', center: W(130, 76), indoor: false },
      passage: { name: 'Фруктовий пасаж', center: W(-131, -15), indoor: false }, lane: { name: 'М\'ясний провулок', center: W(33, -5), indoor: false },
    },
    stalls: L.stalls.map((s) => {
      const f = [Math.sin(s.a), Math.cos(s.a)], t = [f[1], -f[0]]; const P = (z: number, x: number) => W(s.u + f[0] * z + t[0] * x, s.v + f[1] * z + t[1] * x); const h = head(s.a);
      return { id: s.id, area: s.area, kind: s.kind, goods: KINDS[s.kind].goods, uk: KINDS[s.kind].uk, ru: KINDS[s.kind].ru, items: items[s.variant], pos: W(s.u, s.v), heading: h, width: R(s.w), cover: s.cover, spill: s.front?.p ?? null, until: R(s.until), seller: P(-1.0, 0.2), helper: s.w > 2.4 ? P(-1.0, -0.75) : null, customers: s.front ? [P(1.0, -s.front.side * 0.1), P(1.02, s.front.side * -0.62), P(1.6, 0.05)] : [P(1.0, -0.45), P(1.02, 0.45), P(1.6, 0.05)] };
    }),
    aisles: L.aisles.map((a) => ({ id: a.id, width: a.width, pts: a.pts.map((p) => W(p[0], p[1])) })),
    browse: L.browse.map((b) => [...W(b.u, b.v), Math.round(head(b.a))]),
    kiosks: KIOSKS.map((k) => { const f = [Math.sin(k.a), Math.cos(k.a)], t = [f[1], -f[0]]; const P = (z: number, x: number) => W(k.u + f[0] * z + t[0] * x, k.v + f[1] * z + t[1] * x); const kv = k.id === 'kvass'; return { id: k.id, uk: k.uk, ru: k.ru, items: k.items, pos: W(k.u, k.v), heading: head(k.a), seller: kv ? P(-0.2, 2.35) : P(0, 0.1), sellerHeading: head(k.a), customers: [P(kv ? 1.0 : 1.95, kv ? 1.5 : 0), P(kv ? 1.7 : 2.6, kv ? 1.2 : 0.1), P(kv ? 2.4 : 3.3, kv ? 1.0 : -0.1)] }; }),
    porters: { cries: PORTER, routes, paths: routes.map((id) => ({ id, pts: byId.get(id)!.pts.map((p) => W(p[0], p[1])) })) },
  };
}
