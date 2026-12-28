// Node access to the roads data for other pipelines.
import fs from 'node:fs';
import path from 'node:path';
import { decodeRoads, type RoadsData } from '../../../src/systems/roads/graph.ts';
import { CHUNK } from '../../../src/shared/coords.ts';
import { pointInRing } from '../../../src/shared/geom.ts';

const DIR = path.resolve('public/data/roads');
/** `raw`: without walkfix.json */
export function loadRoads(raw = false): RoadsData {
  const h = JSON.parse(fs.readFileSync(path.join(DIR, 'graph.json'), 'utf8'));
  const b = fs.readFileSync(path.join(DIR, 'graph.bin')), F = path.join(DIR, 'walkfix.json'), fix = !raw && fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : null;
  return decodeRoads(h, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, fix);
}

type Poly = number[][];
export type MaskZone = 'c' | 's' | 'p' | 'r';
export type MaskTile = Record<MaskZone, Poly[]>;
/** Point queries against the road surface polygons (c carriageway, s sidewalk, p paths/plazas, r track beds). */
export class RoadMask {
  private tiles = new Map<string, MaskTile | null>();
  tile(cx: number, cz: number): MaskTile | null {
    const k = cx + '_' + cz; let t = this.tiles.get(k);
    if (t === undefined) { const f = path.join(DIR, 'mask', k + '.json'); t = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; this.tiles.set(k, t!); }
    return t!;
  }
  at(x: number, z: number): MaskZone | null {
    const t = this.tile(Math.floor(x / CHUNK), Math.floor(z / CHUNK)); if (!t) return null;
    for (const k of ['c', 'r', 's', 'p'] as MaskZone[]) for (const p of t[k] ?? []) if (pointInRing(x, z, p[0]) && !p.slice(1).some((h) => pointInRing(x, z, h))) return k;
    return null;
  }
}
