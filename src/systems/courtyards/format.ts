// On-disk format of the courtyards layer. Shared by the pipeline (node) and the runtime. No imports from three here.
//   public/data/courtyards/index.json        { version, items: string[], tiles: string[], counts }
//   public/data/courtyards/t/<cx>_<cz>.json  256 m tiles: { y: YardRec[] }. A yard lives in the tile of its anchor point.
// All coordinates are integer centimetres relative to the tile's min corner.
export const TILE = 256;
export const YARD_KINDS = ['moldavanka', 'well', 'old', 'stalin', 'soviet'] as const;
export type YardKind = (typeof YARD_KINDS)[number];

/**
 * [item, x, z, y, yaw, sx, sy, tint, seed, ref]
 *  y    cm above the reference height (ref) — own ground when ref = −1
 *  yaw  0.1°, local +Z → (sin, cos) in (x, z)
 *  sx,sy  scale along local x / y in percent; tint index into TINTS; seed 0..255
 *  ref  index into YardRec.r
 */
export type ItemRow = [number, number, number, number, number, number, number, number, number, number];
export type P3 = [number, number, number, number]; // x, z, y (cm above ref), ref
export interface YardRec {
  /** stable id, e.g. "y-37_21_4" */ i: string;
  k: number; // YARD_KINDS
  /** outline, cm */ p: number[];
  /** a good standing point inside, cm */ c: [number, number];
  /** address: street name, house number */ a?: [string, string];
  /** highest eaves around the yard above its ground, dm */ h: number;
  /** mouths: x, z, outward yaw (0.1°, points from the yard to the street), width cm, kind 0 arch 1 gap, tunnel length cm */ m: [number, number, number, number, number, number][];
  /** height references: x, z of a ground point, cm added to the terrain there */ r: [number, number, number][];
  o: ItemRow[];
  /** ground: base layer b (index into GL of yard.ts), wet points d [x, z, r cm], paths p [half width cm, layer, wet 0..100, fade ends bits 1 first 2 last, x, z, x, z …], open outline edges e, or for Soviet yards the cover mask k on a grid over the outline [nu, nz, hex bits] */
  g?: { b: number; d?: [number, number, number][]; p?: number[][]; e?: number[]; k?: [number, number, string] };
  /** gallery floors: ref, y cm, storey, own (1 = drawn by this layer, 0 = by buildings), quad ax,az,bx,bz (wall line), nx,nz*1000, depth cm */ G?: number[][];
  /** stairs: ref, y top cm, top x,z, foot x,z, width cm, foot y cm */ S?: number[][];
  /** spots for other systems, see api.ts: kind → [x, z, y, ref, heading°, extra?][] */ s: Record<string, number[][]>;
  /** laundry lines a → b: ax, az, ay, bx, bz, by, ref a, ref b (cm) */ L?: number[][];
  /** planting for the vegetation service: species, x, z, scale %, rot 0.1°, flags 1 = whitewash */ v?: [string, number, number, number, number, number][];
  /** lamps: x, z, y, ref, kind 0 bulb 1 arch 2 stairs 3 post 4 over the table */ l?: number[][];
  /** text quads: style, text, x, z, y, ref, yaw 0.1°, height cm, max width cm */ t?: [string, string, number, number, number, number, number, number, number][];
  /** decals: name, x, z, y, ref, yaw 0.1°, 1 = wall | 0 = ground, scale % */ d?: [string, number, number, number, number, number, number, number][];
}
export interface YardTile { y: YardRec[] }
export interface YardIndex { version: number; items: string[]; tiles: string[]; counts: Record<string, number> }

/** paint colours (sRGB): galleries, doors, tubs. Index 0 = untinted white */
export const TINTS = [
  '#ffffff', // 0
  '#6E8A7A', '#7A5A40', '#5F7F9A', '#8A6A4A', '#9A8A6A', '#4F7A5E', '#8FA9A0', // 1–7 gallery paints: green, brown, blue, ochre-brown, putty, bottle green, faded turquoise
  '#8E4B3A', '#8C9196', '#5F7F6A', '#A7604B', '#6B5A4A', '#7E8488', // 8–13 tin / sheds: oxide, zinc, green, faded red, dark brown, grey
  '#EDE8DC', '#D9C9CF', '#B9CBD8', '#E6D3A4', '#C98A7E', '#8FA6B8', '#D8D2C0', '#7C8FA6', '#B7C4A4', '#A8566A', // 14–23 linen
  '#C24A4A', '#D977A0', '#E2C26A', '#F0EADB', '#B65A8C', // 24–28 flowers
  '#C9BFA8', '#D8C9A3', '#B9AF98', // 29–31 stone, limewash
  '#3F6B8A', '#A5483A', '#4F6B58', '#D29A3A', // 32–35 enamel, plastic
] as const;
