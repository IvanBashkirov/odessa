// Dependency-free district lookup shared by the browser system and node pipelines.
export type DistrictKind = 'historic_center' | 'moldavanka' | 'old_suburb' | 'stalinist' | 'khrushchyovka' | 'panel' | 'private' | 'resort'
  | 'port' | 'industrial' | 'modern' | 'park' | 'village' | 'beach' | 'water';

/** [value, weight] pairs; weights sum to ~1 — feed directly to `weighted()` from src/shared/rng.ts */
export type Mix = [string, number][];
export interface StyleHints {
  /** building families, see docs/ODESSA.md §2 for the visual spec of every id */
  buildings: Mix;
  /** typical storey range [min, max]; use only where OSM has no building:levels */
  storeys: [number, number];
  /** facade base colours (sRGB hex) with weights */
  facades: Mix;
  roofs: Mix;
  /** street-tree species ids (docs/ODESSA.md §3) */
  trees: Mix;
  /** sidewalk surface ids: lava, tile_fem, asphalt, dirt, cobble, granite, concrete */
  pavement: Mix;
  /** parked-car classes: soviet, old_foreign, modern, suv, premium, van, truck */
  cars: Mix;
  /** street-lamp types: historic_iron, sodium_mast, led_mast, wood_pole, park_globe, floodlight, none */
  lamps: Mix;
  /** pedestrians per 100 m of street at [08:00, 14:00, 19:00, 23:00] */
  people: [number, number, number, number];
  /** ambient sound bed ids, strongest first */
  sound: string[];
  /** typical fence of a street-facing plot, or null */
  fence: string | null;
  /** 0..1 share of facades with visibly aged plaster, glazed balconies, DIY extensions */
  wear: number;
}
export interface District {
  id: string; kind: DistrictKind; name: string; nameRu: string; nameEn: string;
  /** m² */ area: number;
  /** outer ring [x0,z0,x1,z1,...] in world metres, unclosed */
  ring: number[];
  /** enclosed districts cut out of this one (they have their own entries) */
  holes?: number[][];
  center: [number, number];
  hints: StyleHints;
}
export interface DistrictFile { version: number; kinds: Record<string, StyleHints>; districts: District[] }

function inRing(x: number, z: number, r: ArrayLike<number>): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  }
  return inside;
}

export class DistrictIndex {
  readonly list: District[];
  readonly byId = new Map<string, District>();
  private box: Float64Array;
  private last: District | undefined;
  constructor(file: DistrictFile) {
    this.list = file.districts;
    this.box = new Float64Array(this.list.length * 4);
    this.list.forEach((d, i) => {
      this.byId.set(d.id, d);
      let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
      for (let k = 0; k < d.ring.length; k += 2) { a = Math.min(a, d.ring[k]); c = Math.max(c, d.ring[k]); b = Math.min(b, d.ring[k + 1]); e = Math.max(e, d.ring[k + 1]); }
      this.box.set([a, b, c, e], i * 4);
    });
  }
  private test(d: District, x: number, z: number): boolean {
    if (!inRing(x, z, d.ring)) return false;
    if (d.holes) for (const h of d.holes) if (inRing(x, z, h)) return false;
    return true;
  }
  at(x: number, z: number): District | undefined {
    if (this.last && this.test(this.last, x, z)) return this.last;
    const b = this.box;
    for (let i = 0, k = 0; i < this.list.length; i++, k += 4) {
      if (x < b[k] || z < b[k + 1] || x > b[k + 2] || z > b[k + 3]) continue;
      if (this.test(this.list[i], x, z)) return (this.last = this.list[i]);
    }
    return undefined;
  }
}
