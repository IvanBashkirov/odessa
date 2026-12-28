// Tile format shared by the pipeline and the runtime.
//   public/data/props/index.json      stops, playgrounds, tile list
//   public/data/props/t/<tx>_<tz>.json   512 m tiles; `c` maps 128 m chunk keys → content
// Coordinates are centimetres relative to the chunk's min corner; rotations are degrees of yaw (local +Z → (sin r, cos r)).
import type { PropType } from './catalog';
import type { Stop, Playground } from './api';
export const TILE = 512;
export const SUB = 128;
/** [type index, variant, x, z, yaw, lift cm, osm key | 0, text | 0] */
export type PropRow = [number, number, number, number, number, number, string | 0, (string | 0)?];
/** [kind, height cm, seed, flags (1 = ghost start, 2 = ghost end, 8 = free end closed by a pier), osm key, [x,z,…]] */
export type BarrierRow = [number, number, number, number, string | 0, number[]];
/** [kind, x, z, yaw, width cm, height cm, seed, open 0..100, osm key, number | 0, note | 0] */
export type GateRow = [number, number, number, number, number, number, number, number, string | 0, (string | 0)?, (string | 0)?];
/** [x, z, radius cm, seed, lift cm, osm key] */
export type FountainRow = [number, number, number, number, number, string | 0];
export interface ChunkData { p?: PropRow[]; b?: BarrierRow[]; g?: GateRow[]; f?: FountainRow[] }
export interface TileFile { c: Record<string, ChunkData> }
export interface PropsIndex { version: number; types: PropType[]; tiles: string[]; stops: Stop[]; playgrounds: Playground[]; counts: Record<string, number> }
